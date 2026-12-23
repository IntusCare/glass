import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createRedactMcp } from "./server";

export type McpHttpOptions = {
  /** Origin of the web-app, for example https://apps.intus.care */
  webAppUrl: string;
  /** The WorkOS AuthKit domain that signs users in, for example https://x.authkit.app */
  authkitDomain: string;
  fetch?: typeof fetch;
};

const METADATA_PATH = "/.well-known/oauth-protected-resource";

/**
 * The MCP endpoint. It holds no key of its own: the caller's WorkOS access
 * token is passed to the web-app, which checks it and names the user in the
 * Access log.
 */
export function createMcpHandler(options: McpHttpOptions) {
  const send = options.fetch ?? fetch;

  return async function handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith(METADATA_PATH)) {
      return Response.json({
        resource: url.origin,
        authorization_servers: [options.authkitDomain],
        bearer_methods_supported: ["header"],
      });
    }

    const authorization = request.headers.get("authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: {
          "content-type": "application/json",
          "www-authenticate": `Bearer error="unauthorized", resource_metadata="${url.origin}${METADATA_PATH}"`,
        },
      });
    }

    const server = createRedactMcp((path, body) =>
      send(`${options.webAppUrl}/phi/api/${path}`, {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
    // Stateless: each request gets its own server, so no session can outlive
    // the token that opened it.
    const transport = new WebStandardStreamableHTTPServerTransport({
      enableJsonResponse: true,
    });
    await server.connect(transport);
    return transport.handleRequest(request);
  };
}
