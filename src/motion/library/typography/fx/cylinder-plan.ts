/**
 * Pure numbers of `type-cylinder-lines`: where the drum stands at a frame, each line's angle on it, how much a line
 * dims and blurs by its angle, and the cue frames. No React, so node tests import it directly.
 */

/** The STATE ease of `typography/Stage.tsx`, as a plain function: bezier(0.65, 0, 0.35, 1). */
export const bezier = (x1: number, y1: number, x2: number, y2: number) => {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number): number => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = sx(t) - x;
      const d = dx(t);
      if (Math.abs(err) < 1e-6 || Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    return sy(Math.min(1, Math.max(0, t)));
  };
};

export const stateEase = bezier(0.65, 0, 0.35, 1);
export const arriveEase = bezier(0.16, 1, 0.3, 1);

export type DrumTiming = {
  /** Number of lines on the drum. */
  count: number;
  startFrame: number;
  /** Frames the drum takes to come in and land on line 0. */
  enterFrames: number;
  turnFrames: number;
  holdFrames: number;
  /** "land": ends on the last line; "loop": keeps turning, wrapping back to the first line. */
  mode: "land" | "loop";
  /** Loop mode: how many turns it makes before the block ends. */
  loopTurns: number;
  /** Frames the final line holds still (land) or the last loop line holds. */
  endHold: number;
};

/** How many turns the drum makes after it lands on line 0. */
export const drumTurns = (t: DrumTiming): number => (t.mode === "land" ? Math.max(0, t.count - 1) : t.loopTurns);

/** Frame each turn lands (the line reaches the front); index 0 is the entry landing on line 0. */
export const drumLandFrames = (t: DrumTiming): number[] => {
  const frames = [t.startFrame + t.enterFrames];
  for (let i = 0; i < drumTurns(t); i++)
    frames.push(frames[0]! + t.holdFrames + i * (t.holdFrames + t.turnFrames) + t.turnFrames);
  return frames;
};

/** Total length of the block for the timing. */
export const drumDuration = (t: DrumTiming): number => drumLandFrames(t).at(-1)! + t.endHold;

/** Entry distance in lines: the drum comes in turning this far before landing on line 0. */
export const DRUM_ENTRY_LINES = 1.4;

/**
 * Drum position at a frame, in lines: 0 when line 0 is at the front, 1 when line 1 is. It does not wrap; a loop just
 * keeps counting, and the line at position k is `lines[k mod count]`.
 */
export const drumPosition = (frame: number, t: DrumTiming): number => {
  const lands = drumLandFrames(t);
  const first = lands[0]!;
  if (frame <= t.startFrame) return -DRUM_ENTRY_LINES;
  if (frame < first) return -DRUM_ENTRY_LINES * (1 - arriveEase((frame - t.startFrame) / Math.max(1, t.enterFrames)));
  for (let i = 1; i < lands.length; i++) {
    const land = lands[i]!;
    const from = land - t.turnFrames;
    if (frame < from) return i - 1;
    if (frame < land) return i - 1 + stateEase((frame - from) / t.turnFrames);
  }
  return lands.length - 1;
};

/** Entry opacity of the whole drum (0 to 1). */
export const drumEntryOpacity = (frame: number, t: DrumTiming): number =>
  Math.min(1, Math.max(0, (frame - t.startFrame) / Math.max(1, t.enterFrames * 0.6)));

/** The line whose turn the drum is nearest, as an index into `lines`. */
export const frontLine = (position: number, count: number): number =>
  (((Math.round(position) % count) + count) % count) as number;

/**
 * Angle in degrees of slot `k` on the drum at a position: 0 at the front, negative below (the next lines wait under
 * the front and rise into it), positive above.
 */
export const slotAngle = (k: number, position: number, stepDeg: number): number => (position - k) * stepDeg;

/** Slots worth drawing at a position: within ±`visibleDeg` of the front; land mode keeps to the real lines. */
export const visibleSlots = (
  position: number,
  stepDeg: number,
  count: number,
  mode: "land" | "loop",
  visibleDeg = 84,
): number[] => {
  const reach = Math.floor(visibleDeg / stepDeg) + 1;
  const centre = Math.round(position);
  const slots: number[] = [];
  for (let k = centre - reach; k <= centre + reach; k++) {
    if (mode === "land" && (k < 0 || k >= count)) continue;
    if (Math.abs(slotAngle(k, position, stepDeg)) < visibleDeg) slots.push(k);
  }
  return slots;
};

/** Index into `lines` for a slot (loop mode wraps). */
export const slotLine = (k: number, count: number): number => ((k % count) + count) % count;

/** Opacity and blur of a line by its angle: full and sharp at the front, falling off as cos. */
export const slotLook = (angleDeg: number, floor: number, maxBlur: number): { opacity: number; blur: number } => {
  const c = Math.max(0, Math.cos((angleDeg * Math.PI) / 180));
  const falloff = c ** 5;
  const blur = maxBlur * (1 - c ** 1.5);
  return { opacity: floor + (1 - floor) * falloff, blur: blur < 0.15 ? 0 : blur };
};

/** Drum radius for a line pitch and step, so neighbouring lines sit one pitch apart on the face. */
export const drumRadius = (pitch: number, stepDeg: number): number => pitch / (2 * Math.tan((stepDeg * Math.PI) / 360));

/** Turn cue frames: one `click` per turn landing, then `reveal` (land: the last landing; loop: the first). */
export const drumCueFrames = (t: DrumTiming): { ticks: number[]; reveal: number } => {
  const lands = drumLandFrames(t);
  return { ticks: lands.slice(1), reveal: t.mode === "land" ? lands.at(-1)! : lands[0]! };
};
