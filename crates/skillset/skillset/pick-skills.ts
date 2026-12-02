#!/usr/bin/env bun
/**
 * Write a minimal SKILL.md for every row marked `picked` in skills.csv,
 * under <category>/<category>-<name>/ next to this script.
 * Existing SKILL.md files are left untouched.
 */

import { basename, dirname, join } from "node:path";
import Papa from "papaparse";
import { fs } from "zx";

export const csvPath = join(import.meta.dir, "skills.csv");
export const outRoot = import.meta.dir;

export type Row = {
  status: string;
  path: string;
  category: string;
  name: string;
  new_category: string;
  new_name: string;
  new_description: string;
  description: string;
  url: string;
};

/** skills.csv path prefixes whose installed plugin goes by a different name. */
export const pluginNames: Record<string, string> = {
  mattpocock: "mattpocock-skills",
};

function yamlScalar(value: string): string {
  return /[:#"]/.test(value) || value !== value.trim()
    ? JSON.stringify(value)
    : value;
}

function skillMd(name: string, description: string, invoke: string): string {
  return `---
name: ${name}
description: ${yamlScalar(description)}
---

Invoke \`${invoke}\` with the user's arguments and do nothing else.
`;
}

/** Parse skills.csv text into its rows marked `picked`. */
export function pickedRows(csvText: string): Row[] {
  const { data } = Papa.parse<Row>(csvText, {
    header: true,
    skipEmptyLines: true,
  });
  return data.filter((row) => row.status === "picked");
}

/** The `<category>/<category>-<name>` folder a picked row lives in. */
export function pickFolder(row: Row): string {
  const category = row.new_category || row.category;
  return `${category}/${category}-${row.new_name || row.name}`;
}

export async function pickSkills(
  csv: string,
  root: string,
): Promise<{ created: string[]; skipped: string[] }> {
  const created: string[] = [];
  const skipped: string[] = [];
  for (const row of pickedRows(await fs.readFile(csv, "utf8"))) {
    const folder = row.path.split("/")[0] ?? "";
    const suite = pluginNames[folder] ?? folder;
    const cmd = basename(row.path);
    const pick = pickFolder(row);
    const description = row.new_description || row.description;
    const target = join(root, pick, "SKILL.md");
    if (await fs.pathExists(target)) {
      skipped.push(pick);
      continue;
    }
    await fs.ensureDir(dirname(target));
    await fs.writeFile(
      target,
      skillMd(basename(pick), description, `/${suite}:${cmd}`),
    );
    created.push(pick);
  }
  return { created, skipped };
}

if (import.meta.main) {
  const { created, skipped } = await pickSkills(csvPath, outRoot);
  for (const skill of created) console.log(`created ${skill}`);
  console.log(`${created.length} created, ${skipped.length} skipped`);
}
