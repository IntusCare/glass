// End-to-end test of the Cmd+Shift+R hotkey, as a person uses it in Chrome.
//
// It drives the real desktop, so it only runs when asked:
//   REDACT_E2E=1 bun test hotkey.e2e.test.ts
//
// Before running: `mise run redact` is up, `mise run redact:hotkey` is installed,
// Raycast has "Redact PHI" on Cmd+Shift+R with its macOS permissions granted, the
// hotkey has signed in once, and the terminal running this test may send
// keystrokes (System Settings, Privacy & Security, Accessibility).
// Synthetic text only.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { $ } from "zx";

const baseUrl = process.env.REDACT_BASE_URL ?? "http://localhost:3210";
const enabled = process.env.REDACT_E2E === "1" && process.platform === "darwin";

const before = "Visit note (synthetic). Patient: ";
const selected = "Maria Lopez, DOB 03/14/1948";
const after = ". Follow up in two weeks.";
const pageTitle = "Synthetic Chart Note Editor";
const clipboard = "clipboard-before-the-hotkey";

// The page selects the text itself and reports each load and each edit back
// here, so the test never needs to read Chrome.
const page = `<!doctype html><html><head><title>${pageTitle}</title></head><body>
<textarea id="note" rows="6" cols="80">${before}${selected}${after}</textarea>
<script>
const note = document.getElementById("note");
const report = (path) => fetch(path, { method: "POST", body: note.value });
note.addEventListener("input", () => report("/edited"));
note.focus();
note.setSelectionRange(${before.length}, ${before.length + selected.length});
report("/loaded");
</script></body></html>`;

let loads = 0;
let text = "";
let server: ReturnType<typeof Bun.serve>;

async function until(done: () => boolean, seconds: number, what: string) {
  const deadline = Date.now() + seconds * 1000;
  while (!done()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
    await Bun.sleep(100);
  }
}

beforeAll(() => {
  if (!enabled) return;
  server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    async fetch(request) {
      const { pathname } = new URL(request.url);
      if (pathname === "/loaded") loads += 1;
      if (pathname === "/loaded" || pathname === "/edited") {
        text = await request.text();
        return new Response(null, { status: 204 });
      }
      return new Response(page, { headers: { "content-type": "text/html" } });
    },
  });
});

afterAll(async () => {
  if (!enabled) return;
  const pageUrl = `http://localhost:${server.port}/`;
  await $`osascript -e ${`tell application "Google Chrome" to close (every tab of every window whose URL is "${pageUrl}")`}`.nothrow();
  server.stop(true);
});

// Opens the page in Chrome, presses the hotkey on its selection, and returns
// the text the page holds once the link is pasted.
async function pressHotkey() {
  const loadsBefore = loads;
  text = "";
  await $`open -a "Google Chrome" ${`http://localhost:${server.port}/`}`;
  await until(
    () => loads === loadsBefore + 1,
    15,
    "the page to load in Chrome",
  );
  await $`osascript -e 'tell application "Google Chrome" to activate'`;
  await Bun.sleep(1000);

  await $`osascript -e 'tell application "System Events" to keystroke "r" using {command down, shift down}'`;
  await until(() => text.includes("/phi/"), 30, "the link to be pasted");
  // Give the script time to restore the clipboard after the paste.
  await Bun.sleep(1500);
  expect(loads).toBe(loadsBefore + 1);
  return text;
}

// Every item on the clipboard, with each format's data, one line per format.
const dumpClipboard = `use framework "AppKit"
use scripting additions
set out to ""
set itemNumber to 0
repeat with anItem in current application's NSPasteboard's generalPasteboard()'s pasteboardItems()
	set itemNumber to itemNumber + 1
	repeat with aType in anItem's types()
		set theData to (anItem's dataForType:aType)
		set encoded to ""
		if theData is not missing value then set encoded to (theData's base64EncodedStringWithOptions:0) as text
		set out to out & itemNumber & " " & (aType as text) & " " & encoded & linefeed
	end repeat
end repeat
return out`;

// Puts one object on the clipboard; `object` is an AppleScript expression.
const writeClipboard = (object: string) => `use framework "AppKit"
set pasteboard to current application's NSPasteboard's generalPasteboard()
pasteboard's clearContents()
pasteboard's writeObjects:{${object}}`;

const osascript = async (script: string) =>
  (await $({ input: script })`osascript -`.quiet()).stdout;

test.skipIf(!enabled)(
  "Cmd+Shift+R in Chrome replaces the selection with a Redaction link",
  async () => {
    const pageUrl = `http://localhost:${server.port}/`;
    await $`printf %s ${clipboard} | pbcopy`;
    const result = await pressHotkey();

    const link = result.slice(before.length, result.length - after.length);
    expect(result).toBe(`${before}${link}${after}`);
    expect(link).toMatch(new RegExp(`^${baseUrl}/phi/[0-9a-f-]{36}$`));

    expect((await $`pbpaste`).stdout).toBe(clipboard);

    // The link page data, read with the hotkey's own sign-in.
    const token = (
      await $`security find-generic-password -s care.intus.redact -a ${baseUrl} -w`.quiet()
    ).stdout.trim();
    const id = link.slice(link.lastIndexOf("/") + 1);
    const response = await fetch(`${baseUrl}/phi/api/redactions/${id}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(response.status).toBe(200);
    const body = JSON.stringify(await response.json());
    expect(body).toContain(selected);
    expect(body).toContain(pageUrl);
    expect(body).toContain(pageTitle);
  },
  60_000,
);

test.skipIf(!enabled).each([
  [
    "an image",
    `current application's NSImage's imageNamed:"NSComputer"`,
    "public.tiff",
  ],
  [
    "a file",
    `current application's NSURL's fileURLWithPath:"${import.meta.path}"`,
    "public.file-url",
  ],
])(
  "Cmd+Shift+R gives back %s that was on the clipboard",
  async (_name, object, format) => {
    await osascript(writeClipboard(object));
    const clipboardBefore = await osascript(dumpClipboard);
    expect(clipboardBefore).toContain(format);

    expect(await pressHotkey()).toContain(`${baseUrl}/phi/`);

    expect(await osascript(dumpClipboard)).toBe(clipboardBefore);
  },
  60_000,
);
