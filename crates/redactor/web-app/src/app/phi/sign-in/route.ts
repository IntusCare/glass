import { getSignInUrl } from "@workos-inc/authkit-nextjs";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { redactServer } from "@/server/redact";

export const GET = async (request: NextRequest) => {
  const { config } = redactServer();
  const requested = request.nextUrl.searchParams.get("return") ?? "";
  const returnTo = /^\/phi\/[\w\-/?=&]*$/.test(requested) ? requested : "/phi";
  // Sign-in only completes on the host the callback is registered for, so a
  // visitor on a former address is sent to the current one first.
  const home = new URL(config.baseUrl);
  if (request.nextUrl.host !== home.host) {
    redirect(
      `${home.origin}/phi/sign-in?return=${encodeURIComponent(returnTo)}`,
    );
  }
  redirect(
    await getSignInUrl({
      returnTo,
      ...(config.organizationId
        ? { organizationId: config.organizationId }
        : {}),
    }),
  );
};
