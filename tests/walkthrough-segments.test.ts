import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { linesFor } from "../src/lib/walkthrough/project";
import { replicaApps } from "../src/lib/walkthrough/replica-host/apps";
import { REPLICA_APPS, REPLICA_REGISTRY } from "../src/lib/walkthrough/replica-host/registry";
import { dataHash } from "../src/lib/walkthrough/screens";
import { mergeSegmentCaptures, segmentAt } from "../src/lib/walkthrough/segments";
import { resolveStyle } from "../src/lib/walkthrough/styles";
import { compileChapter, type Take } from "../src/lib/walkthrough/time";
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
import { segmentSource, walkthroughSchema } from "../src/types/walkthrough";
import { captionsShown, formatOf, walkthroughStyleSchema } from "../src/types/walkthrough-style";

const fixtures = path.resolve("tests/fixtures/walkthrough");
const base = JSON.parse(readFileSync(path.join(fixtures, "walkthrough.json"), "utf8"));
const raw = JSON.parse(readFileSync(path.join(fixtures, "takes-en.json"), "utf8")) as Record<
  string,
  Omit<Take, "file">
>;
const takes = Object.fromEntries(Object.entries(raw).map(([beat, take]) => [beat, { ...take, file: `${beat}.mp3` }]));

/** The fixture chapter as a lesson across two apps: Finder (replica) for the first beat, the product for the rest. */
const twoApps = (segments?: unknown[], chapter: Record<string, unknown> = {}) => {
  const { scenario: _scenario, ...first } = base.chapters[0];
  return {
    ...base,
    source: { ...base.source, data: { plan: "pro" } },
    chapters: [
      {
        ...first,
        ...chapter,
        segments: segments ?? [
          {
            id: "finder",
            from: "open-invoices",
            scenario: "downloads",
            source: { adapter: "replica", app: "finder", viewport: [1032, 548] },
            data: { path: ["Downloads"] },
          },
          { id: "app", from: "new-invoice", scenario: "invoices-empty", data: { client: "Northwind" } },
        ],
      },
    ],
  };
};

test("a chapter's segments start at its beats, in order, and own the start state", () => {
  assert.ok(walkthroughSchema.safeParse(twoApps()).success);
  const late = twoApps([
    { id: "a", from: "new-invoice", scenario: "x" },
    { id: "b", from: "close", scenario: "y" },
  ]);
  assert.match(JSON.stringify(walkthroughSchema.safeParse(late).error?.issues), /first segment starts/);
  const backwards = twoApps([
    { id: "a", from: "open-invoices", scenario: "x" },
    { id: "b", from: "close", scenario: "y" },
    { id: "c", from: "new-invoice", scenario: "z" },
  ]);
  assert.match(JSON.stringify(walkthroughSchema.safeParse(backwards).error?.issues), /after the previous segment/);
  const unknown = twoApps([{ id: "a", from: "nope", scenario: "x" }]);
  assert.match(JSON.stringify(walkthroughSchema.safeParse(unknown).error?.issues), /not in this chapter/);
  const both = twoApps(undefined, { scenario: "invoices-empty" });
  assert.match(JSON.stringify(walkthroughSchema.safeParse(both).error?.issues), /per segment/);
  const neither = twoApps([{ id: "a", from: "open-invoices" }]);
  assert.match(JSON.stringify(walkthroughSchema.safeParse(neither).error?.issues), /exactly one of scenario or url/);
  // A replica segment must name its app: the merged source is validated with the script.
  const noApp = twoApps([{ id: "a", from: "open-invoices", scenario: "x", source: { adapter: "replica" } }]);
  assert.match(JSON.stringify(walkthroughSchema.safeParse(noApp).error?.issues), /segment a: a replica source/);
});

