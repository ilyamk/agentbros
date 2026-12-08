import { createHash } from "node:crypto";
import { z } from "zod";
import { canonicalJson } from "../lib/library/usage";
import { OverlayAnchorSchema, OverlayLayerSchema, YieldCaptionsSchema } from "./timeline";

const Id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/);
const BlockId = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(200);
const Sha = z.string().regex(/^[a-f0-9]{64}$/);
/** A transcript word id as it reaches the compiled timeline's captions. */
export const WordIdSchema = z.string().min(1).max(64);

/** A point at a word: its onset, moved by `offsetMs`. */
export const WordRefSchema = z
  .object({ word: WordIdSchema, offsetMs: z.number().int().min(-2000).max(2000).optional() })
  .strict();
/** An end at a word: its end, extended by `padMs`. */
export const WordEndSchema = z
  .object({ word: WordIdSchema, padMs: z.number().int().min(-1000).max(3000).optional() })
  .strict();
const WordSpan = z.tuple([WordIdSchema, WordIdSchema]);

/** Phrase types the grammar maps to effects (references/grammar.md of the reel-editing skill). */
export const BeatKindSchema = z.enum([
  "hook",
  "number",
  "list",
  "negation",
  "question",
  "contrast",
  "claim",
  "brand",
  "quote",
  "story-turn",
  "punchline",
  "emotion",
  "proof",
  "reveal",
  "explanation",
  "example",
  "transition",
  "cta",
  "disclosure",
  "loop",
  "product-demo",
  "list-item",
  "comparison",
  "before-after",
]);
export type BeatKind = z.infer<typeof BeatKindSchema>;

export const FxBeatSchema = z
  .object({
    id: Id,
    kind: BeatKindSchema,
    /** First and last word of the phrase. */
    words: WordSpan,
    /** Enumerated items, each its first and last word (list beats). */
    items: z.array(WordSpan).max(12).optional(),
    /** `auto` when the deterministic beat marker found it; the agent's own beats omit it. */
    source: z.enum(["auto", "agent"]).optional(),
  })
  .strict();

export type FxBeat = z.infer<typeof FxBeatSchema>;

export const SfxChoiceSchema = z.enum([
  "auto",
  "none",
  "click",
  "pop",
  "whoosh",
  "impact",
  "chime",
  "riser",
  "sub-drop",
  "tick",
  "glass",
]);

/** Where an effect's content comes from: spoken words, a cited page, a dated interface replica or a real capture. */
export const FxSourceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("spoken"), words: WordSpan }).strict(),
  z.object({ kind: z.literal("url"), url: z.string().url(), checkedAsOf: z.iso.date() }).strict(),
  z
    .object({
      kind: z.literal("dated-replica"),
      referencePath: z.string().min(1).max(400),
      referenceDate: z.iso.date(),
    })
    .strict(),
  z.object({ kind: z.literal("capture"), path: z.string().min(1).max(400) }).strict(),
]);

export const FxEffectSchema = z
  .object({
    id: Id,
    beat: Id.optional(),
    block: BlockId,
    at: WordRefSchema,
    /** End at a word; otherwise `durationMs`; otherwise the block's own duration for its props. */
    until: WordEndSchema.optional(),
    durationMs: z.number().int().min(100).max(15000).optional(),
    /** `hero-cue`: the block's hero cue lands on the word's onset; `onset`: the block starts there. */
    align: z.enum(["hero-cue", "onset"]).default("onset"),
    /** Per-item moments (checklist ticks, list cards): written into the block's tick props as frames. */
    ticks: z.array(WordRefSchema).max(12).optional(),
    layer: OverlayLayerSchema,
    anchor: OverlayAnchorSchema.optional(),
    yieldCaptions: YieldCaptionsSchema.optional(),
    props: z.record(z.string(), z.unknown()).default({}),
    class: z.enum(["major", "accent", "camera", "finish", "cut"]),
    sfx: SfxChoiceSchema.default("auto"),
    /** Why an effect is silent where the grammar would sound it. */
    sfxReason: z.string().max(240).optional(),
    source: FxSourceSchema.optional(),
    /** The editor's reason, quoting the words it lands on. */
    reason: z.string().min(1).max(240),
  })
  .strict()
  .refine((effect) => !(effect.until && effect.durationMs), { message: "Give until or durationMs, not both" });
