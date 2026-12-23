import { redactServer } from "../../server/redact";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => redactServer().api.fetch(request);

export const GET = () =>
  new Response("<!doctype html><title>⋅PHI⋅</title>", {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
