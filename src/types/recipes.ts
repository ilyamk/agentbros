import { ArtDirectionSchema } from "./art-direction";
import { FilmStyleKeySchema } from "./film-styles";
import { z } from "zod";
import { StyleProfileIdSchema, TemplateInstanceSchema } from "./templates";
export const RecipeIdSchema = z.enum([
  "social-hook",
  "ad-direct",
  "product-demo",
  "educational-explainer",
  "youtube-chapter",
  "documentary-story",
  "music-motion",
]);
const slotId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/);

export const RecipeEditorialSchema = z
  .object({
    art: ArtDirectionSchema.optional(),
    edition: z.enum(["short", "long"]),
    language: z
      .string()
      .regex(/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/)
      .max(35)
      .default("en"),
    quiet: z.boolean().default(false),
    soundtrack: z
      .object({
        source: z
          .string()
          .regex(/^(?:projects|shared)\/(?:[\w.-]+\/)+[\w.-]+\.mp3$/iu)
          .refine(
            (source) => source.split("/").every((part) => part !== "." && part !== ".."),
            "Choose a prepared local MP3",
          ),
        volume: z.number().min(0).max(1).default(0.18),
      })
      .strict()
      .optional(),
    tempo: z
      .object({ bpm: z.number().min(36).max(240), beatsPerBar: z.number().int().min(2).max(12).default(4) })
      .strict()
      .optional(),
  })
  .strict();

export const RecipeRequestSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    projectId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/),
    recipeId: RecipeIdSchema,
    topic: z.string().min(1),
    formats: z
      .array(z.enum(["vertical", "square", "landscape"]))
      .min(1)
      .default(["vertical", "square", "landscape"]),
    experiment: z.literal("proof-scenes@1").optional(),
    styleProfile: StyleProfileIdSchema.optional(),
    styleCard: FilmStyleKeySchema.clone().optional(),
    durationSec: z.number().min(6).max(1200).optional(),
    editorial: RecipeEditorialSchema.optional(),
    media: z
      .array(
        z
          .object({
            source: z.string().min(1),
            kind: z.enum(["image", "video"]),
            attribution: z.string().optional(),
            slot: slotId.optional(),
            /** Formats for which the asset is cleared and its framing is approved. */
            allowedFormats: z
              .array(z.enum(["vertical", "square", "landscape"]))
              .min(1)
              .max(3)
              .optional(),
          })
          .strict(),
      )
      .default([]),
    beats: z
      .array(
        z
          .object({
            id: z.string(),
            headline: z.string().min(1).optional(),
            text: z.string().optional(),
            durationSec: z.number().min(1).optional(),
            template: TemplateInstanceSchema.optional(),
            proofSource: z.string().trim().min(1).optional(),
            selfContained: z.boolean().optional(),
            mediaSlot: slotId.optional(),
            readingHoldSec: z.number().min(0.2).max(60).optional(),
            transition: z.enum(["cut", "fade"]).optional(),
            evidence: z
              .object({
                label: z.string().trim().min(1).max(120),
                limitation: z.string().trim().min(1).max(250).optional(),
              })
              .strict()
              .optional(),
          })
          .strict(),
      )
      .default([]),
  })
  .strict();
export type RecipeRequest = z.input<typeof RecipeRequestSchema>;
