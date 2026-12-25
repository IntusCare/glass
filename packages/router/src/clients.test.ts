import { afterEach, describe, expect, test } from "bun:test";
import { DevinClient } from "./devin";
import { JiraTracker } from "./jira";
import { allLabels } from "./labels";
import { LinearTracker } from "./linear";
import { ModelUnavailableError } from "./types";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

type Call = { url: string; method: string; body: Record<string, unknown> };

/** Answers each request in turn and records what was sent. */
function replies(...answers: { status?: number; body: unknown }[]): Call[] {
  const calls: Call[] = [];
  const fake = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(url),
      method: init?.method ?? "GET",
      body: init?.body ? JSON.parse(String(init.body)) : {},
    });
    const answer = answers.shift();
    if (!answer) throw new Error(`Unexpected request to ${url}`);
    return new Response(JSON.stringify(answer.body), {
      status: answer.status ?? 200,
    });
  };
  globalThis.fetch = Object.assign(fake, { preconnect: realFetch.preconnect });
  return calls;
}

const newSession = {
  prompt: "p",
  title: "t",
  tags: ["x"],
  repo: "IntusCare/chomp",
  mode: "fast-ultra",
  userId: "user-1",
};

describe("Devin", () => {
  const devin = new DevinClient({ "no-phi": "org-a", secure: "org-b" }, "key", {
    url: "https://hook.example",
    secret: "hook-secret",
  });

  test("finds a member who joined through an identity provider group", async () => {
    const calls = replies(
      { body: { items: [] } },
      { body: { items: [{ user_id: "user-1", email: "A@example.com" }] } },
    );
    expect(await devin.findUserId("secure", "a@example.com")).toBe("user-1");
    expect(
      calls.every((call) => call.url.includes("/organizations/org-b/members/")),
    ).toBe(true);
  });

  test("does not accept a user whose email only partly matches", async () => {
    const page = {
      body: { items: [{ user_id: "user-1", email: "aa@example.com" }] },
    };
    replies(page, page);
    expect(await devin.findUserId("secure", "a@example.com")).toBeUndefined();
  });

  test("starts the session as the given user, in the given organization", async () => {
    const calls = replies({
      body: { session_id: "s", url: "u", tags: [], status: "new" },
    });
    await devin.createSession("secure", newSession);
    expect(calls[0]?.url).toEndWith("/organizations/org-b/sessions");
    expect(calls[0]?.body).toMatchObject({
      create_as_user_id: "user-1",
      devin_mode: "fast-ultra",
    });
  });

  test("gives the session the webhook as secrets, not in its prompt", async () => {
    const calls = replies({
      body: { session_id: "s", url: "u", tags: [], status: "new" },
    });
    await devin.createSession("secure", newSession);
    const { session_secrets, ...rest } = Object(calls[0]?.body);
    expect(session_secrets).toEqual([
      { key: "ROUTER_WEBHOOK_URL", value: "https://hook.example" },
      { key: "ROUTER_WEBHOOK_SECRET", value: "hook-secret" },
    ]);
    expect(JSON.stringify(rest)).not.toContain("hook-secret");
  });

  test("tells an unavailable model from other failures", async () => {
    replies(
      { status: 400, body: { detail: "devin_mode fast-ultra is not enabled" } },
      { status: 403, body: { detail: "Missing permission" } },
    );
    await expect(
      devin.createSession("no-phi", newSession),
    ).rejects.toBeInstanceOf(ModelUnavailableError);
    await expect(devin.createSession("no-phi", newSession)).rejects.toThrow(
      "Devin returned 403",
    );
  });
});

describe("Jira", () => {
  const jira = new JiraTracker(
    "https://jira.example",
    "bot@example.com",
    "token",
  );
  const change = (
    created: string,
    email: string,
    before: string,
    after: string,
  ) => ({
    created,
    author: { emailAddress: email },
    items: [{ field: "labels", fromString: before, toString: after }],
  });

  test("finds the latest person who added the label, across pages", async () => {
    replies(
      {
        body: {
          isLast: false,
          values: [
            change("2026-01-01T00:00:00.000-0500", "a@x", "", "r-glass"),
          ],
        },
      },
      {
        body: {
          isLast: true,
          values: [
            change("2026-01-02T00:00:00.000-0500", "b@x", "", "r-glass bug"),
            change(
              "2026-01-03T00:00:00.000-0500",
              "c@x",
              "r-glass bug",
              "r-glass",
            ),
            change(
              "2026-01-04T00:00:00.000-0500",
              "d@x",
              "r-glass",
              "r-glass r-glass-secure",
            ),
          ],
        },
      },
    );
    expect(await jira.findLabelAdd("ABC-1", "r-glass")).toEqual({
      at: "2026-01-02T00:00:00.000-0500",
      email: "b@x",
    });
  });

  test("treats a missing property as no state, and other errors as errors", async () => {
    replies({ status: 404, body: {} }, { status: 500, body: {} });
    expect(await jira.readState("ABC-1")).toBeUndefined();
    await expect(jira.readState("ABC-1")).rejects.toThrow("Jira returned 500");
  });
});

describe("Linear", () => {
  const linear = new LinearTracker("key");

  test("reads state only from the issue's own attachment", async () => {
    replies({
      body: {
        data: {
          attachmentsForURL: {
            nodes: [
              { metadata: { body: "other" }, issue: { id: "issue-2" } },
              { metadata: { body: "mine" }, issue: { id: "issue-1" } },
            ],
          },
        },
      },
    });
    expect(await linear.readState("issue-1")).toEqual({ body: "mine" });
  });

  test("fails on an error reported in a successful response", async () => {
    replies({ body: { errors: [{ message: "Entity not found" }] } });
    await expect(linear.getIssue("issue-1")).rejects.toThrow(
      "Entity not found",
    );
  });
});

test("a skill may not reuse a model or project label", () => {
  expect(() => allLabels({ chomp: ["ultra"] })).toThrow("r-ultra");
});
