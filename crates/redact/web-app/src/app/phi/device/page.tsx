import { sessionActor } from "../../../server/identify";
import { redactServer } from "../../../server/redact";
import { SignInPrompt } from "../sign-in-prompt";
import { ApproveDevice } from "./approve-device";

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const { code = "" } = await searchParams;
  const actor = await sessionActor(redactServer().config);
  if (!actor) {
    return (
      <SignInPrompt returnTo={`/phi/device?code=${encodeURIComponent(code)}`} />
    );
  }
  return (
    <main className="sign-in">
      <h1>⋅PHI⋅</h1>
      <ApproveDevice code={code} email={actor.email} />
    </main>
  );
}