test("a segment of another app keeps only the project's capture settings", () => {
  const project = walkthroughSchema.parse(twoApps()).source;
  const same = segmentSource(project, { viewport: [800, 600] });
  assert.deepEqual(same.data, { plan: "pro" });
  assert.equal(same.urlTemplate, project.urlTemplate);
  const other = segmentSource(project, { adapter: "replica", app: "codex" });
  assert.equal(other.app, "codex");
  assert.equal(other.data, undefined);
  assert.deepEqual(other.viewport, [1440, 900]);
  assert.equal(other.scale, project.scale);
  assert.equal(segmentSource(project, undefined), project);
});

test("a chapter of two apps compiles on one timeline and one capture script per app", () => {
  const script = walkthroughSchema.parse(twoApps());
  const single = compileChapter(walkthroughSchema.parse(base), "first-invoice", "en", takes);
  const { capture, timeline, segments, warnings } = compileChapter(script, "first-invoice", "en", takes);
  // The timeline is the one-app chapter's: same beats, captions, clicks and length.
  assert.deepEqual(timeline.beats, single.timeline.beats);
  assert.deepEqual(timeline.captions, single.timeline.captions);
  assert.equal(timeline.durationInFrames, single.timeline.durationInFrames);
  assert.ok(segments && segments.length === 2);
  assert.equal(capture, segments[0]);
  // The segments cover the timeline end to end, cut where the second app's first beat starts.
  const second = timeline.beats.find((b) => b.id === "new-invoice")!;
  assert.deepEqual(
    segments.map((s) => [s.segment, s.from, s.to]),
    [
      ["finder", 0, second.from],
      ["app", second.from, timeline.durationInFrames],
    ],
  );
  assert.equal(segments[1]!.durationSec, (timeline.durationInFrames - second.from) / timeline.fps);
  // Each app's steps are rebased to its own frame 0 and keep their order.
  assert.deepEqual(
    [...segments[0]!.steps, ...segments[1]!.steps.map((s) => ({ ...s, at: (s.at ?? 0) + second.from }))],
    single.capture.steps,
  );
  assert.ok(segments[0]!.steps.every((s) => (s.at ?? 0) < second.from));
  // Page data in each app's own form: the replica host's envelope, the product's plain story data.
  assert.deepEqual(segments[0]!.data, { app: "finder", fps: timeline.fps, props: { path: ["Downloads"] } });
  assert.equal(segments[0]!.url, "replica:finder");
  assert.deepEqual(segments[1]!.data, { plan: "pro", client: "Northwind" });
  assert.match(segments[1]!.url, /scenario=invoices-empty/);
  // A tracked focus is recorded only in the app it belongs to.
  assert.equal(segments[0]!.track, undefined);
  assert.deepEqual(Object.keys(segments[1]!.track ?? {}), Object.keys(single.capture.track ?? {}));
  // The timeline names each app's window: a replica's registry entry, the style for the rest.
  assert.deepEqual(
    timeline.segments?.map((s) => [s.id, s.window, s.appName, s.dock, s.enter]),
    [
      ["finder", "none", "Finder", "Finder", "cut"],
      ["app", undefined, undefined, undefined, "dock"],
    ],
  );
  assert.deepEqual(warnings, single.warnings);
});

test("a chapter of one app compiles as before, without segments", () => {
  const { timeline, segments } = compileChapter(walkthroughSchema.parse(base), "first-invoice", "en", takes);
  assert.equal(segments, undefined);
  assert.equal("segments" in timeline, false);
});

test("a whole-chapter voice take reads every app's lines in order", () => {
  const script = walkthroughSchema.parse(twoApps());
  assert.deepEqual(
    linesFor(script, "en").map((l) => [l.chapter, l.beat]),
    [
      ["first-invoice", "open-invoices"],
      ["first-invoice", "new-invoice"],
      ["first-invoice", "close"],
    ],
  );
});

