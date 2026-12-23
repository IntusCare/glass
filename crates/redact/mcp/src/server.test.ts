import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createTestApi, type TestApi } from "@glass/redact-web-app/testing";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpHandler } from "./http";
import { createRedactMcp } from "./server";

const NOTE = "Called Maria Lopez about the fall. DOB 03/14/1948.";
const LINK = /https:\/\/redact\.test\/phi\/[0-9a-f-]{36}/g;

let web: TestApi;
let redactorDown = false;

beforeAll(async () => {
  web = await createTestApi({
    detect: async (text) => {
      if (redactorDown) throw new Error("down");
      return ["Maria Lopez", "03/14/1948"]
        .map((phi) => ({
          start: text.indexOf(phi),
          end: text.indexOf(phi) + phi.length,
        }))
        .filter((span) => span.start >= 0);
    },
  });
});
afterAll(() => web.close());

/** An MCP client whose tools reach the web-app as the given user. */
async function clientAs(user: string | null) {
  const server = createRedactMcp((path, body) =>
    web.api.fetch(
      new Request(`https://redact.test/phi/api/${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(user ? { "x-test-user": user } : {}),
        },
        body: JSON.stringify(body),
      }),
    ),
  );
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

// biome-ignore lint/suspicious/noExplicitAny: tool results are loose JSON
async function tool(client: Client, name: string, args: object): Promise<any> {
  return client.callTool({ name, arguments: { ...args } });
}

describe("redact tools", () => {
  test("offers redact range, redact clob and recover clob, and no dematerialization", async () => {
    const { tools } = await (await clientAs("ana@intus.care")).listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "recover_clob",
      "redact_clob",
      "redact_range",
    ]);
  });

  test("redact range puts a Redaction link where the range was", async () => {
    const client = await clientAs("ana@intus.care");
    const start = NOTE.indexOf("Maria Lopez");
    const result = await tool(client, "redact_range", {
      text: NOTE,
      start,
      end: start + "Maria Lopez".length,
    });

    const text: string = result.content[0].text;
    expect(text).not.toContain("Maria Lopez");
    expect(text).toMatch(
      /^Called https:\/\/redact\.test\/phi\/[0-9a-f-]{36} about the fall\./,
    );
    expect(text).toContain(result.structuredContent.link);
  });

  test("redact range rejects a range outside the text", async () => {
    const client = await clientAs("ana@intus.care");
    const result = await tool(client, "redact_range", {
      text: NOTE,
      start: 10,
      end: 999,
    });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("offsets");
  });

  test("redact clob replaces every detected piece of PHI", async () => {
    const client = await clientAs("ana@intus.care");
    const result = await tool(client, "redact_clob", { text: NOTE });

    const text: string = result.content[0].text;
    expect(text).not.toContain("Maria Lopez");
    expect(text).not.toContain("03/14/1948");
    expect(text.match(LINK)).toHaveLength(2);
  });

  test("recover clob puts the PHI back and logs a Recovery per Redaction", async () => {
    const ana = await clientAs("ana@intus.care");
    const redacted: string = (await tool(ana, "redact_clob", { text: NOTE }))
      .content[0].text;

    const ben = await clientAs("ben@intus.care");
    const recovered = await tool(ben, "recover_clob", { text: redacted });
    expect(recovered.content[0].text).toBe(NOTE);

    const token = (redacted.match(LINK) as string[])[0]?.split("/").pop();
    const page = await web.call("GET", `/phi/api/redactions/${token}`, {
      as: "ana@intus.care",
    });
    const recoveries = page.json.accessLog.filter(
      (entry: { event: string }) => entry.event === "recovery",
    );
    expect(recoveries.map((r: { actor: string }) => r.actor)).toContain(
      "ben@intus.care",
    );
    expect(
      recoveries.flatMap((r: { tokens: string[] }) => r.tokens),
    ).toHaveLength(2);
  });

  test("when the redactor is down only redact clob fails", async () => {
    const client = await clientAs("ana@intus.care");
    redactorDown = true;
    try {
      const clob = await tool(client, "redact_clob", { text: NOTE });
      expect(clob.isError).toBe(true);
      expect(clob.content[0].text).toContain("redact_range");
      expect(clob.content[0].text).not.toContain("Maria");

      const range = await tool(client, "redact_range", {
        text: NOTE,
        start: 7,
        end: 18,
      });
      expect(range.isError).toBeFalsy();
    } finally {
      redactorDown = false;
    }
  });

  test("a caller who is not signed in gets nothing back", async () => {
    const client = await clientAs(null);
    const result = await tool(client, "recover_clob", { text: NOTE });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("Not signed in");
  });
});

describe("MCP endpoint", () => {
  const handle = createMcpHandler({
    webAppUrl: "https://redact.test",
    authkitDomain: "https://intus.authkit.test",
    // The bearer token stands in for a WorkOS access token: the web-app test
    // adapter reads the user from it.
    fetch: ((url: string, init: RequestInit) => {
      const headers = new Headers(init.headers);
      const user = headers.get("authorization")?.replace("Bearer ", "") ?? "";
      headers.delete("authorization");
      headers.set("x-test-user", user);
      return web.api.fetch(new Request(url, { ...init, headers }));
    }) as typeof fetch,
  });

  test("sends a caller without a token to WorkOS to sign in", async () => {
    const response = await handle(
      new Request("https://mcp.test/mcp", { method: "POST", body: "{}" }),
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain(
      'resource_metadata="https://mcp.test/.well-known/oauth-protected-resource"',
    );

    const metadata = await handle(
      new Request("https://mcp.test/.well-known/oauth-protected-resource"),
    );
    expect((await metadata.json()).authorization_servers).toEqual([
      "https://intus.authkit.test",
    ]);
  });

  test("answers 401 when the web-app no longer accepts the token", async () => {
    const call = (id: number, method: string, params: object) =>
      handle(
        new Request("https://mcp.test/mcp", {
          method: "POST",
          headers: {
            // An empty user: the web-app refuses it, as it would an expired token.
            authorization: "Bearer ",
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
          },
          body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
        }),
      );
    const response = await call(1, "tools/call", {
      name: "recover_clob",
      arguments: { text: NOTE },
    });
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain(
      "resource_metadata",
    );
  });

  test("acts as the user whose token it was given", async () => {
    const client = new Client({ name: "test", version: "0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL("https://mcp.test/mcp"), {
        fetch: (url, init) => handle(new Request(url, init)),
        requestInit: { headers: { authorization: "Bearer cy@intus.care" } },
      }),
    );
    const result = await tool(client, "redact_range", {
      text: NOTE,
      start: 7,
      end: 18,
    });
    const token = result.structuredContent.token;
    const page = await web.call("GET", `/phi/api/redactions/${token}`, {
      as: "ana@intus.care",
    });
    const made = page.json.redactions.find(
      (redaction: { token: string }) => redaction.token === token,
    );
    expect(made.createdBy).toBe("cy@intus.care");
  });
});
