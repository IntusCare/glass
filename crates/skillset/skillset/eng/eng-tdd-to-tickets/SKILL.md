---
name: eng-tdd-to-tickets
description: Cut a Confluence TDD into small, atomic Jira tickets under an epic, with blocking links between them, covering every requirement of the TDD, its PRD, and the comments on both. Use when the user wants a TDD or tech design broken into tickets, stories, or a backlog in a Jira epic, or gives a TDD link and an epic and asks for tickets.
---

Turn one TDD into the set of Jira tickets that builds it, filed under one epic. Every requirement in the TDD and in the PRD behind it lands in at least one ticket, every ticket traces back to at least one requirement, and each ticket names the tickets it is blocked by.

Confluence and Jira live at `intuscare.atlassian.net`. Use it as the `cloudId` for every Atlassian MCP call. If no Atlassian MCP server is connected, stop and tell the user to connect one.

## 1. Get the inputs

The skill takes two arguments: the TDD (a Confluence URL, page ID, or title) and the epic (a Jira key or browse URL). If either is missing, ask the user for whichever is missing in one message and wait. Do not guess an epic from the TDD's text.

If the first argument turns out to be a PRD rather than a TDD, search Confluence for the TDD that covers it (pages with "TDD" or "design" in the title that name or link to the PRD). Show the user what you found and confirm before going on; with no match, ask for the TDD link.

## 2. Read the TDD

Read the page with `getConfluenceContent` (`content_format: markdown`, `detail: full`), plus any child pages that belong to it (appendices, decision logs, answered questions).

Then read every comment on it, footer and inline, open and resolved, with replies: `executeRead` with `listConfluenceComments` (`content-id`, `include-replies: true`), paging until there are no more. Reviewers settle design questions in these threads, and an inline comment often narrows or overrides the sentence it is anchored to. Where a comment changes the design, the latest word from the TDD's author or the person who resolved the thread wins.

If the TDD is still a draft, archived, or marked superseded, say so and ask whether to continue.

## 3. Read the PRD

Find the PRD the TDD was written from: the link in its header, overview, or references. If the TDD links none or several, ask the user which one. Read it and its child pages the same way, then read all of its comments, footer and inline, open and resolved, with replies. Product decisions often live only in those threads ("no import needed", "single-select is fine for v1"). The latest answer from the PRD's owner wins over the body.

## 4. Read the epic

Call `getJiraIssue` for the epic. Note its project, summary, and status; if it is done or closed, say so and ask whether to continue. Then list the tickets already under it with `searchJiraIssuesUsingJql` (`parent = <EPIC>`), reading each one's summary, description, status, and issue links.

Existing tickets are part of the plan, not noise. A requirement an existing ticket already covers is covered; do not file a duplicate. Where an existing ticket covers part of a requirement, the new ticket covers only the rest and links to it.

