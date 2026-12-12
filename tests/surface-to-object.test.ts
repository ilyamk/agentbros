import assert from "node:assert/strict";
import test from "node:test";
import {
  calibrationGains,
  cubeToGradeTable,
  gradePlan,
  gradeSchema,
  parseCubeLut,
} from "../src/motion/library/finish/grade-plan";
import { FILM_FINISH_DEFAULTS, finishForStyle, resolveFinish } from "../src/motion/library/finish/presets";
import { getStyle } from "../src/motion/library/styles";
import {
  INK_PASSES,
  OPTIC_FACE,
  PRINT_CAMERA_DISTANCE,
  printPose,
  printedRadius,
  SURFACE_CUT,
  SURFACE_TO_OBJECT_FRAMES,
  surfacePose,
  surfaceToObjectCues,
  surfaceToObjectDefaults,
  surfaceToObjectSchema,
} from "../src/motion/library/three/surface-to-object-plan";

const approx = (actual: number, expected: number, accuracy = 0.000001) =>
  assert.ok(Math.abs(actual - expected) <= accuracy);

test("the perpendicular optical face and the first print share an exact centre and radius", () => {
  const optical = surfacePose(SURFACE_CUT - 1);
  assert.deepEqual(optical.camera, [0, 0, PRINT_CAMERA_DISTANCE]);
  assert.deepEqual(optical.target, [0, 0, OPTIC_FACE]);
  assert.deepEqual(optical.focus, optical.target);
  for (const [width, height] of [
    [1920, 1080],
    [1080, 1080],
  ] as const) {
    const face = printPose(SURFACE_CUT, width, height);
    assert.deepEqual([face.x, face.y, face.radius], [width / 2, height / 2, printedRadius(height)]);
    const print = printPose(239, width, height);
    assert.ok(print.x - print.radius > 0 && print.x + print.radius < width);
    assert.ok(print.y - print.radius > 0 && print.y + print.radius < height);
  }
});

test("absolute camera poses are repeatable out of order and register the ink passes", () => {
  const ordered = Array.from({ length: SURFACE_CUT }, (_, n) => surfacePose(n));
  for (const frame of [185, 0, 42, 79, 17, 111, 111, 185]) assert.deepEqual(surfacePose(frame), ordered[frame]);
  assert.ok(ordered[111]!.camera[2] > ordered[0]!.camera[2]);
  assert.ok(ordered[79]!.focus[2] < ordered[49]!.focus[2]);
  assert.ok(surfaceToObjectSchema.safeParse(surfaceToObjectDefaults).success);
  assert.ok(!surfaceToObjectSchema.safeParse({ ...surfaceToObjectDefaults, frostRoughness: 0.99 }).success);
  assert.ok(INK_PASSES.every((frame) => surfaceToObjectCues().find((cue) => cue.frame === frame)));
  assert.ok(surfaceToObjectCues().every((cue) => cue.frame < SURFACE_TO_OBJECT_FRAMES));
});

test("style finish is opt-in and protects authored text and brand graphics", () => {
  assert.deepEqual(resolveFinish(), FILM_FINISH_DEFAULTS);
  const style = getStyle("paper-signal");
  assert.deepEqual(finishForStyle(style, "text"), { grain: 0 });
  assert.equal(finishForStyle(style, "graphics").grain, 0.026);
  assert.equal(finishForStyle(style).grain, style.finish.grain);
  assert.equal(resolveFinish("filmic", { grain: 0 }).grain, 0);
});

test("the .cube importer honours the input domain and rejects malformed tables", () => {
  const identity = parseCubeLut("LUT_1D_SIZE 2\nDOMAIN_MIN -1 -1 -1\nDOMAIN_MAX 2 2 2\n0 0 0\n1 1 1");
  const table = cubeToGradeTable(identity, 3);
  for (const [index, row] of table.entries()) for (const value of row) approx(value, (index / 2 + 1) / 3);
  for (const invalid of ["LUT_1D_SIZE 2\n0 0 0", "LUT_1D_SIZE 1\n0 0 0", "LUT_1D_SIZE 2\n0 0 0\nNaN 1 1"]) {
    assert.throws(() => parseCubeLut(invalid));
  }
  assert.throws(() => cubeToGradeTable(identity, 1));
  assert.equal(gradeSchema.safeParse({ lut: [[0, 0, 1.1]] }).success, false);
});

test("zero-strength is identity, and the highlight shoulder is bounded and monotonic", () => {
  const off = gradePlan({ exposure: 1, saturation: 0.1, shoulder: 0.4, strength: 0 }, 5);
  assert.equal(off.matrix, "1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0");
  assert.deepEqual(off.table[0]!.split(" ").map(Number), [0, 0.25, 0.5, 0.75, 1]);
  const { table } = gradePlan({ exposure: 0.28, shoulder: 0.28, toe: 0.02 });
  const ramp = table[1]!.split(" ").map(Number);
  assert.ok(ramp.at(-1)! < 1);
  assert.ok(ramp.every((value, index) => value >= 0 && (index === 0 || value >= ramp[index - 1]!)));
  assert.deepEqual(calibrationGains({ source: [0.02, 0.4, 0.6], reference: [1, 0.4, 0.9], amount: 0 }), [1, 1, 1]);
});
