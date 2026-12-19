import assert from "node:assert/strict";
import test from "node:test";
import {
  APP_DESKTOP,
  captureToDesktop,
  dockClicks,
  planAppWindows,
  runningDock,
  switchCameraBeats,
  SWITCH_WIDE_SEC,
  windowsAt,
} from "../src/motion/library/screen/app-switch";
import { MENU_BAR } from "../src/motion/library/screen/MacDesktop";
import { regionTransform } from "../src/motion/camera-math";
import {
  regionFor,
  screenCameraKeys,
  type Box,
  type CameraEvent,
  type ScreenCameraOptions,
} from "../src/motion/library/screen/screen-camera";

const apps = [
  { id: "mail", from: 0, to: 60, viewport: [1000, 600] as [number, number], scale: 2, window: "none" as const },
  { id: "okko", from: 60, to: 120, viewport: [1440, 900] as [number, number], scale: 2, window: "app" as const },
].map((s) => ({
  ...s,
  appName: s.id === "mail" ? "Mail" : "OKKO",
  menus: [],
  address: "",
  dock: s.id === "mail" ? "Mail" : "OKKO",
  enter: (s.id === "mail" ? "cut" : "dock") as "cut" | "dock",
  capture: `${s.id}.mp4`,
}));

test("each app's window has its own place on the desktop, and events move into desktop points", () => {
  const windows = planAppWindows(APP_DESKTOP, apps, "bottom");
  for (const w of windows) {
    assert.ok(w.frame.x >= 0 && w.frame.x + w.frame.width <= APP_DESKTOP.width);
    assert.ok(w.frame.y >= 33 && w.frame.y + w.frame.height <= APP_DESKTOP.height);
  }
  assert.notDeepEqual(
    [windows[0]!.frame.x, windows[0]!.frame.y],
    [windows[1]!.frame.x, windows[1]!.frame.y],
    "two apps never sit exactly on top of each other",
  );
  assert.equal(windows[1]!.bar, 32);
  const { events, tracks } = captureToDesktop(
    {
      events: [
        { frame: 5, action: "click", x: 10, y: 20, box: [0, 0, 100, 40], segment: "mail" },
        { frame: 70, action: "click", x: 10, y: 20, segment: "okko" },
      ],
      tracks: { "focus-1": [{ from: 60, box: [100, 100, 50, 50] }] },
      trackSegments: { "focus-1": "okko" },
    },
    apps,
    windows,
  );
  const [mail, okko] = windows;
  assert.deepEqual([events[0]!.x, events[0]!.y], [mail!.content.x + 10 * mail!.fit, mail!.content.y + 20 * mail!.fit]);
  assert.deepEqual(events[0]!.box, [mail!.content.x, mail!.content.y, 100 * mail!.fit, 40 * mail!.fit]);
  assert.equal(events[1]!.x, okko!.content.x + 10 * okko!.fit);
  assert.equal(tracks["focus-1"]![0]!.box![0], okko!.content.x + 100 * okko!.fit);
});

test("an app comes forward from its Dock icon: a click, the window opening, the menu bar and a running dot", () => {
  const dock = [
    { name: "Finder", icon: null },
    { name: "Mail", icon: null },
    { name: "OKKO", icon: null },
  ];
  const clicks = dockClicks(apps, dock, "bottom", APP_DESKTOP);
  assert.equal(clicks.length, 1);
  assert.equal(clicks[0]!.frame, 59);
  assert.ok(clicks[0]!.y! > APP_DESKTOP.height - 60, "the click lands on the Dock");
  assert.deepEqual(dockClicks(apps, dock, "hidden", APP_DESKTOP), []);
  const before = windowsAt(30, apps, 30);
  assert.deepEqual(
    before.map((w) => [w.index, w.active, w.open]),
    [[0, true, 1]],
  );
  const opening = windowsAt(63, apps, 30);
  assert.deepEqual(
    opening.map((w) => [w.index, w.active]),
    [
      [0, false],
      [1, true],
    ],
  );
  assert.ok(opening[1]!.open > 0 && opening[1]!.open < 1);
  assert.equal(windowsAt(80, apps, 30)[1]!.open, 1);
  // The earlier app stays behind, frozen on its last frame.
  assert.equal(windowsAt(100, apps, 30)[0]!.local, 59);
  assert.deepEqual(
    runningDock(dock, apps, 30).map((a) => a.running),
    [false, true, false],
  );
  assert.deepEqual(
    runningDock(dock, apps, 61).map((a) => a.running),
    [false, true, true],
  );
  // The same app again replaces its window and is raised without the opening zoom.
  const back = [...apps, { ...apps[0]!, id: "mail-2", from: 120, to: 150, enter: "dock" as const }];
  const later = windowsAt(122, back, 30);
  assert.deepEqual(
    later.map((w) => [w.index, w.open]),
    [
      [1, 1],
      [2, 1],
    ],
  );
});

