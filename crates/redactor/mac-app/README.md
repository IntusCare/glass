# Redact PHI hotkey (macOS)

Select PHI anywhere on your Mac, press Cmd+Shift+R, and the selection is replaced with a Redaction link that only signed-in Intus staff can open.

## Install

From this folder, with [Bun](https://bun.sh) installed:

```sh
bun install && bun run setup
```

The setup installs Homebrew if it is missing, installs Raycast with Homebrew if it is missing, and copies `redact-phi.applescript` to `~/.config/intus-redact/raycast`. To send Redactions somewhere other than `https://apps.intus.care` (the temporary Vercel address, for example), pass it: `bun run setup https://example.vercel.app`.

Three steps need a person:

1. Open Raycast Settings, then Extensions. Press `+`, choose **Add Script Directory**, and pick `~/.config/intus-redact/raycast`.
2. Find **Redact PHI** in the list, click **Record Hotkey**, and press Cmd+Shift+R.
3. Select a word in a text box in Chrome and press Cmd+Shift+R. macOS asks to let Raycast control your computer (Accessibility) and your browser (Automation). Allow both, then press the hotkey again.

Check that the page did not reload. Raycast now owns Cmd+Shift+R in every app, so hard reload in browsers no longer has a shortcut while Raycast runs (see ADR 0003). If the page did reload, Raycast is not running or the hotkey was not recorded.

## First use

The first press opens a browser tab showing a short code. Sign in with your Intus account, check the code matches the notification, and press **Allow**. The script stores a token in the macOS Keychain that lasts 90 days, then redacts the selection. After that the hotkey works without a browser.

## What it does

1. Saves the clipboard.
2. Copies the selection with Cmd+C.
3. Reads the Context without disturbing the selection: the text of the focused field through macOS Accessibility, the window title, and in Chrome, Safari, Arc, Edge and Brave the address of the front tab. In Firefox and other apps the Context is the app name and window title.
4. Sends the selection and Context with `curl`.
5. Pastes the returned link over the selection.
6. Restores the clipboard.

If the upload or sign-in fails, the selection is left as it was, the clipboard is restored, and a notification says what happened.

## Remove

Delete `~/.config/intus-redact`, remove the script directory in Raycast, and run `security delete-generic-password -s care.intus.redact`.
