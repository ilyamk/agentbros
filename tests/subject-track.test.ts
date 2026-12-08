import test from "node:test";
import assert from "node:assert/strict";
import {
  behindSourceSpans,
  faceAt,
  interpolateSamples,
  matteWindows,
  primarySubject,
  smoothFace,
  zeroPhaseEma,
} from "../src/lib/subject/track";
import { compileTimelineIR } from "../src/lib/timeline-ir/compiler";
import { SubjectTrackSchema } from "../src/types/subject-track";

const r = (num: number, den = 1) => ({ num, den });
const close = (actual: number, expected: number, epsilon = 1e-6, label = "") =>
  assert.ok(Math.abs(actual - expected) <= epsilon, `${label} ${actual} ≠ ${expected}`);

test("zero-phase EMA: an impulse peaks where it was and spreads symmetrically", () => {
  const impulse = Array.from({ length: 201 }, (_, i) => (i === 100 ? 1 : 0));
  const smooth = zeroPhaseEma(impulse, 0.18, 30);
  assert.equal(smooth.indexOf(Math.max(...smooth)), 100);
  for (let k = 1; k <= 40; k++) close(smooth[100 - k]!, smooth[100 + k]!, 1e-6, `±${k}`);
});

test("zero-phase EMA: a ramp is not delayed and a constant is kept", () => {
  const ramp = Array.from({ length: 200 }, (_, i) => i / 100);
  const smooth = zeroPhaseEma(ramp, 0.18, 30);
  for (let i = 60; i < 140; i++) close(smooth[i]!, ramp[i]!, 1e-3, `frame ${i}`);
  // A one-way EMA lags a ramp by (1 - α)/α ≈ 4.9 frames at τ 0.18 s, 30 fps: 0.049 behind here.
  assert.deepEqual(zeroPhaseEma([0.3, 0.3, 0.3], 0.18, 30), [0.3, 0.3, 0.3]);
  assert.deepEqual(zeroPhaseEma([1, 5, 2], 0, 30), [1, 5, 2]);
});

test("interpolateSamples: linear within a second, conf 0 across a longer gap, held briefly at the edges", () => {
  const face = (cx: number) => ({ cx, cy: 0.4, w: 0.1, conf: 0.9 });
  const dense = interpolateSamples(
    [
      { frame: 0, face: face(0.2) },
      { frame: 6, face: face(0.5) },
      { frame: 12, face: face(0.5) },
      { frame: 18, face: null },
      { frame: 60, face: face(0.7) },
      { frame: 66, face: null },
    ],
    80,
    30,
  );
  assert.equal(dense.cx.length, 80);
  close(dense.cx[3]!, 0.35);
  assert.equal(dense.conf[3], 0.9);
  // 12 → 60 is 48 frames (> 30): no face in between, the nearest position held.
  assert.equal(dense.conf[13], 0);
  assert.equal(dense.cx[30], 0.5);
  assert.equal(dense.cx[40], 0.7);
  assert.equal(dense.conf[59], 0);
  // Held 6 frames (0.2 s) past the last face, then gone.
  assert.equal(dense.conf[66], 0.9);
  assert.equal(dense.conf[67], 0);
  assert.equal(dense.cx[79], 0.7);
});

test("smoothFace restarts at shots and leaves faceless frames alone", () => {
  const dense = {
    cx: [...Array(30).fill(0.2), ...Array(30).fill(0.8)],
    cy: Array(60).fill(0.4),
    w: Array(60).fill(0.1),
    conf: [...Array(25).fill(1), ...Array(5).fill(0), ...Array(30).fill(1)],
  };
  const out = smoothFace(
    dense,
    [
      { startFrame: 0, endFrame: 30 },
      { startFrame: 30, endFrame: 60 },
    ],
    0.18,
    30,
  );
  assert.deepEqual(out.cx, dense.cx);
  assert.deepEqual(out.conf, dense.conf);
  // Without the shot boundary the cut would be blurred.
  const blurred = smoothFace({ ...dense, conf: Array(60).fill(1) }, [], 0.18, 30);
  assert.ok(blurred.cx[29]! > 0.25 && blurred.cx[30]! < 0.75);
});

test("primarySubject follows the persistent speaker, not a stray face", () => {
  const speaker = { x: 0.45, y: 0.3, w: 0.1, h: 0.18, score: 0.95 };
  const stray = { x: 0.85, y: 0.1, w: 0.03, h: 0.05, score: 0.7 };
  const samples = Array.from({ length: 10 }, (_, i) => ({
    frame: i * 3,
    faces: i === 7 ? [stray] : i === 2 ? [speaker, stray] : [speaker],
    people: [],
  }));
  const primary = primarySubject(samples);
  assert.equal(primary.length, 10);
  const first = primary[0]!.face!;
  close(first.cx, 0.5);
  close(first.cy, 0.39);
  assert.equal(first.w, 0.1);
  assert.equal(first.conf, 0.95);
  close(primary[2]!.face!.cx, 0.5);
  assert.equal(primary[7]!.face, null);
});

