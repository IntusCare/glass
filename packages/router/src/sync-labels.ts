#!/usr/bin/env bun
import { path } from "zx";
import { requestJson } from "./http";
import { allLabels, LABEL_LIST, skillsIn } from "./labels";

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
