import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as wait } from "node:timers/promises";

test("site replicas fetch no font on import: every render imports the whole library", async () => {
  const fetched: string[] = [];
  const scope = globalThis as unknown as Record<string, unknown>;
  // Enough of a browser for @remotion/google-fonts to start loading; nothing leaves this process.
  scope.document ??= { fonts: { add: () => undefined } };
  scope.FontFace = class {
    load() {
      return Promise.resolve(this);
    }
  };
  scope.fetch = (url: unknown) => {
    fetched.push(String(url));
    return Promise.resolve(new Response(new ArrayBuffer(8)));
  };
  const { fontOf } = await import("../src/motion/library/ui/exportsites/kit");
  await import("../src/motion/library/ui/GoogleTakeout");
  const { EXPORT_SITES } = await import("../src/motion/library/ui/ExportSite");
  await wait(50);
  assert.deepEqual(fetched, []);
  const site = EXPORT_SITES.fireflies;
  assert.match(fontOf(site, site.screens.meetings!), /Inter/);
  await wait(50);
  assert.ok(fetched.length > 0, "the page that is drawn loads its own font");
});
