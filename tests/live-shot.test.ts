import assert from "node:assert/strict";
import test from "node:test";
import {
  checkCoverage,
  focusAt,
  liveDefaults,
  liveModes,
  liveProfiles,
  liveSchema,
  liveCues,
} from "../src/motion/library/effects/live/LiveShot";
import { cutProfiles } from "../src/motion/library/effects/live/cut";
import { sourceFrame } from "../src/motion/library/effects/reel-studies/plan";

const take = {
  plate: "take/%05d.jpg",
  matte: "mask/%05d.png",
  clean: "clean.jpg",
  next: "reverse/%05d.jpg",
  sourceFps: 25,
  sourceFrames: 60,
};

test("each live treatment accepts moving inputs and requires the plates it consumes", () => {
  assert.equal(liveModes.length, 28);
  for (const mode of liveModes) {
    const p = liveSchema.parse({ ...liveDefaults(mode), ...take });
    assert.equal(liveSchema.safeParse({ ...p, plate: "poster.jpg" }).success, false, mode);
    assert.equal(liveSchema.safeParse({ ...p, matte: "" }).success, !liveProfiles[mode].matte, mode);
    assert.equal(liveSchema.safeParse({ ...p, next: "" }).success, !(mode in cutProfiles), mode);
    assert.equal(
      liveSchema.safeParse({ ...p, clean: "" }).success,
      !["disintegration", "depth-travel"].includes(mode),
      mode,
    );
    assert.equal(liveSchema.safeParse({ ...p, matte: "matte.png" }).success, false, mode);
    assert.equal(liveSchema.safeParse({ ...p, plate: "../source/%d.png" }).success, false, mode);
    const cue = liveCues(p)[0]!;
    assert.ok(cue.frame >= 0 && cue.frame < p.lengthFrames);
    assert.equal(cue.kind === "cut", mode in cutProfiles);
  }
});
test("live shots reject a missing tail rather than holding it across the edit", () => {
  const p = { ...liveDefaults("film-emulation"), ...take, sourceStart: 55 };
  assert.doesNotThrow(() => checkCoverage(p, 30));
  assert.equal(sourceFrame(p, 71, 30), 114);
  assert.throws(() => checkCoverage({ ...p, sourceFrames: 59 }, 30), /60 source frames/);
  assert.throws(() => checkCoverage(p, 24), /74 source frames/);
});
test("tracked anchors interpolate in shot time and reject ambiguous keys", () => {
  const a = { frame: 3, x: 0.2, y: 0.5 },
    b = { frame: 13, x: 0.4, y: 0.25 };
  assert.deepEqual(focusAt([], 2), {});
  assert.equal(focusAt([a, b], 0).focusX, a.x);
  assert.equal(focusAt([a, b], 8).focusY, 0.375);
  assert.equal(focusAt([a, b], 30).focusY, b.y);
  const p = liveDefaults("tracked-callout");
  for (const track of [[a, a], [b, a], [a, { ...b, frame: p.lengthFrames }], [{ ...a, x: 2 }]])
    assert.equal(liveSchema.safeParse({ ...p, track }).success, false);
  assert.equal(liveSchema.safeParse({ ...p, nextFocus: { x: 0.5, y: 0.6, scale: 0.8 } }).success, false);
});
