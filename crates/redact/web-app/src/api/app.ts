import { randomBytes, randomUUID } from "node:crypto";
import type pg from "pg";
import { blindIndex, decrypt, encrypt, randomSecret, sha256 } from "./crypto";

/** A signed-in member of the Intus WorkOS organization. */
export type Actor = { id: string; email: string };

/** A span of detected PHI, in Unicode code points, as the redactor reports it. */
export type DetectedSpan = { start: number; end: number };

export type RedactApiOptions = {
  pool: pg.Pool;
  encryptionKey: Buffer;
  /** Origin that new Redaction links are minted under, without a trailing slash. */
  baseUrl: string;
  /** Resolves the WorkOS user behind a request, or null. */
  identify: (request: Request) => Promise<Actor | null>;
  /** Whether the user still belongs to Intus; asked each time a device token is used. */
  isMember: (userId: string) => Promise<boolean>;
  /** Origins that older Redaction links were minted under and still resolve. */
  formerBaseUrls?: string[];
  /** Asks the redactor for the PHI in a text. Throws when it is unavailable. */
  detect: (text: string) => Promise<DetectedSpan[]>;
};

export type ContextInput = {
  text: string;
  address?: string | undefined;
  app?: string | undefined;
  title?: string | undefined;
};

export type AccessEvent = "view" | "copy" | "recovery" | "dematerialization";

export const FEEDBACK_LABELS = ["not_phi", "should_be_automatic"] as const;
export type FeedbackLabel = (typeof FEEDBACK_LABELS)[number];

/** How much of a Redaction a reader must type to dematerialize it. */
const VIEW_WINDOW_MINUTES = 5;
export const DEMATERIALIZATION_CONFIRMATION_LENGTH = 40;

export type LinkPage = {
  opened: string;
  context: { title: string; address?: string };
  redactions: {
    token: string;
    /** Null once the Redaction has been dematerialized. */
    text: string | null;
    createdBy: string;
    createdAt: string;
    labels: { label: FeedbackLabel; by: string }[];
  }[];
  accessLog: {
    at: string;
    actor: string;
    event: AccessEvent;
    tokens: string[];
  }[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });

