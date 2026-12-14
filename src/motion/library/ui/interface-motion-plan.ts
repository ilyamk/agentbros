import { z } from "zod";
import { progress } from "../../timing";
import type { Cue } from "../types";

export const shareSchema = z.number().min(0).max(1);

export const pointSchema = z.object({ x: shareSchema, y: shareSchema }).strict();

/** Capture coordinates in shares of the content dimensions, within the recorded image. */
export const regionSchema = z
  .object({
    x: shareSchema,
    y: shareSchema,
    width: shareSchema.min(0.02),
    height: shareSchema.min(0.02),
  })
  .strict()
  .refine(({ x, y, width, height }) => x + width <= 1 && y + height <= 1, "Keep the entire region inside the capture");

export const localAssetSchema = z
  .string()
  .regex(/^(?:projects|shared)\/(?:[\w.-]+\/)+[\w.-]+$/, "Use a prepared local asset path")
  .refine(
    (value) => value.split("/").every((part) => part !== "." && part !== ".."),
    "Keep the path inside the asset directory",
  );

export type Region = z.infer<typeof regionSchema>;
type Point = z.infer<typeof pointSchema>;

export const centreOf = ({ x, y, width, height }: Region): Point => ({ x: x + width / 2, y: y + height / 2 });

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const within = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export type InterfaceTiming = {
  approachStart: number;
  clickFrame: number;
  holdUntil: number;
  diveFrames: number;
};

export const interfaceTimingSchema = z
  .object({
    approachStart: z.number().int().min(0).max(600),
    clickFrame: z.number().int().min(4).max(1200),
    holdUntil: z.number().int().min(10).max(1500),
    diveFrames: z.number().int().min(8).max(120),
  })
  .strict()
  .refine(({ approachStart, clickFrame }) => clickFrame - approachStart >= 4, "Leave time for the pointer approach")
  .refine(({ clickFrame, holdUntil }) => holdUntil - clickFrame >= 10, "Hold the response for at least ten frames");

export const pointerAt = (frame: number, timing: InterfaceTiming, start: Point, control: Region, bend: number) => {
  const end = centreOf(control);
  const t = progress(frame, timing.approachStart, timing.clickFrame - timing.approachStart, "drift");
  const arc = Math.sin(t * Math.PI) * bend;
  return {
    x: lerp(start.x, end.x, t),
    y: within(lerp(start.y, end.y, t) + arc, 0, 1),
    press: frame < timing.clickFrame ? 0 : 1 - progress(frame, timing.clickFrame, 5, "expoOut"),
    opacity:
      frame < timing.approachStart
        ? 0
        : progress(frame + 1, timing.approachStart, 4, "linear") *
          (1 - progress(frame, timing.clickFrame + 8, 10, "linear")),
  };
};

export const regionOutside = ({ x, y, width, height }: Region): Region[] =>
  [
    { x: 0, y: 0, width: 1, height: y },
    { x: 0, y: y + height, width: 1, height: 1 - y - height },
    { x: 0, y, width: x, height },
    { x: x + width, y, width: 1 - x - width, height },
  ].filter((strip) => strip.width > 0 && strip.height > 0);

type Size = { width: number; height: number };

/** Fit the complete source first, then enlarge a subset of the same pixel plane until it fills the viewport. */
export const interfacePlaneAt = (
  frame: number,
  viewport: Size,
  capture: Size,
  result: Region,
  timing: InterfaceTiming,
  fit = 0.8,
) => {
  const startScale = Math.min(viewport.width / capture.width, viewport.height / capture.height) * fit;
  const endScale = Math.max(
    viewport.width / (capture.width * result.width),
    viewport.height / (capture.height * result.height),
  );
  const dive = progress(frame, timing.holdUntil, timing.diveFrames, "drift");
  const scale = startScale * (endScale / startScale) ** dive;
  const centre = centreOf(result);
  return {
    dive,
    scale,
    left: viewport.width / 2 - capture.width * scale * lerp(0.5, centre.x, dive),
    top: viewport.height / 2 - capture.height * scale * lerp(0.5, centre.y, dive),
  };
};

export const spreadAt = (frame: number, start: number, full: number, close: number, settle: number, index: number) => {
  const lag = Math.min(6, index * 2);
  const open = progress(frame, start + lag, Math.max(1, full - start - lag), "drift");
  const shut = progress(frame, close + lag, Math.max(1, settle - close - lag), "drift");
  return open * (1 - shut);
};

export const interfaceDiveSchema = z
  .object({
    timing: interfaceTimingSchema,
    control: regionSchema,
    result: regionSchema,
    pointerStart: pointSchema,
    bend: z.number().min(-0.25).max(0.25).optional(),
    isolation: shareSchema.optional(),
    title: z.string().min(1).max(28),
    ground: z.string(),
    capture: z
      .object({
        src: localAssetSchema,
        kind: z.enum(["video", "still"]),
        width: z.number().int().min(256).max(7680),
        height: z.number().int().min(256).max(7680),
        /** Trim expressed in output-composition frames. Both the device and the full image use this one source. */
        trimBefore: z.number().int().nonnegative().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export type InterfaceDiveProps = z.infer<typeof interfaceDiveSchema>;
export const interfaceDiveDefaults = {
  timing: { approachStart: 21, clickFrame: 51, holdUntil: 84, diveFrames: 44 },
  control: { x: 0.038, y: 0.48, width: 0.16, height: 0.07 },
  result: { x: 0.24, y: 0.145, width: 0.73, height: 0.775 },
  pointerStart: { x: 0.49, y: 0.81 },
  bend: 0.11,
  isolation: 0.5,
  title: "Soundings",
  ground: "#102722",
} satisfies InterfaceDiveProps;

export const interfaceDiveDuration = (p: InterfaceDiveProps) => p.timing.holdUntil + p.timing.diveFrames + 42;

export const interfaceDiveCues = (p: InterfaceDiveProps): Cue[] => [
  { frame: p.timing.clickFrame, kind: "click", sfx: "click", label: "Press the recorded control" },
  { frame: p.timing.holdUntil, kind: "reveal", sfx: "none", label: "Enter the same capture" },
  { frame: p.timing.holdUntil + p.timing.diveFrames, kind: "land", sfx: "none", label: "Full detail holds" },
];
