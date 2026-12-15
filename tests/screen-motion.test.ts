import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  cursorPath,
  dragPoint,
  fittsFrames,
  followPoint,
  sigmaLognormal,
  type PointerEvent,
} from "../src/motion/library/screen/cursor-path";
import type { DeviceShot } from "../src/motion/library/screen/device-shot";
import { regionFor, screenCameraKeys, zoomMax, type TrackRun } from "../src/motion/library/screen/screen-camera";

const SHOT: DeviceShot = {
  motion: "drift",
  yaw: -12,
  pitch: 10,
  roll: 0,
  fov: 28,
  fill: 0.74,
  introSec: 1.6,
  intensity: 1,
  follow: 0.35,
};

const viewport: [number, number] = [1280, 800];
const events: PointerEvent[] = [
  { frame: 40, action: "hover", x: 120, y: 300, box: [60, 285, 140, 30], cursor: "pointer" },
  { frame: 45, action: "click", x: 120, y: 300, box: [60, 285, 140, 30], cursor: "pointer" },
  { frame: 90, action: "hover", x: 1100, y: 640, box: [1000, 620, 200, 40], cursor: "pointer" },
  { frame: 95, action: "click", x: 1100, y: 640, box: [1000, 620, 200, 40], cursor: "pointer" },
  { frame: 100, action: "focus", box: [300, 200, 400, 40] },
  { frame: 102, action: "char", text: "a" },
  { frame: 104, action: "char", text: "b" },
  { frame: 150, action: "hover", x: 400, y: 220, box: [300, 200, 400, 40], cursor: "text" },
];

const sample = (seed: number) => {
  const path = cursorPath(events, { fps: 30, viewport, seed });
  return Array.from({ length: 200 }, (_, frame) => path.at(frame));
};
const hash = (states: unknown) => createHash("sha256").update(JSON.stringify(states)).digest("hex");

test("the cursor path is a pure function of the frame: same events and seed, same positions", () => {
  assert.equal(hash(sample(3)), hash(sample(3)));
  assert.notEqual(hash(sample(3)), hash(sample(4)), "the seed changes the arcs and the drift");
});

test("the cursor arrives exactly on each recorded point and presses there", () => {
  const path = cursorPath(events, { fps: 30, viewport, seed: 1 });
  for (const event of events.filter((e) => e.action === "click" || e.action === "hover")) {
    const state = path.at(event.frame);
    assert.ok(Math.abs(state.x - event.x!) < 0.01 && Math.abs(state.y - event.y!) < 0.01, `on point at ${event.frame}`);
  }
  assert.equal(path.at(45).press, 1);
  assert.equal(path.at(45).shape, "pointer");
  assert.equal(path.at(60).press, 0);
});

test("moves take Fitts time, and only hard targets get corrective strokes", () => {
  assert.ok(fittsFrames(1000, 20, { fps: 30, viewport }) > fittsFrames(100, 20, { fps: 30, viewport }));
  assert.equal(fittsFrames(5000, 1, { fps: 30, viewport }), 27, "clamped at 0.9 s");
  const to = (x: number, y: number, size: number, seed = 1) =>
    cursorPath([{ frame: 60, action: "hover", x, y, box: [x - size / 2, y - size / 2, size, size] }], {
      fps: 30,
      viewport,
      seed,
      start: [0, 0],
    }).moves[0]!;
  assert.equal(to(60, 0, 60).strokes.length, 1, "a big near target takes one stroke");
  assert.equal(to(1200, 700, 20).strokes.length, 3, "a small far one is corrected twice");
  let short = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const { strokes } = to(1200, 0, 20, seed);
    const landed = strokes[0]!.dx;
    assert.ok(landed > 1200 * 0.9 && landed < 1200 * 1.05, `the primary stroke lands near: ${landed}`);
    assert.ok(Math.abs(strokes.reduce((sum, stroke) => sum + stroke.dx, 0) - 1200) < 1e-6, "strokes add up");
    if (landed < 1200) short++;
  }
  assert.ok(short > 30 && short < 55, `short more often than long: ${short} of 60`);
});