export function createRedactApi(options: RedactApiOptions) {
  const { pool, encryptionKey: key, baseUrl } = options;
  const linkFor = (token: string) => `${baseUrl}/phi/${token}`;

  async function actorForDeviceToken(token: string): Promise<Actor | null> {
    const { rows } = await pool.query<{ user_id: string; user_email: string }>(
      `select user_id, user_email from device_tokens
       where token_hash = $1 and revoked_at is null and expires_at > now()`,
      [sha256(token)],
    );
    if (!rows[0] || !(await options.isMember(rows[0].user_id))) return null;
    return { id: rows[0].user_id, email: rows[0].user_email };
  }

  async function requireActor(request: Request): Promise<Actor> {
    const bearer = deviceTokenOf(request);
    const actor = bearer
      ? await actorForDeviceToken(bearer)
      : await options.identify(request);
    if (!actor) throw new HttpError(401, "sign_in_required");
    return actor;
  }

  async function upsertContext(
    context: ContextInput,
    ownIdentity?: string,
  ): Promise<string> {
    const identity = ownIdentity ?? context.address ?? windowIdentity(context);
    const lookupKey = identity ? blindIndex(key, identity) : null;
    const title = context.title ?? context.app ?? "Untitled";
    const { rows } = await pool.query<{ id: string }>(
      `insert into contexts (id, lookup_key, title_enc, address_enc, body_enc)
       values ($1, $2, $3, $4, $5)
       on conflict (lookup_key) do update
         set title_enc = excluded.title_enc,
             body_enc = excluded.body_enc,
             updated_at = now()
       returning id`,
      [
        randomUUID(),
        lookupKey,
        encrypt(key, title),
        context.address ? encrypt(key, context.address) : null,
        encrypt(key, context.text),
      ],
    );
    return (rows[0] as { id: string }).id;
  }

  async function createRedaction(
    actor: Actor,
    text: string,
    contextId: string,
  ) {
    const token = randomUUID();
    await pool.query(
      `insert into redactions (token, context_id, text_enc, created_by_id, created_by_email)
       values ($1, $2, $3, $4, $5)`,
      [token, contextId, encrypt(key, text), actor.id, actor.email],
    );
    return token;
  }

  async function log(
    actor: Actor,
    event: AccessEvent,
    contextId: string,
    tokens: string[],
  ) {
    await pool.query(
      `insert into access_log (actor_id, actor_email, event, context_id, tokens)
       values ($1, $2, $3, $4, $5)`,
      [actor.id, actor.email, event, contextId, tokens],
    );
  }

  async function contextOf(token: string): Promise<string> {
    if (!UUID.test(token)) throw new HttpError(404, "not_found");
    const { rows } = await pool.query<{ context_id: string }>(
      "select context_id from redactions where token = $1",
      [token],
    );
    if (!rows[0]) throw new HttpError(404, "not_found");
    return rows[0].context_id;
  }

  /** Everything the link page shows. Logs the view. */
  async function openLink(actor: Actor, token: string): Promise<LinkPage> {
    const contextId = await contextOf(token);
    // The page shows every Redaction of the Context, so the view covers them all.
    const shown = await pool.query<{ token: string }>(
      `select token from redactions
       where context_id = $1 and (text_enc is not null or token = $2)
       order by seq`,
      [contextId, token],
    );
    // The page reloads itself after each action; that is the same viewing, so
    // a view by the same reader within a few minutes is logged once.
    // Redactions added since then were not seen, so they are logged.
    const shownTokens = shown.rows.map((row) => row.token);
    const recent = await pool.query<{ tokens: string[] }>(
      `select tokens from access_log
       where context_id = $1 and actor_id = $2 and event = 'view'
         and at > now() - interval '${VIEW_WINDOW_MINUTES} minutes'`,
      [contextId, actor.id],
    );
    const seen = new Set(recent.rows.flatMap((row) => row.tokens));
    const unseen = shownTokens.filter((shownToken) => !seen.has(shownToken));
    if (unseen.length > 0) {
      await log(
        actor,
        "view",
        contextId,
        recent.rowCount === 0 ? shownTokens : unseen,
      );
    }
    const [context, redactions, accessLog, labels] = await Promise.all([
      pool.query<{ title_enc: string; address_enc: string | null }>(
        "select title_enc, address_enc from contexts where id = $1",
        [contextId],
      ),
      pool.query<{
        token: string;
        text_enc: string | null;
        created_by_email: string;
        created_at: Date;
      }>(
        `select token, text_enc, created_by_email, created_at
         from redactions where context_id = $1 order by seq`,
        [contextId],
      ),
      pool.query<{
        at: Date;
        actor_email: string;
        event: AccessEvent;
        tokens: string[];
      }>(
        `select at, actor_email, event, tokens
         from access_log where context_id = $1 order by id`,
        [contextId],
      ),
      pool.query<{ token: string; label: FeedbackLabel; actor_email: string }>(
        `select f.token, f.label, f.actor_email
         from feedback_labels f join redactions r using (token)
         where r.context_id = $1 order by f.at, f.label`,
        [contextId],
      ),
    ]);
    const row = context.rows[0] as {
      title_enc: string;
      address_enc: string | null;
    };
    return {
      opened: token,
      context: {
        title: decrypt(key, row.title_enc),
        ...(row.address_enc ? { address: decrypt(key, row.address_enc) } : {}),
      },
      redactions: redactions.rows.map((r) => ({
        token: r.token,
        text: r.text_enc === null ? null : decrypt(key, r.text_enc),
        createdBy: r.created_by_email,
        createdAt: r.created_at.toISOString(),
        labels: labels.rows
          .filter((l) => l.token === r.token)
          .map((l) => ({ label: l.label, by: l.actor_email })),
      })),
      accessLog: accessLog.rows.map((e) => ({
        at: e.at.toISOString(),
        actor: e.actor_email,
        event: e.event,
        tokens: e.tokens,
      })),
    };
  }

  /** Records that the actor copied these Redactions off the link page. */
  async function recordCopy(actor: Actor, tokens: string[]): Promise<void> {
    const contexts = new Map<string, string[]>();
    for (const token of tokens) {
      const contextId = await contextOf(token);
      contexts.set(contextId, [...(contexts.get(contextId) ?? []), token]);
    }
    for (const [contextId, copied] of contexts) {
      await log(actor, "copy", contextId, copied);
    }
  }

  async function setFeedbackLabel(
    actor: Actor,
    token: string,
    label: FeedbackLabel,
  ): Promise<void> {
    await contextOf(token);
    await pool.query(
      `insert into feedback_labels (token, label, actor_id, actor_email)
       values ($1, $2, $3, $4) on conflict do nothing`,
      [token, label, actor.id, actor.email],
    );
  }

  /** Removes a Redaction's text for good. Its Access log stays. */
  async function dematerialize(
    actor: Actor,
    token: string,
    confirmation: string,
  ): Promise<void> {
    const contextId = await contextOf(token);
    const { rows } = await pool.query<{ text_enc: string | null }>(
      "select text_enc from redactions where token = $1",
      [token],
    );
    const stored = rows[0]?.text_enc ?? null;
    if (stored === null) throw new HttpError(409, "already_dematerialized");
    const expected = decrypt(key, stored).slice(
      0,
      DEMATERIALIZATION_CONFIRMATION_LENGTH,
    );
    if (confirmation !== expected) {
      throw new HttpError(422, "confirmation_mismatch");
    }
    const removed = await pool.query(
      `update redactions set text_enc = null, dematerialized_at = now()
       where token = $1 and text_enc is not null`,
      [token],
    );
    if (removed.rowCount === 0)
      throw new HttpError(409, "already_dematerialized");
    // The Context held the same text around the link, so it goes too.
    await pool.query("update contexts set body_enc = $2 where id = $1", [
      contextId,
      encrypt(key, ""),
    ]);
    await log(actor, "dematerialization", contextId, [token]);
  }

  const linkPattern = new RegExp(
    `(?:${[baseUrl, ...(options.formerBaseUrls ?? [])]
      .map((origin) => origin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join(
        "|",
      )})/phi/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})`,
    "g",
  );

  /** Replaces each Redaction link in a text with its PHI. Logs every one. */
  async function recover(actor: Actor, text: string): Promise<string> {
    const tokens = [
      ...new Set([...text.matchAll(linkPattern)].map((m) => m[1])),
    ];
    if (tokens.length === 0) return text;
    const { rows } = await pool.query<{
      token: string;
      context_id: string;
      text_enc: string;
    }>(
      `select token, context_id, text_enc from redactions
       where token = any($1::uuid[]) and text_enc is not null`,
      [tokens],
    );
    const found = new Map(rows.map((row) => [row.token, row]));
    const byContext = new Map<string, string[]>();
    for (const token of tokens) {
      const row = token ? found.get(token) : undefined;
      if (!row) continue;
      byContext.set(row.context_id, [
        ...(byContext.get(row.context_id) ?? []),
        row.token,
      ]);
    }
    for (const [contextId, recovered] of byContext) {
      await log(actor, "recovery", contextId, recovered);
    }
    return text.replace(linkPattern, (link, token: string) => {
      const row = found.get(token);
      return row ? decrypt(key, row.text_enc) : link;
    });
  }

  /** Stores one Redaction per span and returns the text with links in place. */
  async function redactSpans(
    actor: Actor,
    text: string,
    spans: DetectedSpan[],
  ): Promise<{ text: string; tokens: string[] }> {
    const characters = Array.from(text);
    const merged = mergeSpans(spans, characters.length);
    if (merged.length === 0) return { text, tokens: [] };
    // Each call is its own Context: unrelated agent texts must not share a page.
    const contextId = await upsertContext(
      { text, title: "Text from an agent" },
      `agent:${randomUUID()}`,
    );
    const tokens: string[] = [];
    let output = "";
    let cursor = 0;
    for (const span of merged) {
      const token = await createRedaction(
        actor,
        characters.slice(span.start, span.end).join(""),
        contextId,
      );
      tokens.push(token);
      output += characters.slice(cursor, span.start).join("") + linkFor(token);
      cursor = span.end;
    }
    return { text: output + characters.slice(cursor).join(""), tokens };
  }

  async function startDeviceSignIn() {
    const code = randomBytes(4).toString("hex").toUpperCase();
    const secret = randomSecret("poll");
    // Anyone can start a sign-in, so abandoned ones are cleared as new ones arrive.
    await pool.query(
      "delete from device_sign_ins where created_at < now() - interval '1 day'",
    );
    await pool.query(
      "insert into device_sign_ins (code, poll_secret_hash) values ($1, $2)",
      [code, sha256(secret)],
    );
    return { code, secret, url: `${baseUrl}/phi/device?code=${code}` };
  }

  /** The signed-in user agrees that the script holding this code may act as them. */
  async function approveDeviceSignIn(
    actor: Actor,
    code: string,
  ): Promise<void> {
    const approved = await pool.query(
      `update device_sign_ins set approved_by_id = $2, approved_by_email = $3
       where code = $1 and approved_by_id is null
         and created_at > now() - interval '${DEVICE_SIGN_IN_MINUTES} minutes'`,
      [code, actor.id, actor.email],
    );
    if (approved.rowCount === 0) throw new HttpError(404, "not_found");
  }

  async function issueDeviceToken(secret: string): Promise<Response> {
    const { rows } = await pool.query<{
      approved_by_id: string | null;
      approved_by_email: string | null;
    }>(
      `update device_sign_ins set consumed_at = now()
       where poll_secret_hash = $1 and consumed_at is null
         and approved_by_id is not null
         and created_at > now() - interval '${DEVICE_SIGN_IN_MINUTES} minutes'
       returning approved_by_id, approved_by_email`,
      [sha256(secret)],
    );
    const approval = rows[0];
    if (!approval) {
      const pending = await pool.query(
        `select 1 from device_sign_ins
         where poll_secret_hash = $1 and consumed_at is null
           and created_at > now() - interval '${DEVICE_SIGN_IN_MINUTES} minutes'`,
        [sha256(secret)],
      );
      if (pending.rowCount === 0) throw new HttpError(404, "not_found");
      return json(202, { status: "pending" });
    }
    const token = randomSecret("phi");
    const issued = await pool.query<{ expires_at: Date }>(
      `insert into device_tokens (token_hash, user_id, user_email, expires_at)
       values ($1, $2, $3, now() + interval '${DEVICE_TOKEN_DAYS} days')
       returning expires_at`,
      [sha256(token), approval.approved_by_id, approval.approved_by_email],
    );
    return json(200, {
      token,
      expiresAt: (
        issued.rows[0] as { expires_at: Date }
      ).expires_at.toISOString(),
    });
  }

  async function route(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "");
    const method = request.method;

    if (method === "POST" && path === "/phi") {
      const actor = await requireActor(request);
      const body = await readJson(request);
      const text = requireString(body.text, "text");
      const context = readContext(body.context);
      const token = await createRedaction(
        actor,
        text,
        await upsertContext(context),
      );
      return json(201, { token, link: linkFor(token) });
    }
    if (!path.startsWith("/phi/api/")) throw new HttpError(404, "not_found");
    const [, resource, id, action, extra] = path
      .slice("/phi/api".length)
      .split("/");

    if (method === "POST" && resource === "device" && !extra) {
      if (id === "sign-ins" && !action) {
        return json(201, await startDeviceSignIn());
      }
      if (id === "tokens" && !action) {
        const body = await readJson(request);
        return issueDeviceToken(requireString(body.secret, "secret"));
      }
    }

    const actor = await requireActor(request);

    if (resource === "device") {
      if (
        method === "POST" &&
        id === "sign-ins" &&
        action &&
        extra === "approval"
      ) {
        await approveDeviceSignIn(actor, action);
        return new Response(null, { status: 204 });
      }
      const bearer = deviceTokenOf(request);
      if (
        method === "DELETE" &&
        id === "tokens" &&
        action === "current" &&
        bearer
      ) {
        await pool.query(
          "update device_tokens set revoked_at = now() where token_hash = $1",
          [sha256(bearer)],
        );
        return new Response(null, { status: 204 });
      }
      throw new HttpError(404, "not_found");
    }
    if (method === "POST" && resource === "ranges" && !id) {
      const body = await readJson(request);
      const text = requireString(body.text, "text");
      const { start, end } = body;
      const length = Array.from(text).length;
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        (start as number) < 0 ||
        (end as number) > length ||
        (start as number) >= (end as number)
      ) {
        throw new HttpError(400, "invalid_range");
      }
      const result = await redactSpans(actor, text, [
        { start: start as number, end: end as number },
      ]);
      const token = result.tokens[0] as string;
      return json(201, { text: result.text, token, link: linkFor(token) });
    }
    if (method === "POST" && resource === "clobs" && !id) {
      const body = await readJson(request);
      const text = requireString(body.text, "text");
      let spans: DetectedSpan[];
      try {
        spans = await options.detect(text);
      } catch {
        throw new HttpError(503, "redactor_unavailable");
      }
      const result = await redactSpans(actor, text, spans);
      return json(201, {
        text: result.text,
        links: result.tokens.map(linkFor),
      });
    }

    if (method === "GET" && resource === "redactions" && id && !action) {
      return json(200, await openLink(actor, id));
    }
    if (method === "POST" && resource === "copies" && !id) {
      const body = await readJson(request);
      await recordCopy(actor, requireTokens(body.tokens));
      return new Response(null, { status: 204 });
    }
    if (method === "POST" && resource === "redactions" && id) {
      const body = await readJson(request);
      if (action === "feedback") {
        const label = FEEDBACK_LABELS.find((known) => known === body.label);
        if (!label) throw new HttpError(400, "invalid_label");
        await setFeedbackLabel(actor, id, label);
        return new Response(null, { status: 204 });
      }
      if (action === "dematerialization") {
        await dematerialize(
          actor,
          id,
          requireString(body.confirmation, "confirmation"),
        );
        return new Response(null, { status: 204 });
      }
    }
    if (method === "POST" && resource === "recoveries" && !id) {
      const body = await readJson(request);
      return json(200, {
        text: await recover(actor, requireString(body.text, "text")),
      });
    }
    throw new HttpError(404, "not_found");
  }

  return {
    openLink,
    recordCopy,
    setFeedbackLabel,
    dematerialize,
    approveDeviceSignIn,
    async fetch(request: Request): Promise<Response> {
      try {
        return await route(request);
      } catch (error) {
        if (error instanceof HttpError) {
          return json(error.status, { error: error.code });
        }
        throw error;
      }
    },
  };
}

