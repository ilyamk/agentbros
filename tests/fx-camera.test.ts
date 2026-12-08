import test from "node:test";
import assert from "node:assert/strict";
import {
  cameraCss,
  combineCameras,
  insetCss,
  punchAt,
  punchLogAt,
  shakeHitAt,
  slowPushAt,
  zoomBlur,
} from "../src/motion/fx-camera";

const punch = { scale: 1.2, attackFrames: 4, holdFrames: 10, releaseFrames: 6 };

test("a punch overshoots once on the way in, holds, glides back to 1", () => {
  assert.equal(punchAt(0, punch), 1);
  const attack = [1, 2, 3].map((frame) => punchAt(frame, punch));
  assert.ok(
    attack.some((scale) => scale > 1.2),
    "overshoots the hold",
  );
  assert.equal(punchAt(4, punch), 1.2);
  assert.equal(punchAt(13, punch), 1.2);
  assert.ok(punchAt(16, punch) < 1.2 && punchAt(16, punch) > 1);
  assert.equal(punchAt(20, punch), 1);
  assert.equal(punchAt(14, { ...punch, releaseFrames: 0 }), 1, "release 0 cuts back");
  assert.ok(zoomBlur((f) => punchLogAt(f, punch), 1) > 0);
  assert.equal(
    zoomBlur((f) => punchLogAt(f, punch), 8),
    0,
  );
});

test("a slow push is monotonic in log space", () => {
  const values = Array.from({ length: 31 }, (_, f) => slowPushAt(f, { from: 1, to: 1.1, durationInFrames: 30 }));
  for (let i = 1; i < values.length; i += 1) assert.ok(values[i]! >= values[i - 1]!);
  assert.ok(Math.abs(values[30]! - 1.1) < 1e-9);
});

test("a shake decays to nothing, is seeded and zooms enough to hide the edges", () => {
  const o = { seed: "fx-e1", amplitudePx: 14, frames: 9, frequency: 0.35, rollDeg: 0.6 };
  assert.deepEqual(shakeHitAt(3, o), shakeHitAt(3, o));
  assert.notDeepEqual(shakeHitAt(3, o), shakeHitAt(3, { ...o, seed: "fx-e2" }));
  assert.deepEqual(shakeHitAt(9, o), { scale: 1, x: 0, y: 0 });
  for (let f = 0; f < 9; f += 1) {
    const s = shakeHitAt(f, o);
    assert.ok((s.scale - 1) * 540 >= Math.abs(s.x * 1080) - 1e-9, `frame ${f}: zoom covers the offset`);
  }
});

test("cameras compose: scales multiply, offsets add, origin follows the bigger zoom", () => {
  const c = combineCameras([
    { scale: 1.2, x: 0.01, y: 0, originX: 0.4, originY: 0.3 },
    { scale: 1.1, x: 0.02, y: 0.01, blur: 3 },
    { scale: Math.exp(Math.log(1.2) / 2), x: 0, y: 0, originX: 0.8, originY: 0.3 },
  ]);
  assert.ok(Math.abs(c.scale - 1.2 * 1.1 * Math.sqrt(1.2)) < 1e-9);
  assert.ok(Math.abs(c.x - 0.03) < 1e-12);
  assert.equal(c.blur, 3);
  assert.ok(Math.abs(c.originX - (0.4 * 2 + 0.8) / 3) < 1e-9);
  assert.deepEqual(combineCameras([]).scale, 1);
});

test("cameras compose filters in order, keep the smallest inset and the earliest freeze", () => {
  const card = { x: 0.1, y: 0.3, w: 0.8, h: 0.4, radius: 40 };
  const grid = { x: 0.34, y: 0.4, w: 0.32, h: 0.2 };
  const state = combineCameras([
    { scale: 1, x: 0, y: 0, filter: "grayscale(1)", inset: card, freeze: 40 },
    { scale: 1.1, x: 0, y: 0, filter: "contrast(1.2)", blur: 3, inset: grid, freeze: 25 },
  ]);
  assert.equal(state.filter, "grayscale(1) contrast(1.2)");
  assert.deepEqual(state.inset, grid);
  assert.equal(state.freeze, 25);
  assert.equal(cameraCss(state, 1080, 1920).filter, "grayscale(1) contrast(1.2) blur(3px)");
  assert.equal(combineCameras([]).filter, "");
  assert.equal("filter" in cameraCss(combineCameras([{ scale: 1.2, x: 0, y: 0 }]), 1080, 1920), false);
});

test("an inset covers its card without squashing the picture", () => {
  const { card, picture } = insetCss({ x: 0.1, y: 0.3, w: 0.8, h: 0.3, radius: 40 }, 1080, 1920);
  assert.deepEqual([card.left, card.top, card.width, card.height, card.borderRadius], [108, 576, 864, 576, 40]);
  // Uniform scale 0.8 covers 864 wide; the picture's 1536 px height is cropped to the 576 px card, centred.
  assert.equal(picture.transform, "scale(0.8)");
  assert.equal(picture.left, 0);
  assert.equal(picture.top, (576 - 1920 * 0.8) / 2);
});
