export type RedactConfig = {
  databaseUrl: string;
  encryptionKey: Buffer;
  baseUrl: string;
  formerBaseUrls: string[];
  /** The Intus WorkOS organization. Only its members may read. */
  organizationId: string | undefined;
  /** The AuthKit domain that issues MCP access tokens, for example https://x.authkit.app. */
  authkitDomain: string | undefined;
  redactorUrl: string | undefined;
  redactorSecret: string | undefined;
  /** A stand-in signed-in user for local development. Never set in production. */
  devUser: string | undefined;
};

type Env = Record<string, string | undefined>;

export function loadConfig(env: Env): RedactConfig {
  const production =
    env.VERCEL_ENV === "production" || env.REDACT_ENV === "production";
  const required = (name: string): string => {
    const value = env[name];
    if (!value) throw new Error(`${name} is not set`);
    return value;
  };

  if (production && env.REDACT_BAA_SIGNED !== "true") {
    throw new Error(
      "Refusing production mode: set REDACT_BAA_SIGNED=true once the BAAs with Vercel and Supabase are signed",
    );
  }
  if (production && env.REDACT_DEV_USER) {
    throw new Error("REDACT_DEV_USER must not be set in production");
  }
  if (production && !env.REDACT_WORKOS_ORGANIZATION_ID) {
    throw new Error("REDACT_WORKOS_ORGANIZATION_ID is not set");
  }

  const encryptionKey = Buffer.from(
    required("REDACT_ENCRYPTION_KEY"),
    "base64",
  );
  if (encryptionKey.length !== 32) {
    throw new Error("REDACT_ENCRYPTION_KEY must be 32 bytes, base64 encoded");
  }

  const origins = (value: string) =>
    value
      .split(",")
      .map((origin) => origin.trim().replace(/\/+$/, ""))
      .filter(Boolean);

  return {
    databaseUrl: required("DATABASE_URL"),
    encryptionKey,
    baseUrl: origins(required("REDACT_BASE_URL"))[0] as string,
    formerBaseUrls: origins(env.REDACT_FORMER_BASE_URLS ?? ""),
    organizationId: env.REDACT_WORKOS_ORGANIZATION_ID || undefined,
    authkitDomain: env.REDACT_AUTHKIT_DOMAIN?.replace(/\/+$/, "") || undefined,
    redactorUrl: env.REDACTOR_URL || undefined,
    redactorSecret: env.REDACTOR_SECRET || undefined,
    devUser: env.REDACT_DEV_USER || undefined,
  };
}
