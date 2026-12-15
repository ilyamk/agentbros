import type { RegionKeyframe } from "../../camera-math";
import { curves, type Curve } from "../../timing";

/**
 * A screen recording's camera, pure: each beat's camera mode, its tracked focus
 * box and the boxes of what it clicks become RegionCamera keys over the stage, plus the windows in which a loupe or a
 * highlight shows. The zoom is capped by the capture's own pixels, so the screen is never shown above 1:1 source
 * pixels.
 *
 * Direction (`auto` beats): a beat that clicks, types or focuses something is shown up close; a beat that only explains
 * and lasts long enough returns to the whole screen; anything else keeps the framing. Two close-ups of neighbouring
 * places pan instead of pulling out and back in, and no move starts sooner than `minHold` after the last one ended.
 */

export type Box = [number, number, number, number];
export type TrackRun = { from: number; box: Box | null };

export type CameraMode = "auto" | "wide" | "zoom" | "follow" | "loupe" | "keep";

export type CameraBeat = {
  from: number;
  to: number;
  camera: CameraMode;
  focus?: string;
  pad?: number;
  highlight?: boolean;
  /** Actions the beat shows (clicks, hovers, typing, states); 0: it only explains. */
  acts?: number;
};

/**
 * The events the camera reads from a capture: where the pointer acted, with the element's box and, when the capture
 * found one, the panel around it (a card or dialog), which a close-up frames whole so no line is cut mid-word.
 */
export type CameraEvent = { frame: number; action: string; x?: number; y?: number; box?: Box; around?: Box };

/** Where the captured viewport sits on the stage: its top-left, its scale (stage px per CSS px) and size. */
export type ScreenPlacement = { x: number; y: number; scale: number; width?: number; height?: number };

export type CameraStyleName = "focused" | "smooth" | "snappy" | "spring" | "cinematic" | "instant";

/** A small damped spring that lands with about 6% give and rests by t = 1. */
export const springCurve: Curve = (t) => (1 - Math.exp(-7 * t) * Math.cos(8 * t)) / (1 - Math.exp(-7) * Math.cos(8));

type Move = { curve: Curve; sec: number };
/** Each style's zoom-in, zoom-out and pan curve and duration. Out is always the gentler of in and out. */
export const CAMERA_STYLES: Record<CameraStyleName, { in: Move; out: Move; pan: Move }> = {
  focused: {
    in: { curve: curves.expoOut, sec: 0.75 },
    out: { curve: curves.drift, sec: 0.9 },
    pan: { curve: curves.drift, sec: 0.7 },
  },
  smooth: {
    in: { curve: curves.drift, sec: 1.1 },
    out: { curve: curves.drift, sec: 1.2 },
    pan: { curve: curves.drift, sec: 1 },
  },
  snappy: {
    in: { curve: curves.inOut, sec: 0.42 },
    out: { curve: curves.inOut, sec: 0.5 },
    pan: { curve: curves.inOut, sec: 0.4 },
  },
  spring: {
    in: { curve: springCurve, sec: 0.95 },
    out: { curve: curves.drift, sec: 1 },
    pan: { curve: springCurve, sec: 0.85 },
  },
  cinematic: {
    in: { curve: curves.anticipation, sec: 1.15 },
    out: { curve: curves.drift, sec: 1.35 },
    pan: { curve: curves.drift, sec: 1.1 },
  },
  instant: {
    in: { curve: curves.linear, sec: 0 },
    out: { curve: curves.linear, sec: 0 },
    pan: { curve: curves.linear, sec: 0 },
  },
};

export type ScreenCameraOptions = {
  stage: { width: number; height: number };
  placement: ScreenPlacement;
  /** Capture viewport width in CSS pixels and the capture's device scale factor. */
  viewportWidth: number;
  captureScale: number;
  fps?: number;
  style?: CameraStyleName;
  /** Seconds every move takes; overrides the style's own. */
  moveSec?: number | null;
  /** Frames every move takes (older form of moveSec). */
  moveFrames?: number;
  /** Share of the deepest zoom the capture's pixels allow. */
  depth?: number;
  /** Frames a move starts before its beat. */
  leadFrames?: number;
  /** Default room around a focus box, as a fraction of its size. */
  pad?: number;
  /** An `auto` beat that only explains and lasts this long goes wide. */
  wideAfterSec?: number;
  /** Shortest time between the end of one move and the start of the next. */
  minHoldSec?: number;
};

/**
 * The deepest zoom with no upscaling: at zoom z the screen is shown placement.scale · z stage px per CSS px, and the
 * capture holds captureScale px per CSS px.
 */
