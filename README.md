

<!-- picks:start -->

#### all

- **[all-grill](./crates/skillset/skillset/all/all-grill/SKILL.md)**: A relentless interview to sharpen a plan or design, which also creates docs (ADR's and glossary) as we go.
- **[all-grill-no-write](./crates/skillset/skillset/all/all-grill-no-write/SKILL.md)**: A relentless interview to sharpen a plan or design.
- **[all-grill-to-questionnaire](./crates/skillset/skillset/all/all-grill-to-questionnaire/SKILL.md)**: Turn a decision you can't fully answer into a questionnaire for someone else to fill in.
- **[all-teach](./crates/skillset/skillset/all/all-teach/SKILL.md)**: Teach the user a new skill or concept, within this workspace.
- **[all-wait-what](./crates/skillset/skillset/all/all-wait-what/SKILL.md)**: Stop; that last message did not land: re-pitch it.

#### doc

- **[doc-diagram](./crates/skillset/skillset/doc/doc-diagram/SKILL.md)**: Turn an English description (or mermaid source) into a diagram triplet: the source, an editable .excalidraw file you can open on excalidraw.com, and rendered SVG + PNG.
- **[doc-pdf](./crates/skillset/skillset/doc/doc-pdf/SKILL.md)**: Turn any markdown file into a publication-quality PDF.
- **[doc-research](./crates/skillset/skillset/doc/doc-research/SKILL.md)**: Investigate a question against high-trust primary sources and capture the findings as a Markdown file in the repo.

#### eng

- **[eng-architecture-design](./crates/skillset/skillset/eng/eng-architecture-design/SKILL.md)**: Shared vocabulary for designing deep modules.
- **[eng-architecture-review](./crates/skillset/skillset/eng/eng-architecture-review/SKILL.md)**: Scan a codebase for deepening opportunities, present them as a visual HTML report, then grill through whichever one you pick.
- **[eng-benchmark](./crates/skillset/skillset/eng/eng-benchmark/SKILL.md)**: Web performance regression detection.
- **[eng-debug](./crates/skillset/skillset/eng/eng-debug/SKILL.md)**: Diagnosis loop for hard bugs and performance regressions.
- **[eng-deslop-dry](./crates/skillset/skillset/eng/eng-deslop-dry/SKILL.md)**: Find worthwhile shared-code extractions in recent work.
- **[eng-deslop-test](./crates/skillset/skillset/eng/eng-deslop-test/SKILL.md)**: Find low-value or duplicate tests and the test-only code they keep alive.
- **[eng-dx-review](./crates/skillset/skillset/eng/eng-dx-review/SKILL.md)**: Live developer experience audit.
- **[eng-grill-mega](./crates/skillset/skillset/eng/eng-grill-mega/SKILL.md)**: Plan a huge chunk of work (more than one agent session can hold) as a shared map of decision tickets on your issue tracker, and resolve them one at a time until the way to the destination is clear.
- **[eng-implement](./crates/skillset/skillset/eng/eng-implement/SKILL.md)**: Implement a piece of work based on a spec or set of tickets.
- **[eng-implement-mega](./crates/skillset/skillset/eng/eng-implement-mega/SKILL.md)**: Implement the result of /to-spec and /to-tickets in code.
- **[eng-model](./crates/skillset/skillset/eng/eng-model/SKILL.md)**: Build and sharpen a project's domain model.
- **[eng-prd-to-tdd](./crates/skillset/skillset/eng/eng-prd-to-tdd/SKILL.md)**: Draft a technical design document (TDD) from a Confluence PRD, using the smart TDD template for the PRD's class (CareHub, PaceEMR, Data, or IRIS).
- **[eng-redact](./crates/skillset/skillset/eng/eng-redact/SKILL.md)**: Keep PHI out of shared places by replacing it with Redaction links.
- **[eng-retro](./crates/skillset/skillset/eng/eng-retro/SKILL.md)**: Conduct a retrospective on a coding session.
- **[eng-setup-ts-deep-modules](./crates/skillset/skillset/eng/eng-setup-ts-deep-modules/SKILL.md)**: Wire dependency-cruiser into a TypeScript repo so each package is a deep module, with implementation hidden in subfolders and reachable only through its entry-point files.
- **[eng-tdd-to-tickets](./crates/skillset/skillset/eng/eng-tdd-to-tickets/SKILL.md)**: Cut a Confluence TDD into small, atomic Jira tickets under an epic, with blocking links between them, covering every requirement of the TDD, its PRD, and the comments on both.
- **[eng-test-first](./crates/skillset/skillset/eng/eng-test-first/SKILL.md)**: Test-driven development.
- **[eng-to-spec](./crates/skillset/skillset/eng/eng-to-spec/SKILL.md)**: Turn the current conversation into a spec and publish it to the project issue tracker: no interview, just synthesis of what you've already discussed.
- **[eng-to-tickets](./crates/skillset/skillset/eng/eng-to-tickets/SKILL.md)**: Break a plan, spec, or the current conversation into a set of tracer-bullet tickets, each declaring its blocking edges, published to the configured tracker (edges as text in one file per ticket locally, or native blocking links on a real tracker).
- **[eng-workon](./crates/skillset/skillset/eng/eng-workon/SKILL.md)**: Start work on a Jira ticket by creating or switching to its branch and moving the ticket to In Progress.

#### meta

- **[meta-careful](./crates/skillset/skillset/meta/meta-careful/SKILL.md)**: Safety guardrails for destructive commands.
- **[meta-context-restore](./crates/skillset/skillset/meta/meta-context-restore/SKILL.md)**: Restore working context saved earlier by /context-save.
- **[meta-context-save](./crates/skillset/skillset/meta/meta-context-save/SKILL.md)**: Save working context.
- **[meta-freeze](./crates/skillset/skillset/meta/meta-freeze/SKILL.md)**: Restrict file edits to a specific directory for the session.
- **[meta-guard](./crates/skillset/skillset/meta/meta-guard/SKILL.md)**: Full safety mode: destructive command warnings + directory-scoped edits.
- **[meta-unfreeze](./crates/skillset/skillset/meta/meta-unfreeze/SKILL.md)**: Clear the freeze boundary set by /freeze, allowing edits to all directories again.

#### ui

- **[ui-prototype](./crates/skillset/skillset/ui/ui-prototype/SKILL.md)**: Build a throwaway prototype to answer a design question.
- **[ui-shotgun](./crates/skillset/skillset/ui/ui-shotgun/SKILL.md)**: Design shotgun: generate multiple AI design variants, open a comparison board, collect structured feedback, and iterate.
- **[ui-ui](./crates/skillset/skillset/ui/ui-ui/SKILL.md)**: Use when the user wants to design, redesign, shape, critique, audit, polish, simplify, harden, animate, or otherwise improve a frontend interface: websites, landing pages, dashboards, product UI, components, forms, settings, onboarding, empty states, and native iOS or Android screens.

<!-- picks:end -->

Every Pick supports automatic selection and explicit invocation. Workflow prerequisites and confirmation steps still apply.

### Source collections and curation

Picks live at [`crates/skillset/skillset/<category>/<category>-<name>/`](./crates/skillset/skillset/). Glass-owned skills are authored there directly. The upstream suites [mattpocock/skills](https://github.com/mattpocock/skills), [garrytan/gstack](https://github.com/garrytan/gstack), and [pbakaus/impeccable](https://github.com/pbakaus/impeccable) are installed on the machine by [`setup.sh`](./crates/skillset/skillset/setup.sh) and invoked as `/<suite>:<skill>`; nothing of theirs is copied into this repo. A stub Pick is a small `SKILL.md` that forwards to the upstream invocation.

The pick list is the hand-maintained [`skills.csv`](./crates/skillset/skillset/skills.csv): mark a row `picked`, optionally overriding `new_category`, `new_name`, or `new_description`. Run `bun run skillset.pick` to write missing stubs (existing files are never overwritten), then `bun run skillset.index` to regenerate the plugin manifest, discovery links, and the list above, all from `crates/skillset`. Commit the stubs and regenerated metadata together. `bun run check` fails when any of them are stale.
