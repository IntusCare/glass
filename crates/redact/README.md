# redact

Replaces PHI with a Redaction link that only Intus staff can open. Four parts: `web-app` (the link page and HTTP API), `mcp` (tools for agents), `redactor` (Presidio detection) and `mac-app` (the Cmd+Shift+R hotkey). The design is in [`.scratch/g-redact/spec.md`](../../.scratch/g-redact/spec.md).

## Run it on your Mac, offline

One command sets up and starts everything. It needs the internet the first time only, to install Postgres, Python and the Presidio model through Homebrew. After that it runs with no connection.

You need [Homebrew](https://brew.sh) and [Bun](https://bun.sh) installed first.

```sh
bun install
bun run redact
```

It starts:

| Part | Address |
| --- | --- |
| Web app | http://localhost:3210/phi |
| Redactor (small Presidio model) | http://localhost:3211 |
| MCP endpoint | http://localhost:3212/mcp |
| WorkOS emulator | http://localhost:4100 |
| Postgres, database `redact_dev` | localhost:5432 |

Sign-in runs through [`@workos/emulate`](https://www.npmjs.com/package/@workos/emulate), a local stand-in for WorkOS seeded from [`web-app/workos-emulate.config.yaml`](./web-app/workos-emulate.config.yaml). Sign in as `ana@intus.care` or `ben@intus.care` with the password `test1234`. `outsider@example.com` signs in but is refused, because they are not in the Intus organization.

Settings are written once to `web-app/.env.local`, which git ignores. Delete that file to start over with a new encryption key; Redactions stored under the old key can then no longer be read.

Use synthetic text only. This setup is for trying the product, not for real PHI.

### Try the hotkey against it

```sh
cd crates/redact/mac-app
bun run setup http://localhost:3210
```

Then follow the directions it prints to add the Script Command to Raycast.

- If Raycast was just installed, macOS asks once whether to open an app downloaded from the internet. Accept it.
- The first press of Cmd+Shift+R makes macOS ask to let Raycast use Accessibility (System Settings, needs your Mac password) and to control System Events. Allow both, then press again.
- The first press also opens the local sign-in page in your default browser, which may not be the browser you signed in with above.

## Run the checks

`bun run check` needs a second database for the API tests. Create it once:

```sh
createdb redact_test
```
