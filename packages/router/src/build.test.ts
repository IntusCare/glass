import { afterAll, beforeAll, expect, test } from "bun:test";
import { fs, os, path } from "zx";
import { build, jiraProjectIds } from "./build";

let root: string;
let server: ReturnType<typeof Bun.serve>;

beforeAll(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "router-"));
  server = Bun.serve({
    port: 0,
    fetch: () =>
      Response.json({ id: "10001", key: "ABC-1", fields: { labels: ["bug"] } }),
  });
  await fs.outputJson(path.join(root, "glass/.claude-plugin/plugin.json"), {
    skills: ["./skillset/eng/eng-plan"],
  });
  await fs.outputFile(
    path.join(root, "chomp/config.yml"),
    'jiraProjects:\n  - { key: ABC, id: "10000" }\n  - { key: DEF, id: 10001 }\n',
  );
  await fs.outputJson(path.join(root, "config.json"), {
    jiraSite: server.url.origin,
    factoryConfig: "chomp/config.yml",
    orgs: {
      "no-phi": { id: "org-a", linearTeamId: "team-a" },
      secure: { id: "org-b", linearTeamId: "team-b" },
    },
  });
  await build(
    path.join(root, "config.json"),
    path.join(root, "dist"),
    path.join(root, "glass"),
  );
});

afterAll(async () => {
  await server.stop(true);
  await fs.remove(root);
});

const triggersFor = async (org: string) =>
  (await fs.readJson(path.join(root, `dist/${org}/triggers.json`))).map(
    (trigger: { conditions?: { any: { all: unknown[] }[] } }) =>
      trigger.conditions?.any[0]?.all,
  );
const secure = ["r-chomp-secure", "r-carehub-secure", "r-glass-secure"];

test("the no-phi triggers never match an issue with a secure label", async () => {
  const [jira, linear, webhook] = await triggersFor("no-phi");
  for (const [labels] of [jira, linear]) {
    expect(labels.value).toContain("r-eng-plan");
    expect(labels.value).toContain("r-chomp");
    for (const label of secure) expect(labels.value).not.toContain(label);
  }
  const not = { operator: "not_in", value: secure };
  expect(jira[1].value).toEqual(["10000", "10001"]);
  expect(jira[2]).toEqual({ field: "data.labels", ...not });
  expect(linear[1].value).toBe("team-a");
  expect(linear[2]).toEqual({ field: "data.labels.name", ...not });
  expect(webhook).toBeUndefined();
});

test("the secure triggers listen for every label, in the secure Linear team", async () => {
  const [jira, linear] = await triggersFor("secure");
  for (const [labels] of [jira, linear]) {
    for (const label of ["r-eng-plan", "r-chomp", ...secure])
      expect(labels.value).toContain(label);
  }
  expect(jira).toHaveLength(2);
  expect(linear[1].value).toBe("team-b");
});

test("the build stops when the project list is empty", async () => {
  const file = path.join(root, "empty.yml");
  await fs.writeFile(file, "jiraProjects: []\n");
  await expect(jiraProjectIds(file)).rejects.toThrow("lists no jiraProjects");
});

test.each(["no-phi", "secure"])(
  "the built %s script runs in Node and always skips the automation's action",
  async (org) => {
    const eventFile = path.join(root, "event.json");
    const outputFile = path.join(root, "output.json");
    await fs.writeJson(eventFile, {
      event_type: "jira:label_added",
      payload: { addedLabel: "r-chomp", data: { key: "ABC-1" } },
    });
    const run = Bun.spawn(["node", path.join(root, `dist/${org}/router.mjs`)], {
      env: {
        PATH: process.env.PATH,
        EVENT_FILE: eventFile,
        OUTPUT_FILE: outputFile,
        ROUTER_DEVIN_API_KEY: "x",
        ROUTER_STATE_SECRET: "x",
        ROUTER_JIRA_EMAIL: "x",
        ROUTER_JIRA_TOKEN: "x",
        ROUTER_LINEAR_API_KEY: "x",
        ROUTER_WEBHOOK_URL: "x",
        ROUTER_WEBHOOK_SECRET: "x",
      },
      stderr: "pipe",
    });
    expect(await new Response(run.stderr).text()).toBe("");
    expect(await run.exited).toBe(0);
    expect(await fs.readJson(outputFile)).toEqual({
      run: false,
      reason: "The label is no longer on the issue",
    });
  },
);
