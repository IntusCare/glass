import { createMcpHandler } from "../src/http";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const handle = createMcpHandler({
  webAppUrl: required("REDACT_WEB_APP_URL"),
  authkitDomain: required("REDACT_AUTHKIT_DOMAIN"),
});

export { handle as DELETE, handle as GET, handle as POST };
