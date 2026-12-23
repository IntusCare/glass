# Flows

The four things that happen in `redactor`, step by step. The parts are described in [architecture.md](./architecture.md).

## A person redacts with the hotkey

![Hotkey flow](./diagrams/hotkey-flow.svg)

1. Select the PHI and press Cmd+Shift+R. Raycast owns the hotkey, so a browser does not hard-reload ([ADR 0003](../../../docs/adr/0003-cmd-shift-r-bound-through-raycast.md)).
2. The script copies the selection, then reads the rest of the field through the macOS Accessibility API and the page address from the browser. Reading this way leaves the selection in place.
3. It posts the selection and the Context to `web-app`.
4. `web-app` stores both encrypted and answers with a Redaction link.
5. The script pastes the link over the selection and puts back whatever was on the clipboard.

If anything fails, nothing is pasted, the selection is unchanged, and a notification says why.

Redactions made in the same document share one Context, so they appear together on one link page.

## The hotkey signs in for the first time

![Device sign-in flow](./diagrams/device-sign-in-flow.svg)

AppleScript cannot receive a browser redirect, so the script asks for a one-time code and waits.

1. The script asks `web-app` for a code and a poll secret.
2. It opens the approval page in your default browser and shows the code in a notification.
3. You sign in, check that the page shows the same code, and approve.
4. The script, which has been polling with its secret, receives a device token and stores it in the Keychain.

The code expires after 10 minutes. The token lasts 90 days and stops working sooner if you leave the Intus organization.

## An agent redacts through MCP

![Agent flow](./diagrams/agent-flow.svg)

| Tool | Use it when | What happens |
| --- | --- | --- |
| `redact_clob` | You have text and do not know where the PHI is | `censor` finds the spans, each becomes a Redaction |
| `redact_range` | You know exactly which characters are PHI | That range becomes a Redaction, the rest is the Context |
| `recover_clob` | The user asks to see the original | Links are replaced by their text, and a Recovery is logged |

Each call gets its own Context. Detection can miss PHI, so the agent reads the result of `redact_clob` before sharing it. If `censor` is down, `redact_clob` fails with a clear message and `redact_range` still works.

Dematerialization is not a tool. It happens on the link page only.

## Someone opens a Redaction link

![Open link flow](./diagrams/open-link-flow.svg)

1. The link asks for sign-in. Only active members of the Intus organization get past it.
2. The page shows every Redaction in that Context, with checkboxes, and the Context's title and address.
3. Opening the page writes a view to the Access log. A reload by the same person within five minutes is logged once.
4. "Copy whole text" and "Copy checked" write a copy to the Access log.
5. To dematerialize, type the Redaction's text and confirm. The text and the Context body are erased. This cannot be undone.

The Access log is shown at the bottom of the page, so every reader sees who else has looked.

## Editing the diagrams

Each diagram in [`diagrams/`](./diagrams) has four files: the Mermaid source (`.mmd`), an editable scene (`.excalidraw`, open it at excalidraw.com), and the rendered `.svg` and `.png`. Change the `.mmd` and render again with the gstack `diagram` skill.
