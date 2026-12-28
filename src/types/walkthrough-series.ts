import { z } from "zod";

/**
 * A series of scripted walkthroughs made by one queue (`walkthrough:series`, docs/walkthroughs.md#a-series-of-walkthroughs).
 * It only lists what to make: every script, look and voice stays in its project's walkthrough.json.
 */
const FORMATS = ["landscape", "vertical", "square"] as const;
const slug = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "lowercase letters, digits and dashes");

export const walkthroughSeriesSchema = z
  .object({
    version: z.literal(1),
    id: slug,
    /** Folder of the packaged films, from the repository root (default: out/<topic>/, as walkthrough:package). */
    out: z.string().min(1).optional(),
    /** Master each rendered film to this integrated loudness. Left out, the render keeps its own level. */
    loudness: z
      .object({
        lufs: z.number().min(-30).max(-9).default(-14),
        peakDb: z.number().min(-9).max(-0.1).default(-1.5),
      })
      .strict()
      .optional(),
    /** In the order they are made: an earlier item goes first whenever two wait for the same lane. */
    items: z
      .array(
        z
          .object({
            project: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/),
            /** Default: every chapter, locale and format of the project's script. */
            chapters: z.array(z.string().min(1)).min(1).optional(),
            locales: z.array(z.string().min(2)).min(1).optional(),
            formats: z.array(z.enum(FORMATS)).min(1).optional(),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();
export type WalkthroughSeries = z.infer<typeof walkthroughSeriesSchema>;
export type SeriesFormat = (typeof FORMATS)[number];
