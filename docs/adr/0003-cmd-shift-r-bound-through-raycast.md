# The hotkey is Cmd+Shift+R, bound through Raycast

The redact hotkey must be reachable with the left hand alone, and Cmd+Shift+R was chosen even though browsers use it for hard reload (Safari: Show Reader). User reports say a key bound in the macOS Shortcuts app loses to the focused app's own shortcut, while a hotkey tool that registers a system hot key takes the key in every app, so the binding lives in Raycast and setup installs Homebrew and Raycast. We have not verified on a Mac which mechanism Raycast uses, so the setup directions include a check: press the key in Chrome and confirm the page does not reload.

## Considered Options

- Ctrl+Option+R in the built-in Shortcuts app: no known conflict and nothing to install, but rejected in favor of the more memorable key.

## Consequences

Hard reload by Cmd+Shift+R stops working in every browser while Raycast runs. The key is recorded by hand in Raycast, so a person can choose another.
