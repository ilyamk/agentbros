import { random } from "remotion";
import { z } from "zod";
import { intentCurves, progress, stagger, type Curve } from "../../../timing";

/**
 * Shared pure numbers of the Reel FX "behind-arrays" family: tiles, cards, avatars and phones that sit on the
 * `behind-subject` layer, so the speaker's head and shoulders stay in front and the items pass behind them. No JSX and
 * no browser: tests import this file directly. Every value is a function of the frame and the props (randomness only
 * through `random(seed)`).
 *
 * Geometry is in output pixels of a 1080×1920 frame. Each block takes the face centre (`anchorX`, `anchorY`, filled by
 * the fx compiler from the `face` anchor) and the face width (`faceWidth`, px), and derives the head from them with the
 * subject track's head model (src/lib/subject/track.ts FACE_GEOMETRY: the face box is 1.2 times as tall as wide, the
 * skull top 0.3 face heights above it, shoulders half a face height under the chin). The compiler also fills
 * `headRise`, the face engine's own rise from the face's centre to the skull top (Apple Vision boxes the forehead, so
 * its skull top is nearer), which wins over the model's.
 */

export const FRAME = { width: 1080, height: 1920 } as const;
/** The organic vertical safe zone (src/lib/captions/readability.ts CAPTION_SAFE_ZONE.vertical), in px. */
export const SAFE = { left: 140, top: 220, right: 940, bottom: 1520 } as const;
/** At most this many labelled items in one array: more do not read in the second the block holds. */
export const MAX_ITEMS = 8;

/** Flat icons a tile may carry (lucide-static, ISC), drawn in the tile's ink on its colour field. */
export const ICON_KEYS = [
  "none",
  "rocket",
  "camera",
  "video",
  "mic",
  "heart",
  "star",
  "zap",
  "globe",
  "mail",
  "calendar",
  "book",
  "coffee",
  "bag",
  "game",
  "palette",
  "code",
  "pin",
  "bulb",
  "target",
  "users",
  "sparkles",
  "briefcase",
  "dumbbell",
  "pencil",
] as const;
export type IconKey = (typeof ICON_KEYS)[number];

/**
 * One tile: a short English label and a flat icon on a colour field (no brands, no photos of people), or `src`: an image
 * the plan supplies (the product's real mark or a screenshot: a public/ path drawn through staticFile, or a data: URL)
 * drawn on the field instead of the icon.
 */
export const arrayItemSchema = z.object({
  label: z.string().min(1).max(14),
  icon: z.enum(ICON_KEYS).default("none"),
  color: z.string().default("#4f8cff"),
  src: z.string().min(1).optional(),
});
export type ArrayItem = z.infer<typeof arrayItemSchema>;
export const arrayItemsSchema = (min: number, fallback: ArrayItem[]) =>
  z.array(arrayItemSchema).min(min).max(MAX_ITEMS).default(fallback);

/** A muted, footage-friendly palette for colour fields (no pure white, nothing neon). */
export const PALETTE = ["#ff7a59", "#4f8cff", "#a46bff", "#2fbf71", "#ffb020", "#ff5c8a", "#22b8cf", "#8c9eff"];

export const SAMPLE_ITEMS: ArrayItem[] = [
  { label: "Video", icon: "video", color: "#ff7a59" },
  { label: "Photos", icon: "camera", color: "#4f8cff" },
  { label: "Podcast", icon: "mic", color: "#a46bff" },
  { label: "Shop", icon: "bag", color: "#2fbf71" },
  { label: "Games", icon: "game", color: "#ffb020" },
  { label: "Mail", icon: "mail", color: "#ff5c8a" },
];

/** Tile colours: `dark` is a smoked card with light ink (reads on bright walls), `light` a warm paper card. */
export const TONES = {
  dark: { card: "rgba(22, 23, 28, 0.9)", ink: "#f4f1ea", edge: "rgba(255,255,255,0.14)", iconInk: "#fbf8f2" },
  light: { card: "rgba(243, 239, 230, 0.94)", ink: "#1b1c20", edge: "rgba(0,0,0,0.08)", iconInk: "#fbf8f2" },
} as const;
export const toneSchema = z.enum(["dark", "light"]).default("dark");

/* ------------------------------------------------------------------ the head ---------------------------------- */

