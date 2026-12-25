# Let sessions tell the router when to check

The router has to know when a skill finishes, to start the next one and to post status messages for secure sessions. Devin has no event for that, so the router tells each session to call the automation's webhook whenever its status changes. The call carries no data. The router ignores its body and reads every session's status from the Devin API, so a false call can only cause an extra check.

## Considered options

- **Check on a schedule.** It also notices sessions that crash, but it runs all day when there is nothing to do, and each next skill waits for the next check.
- **Give the session every skill at once.** No call is needed, but the router could no longer post status messages for secure sessions, and only the model would keep skills in order.
- **Add a label from the session.** No webhook is needed, but secure sessions must not write to issues.

## Consequences

- A session that crashes or forgets to call goes unnoticed until any session calls, or until someone adds a router label to its issue.
- Every session can read the webhook's secret. It is passed as a session secret, so it does not appear in the session's messages.
- Secure sessions need network access to the webhook's host.
