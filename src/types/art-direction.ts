import { z } from "zod";

export const FamilySchema = z.enum([
  "continuity",
  "material",
  "optics",
  "particles",
  "geometry",
  "type",
  "product",
  "editorial",
  "documentary",
  "interface",
  "data",
  "atmosphere",
]);
export type Family = z.infer<typeof FamilySchema>;
const colour = z.string().regex(/^#[a-fA-F0-9]{6}$/);
const note = z.string().trim().min(3).max(160);
export const ArtDirectionSchema = z
  .object({
    palette: z
      .object({ background: colour, text: colour, accent: colour })
      .strict()
      .refine(
        (p) => p.text.toLowerCase() !== p.background.toLowerCase(),
        "Text must be distinguishable from the ground",
      ),
    typography: note,
    lens: note,
    light: note,
    material: note,
    motion: z.enum(["still", "restrained", "kinetic"]),
    sound: z.enum(["silent", "dialogue", "material", "score"]),
    avoid: z.array(z.string().regex(/^[a-z][a-z0-9-]*$/)).max(64),
  })
  .strict();
export type ArtDirection = z.infer<typeof ArtDirectionSchema>;
const position = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]);
const vector = z.tuple([z.number().min(-1).max(1), z.number().min(-1).max(1)]);
export const KickEnvelopeSchema = z.array(z.number().min(0).max(1)).min(1).max(18000);
export const ShotSchema = z
  .object({
    family: FamilySchema,
    size: z.enum(["wide", "medium", "close", "macro", "graphic"]),
    subject: note,
    kick: KickEnvelopeSchema.optional(),
    headline: z.string().trim().min(1).max(24).optional(),
    entry: position,
    exit: position,
    inMotion: vector.optional(),
    outMotion: vector.optional(),
    shape: note.optional(),
    dialogue: z.enum(["lead", "trail", "sync"]).optional(),
    // The editor declares clear sound handles after listening to both takes.
    audioHandle: z.number().int().min(1).max(60).optional(),
    evidence: note.optional(),
    matte: z.boolean().optional(),
  })
  .strict()
  .refine(
    (s) => !s.audioHandle || s.dialogue === "lead" || s.dialogue === "trail",
    "Name the split edit before assigning its audio handle",
  );
