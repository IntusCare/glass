import { expect, test } from "bun:test";
import readme from "../README.md" with { type: "text" };
import { MODELS, PROJECTS } from "./labels";
import { REJECTION_REASONS } from "./messages";

test("every rejection links to a section in the README", () => {
  const anchors = [...readme.matchAll(/^#+ (.+)$/gm)].map((match) =>
    (match[1] as string).toLowerCase().replaceAll(" ", "-"),
  );
  for (const reason of REJECTION_REASONS) expect(anchors).toContain(reason);
});

test("the README lists every model and project label", () => {
  for (const label of Object.keys(MODELS))
    expect(readme).toContain(`\`${label}\``);
  for (const project of Object.keys(PROJECTS)) {
    expect(readme).toContain(`\`r-${project}\``);
    expect(readme).toContain(`\`r-${project}-secure\``);
  }
});
