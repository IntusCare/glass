import { expect, test } from "bun:test";
import os from "node:os";
import path from "node:path";
import { fs } from "zx";
import { placeScript, scriptCommandsDir } from "./setup";

test("places an executable Raycast Script Command in the user's folder", async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), "redact-setup-"));
  const target = await placeScript(import.meta.dir, scriptCommandsDir(home));

  expect(target).toBe(
    path.join(home, ".config/intus-redact/raycast/redact-phi.applescript"),
  );
  const placed = await fs.readFile(target, "utf8");
  expect(placed).toContain("@raycast.title Redact PHI");
  expect((await fs.stat(target)).mode & 0o111).not.toBe(0);
  await fs.remove(home);
});
