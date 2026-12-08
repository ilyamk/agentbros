import type { CameraState } from "../../types";

/**
 * Pure geometry of the reframe family: where the picture shows inside an inset card and how to move it there so the
 * face stays in view and no edge of the picture shows. Node-importable; the tests run it on every frame.
 *
 * The timeline draws an inset (src/motion/fx-camera.ts `insetCss`) by scaling the whole frame uniformly by
 * `s = max(w, h)` to cover the card and centring it, so a card of any shape crops the picture and never squashes it.
 * The card therefore shows a window of the moved picture, centred on the frame's middle, `w / s` wide and `h / s` tall
 * (shares of the frame). The camera's own transform (`scale` about the origin, then `x`/`y`) moves the picture inside it.
 */

export type Inset = NonNullable<CameraState["inset"]>;

/** Ground colours that sit with the stock footage's warm beige (blazer, skin) and pale blue (window blinds). */
export const REFRAME_PALETTE = {
  /** Warm paper, the lightest ground; never pure white. */
  cream: "#f2eadb",
  /** The blazer's family, a shade lighter. */
  sand: "#dcc7a5",
  /** Deep camel for accents on a light ground. */
  camel: "#a87a4c",
  /** The blinds' pale blue. */
  mist: "#cdd8e0",
  /** A muted slate blue, mid-tone. */
  slate: "#5f7487",
  /** The deep ground for bold panels; light text on it. */
  navy: "#1c2634",
  /** Warm ink for text on light grounds. */
  ink: "#1b1712",
  /** One warm accent (a terracotta) that reads on navy, cream and the footage. */
  accent: "#d4572e",
} as const;

export const REFRAME_GROUNDS: readonly string[] = Object.values(REFRAME_PALETTE);

/** The vertical safe zone (src/lib/captions/readability.ts CAPTION_SAFE_ZONE.vertical) as shares of 1080×1920. */
export const SAFE = { left: 140 / 1080, right: 940 / 1080, top: 220 / 1920, bottom: 1520 / 1920 } as const;

/** The part of the moved picture an inset card shows: a window centred on the frame, in shares of the frame. */
export const insetWindow = (inset: Pick<Inset, "w" | "h">) => {
  const s = Math.max(inset.w, inset.h);
  const w = inset.w / s;
  const h = inset.h / s;
  return { left: 0.5 - w / 2, top: 0.5 - h / 2, w, h };
};

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Linear blend of two insets (geometry, radius and shadow); `t` may pass 1 slightly on a settling curve. */
export const mixInset = (from: Inset, to: Inset, t: number): Inset => ({
  x: from.x + (to.x - from.x) * t,
  y: from.y + (to.y - from.y) * t,
  w: from.w + (to.w - from.w) * t,
  h: from.h + (to.h - from.h) * t,
  radius: (from.radius ?? 0) + ((to.radius ?? 0) - (from.radius ?? 0)) * clamp(t, 0, 1),
  shadow: (from.shadow ?? 0) + ((to.shadow ?? 0) - (from.shadow ?? 0)) * clamp(t, 0, 1),
  ground: to.ground ?? from.ground,
});

export const FULL_FRAME: Inset = { x: 0, y: 0, w: 1, h: 1, radius: 0, shadow: 0 };

/**
 * The camera that frames the face inside an inset card: zoom `zoom` about the face, then the offset that puts the face
 * at `target` of the window (0.5 is its middle; 0.42 a little above, for headroom), clamped so the moved picture still
 * covers the whole window (no ground shows inside the card). `amount` (0–1) eases the offset in with the card.
 */
export const framePicture = (o: {
  inset: Pick<Inset, "w" | "h">;
  faceX: number;
  faceY: number;
  zoom: number;
  targetX?: number;
  targetY?: number;
  amount?: number;
}): CameraState => {
  const win = insetWindow(o.inset);
  const z = Math.max(1, o.zoom);
  const ox = clamp(o.faceX, 0.02, 0.98);
  const oy = clamp(o.faceY, 0.02, 0.98);
  const a = clamp(o.amount ?? 1, 0, 1);
  // A picture point p lands on o + (p − o)·z + d; the face (p = o) lands on o + d. The picture spans
  // [o(1 − z) + d, o + (1 − o)z + d] on each axis, which must contain the window.
  const axis = (origin: number, low: number, size: number, target: number) => {
    const want = low + target * size - origin;
    const min = low + size - origin - (1 - origin) * z;
    const max = low - origin * (1 - z);
    return clamp(want, Math.min(min, max), Math.max(min, max));
  };
  const dx = axis(ox, win.left, win.w, o.targetX ?? 0.5);
  const dy = axis(oy, win.top, win.h, o.targetY ?? 0.45);
  return { scale: Math.exp(Math.log(z) * a), x: dx * a, y: dy * a, originX: ox, originY: oy };
};

/** Where a picture point lands under a camera state (no roll), in shares of the frame. */
export const movedPoint = (state: CameraState, point: { x: number; y: number }) => {
  const ox = state.originX ?? 0.5;
  const oy = state.originY ?? 0.5;
  return { x: ox + (point.x - ox) * state.scale + state.x, y: oy + (point.y - oy) * state.scale + state.y };
};

/** Where a picture point shows on the output frame through a camera state and its inset, in shares of the frame. */
export const shownPoint = (state: CameraState, point: { x: number; y: number }) => {
  const moved = movedPoint(state, point);
  if (!state.inset) return moved;
  const win = insetWindow(state.inset);
  return {
    x: state.inset.x + ((moved.x - win.left) / win.w) * state.inset.w,
    y: state.inset.y + ((moved.y - win.top) / win.h) * state.inset.h,
  };
};

/** Whether the moved picture covers the card's window on both axes (no ground inside the card). */
export const pictureCoversWindow = (state: CameraState, epsilon = 1e-9) => {
  if (!state.inset) return true;
  const win = insetWindow(state.inset);
  const topLeft = movedPoint(state, { x: 0, y: 0 });
  const bottomRight = movedPoint(state, { x: 1, y: 1 });
  return (
    topLeft.x <= win.left + epsilon &&
    topLeft.y <= win.top + epsilon &&
    bottomRight.x >= win.left + win.w - epsilon &&
    bottomRight.y >= win.top + win.h - epsilon
  );
};

/** A box (shares of a 1080×1920 frame) for the safe-zone and face checks. */
export type Box = { x: number; y: number; w: number; h: number };

export const insideSafe = (box: Box, epsilon = 1e-9) =>
  box.x >= SAFE.left - epsilon &&
  box.x + box.w <= SAFE.right + epsilon &&
  box.y >= SAFE.top - epsilon &&
  box.y + box.h <= SAFE.bottom + epsilon;

/** The part of a 0–1 block timeline after `from`, `frames` long, as 0–1. */
export const phase = (frame: number, from: number, frames: number) =>
  frames <= 0 ? (frame >= from ? 1 : 0) : clamp((frame - from) / frames, 0, 1);
