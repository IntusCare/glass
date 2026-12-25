# Keep the router's state on the issue, signed

The router has to remember each issue's locks, session and waiting skills. It stores them on the issue itself: a Jira issue property, or the metadata of a Linear attachment. Anyone who can edit an issue can change those, so the state is signed with a secret only the router has, and the router stops if the signature does not match. Without that, someone with no secure access could edit the state to queue a skill in a secure session.

## Considered options

- **The automation's own saved state.** Built in, but limited to 64 KiB for all issues together, and lost for every issue if someone clears it.
- **A database.** No size limit, but it is another service to host and secure.

## Consequences

- An issue whose state was edited by hand stops working with the router. Open a new issue.
- Changing the signing secret has the same effect on every issue that already has state.
- The state is stored as base64. Linear rewrites links and brackets in attachment metadata, which would break the signature on plain JSON.
- Someone who can edit the issue could put back an older signed copy. That could repeat a skill that was already allowed, but not add a new one.
- State does not need a cleanup job: it goes when the issue goes.
