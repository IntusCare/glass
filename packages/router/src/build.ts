#!/usr/bin/env bun
import { fs, path } from "zx";
import { allLabels, skillsIn } from "./labels";
import type { Config } from "./types";

/** Kept out of git: this repository is public. See router.config.example.json. */
type LocalConfig = {
  jiraSite: string;
  /** Chomp's crates/factory/config.yml, relative to this file. It lists the Jira projects. */
  factoryConfig: string;
  linearTeamId: string;
  orgs: Config["orgs"];
};

const GLASS = path.resolve(import.meta.dir, "../../..");

export async function jiraProjectIds(factoryConfig: string): Promise<string[]> {
  const { jiraProjects } = Bun.YAML.parse(
    await fs.readFile(factoryConfig, "utf8"),
  ) as { jiraProjects?: { id: string }[] };
  if (!jiraProjects?.length)
    throw new Error(`${factoryConfig} lists no jiraProjects`);
  return jiraProjects.map((project) => String(project.id));
}

export function automationTriggers(
  watched: { jiraProjectIds: string[]; linearTeamId: string },
  labels: string[],
) {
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
        filter("data.project.id", watched.jiraProjectIds),
      ),
    },
    {
      event_type: "linear:label_added",
      conditions: when(filter("addedLabel.name", labels), {
        field: "data.teamId",
        operator: "eq",
        value: watched.linearTeamId,
      }),
    },
    { event_type: "webhook:incoming" },
  ];
}

export async function build(configFile: string, outDir: string, glass = GLASS) {
  const local: LocalConfig = await fs.readJson(configFile);
  const skills = skillsIn(
    await fs.readJson(path.join(glass, ".claude-plugin/plugin.json")),
  );
  const labels = allLabels(skills);
  const projectIds = await jiraProjectIds(
    path.resolve(path.dirname(configFile), local.factoryConfig),
  );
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
    automationTriggers(
      { jiraProjectIds: projectIds, linearTeamId: local.linearTeamId },
      labels,
    ),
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
