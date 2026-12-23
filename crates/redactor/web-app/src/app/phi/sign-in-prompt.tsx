/** All a visitor sees until they sign in as a member of Intus. */
export function SignInPrompt({ returnTo }: { returnTo: string }) {
  return (
    <main className="sign-in">
      <h1>⋅PHI⋅</h1>
      <p>Sign in with your Intus account to continue.</p>
      <a
        className="button primary"
        href={`/phi/sign-in?return=${encodeURIComponent(returnTo)}`}
      >
        Sign in
      </a>
    </main>
  );
}
