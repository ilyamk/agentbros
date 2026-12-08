import test from "node:test";
import assert from "node:assert/strict";
import { coverRect, matteFileFor } from "../src/lib/fx/matte";
import {
  behindPopWordCues,
  behindPopWordFrames,
  behindPopWordSchema,
  behindPopWordState,
} from "../src/motion/library/typography/BehindPopWord";

const mattes = {
  assetId: "sha256:abc",
  width: 1366,
  height: 720,
  windows: [
    { startFrame: 0, endFrame: 120, pattern: "projects/p/pipeline/subject/matte/w0-120/alpha/frame-%05d.png" },
    { startFrame: 300, endFrame: 360, pattern: "projects/p/pipeline/subject/matte/w300-360/alpha/frame-%05d.png" },
  ],
};

test("matteFileFor: the window's file, padded to five digits, by asset source frame", () => {
  assert.equal(matteFileFor(mattes, 7), "projects/p/pipeline/subject/matte/w0-120/alpha/frame-00007.png");
  assert.equal(matteFileFor(mattes, 300), "projects/p/pipeline/subject/matte/w300-360/alpha/frame-00300.png");
});

test("matteFileFor: none outside every window, at an end frame, or without mattes", () => {
  assert.equal(matteFileFor(mattes, 120), undefined);
  assert.equal(matteFileFor(mattes, 200), undefined);
  assert.equal(matteFileFor(undefined, 5), undefined);
});

test("behind-pop-word: pops to full size on its hero cue, holds, exits to nothing", () => {
  const p = behindPopWordSchema.parse({});
  const [cue] = behindPopWordCues(p);
  assert.equal(cue!.weight, "hero");
  assert.equal(cue!.frame, p.popFrames);
  assert.ok(behindPopWordState(0, p).scale < 0.7);
  assert.equal(behindPopWordState(p.popFrames, p).scale, 1);
  assert.equal(behindPopWordState(p.popFrames + 5, p).opacity, 1);
  const end = behindPopWordFrames(p);
  assert.equal(behindPopWordState(end, p).opacity, 0);
  for (let frame = 0; frame <= end; frame += 1)
    assert.deepEqual(behindPopWordState(frame, p), behindPopWordState(frame, p));
});

test("coverRect: the rectangle object-fit: cover gives a 16:9 picture in a 9:16 frame", () => {
  const centred = coverRect({ width: 1366, height: 720 }, { width: 1080, height: 1920 });
  assert.ok(Math.abs(centred.height - 1920) < 1e-9);
  assert.ok(Math.abs(centred.width - 1366 * (1920 / 720)) < 1e-9);
  assert.ok(Math.abs(centred.left - (1080 - centred.width) / 2) < 1e-9);
  assert.equal(centred.top, 0);
  const left = coverRect({ width: 1366, height: 720 }, { width: 1080, height: 1920 }, "20% 50%");
  assert.ok(Math.abs(left.left - (1080 - left.width) * 0.2) < 1e-9);
});
