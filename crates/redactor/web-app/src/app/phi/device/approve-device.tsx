"use client";

import { useState } from "react";

type State = "asking" | "working" | "approved" | "failed";

/** The signed-in user confirms that the redact hotkey on their Mac may act as them. */
export function ApproveDevice({
  code,
  email,
}: {
  code: string;
  email: string;
}) {
  const [state, setState] = useState<State>("asking");

  async function approve() {
    setState("working");
    const response = await fetch(
      `/phi/api/device/sign-ins/${encodeURIComponent(code)}/approval`,
      { method: "POST" },
    );
    setState(response.ok ? "approved" : "failed");
  }

  if (state === "approved") {
    return <p role="status">Signed in. You can close this tab and redact.</p>;
  }
  return (
    <>
      <p>
        Let the redact hotkey on this Mac act as <strong>{email}</strong> for 90
        days?
      </p>
      <p>
        Only continue if you just pressed the hotkey and it shows code{" "}
        <strong className="code">{code}</strong>.
      </p>
      <button
        type="button"
        className="button primary"
        disabled={state === "working"}
        onClick={approve}
      >
        Allow
      </button>
      {state === "failed" && (
        <p role="alert">
          This code has expired or was already used. Press the hotkey again.
        </p>
      )}
    </>
  );
}
