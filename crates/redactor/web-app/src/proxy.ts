import { authkitProxy } from "@workos-inc/authkit-nextjs";
import {
  type NextFetchEvent,
  type NextRequest,
  NextResponse,
} from "next/server";

const authkit = process.env.WORKOS_CLIENT_ID ? authkitProxy() : null;

// Without WorkOS settings (local development with REDACT_DEV_USER) there is no
// session to manage, so requests pass straight through.
export default function proxy(request: NextRequest, event: NextFetchEvent) {
  return authkit ? authkit(request, event) : NextResponse.next();
}

export const config = { matcher: ["/phi", "/phi/:path*"] };
