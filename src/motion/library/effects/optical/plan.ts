import { z } from "zod";
import type { Cue } from "../../types";

export const kinds = [
  "terrain",
  "liquid",
  "fabric",
  "optics",
  "atmosphere",
  "particles",
  "glass",
  "organic",
  "type",
] as const;
export type Kind = (typeof kinds)[number];
export const frames = 120;
const hex = z.string().regex(/^#[\da-f]{6}$/i);
export const opticalSchema = z
  .object({
    kind: z.enum(kinds),
    ground: hex,
    body: hex,
    accent: hex,
    seed: z.number().int().min(0).max(65535).default(31),
    scale: z.number().min(0.55).max(1.8).default(1),
    cycles: z.number().int().min(-3).max(3).default(1),
    energy: z.number().min(0).max(1).default(0.68),
    focus: z.number().min(-0.7).max(0.7).default(0),
    push: z.number().min(-0.4).max(0.45).default(0),
    beatDrive: z.number().min(0).max(1).default(0),
    holdFrames: z.number().int().nonnegative().default(0),
    grain: z.number().min(0).max(0.08).default(0.016),
    quality: z.enum(["draft", "master"]).default("master"),
    label: z.string().trim().min(1).max(24).default("AURA"),
    hdri: z.enum(["studio", "warm", "softbox", "loft"]).optional(),
    backend: z.enum(["webgl", "webgpu"]).default("webgl"),
  })
  .strict();
export type OpticalProps = z.infer<typeof opticalSchema>;
export const profiles: Record<Kind, [name: string, description: string, ground: string, body: string, accent: string]> =
  {
    terrain: [
      "Aurum",
      "Track a copper pulse across a carved mineral landscape. Use as an abstract establishing shot, never as surveyed data.",
      "#050c12",
      "#25a6c5",
      "#ff9235",
    ],
    liquid: [
      "Inkwell",
      "An advected film of ink separates into lacquer and gold veins. Use behind a fragrance reveal.",
      "#090d1a",
      "#128580",
      "#ffce78",
    ],
    fabric: [
      "Moiré",
      "Grazing light travels across the nap of deep satin. Let a fold lead into a fashion or title cut.",
      "#170414",
      "#aa1239",
      "#ffd1ac",
    ],
    optics: [
      "Arc light",
      "Refracted wave fronts break into spectral arcs. Match a hard edge to a moving light source.",
      "#040416",
      "#6452ff",
      "#ffb169",
    ],
    atmosphere: [
      "Polar veil",
      "Layered light shafts hang in a moving bank of mist. Leave space for a quiet opening credit.",
      "#040c17",
      "#265aa2",
      "#77ffca",
    ],
    particles: [
      "Perihelion",
      "A cloud of individually seeded motes coils into a stellar disc. Use for a discovery or science ident.",
      "#040615",
      "#7861ff",
      "#ffb673",
    ],
    glass: [
      "Vessel",
      "A ribbed crystal loop turns in an emissive studio. Use its silhouette to frame an object or an end card.",
      "#120d18",
      "#92dbe0",
      "#ffaf67",
    ],
    organic: [
      "Nacre",
      "A ray-marched pearlescent organism breathes through a flowing membrane. Use as abstract biology or a sculptural ident.",
      "#071419",
      "#428c99",
      "#ffbc9c",
    ],
    type: [
      "Foundry",
      "A moving band of light picks out the bevel and grain of a metal title. Set label to a short headline.",
      "#100e0e",
      "#a66a42",
      "#ffe4a7",
    ],
  };
export function opticalStock(kind: Kind): OpticalProps {
  const [, , ground, body, accent] = profiles[kind];
  return opticalSchema.parse({ kind, ground, body, accent });
}
export function opticalPhase(frame: number, duration: number, cycles: number) {
  const n = Math.max(1, duration);
  return ((((frame % n) + n) % n) / n) * cycles * 2 * Math.PI;
}
export function motionAt(frame: number, duration: number, hold: number) {
  const movingFrames = Math.max(1, duration - hold);
  return { sample: hold ? Math.min(frame, movingFrames - 1) : frame, movingFrames };
}

export function lightAt(p: OpticalProps, t: number, beat: number): OpticalProps {
  const scale = p.scale * (1 + p.push * (0.5 - 0.5 * Math.cos(t)));
  const energy = p.energy + (1 - p.energy) * p.beatDrive * beat;
  // Reserve a margin around the glyph mask even at the peak of a push.
  return { ...p, energy, scale: p.kind === "type" ? Math.min(scale, (0.94 - 0.58 * Math.abs(p.focus)) / 0.79) : scale };
}

export const opticalCues = (): Cue[] => [{ frame: frames / 2, kind: "peak", weight: "hero", sfx: "none" }];
