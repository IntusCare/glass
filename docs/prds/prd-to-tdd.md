## What it does

`prd-to-tdd` turns one Confluence PRD into a first-draft technical design document (TDD) that reads like the ones your team already writes. It works out which kind of work the PRD describes (an app module, a data pipeline, a risk-adjustment feature), loads the matching **smart TDD template** from Confluence, studies the related TDDs that already exist, and writes the design.

It designs by extension, not from a blank page. Before proposing anything new, it reads the TDDs and pages around the PRD and builds on the slices, models, tables, and permissions already there; decisions a parent TDD or the PRD already made are treated as fixed inputs. Anything the PRD cannot answer (owners, ticket keys, volumes, how a vendor really behaves) becomes an open question rather than a guess.

## When to reach for it

Type `/prd-to-tdd` with a PRD link or title, or the agent can reach for it automatically when you ask for a TDD, tech design, or design doc for a PRD. It writes a local markdown file first and only publishes to Confluence, as a draft, after you say yes.

Reach for it when a PRD is ready and an engineer needs a starting design to review and correct. For turning a conversation into a spec instead, use [to-spec](https://aihero.dev/skills-to-spec); for breaking a design into tickets, use [to-tickets](https://aihero.dev/skills-to-tickets).

## Prerequisites

- An Atlassian MCP server connected to the Intus Confluence site.
- A smart TDD template for the PRD's class, labelled `smart-tdd-template` plus `tdd-class-<class>` in Confluence. Templates exist for CareHub, PaceEMR (CHOMP), Data, and IRIS. Without one, the skill stops rather than invent a shape.

## Smart templates

A smart template is a Confluence page with three things in it: **class conventions** (the stack and the defaults the team assumes), a **skeleton** of section headings in the order the team uses, and a `Generator:` note under each heading telling the agent what goes there and when to leave the section out. Humans can copy the skeleton by hand; the skill reads the notes and removes them from its output.

Because the template lives in Confluence, the team improves the skill by editing a page: change a convention or a decision rule, and the next draft follows it.

## Shapes

Before writing, the skill picks one of three shapes:

- **Scoped child**: a parent TDD already owns the mechanism (an access model, a shared order lifecycle), so the draft is short, cites the parent, and covers only what the feature adds.
- **Split**: the PRD spans several areas the team would build separately, so the skill names one TDD per area and drafts the foundational one.
- **Single**: everything else.

## Common questions

**Will it publish to Confluence on its own?**

No. It always writes a local file first and asks before creating anything. When you say yes, it creates a draft page, never a published one.

**Why does the draft have so many open questions?**

A PRD rarely says what already exists in code, who owns the work, or how a vendor API behaves. The skill lists those instead of guessing, and the open questions are usually the most useful part to take into review.

## It's working if

- The draft names existing slices, models, or tables it extends, rather than proposing all-new ones.
- Its sections and their order look like your team's recent TDDs, and sections that do not apply are absent rather than marked TBD.
- Every PRD requirement appears somewhere in the design or under open questions.
