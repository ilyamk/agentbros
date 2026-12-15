/**
 * Pure numbers of `type-ghost-complete`: the keystroke and suggestion schedule, the caret, and line wrapping from
 * measured word widths. No React; tested in tests/type-fx-glyph.test.ts.
 */
import type { Cue } from "../../types";

/** Frames from the last typed key to the suggestion, its fade, its hold, and the accept's ink fill. */
export const GHOST_PAUSE = 4;
export const GHOST_FADE = 3;
export const GHOST_HOLD = 10;
export const GHOST_FILL = 6;
/** Frames from the end of a fill to the next keystroke. */
export const GHOST_AFTER = 5;
/** Frames one character takes to ink in during the fill. */
export const GHOST_CHAR_FILL = 2;
/** Caret blink: frames on, frames off, once the line has been idle this many frames. */
export const BLINK_ON = 15;
export const BLINK_OFF = 15;
export const BLINK_IDLE = 4;

export type GhostChar = {
  glyph: string;
  segment: number;
  /** Typed characters: frame the key lands. */
  typedAt: number | null;
  /** Suggested characters: frame the suggestion shows, and frame this character starts to ink in. */
  ghostAt: number | null;
  fillAt: number | null;
};

export type GhostSegment = { typedFrom: number; ghostAt: number | null; acceptAt: number | null; end: number };

export type GhostPlan = {
  chars: GhostChar[];
  segments: GhostSegment[];
  firstKey: number;
  /** Frame the full line is readable and still. */
  end: number;
  /** Frames something happens: keys, suggestions, accepts; the caret blinks only away from them. */
  events: number[];
};

