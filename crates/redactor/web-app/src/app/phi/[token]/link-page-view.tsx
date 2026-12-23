"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  type AccessEvent,
  DEMATERIALIZATION_CONFIRMATION_LENGTH,
  type FeedbackLabel,
  type LinkPage,
} from "@/api/app";

type Redaction = LinkPage["redactions"][number];

const EVENT_VERBS: Record<AccessEvent, string> = {
  view: "viewed",
  copy: "copied",
  recovery: "recovered",
  dematerialization: "dematerialized",
};

const LABEL_NAMES: Record<FeedbackLabel, string> = {
  not_phi: "This is not PHI",
  should_be_automatic: "This should have been redacted automatically",
};

async function post(path: string, body: unknown): Promise<Response> {
  return fetch(`/phi/api/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function LinkPageView({ page }: { page: LinkPage }) {
  const router = useRouter();
  const readable = page.redactions.filter((r) => r.text !== null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState("");
  const [dematerializing, setDematerializing] = useState<Redaction | null>(
    null,
  );
  const parent = useRef<HTMLInputElement>(null);

  const allChecked = readable.length > 0 && checked.size === readable.length;
  useEffect(() => {
    if (parent.current) {
      parent.current.indeterminate = checked.size > 0 && !allChecked;
    }
  }, [checked, allChecked]);

  // Copying is the moment PHI leaves this page, so it is logged before the
  // clipboard is written and refused when it cannot be logged.
  async function copy(redactions: Redaction[]) {
    const logged = post("copies", {
      tokens: redactions.map((r) => r.token),
    }).then((response) => {
      if (!response.ok) throw new Error("not logged");
    });
    const text = redactions.map((r) => r.text).join("\n");
    try {
      if (typeof ClipboardItem === "undefined") {
        await logged;
        await navigator.clipboard.writeText(text);
      } else {
        // Safari only allows a clipboard write started inside the click, so
        // the write starts now and its content waits for the log entry.
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/plain": logged.then(
              () => new Blob([text], { type: "text/plain" }),
            ),
          }),
        ]);
      }
    } catch {
      setNotice("Could not copy. Nothing was put on the clipboard.");
      router.refresh();
      return;
    }
    setNotice(
      redactions.length === 1
        ? "Copied 1 Redaction."
        : `Copied ${redactions.length} Redactions.`,
    );
    router.refresh();
  }

  async function label(redaction: Redaction, name: FeedbackLabel) {
    await post(`redactions/${redaction.token}/feedback`, { label: name });
    setNotice("Feedback recorded.");
    router.refresh();
  }

  function toggle(token: string) {
    const next = new Set(checked);
    if (!next.delete(token)) next.add(token);
    setChecked(next);
  }

  const number = (token: string) =>
    page.redactions.findIndex((r) => r.token === token) + 1;

  return (
    <main className="link-page">
      <header>
        <h1>⋅PHI⋅</h1>
        <div className="actions">
          <button
            type="button"
            className="button primary"
            disabled={readable.length === 0}
            onClick={() => copy(readable)}
          >
            Copy whole text
          </button>
          <button
            type="button"
            className="button"
            disabled={checked.size === 0}
            onClick={() => copy(readable.filter((r) => checked.has(r.token)))}
          >
            Copy checked ({checked.size})
          </button>
        </div>
      </header>
      <p className="notice" role="status" aria-live="polite">
        {notice}
      </p>

      <section aria-labelledby="context-title">
        <label className="context">
          <input
            ref={parent}
            type="checkbox"
            aria-label="Select every Redaction"
            checked={allChecked}
            disabled={readable.length === 0}
            onChange={() =>
              setChecked(
                allChecked ? new Set() : new Set(readable.map((r) => r.token)),
              )
            }
          />
          <span>
            <span id="context-title" className="context-title">
              {page.context.title}
            </span>
            {page.context.address && (
              <span className="context-address">{page.context.address}</span>
            )}
          </span>
        </label>

        <ul className="redactions">
          {page.redactions.map((redaction) => (
            <li
              key={redaction.token}
              className={redaction.token === page.opened ? "opened" : undefined}
              aria-current={
                redaction.token === page.opened ? "true" : undefined
              }
            >
              <input
                type="checkbox"
                aria-label={`Select Redaction ${number(redaction.token)}`}
                checked={checked.has(redaction.token)}
                disabled={redaction.text === null}
                onChange={() => toggle(redaction.token)}
              />
              <div className="redaction-body">
                {redaction.text === null ? (
                  <p className="dematerialized">Dematerialized</p>
                ) : (
                  <p className="redaction-text">{redaction.text}</p>
                )}
                <p className="meta">
                  Redaction {number(redaction.token)}, by {redaction.createdBy},{" "}
                  <Time at={redaction.createdAt} />
                </p>
                {redaction.labels.length > 0 && (
                  <ul className="labels">
                    {redaction.labels.map((l) => (
                      <li key={`${l.label}-${l.by}`}>
                        {LABEL_NAMES[l.label]} ({l.by})
                      </li>
                    ))}
                  </ul>
                )}
                {redaction.text !== null && (
                  <div className="row-actions">
                    <button
                      type="button"
                      className="button"
                      onClick={() => copy([redaction])}
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      className="button quiet"
                      onClick={() => label(redaction, "not_phi")}
                    >
                      {LABEL_NAMES.not_phi}
                    </button>
                    <button
                      type="button"
                      className="button quiet"
                      onClick={() => label(redaction, "should_be_automatic")}
                    >
                      {LABEL_NAMES.should_be_automatic}
                    </button>
                    <button
                      type="button"
                      className="button quiet danger"
                      onClick={() => setDematerializing(redaction)}
                    >
                      Dematerialize
                    </button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="access-log-title">
        <h2 id="access-log-title">Access log</h2>
        <table className="access-log">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Who</th>
              <th scope="col">What</th>
            </tr>
          </thead>
          <tbody>
            {page.accessLog.toReversed().map((entry) => (
              <tr key={`${entry.at}-${entry.actor}-${entry.event}`}>
                <td>
                  <Time at={entry.at} />
                </td>
                <td>{entry.actor}</td>
                <td>
                  {EVENT_VERBS[entry.event]}{" "}
                  {entry.tokens.map((t) => `Redaction ${number(t)}`).join(", ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {dematerializing && (
        <DematerializeDialog
          redaction={dematerializing}
          number={number(dematerializing.token)}
          onClose={(done) => {
            setDematerializing(null);
            if (done) {
              setChecked(new Set());
              setNotice("Dematerialized. The text cannot be recovered.");
              router.refresh();
            }
          }}
        />
      )}
    </main>
  );
}

function Time({ at }: { at: string }) {
  // Rendered in UTC so the server and the browser agree on the text.
  return <time dateTime={at}>{at.slice(0, 16).replace("T", " ")} UTC</time>;
}

function DematerializeDialog({
  redaction,
  number,
  onClose,
}: {
  redaction: Redaction;
  number: number;
  onClose: (done: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const text = redaction.text ?? "";
  const long = text.length > DEMATERIALIZATION_CONFIRMATION_LENGTH;

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function submit() {
    const response = await post(
      `redactions/${redaction.token}/dematerialization`,
      {
        confirmation: typed,
      },
    );
    if (response.ok) onClose(true);
    else if (response.status === 422) {
      setError("That does not match the Redaction's text.");
    } else setError("Could not dematerialize. Try again.");
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="dematerialize-title"
      onClose={() => onClose(false)}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <h2 id="dematerialize-title">Dematerialize Redaction {number}</h2>
        <p>
          This removes the text for good. Its link will show "Dematerialized"
          and the Access log stays.
        </p>
        <label htmlFor="dematerialize-confirmation">
          {long
            ? `Type the first ${DEMATERIALIZATION_CONFIRMATION_LENGTH} characters of the Redaction to confirm`
            : "Type the Redaction's text to confirm"}
        </label>
        <textarea
          id="dematerialize-confirmation"
          autoComplete="off"
          rows={long || text.includes("\n") ? 3 : 1}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button
            type="button"
            className="button"
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="button danger"
            disabled={typed.length === 0}
          >
            Dematerialize
          </button>
        </div>
      </form>
    </dialog>
  );
}
