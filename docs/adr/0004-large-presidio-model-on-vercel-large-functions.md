# The redactor uses the large Presidio model on Vercel's Large Functions beta

Automatic detection runs Microsoft Presidio in its own Python project on Vercel, so no vendor beyond Vercel sees PHI. We chose spaCy's large English model (`en_core_web_lg`, 425 MB) for name recall. It does not fit Vercel's standard 500 MB Python limit, so the project depends on the Large Functions public beta, and the build falls back to the medium model with a warning when the beta is unavailable.

## Considered Options

- Medium model within the standard limit: no beta dependency and the same speed in our measurement (about 25 ms for a paragraph, 0.4 s for 1,770 words, on one core), but lower accuracy.
- A container on another cloud: no size limit, but a second vendor holding PHI.
- One Python backend for everything: one deploy, but the web app and MCP server would leave TypeScript.

## Consequences

Only `redact clob` depends on the redactor. The hotkey and `redact range` keep working when it is down.