test("a stroke's speed is a sigma-lognormal: one peak near 40% of its time, then a longer landing", () => {
  assert.equal(sigmaLognormal(0), 0);
  assert.ok(Math.abs(sigmaLognormal(1) - 1) < 1e-9);
  const speed = Array.from({ length: 1000 }, (_, i) => sigmaLognormal((i + 1) / 1000) - sigmaLognormal(i / 1000));
  const peak = speed.indexOf(Math.max(...speed)) / 1000;
  assert.ok(peak > 0.36 && peak < 0.44, `peak at ${peak}`);
  assert.ok(
    speed.every(
      (v, i) => v >= -1e-6 && (i === 0 || (i / 1000 < peak ? v >= speed[i - 1]! - 1e-6 : v <= speed[i - 1]! + 1e-6)),
    ),
    "rises once, falls once",
  );
});

test("the path bows upwards on horizontal travel and stays nearly straight on vertical", () => {
  const still = { fps: 30, viewport, start: [0.1, 0.5] as [number, number], corrections: 0 as const, tremor: 0 };
  for (const seed of [1, 2, 3]) {
    const across = cursorPath([{ frame: 60, action: "hover", x: 1100, y: 400 }], { ...still, seed });
    const m = across.moves[0]!;
    const heights = Array.from({ length: m.end - m.start }, (_, i) => across.at(m.start + i).y);
    assert.ok(Math.min(...heights) < 400 - 20, "bows up by a visible amount");
    assert.ok(Math.max(...heights) <= 400.01, "never down");
    const back = cursorPath([{ frame: 60, action: "hover", x: 20, y: 400 }], { ...still, seed, start: [0.9, 0.5] });
    assert.ok(back.at(Math.round((back.moves[0]!.start + 60) / 2)).y < 400, "and the same way back");
    const downwards = cursorPath([{ frame: 60, action: "hover", x: 128, y: 780 }], { ...still, seed, start: [0.1, 0] });
    for (let f = downwards.moves[0]!.start; f < 60; f++)
      assert.ok(Math.abs(downwards.at(f).x - 128) < 780 * 0.015, "a vertical move strays about 1%");
  }
});

test("the hand trembles by less than half a pixel, only while it moves", () => {
  const path = (tremor: number) => cursorPath(events, { fps: 60, viewport, seed: 5, tremor, idle: 0 });
  const [shaky, calm] = [path(0.3), path(0)];
  let most = 0;
  for (let f = 0; f < 200; f++) {
    const [a, b] = [shaky.at(f), calm.at(f)];
    const off = Math.hypot(a.x - b.x, a.y - b.y);
    most = Math.max(most, off);
    if (!shaky.moves.some((m) => f >= m.start && f < m.end)) assert.equal(off, 0, "a resting mouse is still");
  }
  assert.ok(most > 0.05 && most < 0.5, `trembles by ${most} px`);
});

test("the button is held 70-120 ms before the click's frame, after the pointer has arrived, at any frame rate", () => {
  for (const fps of [30, 60])
    for (let seed = 1; seed <= 20; seed++) {
      const at = (sec: number) => Math.round(sec * fps);
      const path = cursorPath(
        [
          { frame: at(2), action: "hover", x: 900, y: 500, box: [850, 480, 100, 40] },
          { frame: at(2.3), action: "click", x: 900, y: 500, box: [850, 480, 100, 40] },
        ],
        { fps, viewport, seed },
      );
      const held = Array.from({ length: at(3) }, (_, f) => path.at(f)).filter((s) => s.press === 1);
      const ms = ((held.length - 1) / fps) * 1000;
      assert.ok(ms >= 60 && ms <= 135, `held ${ms} ms at ${fps} fps`);
      assert.ok(
        held.every((s) => Math.hypot(s.x - 900, s.y - 500) < 1e-9),
        "on the point while pressed",
      );
      assert.equal(path.at(at(2.3)).press, 1, "and lets go on the click's frame");
      const seconds = (path.moves[0]!.end - path.moves[0]!.start) / fps;
      assert.ok(seconds >= 0.25 && seconds <= 0.92);
    }
});

