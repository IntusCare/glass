# A Redaction link is an identifier, and any signed-in Intus user may open it

A Redaction link is pasted into Slack, Jira, and PRs so that colleagues can read the PHI behind it. We decided the token in the link grants nothing: opening it requires a WorkOS sign-in as a member of the Intus organization, every member may read every Redaction, and each view, copy, and Recovery is written to the Access log. Restricting a Redaction to its creator would defeat the purpose of sharing a link, and per-link access lists were more than v1 needs.

## Considered Options

- Creator only: safe, but a pasted link would be useless to its readers.
- Creator plus named people: precise, but needs a sharing UI and a directory lookup.

## Consequences

Access control is the Intus organization boundary plus the Access log, so the log must record enough (who, when, which Redactions, view or copy) to audit after the fact.
