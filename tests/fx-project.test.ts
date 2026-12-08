import test from "node:test";
import assert from "node:assert/strict";
import {
  applyCss,
  coverApply,
  coverInvert,
  coverMap,
  invertCss,
  parseObjectPosition,
  projectSourcePoint,
  resolveAnchor,
  unprojectOutputPoint,
  type CameraState,
} from "../src/lib/fx/project";
import { compileTimelineIR } from "../src/lib/timeline-ir/compiler";

const r = (num: number, den = 1) => ({ num, den });
const close = (actual: number, expected: number, epsilon = 1e-3, label = "") =>
  assert.ok(Math.abs(actual - expected) <= epsilon, `${label} ${actual} ≠ ${expected}`);
const ASSET = "sha256:" + "a".repeat(64);
const BROLL = "sha256:" + "b".repeat(64);
const OUT = { width: 1080, height: 1920, fps: 30 };

const clip = (
  id: string,
  start: number,
  from: number,
  to: number,
  payload: Record<string, unknown>,
  assetId = ASSET,
) => ({
  id,
  assetId,
  start: r(start),
  source: { start: r(from), end: r(to), timebase: r(30) },
  rate: r(1),
  transition: { kind: "cut" as const },
  captions: [],
  payload,
});

/**
 * A 16:9 recut shown 9:16: C1 plays source 0..150 with no crop path (centred cover); C2 plays source 300..450 with a
 * vertical crop path (x 0.2 at source 300 → 0.6 at 400) and a 1.15 punch; b-roll covers output 250..260.
 */
const snapshot = compileTimelineIR({
  version: 1,
  projectId: "fx-project-test",
  timebase: r(30),
  tracks: [
    {
      id: "recording-picture",
      kind: "visual",
      clips: [
        clip("C1", 0, 0, 150, { volume: 1, sourceHash: "a".repeat(64), editHash: "e" }),
        clip("C2", 150, 300, 450, {
          volume: 1,
          sourceHash: "a".repeat(64),
          editHash: "e",
          transform: { scale: 1.15 },
          reframe: {
            vertical: {
              keyframes: [
                { frame: 300, x: 0.2, y: 0.5 },
                { frame: 400, x: 0.6, y: 0.5 },
              ],
            },
          },
        }),
      ],
    },
    { id: "broll", kind: "visual", clips: [clip("B1", 250, 0, 10, {}, BROLL)] },
  ],
});

/** Face at source frame f: cx = 0.4 + f/2000, cy 0.4, w 0.1; conf 0.3 on source 300..304, else 1. */
const track = {
  assetId: ASSET,
  width: 1920,
  height: 1080,
  face: {
    startFrame: 0,
    cx: Array.from({ length: 600 }, (_, f) => 0.4 + f / 2000),
    cy: Array(600).fill(0.4),
    w: Array(600).fill(0.1),
    conf: Array.from({ length: 600 }, (_, f) => (f >= 300 && f < 305 ? 0.3 : 1)),
  },
};
const camera: CameraState = { logScale: Math.log(1.3), x: 0, y: 0, roll: 0, originX: 0.5, originY: 0.5 };

test("cover and CSS maths", () => {
  // 1920×1080 into 1080×1920: scale 1920/1080 = 16/9, picture 3413.33 wide, centred offset -1166.67.
  const map = coverMap({ width: 1920, height: 1080 }, OUT);
  close(map.scale, 16 / 9, 1e-9);
  close(map.offsetX, -1166.667);
  assert.equal(map.offsetY, 0);
  const point = coverApply(map, { x: 0.5, y: 0.5 });
  close(point.x, 540);
  close(point.y, 960);
  const back = coverInvert(map, { x: 100, y: 200 });
  close(coverApply(map, back).x, 100, 1e-9);
  // translate(10, 0) scale(2) rotate(90deg) about (0, 0): (100, 0) → (10, 200).
  const moved = applyCss({ x: 100, y: 0 }, { x: 10, scale: 2, rotation: 90 }, { x: 0, y: 0 });
  close(moved.x, 10, 1e-9);
  close(moved.y, 200, 1e-9);
  const restored = invertCss(moved, { x: 10, scale: 2, rotation: 90 }, { x: 0, y: 0 });
  close(restored.x, 100, 1e-9);
  close(restored.y, 0, 1e-9);
  assert.deepEqual(parseObjectPosition("40% 25%"), { x: 0.4, y: 0.25 });
  assert.deepEqual(parseObjectPosition(undefined), { x: 0.5, y: 0.5 });
});

