#!/usr/bin/env bun
import { randomBytes } from "node:crypto";
import path from "node:path";
import { $, fs } from "zx";

const REDACT = path.resolve(import.meta.dir, "..");
const WEB_APP = path.join(REDACT, "web-app");
const REDACTOR = path.join(REDACT, "redactor");
const MCP = path.join(REDACT, "mcp");
const ENV_FILE = path.join(WEB_APP, ".env.local");
const POSTGRES = "postgresql@17";
const PYTHON = "python@3.12";
const PORTS = { webApp: 3210, redactor: 3211, mcp: 3212, workos: 4100 };
const WORKOS_CLIENT_ID = "client_local_redact";
const WORKOS_ORGANIZATION_ID = "org_local_intus";

/** The settings a machine needs to run every part with no outside service. */
export function localEnv(): string {
  return [
    "DATABASE_URL=postgres://localhost:5432/redact_dev",
    `REDACT_ENCRYPTION_KEY=${randomBytes(32).toString("base64")}`,
    `REDACT_BASE_URL=http://localhost:${PORTS.webApp}`,
    // The WorkOS emulator, seeded from web-app/workos-emulate.config.yaml.
    "WORKOS_API_KEY=sk_test_default",
    `WORKOS_CLIENT_ID=${WORKOS_CLIENT_ID}`,
    "WORKOS_API_HOSTNAME=localhost",
    `WORKOS_API_PORT=${PORTS.workos}`,
    "WORKOS_API_HTTPS=false",
    `WORKOS_COOKIE_PASSWORD=${randomBytes(32).toString("hex")}`,
    `NEXT_PUBLIC_WORKOS_REDIRECT_URI=http://localhost:${PORTS.webApp}/phi/callback`,
    `REDACT_WORKOS_ORGANIZATION_ID=${WORKOS_ORGANIZATION_ID}`,
    `REDACTOR_URL=http://localhost:${PORTS.redactor}`,
    `REDACTOR_SECRET=${randomBytes(24).toString("hex")}`,
    "",
  ].join("\n");
}

export function parseEnv(text: string): Record<string, string> {
  const pairs = text
    .split("\n")
    .filter((line) => line.includes("=") && !line.trimStart().startsWith("#"))
    .map((line) => {
      const at = line.indexOf("=");
      const value = line.slice(at + 1).trim();
      const quoted = /^(["'])(.*)\1$/.exec(value);
      return [line.slice(0, at).trim(), quoted ? quoted[2] : value];
    });
  return Object.fromEntries(pairs);
}

async function has(command: string): Promise<boolean> {
  return (await $`command -v ${command}`.nothrow().quiet()).exitCode === 0;
}

async function brewPrefix(formula: string): Promise<string> {
  if (!(await has("brew"))) {
    throw new Error("Homebrew is missing. Run `bun run setup` here first.");
  }
  const installed = await $`brew list --versions ${formula}`.nothrow().quiet();
  if (installed.exitCode !== 0) {
    console.log(`Installing ${formula}...`);
    await $({ stdio: "inherit" })`brew install ${formula}`;
  }
  return (await $`brew --prefix ${formula}`.quiet()).stdout.trim();
}

/** Starts Postgres on macOS and makes sure the database exists. */
async function ensureDatabase(databaseUrl: string): Promise<void> {
  const url = new URL(databaseUrl);
  // pg lets a `host` query parameter override the hostname; a path is a socket.
  const host = url.searchParams.get("host") ?? url.hostname;
  const local =
    host.startsWith("/") ||
    ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
  if (!local) {
    throw new Error(
      `DATABASE_URL in ${ENV_FILE} points at ${host}. The local run only uses Postgres on this machine.`,
    );
  }
  const name = url.pathname.slice(1);
  let bin = "";
  if (process.platform === "darwin") {
    bin = `${await brewPrefix(POSTGRES)}/bin/`;
    await $`brew services start ${POSTGRES}`.quiet();
  }
  for (let attempt = 0; attempt < 30; attempt++) {
    if ((await $`${bin}pg_isready -q`.nothrow()).exitCode === 0) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const exists =
    await $`${bin}psql -d postgres -tAc ${`select 1 from pg_database where datname = '${name}'`}`.quiet();
  if (exists.stdout.trim() !== "1") await $`${bin}createdb ${name}`;
}

/** Builds the redactor's Python environment with the small Presidio model. */
async function ensureRedactor(): Promise<string> {
  const venv = path.join(REDACTOR, ".venv");
  const uvicorn = path.join(venv, "bin", "uvicorn");
  if (await fs.pathExists(uvicorn)) return uvicorn;
  const python =
    process.platform === "darwin"
      ? `${await brewPrefix(PYTHON)}/bin/python3.12`
      : "python3";
  console.log("Installing Presidio (one time, needs the internet)...");
  await $`${python} -m venv ${venv}`;
  await $({
    stdio: "inherit",
    cwd: REDACTOR,
  })`${venv}/bin/pip install -q -r requirements-dev.txt`;
  return uvicorn;
}

if (import.meta.main) {
  if (!(await fs.pathExists(ENV_FILE))) {
    await fs.writeFile(ENV_FILE, localEnv(), { mode: 0o600 });
    console.log(`Wrote ${ENV_FILE}`);
  }
  const env = {
    ...process.env,
    ...parseEnv(await fs.readFile(ENV_FILE, "utf8")),
  };
  if (!env.DATABASE_URL)
    throw new Error(`DATABASE_URL is missing in ${ENV_FILE}`);

  await ensureDatabase(env.DATABASE_URL);
  await $({ cwd: WEB_APP, env })`bun run migrate`;
  const uvicorn = await ensureRedactor();

  const run = $({ stdio: "inherit", env });
  const parts = [
    run({
      cwd: WEB_APP,
      env: { ...env, WORKOS_EMULATE_DISABLE_UPDATE_CHECK: "1" },
    })`bun x workos-emulate --port ${PORTS.workos} --seed workos-emulate.config.yaml --interactive-password`,
    run({ cwd: WEB_APP })`bun run dev`,
    run({
      cwd: REDACTOR,
      env: { ...env, REDACTOR_MODEL: "en_core_web_sm" },
    })`${uvicorn} api.index:app --port ${PORTS.redactor}`,
    run({
      cwd: MCP,
      env: { ...env, PORT: String(PORTS.mcp) },
    })`bun src/local.ts`,
  ];
  console.log(`
Web app:   http://localhost:${PORTS.webApp}/phi
MCP:       http://localhost:${PORTS.mcp}/mcp
Sign in:   ana@intus.care / test1234 (WorkOS emulator on port ${PORTS.workos})
Nothing here calls an outside service.
Press Ctrl+C to stop.
`);
  const stop = async () => {
    // zx throws when asked to kill a part that has already exited.
    await Promise.allSettled(parts.map(async (part) => part.kill("SIGINT")));
  };
  let interrupted = false;
  process.on("SIGINT", () => {
    interrupted = true;
    stop();
  });
  // The parts only make sense together, so one stopping stops them all.
  await Promise.race(parts.map((part) => part.nothrow()));
  await stop();
  await Promise.allSettled(parts);
  if (!interrupted) {
    console.error("A part stopped, so the rest were stopped too. See above.");
    process.exit(1);
  }
}