test("drags hold the press along the way the capture took; reading along follows the lines", () => {
  const path = cursorPath(
    [
      { frame: 40, action: "drag", x: 200, y: 300, to: [700, 320], until: 70, cursor: "pointer" },
      {
        frame: 120,
        action: "follow",
        x: 100,
        y: 116.4,
        until: 180,
        lines: [
          [100, 100, 400, 20],
          [100, 130, 200, 20],
        ],
      },
      { frame: 220, action: "hover", x: 900, y: 600 },
    ],
    { fps: 30, viewport, seed: 2 },
  );
  for (let f = 40; f <= 70; f++) {
    const want = dragPoint({ x: 200, y: 300 }, { x: 700, y: 320 }, (f - 40) / 30);
    const got = path.at(f);
    assert.ok(Math.hypot(got.x - want.x, got.y - want.y) < 1e-9, "where the page's pointer was");
    assert.equal(got.press, 1);
  }
  assert.equal(path.at(80).press, 0);
  assert.ok(Math.hypot(path.at(71).x - 700, path.at(71).y - 320) < 3, "rests where it let go");
  assert.equal(path.at(150).press, 0);
  assert.deepEqual(
    path.moves.at(-1)!.from,
    followPoint(
      [
        [100, 100, 400, 20],
        [100, 130, 200, 20],
      ],
      1,
    ),
  );
  const lines: [number, number, number, number][] = [
    [100, 100, 400, 20],
    [100, 130, 200, 20],
  ];
  assert.ok(followPoint(lines, 0.3).y < 121 && followPoint(lines, 0.3).x > 250, "along the first line");
  assert.ok(followPoint(lines, 0.95).y > 130 && followPoint(lines, 1).x === 300, "to the end of the last");
  for (let i = 1; i <= 2000; i++) {
    const [a, b] = [followPoint(lines, (i - 1) / 2000), followPoint(lines, i / 2000)];
    assert.ok(Math.hypot(b.x - a.x, b.y - a.y) < 6, "never jumps");
  }
});

test("the pointer hides while typing and comes back on the next move; it drifts only at rest", () => {
  const path = cursorPath(events, { fps: 30, viewport, seed: 1 });
  assert.equal(path.at(101).visible, true);
  assert.equal(path.at(103).visible, false);
  const next = path.moves.at(-1)!;
  assert.equal(path.at(next.start).visible, true);
  assert.ok(path.moves[1]!.start > 60, "the next move starts after the samples below");
  const rest = [path.at(52), path.at(58)];
  assert.ok(
    rest.every((s) => Math.hypot(s.x - 120, s.y - 300) <= 2.5),
    "drift stays within a couple of pixels",
  );
  assert.notDeepEqual(rest[0], rest[1], "and does move");
});

