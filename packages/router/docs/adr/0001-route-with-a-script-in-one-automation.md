# Route with a script in one Devin automation

A Devin automation runs in one organization, uses one fixed model, and cannot message a different session for each issue. The router needs all three to vary, so it is a script that runs before the automation's action. The script reads the label, then creates or messages sessions through the Devin API itself, and always tells the automation to skip its own action.

## Considered options

- **One automation per label.** No code, but every combination of model, project and organization needs its own automation, and a skill label still could not reach the issue's existing session.
- **A separately hosted service.** No limits on run time or state, but it is another service to host, secure and monitor.

## Consequences

- The script needs a Devin credential that can start sessions, plus access to Jira and Linear. Only admins may edit the automation.
- One automation no longer serves every organization: see [ADR 0005](./0005-run-one-router-per-organization.md).
- The label triggers match exact names, so the router never sees a label that is not on its list. It cannot reply to a misspelled label or suggest a correction.
- The Jira label trigger requires a list of Jira projects. A new Jira project must be added to it by hand.
- A script run lasts at most 5 minutes, so the script cannot wait for a skill to finish. Sessions tell it when to check instead, as described in [ADR 0004](./0004-let-sessions-tell-the-router-when-to-check.md).
