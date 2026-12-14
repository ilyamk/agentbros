import assert from "node:assert/strict";
import { test } from "node:test";
import { lensAmount, lensModes, lensPose, lensProfiles } from "../src/motion/library/effects/live/lens-math";

test("each treatment has a deterministic bounded exposure envelope", () => {
  assert.equal(lensModes.length, 10);
  for (const mode of lensModes) {
    for (let frame = -1; frame <= 73; frame++) {
      const first = lensPose(mode, frame / 72, frame, 719);
      assert.deepEqual(first, lensPose(mode, frame / 72, frame, 719));
      assert.ok(first.amount >= 0 && first.amount <= 1, mode);
      assert.equal(lensAmount(mode, frame / 72, 0), 0);
    }
  }
});

test("only exposure treatments remain active at both shot edges", () => {
  for (const mode of lensModes) {
    const persistent = ["film-emulation", "light-wrap"].includes(mode);
    assert.equal(lensAmount(mode, 0), persistent ? 1 : 0, mode);
    assert.equal(lensAmount(mode, 1), persistent || mode === "disintegration" ? 1 : 0, mode);
  }
});

test("history and clean-room effects are declared with the matching subject requirements", () => {
  assert.equal(lensProfiles["motion-trails"].history, true);
  for (const mode of ["light-wrap", "depth-fog", "motion-trails", "disintegration"] as const) {
    assert.equal(lensProfiles[mode].matte, true);
  }
});