test("the camera never zooms past the capture's own pixels and frames the focus once it appears", () => {
  const stage = { width: 1920, height: 1080 };
  const placement = { x: 192, y: 100, scale: 1.2 };
  const options = { stage, placement, viewportWidth: 1280, captureScale: 2 };
  assert.ok(Math.abs(zoomMax(options) - 2 / 1.2) < 1e-9);
  const tiny = regionFor([600, 400, 20, 10], 0.1, options);
  assert.ok(Math.abs(stage.width / tiny.width - zoomMax(options)) < 1e-9, "a tiny focus is capped, not upscaled");
  const tracks: Record<string, TrackRun[]> = {
    "focus-1": [
      { from: 0, box: null },
      { from: 130, box: [300, 150, 600, 400] },
    ],
  };
  const { keys, warnings } = screenCameraKeys(
    [
      { from: 20, to: 100, camera: "wide" },
      { from: 100, to: 200, camera: "zoom", focus: "focus-1" },
      { from: 200, to: 260, camera: "keep" },
      { from: 260, to: 300, camera: "wide" },
      { from: 300, to: 330, camera: "zoom", focus: "missing" },
    ],
    tracks,
    options,
  );
  assert.equal(warnings.length, 1);
  assert.deepEqual(
    keys.map((k) => k.at),
    [0, 130, 153, 254, 281],
    "zoom waits for the focus to appear; keep adds nothing; wide returns (out gentler than in)",
  );
  for (const key of keys) assert.ok(stage.width / key.width <= zoomMax(options) + 1e-9);
});

test("auto direction: zoom on what a beat acts on, wide when it only explains, never pumping", () => {
  const stage = { width: 1920, height: 1080 };
  const options = {
    stage,
    placement: { x: 192, y: 100, scale: 1.2 },
    viewportWidth: 1280,
    captureScale: 2,
    minHoldSec: 1,
  };
  const acted = [
    { frame: 60, action: "click", x: 120, y: 300, box: [60, 285, 140, 30] as [number, number, number, number] },
    { frame: 270, action: "click", x: 900, y: 600, box: [850, 580, 120, 40] as [number, number, number, number] },
  ];
  const plan = screenCameraKeys(
    [
      { from: 20, to: 120, camera: "auto", acts: 1 },
      { from: 120, to: 135, camera: "auto", acts: 0 },
      { from: 135, to: 250, camera: "auto", acts: 0 },
      { from: 250, to: 340, camera: "auto", acts: 1 },
    ],
    undefined,
    options,
    acted,
  );
  assert.deepEqual(plan.modes, ["zoom", "keep", "wide", "zoom"], "a short aside keeps; a long explanation widens");
  const moves = plan.moves.map((m) => m.direction);
  assert.deepEqual(moves, ["in", "out", "in"]);
  for (let i = 1; i < plan.moves.length; i++) {
    const endOfLast = plan.keys[2 * i]!.at;
    assert.ok(plan.moves[i]!.frame - endOfLast >= 30, "a move waits a second after the last one rested");
  }
});

test("a close-up frames the panel around a small control, so its card is never cut mid-line", () => {
  const stage = { width: 1920, height: 1080 };
  const options = { stage, placement: { x: 192, y: 100, scale: 1.2 }, viewportWidth: 1280, captureScale: 2 };
  const button: [number, number, number, number] = [1100, 320, 120, 24];
  const card: [number, number, number, number] = [200, 290, 1040, 180];
  const beats = [{ from: 0, to: 200, camera: "auto" as const, acts: 1 }];
  const alone = screenCameraKeys(beats, undefined, options, [{ frame: 60, action: "click", box: button }]);
  const panel = screenCameraKeys(beats, undefined, options, [
    { frame: 60, action: "click", box: button, around: card },
  ]);
  const framed = panel.keys.at(-1)!;
  assert.ok(framed.width > alone.keys.at(-1)!.width, "the panel is wider than the button");
  // The whole card is inside the frame.
  assert.ok(framed.x <= 192 + card[0] * 1.2 && framed.x + framed.width >= 192 + (card[0] + card[2]) * 1.2);
});

