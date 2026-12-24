#!/usr/bin/env bun
import { fs, path } from "zx";
import { allLabels, PROJECTS, type SkillCatalog } from "./labels";
import type { Config } from "./types";

/** Kept out of git: this repository is public. See router.config.example.json. */
type LocalConfig = {
  jiraSite: string;
  jiraProjectIds: string[];
  linearTeamId: string;
  orgs: Config["orgs"];
  /** A checkout of each project's repository, relative to the config file. */
  checkouts: Record<string, string>;
};

const SKILL_FOLDERS = [".devin/skills", ".claude/skills", ".agents/skills"];

export async function readSkills(repo: string): Promise<string[]> {
  if (!(await fs.pathExists(repo))) throw new Error(`No checkout at ${repo}`);
  const names = new Set<string>();
  for (const folder of SKILL_FOLDERS) {
    const root = path.join(repo, folder);
    if (!(await fs.pathExists(root))) continue;
    for (const name of await fs.readdir(root)) {
      if (await fs.pathExists(path.join(root, name, "SKILL.md")))
        names.add(name);
    }
  }
  return [...names].sort();
}

export function automationTriggers(local: LocalConfig, labels: string[]) {
  const filter = (field: string, value: string[]) => ({
    field,
    operator: "in",
    value,
  });
  const when = (...all: unknown[]) => ({ any: [{ all }] });
  return [
    {
      event_type: "jira:label_added",
      conditions: when(
        filter("addedLabel", labels),
        filter("data.project.id", local.jiraProjectIds),
      ),
    },
    {
      event_type: "linear:label_added",
      conditions: when(filter("addedLabel.name", labels), {
        field: "data.teamId",
        operator: "eq",
        value: local.linearTeamId,
      }),
    },
    {
      event_type: "schedule:recurring",
      conditions: when({
        field: "rrule",
        operator: "recurrence",
        value: "FREQ=MINUTELY;INTERVAL=5",
      }),
    },
  ];
}

export async function build(configFile: string, outDir: string) {
  const local: LocalConfig = await fs.readJson(configFile);
  const checkout = (project: string) => {
    const relative = local.checkouts[project];
    if (!relative)
      throw new Error(`${configFile} has no checkout for ${project}`);
    return path.resolve(path.dirname(configFile), relative);
  };
  const glassSkills = await readSkills(checkout("glass"));
  const skills: SkillCatalog = {};
  for (const project of Object.keys(PROJECTS)) {
    skills[project] = [
      ...new Set([...glassSkills, ...(await readSkills(checkout(project)))]),
    ];
  }
  const labels = allLabels(skills);
  const config: Config = { jiraSite: local.jiraSite, orgs: local.orgs, skills };

  const result = await Bun.build({
    entrypoints: [path.join(import.meta.dir, "main.ts")],
    target: "node",
    format: "esm",
    define: { ROUTER_CONFIG: JSON.stringify(config) },
  });
  const [script] = result.outputs;
  if (!result.success || !script)
    throw new AggregateError(result.logs, "Build failed");
  await fs.outputFile(path.join(outDir, "router.mjs"), await script.text());
  await fs.outputJson(
    path.join(outDir, "triggers.json"),
    automationTriggers(local, labels),
    { spaces: 2 },
  );
  return { labels };
}

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, "..");
  const configFile = path.resolve(
    process.argv[2] ?? path.join(root, "router.config.json"),
  );
  const { labels } = await build(configFile, path.join(root, "dist"));
  console.log(
    `Built dist/router.mjs and dist/triggers.json with ${labels.length} labels`,
  );
}
