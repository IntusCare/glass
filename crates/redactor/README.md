# redact

Replaces PHI with a Redaction link that only Intus staff can open. Four parts: `web-app` (the link page and HTTP API), `mcp` (tools for agents), `censor` (Presidio detection) and `mac-app` (the Cmd+Shift+R hotkey). The design is in [`.scratch/g-redact/spec.md`](../../.scratch/g-redact/spec.md).

![The parts of redactor and how they call each other](./docs/diagrams/architecture.svg)

| Read | For |
| --- | --- |
| [docs/architecture.md](./docs/architecture.md) | The parts, who may call what, what is stored and how it is encrypted |
| [docs/flows.md](./docs/flows.md) | The hotkey, first sign-in, agent and link-page flows, with diagrams |
| [docs/api.md](./docs/api.md) | The HTTP API, the MCP tools and every setting |
| [mac-app/README.md](./mac-app/README.md) | Installing and using the hotkey |

## Run it on your Mac

One command sets up and starts everything on your machine. Nothing is deployed and no hosted service is used: the database, sign-in and PHI detection all run locally. The first run downloads Postgres, Python and the Presidio model through Homebrew.

You need [Homebrew](https://brew.sh) and [mise](https://mise.jdx.dev) installed first. mise installs Bun for you.

```sh
mise install
mise run redact
```

| mise task | What it does |
| --- | --- |
| `mise run redact` | Installs packages, then starts every part below |
| `mise run redact:hotkey` | Installs the Cmd+Shift+R hotkey pointed at the local web app (macOS) |
| `mise run redact:check` | Creates the test database if missing, then runs every check |

Without mise, `bun install && bun run redact` does the same.

It starts:

| Part | Address |
| --- | --- |
| Web app | http://localhost:3210/phi |
| Censor (small Presidio model) | http://localhost:3211 |
| MCP endpoint | http://localhost:3212/mcp |
| WorkOS emulator | http://localhost:4100 |
| Postgres, database `redact_dev` | localhost:5432 |

Sign-in runs through [`@workos/emulate`](https://www.npmjs.com/package/@workos/emulate), a local stand-in for WorkOS seeded from [`web-app/workos-emulate.config.yaml`](./web-app/workos-emulate.config.yaml). Sign in as `ana@intus.care` or `ben@intus.care` with the password `test1234`. `outsider@example.com` signs in but is refused, because they are not in the Intus organization.

Settings are written once to `web-app/.env.local`, which git ignores. Delete that file to start over with a new encryption key; Redactions stored under the old key can then no longer be read.

Use synthetic text only. This setup is for trying the product, not for real PHI.

### Try the hotkey against it

```sh
mise run redact:hotkey
```

Then follow the directions it prints to add the Script Command to Raycast.

- If Raycast was just installed, macOS asks once whether to open an app downloaded from the internet. Accept it.
- The first press of Cmd+Shift+R makes macOS ask to let Raycast use Accessibility (System Settings, needs your Mac password) and to control System Events. Allow both, then press again.
- In a browser, the first press also asks to let Raycast control that browser, which is how the page address is read. Nothing visible happens until you allow it.
- The first press also opens the local sign-in page in your default browser, which may not be the browser you signed in with above. The approval code is shown as a notification; look in Notification Center if no banner appears.

## Run the checks

```sh
mise run redact:check
```

The API tests need a second database, `redact_test`, which the task creates if it is missing.