test("follow pans at the same depth; a loupe shows the whole screen and holds its object until it leaves", async () => {
  const stage = { width: 1920, height: 1080 };
  const options = {
    stage,
    placement: { x: 192, y: 100, scale: 1.2 },
    viewportWidth: 1280,
    captureScale: 2,
    minHoldSec: 0.2,
  };
  const box = (x: number): [number, number, number, number] => [x, 300, 100, 30];
  const tracks = { "focus-1": [{ from: 0, box: box(100) }] };
  const plan = screenCameraKeys(
    [
      { from: 0, to: 200, camera: "follow", focus: "focus-1" },
      { from: 200, to: 300, camera: "loupe", focus: "focus-1", highlight: true },
    ],
    tracks,
    options,
    [{ frame: 150, action: "click", box: box(900) }],
  );
  const followKeys = plan.keys.slice(2, -1);
  const widths = followKeys.map((k) => Math.round(k.width));
  assert.ok(widths.length >= 3 && new Set(widths).size === 1, "after zooming in, follow keeps one depth");
  assert.ok(followKeys.at(-1)!.x > followKeys[0]!.x, "and pans towards the later click");
  assert.equal(plan.keys.at(-1)!.width, stage.width, "the loupe beat returns to the whole screen");
  assert.equal(plan.loupes.length, 1);
  assert.equal(plan.loupes[0]!.to, 300);
  assert.deepEqual(plan.loupes[0]!.box, box(100));
  const leaves = screenCameraKeys(
    [{ from: 0, to: 300, camera: "loupe", focus: "focus-1" }],
    { "focus-1": [...tracks["focus-1"], { from: 180, box: null }] },
    options,
    [],
  );
  assert.equal(leaves.loupes[0]!.to, 180, "the lens closes when its object leaves the screen");
  assert.deepEqual(plan.highlights, [{ from: 200, to: 300, focus: "focus-1" }]);
  assert.equal(plan.modes[1], "loupe");
});

test("camera styles: every curve starts at 0 and rests at 1; spring gives a little", async () => {
  const { CAMERA_STYLES, springCurve } = await import("../src/motion/library/screen/screen-camera");
  for (const [name, style] of Object.entries(CAMERA_STYLES))
    for (const move of [style.in, style.out, style.pan]) {
      assert.ok(Math.abs(move.curve(0)) < 1e-6, `${name} starts at 0`);
      assert.ok(Math.abs(move.curve(1) - 1) < 1e-3, `${name} rests at 1`);
      assert.ok(style.out.sec >= style.in.sec, `${name}: zooming out is never faster than zooming in`);
    }
  const peak = Math.max(...Array.from({ length: 100 }, (_, i) => springCurve(i / 100)));
  assert.ok(peak > 1.02 && peak < 1.1, `spring overshoots a few percent (${peak})`);
});

test("vignette follows the zoom; camera blur is zero at rest; lens map is a pure, cached BMP", async () => {
  const { vignetteAt, cameraBlurAt, keyCaps } = await import("../src/motion/library/screen/effects");
  const { lensMapUrl } = await import("../src/motion/library/screen/lens-map");
  assert.equal(vignetteAt(1, 0.5, 2), 0);
  assert.equal(vignetteAt(2, 0.5, 2), 0.5);
  assert.equal(vignetteAt(3, 0.5, 2), 0.5);
  const stage = { width: 1920, height: 1080 };
  const keys = [
    { at: 0, x: 0, y: 0, width: 1920 },
    { at: 10, x: 0, y: 0, width: 1920 },
    { at: 30, x: 400, y: 200, width: 960 },
  ];
  assert.deepEqual(cameraBlurAt(5, keys, stage, 1), { x: 0, y: 0 });
  const moving = cameraBlurAt(18, keys, stage, 1);
  assert.ok(moving.x > 0.5 && moving.x <= 3);
  assert.deepEqual(cameraBlurAt(18, keys, stage, 0), { x: 0, y: 0 });
  const map = lensMapUrl(128, 0.5);
  assert.ok(map.startsWith("data:image/bmp;base64,"));
  assert.equal(lensMapUrl(128, 0.5), map);
  const bytes = Buffer.from(map.split(",")[1]!, "base64");
  assert.equal(bytes.length, 54 + 32 * 96);
  // The middle of the lens does not bend; near the rim on the right, red pulls inward (below 128).
  const pixel = (x: number, y: number) => 54 + (31 - y) * 96 + x * 3;
  assert.equal(bytes[pixel(16, 16) + 2], 128);
  assert.equal(bytes[pixel(22, 16) + 2], 128, "flat glass out to the given share of the radius");
  assert.ok(bytes[pixel(30, 16) + 2]! < 70);
  assert.deepEqual(keyCaps("Meta+K"), ["⌘", "K"]);
  assert.deepEqual(keyCaps("Escape"), ["esc"]);
});

