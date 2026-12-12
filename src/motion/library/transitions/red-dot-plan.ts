import { z } from "zod";
import type { CarryAnchor } from "../../../types/visual-continuity";
import { carryTrackPose } from "./carry-track";
import { clampUnit, lerp, smoothStep } from "./continuity-math";

export const RED_DOT_FRAMES = 180;

export const redDotSchema = z.object({
  edit: z.enum(["straight", "carry", "match"]),
  language: z.enum(["ru", "en"]),
});

export type RedDotProps = z.infer<typeof redDotSchema>;
export const redDotDefaults: RedDotProps = { edit: "carry", language: "ru" };

type Point = { x: number; y: number };
type Rect = { x: number; y: number; width: number; height: number };

const travel = (frame: number, start: number, end: number) => smoothStep((frame - start) / (end - start));

export const baySunAnchor = (width: number, height: number): Point =>
  height > width ? { x: 0.59, y: 0.3 } : { x: 0.65, y: 0.38 };

export function redDotLayout(width: number, height: number) {
  const portrait = height > width;
  const short = Math.min(width, height);
  const bay = { x: 0, y: 0, width, height };
  const selectedWidth = width * (portrait ? 0.47 : 0.42);
  const selectedHeight = (selectedWidth * height) / width;
  const sun = baySunAnchor(width, height);
  const selected = {
    x: width * 0.5 - sun.x * selectedWidth,
    y: height * (portrait ? 0.52 : 0.53) - selectedHeight / 2,
    width: selectedWidth,
    height: selectedHeight,
  };
  const ruler = selected.y - short * 0.055;
  const sunRadius = short * (portrait ? 0.11 : 0.123);
  const title = { size: width * 0.248, baseline: height * (portrait ? 0.52 : 0.58) };
  return { portrait, short, bay, selected, ruler, sun, sunRadius, title };
}

const mixRect = (from: Rect, to: Rect, amount: number): Rect => ({
  x: lerp(from.x, to.x, amount),
  y: lerp(from.y, to.y, amount),
  width: lerp(from.width, to.width, amount),
  height: lerp(from.height, to.height, amount),
});

/** The last frame of the filmstrip and the bay use exactly the same plate and source time. */
export function redDotFrame(frame: number, width: number, height: number, edit: RedDotProps["edit"], titleDot: Point) {
  const layout = redDotLayout(width, height);
  const { short, selected, ruler, sun, sunRadius, bay } = layout;
  const carry = edit === "carry";
  const dive = carry ? travel(frame, 90, 113) : Number(frame >= 113);
  const filmstrip = carry ? travel(frame, 32, 54) : Number(frame >= 54);
  const scrub = travel(frame, 54, 89);
  const startColumn = width * 0.73;
  const endColumn = width * 0.5;
  const sweep = lerp(startColumn, endColumn, scrub) - endColumn;
  const skylight = Math.min(1, (frame - 101) / 12);
  const stripRect = { ...selected, x: selected.x + sweep };
  const plate = mixRect(stripRect, bay, dive);
  const mark = {
    x: lerp(plate.x + sun.x * plate.width, startColumn, 1 - scrub),
    y: lerp(ruler, plate.y + sun.y * plate.height, dive),
    radius: lerp(short * 0.013, sunRadius, dive),
  };
  // The match version lands the playhead directly over the final silhouette, at its visible size.
  const approach = edit === "match" ? travel(frame, 98, 112) : 0;
  const rulerDot = {
    x: lerp(mark.x, width * sun.x, approach),
    y: lerp(mark.y, height * sun.y, approach),
    radius: lerp(mark.radius, sunRadius, approach),
  };
  const titleRadius = short * 0.039;
  let dot = frame < 54 ? { ...titleDot, radius: titleRadius } : rulerDot;
  if (carry && frame > 30 && frame < 54) {
    const durationFrames = 24;
    const anchor = (point: Point, radius: number, sourceFrame: number): CarryAnchor => ({
      subjectId: "red-dot",
      sourceFrame,
      rect: {
        x: (point.x - radius) / width,
        y: (point.y - radius) / height,
        width: (radius * 2) / width,
        height: (radius * 2) / height,
      },
    });
    const pose = carryTrackPose(
      {
        intent: "match",
        durationFrames,
        from: anchor(titleDot, titleRadius, 30),
        to: anchor(rulerDot, rulerDot.radius, 54),
        fallback: "cut",
      },
      frame - 30,
      durationFrames,
      30,
      { width, height },
    );
    const ramp = clampUnit((frame - 30) / durationFrames);
    const arc = short * 0.14 * Math.sin(Math.PI * ramp) ** 2;
    dot = {
      x: pose.rect.x + pose.rect.width / 2,
      y: pose.rect.y + pose.rect.height / 2 - arc,
      radius: pose.rect.width / 2,
    };
  }
  return {
    dot,
    plate,
    selected,
    dive,
    filmstrip,
    ruler,
    rulerFade: (1 - dive) * (1 - approach * 0.86),
    planeY: (1 - filmstrip) * height * 0.57,
    titleLift: (carry ? travel(frame, 32, 49) : Number(frame >= 54)) * height * 0.72,
    sunFade: carry ? Math.max(0, skylight) : Number(frame >= 113),
    bayTime: Math.max(0, (frame - 90) / 30),
    complete: frame >= 113,
  };
}
