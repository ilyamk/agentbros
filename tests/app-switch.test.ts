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