test("a lens's flat middle holds its whole object; a large object is magnified less", async () => {
  const { lensFit } = await import("../src/motion/library/screen/lens-map");
  const output = { width: 1920, height: 1080 };
  const look = { radius: 0.42, zoom: 2.4 };
  const flat = 0.79;
  const small = lensFit([0, 0, 140, 16], 1.1, look, flat, output);
  assert.equal(small.zoom, 2.4);
  assert.equal(small.diameter, Math.round(0.84 * 1080), "never smaller than the look's radius");
  const boxes = [
    [0, 0, 400, 60],
    [0, 0, 700, 300],
  ] as const;
  for (const b of boxes) {
    const fit = lensFit(b, 1.1, look, flat, output);
    assert.ok(
      Math.hypot(b[2], b[3]) * 1.1 * fit.zoom <= fit.diameter * flat + 1,
      "the object is inside the flat glass",
    );
    assert.ok(fit.diameter <= 1.25 * 1080 + 1 && fit.zoom >= 1);
  }
  assert.ok(lensFit(boxes[1], 1.1, look, flat, output).zoom < 2.4);
});

test("cursor motion presets: rapid travels faster and straighter than smooth", async () => {
  const { CURSOR_MOTION } = await import("../src/motion/library/screen/cursor-path");
  const far: PointerEvent[] = [{ frame: 60, action: "hover", x: 1200, y: 700, box: [1180, 690, 40, 20] }];
  const run = (motion: keyof typeof CURSOR_MOTION) =>
    cursorPath(far, { fps: 30, viewport, start: [0.05, 0.05], ...CURSOR_MOTION[motion] }).moves[0]!;
  const smooth = run("smooth");
  const rapid = run("rapid");
  const none = run("none");
  assert.ok(rapid.end - rapid.start < smooth.end - smooth.start);
  assert.ok(none.arc === 0);
  assert.equal(none.strokes.length, 1);
  assert.equal(smooth.strokes.length, 3);
});

test("the screen projection maps the layer's corners exactly and a device shot is a pure function of the frame", async () => {
  const { rectToQuad, applyHomography, quadFacing } = await import("../src/motion/library/screen/projection");
  const { deviceSpec, shotState, screenQuad } = await import("../src/motion/library/screen/device-shot");
  const quad: [number, number][] = [
    [310, 120],
    [1540, 180],
    [1490, 900],
    [280, 960],
  ];
  const h = rectToQuad(2880, 1800, quad as never);
  const corners: [number, number][] = [
    [0, 0],
    [2880, 0],
    [2880, 1800],
    [0, 1800],
  ];
  corners.forEach((c, i) => {
    const [x, y] = applyHomography(h, c);
    assert.ok(Math.abs(x - quad[i]![0]) < 1e-6 && Math.abs(y - quad[i]![1]) < 1e-6);
  });
  assert.ok(quadFacing(quad as never) > 0);

  for (const kind of ["laptop", "phone", "monitor", "browser"] as const) {
    const spec = deviceSpec(kind, 0.625);
    const options = {
      fps: 30,
      durationInFrames: 900,
      shot: { ...SHOT, motion: "orbit" as const },
      spec,
      aspect: 16 / 9,
    };
    const a = shotState(140, options);
    assert.deepEqual(shotState(140, options), a, `${kind}: same frame, same shot`);
    const q = screenQuad(a, spec, { width: 1920, height: 1080 });
    assert.ok(quadFacing(q) > 0, `${kind}: the screen faces the camera at rest`);
    for (const [x, y] of q) assert.ok(x > -50 && x < 1970 && y > -50 && y < 1130, `${kind}: the screen is in frame`);
  }
  // A laptop opening: the lid starts closed and the screen faces away until it rises.
  const spec = deviceSpec("laptop", 0.625);
  const open = {
    fps: 30,
    durationInFrames: 300,
    shot: { ...SHOT, motion: "open-lid" as const },
    spec,
    aspect: 16 / 9,
  };
  assert.ok(shotState(0, open).lid < 10 && shotState(120, open).lid > 100);
});

