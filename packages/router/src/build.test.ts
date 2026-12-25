import { afterAll, beforeAll, expect, test } from "bun:test";
import { fs, os, path } from "zx";
import { build } from "./build";

const skill = (repo: string, name: string) =>
  fs.outputFile(path.join(root, repo, ".devin/skills", name, "SKILL.md"), "");

let root: string;
let server: ReturnType<typeof Bun.serve>;

beforeAll(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "router-"));
  server = Bun.serve({
    port: 0,
    fetch: () =>
      Response.json({ id: "10001", key: "ABC-1", fields: { labels: ["bug"] } }),
  });
  await skill("glass", "eng-plan");
  await skill("chomp", "chomp-only");
  await fs.ensureDir(path.join(root, "carehub"));
  await fs.outputJson(path.join(root, "config.json"), {
    jiraSite: server.url.origin,
    jiraProjectIds: ["10000"],
    linearTeamId: "team",
    orgs: { "no-phi": "org-a", secure: "org-b" },
    checkouts: { chomp: "chomp", carehub: "carehub", glass: "glass" },
  });
  await build(path.join(root, "config.json"), path.join(root, "dist"));
});

afterAll(async () => {
  await server.stop(true);
  await fs.remove(root);
});

test("the triggers listen for skills from Glass and from each project", async () => {
  const triggers = await fs.readJson(path.join(root, "dist/triggers.json"));
  const [jira] = triggers;
  const [labels, projects] = jira.conditions.any[0].all;
  expect(labels.value).toContain("r-eng-plan");
  expect(labels.value).toContain("r-chomp-only");
  expect(labels.value).toContain("r-chomp-secure");
  expect(projects.value).toEqual(["10000"]);
  expect(triggers.at(-1)).toEqual({ event_type: "webhook:incoming" });
});

test("the built script runs in Node and always skips the automation's action", async () => {
  const eventFile = path.join(root, "event.json");
  const outputFile = path.join(root, "output.json");
  await fs.writeJson(eventFile, {
    event_type: "jira:label_added",
    payload: { addedLabel: "r-chomp", data: { key: "ABC-1" } },
  });
  const run = Bun.spawn(["node", path.join(root, "dist/router.mjs")], {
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
});
