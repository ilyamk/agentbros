/**
 * A Mac screen recording across several apps (a walkthrough chapter with `segments`), planned as pure functions of the
 * frame: where each app's window sits on the desktop, which window is in front and how far it has opened, and the
 * captured pointer events and tracked boxes moved from each app's own CSS pixels into desktop points, so the camera,
 * the cursor and the marks work in one space and the pointer travels from one window to the next.
 *
 * macOS behaviour it follows (macOS 27.2, the same dated reference as MacDesktop): an app comes forward when its Dock
 * icon is clicked; a newly opened window zooms out of the icon in about a third of a second; the window in front casts
 * the deeper shadow; the menu bar names the frontmost app; a running app has a dot under its Dock icon; new windows
 * cascade, so two apps never sit exactly on top of each other.
 */
import { Easing, interpolate } from "remotion";
import type { PointerEvent } from "./cursor-path";
import { desktopLayout, dockIconBox, type DesktopDisplay, type DesktopLayout, type DockApp } from "./MacDesktop";
import type { Box, CameraBeat, TrackRun } from "./screen-camera";

/** The desktop a multi-app lesson plays on, in points: a 16-inch MacBook at 16:9 (the landscape output). */
export const APP_DESKTOP: DesktopDisplay = { width: 1728, height: 972 };

/** Height in points of an app window's title bar (MacDesktop's TitleBar). */
export const APP_TITLE_BAR = 32;

export type AppSegment = {
  id: string;
  from: number;
  to: number;
  viewport: [number, number];
  scale: number;
  window: "app" | "browser" | "none";
  appName: string;
  menus: string[];
  /** The browser bar's text. */
  address: string;
  /** The Dock icon's app name. */
  dock: string;
  enter: "dock" | "window" | "cut";
  /** public/-relative capture of the segment. */
  capture: string;
};

export type AppWindow = DesktopLayout & { bar: number };

/** Same app, same window: a later segment of an app already open replaces its window instead of opening another. */
export const appKey = (segment: Pick<AppSegment, "dock" | "appName">) =>
  (segment.dock || segment.appName).toLowerCase();

/** The browser bar's height for a page of this width (StageFrame's browser chrome). */
export const browserBarFor = (contentWidth: number) => Math.round(contentWidth * 0.036);

const CASCADE: [number, number][] = [
  [-34, -20],
  [0, 0],
  [34, 20],
];

/**
 * Each segment's window: its own size, centred in the room the menu bar and Dock leave, then cascaded by app (the
 * first app up and left, the next centred, the third down and right), kept inside the room.
 */
export const planAppWindows = (
  display: DesktopDisplay,
  segments: readonly Pick<AppSegment, "viewport" | "window" | "dock" | "appName">[],
  dock: "left" | "bottom" | "hidden",
): AppWindow[] => {
  const apps: string[] = [];
  return segments.map((segment) => {
    const key = appKey(segment);
    if (!apps.includes(key)) apps.push(key);
    const bar =
      segment.window === "app" ? APP_TITLE_BAR : segment.window === "browser" ? browserBarFor(segment.viewport[0]) : 0;
    const layout = desktopLayout(
      display,
      { kind: segment.window, content: { width: segment.viewport[0], height: segment.viewport[1] }, bar },
      dock,
    );
    const [cx, cy] = apps.length > 1 || segments.length > 1 ? CASCADE[apps.indexOf(key) % CASCADE.length]! : [0, 0];
    const left = dock === "left" ? 54 : 0;
    const bottom = dock === "bottom" ? 54 : 0;
    const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));
    const dx = clamp(cx, left + 8 - layout.frame.x, display.width - 8 - layout.frame.x - layout.frame.width);
    const dy = clamp(cy, 33 + 6 - layout.frame.y, display.height - bottom - 6 - layout.frame.y - layout.frame.height);
    return {
      frame: { ...layout.frame, x: layout.frame.x + dx, y: layout.frame.y + dy },
      content: { ...layout.content, x: layout.content.x + dx, y: layout.content.y + dy },
      fit: layout.fit,
      bar,
    };
  });
};

const point = (w: AppWindow, x: number, y: number): [number, number] => [
  w.content.x + x * w.fit,
  w.content.y + y * w.fit,
];
const box = (w: AppWindow, b: readonly number[]): Box => [
  w.content.x + b[0]! * w.fit,
  w.content.y + b[1]! * w.fit,
  b[2]! * w.fit,
  b[3]! * w.fit,
];

/** One captured pointer event, moved from its app's CSS pixels to desktop points. */
export const eventToDesktop = <E extends PointerEvent>(event: E, w: AppWindow): E => {
  const moved: E = { ...event };
  if (event.x !== undefined && event.y !== undefined) [moved.x, moved.y] = point(w, event.x, event.y);
  if (event.box) moved.box = box(w, event.box);
  if (event.around) moved.around = box(w, event.around);
  if (event.to) moved.to = point(w, event.to[0], event.to[1]);
  if (event.lines) moved.lines = event.lines.map((line) => box(w, line));
  return moved;
};

/**
 * The merged capture of a multi-app chapter in desktop points. Events carry their segment's id; a track belongs to the
 * segment `trackSegments` names, else the one its first run falls in.
 */