export const zoomMax = (options: Pick<ScreenCameraOptions, "placement" | "captureScale">) =>
  Math.max(1, options.captureScale / options.placement.scale);

/** The box a tracked element has on a frame, or null. */
export const boxAt = (runs: readonly TrackRun[] | undefined, frame: number): Box | null => {
  if (!runs?.length) return null;
  let box: Box | null = null;
  for (const run of runs) {
    if (run.from > frame) break;
    box = run.box;
  }
  return box;
};

/** The first frame in [from, to) on which the element is visible, with its box. */
export const firstVisible = (runs: readonly TrackRun[] | undefined, from: number, to: number) => {
  if (!runs?.length) return undefined;
  const at = boxAt(runs, from);
  if (at) return { frame: from, box: at };
  const run = runs.find((r) => r.from > from && r.from < to && r.box);
  return run ? { frame: run.from, box: run.box! } : undefined;
};

/** The smallest box holding all of these. */
export const unionBox = (boxes: readonly Box[]): Box | undefined => {
  if (!boxes.length) return undefined;
  const x0 = Math.min(...boxes.map((b) => b[0]));
  const y0 = Math.min(...boxes.map((b) => b[1]));
  const x1 = Math.max(...boxes.map((b) => b[0] + b[2]));
  const y1 = Math.max(...boxes.map((b) => b[1] + b[3]));
  return [x0, y0, x1 - x0, y1 - y0];
};

type Region = { x: number; y: number; width: number };

/**
 * A region that frames a CSS-pixel box on the stage, padded, at the stage's aspect, capped by the capture's pixels. It
 * stays on the screen when it fits there (a close-up never shows the wallpaper beside the window), else on the stage.
 */
export const regionFor = (box: Box, pad: number, options: ScreenCameraOptions, width?: number): Region => {
  const { stage, placement } = options;
  const aspect = stage.height / stage.width;
  const bw = box[2] * placement.scale * (1 + 2 * pad);
  const bh = box[3] * placement.scale * (1 + 2 * pad);
  const cx = placement.x + (box[0] + box[2] / 2) * placement.scale;
  const cy = placement.y + (box[1] + box[3] / 2) * placement.scale;
  const deepest = 1 + (zoomMax(options) - 1) * (options.depth ?? 1);
  const w = width ?? Math.min(stage.width, Math.max(bw, bh / aspect, stage.width / deepest));
  const h = w * aspect;
  const screen = {
    x: placement.x,
    y: placement.y,
    width: placement.width ?? options.viewportWidth * placement.scale,
    height: placement.height ?? Infinity,
  };
  const keep = (centre: number, size: number, lo: number, span: number, outer: number) =>
    size <= span
      ? Math.min(Math.max(centre - size / 2, lo), lo + span - size)
      : Math.min(Math.max(centre - size / 2, 0), outer - size);
  return {
    x: keep(cx, w, screen.x, screen.width, stage.width),
    y: keep(cy, h, screen.y, screen.height, stage.height),
    width: w,
  };
};

/** Two framings close enough that moving between them would only jiggle the picture. */
const same = (a: Region, b: Region) =>
  Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.width - b.width) < 1;

export type ScreenCameraPlan = {
  keys: RegionKeyframe[];
  /** The mode each beat resolved to (auto decided). */
  modes: Exclude<CameraMode, "auto">[];
  /** Frames a loupe is over an object (its box in CSS pixels of the capture); it ends when the object leaves the screen. */
  loupes: { from: number; to: number; box: Box; focus?: string }[];
  /** Frames a focus is highlighted (everything else dimmed). */
  highlights: { from: number; to: number; focus: string }[];
  /** Frames a camera move starts, for sound. */
  moves: { frame: number; direction: "in" | "out" | "pan" }[];
  warnings: string[];
};

const ACTED = ["click", "hover", "focus", "drag", "select", "follow"];

