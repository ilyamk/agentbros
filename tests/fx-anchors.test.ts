import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { TimelineIR } from "../src/types/timeline";
import { anchorResolver, faceOnOutput, SUBJECT_TRACK_FILE } from "../src/lib/fx/project-io";

const r = (num: number, den = 1) => ({ num, den });
const ASSET = "sha256:" + "a".repeat(64);

/** A 16:9 recording shown 9:16, centred cover: source 1920×1080 scaled ×(1920/1080) and cropped to the middle. */
const timeline: TimelineIR = {
  version: 1,
  projectId: "fx-anchors",
  timebase: r(30),
  tracks: [
    {
      id: "recording-picture",
      kind: "visual",
      clips: [
        {
          id: "C1",
          assetId: ASSET,
          start: r(0),
          source: { start: r(0), end: r(90), timebase: r(30) },
          rate: r(1),
          transition: { kind: "cut" },
          captions: [],
          payload: { volume: 1 },
        },
      ],
    },
  ],
};

/** The face sits at the source centre, 0.1 of the width wide; the first 10 frames are low-confidence elsewhere. */
const subjectTrack = {
  version: 1,
  projectId: "fx-anchors",
  assetId: ASSET,
  assetSha256: "a".repeat(64),
  fps: 30,
  width: 1920,
  height: 1080,
  frameCount: 90,
  engine: "vision",
  sampleFps: 10,
  tauSec: 0.18,
  face: {
    startFrame: 0,
    cx: Array.from({ length: 90 }, (_, f) => (f < 10 ? 0.1 : 0.5)),
    cy: Array.from({ length: 90 }, () => 0.4),
    w: Array.from({ length: 90 }, () => 0.1),
    conf: Array.from({ length: 90 }, (_, f) => (f < 10 ? 0.2 : 0.95)),
  },
  shots: [{ startFrame: 0, endFrame: 90 }],
  mattes: [],
};

const withProject = (track: boolean, run: (dir: string) => void) => {
  const dir = mkdtempSync(path.join(tmpdir(), "fx-anchors-"));
  try {
    if (track) {
      mkdirSync(path.join(dir, "pipeline"), { recursive: true });
      writeFileSync(path.join(dir, SUBJECT_TRACK_FILE), JSON.stringify(subjectTrack));
    }
    run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test("anchors resolve to the face on the vertical master, ignoring low-confidence frames", () =>
  withProject(true, (dir) => {
    const resolve = anchorResolver(dir, timeline);
    const face = resolve({ kind: "face" }, { startFrame: 0, endFrame: 60 })!;
    // Cover scale 1920/1080; the centre column maps to x 540; cy 0.4 of 1080 → 432 × 1.778 = 768.
    assert.ok(Math.abs(face.x - 540) < 1, `x ${face.x}`);
    assert.ok(Math.abs(face.y - 768) < 1, `y ${face.y}`);
    const above = resolve({ kind: "above-head" }, { startFrame: 0, endFrame: 60 })!;
    assert.ok(above.y < face.y - 100, "above-head sits well over the face centre");
    const right = resolve({ kind: "face", dx: 1 }, { startFrame: 0, endFrame: 60 })!;
    // One face width: 0.1 × 1920 × 1.778 ≈ 341 px.
    assert.ok(Math.abs(right.x - face.x - 341.3) < 2, `dx ${right.x - face.x}`);
    assert.equal(resolve({ kind: "face" }, { startFrame: 0, endFrame: 10 }), undefined);
  }));

test("without a subject track only frame anchors resolve", () =>
  withProject(false, (dir) => {
    const resolve = anchorResolver(dir, timeline);
    assert.equal(resolve({ kind: "face" }, { startFrame: 0, endFrame: 30 }), undefined);
    assert.deepEqual(resolve({ kind: "lower-third" }, { startFrame: 0, endFrame: 30 }), { x: 540, y: 1440 });
    assert.equal(faceOnOutput(dir, timeline), undefined);
  }));

test("faceOnOutput gives the face box in shares of the output frame for FX_OVER_FACE", () =>
  withProject(true, (dir) => {
    const faceAt = faceOnOutput(dir, timeline)!;
    assert.equal(faceAt(5), undefined, "low confidence is no face");
    const box = faceAt(30)!;
    assert.ok(Math.abs(box.cx - 0.5) < 1e-3);
    assert.ok(Math.abs(box.cy - 0.4) < 1e-3);
    assert.ok(Math.abs(box.w - 341.33 / 1080) < 1e-3);
    assert.equal(faceAt(200), undefined, "no picture past the timeline");
  }));
