import test from "node:test";
import assert from "node:assert/strict";
import {
  CUT_PRESENTATIONS,
  cutProgress,
  cutSplit,
  cutTimelineDuration,
  cutReferenceFrames,
  isCutPresentation,
  isCutFieldValue,
} from "../src/lib/fx/cut-transitions";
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
  assert.ok(isCutPresentation("slice-panels"));
  assert.ok(isCutPresentation("noise-matte-wipe"));
  assert.ok(isCutPresentation("pixel-resolve"));
  assert.equal(isCutPresentation("frame-to-object"), false);
  assert.equal(isCutPresentation("constructor"), false);
  // The light burn's cut hides in its flash: the presentation's peak is the block's own.
  assert.equal(CUT_PRESENTATIONS["light-burn"].peak, LIGHT_BURN_PEAK);
  for (const limits of Object.values(CUT_PRESENTATIONS)) assert.ok(limits.minFrames < limits.maxFrames);
});

test("each supported edit maps an odd, short or long cut to its exact visual peak", () => {
  for (const [id, definition] of Object.entries(CUT_PRESENTATIONS)) {
    assert.ok(isCutPresentation(id));
    for (const frames of [definition.minFrames, definition.maxFrames, definition.minFrames + 1]) {
      const { lead, rest } = cutSplit(id, frames);
      assert.ok(lead > 0 && rest > 0, id);
      assert.equal(cutProgress(id, frames, -1), 0);
      assert.equal(cutProgress(id, frames, 0), 0);
      assert.ok(cutProgress(id, frames, lead - 1) < definition.peak);
      assert.equal(cutProgress(id, frames, lead), definition.peak);
      assert.ok(cutProgress(id, frames, lead + 1) > definition.peak);
      assert.equal(cutProgress(id, frames, frames), 1);
    }
    for (const field of definition.fields) assert.ok(isCutFieldValue(field, field.default), `${id}.${field.key}`);
  }
});

test("a presentation's length is expressed in its timeline's rational clock", () => {
  const timebase = { num: 24_000, den: 1001 };
  const duration = cutTimelineDuration(9, timebase);
  assert.deepEqual(duration, { num: 7200, den: 1001 });
  assert.equal(cutReferenceFrames(duration, timebase), 9);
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
