# Router

> **Not switched on everywhere yet.** Labels work only in the places where an admin has finished [Set it up](#set-it-up).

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

**If an issue contains PHI, use only a `-secure` label.** Devin saves the title and description of each issue that gets a router label, in the organization that the label belongs to.

- **Jira:** the project label decides the organization, so both kinds work in every listed project.
- **Linear:** the team decides the organization. Use `-secure` labels in the secure team and plain labels in the Intus team. In the Intus team, an issue with a `-secure` label gets no reply.

The session runs as the person who added the project label, matched to a Devin account by email.

### Skills

Put `r-` before the skill's name: the skill `eng-implement` is `r-eng-implement`. You can use any [Glass skill](../../README.md), in any project. Other skills in a project's repository have no label.

- Skills run one at a time, in the order you added them.
- To run a skill again, remove its label and add it back.

## What you can change later

A model or project is locked once its label succeeds. Removing the label afterwards does not undo it. In Jira, keep the project label on the issue: without it, new skill labels do nothing until you add it back. To use a different one, open a new issue.

A rejected label is not locked, so you can try another.

## Adding several labels at once

You can add a model, a project and skills in one edit. The router handles the model first, then the project, then the skills.

## What gets posted to the issue

| | no-phi session | Secure session |
| --- | --- | --- |
| Which skill is running | Yes | Yes |
| Questions | The question | "Needs your answer" and a link |
| Results | The final result | "Finished" and a link |

The session tells the router each time a skill finishes or needs an answer. The router then posts the update and starts the next skill in line.

If a session stops without telling the router, its update and its next skill wait until any session tells the router something, or until someone adds a router label to that issue.

Answer questions in the Devin session, using the link in the comment. The router does not read replies on the issue.

## Errors

When the router rejects a label, it comments with the reason and a link to the matching section below, then removes the label. To retry, add the label again.

### Model already set

The issue already has a model, and it is locked. Open a new issue to use another.

### Model added after the project

The session has already started, so its model is fixed. Open a new issue and add the model label first.

### Project already set

The issue already has a project, and it is locked. Open a new issue to use another.

### Cannot mix secure and no-phi

The label does not fit the issue. Either the issue already has a project label for the other organization, or you used a plain label in the secure Linear team. Remove the project label that is wrong, then add the right one again. If a session has already started, open a new issue.

### Two models or two projects at once

One edit added more than one model or more than one project. Nothing was started. Add just one of each.

### Model not available

Devin does not offer that model in the organization. Add a different model label, then the project label. The router never substitutes another model.

### No project yet

A skill label was added before a project. Add a project label, then the skill label again.

In Jira you get no reply in this case. Add the project label, and the router picks up the model and skill labels already on the issue.

### No access to the secure organization

You added a `-secure` label, or added a skill to an issue with a secure session, without access to the secure organization. Ask a Devin admin for access. The router never moves the work to the no-phi organization instead.

### No matching Devin account

No Devin account in the organization matches your email in Jira or Linear. Ask a Devin admin to add you.

### Cannot tell who added the label

The router could not find who added the label, so it could not check their access. Add the label again.

**On a new Linear issue, wait about five minutes first.** Linear does not record who changed an issue right after it was created.

If it keeps happening in Jira, your email may be hidden: make it visible to your organization in your Atlassian profile settings.

## Where it works

The router covers the Jira projects listed in `crates/factory/config.yml` in the private `chomp` repository, and two teams in Linear: Intus, and the secure team. Labels do nothing in other Jira projects.

## Set it up

There are two automations, one in the no-phi Devin organization and one in the secure one. They run the same code with separate Devin keys, and each runs as the person who creates it. **Do steps 1, 5 and 6 once in each organization.** Creating the service users and the Jira rules takes a Devin enterprise admin.

1. Add these as **Personal** secrets, with different values in each organization for the Devin, state and webhook secrets. Never use Organization secrets: every session in the organization could read them.

   | Secret | What it is |
   | --- | --- |
   | `ROUTER_DEVIN_API_KEY` | The key of a service user that belongs only to this organization. Its role needs these API permissions and no others: `UseDevinSessions`, `ViewOrgSessions`, `ManageOrgSessions`, `ImpersonateOrgSessions`, `ViewOrgMembership`. |
   | `ROUTER_JIRA_EMAIL`, `ROUTER_JIRA_TOKEN` | A Jira account that can browse and edit issues in every listed project |
   | `ROUTER_LINEAR_API_KEY` | A Linear key that can read and write issues |
   | `ROUTER_STATE_SECRET` | A long random string. Changing it breaks every issue that already has a session. |
   | `ROUTER_WEBHOOK_URL`, `ROUTER_WEBHOOK_SECRET` | The automation's webhook. Sessions call it to tell the router to check on them. Save any temporary value for now: step 6 replaces it. |

2. Copy `router.config.example.json` to `router.config.json` and fill it in. Git ignores this file. `factoryConfig` is the path to the list of Jira projects in your `chomp` checkout, so update that checkout first.
3. On the `main` branch of this repository, run `bun run router.build`. It writes a script and its triggers for each organization, to `dist/no-phi/` and `dist/secure/`.
4. In Devin's enterprise settings, open **Connections**, **Jira**, **Project mapping** and add one rule for each project label. Send plain labels to the no-phi organization and `-secure` labels to the secure one. Without a matching rule, Devin drops the label without a reply. Do this before the next step, because an automation can only use Jira projects that have a rule for its organization.
5. Create **one** Devin automation in the organization, because its script runs are then handled one at a time:
   - Triggers: `triggers.json` from the organization's folder in `dist/`
   - Script: `router.mjs` from the same folder, on Node, with a timeout of 300 seconds and the seven secrets, attached as personal secrets
   - Run as: the creator, because only they can read the secrets
   - Concurrency: one run at a time
   - Network access: `git-manager.devin.ai`, `api.devin.ai`, `api.linear.app` and your Jira site
   - Rate limit: none, because calls from sessions count towards it
   - Action: start a session with any prompt. The script always skips it.
   - Replies: none. If you use the form in the web app, remove the reply it adds to the Jira trigger.
6. Copy the URL and secret of the automation's webhook into `ROUTER_WEBHOOK_URL` and `ROUTER_WEBHOOK_SECRET`. Devin shows the secret only once.
7. If the secure organization limits network access, allow the webhook's host there, so its sessions can call it.
8. Check that Devin sends the secure Linear team's issues to the secure organization.

Only admins should be able to edit the automation. When the picked skills change, a project or model is added, the list of Jira projects changes, or the router's code changes, repeat step 3 and update both automations with the new files. A new project also needs its two Jira rules. **Until then, the label of a newly picked skill does nothing.**

## Keep the label lists up to date

When the picked skills change on `main`, the [Router labels](../../.github/workflows/router-labels.yml) GitHub Action updates the lists in Linear and Jira. It also runs after each release, which changes nothing if the lists are current.

| List | What the Action does |
| --- | --- |
| Linear | Creates the labels that are missing |
| Jira | Adds the missing labels to one list issue. Jira only suggests labels that are on an issue, and has no other way to create them. |

It never deletes a label in Linear or Jira, so old issues keep theirs.

The Action does not update the labels that the Devin automation listens for. The automation is visible only to its creator and organization admins, so the Action would need an admin key. Someone updates it by hand, as described at the end of [Set it up](#set-it-up).

To set it up, a repository admin does this in order:

1. Protect `main`: require a pull request with an approving review. Do not let GitHub Actions bypass the rule, because then a workflow on any branch could push to `main`.
2. Let releases past the rule. Create a deploy key with write access, allow deploy keys to bypass the rule, and create an environment named `release` that only `main` can use. Save the private key there as `RELEASE_DEPLOY_KEY`.
3. Create an environment named `devin-router` that only `main` can use. Do not add these as repository secrets: a workflow on any branch could read them.

   | Environment secret | What it is |
   | --- | --- |
   | `LINEAR_API_KEY` | A Linear key with only Read and Write access |
   | `JIRA_EMAIL`, `JIRA_TOKEN` | A Jira account, and its API token with only the scopes `read:jira-work` and `write:jira-work` |
   | `JIRA_CLOUD_ID` | The `cloudId` shown at `<your Jira site>/_edge/tenant_info` |
   | `JIRA_LABEL_ISSUE` | The key of the list issue. Create it with the label `router-label-list`, which makes the router ignore it. |

4. Run **Router labels** once from the Actions tab.

## Replace the keys

Only the Jira token has a fixed deadline. Replace any other key when a reason in this table applies.

| Secret | Replace it | If it stops working |
| --- | --- | --- |
| `ROUTER_JIRA_TOKEN` | Every year, before it expires. Atlassian allows at most one year, and the current token expires on **December 24, 2027**. | Jira labels do nothing, and waiting skills on Jira issues do not start. |
| `ROUTER_LINEAR_API_KEY` | Before its expiry date, if Linear shows one | Linear labels do nothing, and waiting skills on Linear issues do not start. |
| `ROUTER_DEVIN_API_KEY` | No deadline: the current key never expires. If a new one is created with an expiry, replace it before then. | The router stops for both Jira and Linear. |
| `ROUTER_STATE_SECRET` | **Only if it leaks.** Never replace it on a schedule. | Changing it breaks every issue that already has a session. Those issues need to be opened again as new ones. |
| `ROUTER_WEBHOOK_SECRET` | Only if someone misuses it. Every session the router starts can read it, but it can only make the router check its sessions. | Sessions that already started keep the old secret, so their updates and next skills wait as described in [What gets posted to the issue](#what-gets-posted-to-the-issue). |

`ROUTER_WEBHOOK_URL` is not a key, and changes only if the automation is created again. `ROUTER_JIRA_EMAIL` is not a key either. Change it only when the Jira token belongs to a different account.

Also replace a key:

- **Right away, if it may have leaked.** This includes appearing in a chat, a log or a screenshot. Start with the secure organization's Devin key, because it can read and message secure sessions.
- **Before its owner leaves.** The Jira and Linear keys belong to a person's account. The automation and its Personal secrets also belong to the person who created them, so someone else must set up both again.

The keys for the label lists are separate, in the `devin-router` environment on GitHub. Replace its Jira token every year too. If one of them stops working, the **Router labels** Action fails, and new labels are not created until it is fixed.

Atlassian also revokes tokens that go unused for 90 days, starting March 1, 2027. The router uses its token only when there is a Jira label to handle or a recent session from a Jira issue, so a long quiet period could end it early.

To replace the webhook secret, regenerate it in the automation's webhook trigger, which stops the old one, then save the new value as in step 2. To replace any other key:

1. Create the new key with the same access as the old one. For Devin, create a new service user with the same role in the same organization.
2. In the key's organization, open **Personal** secrets, edit the existing secret and enter the new value. Keep the name the same.
3. Add a project label to a new test issue, and check that the router comments with a link to the session.
4. Revoke the old key. For Devin, delete the old service user. If the old key leaked, do this right after step 2 instead of waiting for the test.

## Background

- [Glossary](./GLOSSARY.md)
- [Why the router is a script in one automation](./docs/adr/0001-route-with-a-script-in-one-automation.md)
- [Why secure sessions do not post to issues](./docs/adr/0002-keep-secure-session-text-out-of-issues.md)
- [Why the router keeps its state on the issue](./docs/adr/0003-keep-signed-state-on-the-issue.md)
- [Why sessions tell the router when to check](./docs/adr/0004-let-sessions-tell-the-router-when-to-check.md)
- [Why each organization has its own router](./docs/adr/0005-run-one-router-per-organization.md)