Look up the issue types the project allows (`discover` for the project's issue type metadata). Use the type the epic's existing children use; otherwise `Story`, falling back to `Task`.

## 5. List the requirements

Before cutting anything, build one numbered list of everything that must be true when the epic is done. Each entry gets an ID, a one-line statement, and its source.

- **From the PRD:** every functional requirement, user story, acceptance criterion, and non-functional requirement (performance, security, audit, accessibility), named the way the PRD names them.
- **From the TDD:** every piece of the design: each data model or schema change and its migration, endpoint or interface, permission, job or pipeline step, UI surface, failure case and how it is handled, feature flag, backfill, observability (logs, metrics, alerts), rollout step, and cleanup step (removing a flag or an old path).
- **From the comments:** every decision that adds, removes, or changes one of the above. Apply it to the entry it changes and cite the comment.

Leave out anything either document marks out of scope, and anything a comment removed. Keep the TDD's open questions in a separate list.

## 6. Cut the tickets

A good ticket is **small and atomic**: one change, one pull request, reviewable in one sitting, and mergeable on its own without breaking `main`. If a ticket needs "and" to describe, or would take one engineer more than about two days, split it. If two tickets cannot be merged one without the other, merge them.

- **Follow the TDD's seams.** Cut along the design's own components and layers (migration, model, endpoint, job, screen), and slice a large component by behaviour (create, then edit, then delete) rather than by file.
- **Shared foundations stand alone.** A schema change, permission, or shared interface that several tickets need is its own ticket, which the others are blocked by.
- **Tests ship with the code.** Each ticket's acceptance criteria include the tests that prove it. Do not file separate "write tests" tickets; a cross-cutting end-to-end or load test the TDD calls for is the exception.
- **Role checks follow the feature.** Where the repo has an access model (roles, modules), derive each ticket's role acceptance criteria from what the feature does, never from a template line pasted into every ticket. A read-only feature (print, record detail, search, list) says a Read-only caller succeeds and only a caller with no access is refused. A write action (create, amend, cancel, sign) says a Read-only caller is refused as well. Every refusal criterion names the error code and message the caller sees, so a test can pin them.
- **List what "every" and "all" cover.** An acceptance criterion that says "every", "all", or "each" names the members in scope (the four actions, the three endpoints), so a reviewer can check the list rather than guess it.
- **Rollout is work.** Flag creation, backfills, data migrations, dashboards and alerts, and flag removal each get a ticket where the TDD calls for them.
- **Open questions are not answered by tickets.** An open question that blocks work becomes a small spike ticket whose deliverable is the decision, and the tickets it affects are blocked by it. Never pick an answer and bake it into a ticket.
- **Never invent facts.** Assignees, estimates, sprints, and dates stay empty unless the TDD or PRD states them.

Each ticket has:

- **Summary:** an imperative line naming the change (`Add discharge_reason column to enrollment`).
- **Description,** in markdown:
  - **Context:** one or two sentences on why, with links to the TDD section and, where relevant, the PRD section or comment it comes from.
  - **Scope:** what to build, specific enough that an engineer who has not read the TDD can start. Name the existing module, table, or resource it extends.
  - **Acceptance criteria:** a checklist, each item checkable by a reviewer, including the tests.
  - **QA acceptance criteria:** 4 to 8 bullets, each `Layer: what must be proven`, where the layer is unit, component, integration, e2e, or manual. Pick the cheapest layer that can prove the behaviour; use e2e only with a stated reason ("because only the real Medplum proves the stored result"), and write `E2E: none. Manual: none.` when neither applies. Cover, as the ticket's behaviour calls for: role denials (per the role rule above), the patient boundary (another patient's id is refused and nothing is written), and regression cases for behaviour the ticket touches. Follow the repo's own QA rules where it has them (for example a "Before a ticket goes to IN QA" section in its `AGENTS.md`). Example: `Integration: a Read-only caller is refused record (FORBIDDEN, "Immunizations Write access required"), nothing written.`
  - **Out of scope:** what a reader might assume is included but belongs to another ticket (name that ticket).
  - **Requirements:** the IDs from step 5 this ticket covers.
- **Blocked by:** the tickets that must merge first. Add an edge only when this ticket needs code, schema, or a decision the other produces; never to express a preferred order. The graph must have no cycles, and as many tickets as possible should start with nothing blocking them.

## 7. Check coverage

Build a matrix of requirement ID to ticket(s), counting existing tickets from step 4. Then check:

1. Every requirement maps to at least one ticket. Add a ticket for any that do not.
2. Every ticket maps to at least one requirement. Drop any that do not: work nobody asked for.
3. Every acceptance criterion in the PRD appears, in substance, in some ticket's acceptance criteria.
4. Every comment decision from steps 2 and 3 is reflected where it applies.
5. The dependency graph is acyclic and every "blocked by" names a real ticket in the plan or the epic.
6. No ticket fails the size test in step 6.

## 8. Confirm the plan

Show the user the plan before writing anything to Jira: a table of tickets in dependency order (number, summary, blocked by, requirement IDs), the existing tickets you are counting as coverage, the spike tickets and the open questions behind them, and any requirement you could not place with the reason. Ask whether to file them, and wait. Apply any changes the user asks for and show the plan again.

## 9. File the tickets

Create the tickets in dependency order, so each blocker exists before the tickets it blocks. For each one, call `createJiraIssue` in the epic's project with the issue type from step 4, the epic as `parent`, and the description as markdown. Record each new key against its plan number.

Then add the dependencies as native links: for each edge, create an issue link of type `Blocks` (`discover` the issue link operation and run it with `executeWrite`). In Jira's `Blocks` type the outward text is "blocks" and the inward text is "is blocked by", and the inward issue is the blocker: `inwardIssue` is the ticket that must merge first, `outwardIssue` is the ticket that depends on it. So a ticket "is blocked by" what it depends on: if B depends on A, then `inwardIssue` = A and `outwardIssue` = B, and B's page shows "is blocked by A". Never put the dependent ticket in `inwardIssue`. Where a new ticket depends on an existing ticket in the epic, link that too. Once all keys exist, replace plan numbers in descriptions (the "Out of scope" lines) with the real keys using `editJiraIssue`.

If a call fails, stop, do not retry blindly (a retry after a timeout can file a duplicate), search the epic for the ticket to see whether it was created, and report what was and was not filed.

## 10. Report

End with:

- The epic link: `https://intuscare.atlassian.net/browse/<EPIC>`.
- Each ticket filed, as `<KEY>: <summary>` with its blockers, in dependency order.
- The tickets that can start now (nothing blocking them).
- The open questions still unanswered, and which spike ticket owns each.
- Anything that could not be filed or linked.
