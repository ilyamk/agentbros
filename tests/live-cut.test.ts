import assert from "node:assert/strict";
import { test } from "node:test";
import { cutDraw, cutProfiles, coverScale, shutterOffsets } from "../src/motion/library/effects/live/cut";
import { matchFlowPatch } from "../src/motion/library/effects/live/cut-flow";
import { H, W, type Picture, type Stage } from "../src/motion/library/effects/reel-studies/stage";

test("all transitions start and finish on the full, unprocessed shot", () => {
  assert.equal(Object.keys(cutProfiles).length, 8);
  assert.deepEqual(Object.keys(cutDraw), Object.keys(cutProfiles));
  const plate = {} as Picture;
  const next = {} as Picture;
  for (const draw of Object.values(cutDraw)) {
    for (const t of [0, 1]) {
      const images: unknown[][] = [];
      draw({ t, plate, next, image: (...args: unknown[]) => images.push(args) } as unknown as Stage);
      assert.deepEqual(images, [[t === 0 ? plate : next]]);
    }
  }
});

test("motion estimation resolves a signed displacement despite a small exposure change", () => {
  const width = 40;
  const height = 44;
  const x = 20;
  const y = 20;
  const translation = { x: 4, y: -3 };
  const from = new Float32Array(width * height);
  const to = new Float32Array(width * height);
  for (let row = 0; row < height; row++)
    for (let col = 0; col < width; col++)
      from[row * width + col] = ((col * 227 + row * 73 + row * col * 61) % 97) / 120;
  for (let row = 0; row < height; row++)
    for (let col = 0; col < width; col++) {
      const sourceX = col - translation.x;
      const sourceY = row - translation.y;
      if (sourceX >= 0 && sourceX < width && sourceY >= 0 && sourceY < height)
        to[row * width + col] = from[sourceY * width + sourceX]! + 0.04;
    }
  const forward = matchFlowPatch(from, to, width, height, x, y);
  const backward = matchFlowPatch(to, from, width, height, x + translation.x, y + translation.y);
  assert.deepEqual({ x: forward.x, y: forward.y }, translation);
  assert.ok(forward.confidence > 0.72);
  assert.deepEqual({ x: backward.x, y: backward.y }, { x: -translation.x, y: -translation.y });
});

test("motion estimation leaves textureless patches alone", () => {
  const frame = new Float32Array(40 * 40).fill(0.54);
  assert.deepEqual(matchFlowPatch(frame, frame, 40, 40, 20, 20), { x: 0, y: 0, confidence: 0 });
});

test("shutter samples straddle the cut and stop at the centres of both shots", () => {
  assert.ok(shutterOffsets(0).every((x) => x === 0));
  assert.ok(shutterOffsets(1).every((x) => x === W));
  const seam = shutterOffsets(0.5);
  assert.ok(seam[0]! < W / 2 && seam.at(-1)! > W / 2);
  assert.ok(Math.abs(seam.reduce((sum, x) => sum + x, 0) / seam.length - W / 2) < 1e-10);
  assert.ok(seam.every((x, i) => i === 0 || x > seam[i - 1]!));
});

test("aligning a focal feature leaves the full portrait area covered", () => {
  const x = W * 0.6;
  const y = H * 0.55;
  const targetX = W * 0.46;
  const targetY = H * 0.49;
  const k = coverScale(x, y, targetX, targetY);
  assert.ok(targetX - x * k <= 0 && targetY - y * k <= 0);
  assert.ok(targetX + (W - x) * k >= W && targetY + (H - y) * k >= H);
  assert.equal(coverScale(x, y, x, y), 1);
});
