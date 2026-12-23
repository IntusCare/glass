import { describe, expect, test } from "bun:test";
import { loadConfig } from "./config";

const base = {
  DATABASE_URL: "postgres://localhost/redact",
  REDACT_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"),
  REDACT_BASE_URL: "https://g-redact.vercel.app/",
  REDACT_WORKOS_ORGANIZATION_ID: "org_intus",
};

describe("server configuration", () => {
  test("refuses production mode until the BAAs are marked signed", () => {
    expect(() => loadConfig({ ...base, VERCEL_ENV: "production" })).toThrow(
      /REDACT_BAA_SIGNED/,
    );
    expect(
      loadConfig({
        ...base,
        VERCEL_ENV: "production",
        REDACT_BAA_SIGNED: "true",
      }).baseUrl,
    ).toBe("https://g-redact.vercel.app");
  });

  test("allows a preview deployment for synthetic text", () => {
    expect(loadConfig({ ...base, VERCEL_ENV: "preview" }).organizationId).toBe(
      "org_intus",
    );
  });

  test("refuses a stand-in user in production", () => {
    expect(() =>
      loadConfig({
        ...base,
        VERCEL_ENV: "production",
        REDACT_BAA_SIGNED: "true",
        REDACT_DEV_USER: "dev@intus.care",
      }),
    ).toThrow(/REDACT_DEV_USER/);
  });

  test("refuses an encryption key that is not 32 bytes", () => {
    expect(() =>
      loadConfig({ ...base, REDACT_ENCRYPTION_KEY: "c2hvcnQ=" }),
    ).toThrow(/32 bytes/);
  });
});
