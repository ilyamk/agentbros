import { random } from "remotion";

/**
 * A humanlike pointer path, as a pure function of the frame. Waypoints come from a capture's pointer
 * events, so the drawn cursor arrives exactly where and when the real one did. The motor-control models behind it:
 * - travel time by Fitts's law, from distance and the target's size;
 * - each stroke's speed is a sigma-lognormal (Plamondon's kinematic theory): a fast start, the peak at about 40% of
 *   the stroke, a long slow landing, never the symmetric ease of an animation;
 * - an aimed move is a primary stroke that lands a little off, short more often than long, and then one or two
 *   overlapping corrective strokes (Meyer's optimised submovements); easy targets need none;
 * - the path bows as the hand turns about the wrist: most on horizontal travel, upwards, nearly straight on vertical;
 * - while the hand moves it trembles by a fraction of a pixel at 8-12 Hz; a resting mouse only drifts;
 * - a press goes down, is held 70-120 ms and ends on the click's frame, when the product reacts;
 * - drags hold the press along their way; `follow` reads along the lines of a text;
 * - the shape follows the CSS cursor recorded under the pointer, and the pointer hides while text is typed.
 * Coordinates are the capture viewport's CSS pixels.
 */

export type PointerEvent = {
  frame: number;
  action: string;
  x?: number;
  y?: number;
  box?: [number, number, number, number];
  around?: [number, number, number, number];
  cursor?: string;
  text?: string;
  /** Drag, select and follow: the last frame of the scripted travel. */
  until?: number;
  /** Drag and select: where the button is released. */
  to?: [number, number];
  /** Follow: the boxes of the text's lines, top to bottom. */
  lines?: [number, number, number, number][];
};

export type CursorShape = "arrow" | "pointer" | "text";

export type CursorState = { x: number; y: number; shape: CursorShape; press: number; visible: boolean };

export type CursorPathOptions = {
  fps: number;
  /** Viewport in CSS pixels: the long-move threshold and the start point depend on it. */
  viewport: [number, number];
  seed?: number;
  /** Where the pointer rests before the first move, as fractions of the viewport. */
  start?: [number, number];
  /** Fitts's law constants in seconds: T = a + b · log2(D / W + 1). */
  fitts?: { a: number; b: number };
  /** Clamp of the travel time in seconds. */
  travel?: readonly [number, number];
  /** Drift amplitude at rest, CSS pixels. */
  idle?: number;
  /** Multiplier of the travel's sideways bow (0: straight lines). */
  arc?: number;
  /** Most corrective strokes after the primary one, 0 to 2. */
  corrections?: 0 | 1 | 2;
  /** Tremor amplitude while moving, CSS pixels. */
  tremor?: number;
};

/** Travel presets: how a hand of this temperament moves the pointer. */
export const CURSOR_MOTION = {
  smooth: { fitts: { a: 0.18, b: 0.11 }, travel: [0.25, 0.9], arc: 1, corrections: 2, tremor: 0.3, idle: 1.2 },
  medium: { fitts: { a: 0.13, b: 0.08 }, travel: [0.18, 0.6], arc: 0.7, corrections: 2, tremor: 0.3, idle: 0.9 },
  rapid: { fitts: { a: 0.08, b: 0.06 }, travel: [0.12, 0.38], arc: 0.4, corrections: 1, tremor: 0.35, idle: 0.6 },
  none: { fitts: { a: 0.05, b: 0.03 }, travel: [0.08, 0.2], arc: 0, corrections: 0, tremor: 0, idle: 0 },
} as const satisfies Record<string, Partial<CursorPathOptions>>;
export type CursorMotion = keyof typeof CURSOR_MOTION;

type Move = {
  from: { x: number; y: number };
  to: { x: number; y: number };
  start: number;
  end: number;
  arc: number;
  /** The primary stroke, then the corrections: spans of the move's time and displacements that add up to it. */
  strokes: Stroke[];
  shape: CursorShape;
};

type Stroke = { from: number; to: number; dx: number; dy: number };
type Point = { x: number; y: number };

