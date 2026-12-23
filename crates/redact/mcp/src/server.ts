import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

/** Sends one JSON request to the web-app HTTP API as the signed-in user. */
export type CallWebApp = (path: string, body: unknown) => Promise<Response>;

const ERRORS: Record<string, string> = {
  sign_in_required: "Not signed in as a member of Intus.",
  invalid_range:
    "start and end must be code-point offsets inside the text, with start before end.",
  redactor_unavailable:
    "The redactor is unavailable, so nothing was redacted. Use redact_range on each piece of PHI instead.",
};

async function run(call: CallWebApp, path: string, body: unknown) {
  let response: Response;
  try {
    response = await call(path, body);
  } catch {
    return failure(
      "The redaction server could not be reached. Nothing was changed.",
    );
  }
  const payload = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  if (!response.ok) {
    const code = typeof payload.error === "string" ? payload.error : "";
    return failure(
      ERRORS[code] ??
        `The redaction server refused the request (${response.status}).`,
    );
  }
  return {
    content: [{ type: "text" as const, text: String(payload.text) }],
    structuredContent: payload,
  };
}

function failure(message: string) {
  return { isError: true, content: [{ type: "text" as const, text: message }] };
}

/** The MCP server for PHI redaction. Dematerialization is deliberately not a tool. */
export function createRedactMcp(call: CallWebApp): McpServer {
  const server = new McpServer({ name: "redact", version: "0.0.0" });

  server.registerTool(
    "redact_range",
    {
      title: "Redact range",
      description:
        "Replace one piece of PHI in a text with a Redaction link. Give the whole text and the start and end of the PHI as code-point offsets (end exclusive). The rest of the text is stored as the Context. Returns the text with the link in place.",
      inputSchema: {
        text: z
          .string()
          .min(1)
          .describe("The whole text that contains the PHI"),
        start: z
          .number()
          .int()
          .min(0)
          .describe("Offset of the first character of the PHI"),
        end: z
          .number()
          .int()
          .min(1)
          .describe("Offset just past the last character of the PHI"),
      },
    },
    ({ text, start, end }) => run(call, "ranges", { text, start, end }),
  );

  server.registerTool(
    "redact_clob",
    {
      title: "Redact clob",
      description:
        "Find all PHI in a text automatically and replace each piece with a Redaction link. Returns the text with the links in place. Detection can miss PHI, so read the result before sharing it.",
      inputSchema: {
        text: z.string().min(1).describe("The text to search for PHI"),
      },
    },
    ({ text }) => run(call, "clobs", { text }),
  );

  server.registerTool(
    "recover_clob",
    {
      title: "Recover clob",
      description:
        "Replace every Redaction link in a text with the PHI it stands for. Each Recovery is recorded in the Access log under the signed-in user. Only call this when the user asks to see the original, and never write the result anywhere shared.",
      inputSchema: {
        text: z.string().min(1).describe("Text that contains Redaction links"),
      },
    },
    ({ text }) => run(call, "recoveries", { text }),
  );

  return server;
}
