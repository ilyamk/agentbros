import { clampUnit, lerp, smoothStep } from "./continuity-math";

export const STUDY_DURATION = 100;
export const STUDY_PEAK = 50;
export const STUDIES = [
  "object-wipe",
  "portal-dive",
  "infinite-canvas",
  "liquid-morph",
  "material-transform",
  "depth-collapse",
  "reflection-cut",
  "motion-match",
] as const;
export type ContinuityStudyKind = (typeof STUDIES)[number];

export const phaseOfStudy = (frame: number) => smoothStep((frame - 22) / 56);

const circleDistance = (x: number, y: number, radius: number) => Math.hypot(x, y) - radius;
const roundedDistance = (x: number, y: number, width: number, height: number, r: number) => {
  const qx = Math.abs(x) - width + r;
  const qy = Math.abs(y) - height + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};

type Point = { x: number; y: number };
export function liquidContour(t: number, samples = 72): Point[] {
  const amount = clampUnit(t);
  const contours = Array.from({ length: samples }, (_, i) => {
    const angle = (i * 2 * Math.PI) / samples;
    const direction = { x: Math.cos(angle), y: Math.sin(angle) };
    let low = 0;
    let high = 1.7;
    for (let k = 0; k < 13; k++) {
      const mid = (low + high) / 2;
      const x = direction.x * mid;
      const y = direction.y * mid;
      const side = roundedDistance(x, y, 0.8, 0.54, 0.16);
      const disc = circleDistance(x, y, 0.74);
      const wave = Math.sin(angle * 3 + amount * 5) * Math.sin(Math.PI * amount) * 0.065;
      if (lerp(side, disc, amount) + wave > 0) high = mid;
      else low = mid;
    }
    return { x: (direction.x * (low + high)) / 2, y: (direction.y * (low + high)) / 2 };
  });
  const desiredArea = lerp(0.8 * 0.54 * 4 - (4 - Math.PI) * 0.16 ** 2, Math.PI * 0.74 ** 2, amount);
  const scale = Math.sqrt(desiredArea / contourArea(contours));
  return contours.map(({ x, y }) => ({ x: x * scale, y: y * scale }));
}

export function contourArea(points: readonly Point[]) {
  return Math.abs(
    points.reduce((area, point, index) => {
      const neighbour = points[(index + 1) % points.length]!;
      return area + point.x * neighbour.y - point.y * neighbour.x;
    }, 0) / 2,
  );
}

export const reflectionPlane = (x: number, y: number, plane: number) => ({ x, y: 2 * plane - y });

export function depthCell(index: number, amount: number, width: number, height: number) {
  const s = Math.min(width, height);
  const target = {
    x: width * 0.5 + ((index % 3) - 1) * s * 0.22,
    y: height * 0.5 + (Math.floor(index / 3) - 0.5) * s * 0.22,
  };
  return {
    x: lerp(target.x + ((index % 3) - 1) * s * (0.13 + index * 0.015), target.x, amount),
    y: lerp(target.y + (index < 3 ? -1 : 1) * s * (0.07 + index * 0.023), target.y, amount),
    scale: lerp(1.32 - index * 0.14, 1, amount),
    rotate: lerp((index - 2.5) * 7, 0, amount),
  };
}
