import { wordImportance } from "../../../lib/captions/emphasis";
import type { CaptionPage, CaptionWord } from "../../../lib/captions/pages";
import type { Box } from "../../../lib/captions/readability";
import { splitGraphemes } from "../../text-split";
import type { CaptionLayout, CaptionPosition } from "./layout";
import { positionAt, type CaptionStyleProps } from "./style";

type WordPerformance = NonNullable<CaptionStyleProps["performance"]>[number];
export type SpeechIndex = ReadonlyMap<number, WordPerformance>;

const millis = (seconds: number) => Math.round(seconds * 1000);
export const indexPerformance = (entries: readonly WordPerformance[] = []): SpeechIndex =>
  new Map(entries.map((entry) => [millis(entry.start), entry]));
export const performanceAt = (index: SpeechIndex, word: CaptionWord) => index.get(millis(word.start));

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const easeOut = (n: number) => 1 - (1 - clamp(n)) ** 3;
const smoothstep = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};

/** Stress wins among content words with measured evidence. Explicit editorial emphasis is applied by the caller. */
export const speechKey = (words: readonly CaptionWord[], index: SpeechIndex, language: string): number => {
  let best = -1;
  let highest = 0.49;
  words.forEach((word, i) => {
    if (wordImportance(word, language) === 0) return;
    const entry = performanceAt(index, word);
    if (!entry) return;
    const score = 0.82 * (entry.stress ?? 0) + 0.18 * (entry.energy ?? 0);
    if (score > highest) {
      highest = score;
      best = i;
    }
  });
  return best;
};

/**
 * Sweep across measured syllable widths as each syllable is spoken. Count source graphemes before upper-casing
 * because some letters expand into two characters. Without valid segments, follow the word's own clock.
 */
export const sweepAt = (
  word: CaptionWord,
  entry: WordPerformance | undefined,
  time: number,
  language: string,
  widthOfPrefix: (prefix: string) => number,
): number => {
  if (time <= word.start) return 0;
  if (time >= word.end) return 1;
  const linear = clamp((time - word.start) / (word.end - word.start));
  if (!entry?.syllables) return linear;
  const graphemes = splitGraphemes(word.text, language);
  const width = widthOfPrefix(word.text);
  if (width <= 0) return linear;
  const segments = entry.syllables;
  if (segments.some((segment) => segment.end > word.end + 0.001 || segment.through > graphemes.length)) return linear;
  let start = word.start;
  let left = 0;
  for (const segment of segments) {
    const right = clamp(widthOfPrefix(graphemes.slice(0, segment.through).join("")) / width);
    if (time <= segment.end) return left + (right - left) * smoothstep((time - start) / (segment.end - start));
    start = segment.end;
    left = right;
  }
  return left + (1 - left) * smoothstep((time - start) / Math.max(0.001, word.end - start));
};

export const lineEntrance = (pageStart: number, lineStart: number, line: number, time: number): number => {
  const at = Math.max(pageStart, Math.min(pageStart + 0.065 * line, lineStart - 0.035));
  return easeOut((time - at) / 0.13);
};

/** Leave words fully legible while speech is present. The handoff uses at most the last three frames of the tail. */
export const phraseOpacity = (page: CaptionPage, time: number): number => {
  const speechEnd = Math.max(...page.words.map((word) => word.end));
  const fade = Math.min(0.1, (page.end - speechEnd) * 0.5);
  return fade >= 1 / 24 ? smoothstep((page.end - time) / fade) : 1;
};

const distance: Record<CaptionPosition, CaptionPosition[]> = {
  lower: ["lower", "middle", "upper"],
  middle: ["middle", "lower", "upper"],
  upper: ["upper", "middle", "lower"],
};

const overlap = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** Keep the page at one position and consider every obstruction observed while it is on screen. */
export const trackPositions = (
  p: CaptionStyleProps,
  layout: CaptionLayout,
  width: number,
  height: number,
): CaptionPosition[] | undefined => {
  if (!p.avoid?.length || p.placement !== "safe-zone") return undefined;
  const boxes = p.avoid
    .map(({ from, to, left, top, right, bottom }) => ({
      from,
      to,
      box: {
        left: (left - 0.018) * width,
        top: (top - 0.018) * height,
        right: (right + 0.018) * width,
        bottom: (bottom + 0.018) * height,
      },
    }))
    .sort((a, b) => a.from - b.from);
  let cursor = 0;
  let active: typeof boxes = [];
  let previous = p.position;
  return layout.pages.map((page) => {
    active = active.filter((track) => track.to > page.start);
    for (; cursor < boxes.length && boxes[cursor]!.from < page.end; cursor++) {
      const track = boxes[cursor]!;
      if (track.to > page.start) active.push(track);
    }
    const occupied = active.filter((track) => track.from < page.end);
    const order = [previous, ...distance[p.position].filter((position) => position !== previous)];
    const costs = order.map((position) => {
      const band = layout.boxes[position];
      return Math.max(0, ...occupied.map((track) => overlap(band, track.box)));
    });
    previous = positionAt(p, page.start, order[costs.indexOf(Math.min(...costs))]);
    return previous;
  });
};

/** Follow the first strong letter so a spoken prefix fills from its natural reading edge. */
export function sweepClip(text: string, width: number, padding: number, fraction: number) {
  const first = text.match(/\p{L}/u)?.[0] ?? "";
  const rtl = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u.test(first);
  const remaining = (100 * (width - padding - (width - 2 * padding) * fraction)) / Math.max(1, width);
  return rtl ? `inset(-50% -25% -50% ${remaining}%)` : `inset(-50% ${remaining}% -50% -25%)`;
}