export const shapeOf = (cursor: string | undefined): CursorShape =>
  cursor === "pointer" ? "pointer" : cursor === "text" || cursor === "vertical-text" ? "text" : "arrow";

const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1);

/** Error function (Abramowitz and Stegun 7.1.26, error below 1.5e-7). */
const erf = (x: number) => {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const tail =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x < 0 ? tail - 1 : 1 - tail;
};

/** Spread and log-time delay that put the peak of speed at 40% of the stroke and 99% of the way at its end. */
const SIGMA = 0.343;
const MU = -2.33 * SIGMA;
const lognormal = (t: number) => (t <= 0 ? 0 : (1 + erf((Math.log(t) - MU) / (SIGMA * Math.SQRT2))) / 2);
const FULL = lognormal(1);

/** Share of a stroke covered at time `t` (both 0 to 1), its speed a sigma-lognormal. */
export const sigmaLognormal = (t: number) => lognormal(clamp01(t)) / FULL;

/** Where a drag is at share `t` of its time: a straight, careful pull. The capture and the drawing share it. */
export const dragPoint = (from: Point, to: Point, t: number): Point => {
  const s = sigmaLognormal(t);
  return { x: from.x + (to.x - from.x) * s, y: from.y + (to.y - from.y) * s };
};

/** Share of a line's reading time spent going back to the start of the next one. */
const RETURN = 0.18;

/**
 * Where a pointer that follows reading is at share `t` of its time: along each line at an even pace, just under the
 * words, then quickly back to the start of the next. Long lines take longer. Shared with the capture.
 */
export const followPoint = (lines: readonly (readonly [number, number, number, number])[], t: number): Point => {
  const total = lines.reduce((sum, line) => sum + line[2], 0) || 1;
  const at = clamp01(t) * total;
  let done = 0;
  for (const [i, line] of lines.entries()) {
    const last = i === lines.length - 1;
    const y = line[1] + line[3] * 0.82;
    if (at <= done + line[2] || last) {
      const u = clamp01((at - done) / (line[2] || 1));
      const next = lines[i + 1];
      if (next && u > 1 - RETURN) {
        const s = sigmaLognormal((u - (1 - RETURN)) / RETURN);
        const x = line[0] + line[2];
        return { x: x + (next[0] - x) * s, y: y + (next[1] + next[3] * 0.82 - y) * s };
      }
      return { x: line[0] + line[2] * (next ? u / (1 - RETURN) : u), y };
    }
    done += line[2];
  }
  return { x: 0, y: 0 };
};

/** A move's strokes: how many and how far off the first lands depends on how hard the target is to hit. */
const planStrokes = (dx: number, dy: number, width: number, most: number, key: string): Stroke[] => {
  const distance = Math.hypot(dx, dy);
  const difficulty = Math.log2(distance / Math.max(width, 8) + 1);
  const corrections = Math.min(most, difficulty < 1.5 ? 0 : difficulty < 3.5 ? 1 : 2);
  if (!corrections) return [{ from: 0, to: 1, dx, dy }];
  // Seven in ten primary strokes fall short (3-9%), the rest pass the target (1.5-4%); at most 60 px either way.
  const short = random(`${key}-short`) < 0.7;
  const size = random(`${key}-error`);
  const along = Math.min(60, distance * (short ? 0.03 + 0.06 * size : 0.015 + 0.025 * size)) * (short ? -1 : 1);
  const aside = Math.min(20, distance * 0.012) * (random(`${key}-aside`) * 2 - 1);
  const ux = dx / distance;
  const uy = dy / distance;
  const first = { dx: dx + ux * along - uy * aside, dy: dy + uy * along + ux * aside };
  const rest = { dx: dx - first.dx, dy: dy - first.dy };
  if (corrections === 1)
    return [
      { from: 0, to: 0.8, ...first },
      { from: 0.66, to: 1, ...rest },
    ];
  const share = 0.75 + 0.15 * random(`${key}-second`);
  return [
    { from: 0, to: 0.74, ...first },
    { from: 0.6, to: 0.9, dx: rest.dx * share, dy: rest.dy * share },
    { from: 0.8, to: 1, dx: rest.dx * (1 - share), dy: rest.dy * (1 - share) },
  ];
};