test("the camera holds the whole desktop across an app switch, and the rest of each beat keeps its framing", () => {
  const beats = [
    { from: 0, to: 100, camera: "wide" as const },
    { from: 100, to: 300, camera: "zoom" as const, acts: 1 },
    { from: 300, to: 400, camera: "auto" as const },
    { from: 400, to: 520, camera: "zoom" as const, acts: 2 },
  ];
  const out = switchCameraBeats(beats, [{ from: 0 }, { from: 300 }], 30);
  const span = {
    from: 300 - Math.round(SWITCH_WIDE_SEC.before * 30),
    to: 300 + Math.round(SWITCH_WIDE_SEC.after * 30),
  };
  assert.deepEqual(
    out.map((b) => [b.from, b.to, b.camera]),
    [
      [0, 100, "wide"],
      [100, span.from, "zoom"],
      [span.from, span.to, "wide"],
      [span.to, 400, "auto"],
      [400, 520, "zoom"],
    ],
  );
  // Nothing overlaps the wide span, so no close-up can crop the Dock or the menu bar while the app changes.
  for (const b of out) if (b.camera !== "wide") assert.ok(b.to <= span.from || b.from >= span.to);
  // One app: the beats pass through unchanged.
  assert.deepEqual(switchCameraBeats(beats, [{ from: 0 }], 30), beats);
});

test("every app window sits below the menu bar and inside the desktop", () => {
  const segs = [
    { viewport: [1032, 548] as [number, number], window: "none" as const, appName: "Finder", dock: "Finder" },
    { viewport: [1440, 900] as [number, number], window: "app" as const, appName: "OKKO", dock: "OKKO" },
    { viewport: [1280, 1000] as [number, number], window: "browser" as const, appName: "Chrome", dock: "Chrome" },
  ];
  for (const dock of ["left", "bottom", "hidden"] as const)
    for (const w of planAppWindows(APP_DESKTOP, segs, dock)) {
      assert.ok(w.frame.y >= MENU_BAR, `${dock}: window top ${w.frame.y} under the menu bar`);
      assert.ok(w.frame.x >= 0 && w.frame.x + w.frame.width <= APP_DESKTOP.width);
      assert.ok(w.frame.y + w.frame.height <= APP_DESKTOP.height);
    }
});

/** The camera options WalkthroughChapter gives a desktop of several apps on a stage of this size. */
const desktopCamera = (stage: { width: number; height: number }): ScreenCameraOptions => {
  const scale = Math.min(stage.width / APP_DESKTOP.width, stage.height / APP_DESKTOP.height);
  const placement = {
    x: (stage.width - APP_DESKTOP.width * scale) / 2,
    y: (stage.height - APP_DESKTOP.height * scale) / 2,
    scale,
    width: APP_DESKTOP.width * scale,
    height: APP_DESKTOP.height * scale,
  };
  return {
    stage,
    placement,
    viewportWidth: APP_DESKTOP.width,
    captureScale: 2.4,
    fps: 30,
    depth: 0.75,
    bounds: placement,
    topInset: MENU_BAR * scale,
  };
};

/** A Mail-then-OKKO lesson in desktop points: clicks in Mail, the Dock trip, then clicks in OKKO near its top. */
const lesson = () => {
  const click = (frame: number, box: Box): CameraEvent => ({
    frame,
    action: "click",
    x: box[0] + box[2] / 2,
    y: box[1] + box[3] / 2,
    box,
  });
  const events: CameraEvent[] = [
    click(20, [300, 200, 80, 24]),
    click(80, [520, 420, 100, 30]),
    click(299, [850, 900, 50, 50]),
    click(362, [1350, 76, 140, 30]),
    click(450, [1280, 700, 120, 30]),
  ];
  const beats = switchCameraBeats(
    [
      { from: 0, to: 150, camera: "auto" as const, acts: 2 },
      { from: 150, to: 300, camera: "auto" as const },
      { from: 300, to: 400, camera: "auto" as const, acts: 1 },
      { from: 400, to: 520, camera: "zoom" as const, acts: 1 },
    ],
    [{ from: 0 }, { from: 300 }],
    30,
  );
  return { events, beats };
};

/** What the camera shows on a frame, in stage pixels. */
const visible = (
  frame: number,
  keys: Parameters<typeof regionTransform>[1],
  stage: { width: number; height: number },
) => {
  const cam = regionTransform(frame, keys, stage);
  return {
    x: -cam.x / cam.scale,
    y: -cam.y / cam.scale,
    width: stage.width / cam.scale,
    height: stage.height / cam.scale,
  };
};

test("a close-up on the desktop never cuts the menu bar: it shows the whole desktop or starts below the bar", () => {
  const options = desktopCamera({ width: 1920, height: 1080 });
  const inset = options.topInset!;
  // A control just under a window's title bar, near the top right (OKKO's Update now): framed below the menu bar.
  const near = regionFor([1350, 76, 140, 30], 0.12, options);
  assert.ok(near.width < 1919 && near.y >= inset - 1e-6, `close-up top ${near.y} cuts the ${inset}px menu bar`);
  const { events, beats } = lesson();
  const plan = screenCameraKeys(beats, undefined, options, events);
  assert.ok(
    plan.keys.some((k) => k.width < 1919),
    "the lesson has close-ups",
  );
  // Every key is a framing the camera rests on: the whole desktop with its menu bar, or one starting below it.
  for (const k of plan.keys)
    if (k.width >= 1919.5) assert.ok(Math.abs(k.y) < 1e-6, `whole desktop at y ${k.y}`);
    else assert.ok(k.y >= inset - 1e-6, `framing at frame ${k.at} starts at ${k.y}, inside the ${inset}px menu bar`);
});