export type Head = {
  /** Face centre and size, px. */
  cx: number;
  cy: number;
  w: number;
  h: number;
  /** Top of the skull, the chin and the shoulder line, px. */
  top: number;
  chin: number;
  shoulders: number;
  /** Half the head's width (hair included), px. */
  half: number;
};

export const headOf = (p: { anchorX: number; anchorY: number; faceWidth: number; headRise?: number }): Head => {
  const h = p.faceWidth * 1.2;
  return {
    cx: p.anchorX,
    cy: p.anchorY,
    w: p.faceWidth,
    h,
    top: p.anchorY - (p.headRise ?? h * 0.8),
    chin: p.anchorY + h * 0.5,
    shoulders: p.anchorY + h,
    half: p.faceWidth * 0.58,
  };
};

export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * Where an array may place its items. `safe` keeps them inside the organic safe zone. `frame` lets them use the full
 * frame width (24 px from each edge) between the safe zone's top and bottom: on a close-up the head leaves about
 * 150 px of safe width each side, and the upper sides of a vertical frame carry no platform interface (the action rail
 * sits below the middle), so items there read. Items past the safe zone are declared `intendedOverflow`.
 */
export const boundsSchema = z.enum(["safe", "frame"]).default("safe");
export type Bounds = { left: number; top: number; right: number; bottom: number };
export const FRAME_BOUNDS: Bounds = { left: 24, top: SAFE.top, right: FRAME.width - 24, bottom: SAFE.bottom };
export const boundsOf = (bounds: "safe" | "frame"): Bounds => (bounds === "frame" ? FRAME_BOUNDS : SAFE);
/** Whether a centred rectangle (px) reaches past the safe zone: the item bleeds by design. */
export const pastSafe = (x: number, y: number, w: number, h: number) =>
  x - w / 2 < SAFE.left - 0.5 ||
  x + w / 2 > SAFE.right + 0.5 ||
  y - h / 2 < SAFE.top - 0.5 ||
  y + h / 2 > SAFE.bottom + 0.5;

/** Room from `x` to the nearer side of the safe zone, px. */
export const roomX = (x: number) => Math.max(0, Math.min(x - SAFE.left, SAFE.right - x));

/* ------------------------------------------------------------------ timing ------------------------------------ */

/** Shared timing props: frames of each item's entrance, of the hold after the last lands, of each item's exit. */
export const timingSchema = {
  inFrames: z.number().int().min(4).max(30),
  /** Frames between neighbouring items' entrances (the stagger). */
  gapFrames: z.number().int().min(1).max(20),
  holdFrames: z.number().int().min(0).max(450),
  exitFrames: z.number().int().min(0).max(24),
};

/**
 * Start frames of `count` items: `gap` apart in `order` (index order by default), each nudged by a seeded fraction of
 * a frame (rounded), so no two items ever move in lockstep.
 */
export const staggerStarts = (count: number, gap: number, seed: string, order: "index" | "seeded" = "index") => {
  const base =
    order === "seeded"
      ? stagger(count, { kind: "seeded", step: gap, seed })
      : stagger(count, { kind: "index", step: gap });
  return base.map((start, index) => Math.max(0, Math.round(start + (random(`${seed}-nudge-${index}`) - 0.5) * 0.9)));
};

/** Exit starts: a short reverse stagger (last in leaves first) at half the entrance gap. */
export const exitStarts = (count: number, exitAt: number, gap: number) =>
  Array.from({ length: count }, (_, index) => exitAt + Math.round((count - 1 - index) * Math.max(1, gap / 2)));

/** An item's life at `frame`: entrance progress (curve `enter`), exit progress (`snap`), opacity. */
export const lifeAt = (
  frame: number,
  start: number,
  inFrames: number,
  exitStart: number,
  exitFrames: number,
  enter: Curve = intentCurves.settle,
) => {
  const raw = progress(frame, start, inFrames, "linear");
  const enterP = progress(frame, start, inFrames, enter);
  const exitP = exitFrames > 0 ? progress(frame, exitStart, exitFrames, intentCurves.snap) : frame >= exitStart ? 1 : 0;
  const opacity = Math.min(1, raw / 0.35) * (1 - exitP);
  return { raw, enter: enterP, exit: exitP, opacity };
};