test("an action before its app's first frame runs on that frame, with a warning", () => {
  const input = twoApps([
    { id: "a", from: "open-invoices", scenario: "x" },
    { id: "b", from: "close", scenario: "y" },
  ]);
  const script = walkthroughSchema.parse(input);
  const { segments, warnings } = compileChapter(script, "first-invoice", "en", takes);
  // The Escape of beat `close` has offset -0.2: before its segment starts.
  assert.equal(segments![1]!.steps[0]!.at, 0);
  assert.ok(warnings.some((w) => /segment b: a key/.test(w)));
});

test("segment captures merge onto the chapter's frames", () => {
  const merged = mergeSegmentCaptures([
    {
      id: "finder",
      from: 0,
      to: 50,
      file: "a.mp4",
      manifest: {
        url: "replica:finder",
        fps: 30,
        frames: 50,
        width: 1000,
        height: 500,
        scale: 2,
        events: [{ frame: 10, action: "click", x: 5, y: 6 }],
        tracks: { "focus-1": [{ from: 0, box: [1, 2, 3, 4] }] },
        texts: [{ from: 0, hash: "t1" }],
      },
    },
    {
      id: "app",
      from: 50,
      to: 80,
      file: "b.mp4",
      manifest: {
        url: "http://x",
        fps: 30,
        frames: 30,
        width: 1200,
        height: 800,
        scale: 2,
        events: [{ frame: 3, action: "select", x: 1, y: 1, until: 9 }],
        tracks: { "focus-2": [{ from: 2, box: [0, 0, 10, 10] }] },
      },
    },
  ]);
  assert.equal(merged.frames, 80);
  assert.deepEqual(
    merged.events.map((e) => [e.frame, e.until, e.segment]),
    [
      [10, undefined, "finder"],
      [53, 59, "app"],
    ],
  );
  assert.deepEqual(merged.tracks["focus-1"], [
    { from: 0, box: [1, 2, 3, 4] },
    { from: 50, box: null },
  ]);
  assert.deepEqual(merged.tracks["focus-2"]![0], { from: 52, box: [0, 0, 10, 10] });
  assert.deepEqual(merged.trackSegments, { "focus-1": "finder", "focus-2": "app" });
  assert.deepEqual(segmentAt(merged.segments, 60), { segment: merged.segments[1], index: 1, local: 10 });
  assert.equal(segmentAt(merged.segments, 500).local, 29);
});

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

test("captions burn in per format, and an unchanged style keeps its hash", () => {
  assert.equal(formatOf(1920, 1080), "landscape");
  assert.equal(formatOf(1080, 1920), "vertical");
  assert.equal(formatOf(1080, 1080), "square");
  const show = walkthroughStyleSchema.parse({ captions: { show: { landscape: false, vertical: true } } }).captions.show;
  assert.equal(captionsShown(show, "landscape"), false);
  assert.equal(captionsShown(show, "vertical"), true);
  assert.equal(captionsShown(show, "square"), true);
  assert.equal(captionsShown(false, "vertical"), false);
  assert.throws(() => walkthroughStyleSchema.parse({ captions: { show: { wide: true } } }));
  assert.equal(resolveStyle({ captions: { show: true } }).hash, resolveStyle({}).hash);
});

test("every replica in the registry has an adapter and its block's files", () => {
  for (const app of REPLICA_APPS) {
    assert.ok(replicaApps[app], `${app} has an adapter in apps.ts`);
    const entry = REPLICA_REGISTRY[app];
    assert.ok(entry.appName && entry.menus.length);
    for (const source of entry.sources) assert.ok(existsSync(source), `${app}: ${source} exists`);
  }
});

test("the data hash of a chapter of one app is unchanged by segments support", () => {
  const script = walkthroughSchema.parse(base);
  const before = createHash("sha256")
    .update(JSON.stringify({ source: null, chapter: null, mocks: null }))
    .digest("hex")
    .slice(0, 16);
  assert.equal(dataHash(script, "first-invoice"), before);
  const multi = walkthroughSchema.parse(twoApps());
  assert.notEqual(dataHash(multi, "first-invoice"), dataHash(script, "first-invoice"));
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
