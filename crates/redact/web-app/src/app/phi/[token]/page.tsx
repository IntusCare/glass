import { notFound } from "next/navigation";
import { HttpError } from "../../../api/app";
import { sessionActor } from "../../../server/identify";
import { redactServer } from "../../../server/redact";
import { SignInPrompt } from "../sign-in-prompt";
import { LinkPageView } from "./link-page-view";

export const dynamic = "force-dynamic";

export default async function Page({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const { api, config } = redactServer();
  const actor = await sessionActor(config);
  if (!actor) return <SignInPrompt returnTo={`/phi/${token}`} />;
  try {
    return <LinkPageView page={await api.openLink(actor, token)} />;
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) notFound();
    throw error;
  }
}
