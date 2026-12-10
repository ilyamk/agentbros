/**
 * The beat check of an episode (RFC 0006 §8.2, G5): a frame sheet laid against the beat sheet.
 * Inputs: the beat list (`--beats`) and a reviewer's verdicts (`--verdicts`).
 * Output: `public/projects/<id>/pipeline/beats-check/<name>/beats-check.json` beside `contact-sheet.png`.
 */
import { z } from "zod";

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, "letters, digits, hyphens or underscores");
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);

/** House episode grammar (RFC 0006 §2); a missing `turn` or `cliffhanger` fails the check. */
export const BeatKindSchema = z.enum(["hook", "bridge", "escalation", "turn", "cliffhanger", "beat"]);
export const CRITICAL_BEAT_KINDS: readonly z.infer<typeof BeatKindSchema>[] = ["turn", "cliffhanger"];

export const BeatSchema = z
  .object({
    id,
    description: z.string().trim().min(1),
    kind: BeatKindSchema.default("beat"),
    expectedStartSec: z.number().nonnegative(),
    expectedEndSec: z.number().positive(),
  })
  .strict()
  .refine((beat) => beat.expectedEndSec > beat.expectedStartSec, "expectedEndSec must be after expectedStartSec");

/** `--beats`: `{beats: [...]}` or a bare array. */
export const BeatsFileSchema = z
  .union([z.array(BeatSchema), z.object({ beats: z.array(BeatSchema) }).passthrough()])
  .transform((value) => (Array.isArray(value) ? value : value.beats))
  .refine((beats) => beats.length > 0, "the beat list is empty")
  .refine((beats) => new Set(beats.map((beat) => beat.id)).size === beats.length, "beat ids must be unique");

export const BeatVerdictStatusSchema = z.enum(["present", "partial", "missing"]);

/** `--verdicts`: the reviewer's (critic's or user's) verdict per beat. */
export const BeatVerdictsFileSchema = z
  .object({
    reviewer: z.string().trim().min(1).optional(),
    verdicts: z
      .array(
        z
          .object({
            beatId: id,
            status: BeatVerdictStatusSchema,
            note: z.string().trim().min(1).optional(),
            /** Frames the reviewer cites as evidence. */
            frames: z.array(z.number().int().nonnegative()).optional(),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();

const frameRef = z.object({ frame: z.number().int().nonnegative(), timeSec: z.number().nonnegative() }).strict();

export const BeatsCheckSchema = z
  .object({
    version: z.literal(1),
    project: z.string().min(1),
    video: z
      .object({
        path: z.string().min(1),
        sha256,
        width: z.number().int().positive(),
        height: z.number().int().positive(),
        fps: z.number().positive(),
        frameCount: z.number().int().positive(),
        durationSec: z.number().positive(),
      })
      .strict(),
    beatsSha256: sha256,
    everySec: z.number().positive(),
    sheet: z.string().min(1),
    frames: z.array(frameRef.extend({ beats: z.array(id) }).strict()),
    beats: z.array(
      z
        .object({
          id,
          description: z.string(),
          kind: BeatKindSchema,
          expectedStartSec: z.number().nonnegative(),
          expectedEndSec: z.number().positive(),
          frames: z.array(frameRef),
          status: z.enum(["unreviewed", "present", "partial", "missing"]),
          note: z.string().optional(),
          evidenceFrames: z.array(z.number().int().nonnegative()).optional(),
        })
        .strict(),
    ),
    verdicts: z.object({ sha256, reviewer: z.string().optional() }).strict().optional(),
    summary: z
      .object({
        unreviewed: z.number().int().nonnegative(),
        present: z.number().int().nonnegative(),
        partial: z.number().int().nonnegative(),
        missing: z.number().int().nonnegative(),
      })
      .strict(),
    /** Critical beats (turn, cliffhanger) a reviewer marked missing: the check fails. */
    failures: z.array(z.object({ beatId: id, kind: BeatKindSchema, reason: z.string() }).strict()),
    warnings: z.array(z.string()),
  })
  .strict();

export type Beat = z.infer<typeof BeatSchema>;
export type BeatVerdicts = z.infer<typeof BeatVerdictsFileSchema>;
export type BeatsCheck = z.infer<typeof BeatsCheckSchema>;
