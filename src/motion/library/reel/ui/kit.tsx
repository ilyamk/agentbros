import { useLayoutEffect, useState } from "react";
import { continueRender, delayRender } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../../lib/fonts";
import { checkFills } from "../../ui/UiCheckList";
import { intentCurves, progress } from "../../../timing";

/**
 * Shared helpers of Reel FX family F (interface replicas and generic UI): the iOS type stack, the tick schedule every
 * block takes, a colour mix, and a hook that fits and wraps text once its font is ready. Pure helpers are node-safe.
 */

/**
 * The iOS system face where the renderer has it (Chrome on macOS maps `system-ui` to SF Pro), else Inter. SF Pro is
 * not bundled, so a render on another OS uses Inter, a little wider: the replicas fit their text, they never clip it.
 */
export const IOS_FONT = `-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, ${primaryFont}`;

/** Timing props every family F block takes: entrance, hold after the last item, exit, all in frames. */
export const uiTimingSchema = {
  inFrames: z.number().int().min(2).max(20).default(9),
  holdFrames: z.number().int().min(10).max(450).default(36),
  exitFrames: z.number().int().min(0).max(20).default(7),
};

/**
 * Opacity of a card's content on exit: it fades over the first half of the card's exit, ahead of the card, so the
 * content never hangs as a ghost over a card that is already gone.
 */
export const exitOpacity = (frame: number, exitAt: number, exitFrames: number) =>
  exitFrames > 0 ? 1 - progress(frame, exitAt, Math.max(2, Math.ceil(exitFrames * 0.5)), intentCurves.snap) : 1;

/** Tick props: a plan's `ticks` land in `tickFrames` (one per item); without them items follow `firstAt` and `gap`. */
export const tickSchema = {
  /** Frame each item happens, relative to the block's start (a Reel FX plan ties them to spoken words). */
  tickFrames: z.array(z.number().int().min(0)).max(12).optional(),
  /** Without `tickFrames`: the first item's frame and the frames between items. */
  firstAt: z.number().int().min(0).max(120).default(14),
  gap: z.number().int().min(3).max(90).default(12),
};

/**
 * The frame of each of `count` items: `tickFrames` where given (missing items follow the last at `gap`), else from
 * `firstAt` every `gap`, never before `minFrame`. Reuses `ui-check-list`'s `checkFills`.
 */
export const itemTicks = (
  count: number,
  p: { tickFrames?: number[]; firstAt: number; gap: number },
  minFrame = 0,
): number[] =>
  checkFills({
    rows: Array.from({ length: count }, () => ({ title: "" })),
    checkAt: p.firstAt,
    gaps: [p.gap],
    tickFrames: p.tickFrames,
  }).map((f) => Math.max(minFrame, f));

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h.slice(0, 6);
  const n = Number.parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Linear mix of two `#rrggbb` colours, `t` 0..1. */
export const mixHex = (a: string, b: string, t: number): string => {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const k = Math.min(1, Math.max(0, t));
  return `rgb(${ca.map((v, i) => Math.round(v + (cb[i]! - v) * k)).join(",")})`;
};

/** Box of a block centred on its anchor, as shares of 1080×1920, from its size in output pixels. */
export const centredBox = (anchorX: number, anchorY: number, widthPx: number, heightPx: number) => ({
  x: (anchorX - widthPx / 2) / 1080,
  y: (anchorY - heightPx / 2) / 1920,
  w: widthPx / 1080,
  h: heightPx / 1920,
});

type WrapRequest = {
  texts: readonly string[];
  /** Largest size, px; the fitted size is never larger. */
  maxFontSize: number;
  /** Width a line may take, px. */
  withinWidth: number;
  fontFamily: string;
  fontWeight: number;
  /** CSS letter spacing, e.g. "-0.025em". */
  letterSpacing?: string;
  /** Optical size axis (`opsz`) the text renders at; iOS sets body text at its point size. */
  opticalSize?: number;
};

export type WrappedText = { fontSize: number; lines: string[][]; widths: number[][] };

/** Width of one line as the page lays it out, with the same font, spacing and optical size the block draws. */
const domWidth = (text: string, style: Partial<CSSStyleDeclaration>): number => {
  const span = document.createElement("span");
  Object.assign(span.style, { position: "absolute", visibility: "hidden", whiteSpace: "pre", ...style });
  span.textContent = text;
  document.body.appendChild(span);
  const width = span.getBoundingClientRect().width;
  span.remove();
  return width;
};

