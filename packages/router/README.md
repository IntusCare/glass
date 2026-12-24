# Router

> **Not built yet.** This page describes the agreed design. Adding these labels does nothing today.

The router runs skills in Devin when you add labels to a Jira or Linear issue. You add up to three kinds of label, in this order:

1. **A model** (optional), such as `r-ultra`.
2. **A project** (required), such as `r-chomp`. This starts one Devin session for the issue, which reads the issue and waits. It changes no code yet.
3. **Skills**, such as `r-eng-implement`. Each one runs that skill in the issue's session.

## Labels

Labels must match exactly. The router does not see a label that is not listed here, so **a misspelled label gets no reply**. Add the correct one and it will work.

### Models

| Label | Devin mode | Use it for |
| --- | --- | --- |
| `r-normal` | Normal | Everyday work. Used when you add no model label. |
| `r-normal-fast` | Fast | The same intelligence as Normal, 2.5x faster at 2x the cost |
| `r-fusion` | Fusion | Near-top results at lower cost |
| `r-ultra` | Ultra | The hardest tasks, at a significantly higher cost |
| `r-ultra-fast` | Fast Ultra | Ultra at higher speed. Availability is not confirmed yet. |

### Projects

| Repository | Label | Secure label |
| --- | --- | --- |
| `chomp` | `r-chomp` | `r-chomp-secure` |
| `carehub` | `r-carehub` | `r-carehub-secure` |
| `glass` | `r-glass` | `r-glass-secure` |

A plain label starts the session in the no-phi Devin organization. A `-secure` label starts it in the secure organization, and you need access to that organization to use it.

The session runs as the person who added the project label, matched to a Devin account by email.

### Skills

Put `r-` before the skill's name: the skill `eng-implement` is `r-eng-implement`. You can use any Glass skill, and any skill in the project's own repository.

- Skills run one at a time, in the order you added them.
- To run a skill again, remove its label and add it back.

## What you can change later

A model or project is locked once its label succeeds. Removing the label afterwards does not undo it. To use a different one, open a new issue.

A rejected label is not locked, so you can try another.

## Adding several labels at once

You can add a model, a project and skills in one edit. The router handles the model first, then the project, then the skills.

## What gets posted to the issue

| | no-phi session | Secure session |
| --- | --- | --- |
| Which skill is running | Yes | Yes |
| Questions | The question | "Needs your answer" and a link |
| Results | The final result | "Finished" and a link |

Answer questions in the Devin session, using the link in the comment. The router does not read replies on the issue.

## Errors

When the router rejects a label, it comments with the reason and a link to the matching section below, then removes the label. To retry, add the label again.

### Model already set

The issue already has a model, and it is locked. Open a new issue to use another.

### Model added after the project

The session has already started, so its model is fixed. Open a new issue and add the model label first.

### Project already set

The issue already has a project, and it is locked. Open a new issue to use another.

### Two models or two projects at once

One edit added more than one model or more than one project. Nothing was started. Add just one of each.

### Model not available

Devin does not offer that model in the organization. Add a different model label, then the project label. The router never substitutes another model.

### No project yet

A skill label was added before a project. Add a project label, then the skill label again.

### Skill not in this project

The skill is neither a Glass skill nor in the project's repository. Check the skill's name and the issue's project.

### No access to the secure organization

You added a `-secure` label, or added a skill to an issue with a secure session, without access to the secure organization. Ask a Devin admin for access. The router never moves the work to the no-phi organization instead.

### No matching Devin account

No Devin account in the organization matches your email in Jira or Linear. Ask a Devin admin to add you.

### Cannot tell who added the label

The router could not find who added the label, so it could not check their access. Add the label again.

## Where it works

The router covers every Jira project that exists when it is set up, and the Intus team in Linear. An admin must add any newer Jira project.

## Background

- [Glossary](./GLOSSARY.md)
- [Why the router is a script in one automation](./docs/adr/0001-route-with-a-script-in-one-automation.md)
- [Why secure sessions do not post to issues](./docs/adr/0002-keep-secure-session-text-out-of-issues.md)
