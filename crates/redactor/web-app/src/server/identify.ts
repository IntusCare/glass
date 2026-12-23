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
  const members = new Map<string, { member: boolean; until: number }>();

  /** Asks WorkOS, at most once every five minutes per user. */
  async function isMember(userId: string): Promise<boolean> {
    if (config.devUser) return true;
    if (!config.organizationId) return false;
    const cached = members.get(userId);
    if (cached && cached.until > Date.now()) return cached.member;
    const memberships =
      await getWorkOS().userManagement.listOrganizationMemberships({
        userId,
        organizationId: config.organizationId,
        statuses: ["active"],
      });
    const member = memberships.data.length > 0;
    members.set(userId, { member, until: Date.now() + 5 * 60 * 1000 });
    return member;
  }

  async function memberFromAccessToken(token: string): Promise<Actor | null> {
    if (!jwks || !config.authkitDomain) return null;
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
    if (!(await isMember(userId))) return null;
    const user = await getWorkOS().userManagement.getUser(userId);
    return { id: userId, email: user.email };
  }

  async function identify(request: Request): Promise<Actor | null> {
    if (config.devUser) {
      return { id: `dev_${config.devUser}`, email: config.devUser };
    }
    const bearer = /^Bearer (.+)$/.exec(
      request.headers.get("authorization") ?? "",
    );
    if (bearer?.[1]) return memberFromAccessToken(bearer[1]);
    return sessionActor(config);
  }

  return { identify, isMember };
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
