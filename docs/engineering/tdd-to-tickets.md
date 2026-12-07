## What it does

`tdd-to-tickets` takes a TDD on Confluence and a Jira epic, and files the tickets that build the design under that epic, with `Blocks` links between them. It reads the TDD, the PRD behind it, and every comment on both, so decisions settled in review threads make it into the tickets.

Coverage is checked in both directions before anything is filed. Every requirement from the PRD, every piece of the TDD's design, and every comment decision maps to at least one ticket, and every ticket maps back to at least one requirement. Gaps get a ticket; tickets with nothing behind them get dropped.

## When to reach for it

Type `/eng-tdd-to-tickets <TDD link> <epic key or link>`, or the [agent](https://www.aihero.dev/ai-coding-dictionary/agent) reaches for it automatically when you ask for a TDD to be broken into tickets. With either argument missing, it asks for it. Being picked automatically never files anything: it shows you the plan and waits for a yes.

| Your situation | Reach for |
| --- | --- |
| You have a PRD and no design yet | [prd-to-tdd](https://aihero.dev/skills-prd-to-tdd) |
| The TDD is reviewed and the epic exists | `tdd-to-tickets` |
| The plan lives in a conversation or local spec, not Confluence | [to-tickets](https://aihero.dev/skills-to-tickets) |
| A ticket is filed and you want to start it | [workon](https://aihero.dev/skills-workon) |

## Prerequisites

An Atlassian MCP server connected to `intuscare.atlassian.net`, with permission to create issues and issue links in the epic's project. The skill stops if none is connected.

## Small and atomic

Each ticket is one change: one pull request, reviewable in one sitting, mergeable on its own without breaking `main`. Tests ride along in the acceptance criteria rather than getting their own tickets. Shared foundations (a schema change, a permission) are their own tickets that the rest are blocked by, and a `Blocks` link exists only where one ticket truly needs what another produces, so as much work as possible can start in parallel.

Each ticket also carries a **QA acceptance criteria** section: a few bullets of the form "Layer: what must be proven", covering role denials, the patient boundary and regressions. Role criteria follow the feature: a read-only feature says a Read-only caller succeeds and only a caller with no access is refused, while a write action refuses Read-only too, with the code and message named. Links read the way Jira shows them: a ticket "is blocked by" what it depends on.

An open question in the TDD never gets answered by a ticket. It becomes a small spike whose deliverable is the decision, and the tickets it affects wait on it.

## Common questions

**Will it duplicate tickets already in the epic?**

No. It reads the epic's existing children first and counts what they cover. New tickets cover only what is left, and link to the existing ones where they depend on them.

**Can I give it the PRD instead of the TDD?**

It will look for the TDD that covers the PRD and confirm it with you. Without a TDD there is nothing to cut; write one with [prd-to-tdd](https://aihero.dev/skills-prd-to-tdd) first.

## It's working if

- The plan it shows you includes a requirement-to-ticket matrix with no empty rows.
- Each filed ticket links to the TDD section it came from and lists acceptance criteria a reviewer can check.
- The epic's dependency view shows several tickets with nothing blocking them, not one long chain.

## Where it fits

A chain step: [prd-to-tdd](https://aihero.dev/skills-prd-to-tdd) writes the design, `tdd-to-tickets` cuts it into work, and [workon](https://aihero.dev/skills-workon) starts each ticket. For the whole map, see [ask-matt](https://aihero.dev/skills-ask-matt).
