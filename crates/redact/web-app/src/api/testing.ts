import { randomBytes } from "node:crypto";
import pg from "pg";
import { type Actor, createRedactApi, type RedactApiOptions } from "./app";
import { migrate } from "./db";

const ADMIN_URL =
  process.env.REDACT_TEST_DATABASE_URL ??
  "postgres://localhost:5432/redact_test";

export const TEST_BASE_URL = "https://redact.test";

export type TestApi = Awaited<ReturnType<typeof createTestApi>>;

/**
 * A Redact API on its own Postgres schema. The signed-in user is whoever the
 * `x-test-user` header names, standing in for WorkOS.
 */
export async function createTestApi(overrides: Partial<RedactApiOptions> = {}) {
  const schema = `t_${randomBytes(6).toString("hex")}`;
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`create schema ${schema}`);
  await admin.end();
  const pool = new pg.Pool({
    connectionString: ADMIN_URL,
    options: `-c search_path=${schema}`,
    max: 4,
  });
  await migrate(pool);
  const api = createRedactApi({
    pool,
    encryptionKey: Buffer.alloc(32, 7),
    baseUrl: TEST_BASE_URL,
    identify: async (request) => {
      const email = request.headers.get("x-test-user");
      return email ? actorFor(email) : null;
    },
    isMember: async () => true,
    detect: async () => [],
    ...overrides,
  });

  async function call(
    method: string,
    path: string,
    options: { as?: string; bearer?: string; body?: unknown } = {},
  ) {
    const headers: Record<string, string> = {};
    if (options.as) headers["x-test-user"] = options.as;
    if (options.bearer) headers.authorization = `Bearer ${options.bearer}`;
    if (options.body !== undefined)
      headers["content-type"] = "application/json";
    const response = await api.fetch(
      new Request(`${TEST_BASE_URL}${path}`, {
        method,
        headers,
        body: options.body === undefined ? null : JSON.stringify(options.body),
      }),
    );
    const text = await response.text();
    // biome-ignore lint/suspicious/noExplicitAny: test helper returns loose JSON
    const json: any = text ? JSON.parse(text) : null;
    return { status: response.status, json };
  }

  return {
    api,
    pool,
    schema,
    call,
    async close() {
      await pool.query(`drop schema ${schema} cascade`);
      await pool.end();
    },
  };
}

export function actorFor(email: string): Actor {
  return { id: `user_${email}`, email };
}
