import { Easing } from "remotion";
import type { CameraState } from "../../types";

/**
 * Pure geometry of the camera family: how much a picture rotated about a zoom origin must be scaled so its edges never
 * show, and where a point of the picture lands under a camera state. Node-importable; tests use it on every frame.
 */

/** The frames a camera block may play on: vertical, square and landscape, in output pixels. */
export const CAMERA_FRAMES = [
  { width: 1080, height: 1920 },
  { width: 1080, height: 1080 },
  { width: 1920, height: 1080 },
] as const;

const clampOrigin = (value: number) => Math.min(0.98, Math.max(0.02, value));

/**
 * The smallest scale (at least 1) at which the picture, rotated by `deg` (CSS, clockwise) and scaled about the origin
 * (shares of the frame), then moved by `x`/`y` (shares), still covers every corner of a `width`×`height` frame. The CSS
 * transform is `translate(t) rotate(θ) scale(s)` about the origin o: a picture point p lands on o + t + R(θ)·s·(p − o).
 */
export const coverScaleFor = (
  deg: number,
  originX: number,
  originY: number,
  width: number,
  height: number,
  x = 0,
  y = 0,
): number => {
  const ox = clampOrigin(originX) * width;
  const oy = clampOrigin(originY) * height;
  const theta = (deg * Math.PI) / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  let need = 1;
  for (const [cx, cy] of [
    [0, 0],
    [width, 0],
    [0, height],
    [width, height],
  ] as const) {
    const dx = cx - ox - x * width;
    const dy = cy - oy - y * height;
    // The inverse rotation, R(−θ), of the corner relative to the origin: the picture point it shows, times s.
    const vx = cos * dx + sin * dy;
    const vy = -sin * dx + cos * dy;
    if (vx < 0) need = Math.max(need, -vx / ox);
    if (vx > 0) need = Math.max(need, vx / (width - ox));
    if (vy < 0) need = Math.max(need, -vy / oy);
    if (vy > 0) need = Math.max(need, vy / (height - oy));
  }
  return need;
};

/** `coverScaleFor` over every format a camera block plays on, so the same props are safe in each. */
export const coverScale = (deg: number, originX: number, originY: number, x = 0, y = 0): number =>
  Math.max(...CAMERA_FRAMES.map((frame) => coverScaleFor(deg, originX, originY, frame.width, frame.height, x, y)));

/** Where a picture point (shares of the frame) lands under a camera state on a `width`×`height` frame, in shares. */
export const projectPoint = (
  state: CameraState,
  point: { x: number; y: number },
  width = 1080,
  height = 1920,
): { x: number; y: number } => {
  const ox = (state.originX ?? 0.5) * width;
  const oy = (state.originY ?? 0.5) * height;
  const theta = ((state.rotate ?? 0) * Math.PI) / 180;
  const dx = (point.x * width - ox) * state.scale;
  const dy = (point.y * height - oy) * state.scale;
  return {
    x: (ox + state.x * width + Math.cos(theta) * dx - Math.sin(theta) * dy) / width,
    y: (oy + state.y * height + Math.sin(theta) * dx + Math.cos(theta) * dy) / height,
  };
};

/**
 * A rolling camera's pivot: the face, kept within the middle 40% of the frame, so the zoom that hides the edges stays
 * under 1.8 at an 8° roll (with its overshoot) in every format.
 */
export const rollPivot = (originX: number, originY: number) => ({
  x: Math.min(0.7, Math.max(0.3, originX)),
  y: Math.min(0.7, Math.max(0.3, originY)),
});

/**
 * The camera family's arrival ease: a soft start and a long brake, so no single frame carries more than about 15% of
 * the move (a front-loaded ease reads as a jump cut on a full-frame zoom or a card) and the move passes through several
 * visibly intermediate sizes before it lands. Stays inside 0..1: no give past the target.
 */
export const landEase = Easing.bezier(0.25, 0.1, 0.2, 1);