test("faceAt derives head and shoulder points in pixel space", () => {
  // 1920×1080, face centre (960, 432), 192 px wide, 230.4 px tall (aspect 1.2).
  const track = {
    width: 1920,
    height: 1080,
    face: { startFrame: 10, cx: [0.5, 0.5], cy: [0.4, 0.4], w: [0.1, 0.1], conf: [1, 0.8] },
  };
  const face = faceAt(track, 99)!;
  assert.equal(face.frame, 11);
  assert.equal(face.conf, 0.8);
  close(face.h, 230.4 / 1080);
  close(face.points.chin.y, (432 + 115.2) / 1080); // 0.50667
  close(face.points["head-top"].y, (432 - 230.4 * 0.8) / 1080); // 0.22933
  close(face.points["above-head"].y, (432 - 230.4 * 1.3) / 1080); // 0.12267
  close(face.points["shoulder-left"].x, (960 - 288) / 1920); // 0.35
  close(face.points["shoulder-right"].x, (960 + 288) / 1920); // 0.65
  close(face.points["shoulder-right"].y, (432 + 115.2 + 115.2) / 1080); // 0.61333
  assert.equal(faceAt({ ...track, face: { startFrame: 0, cx: [], cy: [], w: [], conf: [] } }, 0), null);
  // Apple Vision boxes the forehead too: its skull top is 0.1 face heights above the box, not 0.3.
  const vision = faceAt({ ...track, engine: "vision" }, 99)!;
  close(vision.points["head-top"].y, (432 - 230.4 * 0.6) / 1080); // 0.272
  close(vision.points["above-head"].y, (432 - 230.4 * 1.1) / 1080); // 0.16533
  close(faceAt({ ...track, engine: "yunet" }, 99)!.points["head-top"].y, (432 - 230.4 * 0.8) / 1080);
});

test("matteWindows pads, merges near spans, keeps far ones apart and clamps to the asset", () => {
  assert.deepEqual(
    matteWindows(
      [
        { startFrame: 100, endFrame: 160 },
        { startFrame: 200, endFrame: 230 },
        { startFrame: 5, endFrame: 20 },
        { startFrame: 400, endFrame: 495 },
      ],
      { frameCount: 500 },
    ),
    [
      { startFrame: 0, endFrame: 35 },
      // 160+15 → 200-15: a 10-frame gap, merged.
      { startFrame: 85, endFrame: 245 },
      { startFrame: 385, endFrame: 500 },
    ],
  );
});

test("matteWindows never returns a window over the matte --max-frames guard", () => {
  const windows = matteWindows([{ startFrame: 0, endFrame: 1300 }], { pad: 15, frameCount: 5000 });
  assert.deepEqual(windows, [
    { startFrame: 0, endFrame: 438 },
    { startFrame: 438, endFrame: 876 },
    { startFrame: 876, endFrame: 1315 },
  ]);
  const chained = matteWindows(
    Array.from({ length: 30 }, (_, i) => ({ startFrame: i * 50, endFrame: i * 50 + 40 })),
    { max: 600 },
  );
  assert.ok(chained.every((window) => window.endFrame - window.startFrame <= 600));
  assert.equal(chained[0]!.startFrame, 0);
  assert.equal(chained.at(-1)!.endFrame, 29 * 50 + 40 + 15);
  chained.slice(1).forEach((window, i) => assert.equal(window.startFrame, chained[i]!.endFrame));
});

const clip = (id: string, start: number, from: number, to: number, assetId = "sha256:" + "a".repeat(64)) => ({
  id,
  assetId,
  start: r(start),
  source: { start: r(from), end: r(to), timebase: r(30) },
  rate: r(1),
  transition: { kind: "cut" as const },
  captions: [],
});

test("behindSourceSpans maps an overlay across a cut to one source span per clip", () => {
  const snapshot = compileTimelineIR({
    version: 1,
    projectId: "subject-test",
    timebase: r(30),
    tracks: [{ id: "recording-picture", kind: "visual", clips: [clip("C1", 0, 100, 200), clip("C2", 100, 400, 500)] }],
    overlays: [
      { id: "behind", block: "behind-pop-word", props: {}, start: r(80), end: r(130), layer: "behind-subject" },
      { id: "front", block: "stamp", props: {}, start: r(10), end: r(20), layer: "above-captions" },
    ],
  });
  const spans = behindSourceSpans(snapshot);
  assert.deepEqual(spans, [
    { overlayId: "behind", clipId: "C1", assetId: "sha256:" + "a".repeat(64), startFrame: 180, endFrame: 200 },
    { overlayId: "behind", clipId: "C2", assetId: "sha256:" + "a".repeat(64), startFrame: 400, endFrame: 430 },
  ]);
  assert.deepEqual(
    matteWindows(spans, { frameCount: 1000 }).map((window) => [window.startFrame, window.endFrame]),
    [
      [165, 215],
      [385, 445],
    ],
  );
  assert.deepEqual(behindSourceSpans(snapshot, undefined, { assetId: "sha256:" + "b".repeat(64) }), []);
});

test("SubjectTrackSchema checks dense arrays and matte patterns", () => {
  const base = {
    version: 1,
    projectId: "p1",
    assetId: "sha256:" + "a".repeat(64),
    assetSha256: "a".repeat(64),
    fps: 30,
    width: 1920,
    height: 1080,
    frameCount: 2,
    engine: "vision",
    sampleFps: 10,
    tauSec: 0.18,
    face: { startFrame: 0, cx: [0.5, 0.5], cy: [0.4, 0.4], w: [0.1, 0.1], conf: [1, 1] },
    shots: [],
    mattes: [
      {
        startFrame: 0,
        endFrame: 2,
        pattern: "projects/p1/pipeline/subject/matte/w0-2/alpha/frame-%05d.png",
        receiptSha256: "b".repeat(64),
        flickerStableEdge: 1.2,
      },
    ],
  };
  assert.ok(SubjectTrackSchema.safeParse(base).success);
  assert.ok(!SubjectTrackSchema.safeParse({ ...base, face: { ...base.face, w: [0.1] } }).success);
  assert.ok(
    !SubjectTrackSchema.safeParse({ ...base, mattes: [{ ...base.mattes[0], pattern: "../outside/alpha.png" }] })
      .success,
  );
});
