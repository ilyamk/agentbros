import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { z } from "zod";
import { splitGraphemes } from "../../../text-split";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import { useFacesReady } from "../fit";
import { ELASTIC, elasticSchedule, fullReach, stretchLine, tensionAt } from "./elastic-plan";

export const elasticStretchSchema = z.object({
  /** The word or short headline; `\n` breaks lines, each stretching on its own. */
  text: z.string().min(1),
  /** Used instead of `text` in vertical format when non-empty. */
  verticalText: z.string(),
  face: z.enum(FACE_NAMES),
  /** Ink colour, or "auto" for the ground's readable ink. */
  ink: z.string(),
  /** Ground colour, or "transparent" to lay the block over footage. */
  ground: z.string(),
  /** Which way the word is pulled: `right` grabs the last letter, `left` the first, `up` the top. */
  direction: z.enum(["left", "right", "up"]),
  /** Direction in vertical format: `same` as `direction`, or its own (a tall frame has room to pull `up`). */
  verticalDirection: z.enum(["same", "left", "right", "up"]),
  /** Largest stretch of the grabbed letter. */
  stretch: z.number().min(1.1).max(1.6),
  /** Frame the pull starts; the word stands still before it. */
  startFrame: z.number().int().nonnegative(),
  /** Frames of the pull before the release. */
  pullFrames: z.number().int().min(4).max(60),
  /** Frames the word holds still once the wobble has died (the thumbnail). */
  holdFrames: z.number().int().min(20),
  /** Share of the safe width the longest line may take at rest. */
  width: z.number().min(0.3).max(1),
  grain: z.number().min(0).max(0.2),
});

export type ElasticStretchProps = z.infer<typeof elasticStretchSchema>;

const LINE_HEIGHT = 1.0;
/** Share of the pull the anchored end gives, so the stretched word stays in frame. */
const YIELD = 0.4;
/** Frames each line lags the one before it, so a stack wobbles like one sheet. */
const LINE_LAG = 1;

export const elasticScheduleFor = (props: ElasticStretchProps) => elasticSchedule(props.startFrame, props.pullFrames);

/** The last line lags by `LINE_LAG` a line, so the block lands that much later. */
export const elasticStretchLand = (props: ElasticStretchProps) => {
  const rows = (props.verticalText.trim() !== "" ? props.verticalText : props.text).split(/\r?\n/u).length;
  const other = props.text.split(/\r?\n/u).length;
  return elasticScheduleFor(props).land + (Math.max(rows, other) - 1) * LINE_LAG;
};

export const elasticStretchFrames = (props: ElasticStretchProps) => elasticStretchLand(props) + props.holdFrames;

/**
 * A word is grabbed at one end and pulled like rubber: its letters stretch apart unevenly, widening most at the grabbed
 * end and thinning a little, then it is released and snaps back with a damped elastic wobble that compresses past rest
 * once before it settles still. For flexibility, tension and release, a playful bounce.
 */
export const ElasticStretch: React.FC<ElasticStretchProps> = (props) =>
  useFacesReady(props.face) ? (
    <ElasticStretchBody {...props} />
  ) : (
    <Stage background={props.ground} grain={props.ground === "transparent" ? 0 : props.grain}>
      {null}
    </Stage>
  );

