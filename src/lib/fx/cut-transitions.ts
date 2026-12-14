import type { Rational } from "../../types/timeline";
import { div, fraction, mul, numeric } from "../timeline-ir/rational";

/**
 * Presentations the timeline renderer draws on a cut between two picture clips (`transition.kind: "presentation"`).
 * Each sits on the cut so its swap point (`peak`, a share of the duration) lands on the cut itself, where the sound
 * cuts: the incoming clip shows its first frame for the `lead` frames before the cut, the outgoing clip holds its last
 * frame for the `rest` after it. `sfx` is the sound a plan's `auto` puts on the cut: a flash hits, a move whooshes.
 */
export const CUT_ZOOM_DEPTH = 1.6;

type NumberField = { key: string; type: "number"; default: number; min: number; max: number; step: number };
type ChoiceField = { key: string; type: "choice"; default: string; choices: readonly string[] };
type ColourField = { key: string; type: "colour"; default: string };
export type CutField = NumberField | ChoiceField | ColourField;

const amount = (key: string, initial: number, min: number, max: number, step = 0.01): NumberField => ({
  key,
  type: "number",
  default: initial,
  min,
  max,
  step,
});
const choice = (key: string, initial: string, choices: readonly string[]): ChoiceField => ({
  key,
  type: "choice",
  default: initial,
  choices,
});
const colour = (key: string, initial: string): ColourField => ({ key, type: "colour", default: initial });
const direction = (initial: string) => choice("direction", initial, ["left", "right", "up", "down"]);
const origin = [amount("originX", 0.5, 0, 1), amount("originY", 0.5, 0, 1)];

/** Browser-safe metadata. Durations are expressed as frames on the 30 fps reference clock. */
export const CUT_PRESENTATIONS = {
  "crystal-gate": {
    sfx: "whoosh",
    peak: 0.5,
    minFrames: 10,
    maxFrames: 36,
    defaultFrames: 26,
    fields: [choice("direction", "right", ["right", "left"]), amount("facets", 7, 3, 12, 1), colour("edge", "#ffcf90")],
  },
  "whip-pan": {
    sfx: "whoosh",
    peak: 0.5,
    minFrames: 6,
    maxFrames: 16,
    defaultFrames: 9,
    fields: [direction("left"), amount("shutter", 0.15, 0, 0.4), amount("maxBlur", 20, 0, 140, 1)],
  },
  "zoom-through": {
    sfx: "whoosh",
    peak: 0.6,
    minFrames: 8,
    maxFrames: 30,
    defaultFrames: 12,
    fields: [...origin, amount("depth", CUT_ZOOM_DEPTH, 1, 2), amount("maxBlur", 18, 0, 80, 1)],
  },
  // The sweep's peak (LIGHT_BURN_PEAK in src/motion/library/transitions/LightBurn.tsx): the cut hides in the flash.
  "light-burn": {
    sfx: "whoosh",
    peak: 0.55,
    minFrames: 8,
    maxFrames: 20,
    defaultFrames: 12,
    fields: [
      amount("fromX", 0, 0, 1),
      amount("intensity", 0.75, 0, 1),
      colour("core", "#FFF4E2"),
      colour("halo", "#FF8A3D"),
    ],
  },
  // One flash frame on the cut (CUT_FLASH_PEAK in src/motion/library/reel/accents/CutFlash.tsx): a single pulse, never
  // longer than 8 frames, so it cannot strobe.
  "cut-flash": {
    sfx: "impact",
    peak: 0.4,
    minFrames: 4,
    maxFrames: 8,
    defaultFrames: 5,
    fields: [colour("color", "#FFF6EA"), amount("intensity", 0.85, 0, 1)],
  },
  // The shots meet on the face at the deepest push (MATCH_CUT_PEAK in src/motion/library/reel/accents/MatchCut.tsx).
  "match-cut": {
    sfx: "whoosh",
    peak: 0.5,
    minFrames: 6,
    maxFrames: 12,
    defaultFrames: 9,
    fields: [
      origin[0]!,
      amount("originY", 0.34, 0, 1),
      amount("toX", 0.5, 0, 1),
      amount("toY", 0.34, 0, 1),
      amount("scale", 1.2, 1, 1.3),
      amount("maxBlur", 9, 0, 48, 1),
    ],
  },
  "slice-panels": {
    sfx: "whoosh",
    peak: 0.55,
    minFrames: 10,
    maxFrames: 32,
    defaultFrames: 16,
    fields: [direction("up"), amount("count", 3, 1, 4, 1), amount("spread", 0.25, 0, 0.55)],
  },
  "noise-matte-wipe": {
    sfx: "whoosh",
    peak: 0.5,
    minFrames: 10,
    maxFrames: 24,
    defaultFrames: 16,
    fields: [
      choice("origin", "right", ["left", "right", "top", "bottom", "centre"]),
      amount("roughness", 0.3, 0, 0.55),
      amount("feather", 0.06, 0.01, 0.2),
      amount("seed", 7, 0, 65535, 1),
    ],
  },
  "pixel-resolve": {
    sfx: "tick",
    peak: 0.5,
    minFrames: 12,
    maxFrames: 30,
    defaultFrames: 18,
    fields: [...origin, amount("cell", 0.055, 0.035, 0.15, 0.005), colour("ringColour", "#F2A28A")],
  },
} as const;

export type CutPresentationBlock = keyof typeof CUT_PRESENTATIONS;

export const isCutPresentation = (block: string): block is CutPresentationBlock =>
  Object.hasOwn(CUT_PRESENTATIONS, block);

const REFERENCE_FPS = fraction(30);
export const cutReferenceFrames = (duration: Rational, timebase: Rational) =>
  numeric(mul(div(duration, timebase), REFERENCE_FPS));
export const cutTimelineDuration = (frames: number, timebase: Rational) =>
  mul(div(fraction(frames), REFERENCE_FPS), timebase);

export function isCutFieldValue(field: CutField, value: unknown): boolean {
  if (field.type === "number")
    return (
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= field.min &&
      value <= field.max &&
      (field.step !== 1 || Number.isInteger(value))
    );
  if (typeof value !== "string") return false;
  if (field.type === "choice") return field.choices.includes(value);
  return (
    value.length <= 80 &&
    /^(?:#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|[a-z]+|(?:rgba?|hsla?|oklch|oklab|color)\([\w\s.,%+/-]+\))$/i.test(
      value,
    )
  );
}

export function invalidCutProps(block: CutPresentationBlock, props: Record<string, unknown>): string[] {
  const fields = CUT_PRESENTATIONS[block].fields;
  return Object.keys(props).filter((key) => {
    const field = fields.find((candidate) => candidate.key === key);
    return !field || !isCutFieldValue(field, props[key]);
  });
}

/** Frames of a presentation before the cut (`lead`) and after it (`rest`). */
export function cutSplit(block: string, frames: number): { lead: number; rest: number } {
  const peak = isCutPresentation(block) ? CUT_PRESENTATIONS[block].peak : 0.5;
  const lead = Math.min(frames, Math.max(0, Math.round(frames * peak)));
  return { lead, rest: frames - lead };
}

/** Map the quantised cut frame to the renderer's exact peak, even for odd or non-centred windows. */
export function cutProgress(block: CutPresentationBlock, frames: number, frame: number): number {
  if (frame < 0) return 0;
  if (frame >= frames) return 1;
  const { lead, rest } = cutSplit(block, frames);
  const peak = CUT_PRESENTATIONS[block].peak;
  if (frame === lead) return peak;
  return frame < lead ? (peak * frame) / lead : peak + ((1 - peak) * (frame - lead)) / rest;
}
