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
  /**
   * The screen on the stage, in stage pixels, when no framing may ever show the stage around it (a desktop that
   * does not fill a vertical or square frame). The widest framing is then the largest crop of the screen at the
   * stage's aspect, centred on the action, not the whole stage.
   */
  bounds?: { x: number; y: number; width: number; height: number };
  /**
   * Stage pixels at the top of `bounds` (a menu bar) that a framing shows whole or not at all: one as wide as the
   * screen starts at its top, any narrower one starts below the bar.
   */
  topInset?: number;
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

export type Region = { x: number; y: number; width: number };

/**
 * The widest framing in `bounds`, in stage pixels: the whole screen when it is as wide as the stage's aspect allows,
 * else the largest crop of it at the stage's aspect that leaves the top inset out.
 */
export const widestWidth = (options: Pick<ScreenCameraOptions, "stage" | "bounds" | "topInset">) => {
  const { stage, bounds } = options;
  if (!bounds) return stage.width;
  const aspect = stage.height / stage.width;
  const whole = Math.min(stage.width, bounds.width);
  if (whole * aspect <= bounds.height + 0.5) return whole;
  return Math.min(whole, (bounds.height - (options.topInset ?? 0)) / aspect);
};

/**
 * A framing of `width` stage pixels centred as near (cx, cy) as `bounds` allows: never past the screen's edges, and
 * below the top inset unless it shows the screen's whole width.
 */
export const placeInBounds = (
  cx: number,
  cy: number,
  width: number,
  options: Pick<ScreenCameraOptions, "stage" | "bounds" | "topInset">,
): Region => {
  const { stage } = options;
  const b = options.bounds ?? { x: 0, y: 0, width: stage.width, height: stage.height };
  const w = Math.min(width, widestWidth(options));
  const h = (w * stage.height) / stage.width;
  const top = w >= b.width - 0.5 ? b.y : b.y + (options.topInset ?? 0);
  const keep = (centre: number, size: number, lo: number, hi: number) =>
    hi < lo ? (lo + hi) / 2 : Math.min(Math.max(centre - size / 2, lo), hi);
  return { x: keep(cx, w, b.x, b.x + b.width - w), y: keep(cy, h, top, b.y + b.height - h), width: w };
};

/**
 * A region that frames a CSS-pixel box on the stage, padded, at the stage's aspect, capped by the capture's pixels. It
 * stays on the screen when it fits there (a close-up never shows the wallpaper beside the window), else on the stage.
 * With `bounds` it always stays on the screen, at most as wide as its widest crop, even past the capture's pixels.
 */
