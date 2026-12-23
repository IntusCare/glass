# Prompt: run g-redact locally on Neon, with Vercel linked

Goal: get the PHI redaction app in IntusCare/glass running locally, backed by a Neon
Postgres database, with a Vercel project linked for later. Do not deploy anything and
do not use real PHI. Synthetic text only.

## Repo and branch

- Repo: IntusCare/glass, branch `devin/1798028111-g-redact-spec` (PR #20).
- Code lives in `crates/redactor`: `web-app` (Next.js), `mcp`, `censor` (Python, Presidio), `mac-app`.
- Read `.scratch/g-redact/spec.md`, `docs/engineering/redact.md` and
  `crates/redactor/web-app/.env.example` before changing anything. Take every setting name
  from `.env.example` and `src/server/config.ts`; do not guess names.
- Use Bun for installs and scripts. Follow `AGENTS.md`.

## 1. Neon

- In the Neon console, create a project named "glass" in an AWS US East region, Postgres 17.
- Copy the pooled connection string. Put it only in `crates/redactor/web-app/.env.local`
  (git-ignored). Never commit it or paste it into chat, a PR or a log.
- Apply the web-app schema to the Neon database the way the repo does it for tests.
  Confirm the tables exist.

## 2. Vercel (link only, no deployment)

- Team: "Intus Care". Project: "glass". Both already exist.
- The project is currently connected to no Git repository. Leave it that way for now.
- Set the project's Root Directory to `crates/redactor/web-app` and framework to Next.js.
- Run `vercel link` from `crates/redactor/web-app` against that team and project.
- Add the same settings as `.env.local` to the project's Development environment only,
  then check `vercel env pull` reproduces a working `.env.local`.
- Do not run `vercel deploy`, do not add Production settings, do not add a domain.

## 3. Run locally

- Generate a fresh encryption key and any other secrets locally; keep them in `.env.local`.
- Use the local sign-in stand-in (the dev user setting in `config.ts`) instead of WorkOS.
  Do not set the BAA flag; that is for production only.
- Start the censor locally with the small spaCy model and a shared secret, and point
  the web-app at it.
- Start the web-app with `bun run dev` in `crates/redactor/web-app`.
- Start the mcp server pointed at the local web-app.

## 4. Prove it works, with synthetic text

- POST a Redaction to `/phi`, open the returned `/phi/<token>` link in a browser, and check
  the text, the Access log entry and the copy button.
- Call `redact_range`, `redact_clob` and `recover_clob` through the mcp server.
- Run `bun run check` at the repo root; it must pass.

## 5. Report

- What is running and on which ports, the Neon project and region, the Vercel project
  settings you changed, and anything that did not work.
- List every place a secret is stored. No secret values in the report.

## Stop and ask before

Anything that costs money, any deployment, connecting a Git repository to Vercel, or
changing WorkOS.