export type FxEffect = z.infer<typeof FxEffectSchema>;

/** A presentation at the cut after a picture clip (`afterClip`: a clip id of the timeline's visual track). */
export const FxTransitionSchema = z
  .object({
    id: Id.optional(),
    afterClip: z.string().min(1).max(200),
    block: BlockId,
    durationMs: z.number().int().min(100).max(1500).default(267),
    props: z.record(z.string(), z.unknown()).optional(),
    sfx: SfxChoiceSchema.default("auto"),
    reason: z.string().max(240).optional(),
  })
  .strict();

export const FxReviewSchema = z
  .object({
    reviewer: z.string().min(1),
    reviewedAt: z.iso.datetime({ offset: true }),
    approvedFxHash: Sha,
  })
  .strict();

/**
 * `pipeline/fx-plan.json`: effects anchored to transcript words on one timeline revision, written by the reel-editor
 * agent and approved by the user (`review.approvedFxHash`, never written by an agent). `fx:apply` compiles it.
 */
export const FxPlanSchema = z
  .object({
    version: z.literal(1),
    timelineRevision: z.number().int().nonnegative(),
    transcriptHash: z.string().regex(/^sha256:[a-f0-9]{64}$/),
    intensity: z.number().int().min(1).max(5),
    platform: z.enum(["reels", "tiktok", "shorts", "any"]).default("any"),
    placement: z.enum(["organic", "ad"]).default("organic"),
    subject: z.enum(["present", "none"]),
    beats: z.array(FxBeatSchema).max(200).default([]),
    effects: z.array(FxEffectSchema).max(60),
    transitions: z.array(FxTransitionSchema).max(60).default([]),
    music: z
      .object({ track: z.string().min(1).nullable(), duckDb: z.number().min(-24).max(0).default(-9) })
      .strict()
      .optional(),
    review: FxReviewSchema.optional(),
  })
  .strict()
  .superRefine((plan, ctx) => {
    const unique = (ids: (string | undefined)[], what: string) => {
      const seen = new Set<string>();
      for (const id of ids)
        if (id !== undefined) {
          if (seen.has(id)) ctx.addIssue({ code: "custom", message: `Duplicate ${what} id: ${id}` });
          seen.add(id);
        }
    };
    unique(
      plan.beats.map((beat) => beat.id),
      "beat",
    );
    unique(
      plan.effects.map((effect) => effect.id),
      "effect",
    );
    const beats = new Set(plan.beats.map((beat) => beat.id));
    for (const effect of plan.effects) {
      if (effect.beat && !beats.has(effect.beat))
        ctx.addIssue({ code: "custom", message: `Effect ${effect.id}: unknown beat ${effect.beat}` });
      if (plan.subject === "none" && (effect.layer === "behind-subject" || effect.anchor))
        ctx.addIssue({
          code: "custom",
          message: `Effect ${effect.id}: no subject, so no behind-subject layer or anchor`,
        });
    }
  });
export type FxPlan = z.infer<typeof FxPlanSchema>;
export type FxPlanInput = z.input<typeof FxPlanSchema>;

/** sha256 of the plan's canonical JSON without `review`, after defaults: what the user approves. */
export function fxPlanHash(plan: FxPlanInput | FxPlan): string {
  const { review: _review, ...rest } = FxPlanSchema.parse(plan);
  return createHash("sha256").update(canonicalJson(rest)).digest("hex");
}

/** True when the user's review approves exactly this plan. */
export function fxPlanApproved(plan: FxPlan): boolean {
  return plan.review?.approvedFxHash === fxPlanHash(plan);
}
