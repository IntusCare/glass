#!/usr/bin/env bun
import { fs, path } from "zx";
import { labelsFor, type OrgName, SECURE_LABELS, skillsIn } from "./labels";
import type { Config } from "./types";

/** Kept out of git: this repository is public. See router.config.example.json. */
type LocalConfig = {
  jiraSite: string;
  /** Chomp's crates/factory/config.yml, relative to this file. It lists the Jira projects. */
  factoryConfig: string;
  /** Each organization has its own router, and its own Linear team. */
  orgs: Record<OrgName, { id: string; linearTeamId: string }>;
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
  org: OrgName,
  watched: { jiraProjectIds: string[]; linearTeamId: string },
  labels: string[],
) {
  const filter = (field: string, value: string[], operator = "in") => ({
    field,
    operator,
    value,
  });
  // Keeps the text of secure issues out of the no-phi organization.
  const notSecure = (field: string) =>
    org === "secure" ? [] : [filter(field, SECURE_LABELS, "not_in")];
  const when = (...all: unknown[]) => ({ any: [{ all }] });
  return [
    {
      event_type: "jira:label_added",
      conditions: when(
        filter("addedLabel", labels),
        filter("data.project.id", watched.jiraProjectIds),
        ...notSecure("data.labels"),
      ),
    },
    {
      event_type: "linear:label_added",
      conditions: when(
        filter("addedLabel.name", labels),
        { field: "data.teamId", operator: "eq", value: watched.linearTeamId },
        ...notSecure("data.labels.name"),
      ),
    },
    { event_type: "webhook:incoming" },
  ];
}

export async function build(configFile: string, outDir: string, glass = GLASS) {
  const local: LocalConfig = await fs.readJson(configFile);
  const skills = skillsIn(
    await fs.readJson(path.join(glass, ".claude-plugin/plugin.json")),
  );
  const projectIds = await jiraProjectIds(
    path.resolve(path.dirname(configFile), local.factoryConfig),
  );
  for (const org of ["no-phi", "secure"] as const) {
    const { id: orgId, linearTeamId } = local.orgs[org];
    const config: Config = { jiraSite: local.jiraSite, org, orgId, skills };
    const result = await Bun.build({
      entrypoints: [path.join(import.meta.dir, "main.ts")],
      target: "node",
      format: "esm",
      define: { ROUTER_CONFIG: JSON.stringify(config) },
    });
    const [script] = result.outputs;
    if (!result.success || !script)
      throw new AggregateError(result.logs, "Build failed");
    const dir = path.join(outDir, org);
    await fs.outputFile(path.join(dir, "router.mjs"), await script.text());
    await fs.outputJson(
      path.join(dir, "triggers.json"),
      automationTriggers(
        org,
        { jiraProjectIds: projectIds, linearTeamId },
        labelsFor(org, skills),
      ),
      { spaces: 2 },
    );
  }
}

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, "..");
  const configFile = path.resolve(
    process.argv[2] ?? path.join(root, "router.config.json"),
  );
  await build(configFile, path.join(root, "dist"));
  console.log("Built dist/no-phi and dist/secure");
}