/** A slow seeded bob (sine of the frame), px, so a holding array still lives; each item has its own phase. */
export const floatOffset = (frame: number, seed: string, index: number, amplitude: number, periodFrames = 70) =>
  amplitude * Math.sin(2 * Math.PI * (frame / periodFrames + random(`${seed}-float-${index}`)));

/** Box of a set of centred rectangles, as shares of the 1080×1920 frame. */
export const boxOfRects = (rects: readonly { x: number; y: number; w: number; h: number }[]) => {
  const left = Math.min(...rects.map((r) => r.x - r.w / 2));
  const right = Math.max(...rects.map((r) => r.x + r.w / 2));
  const top = Math.min(...rects.map((r) => r.y - r.h / 2));
  const bottom = Math.max(...rects.map((r) => r.y + r.h / 2));
  return {
    x: left / FRAME.width,
    y: top / FRAME.height,
    w: (right - left) / FRAME.width,
    h: (bottom - top) / FRAME.height,
  };
};

/**
 * Poses of `count` items fanned on an arc around (`cx`, `cy`): angles spread evenly over `spread` degrees about the
 * vertical (0 straight up, negative to the left), each centre `radius` px out, turned by `turn` times its angle. Each
 * centre is then held inside the safe zone for an item of `w`×`h` px, so a big face never pushes cards off the frame.
 */
export const arcPoses = (
  count: number,
  o: {
    cx: number;
    cy: number;
    radius: number;
    spread: number;
    turn: number;
    w: number;
    h: number;
    /** Vertical radius as a share of `radius` (1 a circle; less flattens the arc into the room beside the head). */
    squash?: number;
    bounds?: Bounds;
    /**
     * The skull's top and half width, px. When the room above it holds less than 0.6 of an item (a close-up), the
     * arc splits to both sides of the head with the nearest items centred on the hair's edge, so none hides whole
     * behind the crown.
     */
    crown?: { top: number; half: number };
  },
) => {
  const b = o.bounds ?? SAFE;
  const hidden = o.crown !== undefined && o.crown.top - b.top < o.h * 0.6;
  const angles = Array.from({ length: count }, (_, index) =>
    count === 1 ? 0 : -o.spread / 2 + (index * o.spread) / (count - 1),
  );
  if (hidden && count > 1) {
    // The turn that puts the nearest items' centres on the hair's edge: their inner half still tucks behind the head,
    // their outer half shows. Capped inside the spread.
    const reach = Math.min(1, o.crown!.half / Math.max(1, o.radius));
    const gap = Math.min((Math.asin(reach) * 180) / Math.PI, o.spread / 2 - 1);
    const left = Math.ceil(count / 2);
    const right = count - left;
    const side = (k: number, m: number) =>
      m === 1 ? (gap + o.spread / 2) / 2 : gap + (k * (o.spread / 2 - gap)) / (m - 1);
    for (let k = 0; k < left; k += 1) angles[k] = -side(left - 1 - k, left);
    for (let k = 0; k < right; k += 1) angles[left + k] = side(k, right);
  }
  return angles.map((angle) => {
    const rad = (angle * Math.PI) / 180;
    const rotate = angle * o.turn;
    // Half-extent of the turned item, for the clamp.
    const r = (Math.abs(rotate) * Math.PI) / 180;
    const hx = (o.w * Math.cos(r) + o.h * Math.sin(r)) / 2;
    const hy = (o.w * Math.sin(r) + o.h * Math.cos(r)) / 2;
    return {
      angle,
      rotate,
      x: clamp(o.cx + o.radius * Math.sin(rad), b.left + hx, b.right - hx),
      y: clamp(o.cy - o.radius * (o.squash ?? 1) * Math.cos(rad), b.top + hy, b.bottom - hy),
      hx,
      hy,
    };
  });
};

/** Landing frames of `count` items: the given ticks (sorted, at least `min`), continued `gap` apart past the last. */
export const landFrames = (count: number, ticks: readonly number[], first: number, gap: number) => {
  const sorted = [...ticks].map((tick) => Math.max(first, Math.round(tick))).sort((a, b) => a - b);
  return Array.from({ length: count }, (_, index) => {
    if (index < sorted.length) return sorted[index]!;
    const from = sorted.length ? sorted[sorted.length - 1]! : first - gap;
    return from + (index - sorted.length + 1) * gap;
  });
};
