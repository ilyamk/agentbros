import { fitText, measureText } from "@remotion/layout-utils";
import { useLayoutEffect, useState } from "react";
import { continueRender, delayRender } from "remotion";
import type { FaceName } from "./faces";

/** `additionalStyles` carries what the measuring span needs beyond the font, e.g. `{ fontVariationSettings }`. */
export type TextRun = {
  text: string;
  fontFamily: string;
  fontWeight: number;
  letterSpacing?: string;
  additionalStyles?: Record<string, string>;
};

/** A face of `faces.ts`, or the monospaced face of the glyph grids. */
export type GateFace = FaceName | "mono";

const SUBSETS: ("latin" | "cyrillic")[] = ["latin", "cyrillic"];

/**
 * `@remotion/google-fonts` adds a face to `document.fonts` only once its bytes arrive, so `document.fonts.load` on a cold
 * browser can resolve before the face exists and a measurement then falls back or throws. Calling a loader again with
 * the options `faces.ts` and `lib/fonts-cyrillic.ts` used returns the same pending load, so waiting on it waits for
 * exactly the registered face. The loaders are imported lazily, so this module loads no font of its own: a block that
 * uses only other faces fetches nothing extra.
 */
const waitForFace = async (face: GateFace): Promise<unknown> => {
  if (face === "wide") {
    const [{ loadVariableFont: archivo }, { loadVariableFont: unbounded }] = await Promise.all([
      import("@remotion/google-fonts/Archivo"),
      import("@remotion/google-fonts/Unbounded"),
    ]);
    return Promise.all([
      archivo("normal", { subsets: ["latin"] }).waitUntilDone(),
      unbounded("normal", { subsets: SUBSETS }).waitUntilDone(),
    ]);
  }
  if (face === "condensed") {
    const [{ loadFont: anton }, { loadVariableFont: sofia }] = await Promise.all([
      import("@remotion/google-fonts/Anton"),
      import("@remotion/google-fonts/SofiaSansExtraCondensed"),
    ]);
    return Promise.all([
      anton("normal", { weights: ["400"], subsets: ["latin"] }).waitUntilDone(),
      sofia("normal", { subsets: SUBSETS }).waitUntilDone(),
    ]);
  }
  if (face === "serif") {
    const { loadFont } = await import("@remotion/google-fonts/InstrumentSerif");
    return loadFont("normal", { weights: ["400"], subsets: ["latin"] }).waitUntilDone();
  }
  if (face === "mono") {
    const { loadFont } = await import("@remotion/google-fonts/JetBrainsMono");
    return loadFont("normal", { weights: ["500", "700"], subsets: SUBSETS }).waitUntilDone();
  }
  const { loadVariableFont } = await import("@remotion/google-fonts/InterTight");
  return loadVariableFont("normal", { subsets: SUBSETS }).waitUntilDone();
};

/**
 * The gated face a family stack belongs to, read from its first family; null for faces registered elsewhere, which
 * load as before. Names only, so matching needs no font module.
 */
const gateOf = (family: string): GateFace | null => {
  const first = family
    .split(",")[0]!
    .trim()
    .replace(/^["']|["']$/g, "");
  if (/^Archivo$/i.test(first)) return "wide";
  if (/^Anton$/i.test(first)) return "condensed";
  if (/^Instrument Serif$/i.test(first)) return "serif";
  if (/^Inter Tight$/i.test(first)) return "grotesk";
  if (/^JetBrains Mono$/i.test(first)) return "mono";
  return null;
};

const loadAll = (runs: readonly TextRun[]): Promise<unknown> =>
  Promise.all(
    runs.map((run) => {
      const gate = gateOf(run.fontFamily);
      return (gate === null ? Promise.resolve() : waitForFace(gate).catch(() => undefined)).then(() =>
        document.fonts.load(
          `${run.additionalStyles?.fontStyle === "italic" ? "italic " : ""}${run.fontWeight} 100px ${run.fontFamily}`,
          run.text,
        ),
      );
    }),
  );

/** True once the face's files are in the document; the render waits for it. A failed load still releases the render. */
export const useFacesReady = (face: GateFace): boolean => {
  const [ready, setReady] = useState<GateFace | null>(null);
  useLayoutEffect(() => {
    const handle = delayRender(`Face ${face}`);
    let live = true;
    void waitForFace(face)
      .catch(() => undefined)
      .then(() => {
        if (live) setReady(face);
      })
      .finally(() => continueRender(handle));
    return () => {
      live = false;
      continueRender(handle);
    };
  }, [face]);
  return ready === face;
};

/**
 * One font size at which every run fits `withinWidth`, capped at `max`; null until the fonts are ready. Measuring only
 * after the load keeps layout-utils from caching a fallback face's widths.
 */
export const useSharedFit = (runs: readonly TextRun[], withinWidth: number, max: number): number | null => {
  const [size, setSize] = useState<number | null>(null);
  const key = JSON.stringify(runs);
  useLayoutEffect(() => {
    const handle = delayRender(`Fitting ${key}`);
    let live = true;
    void loadAll(runs)
      .then(() => {
        if (!live) return;
        const sizes = runs
          .filter((run) => run.text.trim() !== "")
          .map((run) => fitText({ ...run, withinWidth }).fontSize);
        setSize(Math.min(max, ...sizes));
      })
      .finally(() => continueRender(handle));
    return () => {
      live = false;
      continueRender(handle);
    };
    // `key` stands for `runs`, which callers rebuild every render, so `runs` is left out of the dependencies.
  }, [key, withinWidth, max]);
  return size;
};

/** Rendered widths of runs at one size, in pixels; null until the fonts are ready. */
export const useTextWidths = (runs: readonly TextRun[], fontSize: number): number[] | null => {
  const [widths, setWidths] = useState<number[] | null>(null);
  const key = JSON.stringify(runs);
  useLayoutEffect(() => {
    const handle = delayRender(`Measuring ${key}`);
    let live = true;
    void loadAll(runs)
      .then(() => {
        if (live) setWidths(runs.map((run) => measureText({ ...run, fontSize, validateFontIsLoaded: true }).width));
      })
      .finally(() => continueRender(handle));
    return () => {
      live = false;
      continueRender(handle);
    };
  }, [key, fontSize]);
  return widths;
};

/**
 * A font size per run so that run `i` is `targets[i]` pixels wide, capped by `caps[i]`; null until the fonts are ready.
 * One measurement at 100 px serves every run, since width scales linearly with size.
 */
export const useFitSizes = (
  runs: readonly TextRun[],
  targets: readonly number[],
  caps: readonly number[],
): number[] | null => {
  const widths = useTextWidths(runs, 100);
  if (widths === null) return null;
  return widths.map((width, index) =>
    Math.min(caps[index] ?? Number.POSITIVE_INFINITY, ((targets[index] ?? 0) * 100) / Math.max(width, 1)),
  );
};
