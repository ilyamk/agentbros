/**
 * Pure numbers of `type-letter-morph`: which letters two words share (longest common subsequence), when each change
 * runs, and where each glyph stands at a frame. No React; tested in tests/type-fx-glyph.test.ts.
 */

/** Frames a shared letter glides from its old place to its new one. */
export const MORPH_GLIDE = 14;
/** Frames a letter only in the old word takes to shrink and fade. */
export const MORPH_OUT = 8;
/** Delay before a letter only in the new word grows in, and the frames it takes. */
export const MORPH_IN_DELAY = 6;
export const MORPH_IN = 8;
/** Scale an outgoing letter shrinks to and an incoming one grows from. */
export const MORPH_SMALL = 0.6;
/** Frames the first word takes to come in, letter by letter, one frame apart. */
export const MORPH_ENTER = 10;
/** Frames an incoming letter keeps the accent before it starts easing back to the ink, and the frames of that ease. */
export const MORPH_ACCENT_HOLD = 10;
export const MORPH_ACCENT_EASE = 8;
/** Frames a change takes from its start to the last letter at rest. */
export const MORPH_SPAN = Math.max(MORPH_GLIDE, MORPH_IN_DELAY + MORPH_IN);

const fold = (glyph: string, matchCase: boolean) => (matchCase ? glyph : glyph.toLocaleLowerCase());

/**
 * Pairs `[i, j]` of glyphs that `a[i]` and `b[j]` share, in order, as a longest common subsequence. Ties go to the pair
 * that keeps letters nearest their own index, so a letter that repeats moves the shorter way. Spaces never pair.
 */
export const lcsPairs = (a: readonly string[], b: readonly string[], matchCase = false): [number, number][] => {
  const n = a.length;
  const m = b.length;
  const same = (i: number, j: number) => a[i] !== " " && fold(a[i]!, matchCase) === fold(b[j]!, matchCase);
  // dp[i][j]: LCS length of a[i..] and b[j..].
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i]![j] = same(i, j) ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const pairs: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (same(i, j) && dp[i]![j] === dp[i + 1]![j + 1]! + 1) {
      // Taking this pair is optimal; skip it only if an equally long match keeps the letter closer to its index.
      const skipA = dp[i + 1]![j] === dp[i]![j];
      const skipB = dp[i]![j + 1] === dp[i]![j];
      if (skipB && j < i && same(i, j + 1)) {
        j++;
        continue;
      }
      if (skipA && i < j && same(i + 1, j)) {
        i++;
        continue;
      }
      pairs.push([i, j]);
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i++;
    else j++;
  }
  return pairs;
};

export type MorphTiming = { startFrame: number; holdFrames: number; words: number };

/** Frame each change from word k-1 to word k starts (k = 1..words-1). */
export const morphChangeFrames = ({ startFrame, holdFrames, words }: MorphTiming): number[] =>
  Array.from(
    { length: Math.max(0, words - 1) },
    (_, k) => startFrame + MORPH_ENTER + holdFrames * (k + 1) + MORPH_SPAN * k,
  );

/** Frame the last word is at rest. */
export const morphSettleFrame = (timing: MorphTiming): number =>
  timing.words <= 1 ? timing.startFrame + MORPH_ENTER : morphChangeFrames(timing).at(-1)! + MORPH_SPAN;

