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

/** Skill names by project. Each list already includes the Glass skills. */
export type SkillCatalog = Record<string, string[]>;

export type RouterLabel =
  | { kind: "model"; label: ModelLabel }
  | { kind: "project"; label: string; project: string; org: OrgName }
  | { kind: "skill"; label: string; skill: string };

export function parseLabel(
  label: string,
  catalog: SkillCatalog,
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
  if (
    skill &&
    Object.values(catalog).some((skills) => skills.includes(skill))
  ) {
    return { kind: "skill", label, skill };
  }
  return undefined;
}

/** Every label the automation must listen for. Throws when a skill's label is already taken. */
export function allLabels(catalog: SkillCatalog): string[] {
  const reserved = [
    ...Object.keys(MODELS),
    ...Object.keys(PROJECTS).flatMap((project) => [
      `r-${project}`,
      `r-${project}-secure`,
    ]),
  ];
  const skills = [...new Set(Object.values(catalog).flat())]
    .sort()
    .map((skill) => `r-${skill}`);
  const taken = skills.filter((label) => reserved.includes(label));
  if (taken.length > 0) {
    throw new Error(
      `Skill labels clash with model or project labels: ${taken.join(", ")}`,
    );
  }
  return [...reserved, ...skills];
}