/** Travel frames by Fitts's law, clamped. */
export const fittsFrames = (distance: number, width: number, options: CursorPathOptions) => {
  const { a, b } = options.fitts ?? { a: 0.18, b: 0.11 };
  const [min, max] = options.travel ?? [0.25, 0.9];
  const seconds = a + b * Math.log2(distance / Math.max(width, 8) + 1);
  return Math.round(Math.min(Math.max(seconds, min), max) * options.fps);
};

export type CursorPath = { at: (frame: number) => CursorState; moves: readonly Move[] };

const SCRIPTED = ["drag", "select", "follow"];

export const cursorPath = (events: readonly PointerEvent[], options: CursorPathOptions): CursorPath => {
  const seed = options.seed ?? 1;
  const { fps } = options;
  const [vw, vh] = options.viewport;
  const start = options.start ?? [0.56, 0.62];
  const idle = options.idle ?? 1.2;
  const tremor = options.tremor ?? 0.3;
  const pointer = events
    .filter(
      (e) =>
        (e.action === "hover" || e.action === "click" || SCRIPTED.includes(e.action)) &&
        e.x !== undefined &&
        e.y !== undefined,
    )
    .sort((a, b) => a.frame - b.frame);

  const moves: Move[] = [];
  /** Travel the capture itself made, frame by frame: drags, selections, reading along. */
  const scripted: { start: number; end: number; press: boolean; at: (t: number) => Point; shape: CursorShape }[] = [];
  const presses: { down: number; up: number }[] = [];
  let here: Point = { x: vw * start[0], y: vh * start[1] };
  let free = 0;
  pointer.forEach((event, i) => {
    const to = { x: event.x!, y: event.y! };
    const dx = to.x - here.x;
    const dy = to.y - here.y;
    const distance = Math.hypot(dx, dy);
    const shape = shapeOf(event.cursor);
    if (distance < 0.5) {
      // Same spot (a click after its hover): no travel; the shape may still change.
      if (moves.length) moves[moves.length - 1]!.shape = shape;
      free = Math.max(free, event.frame);
    } else {
      const width = event.box ? Math.min(event.box[2], event.box[3]) : 24;
      const begin = Math.max(free + 1, event.frame - fittsFrames(distance, width, options));
      const end = Math.max(event.frame, begin + 1);
      const key = `cursor-${seed}-${i}`;
      const vary = 0.7 + 0.6 * random(`${key}-arc`);
      const side = random(`${key}-side`) < 0.5 ? -1 : 1;
      moves.push({
        from: here,
        to,
        start: begin,
        end,
        // About the wrist: up to 6% of a horizontal move, always upwards; a vertical one strays 1% to either side.
        arc: (options.arc ?? 1) * vary * (-0.045 * dx + 0.01 * side * Math.abs(dy)),
        strokes: planStrokes(dx, dy, width, options.corrections ?? 2, key),
        shape,
      });
      here = to;
      free = end;
    }
    if (event.action === "click") {
      // The button is held before the click's frame, but never before the pointer is there.
      const held = Math.round((0.07 + 0.05 * random(`cursor-press-${seed}-${i}`)) * fps);
      presses.push({ down: Math.max(moves.at(-1)?.end ?? 0, event.frame - held), up: event.frame });
    }
    if (SCRIPTED.includes(event.action) && event.until !== undefined && event.until > event.frame) {
      const { lines, to: drop } = event;
      const at =
        event.action === "follow" && lines?.length
          ? (t: number) => followPoint(lines, t)
          : drop
            ? (t: number) => dragPoint(to, { x: drop[0], y: drop[1] }, t)
            : undefined;
      if (!at) return;
      const press = event.action !== "follow";
      scripted.push({ start: event.frame, end: event.until, press, at, shape });
      if (press) presses.push({ down: event.frame, up: event.until });
      here = at(1);
      free = event.until;
    }
  });

  // Typing hides the pointer from the first character until the next move starts.
  const typing: [number, number][] = [];
  const chars = events.filter((e) => e.action === "char").map((e) => e.frame);
  for (const first of chars) {
    if (typing.some(([from, to]) => first >= from && first <= to)) continue;
    const resume = moves.find((m) => m.start > first)?.start ?? Number.POSITIVE_INFINITY;
    typing.push([first, resume]);
  }

  const phase = random(`cursor-drift-${seed}`) * Math.PI * 2;
  const drift = (frame: number): Point => {
    const t = (frame / fps) * 30;
    return {
      x: idle * (Math.sin(t / 37 + phase) * 0.7 + Math.sin(t / 13 + phase * 2) * 0.3),
      y: idle * (Math.cos(t / 41 + phase) * 0.7 + Math.sin(t / 17 + phase * 3) * 0.3),
    };
  };
  const tremble = (frame: number): Point => {
    const t = (frame / fps) * Math.PI * 2;
    return {
      x: tremor * (0.6 * Math.sin(8.6 * t + phase) + 0.4 * Math.sin(11.3 * t + phase * 2)),
      y: tremor * (0.6 * Math.sin(9.4 * t + phase * 3) + 0.4 * Math.sin(11.9 * t + phase)),
    };
  };

  const down = 0.034 * fps;
  const up = 0.07 * fps;
  const pressAt = (frame: number) =>
    presses.reduce((depth, p) => {
      const off = frame < p.down ? (p.down - frame) / down : frame > p.up ? (frame - p.up) / up : 0;
      return Math.max(depth, 1 - off);
    }, 0);

  const at = (frame: number): CursorState => {
    const press = pressAt(frame);
    const visible = !typing.some(([from, to]) => frame >= from && frame < to);
    const way = scripted.find((s) => frame >= s.start && frame <= s.end);
    if (way) return { ...way.at((frame - way.start) / (way.end - way.start)), shape: way.shape, press, visible };
    const current = moves.findIndex((m) => frame >= m.start && frame < m.end);
    if (current >= 0) {
      const m = moves[current]!;
      const t = (frame - m.start) / (m.end - m.start);
      const length = Math.hypot(m.to.x - m.from.x, m.to.y - m.from.y) || 1;
      const primary = sigmaLognormal(t / m.strokes[0]!.to);
      const bow = 4 * primary * (1 - primary) * m.arc;
      const shake = tremble(frame);
      const hand = Math.sin(Math.PI * t);
      let x = m.from.x - ((m.to.y - m.from.y) / length) * bow + shake.x * hand;
      let y = m.from.y + ((m.to.x - m.from.x) / length) * bow + shake.y * hand;
      for (const stroke of m.strokes) {
        const s = sigmaLognormal((t - stroke.from) / (stroke.to - stroke.from));
        x += stroke.dx * s;
        y += stroke.dy * s;
      }
      // The shape changes as the pointer reaches the control, not when it leaves.
      return { x, y, shape: t > 0.85 ? m.shape : (moves[current - 1]?.shape ?? "arrow"), press, visible };
    }
    const move = [...moves].reverse().find((m) => m.end <= frame);
    const done = [...scripted].reverse().find((s) => s.end <= frame);
    const last = done && (!move || done.end >= move.end) ? { to: done.at(1), end: done.end, shape: done.shape } : move;
    const rest = last ? last.to : { x: vw * start[0], y: vh * start[1] };
    // Drift only away from presses and arrivals, so a click lands exactly on its point.
    const k = fps / 30;
    const since = (last ? frame - last.end : frame) / k;
    const next = Math.min(
      ...moves.filter((m) => m.start > frame).map((m) => m.start),
      ...scripted.filter((s) => s.start > frame).map((s) => s.start),
    );
    const settled = presses.reduce(
      (w, p) => Math.min(w, (frame < p.down ? p.down - frame : Math.max(0, frame - p.up)) / k / 6),
      1,
    );
    const weight = Math.min(settled, since / 12, (next - frame) / k / 6, 1);
    const drifted = drift(frame);
    return {
      x: rest.x + drifted.x * weight,
      y: rest.y + drifted.y * weight,
      shape: last?.shape ?? "arrow",
      press,
      visible,
    };
  };

  return { at, moves };
};
