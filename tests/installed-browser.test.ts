import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

// Since Remotion 4.0.547 the public ensureBrowser() calls onBrowserDownload on every call to ask for a
// version (preferRequestedVersion: true), so a callback that throws to forbid downloads fails even
// with the headless shell installed. Browser checks go through ensureInstalledBrowser() instead.
test("no browser check forbids downloads through the public ensureBrowser()", () => {
  const files = execFileSync("git", ["ls-files", "-z", "src", "scripts", "tests"], { encoding: "utf8" })
    .split("\0")
    .filter((file) => /\.(ts|tsx|mts)$/.test(file) && file !== "tests/installed-browser.test.ts");
  const offenders = files.filter((file) => {
    const text = readFileSync(file, "utf8");
    return /\bensureBrowser\(\s*\{[\s\S]{0,400}?onBrowserDownload\s*:/.test(text);
  });
  assert.deepEqual(offenders, []);
});

test("installed-browser options use the installed headless shell and refuse to download", async () => {
  const { installedBrowserOptions } = await import("../src/lib/installed-browser");
  const options = installedBrowserOptions({ message: "Chromium missing", browserExecutable: "/custom" });
  assert.equal(options.preferRequestedVersion, false);
  assert.equal(options.chromeMode, "headless-shell");
  assert.equal(options.browserExecutable, "/custom");
  assert.equal(installedBrowserOptions({ message: "x" }).browserExecutable, null);
  assert.throws(() => options.onBrowserDownload(), /Chromium missing/);
});

test("ensureInstalledBrowser returns a user-defined browser path without asking to download", async () => {
  const { ensureInstalledBrowser } = await import("../src/lib/installed-browser");
  const status = await ensureInstalledBrowser({ message: "Chromium missing", browserExecutable: process.execPath });
  assert.equal(status.type, "user-defined-path");
});