test("a real model's glass is measured from its screen UVs: the content sits on it, upright and contained", async () => {
  const THREE = await import("three");
  const { prepareModel } = await import("../src/motion/library/screen/device-model");
  const { screenQuad, shotState } = await import("../src/motion/library/screen/device-shot");
  // A stand-in model: a 16:10 display (UV u to the right, v downward) on a thin body, in metres.
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.01));
  const glass = new THREE.PlaneGeometry(0.32, 0.2);
  const uv = glass.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  const screen = new THREE.Mesh(glass);
  screen.name = "screen";
  screen.position.z = 0.006;
  const model = new THREE.Group();
  model.add(body, screen);
  const { spec } = prepareModel(model, "laptop", 900 / 1440);
  const [tl, tr, br, bl] = spec.corners!.map((c) => new THREE.Vector3(...c));
  assert.ok(tr!.x > tl!.x && br!.x > bl!.x, "the content's right is to the right");
  assert.ok(tl!.y > bl!.y && tr!.y > br!.y, "the content's top is up");
  const width = tr!.distanceTo(tl!);
  const height = bl!.distanceTo(tl!);
  assert.ok(Math.abs(height / width - 900 / 1440) < 1e-6, "contained at the content's aspect");
  assert.ok(Math.abs(width / height - 1.6) < 1e-6);
  const state = shotState(30, {
    fps: 30,
    durationInFrames: 300,
    shot: {
      motion: "open-lid",
      yaw: -12,
      pitch: 10,
      roll: 0,
      fov: 28,
      fill: 0.74,
      introSec: 1.6,
      intensity: 1,
      follow: 0,
    },
    spec,
    aspect: 16 / 9,
    focus: { u: 0.5, v: 0.5, zoom: 1 },
  });
  assert.equal(state.lid, 0, "a real model's lid cannot open: open-lid falls back to a rise");
  for (const [x, y] of screenQuad(state, spec, { width: 1920, height: 1080 })) {
    assert.ok(x > 0 && x < 1920 && y > 0 && y < 1080, "the glass is in frame");
  }
});

test("a desktop places the product's window at its own size in the room the menu bar and Dock leave", async () => {
  const { desktopLayout, DESKTOP_DISPLAYS, MENU_BAR } = await import("../src/motion/library/screen/MacDesktop");
  const display = DESKTOP_DISPLAYS.laptop;
  const fits = desktopLayout(display, { kind: "app", content: { width: 1440, height: 900 }, bar: 32 }, "left");
  assert.equal(fits.fit, 1, "a window that fits keeps its size");
  assert.equal(fits.content.width, 1440);
  assert.ok(fits.frame.x > 54 && fits.frame.y >= MENU_BAR, "clear of the Dock and the menu bar");
  assert.ok(fits.frame.x + fits.frame.width <= display.width && fits.frame.y + fits.frame.height <= display.height);
  const big = desktopLayout(display, { kind: "browser", content: { width: 1920, height: 1200 }, bar: 69 }, "bottom");
  assert.ok(big.fit < 1, "a window too big for the display shrinks");
  assert.ok(big.frame.y + big.frame.height <= display.height - 54, "clear of a bottom Dock");
});