/**
 * Fits and wraps texts once their font is ready (null until then; rendering waits). The size is the smaller of
 * `maxFontSize` and the size at which each text's longest word fits the width, so a long word or another language
 * shrinks instead of overflowing; lines break greedily at spaces, measured in the DOM with the drawn styles.
 */
export const useWrappedText = ({
  texts,
  maxFontSize,
  withinWidth,
  fontFamily,
  fontWeight,
  letterSpacing,
  opticalSize,
}: WrapRequest): WrappedText | null => {
  const key = `${texts.join("\n")}|${maxFontSize}|${withinWidth}|${fontWeight}|${letterSpacing}|${opticalSize}`;
  const [state, setState] = useState<{ key: string; value: WrappedText } | null>(null);
  useLayoutEffect(() => {
    const handle = delayRender(`Wrapping "${texts.join(" / ")}"`);
    let live = true;
    void document.fonts
      .load(`${fontWeight} 100px ${primaryFont}`, texts.join(" "))
      .then(() => {
        if (!live) return;
        const styleAt = (fontSize: number): Partial<CSSStyleDeclaration> => ({
          fontFamily,
          fontWeight: String(fontWeight),
          fontSize: `${fontSize}px`,
          letterSpacing: letterSpacing ?? "normal",
          fontVariationSettings: opticalSize === undefined ? "normal" : `"opsz" ${opticalSize}`,
        });
        const words = texts.flatMap((t) => t.split(/\s+/).filter(Boolean));
        const widest = Math.max(1, ...words.map((w) => domWidth(w, styleAt(100))));
        const fontSize = Math.min(maxFontSize, (100 * withinWidth) / widest);
        const width = (text: string) => domWidth(text, styleAt(fontSize));
        const lines: string[][] = [];
        const widths: number[][] = [];
        for (const text of texts) {
          const out: string[] = [];
          for (const word of text.split(/\s+/).filter(Boolean)) {
            const last = out[out.length - 1];
            if (last !== undefined && width(`${last} ${word}`) <= withinWidth) out[out.length - 1] = `${last} ${word}`;
            else out.push(word);
          }
          const done = out.length ? out : [""];
          lines.push(done);
          widths.push(done.map(width));
        }
        setState({ key, value: { fontSize, lines, widths } });
      })
      .finally(() => continueRender(handle));
    return () => {
      live = false;
      continueRender(handle);
    };
  }, [key, fontFamily]);
  return state?.key === key ? state.value : null;
};

/**
 * The largest size, at most `maxFontSize`, at which every line fits `withinWidth` on one line, or null until the font
 * is ready (rendering waits). Measured in the DOM with the drawn tracking and optical size: canvas measuring (the
 * shared `useFittedLinesFontSize`) cannot resolve the `-apple-system` stack or the `opsz` axis.
 */
export const useFittedIosLines = ({
  lines,
  maxFontSize,
  withinWidth,
  fontFamily,
  fontWeight,
  letterSpacing,
  opticalSize,
}: Omit<WrapRequest, "texts"> & { lines: readonly string[] }): number | null => {
  const key = `${lines.join("\n")}|${maxFontSize}|${withinWidth}|${fontWeight}|${letterSpacing}|${opticalSize}`;
  const [state, setState] = useState<{ key: string; size: number } | null>(null);
  useLayoutEffect(() => {
    const handle = delayRender(`Fitting "${lines.join(" / ")}"`);
    let live = true;
    void document.fonts
      .load(`${fontWeight} 100px ${primaryFont}`, lines.join(" "))
      .then(() => {
        if (!live) return;
        const style: Partial<CSSStyleDeclaration> = {
          fontFamily,
          fontWeight: String(fontWeight),
          fontSize: "100px",
          letterSpacing: letterSpacing ?? "normal",
          fontVariationSettings: opticalSize === undefined ? "normal" : `"opsz" ${opticalSize}`,
        };
        const widest = Math.max(1, ...lines.filter(Boolean).map((line) => domWidth(line, style)));
        setState({ key, size: Math.min(maxFontSize, (100 * withinWidth) / widest) });
      })
      .finally(() => continueRender(handle));
    return () => {
      live = false;
      continueRender(handle);
    };
  }, [key, fontFamily]);
  return state?.key === key ? state.size : null;
};
