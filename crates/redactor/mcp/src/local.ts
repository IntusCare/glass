#!/usr/bin/env bun
import { createMcpHandler } from "./http";

/** Serves the MCP endpoint on this machine, in front of a local web-app. */
if (import.meta.main) {
  const webAppUrl = process.env.REDACT_WEB_APP_URL ?? "http://localhost:3210";
  const port = Number(process.env.PORT ?? 3212);
  Bun.serve({
    port,
    fetch: createMcpHandler({
      webAppUrl,
      authkitDomain: process.env.REDACT_AUTHKIT_DOMAIN ?? webAppUrl,
    }),
  });
  console.log(`MCP endpoint on http://localhost:${port}/mcp`);
}
