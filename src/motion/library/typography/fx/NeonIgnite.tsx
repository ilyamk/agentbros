import React, { useId } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { noise2D } from "@remotion/noise";
import { z } from "zod";
import { mixHex } from "../../../text-modes";
import { splitGraphemes } from "../../../text-split";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useSharedFit } from "../fit";
import { Stage, useSafeArea } from "../Stage";
import { humDepth, neonCues, neonLevel, neonPlan, type NeonTiming } from "./neon-plan";

export const neonIgniteSchema = z.object({
  /** One string per line. */
  lines: z.array(z.string()).min(1),
  /** Used instead of `lines` in vertical format when non-empty. */
  verticalLines: z.array(z.string()),
  face: z.enum(FACE_NAMES),
  /** Colour of the gas glow (6-digit hex). */
  tubeColor: z.string(),
  /** "outline": letters drawn as tubes along their contours; "solid": filled letters lit from inside. */
  tube: z.enum(["outline", "solid"]),
  /** Wall the sign hangs on (dark brick-ish flat colour); "none" falls back to `ground`. */
  backplate: z.string(),
  /** CSS colour under everything, or "transparent" (with `backplate: "none"`) to lay the sign over footage. */
  ground: z.string(),
  /** Thin tube-holder rails and clips behind the letters. */
  mount: z.boolean(),
  /** One lit letter drops out for two frames once, before the last letter catches. */
  stutter: z.boolean(),
  seed: z.string(),
  startFrame: z.number().int().nonnegative(),
  /** Frames from the first strike to the last letter lit. */
  igniteFrames: z.number().int().min(12).max(150),
  /** Frames the lit sign holds; the last 20 are still. */
  holdFrames: z.number().int().min(20),
  /** Share of the safe width the longest line may take. */
  width: z.number().min(0.3).max(1),
  grain: z.number().min(0).max(0.2),
});

export type NeonIgniteProps = z.infer<typeof neonIgniteSchema>;

const LINE_HEIGHT = 1.08;

const setText = (face: NeonIgniteProps["face"], text: string) =>
  faceStyle(face).textTransform === "uppercase" ? text.toUpperCase() : text;

const timingOf = (p: NeonIgniteProps): NeonTiming => ({
  startFrame: p.startFrame,
  igniteFrames: p.igniteFrames,
  holdFrames: p.holdFrames,
  seed: p.seed,
  stutter: p.stutter,
});

const letterCount = (rows: readonly string[]) =>
  rows.reduce((sum, row) => sum + splitGraphemes(row).filter((g) => g.trim() !== "").length, 0);

/** The plan is made for the larger letter count of the two layouts, so duration and cues do not depend on format. */
const planFor = (p: NeonIgniteProps) => {
  // Counted after the face's case transform, as rendered ("ß" upper-cases to "SS").
  const cased = (rows: readonly string[]) => rows.map((row) => setText(p.face, row));
  const count = Math.max(letterCount(cased(p.lines)), letterCount(cased(p.verticalLines)));
  return neonPlan(count, timingOf(p));
};

export const neonIgniteDuration = (p: NeonIgniteProps): number => planFor(p).end;
export const neonIgniteCues = (p: NeonIgniteProps): Cue[] => neonCues(planFor(p));

