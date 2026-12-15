import React, { useLayoutEffect, useMemo, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame } from "remotion";
import { z } from "zod";
import { splitGraphemes } from "../../../text-split";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle, type FaceName } from "../faces";
import { useFacesReady, useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import {
  DOMINO,
  dominoGeometry,
  dominoSchedule,
  dominoSlots,
  dominoTicks,
  fallAngles,
  restAngles,
  riseAngles,
  slabCorners,
  type DominoGeometry,
} from "./domino-plan";

export const dominoToppleSchema = z.object({
  /** One line of text; each letter is a slab. Spaces widen the chain's gap but keep it going. */
  text: z.string().min(1),
  face: z.enum(FACE_NAMES),
  ink: z.string(),
  /** Ground colour, or "transparent" to lay the block over footage. */
  ground: z.string(),
  /** Opacity of the short contact shadow under each slab; 0 for none. */
  shadow: z.number().min(0).max(1),
  /** Frame of the push on the first letter. */
  startFrame: z.number().int().nonnegative(),
  /** Frames the fallen chain rests before it rebuilds. */
  restFrames: z.number().int().nonnegative(),
  /** `reverse`: the same letters spring back up, the last first. `swap`: `nextText` rises in their place. */
  rebuild: z.enum(["reverse", "swap"]),
  nextText: z.string(),
  /** Frames the standing word holds still at the end (the thumbnail). */
  holdFrames: z.number().int().min(20),
  /** Share of the safe width the toppled chain may take. */
  width: z.number().min(0.3).max(1),
  grain: z.number().min(0).max(0.2),
});

export type DominoToppleProps = z.infer<typeof dominoToppleSchema>;

const glyphsOf = (text: string, face: FaceName) =>
  splitGraphemes(faceStyle(face).textTransform === "uppercase" ? text.toUpperCase() : text);

const risingText = (props: DominoToppleProps) =>
  props.rebuild === "swap" && props.nextText.trim() !== "" ? props.nextText : props.text;

/**
 * The fall and rebuild schedule of a set of props; it needs no fonts. Slots are counted from the glyphs as rendered,
 * after the face's case transform ("Straße" on an upper-case face is the seven slabs of "STRASSE").
 */
export const dominoScheduleFor = (props: DominoToppleProps) => {
  const slots = dominoSlots(glyphsOf(props.text, props.face));
  return dominoSchedule({
    count: slots.count,
    wordStarts: slots.wordStarts,
    pushFrame: props.startFrame,
    restFrames: props.restFrames,
    riseCount: dominoSlots(glyphsOf(risingText(props), props.face)).count,
  });
};

export const dominoToppleFrames = (props: DominoToppleProps) => dominoScheduleFor(props).reveal + props.holdFrames;

type FaceMetrics = { capHeight: number; baseline: number };

/** Used when no 2D canvas is available: a typical display face's cap height and baseline, in em. */
export const FALLBACK_FACE_METRICS: FaceMetrics = { capHeight: 0.72, baseline: 0.8 };

/**
 * Cap height of the text's own glyphs and the baseline's depth in a line box of height 1, both in em, read from the
 * loaded face through a canvas; null until the face is ready (gated by `useFacesReady`, so a cold font is never
 * measured as its fallback). Without a 2D context it falls back to `FALLBACK_FACE_METRICS` rather than stay blank.
 */
const useFaceMetrics = (face: FaceName, texts: readonly string[]): FaceMetrics | null => {
  const facesReady = useFacesReady(face);
  const [metrics, setMetrics] = useState<{ key: string; value: FaceMetrics } | null>(null);
  const set = faceStyle(face);
  const key = `${face}|${texts.join("|")}`;
  useLayoutEffect(() => {
    if (!facesReady) return;
    const handle = delayRender(`Domino metrics ${key}`);
    let live = true;
    const font = `${set.fontWeight} 100px ${set.fontFamily}`;
    void document.fonts
      .load(font, texts.join(""))
      .catch(() => undefined)
      .then(() => {
        if (!live) return;
        const context = document.createElement("canvas").getContext("2d");
        if (!context) {
          setMetrics({ key, value: FALLBACK_FACE_METRICS });
          return;
        }
        context.font = font;
        const glyphs = texts.flatMap((t) => glyphsOf(t, face)).filter((g) => g.trim() !== "");
        const capHeight = Math.max(...glyphs.map((g) => context.measureText(g).actualBoundingBoxAscent), 1) / 100;
        const strut = context.measureText("H");
        const ascent = strut.fontBoundingBoxAscent / 100;
        const descent = strut.fontBoundingBoxDescent / 100;
        setMetrics({ key, value: { capHeight, baseline: (1 - (ascent + descent)) / 2 + ascent } });
      })
      .finally(() => continueRender(handle));
    return () => {
      live = false;
      continueRender(handle);
    };
    // `key` stands for the face and texts.
  }, [key, facesReady]);
  return facesReady && metrics?.key === key ? metrics.value : null;
};

type Chain = { glyphs: string[]; geometry: DominoGeometry };

/** Slabs of a text: the non-space glyphs, with widths from the measured advances. */
const chainOf = (text: string, face: FaceName, advance: Map<string, number>, height: number): Chain => {
  const all = glyphsOf(text, face);
  const slots = dominoSlots(all);
  const glyphs = all.filter((g) => g.trim() !== "");
  const contact = glyphs.map((_, i) =>
    i === glyphs.length - 1 ? 90 : slots.wordStarts.includes(i + 1) ? DOMINO.wordDeg : DOMINO.contactDeg,
  );
  return {
    glyphs,
    geometry: dominoGeometry(
      glyphs.map((g) => advance.get(g) ?? 0.5),
      height,
      contact,
    ),
  };
};

/** Width the chain needs: standing letters plus the last letter lying flat to the right. */
const chainExtent = (chain: Chain) => (chain.geometry.rights.at(-1) ?? 0) + chain.geometry.height * 1.5;

/**
 * Letters stand as slabs; a push tips the first about its bottom-right corner on the baseline, it strikes the next,
 * and the chain topples, each slab leaning on the next and the last lying flat. After a rest the letters spring back
 * up in reverse order (or `rebuild: "swap"` raises `nextText`). For momentum, consequence, one action setting off many.
 */
export const DominoTopple: React.FC<DominoToppleProps> = (props) => {
  const { text, face, ground, shadow, width, grain } = props;
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const set = faceStyle(face);
  const swap = props.rebuild === "swap" && props.nextText.trim() !== "";
  const texts = swap ? [text, props.nextText] : [text];
  const unique = [...new Set(texts.flatMap((t) => glyphsOf(t, face)).filter((g) => g.trim() !== ""))];
  const advances = useTextWidths(
    unique.map((g) => ({ ...faceRun(face, g), letterSpacing: "0em" })),
    100,
  );
  const metrics = useFaceMetrics(face, texts);
  const schedule = useMemo(() => dominoScheduleFor(props), [props]);
  const ink = resolveInk(props.ink, ground);
  const ready = advances !== null && metrics !== null;
  const chains = useMemo(() => {
    if (!ready) return null;
    const advance = new Map(unique.map((g, i) => [g, (advances[i] ?? 50) / 100]));
    return texts.map((t) => chainOf(t, face, advance, metrics.capHeight));
    // The chains depend on the measured values and the texts only.
  }, [ready, advances, metrics, texts.join("|"), face]);
  const rests = useMemo(() => chains?.map((c) => restAngles(c.geometry)) ?? null, [chains]);

  if (chains === null || rests === null || metrics === null)
    return (
      <Stage background={ground} grain={ground === "transparent" ? 0 : grain}>
        {null}
      </Stage>
    );

  const extent = Math.max(...chains.map(chainExtent), 1);
  const cap = safe.height * (safe.vertical ? 0.2 : 0.42);
  const size = Math.min(cap / metrics.capHeight, (safe.width * width) / extent);
  const { width: frameWidth, height: frameHeight } = {
    width: safe.width + safe.side * 2,
    height: safe.height + safe.top + safe.bottom,
  };
  const groundY = safe.top + safe.height / 2 + (metrics.capHeight * size) / 2;

  const renderChain = (chainIndex: number, angles: number[], opacity: number) => {
    const chain = chains[chainIndex];
    const { geometry } = chain;
    const standing = geometry.rights.at(-1) ?? 0;
    // Centre the standing word, shifted left by a quarter of a slab height so the toppled chain stays in frame.
    const left = frameWidth / 2 - ((standing + geometry.height * 0.5) * size) / 2;
    return (
      <div
        key={chainIndex}
        style={{ position: "absolute", left, top: groundY, fontSize: size, opacity, width: 0, height: 0 }}
      >
        {shadow > 0
          ? chain.glyphs.map((_, i) => {
              const corners = slabCorners(geometry, i, angles[i] ?? 0);
              const xs = corners.map((c) => c.x);
              const lo = Math.min(...xs);
              const hi = Math.max(...xs);
              const lying = Math.min(1, Math.abs(angles[i] ?? 0) / 90);
              return (
                <div
                  key={`s${i}`}
                  style={{
                    position: "absolute",
                    left: `${lo - 0.04}em`,
                    width: `${hi - lo + 0.08}em`,
                    top: "-0.035em",
                    height: "0.07em",
                    borderRadius: "50%",
                    backgroundColor: "#000000",
                    opacity: shadow * (0.55 + 0.45 * lying),
                    filter: `blur(${(size * (0.018 + 0.02 * lying)).toFixed(2)}px)`,
                  }}
                />
              );
            })
          : null}
        {chain.glyphs.map((glyph, i) => {
          const angle = angles[i] ?? 0;
          const w = geometry.widths[i];
          const h = geometry.height;
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: `${geometry.rights[i] - w}em`,
                top: `${-h}em`,
                width: `${w}em`,
                height: `${h}em`,
                transformOrigin: angle >= 0 ? "100% 100%" : "0% 100%",
                transform: angle === 0 ? undefined : `rotate(${angle.toFixed(3)}deg)`,
              }}
            >
              <span
                style={{
                  position: "absolute",
                  left: 0,
                  top: `${h - metrics.baseline}em`,
                  lineHeight: 1,
                  whiteSpace: "pre",
                  color: ink,
                }}
              >
                {glyph}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  let layers: React.ReactNode;
  if (frame < schedule.rebuild) {
    layers = renderChain(0, fallAngles(schedule, chains[0].geometry, frame), 1);
  } else if (!swap) {
    layers = renderChain(0, riseAngles(schedule, chains[0].geometry, rests[0], frame), 1);
  } else {
    const fade = Math.min(1, (frame - schedule.rebuild) / DOMINO.swapFade);
    layers = (
      <>
        {fade < 1 ? renderChain(0, rests[0], 1 - fade) : null}
        {renderChain(1, riseAngles(schedule, chains[1].geometry, rests[1], frame), Math.min(1, fade * 1.4))}
      </>
    );
  }

  return (
    <Stage background={ground} grain={ground === "transparent" ? 0 : grain}>
      <AbsoluteFill
        style={{ ...set, textTransform: undefined, letterSpacing: 0, width: frameWidth, height: frameHeight }}
      >
        {layers}
      </AbsoluteFill>
    </Stage>
  );
};

export const dominoToppleDefaults: DominoToppleProps = {
  text: "Momentum",
  face: "condensed",
  ink: "#16130F",
  ground: "#ECE6DA",
  shadow: 0.32,
  startFrame: 8,
  restFrames: 22,
  rebuild: "reverse",
  nextText: "",
  holdFrames: 30,
  width: 0.9,
  grain: 0.04,
};

export const dominoToppleCues = (props: DominoToppleProps): Cue[] => {
  const schedule = dominoScheduleFor(props);
  return [
    ...dominoTicks(schedule).map((frame, i): Cue => ({
      frame,
      kind: "hit",
      sfx: "tick",
      weight: "support",
      label: i === 0 ? "push" : "slab strikes the next",
    })),
    {
      frame: Math.round(schedule.land),
      kind: "land",
      sfx: "impact",
      weight: "support",
      label: "last letter lies down",
    },
    { frame: schedule.reveal, kind: "reveal", sfx: "none", weight: "hero", label: "word stands again" },
  ];
};
