# API and settings

Reference for the `web-app` HTTP API, the `mcp` tools, the `censor` endpoint, and every setting. Callers and checks are explained in [architecture.md](./architecture.md).

## web-app HTTP API

All bodies are JSON. Errors are `{ "error": "<code>" }`. Every route except the two marked "none" needs a signed-in Intus member, by session cookie or `Authorization: Bearer <token>`.

| Method and path | Body | Answer |
| --- | --- | --- |
| `POST /phi` | `text`, `context` (`text`, and optional `address`, `app`, `title`) | `201` with `token`, `link` |
| `POST /phi/api/ranges` | `text`, `start`, `end` (code points, end exclusive) | `201` with `text`, `token`, `link` |
| `POST /phi/api/clobs` | `text` | `201` with `text`, `links`; `503 censor_unavailable` |
| `POST /phi/api/recoveries` | `text` | `200` with `text` |
| `GET /phi/api/redactions/:token` | | `200` with the Context, its Redactions and the Access log |
| `POST /phi/api/copies` | `tokens` | `204` |
| `POST /phi/api/redactions/:token/feedback` | `label`: `not_phi` or `should_be_automatic` | `204` |
| `POST /phi/api/redactions/:token/dematerialization` | `confirmation`: the Redaction's text | `204` |
| `POST /phi/api/device/sign-ins` (auth: none) | | `201` with `code`, `secret`, `url` |
| `POST /phi/api/device/sign-ins/:code/approval` | | `204` |
| `POST /phi/api/device/tokens` (auth: none, needs the poll secret) | `secret` | `200` with `token`, `expiresAt` |
| `DELETE /phi/api/device/tokens/current` | | `204`, the presented device token is revoked |

Pages: `/phi/:token` is the link page, `/phi/device?code=...` approves a hotkey sign-in, and `/phi/sign-in` and `/phi/callback` belong to WorkOS AuthKit.

## mcp tools

The endpoint is `/mcp`. A caller without a token gets `401` and is pointed at WorkOS to sign in.

| Tool | Input | Output |
| --- | --- | --- |
| `redact_range` | `text`, `start`, `end` | The text with one Redaction link in place |
| `redact_clob` | `text` | The text with a link for each piece of PHI found |
| `recover_clob` | `text` | The text with each link replaced by its original |

## censor endpoint

| Method and path | Body | Answer |
| --- | --- | --- |
| `POST /detect`, with `Authorization: Bearer <CENSOR_SECRET>` | `text` | `spans` (`start`, `end`, `entity_type`, `score`) and `model` |
| `GET /health` | | `status`, `model` |

## Settings

`mise run redact` writes working local values to `web-app/.env.local`. Set these by hand only for another environment.

| Setting | Part | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | `web-app` | Postgres address |
| `REDACT_ENCRYPTION_KEY` | `web-app` | 32 bytes, base64. Losing it makes every stored Redaction unreadable |
| `REDACT_BASE_URL` | `web-app` | Origin that new links are made under |
| `REDACT_FORMER_BASE_URLS` | `web-app` | Earlier origins whose links must still recover |
| `REDACT_WORKOS_ORGANIZATION_ID` | `web-app` | The Intus organization. Required in production |
| `REDACT_AUTHKIT_DOMAIN` | `web-app`, `mcp` | The AuthKit domain that issues agent access tokens |
| `WORKOS_CLIENT_ID`, `WORKOS_API_KEY`, `WORKOS_COOKIE_PASSWORD`, `NEXT_PUBLIC_WORKOS_REDIRECT_URI` | `web-app` | WorkOS AuthKit sign-in |
| `CENSOR_URL`, `CENSOR_SECRET` | `web-app` | Where `censor` is and the secret it expects. Only `redact_clob` needs them |
| `CENSOR_SECRET` | `censor` | The same secret |
| `CENSOR_MODEL` | `censor` | spaCy model. Default `en_core_web_lg`; the local run uses `en_core_web_sm` |
| `REDACT_WEB_APP_URL` | `mcp` | Where `web-app` is |
| `REDACT_BAA_SIGNED` | `web-app` | Must be `true` for production mode to start |
| `REDACT_DEV_USER` | `web-app` | A stand-in signed-in user. Refused in production |
