import test from "node:test";
import assert from "node:assert/strict";
import { CUT_PRESENTATIONS, cutSplit, isCutPresentation } from "../src/lib/fx/cut-transitions";
import { LIGHT_BURN_PEAK } from "../src/motion/library/transitions/LightBurn";

test("a cut presentation's swap lands on the cut: lead frames before it, rest after", () => {
  assert.deepEqual(cutSplit("whip-pan", 8), { lead: 4, rest: 4 });
  assert.deepEqual(cutSplit("zoom-through", 18), { lead: 11, rest: 7 });
  for (const frames of [6, 9, 15]) {
    const { lead, rest } = cutSplit("whip-pan", frames);
    assert.equal(lead + rest, frames);
  }
});

test("only the presentations the timeline draws are cut transitions", () => {
  assert.ok(isCutPresentation("whip-pan"));
  assert.ok(isCutPresentation("zoom-through"));
  assert.ok(isCutPresentation("light-burn"));
  assert.equal(isCutPresentation("slice-panels"), false);
  // The light burn's cut hides in its flash: the presentation's peak is the block's own.
  assert.equal(CUT_PRESENTATIONS["light-burn"].peak, LIGHT_BURN_PEAK);
  for (const limits of Object.values(CUT_PRESENTATIONS)) assert.ok(limits.minFrames < limits.maxFrames);
});

test("cut-flash and match-cut: their peaks are the presentations' own, flash at most 8 frames", async () => {
  const { CUT_FLASH_PEAK } = await import("../src/motion/library/reel/accents/CutFlash");
  const { MATCH_CUT_PEAK } = await import("../src/motion/library/reel/accents/MatchCut");
  assert.ok(isCutPresentation("cut-flash"));
  assert.ok(isCutPresentation("match-cut"));
  assert.equal(CUT_PRESENTATIONS["cut-flash"].peak, CUT_FLASH_PEAK);
  assert.equal(CUT_PRESENTATIONS["match-cut"].peak, MATCH_CUT_PEAK);
  assert.deepEqual([CUT_PRESENTATIONS["cut-flash"].minFrames, CUT_PRESENTATIONS["cut-flash"].maxFrames], [4, 8]);
  assert.deepEqual([CUT_PRESENTATIONS["match-cut"].minFrames, CUT_PRESENTATIONS["match-cut"].maxFrames], [6, 12]);
  assert.deepEqual(cutSplit("cut-flash", 6), { lead: 2, rest: 4 });
});
