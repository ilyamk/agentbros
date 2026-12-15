import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("glass effects belong to 3D devices: a flat recording keeps the product's own colours", async () => {
  const { walkthroughStyleSchema } = await import("../src/types/walkthrough-style");
  const { finish, loupe } = walkthroughStyleSchema.parse({});
  assert.deepEqual([finish.retina, finish.screenGrain, finish.grain], [0, 0, 0]);
  assert.equal(loupe.glide, false);
  // The glass layers are drawn in one place: inside the 3D device's projected screen.
  const source = readFileSync("src/components/WalkthroughChapter.tsx", "utf8");
  const calls = [...source.matchAll(/\{surface\(/g)].map((m) => m.index);
  assert.equal(calls.length, 1);
  assert.ok(calls[0]! > source.indexOf("<ProjectedScreen"));
  assert.equal(source.match(/<Glare\b/g)?.length, 1);
});

test("a highlight whose object is on screen for a flash, or never, is reported", async () => {
  const { markWarnings } = await import("../src/lib/walkthrough/time");
  const tracks = {
    "focus-1": [{ from: 0, box: [0, 0, 10, 10] }],
    "focus-2": [
      { from: 0, box: null },
      { from: 170, box: [0, 0, 10, 10] },
    ],
  };
  const mark = (focus: string) => ({ from: 100, to: 200, focus });
  assert.deepEqual(markWarnings([mark("focus-1")], tracks, 60), []);
  const found = markWarnings([mark("focus-2"), mark("focus-3")], tracks, 60);
  assert.equal(found.length, 2);
  assert.match(found[0]!, /shows for 0\.5 s/);
});
