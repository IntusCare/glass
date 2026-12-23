import { getWorkOS, withAuth } from "@workos-inc/authkit-nextjs";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Actor } from "../api/app";
import type { RedactConfig } from "./config";

/**
 * Resolves the WorkOS user behind a request: a browser session cookie, or the
 * OAuth access token an agent presents through the MCP server. Either way the
 * user must belong to the Intus organization.
 */
export function createIdentify(config: RedactConfig) {
  const jwks = config.authkitDomain
    ? createRemoteJWKSet(new URL(`${config.authkitDomain}/oauth2/jwks`))
    : null;
  const members = new Map<string, { actor: Actor | null; until: number }>();

  async function memberFromAccessToken(token: string): Promise<Actor | null> {
    if (!jwks || !config.authkitDomain || !config.organizationId) return null;
    let userId: string;
    try {
      const { payload } = await jwtVerify(token, jwks, {
        issuer: config.authkitDomain,
      });
      if (!payload.sub) return null;
      userId = payload.sub;
    } catch {
      return null;
    }
    const cached = members.get(userId);
    if (cached && cached.until > Date.now()) return cached.actor;
    const workos = getWorkOS();
    const memberships = await workos.userManagement.listOrganizationMemberships(
      {
        userId,
        organizationId: config.organizationId,
        statuses: ["active"],
      },
    );
    const actor =
      memberships.data.length > 0
        ? {
            id: userId,
            email: (await workos.userManagement.getUser(userId)).email,
          }
        : null;
    members.set(userId, { actor, until: Date.now() + 5 * 60 * 1000 });
    return actor;
  }

  return async function identify(request: Request): Promise<Actor | null> {
    if (config.devUser) {
      return { id: `dev_${config.devUser}`, email: config.devUser };
    }
    const bearer = /^Bearer (.+)$/.exec(
      request.headers.get("authorization") ?? "",
    );
    if (bearer?.[1]) return memberFromAccessToken(bearer[1]);
    return sessionActor(config);
  };
}

/** The signed-in browser user, when they belong to the Intus organization. */
export async function sessionActor(
  config: RedactConfig,
): Promise<Actor | null> {
  if (config.devUser) {
    return { id: `dev_${config.devUser}`, email: config.devUser };
  }
  if (!config.organizationId) return null;
  const { user, organizationId } = await withAuth();
  if (!user || organizationId !== config.organizationId) return null;
  return { id: user.id, email: user.email };
}