/** Which word shows (`from`) and which it becomes (`to`), with frames since the change began; `local` < 0 at rest. */
export const morphPhase = (frame: number, timing: MorphTiming): { from: number; to: number; local: number } => {
  const changes = morphChangeFrames(timing);
  for (let k = changes.length - 1; k >= 0; k--) {
    const at = changes[k]!;
    if (frame >= at + MORPH_SPAN) return { from: k + 1, to: k + 1, local: -1 };
    if (frame >= at) return { from: k, to: k + 1, local: frame - at };
  }
  return { from: 0, to: 0, local: -1 };
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** One glyph on screen: its word, index, x of its left edge relative to the line's centre, and its look. */
export type MorphGlyph = {
  key: string;
  glyph: string;
  x: number;
  /** Offset down, in em. */
  dy: number;
  scale: number;
  opacity: number;
  /** 0 = ink, 1 = accent. */
  accent: number;
};

export type MorphLayout = {
  /** Graphemes of each word, as set (already upper-cased if the face sets capitals). */
  glyphs: readonly (readonly string[])[];
  /** Left edge of each glyph, from the word's own left edge, in px. */
  xs: readonly (readonly number[])[];
  /** Visible width of each word, in px. */
  widths: readonly number[];
};

/**
 * Every glyph at a frame. `ease` shapes the glide (the library's STATE), `arrive` and `exit` the scale and fade; they are
 * passed in so this file needs no renderer.
 */
export const morphGlyphs = (
  frame: number,
  timing: MorphTiming,
  layout: MorphLayout,
  options: {
    matchCase: boolean;
    accentNew: boolean;
    glide: (t: number) => number;
    arrive: (t: number) => number;
    exit: (t: number) => number;
  },
): MorphGlyph[] => {
  const { from, to, local } = morphPhase(frame, timing);
  const left = (w: number) => -layout.widths[w]! / 2;
  const accentOf = (since: number) =>
    options.accentNew ? 1 - options.glide(clamp01((since - MORPH_ACCENT_HOLD) / MORPH_ACCENT_EASE)) : 0;
  if (local < 0) {
    const w = from;
    const sinceEnter = frame - timing.startFrame;
    const changes = morphChangeFrames(timing);
    // Letters that arrived in the last change keep their accent until it has eased out.
    const lastChange = w > 0 ? changes[w - 1]! : null;
    const fresh = new Set<number>();
    if (lastChange !== null) {
      const paired = new Set(lcsPairs(layout.glyphs[w - 1]!, layout.glyphs[w]!, options.matchCase).map(([, j]) => j));
      layout.glyphs[w]!.forEach((_, j) => {
        if (!paired.has(j)) fresh.add(j);
      });
    }
    return layout.glyphs[w]!.map((glyph, j) => {
      const enter = w === 0 ? options.arrive(clamp01((sinceEnter - j) / Math.max(1, MORPH_ENTER - 2))) : 1;
      return {
        key: `${w}-${j}`,
        glyph,
        x: left(w) + layout.xs[w]![j]!,
        dy: w === 0 ? (1 - enter) * 0.08 : 0,
        scale: w === 0 ? MORPH_SMALL + (1 - MORPH_SMALL) * enter : 1,
        opacity: w === 0 ? (frame < timing.startFrame ? 0 : enter) : 1,
        accent: fresh.has(j) && lastChange !== null ? accentOf(frame - lastChange - MORPH_IN_DELAY) : 0,
      };
    });
  }
  const a = layout.glyphs[from]!;
  const b = layout.glyphs[to]!;
  const pairs = lcsPairs(a, b, options.matchCase);
  const pairedA = new Map(pairs.map(([i, j]) => [i, j]));
  const pairedB = new Set(pairs.map(([, j]) => j));
  const g = options.glide(clamp01(local / MORPH_GLIDE));
  const out: MorphGlyph[] = [];
  a.forEach((glyph, i) => {
    const j = pairedA.get(i);
    const xa = left(from) + layout.xs[from]![i]!;
    if (j !== undefined) {
      const xb = left(to) + layout.xs[to]![j]!;
      const x = xa + (xb - xa) * g;
      const target = b[j]!;
      if (target === glyph) {
        out.push({ key: `${from}-${i}>${j}`, glyph, x, dy: 0, scale: 1, opacity: 1, accent: 0 });
      } else {
        // The pair differs only in case: cross-fade the two forms through the middle of the glide.
        // The pair differs only in case: a quick swap at the middle of the glide, each form dipping in scale.
        const swap = clamp01((g - 0.38) / 0.24);
        const dip = 1 - 0.12 * Math.sin(Math.PI * swap);
        if (swap < 1)
          out.push({ key: `${from}-${i}>${j}a`, glyph, x, dy: 0, scale: dip, opacity: (1 - swap) ** 2, accent: 0 });
        if (swap > 0)
          out.push({ key: `${from}-${i}>${j}b`, glyph: target, x, dy: 0, scale: dip, opacity: swap ** 0.5, accent: 0 });
      }
      return;
    }
    const t = options.exit(clamp01(local / MORPH_OUT));
    out.push({
      key: `${from}-${i}`,
      glyph,
      x: xa,
      dy: 0.03 * t,
      scale: 1 - (1 - MORPH_SMALL) * t,
      opacity: 1 - t,
      accent: 0,
    });
  });
  b.forEach((glyph, j) => {
    if (pairedB.has(j)) return;
    const t = options.arrive(clamp01((local - MORPH_IN_DELAY) / MORPH_IN));
    out.push({
      key: `${to}-${j}`,
      glyph,
      x: left(to) + layout.xs[to]![j]!,
      dy: 0,
      scale: MORPH_SMALL + (1 - MORPH_SMALL) * t,
      opacity: t,
      accent: options.accentNew ? accentOf(local - MORPH_IN_DELAY) : 0,
    });
  });
  return out;
};