const ElasticStretchBody: React.FC<ElasticStretchProps> = (props) => {
  const { face, ground, width, grain } = props;
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const set = faceStyle(face);
  const uppercase = set.textTransform === "uppercase";
  const source = safe.vertical && props.verticalText.trim() !== "" ? props.verticalText : props.text;
  const direction = safe.vertical && props.verticalDirection !== "same" ? props.verticalDirection : props.direction;
  const rows = source.split(/\r?\n/u).map((line) => splitGraphemes(uppercase ? line.toUpperCase() : line));
  const glyphs = [...new Set(rows.flat())];
  const measured = useTextWidths(
    glyphs.map((g) => faceRun(face, g)),
    100,
  );
  const ink = resolveInk(props.ink, ground);
  const stageGrain = ground === "transparent" ? 0 : grain;
  if (measured === null)
    return (
      <Stage background={ground} grain={stageGrain}>
        {null}
      </Stage>
    );

  const advance = new Map(glyphs.map((g, i) => [g, (measured[i] ?? 50) / 100]));
  const widths = rows.map((row) => row.map((g) => advance.get(g) ?? 0.5));
  const rowWidths = widths.map((w) => w.reduce((sum, x) => sum + x, 0));
  const widest = Math.max(...rowWidths, 0.01);
  const blockHeight = rows.length * LINE_HEIGHT;
  const s = elasticScheduleFor(props);
  const sideways = direction !== "up";

  // Size: the rest word within the width share, and the fully pulled word within the frame (into the side margins).
  const halfRoom = safe.width / 2 + safe.side * 0.6;
  const pulledHalf = Math.max(
    ...widths.map((w, i) => rowWidths[i]! / 2 + (1 - YIELD) * fullReach(w, props.stretch)),
    0.01,
  );
  const rowWeightSum = rows.reduce((sum, _, r) => sum + (rows.length - r) / rows.length, 0);
  const tallest = blockHeight + (sideways ? 0 : 0.8 * (props.stretch - 1) * rowWeightSum);
  const cap = (safe.height * (sideways ? (safe.vertical ? 0.42 : 0.62) : 0.84)) / tallest;
  const size = Math.min(
    cap,
    (safe.width * width) / widest,
    sideways ? halfRoom / pulledHalf : Number.POSITIVE_INFINITY,
  );

  // `up`: the top line is grabbed most; each line's growth lifts the lines above it.
  const rowWeight = (r: number) => (rows.length - r) / rows.length;
  const tensions = rows.map((_, r) => tensionAt(frame - r * LINE_LAG, s));
  const lift = rows.map((_, r) => {
    let sum = 0;
    for (let q = r + 1; q < rows.length; q++) sum += 0.72 * (props.stretch - 1) * tensions[q]! * rowWeight(q);
    return sum;
  });

  return (
    <Stage background={ground} grain={stageGrain}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div
          style={{
            ...set,
            textTransform: undefined,
            fontSize: size,
            color: ink,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          {rows.map((row, r) => {
            const tension = tensions[r]!;
            const still = tension === 0;
            let letters: Array<{ x: number; sx: number; sy: number; origin: string }>;
            let rowShift = 0;
            if (direction === "up") {
              const total = rowWidths[r] || 1;
              let rest = 0;
              letters = widths[r]!.map((w) => {
                const u = (rest + w / 2) / total;
                rest += w;
                const k = rowWeight(r) * (0.6 + 0.4 * Math.sin(Math.PI * u));
                return {
                  x: 0,
                  sx: 1 - ELASTIC.thin * tension * k,
                  sy: Math.max(ELASTIC.minScale, 1 + (props.stretch - 1) * tension * k),
                  origin: "50% 82%",
                };
              });
            } else {
              const forward = direction === "right";
              const order = forward ? widths[r]! : [...widths[r]!].reverse();
              const stretched = stretchLine(order, tension, props.stretch);
              const reach = fullReach(order, props.stretch);
              const lastRow = stretched.at(-1);
              const nowReach = lastRow ? lastRow.offset + (order.at(-1) ?? 0) * (lastRow.scaleAlong - 1) : 0;
              rowShift = (forward ? -1 : 1) * YIELD * (reach === 0 ? 0 : nowReach);
              const back = forward ? stretched : [...stretched].reverse();
              letters = back.map((l) => ({
                x: forward ? l.offset : -l.offset,
                sx: l.scaleAlong,
                sy: l.scaleAcross,
                origin: forward ? "0% 60%" : "100% 60%",
              }));
            }
            return (
              <div
                key={r}
                style={{
                  display: "flex",
                  lineHeight: LINE_HEIGHT,
                  whiteSpace: "pre",
                  transform: still ? undefined : `translate(${rowShift.toFixed(4)}em, ${(-lift[r]!).toFixed(4)}em)`,
                }}
              >
                {row.map((glyph, i) => {
                  const l = letters[i]!;
                  return (
                    <span
                      key={i}
                      style={{
                        display: "inline-block",
                        transformOrigin: l.origin,
                        transform: still
                          ? undefined
                          : `translateX(${l.x.toFixed(4)}em) scale(${l.sx.toFixed(4)}, ${l.sy.toFixed(4)})`,
                      }}
                    >
                      {glyph}
                    </span>
                  );
                })}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

export const elasticStretchDefaults: ElasticStretchProps = {
  text: "SNAP BACK",
  verticalText: "SNAP\nBACK",
  face: "condensed",
  ink: "#101010",
  ground: "#FFD23F",
  direction: "right",
  verticalDirection: "up",
  stretch: 1.6,
  startFrame: 8,
  pullFrames: 14,
  holdFrames: 26,
  width: 0.9,
  grain: 0.04,
};

export const elasticStretchCues = (props: ElasticStretchProps): Cue[] => {
  const s = elasticScheduleFor(props);
  return [
    { frame: s.grab, kind: "peak", sfx: "riser", weight: "support", label: "pull starts" },
    { frame: s.release, kind: "peak", sfx: "whoosh", weight: "hero", label: "release" },
    { frame: elasticStretchLand(props), kind: "land", sfx: "none", weight: "support", label: "wobble under 1 %" },
  ];
};
