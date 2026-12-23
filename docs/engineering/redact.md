## What it does

`eng-redact` keeps PHI out of shared places. Before the agent writes text that may hold PHI into a PR, commit, ticket, chat message or log, it swaps each piece for a Redaction link through the `redact` MCP server and writes the links.

The agent never masks or paraphrases PHI by hand. If the tools are not available it stops, because a hand-made mask is neither reversible nor recorded.

## When to reach for it

Type `/eng-redact`, or the agent can reach for it automatically when it is about to write something that may hold PHI. It needs no confirmation to redact. It recovers the original only when you ask.

Reach for it when you paste production data, a support ticket or a clinical note into a session and expect the agent to write about it elsewhere. To redact text yourself on a Mac, use the [Redact PHI hotkey](https://github.com/intuscare/glass/tree/main/crates/redactor/mac-app) instead.

## Prerequisites

The `redact` MCP server must be connected and signed in with your Intus account. Its source is in [`crates/redactor/mcp`](https://github.com/intuscare/glass/tree/main/crates/redactor/mcp).

## The three tools

- `redact_range` replaces one known piece of PHI, given the whole text and where the PHI starts and ends. The rest of the text is stored as the Context.
- `redact_clob` finds PHI automatically with Presidio and replaces every piece. It can miss some, so the agent reads the result and redacts what is left with `redact_range`.
- `recover_clob` puts the PHI back in place of the links, for you to read in the session. Each Recovery is written to the Access log under your name.

## Common questions

**The agent has already seen the PHI. What does redacting it achieve?** The model reads the raw text before it can call a tool, so this does not hide PHI from the model. It stops PHI from being copied onward into places many people and systems can read for years.

**Who can open a Redaction link?** Any signed-in member of the Intus organization. The link itself grants nothing, and its page shows who has viewed, copied or recovered it. See [ADR 0001](https://github.com/intuscare/glass/blob/main/docs/adr/0001-redaction-link-is-an-identifier.md).

**`redact_clob` failed. Is redaction down?** Only automatic detection is. `redact_range` and the hotkey do not use the detector, and the agent falls back to `redact_range`.

**Can the agent delete a Redaction?** No. Dematerialization happens on the link's page, where a person types the text to confirm.

## It's working if

- PRs, tickets and messages the agent writes about real people carry `…/phi/<id>` links where the names and dates would be.
- The agent stops and says so when the `redact` server is not connected.
- Recovered text appears in the session and nowhere else.

## Where it fits

It applies at the last step of any skill that writes outward, such as [eng-workon](https://aihero.dev/skills-workon) commenting on a ticket or [eng-implement](https://aihero.dev/skills-implement) opening a PR.
