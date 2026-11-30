import { z } from "zod";

// What the viewer sees while a line is read or heard, and how that picture is tied to the line. One vocabulary for
// reference tables (edit.json lineToPicture), script beats, motion-plan shots and the critic, so a share measured on a
// reference and a share planned for a film are the same number.

/**
 * How the picture is tied to the line.
 * - literal-object: the noun, object or person the line names is in frame.
 * - literal-action: the line's action is happening in frame.
 * - number-or-document: the figure, page, table or headline the line cites is in frame.
 * - state-change: an interface (the product's or a third party's) visibly changes to what the line claims.
 * - speaker: the person saying the line is in frame.
 * - type-only: the words are the picture, set large on a flat ground (verbs, connectives, abstractions, negations).
 * - metaphor: a picture that stands for the line by analogy.
 * - mood: a picture with no tie to the line.
 * - no-line: picture with no phrase (a breath, a credit, a legal band); not counted in shares.
 */
export const LineLinkSchema = z.enum([
  "literal-object",
  "literal-action",
  "number-or-document",
  "state-change",
  "speaker",
  "type-only",
  "metaphor",
  "mood",
  "no-line",
]);
export type LineLink = z.infer<typeof LineLinkSchema>;

/** Where the picture comes from. */
export const PictureSourceSchema = z.enum([
  "product-ui",
  "third-party-ui",
  "archival-news",
  "stock",
  "staged",
  "generated",
  "graphic",
  "typography",
  "device-mockup",
]);
export type PictureSource = z.infer<typeof PictureSourceSchema>;

/** The picture planned for one line: what the viewer sees (an action or object, not a mood), its tie and source. */
export const LinePictureSchema = z.object({
  shows: z.string().trim().min(3),
  link: LineLinkSchema,
  source: z.array(PictureSourceSchema).min(1),
});
export type LinePicture = z.infer<typeof LinePictureSchema>;

/** One row of a reference's line-to-picture table. */
export const LineToPictureRowSchema = z.object({
  startSec: z.number().finite().nonnegative(),
  endSec: z.number().finite().nonnegative(),
  /** The phrase by role, word count and screen-text index; at most four of the film's words in a tracked file. */
  phrase: z.string(),
  picture: z.string(),
  link: LineLinkSchema,
  source: z.array(PictureSourceSchema).default([]),
  /** Panel or region for a split-screen film. */
  panel: z.string().optional(),
  note: z.string().optional(),
  basis: z.enum(["observed", "measured", "inferred"]).default("observed"),
  confidence: z.number().min(0).max(1).optional(),
  evidence: z.array(z.string()).default([]),
});
export type LineToPictureRow = z.infer<typeof LineToPictureRowSchema>;

/** edit.json `lineToPicture`: every phrase of the film against what the picture shows. */
export const ReferenceLineToPictureSchema = z.object({
  rows: z.array(LineToPictureRowSchema).min(1),
  /** Where the non-literal lines sit and why they work. */
  nonLiteralPlacement: z.string().optional(),
  /** How type and picture split the job. */
  typeVersusPicture: z.string().optional(),
  /** How a claim becomes a visible change, when the film proves claims in an interface. */
  claimToStateChange: z.string().optional(),
  note: z.string().optional(),
});
export type ReferenceLineToPicture = z.infer<typeof ReferenceLineToPictureSchema>;