export const screenCameraKeys = (
  beats: readonly CameraBeat[],
  tracks: Record<string, readonly TrackRun[]> | undefined,
  options: ScreenCameraOptions,
  events: readonly CameraEvent[] = [],
): ScreenCameraPlan => {
  const fps = options.fps ?? 30;
  const style = CAMERA_STYLES[options.style ?? "focused"];
  const frames = (move: Move) => {
    const sec = options.moveSec ?? (options.moveFrames !== undefined ? options.moveFrames / fps : move.sec);
    return Math.max(1, Math.round(sec * fps));
  };
  const lead = options.leadFrames ?? Math.round(fps / 5);
  const minHold = Math.round((options.minHoldSec ?? 0.8) * fps);
  const wideAfter = Math.round((options.wideAfterSec ?? 3.5) * fps);
  const pad = (beat: CameraBeat) => beat.pad ?? options.pad ?? 0.12;
  const wide = { x: 0, y: 0, width: options.stage.width };
  const keys: RegionKeyframe[] = [{ at: 0, ...wide }];
  const plan: ScreenCameraPlan = { keys, modes: [], loupes: [], highlights: [], moves: [], warnings: [] };
  let current: Region = wide;
  let lastEnd = -Infinity;

  /** What a beat shows: its tracked focus, else the elements its own clicks and hovers landed on. */
  const subject = (beat: CameraBeat): { frame: number; box: Box } | undefined => {
    if (beat.focus) return firstVisible(tracks?.[beat.focus], beat.from, beat.to);
    const acted = events.filter(
      (e) => e.box && e.frame >= beat.from - lead && e.frame < beat.to && ACTED.includes(e.action),
    );
    const box = unionBox(acted.map((e) => e.around ?? e.box!));
    return box ? { frame: Math.max(beat.from, acted[0]!.frame - 2 * lead), box } : undefined;
  };

  const moveTo = (target: Region, at: number, until: number, kind?: "pan") => {
    if (same(target, current)) return false;
    const direction =
      kind ?? (target.width < current.width - 1 ? "in" : target.width > current.width + 1 ? "out" : "pan");
    const move = direction === "in" ? style.in : direction === "out" ? style.out : style.pan;
    // Never pump: the next move waits for the last one to have rested a moment, unless that leaves no beat to show.
    const begin = Math.max(at, lastEnd + minHold, keys.at(-1)!.at + 1);
    if (begin >= until - 1) return false;
    const length = frames(move);
    keys.push({ at: begin, ...current }, { at: begin + length, ...target, curve: move.curve });
    plan.moves.push({ frame: begin, direction });
    current = target;
    lastEnd = begin + length;
    return true;
  };

  for (const beat of beats) {
    let mode: Exclude<CameraMode, "auto">;
    if (beat.camera !== "auto") mode = beat.camera;
    else if (beat.focus || (beat.acts ?? 0) > 0) mode = subject(beat) ? "zoom" : "keep";
    else mode = beat.to - beat.from >= wideAfter ? "wide" : "keep";
    plan.modes.push(mode);
    if (beat.highlight && beat.focus) plan.highlights.push({ from: beat.from, to: beat.to, focus: beat.focus });
    const start = Math.max(0, beat.from - lead);

    if (mode === "keep") continue;
    if (mode === "wide") {
      if (!moveTo(wide, start, beat.to) && !same(wide, current))
        plan.warnings.push(`beat at frame ${beat.from}: too short to move the camera after the last move`);
      continue;
    }
    const seen = subject(beat);
    if (!seen) {
      plan.warnings.push(`beat at frame ${beat.from}: its focus is never visible; the camera keeps its framing`);
      continue;
    }
    if (mode === "loupe") {
      // The loupe is the close-up: the screen goes whole, the lens holds the object.
      moveTo(wide, start, beat.to);
      // It opens while the camera is still pulling out: waiting for the move would cost a second of reading.
      const from = Math.max(seen.frame, lastEnd > beat.from ? Math.round(beat.from + (lastEnd - beat.from) * 0.4) : 0);
      const gone = beat.focus
        ? (tracks?.[beat.focus] ?? []).find((run) => run.from > from && run.from < beat.to && !run.box)?.from
        : undefined;
      const to = gone ?? beat.to;
      if (to - from < fps * 0.8)
        plan.warnings.push(`beat at frame ${beat.from}: the loupe's object is on screen too briefly to read`);
      plan.loupes.push({ from, to, box: seen.box, ...(beat.focus ? { focus: beat.focus } : {}) });
      continue;
    }
    // A focus that appears during the beat (a dialog opening) is framed once it is there.
    const target = regionFor(seen.box, pad(beat), options);
    if (!moveTo(target, Math.max(start, seen.frame), beat.to) && !same(target, current))
      plan.warnings.push(`beat at frame ${beat.from}: too short to move the camera after the last move`);

    // Follow keeps the depth and pans to each place the pointer acts on later in the beat.
    if (mode === "follow")
      for (const e of events) {
        if (!e.box || e.frame <= lastEnd || e.frame >= beat.to || !ACTED.includes(e.action)) continue;
        moveTo(
          regionFor(e.around ?? e.box, pad(beat), options, current.width),
          e.frame - frames(style.pan),
          beat.to,
          "pan",
        );
      }
  }
  return plan;
};
