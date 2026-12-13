import assert from "node:assert/strict";
import { test } from "node:test";
import { typeDraw } from "../src/motion/library/effects/live/type-draw";
import {
  calloutPosition,
  elasticPose,
  signedTypeDistance,
  typeProfiles,
  variablePose,
} from "../src/motion/library/effects/live/type-plan";

test("each typography treatment declares a draw and a readable default", () => {
  assert.deepEqual(Object.keys(typeDraw), Object.keys(typeProfiles));
  assert.equal(Object.keys(typeDraw).length, 10);
  assert.deepEqual(
    Object.entries(typeProfiles).flatMap(([key, p]) => (p.matte ? [key] : [])),
    ["depth-type"],
  );
  for (const profile of Object.values(typeProfiles)) {
    assert.ok(profile.word.length <= 24);
    assert.ok(profile.lines.every((line) => line.length >= 1 && line.length <= 42));
  }
});

test("variable typography follows vocal stress and elastic typography reaches a stable reading pose", () => {
  assert.ok(variablePose(0.4, 1).weight > variablePose(0.4, 0).weight);
  assert.ok(variablePose(0.4, 0).width > variablePose(1, 0).width);
  assert.ok(variablePose(0.4, 1).lean < variablePose(0.4, 0).lean);
  assert.equal(elasticPose(0).opacity, 0);
  assert.ok(elasticPose(0.23).rise > 1);
  assert.deepEqual(elasticPose(1), { rise: 1, squeeze: 1, opacity: 1 });
});

test("signed glyph distances preserve interiors and holes", () => {
  const width = 7;
  const height = 7;
  const ring = Uint8ClampedArray.from({ length: width * height }, (_, index) => {
    const x = index % width,
      y = Math.floor(index / width);
    return x >= 1 && y >= 1 && x <= 5 && y <= 5 && (x === 1 || x === 5 || y === 1 || y === 5) ? 255 : 0;
  });
  const result = signedTypeDistance(ring, width, height);
  assert.ok(result[8]! > 0, "ring");
  assert.ok(result[24]! < -1, "counter");
  assert.ok(result[0]! < 0, "outside");
  assert.equal(result[1], -1, "one pixel from contour");
});

test("tracked callout moves away from the anchor and stays in the visible frame", () => {
  const left = calloutPosition(40, 80, 540, 960);
  const right = calloutPosition(520, 880, 540, 960);
  const panel = 68;
  assert.ok(left.left > 270);
  assert.ok(right.left + right.labelWidth < 270);
  assert.ok(left.top + panel < 960);
  assert.ok(right.top > 0 && right.top < left.top);
  const a = calloutPosition(260, 430, 540, 960);
  const b = calloutPosition(262, 430, 540, 960);
  assert.ok(Math.abs(a.left - b.left) < 5, "no side snap near the midpoint");
});
