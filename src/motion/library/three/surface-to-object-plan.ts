import { z } from "zod";
import type { Cue } from "../types";
import { plateSchema } from "./plate-plan";
import study from "./surface-to-object.json";

export const SURFACE_TO_OBJECT_FRAMES = study.frames;
export const SURFACE_REVEAL = study.reveal;
export const SURFACE_CUT = study.cut;
export const INK_PASSES = [SURFACE_CUT, 193, 205, 218] as const;
export const OPTIC_RADIUS = study.opticRadius;
export const OPTIC_FACE = study.opticFace;
export const OPTIC_FOV = study.fieldOfView;
export const PRINT_CAMERA_DISTANCE = study.printCameraDistance;

export const surfaceToObjectSchema = z
  .object({
    title: z.string().min(1).max(32),
    metalRoughness: z.number().min(0.16).max(0.46),
    frostRoughness: z.number().min(0.12).max(0.65),
    plasticRoughness: z.number().min(0.3).max(0.8),
    /** Off for shadow and framing calibration. */
    focus: z.boolean(),
    /** A pre-rendered plate must use this study's framing on the last frame to match the print. */
    plate: plateSchema.optional(),
    /** Display-referred WebGL finish only. An imported plate plays with its baked grade. */
    finish: z.boolean(),
  })
  .strict();

export type SurfaceToObjectProps = z.infer<typeof surfaceToObjectSchema>;

export const surfaceToObjectDefaults: SurfaceToObjectProps = {
  title: "Aperture",
  metalRoughness: study.metalRoughness,
  frostRoughness: study.frostRoughness,
  plasticRoughness: study.plasticRoughness,
  focus: true,
  finish: true,
};

export const surfaceToObjectCues = (): Cue[] => [
  { frame: 23, kind: "peak", sfx: "none", label: "Light crosses engraving" },
  {
    frame: 79,
    kind: "hit",
    sfx: "glass",
    foley: { material: "glass", position: "left" },
    weight: "support",
    label: "Focus arrives at the optic",
  },
  { frame: SURFACE_REVEAL, kind: "reveal", sfx: "none", label: "Full instrument holds" },
  {
    frame: SURFACE_CUT,
    kind: "cut",
    sfx: "impact",
    foley: { material: "brushed-metal", treatment: "layered" },
    weight: "hero",
    label: "Ring to print",
  },
  { frame: INK_PASSES[1], kind: "hit", sfx: "none", label: "First overprint" },
  {
    frame: INK_PASSES[2],
    kind: "hit",
    sfx: "tick",
    foley: { material: "paper", position: "right" },
    weight: "support",
    label: "Vermilion registers",
  },
  { frame: INK_PASSES[3], kind: "land", sfx: "none", label: "Print holds" },
];

type Vec3 = [number, number, number];
const unit = (x: number) => Math.max(0, Math.min(1, x));
const blend = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (a: number, b: number, frame: number) => {
  const p = unit((frame - a) / (b - a));
  return p * p * (3 - 2 * p);
};
const interpolate = (a: Vec3, b: Vec3, p: number): Vec3 => [
  blend(a[0], b[0], p),
  blend(a[1], b[1], p),
  blend(a[2], b[2], p),
];

export const surfacePose = (frame: number) => {
  const sweep = ease(0, 61, frame);
  const reveal = ease(36, SURFACE_REVEAL, frame);
  const align = ease(145, SURFACE_CUT - 1, frame);
  const rack = ease(49, 79, frame);
  const camera = interpolate(
    interpolate(study.macroCamera as Vec3, study.heroCamera as Vec3, reveal),
    [0, 0, PRINT_CAMERA_DISTANCE],
    align,
  );
  const target = interpolate(
    interpolate(
      [blend(study.macroTarget[0]!, 0.34, sweep), study.macroTarget[1]!, study.macroTarget[2]!],
      study.heroTarget as Vec3,
      reveal,
    ),
    [0, 0, OPTIC_FACE],
    align,
  );
  const focus = interpolate(
    interpolate(study.macroFocus as Vec3, study.heroFocus as Vec3, rack),
    [0, 0, OPTIC_FACE],
    align,
  );
  return {
    camera,
    target,
    focus,
    aperture: (1 - align) * blend(1.75, 0.35, reveal),
    cardX: blend(-1.72, 2.7, sweep),
  };
};

/** At the cut both cameras are centred on the face of the ring, perpendicular to its plane. */
export const printedRadius = (height: number) =>
  (OPTIC_RADIUS * height) / (2 * Math.tan((OPTIC_FOV * Math.PI) / 360) * (PRINT_CAMERA_DISTANCE - OPTIC_FACE));

export const printPose = (frame: number, width: number, height: number) => {
  const p = ease(189, INK_PASSES[3], frame);
  const square = width / height < 1.28;
  return {
    x: width * blend(0.5, square ? 0.49 : 0.288, p),
    y: height * blend(0.5, square ? 0.414 : 0.515, p),
    radius: blend(printedRadius(height), Math.min(width, height) * (square ? 0.275 : 0.304), p),
    p,
    square,
  };
};
