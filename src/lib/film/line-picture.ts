import { LinePictureSchema, type LineLink, type LinePicture } from "../../types/line-picture";

// The line-to-picture contract: every line a film reads or speaks has a picture that shows it. Measured the same way
// on a reference's lineToPicture table and on a film's script beats or motion-plan shots.

/** Links where the viewer sees what the line says: the thing, the act, the figure, the change, the speaker, or the words themselves. */
export const SHOWN_LINKS: readonly LineLink[] = [
  "literal-object",
  "literal-action",
  "number-or-document",
  "state-change",
  "speaker",
  "type-only",
];
/** Shown links where the picture, not the type, carries the line. */
export const LITERAL_LINKS: readonly LineLink[] = SHOWN_LINKS.filter((link) => link !== "type-only");
/** Links where the picture does not show the line. */
export const UNSHOWN_LINKS: readonly LineLink[] = ["metaphor", "mood"];

export const isShown = (link: LineLink) => SHOWN_LINKS.includes(link);
export const isUnshown = (link: LineLink) => UNSHOWN_LINKS.includes(link);

/**
 * Starting gates, calibrated on four analysed references (docs/line-picture.md): shown shares 0.56-0.94, longest
 * unshown runs 1-5. A film may not show less than half of its lines, nor run more unshown lines in a row than the most
 * allusive reference; every reference passes both.
 */
export const MIN_SHOWN_SHARE = 0.5;
export const MAX_UNSHOWN_RUN = 5;

export type LineStats = {
  /** Lines counted: every link except no-line. */
  lines: number;
  shown: number;
  literal: number;
  typeOnly: number;
  unshown: number;
  shownShare: number;
  literalShare: number;
  longestUnshownRun: number;
};

const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 1000 : 0);

/** Shares over links in film order; no-line rows are skipped and do not break a run. */
export function lineStats(links: readonly LineLink[]): LineStats {
  const counted = links.filter((link) => link !== "no-line");
  let run = 0;
  let longest = 0;
  for (const link of counted) {
    run = isUnshown(link) ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  const shown = counted.filter(isShown).length;
  const literal = counted.filter((link) => LITERAL_LINKS.includes(link)).length;
  const typeOnly = counted.filter((link) => link === "type-only").length;
  return {
    lines: counted.length,
    shown,
    literal,
    typeOnly,
    unshown: counted.length - shown,
    shownShare: share(shown, counted.length),
    literalShare: share(literal, counted.length),
    longestUnshownRun: longest,
  };
}

export type PicturedLine = { id: string; text: string; picture?: unknown };

export type LinePictureCheck = { problems: string[]; stats: LineStats; missing: string[] };

/**
 * Every line with words carries a typed picture ({shows, link, source}); the film shows at least `minShownShare` of
 * its lines and never runs more than `maxUnshownRun` unshown lines in a row.
 */
export function checkLinePictures(
  lines: readonly PicturedLine[],
  options: { minShownShare?: number; maxUnshownRun?: number; label?: string } = {},
): LinePictureCheck {
  const minShownShare = options.minShownShare ?? MIN_SHOWN_SHARE;
  const maxUnshownRun = options.maxUnshownRun ?? MAX_UNSHOWN_RUN;
  const label = options.label ?? "line";
  const problems: string[] = [];
  const missing: string[] = [];
  const links: LineLink[] = [];
  for (const line of lines) {
    if (!line.text.trim()) continue;
    const parsed = LinePictureSchema.safeParse(line.picture);
    if (!parsed.success) {
      missing.push(line.id);
      continue;
    }
    links.push(parsed.data.link);
  }
  if (missing.length)
    problems.push(
      `${missing.length} ${label}${missing.length === 1 ? "" : "s"} with words ${missing.length === 1 ? "has" : "have"} no picture {shows, link, source}: ${missing.join(", ")}`,
    );
  const stats = lineStats(links);
  if (stats.lines && stats.shownShare < minShownShare)
    problems.push(
      `the picture shows ${stats.shown} of ${stats.lines} lines (${stats.shownShare}); at least ${minShownShare} must be shown literally or as type, not by mood or metaphor`,
    );
  if (stats.longestUnshownRun > maxUnshownRun)
    problems.push(
      `${stats.longestUnshownRun} lines in a row are shown only by mood or metaphor (at most ${maxUnshownRun}): close the run with a literal picture or a proof`,
    );
  return { problems, stats, missing };
}

/** A typed picture, or undefined for free text and absence. */
export function typedPicture(value: unknown): LinePicture | undefined {
  const parsed = LinePictureSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}
