#!/usr/bin/env bun
import os from "node:os";
import path from "node:path";
import { $, fs } from "zx";

const SCRIPT = "redact-phi.applescript";
const HOMEBREW_INSTALLER =
  "https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh";

/** The folder to add to Raycast as a Script Commands directory. */
export function scriptCommandsDir(home = os.homedir()): string {
  return path.join(home, ".config", "intus-redact", "raycast");
}

/** Copies the Script Command to where Raycast will be pointed. */
export async function placeScript(
  from: string,
  dir = scriptCommandsDir(),
): Promise<string> {
  const target = path.join(dir, SCRIPT);
  await fs.ensureDir(dir);
  await fs.copyFile(path.join(from, SCRIPT), target);
  await fs.chmod(target, 0o755);
  return target;
}

async function has(command: string): Promise<boolean> {
  return (await $`command -v ${command}`.nothrow().quiet()).exitCode === 0;
}

async function brew(): Promise<string> {
  if (await has("brew")) return "brew";
  for (const candidate of ["/opt/homebrew/bin/brew", "/usr/local/bin/brew"]) {
    if (await fs.pathExists(candidate)) return candidate;
  }
  console.log("Installing Homebrew (it may ask for your password)...");
  const installer = await (await fetch(HOMEBREW_INSTALLER)).text();
  await $({ stdio: "inherit" })`/bin/bash -c ${installer}`;
  return (await fs.pathExists("/opt/homebrew/bin/brew"))
    ? "/opt/homebrew/bin/brew"
    : "/usr/local/bin/brew";
}

if (import.meta.main) {
  if (process.platform !== "darwin") {
    console.error("The redact hotkey only runs on macOS.");
    process.exit(1);
  }
  const brewPath = await brew();
  if (await fs.pathExists("/Applications/Raycast.app")) {
    console.log("Raycast is already installed.");
  } else {
    console.log("Installing Raycast...");
    await $({ stdio: "inherit" })`${brewPath} install --cask raycast`;
  }
  const target = await placeScript(import.meta.dir);
  const baseUrl = process.argv[2];
  if (baseUrl) {
    await $`defaults write care.intus.redact baseUrl ${baseUrl.replace(/\/+$/, "")}`;
  }
  // By path: a just-installed app is not yet known to `open -a` by name.
  await $`open /Applications/Raycast.app`.nothrow();
  console.log(`
Installed ${target}

Three steps need you (see README.md for detail):
  1. Raycast Settings > Extensions > "+" > Add Script Directory > ${path.dirname(target)}
  2. In the same list, find "Redact PHI" and record the hotkey Cmd+Shift+R.
  3. Select some text in Chrome and press Cmd+Shift+R. macOS asks to let Raycast
     control your computer (Accessibility) and your browser; allow both.
     Confirm the page does not reload.
`);
}
