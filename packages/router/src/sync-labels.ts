#!/usr/bin/env bun
import { path } from "zx";
import { HttpError, requestJson } from "./http";
import {
  allLabels,
  LABEL_LIST,
  MODEL_AND_PROJECT_LABELS,
  skillsIn,
} from "./labels";

type Filter = { field: string; operator: string; value: unknown };
type Trigger = {
  event_type: string;
  conditions?: { any: { all: Filter[] }[] } | null;
  trigger_id?: string;
  webhook?: unknown;
};

const LABEL_FIELDS = ["addedLabel", "addedLabel.name"];

/**
 * Replaces only the skill labels each trigger listens for, and keeps its other filters.
 * A new model or project label also needs a new script, so it is not added here.
 */
export function withLabels(triggers: Trigger[], labels: string[]) {
  let replaced = 0;
  const next = triggers.map(({ trigger_id, webhook, ...trigger }) => {
    if (!trigger.conditions) return trigger;
    const any = trigger.conditions.any.map((group) => ({
      all: group.all.map((filter) => {
        if (!LABEL_FIELDS.includes(filter.field)) return filter;
        replaced++;
        const current = filter.value as string[];
        const value = labels.filter(
          (label) =>
            !MODEL_AND_PROJECT_LABELS.includes(label) ||
            current.includes(label),
        );
        return { ...filter, value };
      }),
    }));
    return { ...trigger, conditions: { any } };
  });
  if (replaced !== 2)
    throw new Error(
      `Devin: expected 2 label filters in the automation, found ${replaced}`,
    );
  return next;
}

/** Devin sometimes answers 500 while it checks a long list of Jira projects, then accepts the same request. */
async function retryServerErrors<T>(
  send: () => Promise<T>,
  waitMs: number,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await send();
    } catch (error) {
      const retry = error instanceof HttpError && error.status >= 500;
      if (!retry || attempt === 4) throw error;
      await Bun.sleep(waitMs * attempt);
    }
  }
}

export async function syncDevin(
  {
    orgId,
    automationId,
    key,
  }: Record<"orgId" | "automationId" | "key", string>,
  labels: string[],
  waitMs = 5_000,
): Promise<string> {
  const url = `https://api.devin.ai/v3/organizations/${orgId}/automations/${automationId}`;
  const headers = { Authorization: `Bearer ${key}` };
  const { triggers } = await retryServerErrors(
    () => requestJson<{ triggers: Trigger[] }>("Devin", url, { headers }),
    waitMs,
  );
  // Only the triggers are sent, so the automation keeps its script and secrets.
  const body = { triggers: withLabels(triggers, labels) };
  await retryServerErrors(
    () => requestJson("Devin", url, { method: "PATCH", headers, body }),
    waitMs,
  );
  return "Devin: updated the skill labels";
}

export async function syncLinear(
  key: string,
  labels: string[],
): Promise<string> {
  const query = async <T>(text: string, variables: unknown): Promise<T> => {
    const reply = await requestJson<{
      data?: T;
      errors?: { message: string }[];
    }>("Linear", "https://api.linear.app/graphql", {
      method: "POST",
      headers: { Authorization: key },
      body: { query: text, variables },
    });
    if (reply.errors?.length || !reply.data)
      throw new Error(
        `Linear: ${reply.errors?.map((error) => error.message).join("; ")}`,
      );
    return reply.data;
  };
  const { issueLabels } = await query<{
    issueLabels: { nodes: { name: string }[] };
  }>(
    "query($names: [String!]) { issueLabels(first: 250, filter: { name: { in: $names } }) { nodes { name } } }",
    { names: labels },
  );
  const existing = issueLabels.nodes.map((label) => label.name);
  const missing = labels.filter((label) => !existing.includes(label));
  for (const name of missing) {
    await query(
      "mutation($input: IssueLabelCreateInput!) { issueLabelCreate(input: $input) { success } }",
      { input: { name } },
    );
  }
  return `Linear: created ${missing.length} labels`;
}

export async function syncJira(
  {
    cloudId,
    email,
    token,
    issue,
  }: Record<"cloudId" | "email" | "token" | "issue", string>,
  labels: string[],
): Promise<string> {
  // Tokens with scopes only work on this host, not on the site's own address.
  const url = `https://api.atlassian.com/ex/jira/${cloudId}/rest/api/2/issue/${issue}`;
  const headers = {
    Authorization: `Basic ${Buffer.from(`${email}:${token}`).toString("base64")}`,
  };
  const { fields } = await requestJson<{ fields: { labels: string[] } }>(
    "Jira",
    `${url}?fields=labels`,
    { headers },
  );
  // Without this label, the router would treat the issue as work.
  if (!fields.labels.includes(LABEL_LIST))
    throw new Error(`Jira: the list issue needs the ${LABEL_LIST} label`);
  const missing = labels.filter((label) => !fields.labels.includes(label));
  if (missing.length > 0) {
    await requestJson("Jira", url, {
      method: "PUT",
      headers,
      body: { update: { labels: missing.map((label) => ({ add: label })) } },
    });
  }
  return `Jira: added ${missing.length} labels`;
}

if (import.meta.main) {
  const env = (name: string) => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set`);
    return value;
  };
  const plugin = path.resolve(
    import.meta.dir,
    "../../../.claude-plugin/plugin.json",
  );
  const labels = allLabels(skillsIn(await Bun.file(plugin).json()));
  // Devin goes last, so adding labels to the Jira list does not wake the router for new ones.
  const syncs = [
    () => syncLinear(env("LINEAR_API_KEY"), labels),
    () =>
      syncJira(
        {
          cloudId: env("JIRA_CLOUD_ID"),
          email: env("JIRA_EMAIL"),
          token: env("JIRA_TOKEN"),
          issue: env("JIRA_LABEL_ISSUE"),
        },
        labels,
      ),
    () =>
      syncDevin(
        {
          orgId: env("DEVIN_ORG_ID"),
          automationId: env("DEVIN_AUTOMATION_ID"),
          key: env("DEVIN_API_KEY"),
        },
        labels,
      ),
  ];
  for (const sync of syncs) {
    try {
      console.log(await sync());
    } catch (error) {
      // Print messages only: these logs are public, and a full error includes the service's reply.
      console.error(error instanceof Error ? error.message : "Unknown error");
      process.exitCode = 1;
    }
  }
}
