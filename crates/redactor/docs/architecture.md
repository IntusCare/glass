# Architecture

How the four parts of `crates/redactor` fit together, what each one holds, and who may call it. Words with a capital letter (Redaction, Context, Access log, Recovery, Dematerialization) are defined in the root [`GLOSSARY.md`](../../../GLOSSARY.md). The reasons behind the harder choices are in [`docs/adr`](../../../docs/adr).

![The parts of redactor and how they call each other](./diagrams/architecture.svg)

## The parts

| Part | What it is | What it holds |
| --- | --- | --- |
| [`web-app`](../web-app) | Next.js app: the HTTP API and the link page | The only part that reads or writes the database and the only one that holds the encryption key |
| [`mcp`](../mcp) | MCP server with three tools for agents | Nothing. It forwards the caller's token to `web-app` |
| [`censor`](../censor) | Python service around Microsoft Presidio | Nothing. Text in, spans out, no text logged |
| [`mac-app`](../mac-app) | Raycast Script Command in AppleScript | A device token in the macOS Keychain |

The [`eng-redact`](../../skillset/skillset/eng/eng-redact/SKILL.md) skill is the fifth piece. It tells an agent to call the `mcp` tools before writing anything that may hold PHI into a shared place.

## Who may call what

Every request to `web-app` names a person. There is no service account.

| Caller | Presents | Checked by `web-app` |
| --- | --- | --- |
| A person in a browser | WorkOS AuthKit session cookie | Session is valid and the user is an active member of the Intus organization |
| The hotkey | Device token (`Bearer phi_...`), valid 90 days | Token is known, not expired, not revoked, and its owner is still an Intus member (answer cached for five minutes) |
| An agent, through `mcp` | WorkOS OAuth access token | Signature against the AuthKit domain's keys, then Intus membership |
| `web-app`, calling `censor` | Shared secret | Compared in constant time by `censor` |

Any signed-in Intus member may open any Redaction link. The link is an identifier, not a secret ([ADR 0001](../../../docs/adr/0001-redaction-link-is-an-identifier.md)).

## What is stored

Everything is in one Postgres database, written only by `web-app`.

| Table | Holds | Encrypted |
| --- | --- | --- |
| `redactions` | One row per Redaction: its token, its Context, who made it, the text | Text |
| `contexts` | The surrounding document: title, address, body | Title, address and body |
| `access_log` | Every view, copy, Recovery and Dematerialization, with who and when | No, it holds no PHI |
| `feedback_labels` | "This is not PHI" and "This should have been redacted automatically" | No |
| `device_sign_ins` | One-time codes for the hotkey's first sign-in | Poll secret is stored as a hash |
| `device_tokens` | Hotkey tokens | Stored as a hash |

Encryption is AES-256-GCM with a key that lives only in the `web-app` settings (`REDACT_ENCRYPTION_KEY`). A copy of the database without that key shows no PHI. The cost is that the database cannot search inside Redaction text.

A Context is stored as PHI and is never copyable from the link page ([ADR 0002](../../../docs/adr/0002-context-is-stored-as-phi-and-never-copyable.md)). Dematerialization erases the Redaction's text and the body of its Context, and keeps the row and the Access log.

## Where it runs

| Part | Local run (`mise run redact`) | Production design |
| --- | --- | --- |
| `web-app` | `localhost:3210` | Vercel project, `apps.intus.care/phi` |
| `censor` | `localhost:3211`, small Presidio model | Its own Vercel project, large model ([ADR 0004](../../../docs/adr/0004-large-presidio-model-on-vercel-large-functions.md)) |
| `mcp` | `localhost:3212/mcp` | Its own Vercel project |
| Database | Postgres on your machine, `redact_dev` | Hosted Postgres |
| Sign-in | WorkOS emulator on `localhost:4100` | WorkOS, environment `glass` |

Nothing is deployed yet. Production mode refuses to start until `REDACT_BAA_SIGNED=true`, which is set only once the BAAs with the hosting and database providers are signed.

## Known gaps

- Locally, an agent signs in to `mcp` with a hotkey device token. The WorkOS emulator's OAuth tokens are not accepted yet.
- The hotkey has been tested in TextEdit and Chrome only.
