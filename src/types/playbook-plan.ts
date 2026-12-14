import { ArtDirectionSchema, ShotSchema } from "./art-direction";
import { z } from "zod";
import { PlaybookFormatSchema, PlaybookIdSchema, PlaybookPlatformSchema } from "./playbook";

const note = z.string().trim().min(3).max(300);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const fingerprint = z.object({ sha256: hash, stamp: hash }).strict();
const frame = z.number().int().nonnegative();
const local = z
  .string()
  .min(1)
  .max(500)
  .refine(
    (s) => !s.includes("\\") && !s.includes(":") && !s.split("/").some((p) => !p || p === ".." || p === "."),
    "Use a project-relative file",
  );
const beat = z
  .object({
    id: PlaybookIdSchema,
    start: frame,
    end: frame,
    hold: frame,
    shot: ShotSchema.optional(),
    focus: note,
    claim: note,
    source: local,
    sourceSeconds: z
      .tuple([z.number().nonnegative(), z.number().positive()])
      .refine(([a, b]) => b > a)
      .optional(),
    sound: note,
    block: PlaybookIdSchema.optional(),
    fallback: note,
  })
  .strict()
  .refine((b) => b.end > b.start && b.hold <= b.end - b.start, "Hold must fit inside a positive beat");
export const DirectionBriefSchema = z
  .object({
    art: ArtDirectionSchema.optional(),
    lockSelectedMaster: z.boolean().optional(),
    platform: PlaybookPlatformSchema,
    format: PlaybookFormatSchema,
    variant: PlaybookIdSchema.optional(),
    objective: note,
    exclusions: z.array(note).max(12),
    motif: note,
    beats: z.array(beat).min(1).max(100),
  })
  .strict()
  .refine(
    (b) =>
      new Set(b.beats.map((x) => x.id)).size === b.beats.length &&
      b.beats.every((x, i) => !i || b.beats[i - 1]!.end <= x.start),
    "Give each critical beat a distinct id and a non-overlapping range",
  );
export type DirectionBrief = z.infer<typeof DirectionBriefSchema>;

export const PairSchema = z.object({ beat: PlaybookIdSchema, cuts: z.tuple([local, local]), variable: note }).strict();
export const ReviewSchema = z
  .object({
    key: hash,
    reviewer: note,
    frame,
    choice: z.enum(["A", "B", "revise"]),
    faithful: z.boolean(),
    recall: note,
    focus: note,
    rhythm: note,
    sound: note,
    character: note,
    reason: note,
  })
  .strict()
  .refine((r) => r.faithful || r.choice === "revise", "A distorted claim must go back to the edit");
export const DirectionPlanSchema = z
  .object({
    version: z.literal(1),
    playbook: PlaybookIdSchema,
    route: z.enum(["film", "footage", "campaign", "timeline", "template", "workflow"]),
    revision: hash,
    brief: DirectionBriefSchema,
    sources: z.record(PlaybookIdSchema, fingerprint),
    comparisons: z.array(
      PairSchema.extend({
        key: hash,
        basis: hash,
        digests: z.tuple([fingerprint, fingerprint]),
        createdAt: z.iso.datetime(),
        review: ReviewSchema.optional(),
        reviewedAt: z.iso.datetime().optional(),
      }).strict(),
    ),
  })
  .strict();
export type DirectionPlan = z.infer<typeof DirectionPlanSchema>;
