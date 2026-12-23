# g-redact: redact PHI behind a link

Status: needs-triage

## Problem

PHI ends up in Slack, Jira, PRs, and agent output. People need a fast way to replace it with a link that only Intus staff can open, and agents need the same as tools.

## Solution

A new crate, `crates/redact`, with four parts, plus a skill in `crates/skillset`. Vocabulary is in the root `GLOSSARY.md` (PHI redaction). Decisions with trade-offs are in `docs/adr/0001` to `0004`.

| Part | What it is | Runs on |
| --- | --- | --- |
| `web-app` | Next.js: link page, HTTP API, sign-in (WorkOS AuthKit), Supabase Postgres | Vercel |
| `mcp` | MCP server exposing the tools; calls the `web-app` HTTP API | Vercel, own project |
| `redactor` | Python, Microsoft Presidio with `en_core_web_lg`; text in, spans out | Vercel, own project |
| `mac-app` | Raycast Script Command (one AppleScript file) and a setup script | The user's Mac |

The `apps/*` and `packages/*` rule in `AGENTS.md` is removed as part of this work.

## URLs

- Until DNS exists, the base URL is the Vercel URL. It keeps working forever and serves the same pages.
- Final form: POST `https://apps.intus.care/phi`, link `https://apps.intus.care/phi/{token}`. The token is a UUID v4.
- The base URL is one setting in the script and the skill.

## Hotkey flow (`mac-app`)

Bound to Cmd+Shift+R in Raycast (ADR 0003).

1. Save the current clipboard.
2. If no token is in the macOS Keychain: open the `web-app` sign-in page with a one-time code, poll until sign-in finishes, store the returned token in the Keychain. The token is issued by our server, valid 90 days, revocable.
3. Copy the selection.
4. Capture the Context before replacing anything, without disturbing the selection (select-all or Cmd+L would lose it): read the text of the focused field through the macOS Accessibility API, falling back to the selection alone; in Chrome, Safari, Arc, Edge and Brave ask the browser for the address of the front tab. In Firefox and outside a browser the Context is identified by app name plus window title.
5. POST the selection and Context with curl. The server returns the token.
6. Replace the selection with the Redaction link.
7. Restore the saved clipboard.

On any failure (server unreachable, sign-in cancelled) the selection is left untouched, the clipboard is restored, and a macOS notification is shown. Text is never replaced unless a link came back.

## Setup (`mac-app`)

A setup script installs Homebrew if missing, installs Raycast with Homebrew if missing, and places the script where Raycast finds it. Written directions cover the manual steps: add the script folder in Raycast, record Cmd+Shift+R, then press it in Chrome to confirm the page does not reload.

## Link page (`web-app`)

- Page title is `⋅PHI⋅`, so link previews reveal nothing. A visitor who is not signed in sees only a sign-in page with that title.
- Readers must be members of the Intus WorkOS organization (ADR 0001).
- One page per Context. Each Redaction from that Context is a row with a checkbox and a copy button; the opened token's row is highlighted. The Context is the parent in the checkbox tree and shows only its title and address (ADR 0002).
- "Copy whole text" copies all Redactions on the page joined together. Checked rows can be copied together.
- Access log on the page, visible to every reader: page views, each copy (with which Redactions), each Recovery, each Dematerialization.
- Two Feedback label buttons per Redaction: "this is not PHI" and "this should have been redacted automatically". They record an example and change nothing else.
- Out of scope: browsing other Redactions by the same user, a user switcher, editing with history.

## MCP tools (`mcp`)

Agents sign in with the MCP OAuth flow backed by WorkOS, so every call is tied to a named person. No shared key.

- `redact range`: takes the full text plus a start and end position, stores the rest as Context, returns the text with the Redaction link in place.
- `redact clob`: sends the text to the `redactor`, redacts every span it finds, returns the text with links in place.
- `recover clob`: Recovery. Replaces Redaction links with their text for any signed-in Intus user's agent, logged per Redaction.
- Dematerialization is not an MCP tool.

The agent's model reads the raw text before calling a tool. The tools clean what an agent writes out; they do not hide PHI from the agent.

## Redactor

- Accepts calls only from `web-app`, authenticated by a shared secret held in both Vercel projects.
- Stores nothing and does not log text.
- Model is one setting. The build uses `en_core_web_lg` and falls back to `en_core_web_md` with a visible warning when Large Functions is unavailable (ADR 0004).
- If it is down, only `redact clob` fails, with a clear error.

## Storage

- Supabase Postgres, used only as a database (sign-in stays with WorkOS). `web-app` connects through the Supabase connection pooler. `web-app` encrypts each Redaction's text and each Context before writing; the key lives only in Vercel settings.
- No automatic expiry.
- Dematerialization (p2): any signed-in Intus user may dematerialize a Redaction on the link page after typing its text (the full text up to 40 characters, the first 40 beyond that). The text is removed, along with the text stored in its Context; the Access log remains.

## Skill

`eng-redact` in `crates/skillset`: before writing PHI into anything shared (a PR, ticket, Slack message, commit, log), call `redact range` or `redact clob` and write the Redaction link. Call `recover clob` only when the user asks to see the original.

## Blocked on Intus

- Signed BAAs with Vercel and Supabase. Until then the deployment holds synthetic text only, and the server refuses production mode without a setting that says the BAAs are in place.
- Vercel Large Functions enabled for the `redactor` project.
- DNS record for `apps.intus.care`.

## Unverified

- Whether Raycast's hotkey beats a browser's Cmd+Shift+R. Not tested on a Mac.
- Vercel cold-start time for the `redactor`. Local measurement on one core: about 4 s cold, 25 ms warm for a paragraph.
- Whether the Intus Vercel account is eligible for Large Functions.