const rgba = (hex: string, alpha: number): string => {
  const ok = /^#[0-9a-f]{6}$/i.test(hex) ? hex : "#FF3E8A";
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(ok.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${Math.min(Math.max(alpha, 0), 1).toFixed(3)})`;
};

/**
 * A neon sign strikes on: letters sit as dim, unlit glass tubes, then each catches on its own seeded schedule, two to
 * four short flickers and then lit, with a stacked glow, a pale hot core and a coloured spill on the wall that grows
 * with every lit letter; a slow hum and one optional stutter keep it alive before it holds still.
 */
export const NeonIgnite: React.FC<NeonIgniteProps> = (props) => {
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const set = faceStyle(props.face);
  const rows = safe.vertical && props.verticalLines.length > 0 ? props.verticalLines : props.lines;
  const cap = (safe.height * (safe.vertical ? 0.42 : 0.6)) / (rows.length * LINE_HEIGHT);
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, "");
  // Tubes need air between letters: neighbouring outlines must not cross.
  const tracking = `${(Number.parseFloat(set.letterSpacing) + (props.tube === "outline" ? 0.06 : 0.03)).toFixed(3)}em`;
  const size = useSharedFit(
    rows.map((row) => ({ ...faceRun(props.face, row), letterSpacing: tracking })),
    safe.width * props.width,
    cap,
  );
  const wall = props.backplate === "none" ? props.ground : props.backplate;
  if (size === null)
    return (
      <Stage background={wall} grain={props.grain}>
        {null}
      </Stage>
    );

  const plan = planFor(props);
  const hum = humDepth(plan, frame);
  const tube = /^#[0-9a-f]{6}$/i.test(props.tubeColor) ? props.tubeColor : "#FF3E8A";
  const core = mixHex(tube, "#FFFFFF", 0.66);
  const glass = mixHex(tube, "#9A9AA6", 0.55);
  const outline = props.tube === "outline";
  // Outlines come from the glyph's filled shape (dilate minus erode), so overlapping contours inside a variable font
  // never show as stray strokes the way text-stroke would draw them.
  const stroke = size * 0.032;
  const defs = (
    <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
      <defs>
        {(
          [
            ["tube", stroke / 2, stroke / 2],
            ["core", stroke * 0.17, stroke * 0.17],
          ] as const
        ).map(([name, out, inner]) => (
          <filter key={name} id={`${uid}-${name}`} x="-20%" y="-20%" width="140%" height="140%">
            <feMorphology in="SourceGraphic" operator="dilate" radius={out.toFixed(2)} result="fat" />
            <feMorphology in="SourceAlpha" operator="erode" radius={inner.toFixed(2)} result="thin" />
            <feComposite in="fat" in2="thin" operator="out" />
          </filter>
        ))}
        <filter id={`${uid}-inner`} x="-20%" y="-20%" width="140%" height="140%">
          <feMorphology in="SourceGraphic" operator="erode" radius={(stroke * 0.6).toFixed(2)} result="thin" />
          <feGaussianBlur in="thin" stdDeviation={(stroke * 0.5).toFixed(2)} />
        </filter>
      </defs>
    </svg>
  );
  const glyphs = rows.map((row) => splitGraphemes(setText(props.face, row)));

  const levels: number[] = [];
  let litSum = 0;
  let index = 0;
  const renderRow = (row: readonly string[], r: number) => (
    <div key={r} style={{ position: "relative", display: "flex", justifyContent: "center" }}>
      {props.mount ? (
        <>
          {[0.36, 0.78].map((y) => (
            <div
              key={y}
              style={{
                position: "absolute",
                left: "-0.12em",
                right: "-0.12em",
                top: `${y * 100}%`,
                height: Math.max(1.5, size * 0.008),
                background: "rgba(200, 200, 210, 0.16)",
              }}
            />
          ))}
        </>
      ) : null}
      {row.map((glyph, c) => {
        if (glyph.trim() === "")
          return (
            <span key={c} style={{ display: "inline-block" }}>
              {glyph}
            </span>
          );
        const i = index++;
        const level = neonLevel(plan, i, frame);
        const wobble = level > 0 ? 1 + 0.04 * hum * noise2D(`${props.seed}-hum`, i * 0.61, frame * 0.07) : 1;
        const glow = Math.min(1.05, level * wobble);
        levels.push(level);
        litSum += level;
        const lit = level > 0;
        const tubeLine = lit ? mixHex(glass, tube, Math.min(1, level * 1.2)) : glass;
        return (
          <span key={c} style={{ display: "inline-block", position: "relative" }}>
            {props.mount ? (
              <span
                style={{
                  position: "absolute",
                  left: "50%",
                  top: "62%",
                  width: Math.max(2, size * 0.014),
                  height: "0.2em",
                  transform: "translateX(-50%)",
                  background: "rgba(190, 190, 200, 0.22)",
                  borderRadius: 2,
                }}
              />
            ) : null}
            <span
              style={{
                position: "relative",
                display: "inline-block",
                color: lit ? tubeLine : glass,
                opacity: lit ? 1 : outline ? 0.3 : 0.14,
                filter:
                  [
                    outline ? `url(#${uid}-tube)` : "",
                    ...(lit
                      ? [
                          `drop-shadow(0 0 ${(size * 0.012).toFixed(1)}px ${rgba(tube, 0.95 * glow)})`,
                          `drop-shadow(0 0 ${(size * 0.05).toFixed(1)}px ${rgba(tube, 0.8 * glow)})`,
                          `drop-shadow(0 0 ${(size * 0.16).toFixed(1)}px ${rgba(tube, 0.6 * glow)})`,
                        ]
                      : []),
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined,
              }}
            >
              {glyph}
            </span>
            {lit ? (
              <span
                aria-hidden
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  color: core,
                  opacity: outline ? Math.min(1, level * 1.1) : 0.8 * level,
                  filter: `url(#${uid}-${outline ? "core" : "inner"})`,
                }}
              >
                {glyph}
              </span>
            ) : null}
          </span>
        );
      })}
    </div>
  );

  const block = glyphs.map(renderRow);
  const share = levels.length > 0 ? litSum / levels.length : 0;
  const breathe = 1 + 0.03 * hum * noise2D(`${props.seed}-spill`, 0, frame * 0.05);
  const spill = share * breathe;

  return (
    <Stage background={wall} grain={props.grain}>
      {defs}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div
          style={{
            position: "relative",
            fontFamily: set.fontFamily,
            fontWeight: set.fontWeight,
            letterSpacing: tracking,
            fontVariationSettings: set.fontVariationSettings,
            fontSize: size,
            lineHeight: LINE_HEIGHT,
            whiteSpace: "pre",
          }}
        >
          {spill > 0.002 ? (
            <>
              <div
                style={{
                  position: "absolute",
                  left: "-45%",
                  right: "-45%",
                  top: "-70%",
                  bottom: "-70%",
                  background: `radial-gradient(ellipse closest-side, ${rgba(tube, 0.2 * spill)}, ${rgba(tube, 0.07 * spill)} 55%, ${rgba(tube, 0)})`,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: "-20%",
                  right: "-20%",
                  top: "70%",
                  height: "1.6em",
                  background: `radial-gradient(ellipse closest-side, ${rgba(tube, 0.26 * spill)}, ${rgba(tube, 0)})`,
                }}
              />
            </>
          ) : null}
          <div style={{ position: "relative" }}>{block}</div>
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

export const neonIgniteDefaults: NeonIgniteProps = {
  lines: ["Open late"],
  verticalLines: ["Open", "late"],
  face: "grotesk",
  tubeColor: "#FF3E8A",
  tube: "outline",
  backplate: "#1A1213",
  ground: "#0A0909",
  mount: true,
  stutter: true,
  seed: "neon",
  startFrame: 6,
  igniteFrames: 48,
  holdFrames: 40,
  width: 0.8,
  grain: 0.05,
};
