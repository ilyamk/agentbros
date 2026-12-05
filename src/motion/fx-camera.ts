import { shake } from "./camera-math";
import { hitDecay } from "./kinetic-math";
import { intentCurves, progress } from "./timing";
import type { CameraState } from "./library/types";

/**
 * Reel FX camera math: pure functions of the frame that move the picture of a user's footage. Zoom is tracked in log
 * space, so a punch from 1 to 1.2 and one from 1.2 to 1.44 read at the same speed, and moves compose by adding logs.
 */

export type PunchOptions = {
  /** Scale at the hold. */
  scale: number;
  /** Frames to reach it (the hit lands at the end). */
  attackFrames: number;
  holdFrames: number;
  /** Frames back to 1; 0 cuts back on the last frame. */
  releaseFrames: number;
};

/** Log zoom of a punch-in: overshoots once on the way in (`intentCurves.punch`), holds, glides back. */
export const punchLogAt = (frame: number, o: PunchOptions): number => {
  const target = Math.log(o.scale);
  if (frame < 0) return 0;
  if (frame < o.attackFrames) return target * progress(frame, 0, o.attackFrames, intentCurves.punch);
  const releaseAt = o.attackFrames + o.holdFrames;
  if (frame < releaseAt) return target;
  if (o.releaseFrames === 0 || frame >= releaseAt + o.releaseFrames) return 0;
  return target * (1 - progress(frame, releaseAt, o.releaseFrames, intentCurves.glide));
};

export const punchAt = (frame: number, o: PunchOptions): number => Math.exp(punchLogAt(frame, o));

/** Motion blur (px at 1080 wide) from the zoom's speed, as SnapZoom does: brief on the hit, none on the hold. */
export const zoomBlur = (logAt: (frame: number) => number, frame: number, width = 1080, max = 12): number => {
  const speed = Math.abs(Math.exp(logAt(frame + 0.5)) - Math.exp(logAt(frame - 0.5))) * width * 0.5;
  const blur = Math.min(speed * 0.04, max);
  return blur > 0.4 ? blur : 0;
};

/** A slow push: log zoom from `from` to `to` over the duration on the glide curve. */
export const slowPushAt = (frame: number, o: { from: number; to: number; durationInFrames: number }): number =>
  Math.exp(
    Math.log(o.from) +
      (Math.log(o.to) - Math.log(o.from)) * progress(frame, 0, Math.max(1, o.durationInFrames), intentCurves.glide),
  );

export type ShakeHitOptions = { seed: string; amplitudePx: number; frames: number; frequency: number; rollDeg: number };

/**
 * A hit's camera kick: seeded handheld offset scaled by a quadratic decay from frame 0, plus the zoom that keeps the
 * frame's edges out of view while it moves.
 */
export const shakeHitAt = (frame: number, o: ShakeHitOptions): CameraState => {
  const decay = hitDecay(frame, 0, o.frames);
  if (decay === 0) return { scale: 1, x: 0, y: 0 };
  const offset = shake(frame, {
    seed: o.seed,
    amplitude: o.amplitudePx,
    frequency: o.frequency,
    rollAmplitude: o.rollDeg,
  });
  return {
    scale: 1 + (2.2 * o.amplitudePx * decay) / 1080,
    x: (offset.x * decay) / 1080,
    y: (offset.y * decay) / 1920,
    rotate: offset.roll * decay,
  };
};

/** A camera state with every field set; `filter` is "" for none, `inset` and `freeze` stay optional. */
export type CombinedCamera = Required<Omit<CameraState, "inset" | "freeze">> & Pick<CameraState, "inset" | "freeze">;

export const IDENTITY_CAMERA: CombinedCamera = {
  scale: 1,
  x: 0,
  y: 0,
  rotate: 0,
  blur: 0,
  originX: 0.5,
  originY: 0.5,
  filter: "",
};

/**
 * Composes the camera moves active on one frame: scales multiply (logs add), offsets and roll add, blur is the
 * strongest, and the zoom origin is the average of the moves' origins weighted by how much each zooms. Filters chain in
 * order, the smallest inset wins, and the earliest freeze holds (a freeze is already an output frame here).
 */
