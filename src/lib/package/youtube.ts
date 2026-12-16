/**
 * YouTube publishing rules a card is checked against (read 2026-12-15):
 * - title at most 100 characters, description at most 5000, no `<` or `>` (support.google.com/youtube/answer/57404;
 *   developers.google.com/youtube/v3/docs/videos);
 * - tags at most 500 characters together, separators counted, a tag with a space counted with its two quotes (Data API);
 * - chapters: at least three, ascending, the first at 0:00, each at least 10 s (support.google.com/youtube/answer/9884579).
 */

export const TITLE_MAX = 100;
export const DESCRIPTION_MAX = 5000;
export const TAGS_MAX = 500;
export const CHAPTER_MIN_SEC = 10;
export const CHAPTERS_MIN = 3;
/** YouTube plays loud uploads quieter to about -14 LUFS and never raises quiet ones: aim for -14 to -16. */
export const LOUDNESS_RANGE = { min: -17, max: -12 } as const;

export const checkLoudness = (integratedLufs: number | undefined): string[] =>
  integratedLufs === undefined || !Number.isFinite(integratedLufs)
    ? []
    : integratedLufs < LOUDNESS_RANGE.min
      ? [`plays quiet on YouTube: ${integratedLufs.toFixed(1)} LUFS, which YouTube does not raise (aim for -14 to -16)`]
      : integratedLufs > LOUDNESS_RANGE.max
        ? [`${integratedLufs.toFixed(1)} LUFS: YouTube will turn it down to about -14`]
        : [];

export type Chapter = { startSec: number; title: string };

/** 0:00, 1:05, 1:02:03 as YouTube reads them. */
export const timestamp = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
};

export const tagsLength = (tags: readonly string[]) =>
  tags.reduce((sum, tag) => sum + tag.length + (tag.includes(" ") ? 2 : 0), 0) + Math.max(0, tags.length - 1);

/**
 * Chapters YouTube will show, or the reasons it will not: fewer than three, a first not at 0:00, one shorter than 10 s
 * (measured to the next chapter or the end).
 */
export const checkChapters = (chapters: readonly Chapter[], durationSec: number): string[] => {
  const problems: string[] = [];
  if (chapters.length < CHAPTERS_MIN)
    problems.push(`${chapters.length} chapters; YouTube needs at least ${CHAPTERS_MIN}`);
  if (chapters.length && Math.floor(chapters[0]!.startSec) !== 0) problems.push("the first chapter must start at 0:00");
  chapters.forEach((chapter, i) => {
    const end = chapters[i + 1]?.startSec ?? durationSec;
    if (i > 0 && chapter.startSec <= chapters[i - 1]!.startSec)
      problems.push(`chapter "${chapter.title}" is out of order`);
    if (end - chapter.startSec < CHAPTER_MIN_SEC)
      problems.push(
        `chapter "${chapter.title}" lasts ${(end - chapter.startSec).toFixed(1)} s; at least ${CHAPTER_MIN_SEC}`,
      );
  });
  return problems;
};

export type Listing = { title?: string; summary?: string; description?: string; tags?: string[]; chapters?: Chapter[] };

/** Every way a listing breaks YouTube's limits. Missing text is reported too: the agent writes it. */
export const checkListing = (listing: Listing, durationSec: number): string[] => {
  const problems: string[] = [];
  if (!listing.title) problems.push("no title");
  else if (listing.title.length > TITLE_MAX)
    problems.push(`title is ${listing.title.length} characters; at most ${TITLE_MAX}`);
  if (!listing.summary) problems.push("no short description");
  const full = fullDescription(listing);
  if (!listing.description) problems.push("no full description");
  if (full.length > DESCRIPTION_MAX)
    problems.push(`description is ${full.length} characters; at most ${DESCRIPTION_MAX}`);
  for (const [name, text] of [
    ["title", listing.title],
    ["description", full],
  ] as const)
    if (text && /[<>]/.test(text)) problems.push(`${name} has < or >, which YouTube refuses`);
  if (listing.tags && tagsLength(listing.tags) > TAGS_MAX)
    problems.push(`tags take ${tagsLength(listing.tags)} characters; at most ${TAGS_MAX}`);
  if (listing.chapters?.length) problems.push(...checkChapters(listing.chapters, durationSec));
  return problems;
};

/** The description as pasted into YouTube: short description, full description, then the chapter list. */
export const fullDescription = (listing: Listing) =>
  [
    listing.summary,
    listing.description,
    listing.chapters?.length
      ? listing.chapters.map((c) => `${timestamp(c.startSec)} ${c.title}`).join("\n")
      : undefined,
  ]
    .filter(Boolean)
    .join("\n\n");
