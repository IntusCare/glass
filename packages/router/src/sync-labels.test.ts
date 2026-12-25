import { afterEach, describe, expect, test } from "bun:test";
import { automationTriggers } from "./build";
import { allLabels } from "./labels";
import { syncDevin, syncJira, syncLinear } from "./sync-labels";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Answers each request in turn and records what was sent. */
function replies(...answers: unknown[]) {
  const calls: { method: string; url: string; body: unknown }[] = [];
  const fake = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      method: init?.method ?? "GET",
      url: String(url),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const answer = answers.shift() ?? {};
    return answer instanceof Response ? answer : Response.json(answer);
  };
  globalThis.fetch = Object.assign(fake, { preconnect: realFetch.preconnect });
  return calls;
}

describe("Devin", () => {
  const target = { orgId: "org-a", automationId: "auto-1", key: "k" };
  const local = { jiraProjectIds: ["10000"], linearTeamId: "team" };
  const triggers = (labels: string[]) =>
    automationTriggers(local, labels).map((trigger, index) => ({
      ...trigger,
      trigger_id: `t-${index}`,
    }));

  test("replaces the skill labels and sends nothing but the triggers", async () => {
    const calls = replies({ triggers: triggers(allLabels(["eng-old"])) });
    await syncDevin(target, allLabels(["eng-new"]));
    expect(calls[1]).toEqual({
      method: "PATCH",
      url: "https://api.devin.ai/v3/organizations/org-a/automations/auto-1",
      body: { triggers: automationTriggers(local, allLabels(["eng-new"])) },
    });
  });

  test("does not add a project label that the script may not know", async () => {
    const calls = replies({ triggers: triggers(["r-chomp", "r-eng-old"]) });
    await syncDevin(target, allLabels(["eng-new"]));
    expect(calls[1]?.body).toEqual({
      triggers: automationTriggers(local, ["r-chomp", "r-eng-new"]),
    });
  });

  test("tries again after a server error", async () => {
    const calls = replies(
      { triggers: triggers(["r-eng-old"]) },
      new Response("", { status: 500 }),
    );
    await syncDevin(target, ["r-eng-new"], 0);
    expect(calls.map((call) => call.method)).toEqual(["GET", "PATCH", "PATCH"]);
    expect(calls[2]?.body).toEqual(calls[1]?.body);
  });

  test("gives up after four server errors", async () => {
    const calls = replies(
      ...Array.from({ length: 5 }, () => new Response("", { status: 500 })),
    );
    await expect(syncDevin(target, [], 0)).rejects.toThrow("returned 500");
    expect(calls).toHaveLength(4);
  });

  test("does not repeat a request Devin refuses", async () => {
    const calls = replies(new Response("", { status: 403 }));
    await expect(syncDevin(target, [], 0)).rejects.toThrow("returned 403");
    expect(calls).toHaveLength(1);
  });

  test("changes nothing when the automation is not the router", async () => {
    const calls = replies({ triggers: [{ event_type: "webhook:incoming" }] });
    await expect(syncDevin(target, ["r-chomp"])).rejects.toThrow("found 0");
    expect(calls).toHaveLength(1);
  });
});

test("Linear gets only the labels it is missing", async () => {
  const calls = replies(
    { data: { issueLabels: { nodes: [{ name: "r-chomp" }] } } },
    { data: { issueLabelCreate: { success: true } } },
  );
  await syncLinear("k", ["r-chomp", "r-eng-plan"]);
  expect(calls).toHaveLength(2);
  expect(calls[1]?.body).toMatchObject({
    variables: { input: { name: "r-eng-plan" } },
  });
});

describe("Jira", () => {
  const target = { cloudId: "c", email: "e", token: "t", issue: "ABC-1" };

  test("adds only the labels the list issue is missing", async () => {
    const calls = replies({
      fields: { labels: ["router-label-list", "r-chomp"] },
    });
    await syncJira(target, ["r-chomp", "r-eng-plan"]);
    expect(calls[1]).toMatchObject({
      method: "PUT",
      body: { update: { labels: [{ add: "r-eng-plan" }] } },
    });
  });

  test("does not touch an issue that is not marked as the list", async () => {
    const calls = replies({ fields: { labels: ["bug"] } });
    await expect(syncJira(target, ["r-chomp"])).rejects.toThrow(
      "router-label-list",
    );
    expect(calls).toHaveLength(1);
  });
});