export const combineCameras = (states: readonly CameraState[]): CombinedCamera => {
  if (!states.length) return IDENTITY_CAMERA;
  let log = 0;
  let weight = 0;
  let ox = 0;
  let oy = 0;
  const out = { ...IDENTITY_CAMERA };
  for (const state of states) {
    const l = Math.log(Math.max(state.scale, 1e-6));
    log += l;
    const w = Math.abs(l);
    if (w > 0 && (state.originX !== undefined || state.originY !== undefined)) {
      weight += w;
      ox += w * (state.originX ?? 0.5);
      oy += w * (state.originY ?? 0.5);
    }
    out.x += state.x;
    out.y += state.y;
    out.rotate += state.rotate ?? 0;
    out.blur = Math.max(out.blur, state.blur ?? 0);
    if (state.filter) out.filter = out.filter ? `${out.filter} ${state.filter}` : state.filter;
    if (state.inset && (!out.inset || state.inset.w * state.inset.h < out.inset.w * out.inset.h))
      out.inset = state.inset;
    if (state.freeze !== undefined && (out.freeze === undefined || state.freeze < out.freeze))
      out.freeze = state.freeze;
  }
  out.scale = Math.exp(log);
  if (weight > 0) {
    out.originX = ox / weight;
    out.originY = oy / weight;
  }
  return out;
};

/** The CSS of a camera state on a frame of `width`×`height` (the inset is drawn by `insetCss` around it). */
export const cameraCss = (state: CombinedCamera, width: number, height: number) => {
  const filter = [state.filter, state.blur > 0 ? `blur(${state.blur}px)` : ""].filter(Boolean).join(" ");
  return {
    transform: `translate(${state.x * width}px, ${state.y * height}px) rotate(${state.rotate}deg) scale(${state.scale})`,
    transformOrigin: `${state.originX * 100}% ${state.originY * 100}%`,
    ...(filter ? { filter } : {}),
  };
};

/**
 * The inset's two boxes: the card (position, rounded clip, shadow) and the picture inside it, scaled uniformly to cover
 * the card and centred, so a card of another shape crops the picture instead of squashing it.
 */
export const insetCss = (inset: NonNullable<CameraState["inset"]>, width: number, height: number) => {
  const scale = Math.max(inset.w, inset.h);
  const cardW = inset.w * width;
  const cardH = inset.h * height;
  return {
    card: {
      position: "absolute" as const,
      left: inset.x * width,
      top: inset.y * height,
      width: cardW,
      height: cardH,
      overflow: "hidden" as const,
      borderRadius: (inset.radius ?? 0) * (width / 1080),
      ...(inset.rotate ? { transform: `rotate(${inset.rotate}deg)`, transformOrigin: "50% 50%" } : {}),
      ...(inset.shadow
        ? { boxShadow: `0 ${30 * (width / 1080)}px ${90 * (width / 1080)}px rgba(0,0,0,${inset.shadow})` }
        : {}),
    },
    picture: {
      position: "absolute" as const,
      width,
      height,
      left: (cardW - width * scale) / 2,
      top: (cardH - height * scale) / 2,
      transform: `scale(${scale})`,
      transformOrigin: "0 0",
    },
  };
};

/**
 * Where a picture point shows on the output through a combined camera (roll ignored), in shares of the frame, with the
 * picture's scale there and whether the point is on screen (inside the inset card, when there is one).
 */
export const shownOnOutput = (state: CombinedCamera, point: { x: number; y: number }) => {
  const moved = {
    x: state.originX + (point.x - state.originX) * state.scale + state.x,
    y: state.originY + (point.y - state.originY) * state.scale + state.y,
  };
  if (!state.inset) {
    const visible = moved.x >= 0 && moved.x <= 1 && moved.y >= 0 && moved.y <= 1;
    return { ...moved, scale: state.scale, visible };
  }
  const { inset } = state;
  const s = Math.max(inset.w, inset.h);
  const left = 0.5 - inset.w / s / 2;
  const top = 0.5 - inset.h / s / 2;
  const x = inset.x + (moved.x - left) * s;
  const y = inset.y + (moved.y - top) * s;
  const visible = x >= inset.x && x <= inset.x + inset.w && y >= inset.y && y <= inset.y + inset.h;
  return { x, y, scale: state.scale * s, visible };
};