test("projectSourcePoint: 16:9 → 9:16, centred clip without a crop path", () => {
  // Output 30 → C1 local 30 → source 30: cx 0.415. x = -1166.667 + 0.415 × 3413.333 = 249.867; y = 0.4 × 1920 = 768.
  const point = projectSourcePoint(snapshot, track, 30, OUT)!;
  assert.equal(point.clipId, "C1");
  assert.equal(point.sourceFrame, 30);
  close(point.x, 249.867);
  close(point.y, 768);
  close(point.faceWidthPx, 341.333); // 0.1 × 1920 × 16/9
});

test("projectSourcePoint: crop keyframe, punch 1.15 and camera 1.3", () => {
  // Output 200 → C2 local 50 → source 350; crop x = 0.2 + 0.5 × 0.4 = 0.4 → offset -2333.333 × 0.4 = -933.333.
  // cx(350) = 0.575 → x = -933.333 + 0.575 × 3413.333 = 1029.333; y = 768.
  // Punch 1.15 about (540, 960): x = 540 + 1.15 × 489.333 = 1102.733; y = 960 - 1.15 × 192 = 739.2.
  const punched = projectSourcePoint(snapshot, track, 200, OUT)!;
  assert.equal(punched.clipId, "C2");
  assert.equal(punched.sourceFrame, 350);
  close(punched.x, 1102.733);
  close(punched.y, 739.2);
  // Camera 1.3 about the centre: x = 540 + 1.3 × 562.733 = 1271.553; y = 960 - 1.3 × 220.8 = 672.96.
  const filmed = projectSourcePoint(snapshot, track, 200, OUT, camera)!;
  close(filmed.x, 1271.553);
  close(filmed.y, 672.96);
  close(filmed.faceWidthPx, 510.293); // 341.333 × 1.15 × 1.3
  // Chin: 0.4 × 1080 + 0.1 × 1920 × 1.2 / 2 = 547.2 px of 1080 → 972.8 px of 1920 before punch;
  // punched 960 + 1.15 × 12.8 = 974.72; filmed 960 + 1.3 × 14.72 = 979.136.
  close(projectSourcePoint(snapshot, track, 200, OUT, camera, "chin")!.y, 979.136);
});

test("projectSourcePoint: nothing where b-roll covers the speaker or past the picture", () => {
  assert.equal(projectSourcePoint(snapshot, track, 255, OUT), null);
  assert.equal(projectSourcePoint(snapshot, track, 300, OUT), null);
  assert.ok(projectSourcePoint(snapshot, track, 249, OUT));
});

test("unprojectOutputPoint inverts the projection", () => {
  const rolled: CameraState = { logScale: Math.log(1.3), x: -40, y: 25, roll: 7, originX: 0.3, originY: 0.6 };
  for (const [frame, cam] of [
    [30, undefined],
    [200, camera],
    [220, rolled],
  ] as const) {
    const point = projectSourcePoint(snapshot, track, frame, OUT, cam)!;
    const source = unprojectOutputPoint(snapshot, track, frame, OUT, point, cam)!;
    close(source.x, track.face.cx[point.sourceFrame]!, 1e-9, `frame ${frame} x`);
    close(source.y, 0.4, 1e-9, `frame ${frame} y`);
  }
});

test("resolveAnchor: median over the window, faces under conf 0.5 ignored, offsets in face widths", () => {
  // Output 150..160 is source 300..310; 300..304 have conf 0.3, so frames 155..159 count and 157 is the median.
  const anchor = resolveAnchor(snapshot, track, { startFrame: 150, endFrame: 160 }, { kind: "head-top", dx: 1 }, OUT)!;
  const middle = projectSourcePoint(snapshot, track, 157, OUT, undefined, "head-top")!;
  assert.equal(anchor.frames, 5);
  close(anchor.faceWidthPx!, 392.533); // 341.333 × 1.15
  close(anchor.x, middle.x + 392.533);
  close(anchor.y, middle.y);
  assert.equal(resolveAnchor(snapshot, track, { startFrame: 150, endFrame: 155 }, { kind: "face" }, OUT), null);
  assert.deepEqual(resolveAnchor(snapshot, track, { startFrame: 0, endFrame: 1 }, { kind: "lower-third" }, OUT), {
    x: 540,
    y: 1440,
    faceWidthPx: null,
    frames: 0,
  });
});
