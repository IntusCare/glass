# Run one router in each Devin organization

Devin saves every event it sends to an automation, including the issue's title and description, in the automation's organization. A single router in the no-phi organization would therefore store the text of secure issues there, even though their sessions run in the secure one. Each organization runs its own router, built from the same source, and receives only its own issues.

## Considered options

- **One router in the no-phi organization.** One automation to maintain, but it puts PHI from issues in the no-phi organization, and its key can open secure sessions.
- **One router in the secure organization.** No PHI leaves it, but people without secure access could not see why a no-phi label failed, and one key would still reach both organizations.

## Consequences

- Each router has a Devin key for its own organization only, and its own state secret. The state each one keeps on an issue has a separate name.
- In Jira, a project mapping rule for each project label decides the organization. A label on an issue without a project label reaches neither router.
- Linear sends a whole team to one organization, so secure work needs its own Linear team. The no-phi triggers skip issues with a secure label.
- Both automations must be updated when labels or code change.
