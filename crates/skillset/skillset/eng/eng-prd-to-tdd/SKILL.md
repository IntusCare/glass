---
name: eng-prd-to-tdd
description: Draft a technical design document (TDD) from a Confluence PRD, using the smart TDD template for the PRD's class (CareHub, PaceEMR, Data, or IRIS). Use when the user wants a TDD, tech design, or design doc written from a PRD, or gives a PRD link and asks for its technical design.
---

Turn one PRD into a first-draft TDD that reads like the team's own TDDs for that kind of work. The smart template for the PRD's class decides the sections, their order, and what goes in each; the PRD decides the content. Anything the PRD cannot answer becomes an open question, never an invention.

Confluence lives at `intuscare.atlassian.net`. Use it as the `cloudId` for every Atlassian MCP call. If no Atlassian MCP server is connected, stop and tell the user to connect one.

## 1. Read the PRD

Take the PRD from the user's argument: a Confluence URL, a page ID, or a title to search for. Read it with `getConfluenceContent` (`content_format: markdown`, `detail: full`). Also read its child pages whose titles show they belong to it (answered questions, change logs, appendices), and note any Jira epic or ticket keys it names.

Then read the PRD's comments, footer and inline, resolved and open, with replies: `executeRead` with `listConfluenceComments` (`content-id`, `include-replies: true`). Product answers often live only in those threads ("no external fulfillment in v1", "no import needed"). Where a comment answers a question the body leaves open, or overrides the body, the latest answer from the PRD's owner wins; cite it in the design.

If the PRD is archived, deprecated, or superseded, say so and ask whether to continue or switch to the page that replaced it.

## 2. Pick the class

The class picks the template. Decide it in this order, stopping at the first that applies:

1. The user named it.
2. The PRD is in the CareHub On MedPlum space (`CHOMP`), or is about the Medplum/FHIR rewrite: **PaceEMR** (also called CHOMP).
3. The PRD is about risk adjustment, HCC suspecting, coded conditions, RAF, CMS risk files (MAO-004, MOR, MMR), Pre-Encounter Prep, or the IRIS app: **IRIS**.
4. The PRD is in the Data & Infrastructure space (`IDI`), or its deliverable is a pipeline, a dbt model, a Snowflake or DataHub change, a generated file for a state or CMS, or a Sigma report: **Data**.
5. Otherwise: **CareHub**.

Tell the user the class you picked and the one signal that decided it. Stop and wait for the user to confirm this choice. If two rules point different ways (a CareHub feature whose deliverable is a Sigma report, say), ask which team will build it and use that team's class.

## 3. Load the smart template

Search Confluence with CQL `label = "smart-tdd-template" AND label = "tdd-class-<class>"`, where `<class>` is `carehub`, `paceemr`, `data`, or `iris`. Read the page in full as markdown. If no page matches, stop and tell the user: there is no template to follow, and a TDD written without one would not match the team's shape.

The template has four parts. **Class conventions** are facts to assume unless the PRD says otherwise. The **skeleton** gives every section heading of the output, in order. Each `Generator:` blockquote under a heading is an instruction to you about that section; it never appears in the output. The **quality checklist** is what step 7 checks against.

## 4. Check for an existing TDD

Search Confluence for a TDD that already covers this PRD: pages with "TDD" or "design" in the title that name the PRD's title or link to its page. If one exists, show it to the user and ask whether to write a fresh draft anyway, extend that one, or stop.

If two PRDs describe the same feature (a revision and its predecessor, say), work from the newer one and say which you used.

## 5. Study what already exists

The team designs by extending what is already built, so a TDD that starts from a blank page diverges from theirs. Before designing, read:

1. **Pages the PRD links to** that describe existing systems: sibling PRDs, architecture pages, vendor docs, data dictionaries. Skip links marked `[OLD]`, archived, or deprecated.
2. **Two or three related TDDs** in the template's TDD space: the feature this one most resembles, the one that owns a module this feature touches, and any parent TDD whose mechanism this feature relies on (an access model, a shared order lifecycle, a shared pipeline). Search by the PRD's key nouns.

