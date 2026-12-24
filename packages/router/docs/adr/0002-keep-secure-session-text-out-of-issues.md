# Keep text from secure sessions out of issues

A secure session may handle PHI, and anything posted to an issue is visible to everyone who can read that issue and is emailed to its watchers. A secure session is therefore told never to write to the issue. The router posts only fixed messages (acknowledged, finished, needs your answer) with a link to the session, using a scheduled check to learn the session's status. Sessions in the no-phi organization post their own questions and results.

For the same reason, a `-secure` label is rejected when the person who added it has no access to the secure organization, or when the router cannot tell who added it. It never falls back to the no-phi organization, which could put PHI in the wrong place.

## Considered options

- **Post all output from every session.** Consistent, but it copies PHI into the issue tracker.
- **Let secure sessions post a redacted summary.** More useful, but it relies on the session redacting correctly every time.

## Consequences

- Status messages for secure sessions arrive on the schedule of the check, not immediately.
- Telling the session not to write to the issue is an instruction, not a block. The secure organization should also give sessions no write access to Jira or Linear.