const DEVICE_SIGN_IN_MINUTES = 10;
const DEVICE_TOKEN_DAYS = 90;

function deviceTokenOf(request: Request): string | null {
  const match = /^Bearer (phi_.+)$/.exec(
    request.headers.get("authorization") ?? "",
  );
  return match?.[1] ?? null;
}

/** Sorts spans, clips them to the text, and joins any that overlap or touch. */
function mergeSpans(spans: DetectedSpan[], length: number): DetectedSpan[] {
  const merged: DetectedSpan[] = [];
  const sorted = spans
    .map((span) => ({
      start: Math.max(0, span.start),
      end: Math.min(length, span.end),
    }))
    .filter((span) => span.start < span.end)
    .sort((a, b) => a.start - b.start);
  for (const span of sorted) {
    const last = merged.at(-1);
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else merged.push(span);
  }
  return merged;
}

function windowIdentity(context: ContextInput): string | null {
  if (!context.app && !context.title) return null;
  return `window:${context.app ?? ""}\n${context.title ?? ""}`;
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await request.json();
    if (body && typeof body === "object" && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
  } catch {}
  throw new HttpError(400, "invalid_body");
}

function requireString(value: unknown, name: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new HttpError(400, `invalid_${name}`);
  }
  return value;
}

function requireTokens(value: unknown): string[] {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    !value.every((token) => typeof token === "string")
  ) {
    throw new HttpError(400, "invalid_tokens");
  }
  return value;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function readContext(value: unknown): ContextInput {
  if (!value || typeof value !== "object") {
    throw new HttpError(400, "invalid_context");
  }
  const context = value as Record<string, unknown>;
  return {
    text: requireString(context.text, "context"),
    address: optionalString(context.address),
    app: optionalString(context.app),
    title: optionalString(context.title),
  };
}
