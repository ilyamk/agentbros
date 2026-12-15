/**
 * Text measuring and line breaking for the Codex replica. Every wrapped line is computed here and
 * drawn word by word at the computed x, so the layout boxes and the pixels come from one source.
 */

/** The Mac system font (SF Pro in Remotion's Chrome on macOS), then close fallbacks. */
export const SANS = 'system-ui, -apple-system, "SF Pro Text", "Helvetica Neue", Arial, sans-serif';
/** SF Mono through ui-monospace on macOS. */
export const MONO = 'ui-monospace, "SF Mono", Menlo, Monaco, monospace';

/** Extra tracking (px per glyph) the app's text shows over Chrome's system-ui at small sizes. */
export const track = (size: number, family = SANS) => (family === SANS && size <= 15 ? 0.05 : 0);

let probe: HTMLSpanElement | null | undefined;
const cache = new Map<string, number>();

/**
 * Width in CSS px of `text` set in `weight size family`, measured with a hidden DOM span (not a
 * canvas: in Chrome on macOS a large `system-ui` canvas measurement makes later small DOM text use
 * the large optical size). Outside a browser (node) it returns a rough estimate, so layout boxes
 * computed there are approximate.
 */
export const measure = (text: string, size: number, weight = 400, family = SANS): number => {
  const key = `${weight}|${size}|${family}|${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  if (probe === undefined) {
    if (typeof document !== "undefined" && document.body) {
      probe = document.createElement("span");
      probe.style.cssText = "position:absolute;left:-10000px;top:-10000px;white-space:pre;visibility:hidden;";
      document.body.appendChild(probe);
    } else probe = null;
  }
  let w: number;
  if (probe) {
    probe.style.fontFamily = family;
    probe.style.fontSize = `${size}px`;
    probe.style.fontWeight = String(weight);
    probe.style.letterSpacing = `${track(size, family)}px`;
    probe.textContent = text;
    w = probe.getBoundingClientRect().width;
  } else {
    w = text.length * size * (family === MONO ? 0.6 : 0.52);
  }
  cache.set(key, w);
  return w;
};

export type RunKind = "text" | "bold" | "code";
export type Run = { kind: RunKind; text: string };

/** Inline markup: `code` and **bold**; everything else is plain text. */
export const parseInline = (src: string): Run[] => {
  const runs: Run[] = [];
  const re = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let last = 0;
  for (const m of src.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) runs.push({ kind: "text", text: src.slice(last, i) });
    const tok = m[0];
    if (tok.startsWith("`")) runs.push({ kind: "code", text: tok.slice(1, -1) });
    else runs.push({ kind: "bold", text: tok.slice(2, -2) });
    last = i + tok.length;
  }
  if (last < src.length) runs.push({ kind: "text", text: src.slice(last) });
  return runs;
};

export type TextStyle = { size: number; weight: number; codeSize: number; codePadX: number; codeGap: number };

/** One drawn word (or code chip) on a line. `space` is the gap after it when another word follows. */
export type Piece = { kind: RunKind; text: string; x: number; w: number };
export type Line = { pieces: Piece[]; width: number };

type Word = { kind: RunKind; text: string; w: number; space: number };

const wordsOf = (runs: Run[], st: TextStyle): Word[] => {
  const out: Word[] = [];
  for (const r of runs) {
    if (r.kind === "code") {
      const w = measure(r.text, st.codeSize, 400, MONO) + st.codePadX * 2;
      out.push({ kind: "code", text: r.text, w, space: 0 });
      continue;
    }
    const weight = r.kind === "bold" ? 600 : st.weight;
    const parts = r.text.split(/(\s+)/);
    for (const part of parts) {
      if (part === "") continue;
      if (/^\s+$/.test(part)) {
        const prev = out[out.length - 1];
        const sp = measure(" ", st.size, weight) * part.replace(/\n/g, " ").length;
        if (prev) prev.space = sp;
        continue;
      }
      out.push({ kind: r.kind, text: part, w: measure(part, st.size, weight), space: 0 });
    }
  }
  // A chip touching the next word (`main`.) keeps a hairline gap so the text clears its background.
  for (let i = 0; i < out.length - 1; i++) {
    if (out[i].kind === "code" && out[i].space === 0) out[i].space = st.codeGap;
  }
  return out;
};

/** Greedy wrap (prefix-stable, so a streamed prefix wraps the same as the finished text). */
export const wrap = (src: string, maxWidth: number, st: TextStyle): Line[] => {
  const words = wordsOf(parseInline(src), st);
  const lines: Line[] = [];
  let cur: Piece[] = [];
  let x = 0;
  let pendingSpace = 0;
  for (const w of words) {
    const start = cur.length === 0 ? 0 : x + pendingSpace;
    if (cur.length > 0 && start + w.w > maxWidth) {
      lines.push({ pieces: cur, width: x });
      cur = [];
      x = 0;
      pendingSpace = 0;
    }
    const px = cur.length === 0 ? 0 : x + pendingSpace;
    cur.push({ kind: w.kind, text: w.text, x: px, w: w.w });
    x = px + w.w;
    pendingSpace = w.space;
  }
  if (cur.length > 0 || lines.length === 0) lines.push({ pieces: cur, width: x });
  return lines;
};

/** Number of words in a wrapped text, the unit streaming reveals. */
export const pieceCount = (lines: Line[]) => lines.reduce((n, l) => n + l.pieces.length, 0);

/** Words (and code chips) in inline markup, counted exactly as `wrap` splits them. */
export const countPieces = (src: string): number =>
  parseInline(src).reduce((n, r) => n + (r.kind === "code" ? 1 : r.text.split(/\s+/).filter(Boolean).length), 0);
