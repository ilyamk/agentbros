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

export const IDENTITY_CAMERA: Required<CameraState> = {
  scale: 1,
  x: 0,
  y: 0,
  rotate: 0,
  blur: 0,
  originX: 0.5,
  originY: 0.5,
};

/**
 * Composes the camera moves active on one frame: scales multiply (logs add), offsets and roll add, blur is the
 * strongest, and the zoom origin is the average of the moves' origins weighted by how much each zooms.
 */
export const combineCameras = (states: readonly CameraState[]): Required<CameraState> => {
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
  }
  out.scale = Math.exp(log);
  if (weight > 0) {
    out.originX = ox / weight;
    out.originY = oy / weight;
  }
  return out;
};

/** The CSS of a camera state on a frame of `width`×`height`. */
export const cameraCss = (state: Required<CameraState>, width: number, height: number) => ({
  transform: `translate(${state.x * width}px, ${state.y * height}px) rotate(${state.rotate}deg) scale(${state.scale})`,
  transformOrigin: `${state.originX * 100}% ${state.originY * 100}%`,
  ...(state.blur > 0 ? { filter: `blur(${state.blur}px)` } : {}),
});