From them, note what you can reuse: the slice, model, table, resource, permission, job, or script that already does part of the work. Default to extending those over creating new ones, and say in the design which existing piece each part builds on. Where you cannot confirm something exists, say so as an open question rather than assuming either way.

Then decide the TDD's **shape** before writing. Check them in this order:

- **Scoped child.** Search for a parent TDD that already owns the mechanism this feature depends on (an access or identity model, a shared order lifecycle, a shared pipeline). If one exists, write a short TDD that cites the parent, states which of its decisions this feature relies on, and covers only what this feature adds. Do not redesign the parent, and do not split: the parent is the foundation.
- **Split.** Only when no parent exists and the PRD spans several areas the team would build separately (platform pieces such as infrastructure, access management, ingestion, and documentation): tell the user the TDDs you would write, one per area, and draft the foundational one first unless they pick another.
- **Single.** Otherwise, one TDD for the PRD.

**Inherited decisions are inputs, not proposals.** A data model the PRD links to, a decision recorded in a parent or sibling TDD, and an explicit product choice in the PRD (a term, a single-select versus multi-select, an empty state) all stand. Design within them. If you think one is wrong, keep it in the design and raise the disagreement as an open question with your reasoning; never silently replace it.

## 6. Write the TDD

Follow the skeleton: its headings, in its order, with nothing added at the top level. Sections the template marks optional or conditional are deleted when they do not apply, not left as placeholders. For each section, do what its `Generator:` block says, drawing on the PRD, the class conventions, and what step 5 found.

- **Trace requirements.** Every functional requirement, user story, and acceptance criterion in the PRD maps to at least one place in the design. Name them the way the PRD does, so a reviewer can follow each one across.
- **Decide, then say why.** Where the PRD leaves a technical choice open and the class conventions settle it, make the conventional choice and state it as a decision. Where neither settles it, list the options with their trade-offs and recommend one.
- **Never invent facts.** Owners, reviewers, ticket keys, dates, vendor behaviour, table names that do not exist yet, and volumes the PRD does not give are open questions or clearly marked placeholders (`TBD: owner`), never guesses written as fact.
- **Keep the PRD's scope, and the team's.** Out-of-scope items in the PRD stay out of the design; mention them only where the design must leave room for them. Design only the layers the building team owns: a data-led TDD does not design the app's front end, and an app TDD does not design the data pipeline that feeds it, beyond the interface between them.
- **Stay lean.** Match the length and depth of the related TDDs from step 5, not the PRD's. Prefer the simplest design that meets the requirements: no extra models, jobs, tables, or abstractions without a requirement that needs them. A TDD is a design for engineers: data model, flows, interfaces, permissions, failure cases, rollout, and tests, not a restatement of the PRD's motivation.

## 7. Self-check

Run the template's quality checklist against the draft and fix every item that fails. Then list the decisions inherited in step 5 (from the PRD, its comments, its linked data model, and parent or sibling TDDs) and check the draft against each one: anywhere the draft departs from one, put the inherited choice back and move your alternative to an open question. When related TDDs differ in a convention (a permission model, say), follow the newest one, since conventions change over time. Then check the draft against the PRD once more: any requirement with no home in the design is either added or listed under open questions with the reason. Finally, cut anything that is not needed: a section that does not apply, a component with no requirement behind it, or a paragraph that restates the PRD.

## 8. Deliver

Write the TDD as markdown to a local file named `<prd-title-slug>-tdd.md` in the current directory (or the path the user gave), and tell the user where it is, the class and template used, and the open questions that most need an answer.

Then ask whether to publish it to Confluence. Publish only on a yes: create it as a **draft** page (`draft: true`) in the PRD's space, titled `TDD: <feature name>`, under the parent the user names or else beside the PRD. Never publish without asking: a page in a team space is visible to everyone who can see that space.