export const ghostPlan = (
  segments: readonly { typed: readonly string[]; ghost: readonly string[] }[],
  { startFrame, framesPerChar }: { startFrame: number; framesPerChar: number },
): GhostPlan => {
  const chars: GhostChar[] = [];
  const out: GhostSegment[] = [];
  const events: number[] = [];
  let at = startFrame;
  let firstKey = Number.NaN;
  segments.forEach((segment, s) => {
    const typedFrom = at;
    let last = at;
    segment.typed.forEach((glyph, k) => {
      const key = at + Math.round(k * framesPerChar);
      if (Number.isNaN(firstKey)) firstKey = key;
      chars.push({ glyph, segment: s, typedAt: key, ghostAt: null, fillAt: null });
      events.push(key);
      last = key;
    });
    if (segment.ghost.length === 0) {
      at = last + Math.max(1, Math.round(framesPerChar));
      out.push({ typedFrom, ghostAt: null, acceptAt: null, end: last });
      return;
    }
    const ghostAt = last + GHOST_PAUSE;
    const acceptAt = ghostAt + GHOST_FADE + GHOST_HOLD;
    const n = segment.ghost.length;
    segment.ghost.forEach((glyph, j) => {
      const fillAt = acceptAt + ((GHOST_FILL - GHOST_CHAR_FILL) * j) / Math.max(1, n - 1);
      chars.push({ glyph, segment: s, typedAt: null, ghostAt, fillAt });
    });
    events.push(ghostAt, acceptAt);
    out.push({ typedFrom, ghostAt, acceptAt, end: acceptAt + GHOST_FILL });
    at = acceptAt + GHOST_FILL + GHOST_AFTER;
  });
  const end = Math.max(startFrame, ...out.map((s) => s.end));
  return { chars, segments: out, firstKey: Number.isNaN(firstKey) ? startFrame : firstKey, end, events };
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** How a character shows at a frame: hidden, typed ink, or a suggestion with its fade and fill (0 grey to 1 ink). */
export const ghostCharState = (char: GhostChar, frame: number): { visible: boolean; opacity: number; ink: number } => {
  if (char.typedAt !== null) return { visible: frame >= char.typedAt, opacity: 1, ink: 1 };
  if (char.ghostAt === null || frame < char.ghostAt) return { visible: false, opacity: 0, ink: 0 };
  const opacity = clamp01((frame - char.ghostAt + 1) / GHOST_FADE);
  const ink = char.fillAt === null ? 0 : clamp01((frame - char.fillAt) / GHOST_CHAR_FILL);
  return { visible: true, opacity, ink };
};

/** Characters before the caret: typed keys that have landed and suggestions that have been accepted. */
export const caretIndexAt = (plan: GhostPlan, frame: number): number => {
  let index = 0;
  plan.chars.forEach((char, i) => {
    const typed = char.typedAt !== null && frame >= char.typedAt;
    const accepted = char.ghostAt !== null && plan.segments[char.segment]!.acceptAt! <= frame;
    if (typed || accepted) index = i + 1;
  });
  return index;
};

/** Caret on or off: solid while things happen, blinking 15 on, 15 off once idle. Hidden before the first key's lead. */
export const caretOnAt = (plan: GhostPlan, frame: number, leadIn: number): boolean => {
  if (frame < plan.firstKey - leadIn) return false;
  const last = plan.events.filter((e) => e <= frame).reduce((a, b) => Math.max(a, b), plan.firstKey - leadIn);
  const idle = frame - last;
  if (idle < BLINK_IDLE) return true;
  return (idle - BLINK_IDLE) % (BLINK_ON + BLINK_OFF) < BLINK_ON;
};

/** Frame-relative pulse of the accept chip: 0 → 1 → 0 over six frames. */
export const chipPulse = (frame: number, acceptAt: number): number => {
  const u = (frame - acceptAt) / 6;
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
};

export type LineRange = { from: number; to: number };

/** Runs of non-space graphemes as [from, to) ranges. */
export const wordRanges = (glyphs: readonly string[]): LineRange[] => {
  const ranges: LineRange[] = [];
  let from = -1;
  glyphs.forEach((g, i) => {
    const space = g.trim() === "";
    if (!space && from < 0) from = i;
    if (space && from >= 0) {
      ranges.push({ from, to: i });
      from = -1;
    }
  });
  if (from >= 0) ranges.push({ from, to: glyphs.length });
  return ranges;
};

/**
 * Greedy wrap of words (widths in px) into lines no wider than `maxWidth`. Each line is a [from, to) grapheme range
 * from its first word's start to its last word's end; the spaces between lines are dropped, the ones inside kept.
 */
export const wrapWords = (
  words: readonly LineRange[],
  widths: readonly number[],
  space: number,
  maxWidth: number,
): LineRange[] => {
  const lines: LineRange[] = [];
  let line: LineRange | null = null;
  let used = 0;
  words.forEach((word, i) => {
    const w = widths[i] ?? 0;
    if (line && used + space * (word.from - line.to) + w <= maxWidth) {
      used += space * (word.from - line.to) + w;
      line.to = word.to;
      return;
    }
    if (line) lines.push(line);
    line = { from: word.from, to: word.to };
    used = w;
  });
  if (line) lines.push(line);
  return lines;
};

/**
 * Largest size up to `cap` at which the words wrap into at most `maxLines` lines within `maxWidth`, every word fitting;
 * widths are measured at 100 px. Steps down 3 % at a time.
 */
export const fitWrap = (
  words: readonly LineRange[],
  widths100: readonly number[],
  space100: number,
  maxWidth: number,
  cap: number,
  maxLines: number,
): { size: number; lines: LineRange[] } => {
  let size = cap;
  for (let step = 0; step < 80; step++) {
    const k = size / 100;
    const widths = widths100.map((w) => w * k);
    const lines = wrapWords(words, widths, space100 * k, maxWidth);
    if (lines.length <= maxLines && widths.every((w) => w <= maxWidth)) return { size, lines };
    size *= 0.97;
  }
  return {
    size,
    lines: wrapWords(
      words,
      widths100.map((w) => (w * size) / 100),
      (space100 * size) / 100,
      maxWidth,
    ),
  };
};

/** Line and column of a caret index: the first line that ends at or after it. */
export const caretSlot = (lines: readonly LineRange[], index: number): { line: number; column: number } => {
  for (let l = 0; l < lines.length; l++) {
    const range = lines[l]!;
    if (index <= range.to) return { line: l, column: Math.max(0, index - range.from) };
  }
  const last = lines.length - 1;
  return { line: Math.max(0, last), column: last < 0 ? 0 : lines[last]!.to - lines[last]!.from };
};

export const ghostCues = (plan: GhostPlan): Cue[] => [
  { frame: plan.firstKey, kind: "type", sfx: "click", weight: "support", label: "first keystroke" },
  ...plan.segments
    .filter((s) => s.acceptAt !== null)
    .map((s): Cue => ({
      frame: s.acceptAt!,
      kind: "click",
      sfx: "click",
      weight: "hero",
      label: "suggestion accepted",
    })),
  { frame: plan.end, kind: "reveal", sfx: "none", weight: "support", label: "line complete" },
];
