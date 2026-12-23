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
// here, so the test never needs to script Chrome.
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

afterAll(() => {
  server?.stop(true);
});

test.skipIf(!enabled)(
  "Cmd+Shift+R in Chrome replaces the selection with a Redaction link",
  async () => {
    const pageUrl = `http://localhost:${server.port}/`;
    await $`printf %s ${clipboard} | pbcopy`;
    await $`open -a "Google Chrome" ${pageUrl}`;
    await until(() => loads === 1, 15, "the page to load in Chrome");
    await $`osascript -e 'tell application "Google Chrome" to activate'`;
    await Bun.sleep(1000);

    await $`osascript -e 'tell application "System Events" to keystroke "r" using {command down, shift down}'`;
    await until(() => text.includes("/phi/"), 30, "the link to be pasted");

    const link = text.slice(before.length, text.length - after.length);
    expect(text).toBe(`${before}${link}${after}`);
    expect(link).toMatch(new RegExp(`^${baseUrl}/phi/[0-9a-f-]{36}$`));

    // Raycast took the hotkey: Chrome did not hard reload the page.
    await Bun.sleep(1000);
    expect(loads).toBe(1);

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
