import { getSignInUrl } from "@workos-inc/authkit-nextjs";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { redactServer } from "../../../server/redact";

export const GET = async (request: NextRequest) => {
  const { config } = redactServer();
  const requested = request.nextUrl.searchParams.get("return") ?? "";
  const returnTo = /^\/phi\/[\w\-/?=&]*$/.test(requested) ? requested : "/phi";
  redirect(
    await getSignInUrl({
      returnTo,
      ...(config.organizationId
        ? { organizationId: config.organizationId }
        : {}),
    }),
  );
};