export const regionFor = (box: Box, pad: number, options: ScreenCameraOptions, width?: number): Region => {
  const { stage, placement } = options;
  const aspect = stage.height / stage.width;
  const bw = box[2] * placement.scale * (1 + 2 * pad);
  const bh = box[3] * placement.scale * (1 + 2 * pad);
  const cx = placement.x + (box[0] + box[2] / 2) * placement.scale;
  const cy = placement.y + (box[1] + box[3] / 2) * placement.scale;
  const deepest = 1 + (zoomMax(options) - 1) * (options.depth ?? 1);
  if (options.bounds) return placeInBounds(cx, cy, width ?? Math.max(bw, bh / aspect, stage.width / deepest), options);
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

/** The quickest pan a crop makes to catch the pointer acting outside it. */
const URGENT_FRAMES = 10;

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
  const { stage, placement, bounds } = options;
  const widest = widestWidth(options);
  // A screen that does not fill the stage's aspect (a desktop in a vertical frame): the widest framing is a crop of
  // it, so it follows the action instead of resting on the middle.
  const cropped = Boolean(bounds) && widest < bounds!.width - 0.5;
  const toStage = (x: number, y: number): [number, number] => [
    placement.x + x * placement.scale,
    placement.y + y * placement.scale,
  ];
  const middle = (b: Box) => toStage(b[0] + b[2] / 2, b[1] + b[3] / 2);
  const centreOf = (r: Region): [number, number] => [
    r.x + r.width / 2,
    r.y + (r.width * stage.height) / stage.width / 2,
  ];
  /** Where the pointer was last seen at or before a frame, on the stage. */
  const pointerAt = (frame: number) => {
    const seen = events.filter((e) => e.frame <= frame && e.x !== undefined && e.y !== undefined).at(-1);
    return seen ? toStage(seen.x!, seen.y!) : undefined;
  };
  const wideAt = (point: [number, number] | undefined): Region =>
    bounds
      ? placeInBounds(...(point ?? [bounds.x + bounds.width / 2, bounds.y + bounds.height / 2]), widest, options)
      : { x: 0, y: 0, width: stage.width };
  const firstPointer = events.find((e) => e.x !== undefined && e.y !== undefined);
  const wide = wideAt(firstPointer ? toStage(firstPointer.x!, firstPointer.y!) : undefined);
  const keys: RegionKeyframe[] = [{ at: 0, ...wide }];
  const plan: ScreenCameraPlan = { keys, modes: [], loupes: [], highlights: [], moves: [], warnings: [] };
  if (bounds && stage.width / widest > zoomMax(options) + 0.01)
    plan.warnings.push("the screen's widest crop shows the capture above its own pixels");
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

  /** `by`: the frame the pointer acts outside a crop; the pan skips the rest and shortens to arrive by then. */
  const moveTo = (target: Region, at: number, until: number, kind?: "pan", by?: number) => {
    if (same(target, current)) return false;
    const direction =
      kind ?? (target.width < current.width - 1 ? "in" : target.width > current.width + 1 ? "out" : "pan");
    const move = direction === "in" ? style.in : direction === "out" ? style.out : style.pan;
    // Never pump: the next move waits for the last one to have rested a moment, unless that leaves no beat to show.
    const begin = Math.max(at, by === undefined ? lastEnd + minHold : lastEnd, keys.at(-1)!.at + 1);
    if (begin >= until - 1) return false;
    const length = by === undefined ? frames(move) : Math.min(frames(move), Math.max(URGENT_FRAMES, by - begin));
    keys.push({ at: begin, ...current }, { at: begin + length, ...target, curve: move.curve });
    plan.moves.push({ frame: begin, direction });
    current = target;
    lastEnd = begin + length;
    return true;
  };

  /** Pans at one depth to each place the pointer acts on later in the beat (only those outside the framing). */
  const followActs = (beat: CameraBeat, width: number, outsideOnly = false) => {
    // A crop stays on each act until it has landed before leaving for the next.
    let held = -Infinity;
    for (const e of events) {
      if (!e.box || e.frame >= beat.to || !ACTED.includes(e.action)) continue;
      // A crop checks every act of the beat against where the camera is going, even one during a move.
      if (cropped ? e.frame < beat.from - lead : e.frame <= lastEnd) continue;
      if (outsideOnly || cropped) {
        const [x, y] = toStage(e.box[0], e.box[1]);
        const [x1, y1] = toStage(e.box[0] + e.box[2], e.box[1] + e.box[3]);
        const h = (current.width * stage.height) / stage.width;
        if (x >= current.x && y >= current.y && x1 <= current.x + current.width && y1 <= current.y + h) {
          held = e.frame;
          continue;
        }
      }
      // A crop frames the acted element itself when its panel is wider than the crop (centring the panel could leave
      // the element out).
      const around = e.around && (!cropped || e.around[2] * placement.scale <= width) ? e.around : e.box;
      const target = regionFor(around, pad(beat), options, width);
      if (!cropped) {
        moveTo(target, e.frame - frames(style.pan), beat.to, "pan");
        continue;
      }
      if (moveTo(target, Math.max(e.frame - frames(style.pan), held + 1), beat.to, "pan", e.frame)) held = e.frame;
    }
  };

  for (const beat of beats) {
    let mode: Exclude<CameraMode, "auto">;
    if (beat.camera !== "auto") mode = beat.camera;
    else if (beat.focus || (beat.acts ?? 0) > 0) mode = subject(beat) ? "zoom" : "keep";
    else mode = beat.to - beat.from >= wideAfter ? "wide" : "keep";
    // A crop is already a close-up: a loupe over it would hang off its edges, so the crop frames the object instead.
    if (cropped && mode === "loupe") mode = "zoom";
    plan.modes.push(mode);
    if (beat.highlight && beat.focus) plan.highlights.push({ from: beat.from, to: beat.to, focus: beat.focus });
    const start = Math.max(0, beat.from - lead);

    if (mode === "keep") {
      // A crop keeps its framing too, but never loses the pointer: it pans to what is acted on outside it.
      if (cropped) followActs(beat, current.width, true);
      continue;
    }
    if (mode === "wide") {
      // A crop pulls back as far as the screen allows, onto where the beat acts first, then follows it.
      const acted = cropped
        ? events.find((e) => e.box && e.frame >= start && e.frame < beat.to && ACTED.includes(e.action))
        : undefined;
      const focus = cropped && beat.focus ? firstVisible(tracks?.[beat.focus], beat.from, beat.to) : undefined;
      const target = wideAt(
        acted ? middle(acted.box!) : focus ? middle(focus.box) : (pointerAt(beat.from) ?? centreOf(current)),
      );
      if (!moveTo(target, start, beat.to) && !same(target, current))
        plan.warnings.push(`beat at frame ${beat.from}: too short to move the camera after the last move`);
      if (cropped) followActs(beat, widest);
      continue;
    }
    const seen = subject(beat);
    if (!seen) {
      plan.warnings.push(`beat at frame ${beat.from}: its focus is never visible; the camera keeps its framing`);
      continue;
    }
    if (mode === "loupe") {
      // The loupe is the close-up: the screen goes whole (a crop: as whole as it can, on the object), the lens holds it.
      moveTo(wideAt(middle(seen.box)), start, beat.to);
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
    // A crop narrower than the subject (a whole card) frames what the beat acts on instead, act by act.
    const acts = events.some((e) => e.box && e.frame >= start && e.frame < beat.to && ACTED.includes(e.action));
    const target = regionFor(seen.box, pad(beat), options);
    const wider = cropped && acts && seen.box[2] * placement.scale > widest;
    if (!wider && !moveTo(target, Math.max(start, seen.frame), beat.to) && !same(target, current))
      plan.warnings.push(`beat at frame ${beat.from}: too short to move the camera after the last move`);

    // Follow keeps the depth and pans to each place the pointer acts on later in the beat.
    if (mode === "follow") followActs(beat, current.width);
    // A crop never loses the pointer: it pans to what is acted on outside the close-up.
    else if (cropped) followActs(beat, current.width, true);
  }
  return plan;
};