export const captureToDesktop = (
  capture: {
    events: readonly (PointerEvent & { segment?: string })[];
    tracks?: Record<string, readonly TrackRun[]>;
    trackSegments?: Record<string, string>;
  },
  segments: readonly Pick<AppSegment, "id" | "from" | "to">[],
  windows: readonly AppWindow[],
) => {
  const index = (id: string | undefined, frame: number) => {
    const byId = id === undefined ? -1 : segments.findIndex((s) => s.id === id);
    if (byId >= 0) return byId;
    const at = segments.findIndex((s) => frame >= s.from && frame < s.to);
    return at >= 0 ? at : segments.length - 1;
  };
  const events = capture.events.map((event) => eventToDesktop(event, windows[index(event.segment, event.frame)]!));
  const tracks = Object.fromEntries(
    Object.entries(capture.tracks ?? {}).map(([name, runs]) => {
      const w = windows[index(capture.trackSegments?.[name], runs[0]?.from ?? 0)]!;
      return [name, runs.map((run) => ({ from: run.from, box: run.box ? box(w, run.box) : null }))];
    }),
  );
  return { events, tracks };
};

/** Which Dock app stands for a segment's app: by name, case and spacing aside. */
export const dockIndex = (apps: readonly DockApp[], name: string) =>
  apps.findIndex((app) => app.name.toLowerCase() === name.toLowerCase());

/**
 * The pointer's clicks on the Dock that bring each segment's app forward (`enter: "dock"`), one frame before its
 * window opens, in desktop points. A segment whose app has no Dock icon comes forward without a click.
 */
export const dockClicks = (
  segments: readonly Pick<AppSegment, "from" | "dock" | "appName" | "enter">[],
  apps: readonly DockApp[],
  side: "left" | "bottom" | "hidden",
  display: DesktopDisplay,
): PointerEvent[] =>
  side === "hidden"
    ? []
    : segments.flatMap((segment, i) => {
        if (i === 0 || segment.enter !== "dock") return [];
        const at = dockIndex(apps, segment.dock || segment.appName);
        if (at < 0) return [];
        const icon = dockIconBox(side, display, apps.length, at);
        return [
          {
            frame: Math.max(0, segment.from - 1),
            action: "click",
            x: icon[0] + icon[2] / 2,
            y: icon[1] + icon[3] / 2,
            box: icon,
            cursor: "default",
          },
        ];
      });

export type WindowState = {
  index: number;
  /** 0 → 1 as the window opens; 1 once open. */
  open: number;
  /** In front: the app whose menus the menu bar shows. */
  active: boolean;
  /** The frame of its own capture to show (its last once its segment is over). */
  local: number;
};

/** The seconds a newly opened window takes to come forward. */
export const WINDOW_OPEN_SEC = 0.32;

/**
 * The windows on screen at a frame, back to front: every app opened so far (the latest segment of each), the active
 * one last. A segment of an app already open raises its window without the opening zoom.
 */
export const windowsAt = (
  frame: number,
  segments: readonly Pick<AppSegment, "from" | "to" | "dock" | "appName" | "enter">[],
  fps: number,
): WindowState[] => {
  const started = segments.map((s, i) => i === 0 || frame >= s.from);
  const shown = segments
    .map((segment, index) => ({ segment, index }))
    .filter(({ index }) => started[index])
    .filter(
      ({ segment, index }) =>
        !segments.some((later, j) => j > index && started[j] && appKey(later) === appKey(segment)),
    );
  const active = shown.at(-1)?.index ?? 0;
  return shown.map(({ segment, index }) => {
    const reopened = segments.some((earlier, j) => j < index && appKey(earlier) === appKey(segment));
    const animated = index > 0 && segment.enter !== "cut" && !reopened;
    const open = animated
      ? interpolate(frame, [segment.from, segment.from + Math.max(1, Math.round(WINDOW_OPEN_SEC * fps))], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.out(Easing.cubic),
        })
      : 1;
    return {
      index,
      open,
      active: index === active,
      local: Math.max(0, Math.min(frame, segment.to - 1) - segment.from),
    };
  });
};

/** The Dock with a dot under every app opened so far. */
export const runningDock = (
  apps: readonly DockApp[],
  segments: readonly Pick<AppSegment, "from" | "dock" | "appName">[],
  frame: number,
): DockApp[] =>
  apps.map((app) => ({
    ...app,
    running:
      Boolean(app.running) ||
      segments.some(
        (s, i) => (i === 0 || frame >= s.from) && (s.dock || s.appName).toLowerCase() === app.name.toLowerCase(),
      ),
  }));

/** Seconds the camera is wide before an app switch (the pointer's trip to the Dock) and after it (the window opens, the menu bar changes). */
export const SWITCH_WIDE_SEC = { before: 1.1, after: 1 } as const;

/**
 * The beats the camera plans with on a desktop of several apps: around every app switch the camera holds the whole
 * desktop, so the pointer's trip to the Dock, the window opening and the menu bar naming the new app are all in view.
 * A beat that overlaps that span keeps only its parts outside it; a close-up resumes after it.
 */
export const switchCameraBeats = <B extends CameraBeat>(
  beats: readonly B[],
  segments: readonly Pick<AppSegment, "from">[],
  fps: number,
): (B | CameraBeat)[] => {
  const spans = segments.slice(1).map((segment) => ({
    from: Math.max(0, segment.from - Math.round(SWITCH_WIDE_SEC.before * fps)),
    to: segment.from + Math.round(SWITCH_WIDE_SEC.after * fps),
  }));
  if (!spans.length) return [...beats];
  const out: (B | CameraBeat)[] = [];
  for (const beat of beats) {
    let pieces = [{ from: beat.from, to: beat.to }];
    for (const span of spans)
      pieces = pieces.flatMap((p) =>
        p.to <= span.from || p.from >= span.to
          ? [p]
          : [
              ...(p.from < span.from ? [{ from: p.from, to: span.from }] : []),
              ...(p.to > span.to ? [{ from: span.to, to: p.to }] : []),
            ],
      );
    for (const p of pieces) out.push({ ...beat, ...p });
  }
  for (const span of spans) out.push({ ...span, camera: "wide" });
  return out.sort((a, b) => a.from - b.from);
};
