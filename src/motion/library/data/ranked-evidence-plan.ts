import { z } from "zod";
import { progress } from "../../timing";

const amount = z.number().min(-1e9).max(1e9);
const localeSchema = z
  .string()
  .min(2)
  .max(35)
  .refine((tag) => {
    try {
      return Intl.getCanonicalLocales(tag).length === 1;
    } catch {
      return false;
    }
  }, "Use a valid BCP-47 language tag");

export const rankedEvidenceSchema = z
  .object({
    headline: z.string().trim().min(1).max(55),
    firstLabel: z.string().trim().min(1).max(26),
    nextLabel: z.string().trim().min(1).max(26),
    source: z.string().trim().min(1).max(90),
    unit: z.string().trim().min(1).max(12),
    locale: localeSchema,
    decimals: z.number().int().min(0).max(4),
    rows: z
      .array(
        z
          .object({
            id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/),
            name: z.string().trim().min(1).max(30),
            before: amount,
            after: amount,
          })
          .strict(),
      )
      .min(2)
      .max(7)
      .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length, "Use unique category IDs"),
    start: z.number().int().min(0).max(600),
    changeFrames: z.number().int().min(8).max(80),
    rankFrames: z.number().int().min(8).max(80),
    ground: z.string(),
    ink: z.string(),
    positive: z.string(),
    negative: z.string(),
  })
  .strict();

export type RankedEvidenceProps = z.infer<typeof rankedEvidenceSchema>;
export const rankedEvidenceDefaults = {
  headline: "Route efficiency",
  firstLabel: "First survey",
  nextLabel: "Second survey",
  source: "Illustrative measurements · not field data",
  unit: "min",
  locale: "en-GB",
  decimals: 0,
  rows: [
    { id: "north", name: "North ridge", before: 16, after: 6 },
    { id: "harbour", name: "Inner harbour", before: 8, after: 12 },
    { id: "park", name: "City park", before: 0, after: 0 },
    { id: "western", name: "West crossing", before: -5, after: 2 },
    { id: "quay", name: "Lower quay", before: -6, after: -10 },
  ],
  start: 37,
  changeFrames: 24,
  rankFrames: 31,
  ground: "#F0EDD9",
  ink: "#233E37",
  positive: "#105949",
  negative: "#AD492C",
} satisfies RankedEvidenceProps;

const order = (rows: RankedEvidenceProps["rows"], period: "before" | "after") =>
  new Map([...rows].sort((a, b) => b[period] - a[period] || (a.id < b.id ? -1 : 1)).map((row, rank) => [row.id, rank]));

export const rankedEvidenceDuration = (p: RankedEvidenceProps) => p.start + p.changeFrames + p.rankFrames + 51;

/** Interpolate the graphic, then rank it. Numeric labels only describe actual observations. */
export function rankedEvidenceAt(frame: number, p: RankedEvidenceProps) {
  const changed = p.start + p.changeFrames;
  const t = progress(frame, p.start, p.changeFrames, "drift");
  const move = progress(frame, changed, p.rankFrames, "drift");
  const state = frame < p.start ? "before" : frame < changed ? "between" : "after";
  const a = order(p.rows, "before");
  const b = order(p.rows, "after");
  const extent = Math.max(1, ...p.rows.flatMap((row) => [Math.abs(row.before), Math.abs(row.after)]));
  return {
    state,
    extent,
    rows: p.rows.map((row) => {
      const oldRank = a.get(row.id)!;
      const nextRank = b.get(row.id)!;
      return {
        id: row.id,
        name: row.name,
        rank: oldRank + (nextRank - oldRank) * move,
        offset: nextRank === oldRank ? 0 : Math.sign(nextRank - oldRank) * Math.sin(move * Math.PI),
        plotted: row.before + (row.after - row.before) * t,
        measured: state === "between" ? undefined : row[state],
      };
    }),
  };
}

export const signedEvidenceValue = (value: number, p: Pick<RankedEvidenceProps, "locale" | "decimals">) =>
  new Intl.NumberFormat(p.locale, {
    signDisplay: "exceptZero",
    minimumFractionDigits: p.decimals,
    maximumFractionDigits: p.decimals,
  }).format(value === 0 ? 0 : value);