test("outside landscape the desktop is a crop that follows the action, readable and never a band", () => {
  for (const stage of [
    { width: 1080, height: 1920 },
    { width: 1080, height: 1080 },
  ]) {
    const options = desktopCamera(stage);
    const b = options.bounds!;
    const { events, beats } = lesson();
    const plan = screenCameraKeys(beats, undefined, options, events);
    for (let f = 0; f <= 520; f++) {
      const v = visible(f, plan.keys, stage);
      // Nothing outside the desktop is ever in frame: no band on the background.
      assert.ok(v.x >= b.x - 0.5 && v.x + v.width <= b.x + b.width + 0.5, `${stage.height}: frame ${f} x ${v.x}`);
      assert.ok(v.y >= b.y - 0.5 && v.y + v.height <= b.y + b.height + 0.5, `${stage.height}: frame ${f} y ${v.y}`);
      // Never further out than the desktop's full height without its menu bar.
      assert.ok(v.height <= b.height - options.topInset! + 0.5, `${stage.height}: frame ${f} shows ${v.height}px`);
    }
    // The crop follows what is acted on: each click is in frame when it lands.
    for (const e of events) {
      const v = visible(e.frame, plan.keys, stage);
      const [x, y] = [b.x + e.x! * options.placement.scale, b.y + e.y! * options.placement.scale];
      assert.ok(
        x >= v.x && x <= v.x + v.width && y >= v.y && y <= v.y + v.height,
        `${stage.height}: the click at frame ${e.frame} is out of frame`,
      );
    }
  }
  // In vertical the pulled-back crop is the desktop's full height under the menu bar: about 2 output px a point.
  const vertical = desktopCamera({ width: 1080, height: 1920 });
  const plan = screenCameraKeys(lesson().beats, undefined, vertical, lesson().events);
  for (let f = 0; f <= 520; f++)
    assert.ok(regionTransform(f, plan.keys, vertical.stage).scale * vertical.placement.scale >= 2);
});

test("in a crop a loupe becomes a close-up, and acts outside it pan to the element, not its wide panel", () => {
  const options = desktopCamera({ width: 1080, height: 1920 });
  const card: Box = [440, 240, 1060, 400];
  const left: Box = [460, 300, 200, 30];
  const right: Box = [1260, 420, 200, 30];
  const events: CameraEvent[] = [
    { frame: 60, action: "click", x: 560, y: 315, box: left, around: card },
    { frame: 160, action: "click", x: 1360, y: 435, box: right, around: card },
  ];
  const tracks = { card: [{ from: 0, box: card }] };
  const plan = screenCameraKeys([{ from: 0, to: 240, camera: "loupe", focus: "card" }], tracks, options, events);
  assert.deepEqual(plan.modes, ["zoom"]);
  assert.equal(plan.loupes.length, 0);
  for (const e of events) {
    const v = visible(e.frame, plan.keys, options.stage);
    const x = options.placement.x + e.x! * options.placement.scale;
    assert.ok(x >= v.x && x <= v.x + v.width, `the click at frame ${e.frame} is out of the crop`);
  }
  // Landscape keeps its loupe.
  const wide = screenCameraKeys(
    [{ from: 0, to: 240, camera: "loupe", focus: "card" }],
    tracks,
    desktopCamera({ width: 1920, height: 1080 }),
    events,
  );
  assert.deepEqual(wide.modes, ["loupe"]);
});

test("a crop catches a pointer that crosses between two columns wider than it, on every click", () => {
  for (const stage of [
    { width: 1080, height: 1920 },
    { width: 1080, height: 1080 },
  ]) {
    const options = desktopCamera(stage);
    const card: Box = [440, 240, 1080, 300];
    const left: Box = [450, 300, 200, 30];
    const right: Box = [1300, 320, 200, 30];
    const events: CameraEvent[] = [60, 75, 88, 100, 125, 137].map((frame, i) => {
      const box = i % 2 ? right : left;
      return { frame, action: "click", x: box[0] + 100, y: box[1] + 15, box, around: card };
    });
    const plan = screenCameraKeys(
      [{ from: 0, to: 200, camera: "zoom", focus: "card" }],
      { card: [{ from: 0, box: card }] },
      options,
      events,
    );
    for (const e of events) {
      const v = visible(e.frame, plan.keys, stage);
      const x = options.placement.x + e.x! * options.placement.scale;
      assert.ok(x >= v.x && x <= v.x + v.width, `${stage.height}: the click at frame ${e.frame} is out of the crop`);
    }
  }
});
