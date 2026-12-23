---
name: eng-redact
description: Keep PHI out of shared places by replacing it with Redaction links. Use before writing anything that may hold PHI (a patient or participant name, date of birth, MRN, address, phone, clinical detail tied to a person) into a PR, commit, ticket, Slack or Teams message, doc, or log, and when the user asks to redact text or to recover the original behind Redaction links.
---

PHI must never be written into a shared place. A shared place is anything other people or systems can read later: a PR title, body or comment, a commit message, a branch name, a Jira or Linear ticket, a Slack or Teams message, a Confluence or Notion page, a log line, a file committed to a repo.

Replace PHI with a **Redaction link** first. The link identifies the PHI without revealing it, and only signed-in Intus staff can open it.

The tools live on the `redact` MCP server. If it is not connected, stop and tell the user to connect it. Do not fall back to writing the PHI, to masking it yourself (`J*** D***`), or to paraphrasing it.

## Before writing to a shared place

1. Read what you are about to write and look for PHI: names of participants, patients or their relatives, dates of birth, MRNs and member IDs, SSNs, addresses, phone numbers, email addresses, and any clinical detail tied to an identifiable person. Data copied out of a production database, a support ticket or a screenshot is PHI until shown otherwise. When unsure, treat it as PHI.
2. Redact it:
   - One piece of PHI whose position you know: call `redact_range` with the whole text and the `start` and `end` of the PHI (code-point offsets, end exclusive). Repeat on the returned text for each further piece, recomputing offsets each time because the text has changed.
   - A longer text with PHI scattered through it: call `redact_clob`. It finds PHI automatically and can miss some, so read the result and use `redact_range` on anything it left.
3. Write the returned text, with its links, to the shared place. Nothing else.

If `redact_clob` reports that the redactor is unavailable, use `redact_range` on each piece. If a tool fails for any other reason, do not write the text; tell the user what failed.

Synthetic data you made up for a test or example is not PHI and needs no redaction.

## Recovering the original

Call `recover_clob` only when the user asks to see what is behind Redaction links. Every Recovery is recorded in the Access log under the user's name.

Show the recovered text to the user in this conversation only. Never write it to a shared place, a file in the repo, or a later tool call that sends it elsewhere. If the next step needs the text in a shared place, write the links.

## What you cannot do

Dematerialization (permanently removing the stored text) is not a tool. It happens on the link's page, where a person must type the text to confirm. Point the user to the link.
