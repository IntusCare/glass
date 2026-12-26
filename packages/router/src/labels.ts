export const MODELS = {
  "r-normal": { name: "Normal", mode: "normal" },
  "r-normal-fast": { name: "Fast", mode: "fast" },
  "r-fusion": { name: "Fusion", mode: "fusion" },
  "r-ultra": { name: "Ultra", mode: "ultra" },
  "r-ultra-fast": { name: "Fast Ultra", mode: "fast-ultra" },
} as const;

export type ModelLabel = keyof typeof MODELS;
export type OrgName = "no-phi" | "secure";

export const PROJECTS: Record<string, string> = {
  chomp: "IntusCare/chomp",
  carehub: "IntusCare/carehub",
  glass: "IntusCare/glass",
};

export type RouterLabel =
  | { kind: "model"; label: ModelLabel }
  | { kind: "project"; label: string; project: string; org: OrgName }
  | { kind: "skill"; label: string; skill: string };

export function parseLabel(
  label: string,
  skills: string[],
): RouterLabel | undefined {
  if (Object.hasOwn(MODELS, label))
    return { kind: "model", label: label as ModelLabel };
  for (const project of Object.keys(PROJECTS)) {
    if (label === `r-${project}`)
      return { kind: "project", label, project, org: "no-phi" };
    if (label === `r-${project}-secure`)
      return { kind: "project", label, project, org: "secure" };
  }
  const skill = label.startsWith("r-") ? label.slice(2) : undefined;
  if (skill && skills.includes(skill)) return { kind: "skill", label, skill };
  return undefined;
}

/** An issue with this label only lists the router's labels, so that Jira suggests them. */
export const LABEL_LIST = "router-label-list";

/** The folder names of the picked skills, from .claude-plugin/plugin.json. */
export const skillsIn = (plugin: { skills: string[] }): string[] =>
  plugin.skills.map((folder) => folder.slice(folder.lastIndexOf("/") + 1));

const MODEL_AND_PROJECT_LABELS = [
  ...Object.keys(MODELS),
  ...Object.keys(PROJECTS).flatMap((project) => [
    `r-${project}`,
    `r-${project}-secure`,
  ]),
];

export const SECURE_LABELS = Object.keys(PROJECTS).map(
  (project) => `r-${project}-secure`,
);

/** Every router label. Throws when a skill's label is already taken. */
export function allLabels(skills: string[]): string[] {
  const skillLabels = skills.map((skill) => `r-${skill}`);
  const taken = skillLabels.filter((label) =>
    MODEL_AND_PROJECT_LABELS.includes(label),
  );
  if (taken.length > 0) {
    throw new Error(
      `Skill labels clash with model or project labels: ${taken.join(", ")}`,
    );
  }
  return [...MODEL_AND_PROJECT_LABELS, ...skillLabels];
}

/**
 * The labels one organization's automation listens for. Devin saves the text of each issue
 * it sends to an automation, so the no-phi one must not listen for secure labels. The secure
 * one listens for all of them, so that it can reject the plain ones.
 */
export const labelsFor = (org: OrgName, skills: string[]): string[] =>
  allLabels(skills).filter(
    (label) => org === "secure" || !SECURE_LABELS.includes(label),
  );
