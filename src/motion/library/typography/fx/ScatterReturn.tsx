import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { z } from "zod";
import { splitGraphemes } from "../../../text-split";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import { useFacesReady } from "../fit";
import { burstPoint, scatterGlyph, scatterLandFrame, scatterPose, type Point, type ScatterGlyph } from "./scatter-plan";

export const scatterReturnSchema = z.object({
  /** The word or short headline; `\n` breaks lines. */
  text: z.string().min(1),
  /** Used instead of `text` in vertical format when non-empty. */
  verticalText: z.string(),
  face: z.enum(FACE_NAMES),
  /** Ink colour, or "auto" for the ground's readable ink. */
  ink: z.string(),
  /** Ground colour, or "transparent" to lay the block over footage. */
  ground: z.string(),
  /** `burst`: letters fly out from a point with spin and spring back. `breath`: they drift a little apart and back. */
  mode: z.enum(["burst", "breath"]),
  /** Where the impulse comes from: "seeded", or a point as shares (0..1) of the text block. */
  point: z.union([z.literal("seeded"), z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })]),
  /** Frame the word cuts on, clean. */
  startFrame: z.number().int().nonnegative(),
  /** Frame of the impulse. */
  burstFrame: z.number().int().nonnegative(),
  /** Frames the word holds still once every letter is home (the thumbnail). */
  holdFrames: z.number().int().min(20),
  seed: z.string(),
  /** Share of the safe width the longest line may take. */
  width: z.number().min(0.3).max(1),
  /** Motion blur along a letter's flight, 0 for none. */
  blur: z.number().min(0).max(1),
  grain: z.number().min(0).max(0.2),
});

export type ScatterReturnProps = z.infer<typeof scatterReturnSchema>;

const LINE_HEIGHT = 1.02;

/**
 * Keeps a flight in frame: where the letter would land beyond 70 % of the room (`room` em from the frame's centre), the
 * rest of its way is compressed smoothly toward the edge, so far letters spread along it rather than pile up.
 */
const soft = (target: number, half: number) => {
  const knee = half * 0.7;
  const over = Math.abs(target) - knee;
  if (over <= 0) return target;
  return Math.sign(target) * (knee + (half - knee) * Math.tanh(over / (half - knee)));
};
const keepInFrame = (g: ScatterGlyph, centre: Point, room: Point, k: Point): ScatterGlyph => ({
  ...g,
  dx: soft(centre.x + g.dx * k.x, room.x) - centre.x,
  dy: soft(centre.y + g.dy * k.y, room.y) - centre.y,
});

/**
 * One factor per axis for every flight of the word, so the farthest letter lands inside the room: shrinking all flights alike
 * keeps the letters spaced as they fly. Never below 0.4; what still overflows is compressed by `soft`.
 */
const burstScale = (flights: Array<{ g: ScatterGlyph; centre: Point }>, room: Point): Point => {
  const k = { x: 1, y: 1 };
  const fit = (c: number, d: number, half: number) =>
    Math.abs(d) < 1e-6 ? 1 : (d > 0 ? half - c : half + c) / Math.abs(d);
  for (const { g, centre } of flights) {
    k.x = Math.min(k.x, fit(centre.x, g.dx, room.x));
    k.y = Math.min(k.y, fit(centre.y, g.dy, room.y));
  }
  return { x: Math.max(0.4, k.x), y: Math.max(0.4, k.y) };
};

const burstAt = (props: ScatterReturnProps) => Math.max(props.burstFrame, props.startFrame);

export const scatterReturnLand = (props: ScatterReturnProps) => scatterLandFrame(burstAt(props), props.mode);

export const scatterReturnFrames = (props: ScatterReturnProps) => scatterReturnLand(props) + props.holdFrames;

/**
 * Letters burst out from an impulse point, spinning, slow by drag and spring back to their places with a slight
 * overshoot, each a frame or two apart; `mode: "breath"` drifts them gently apart and back. For an impact, a jolt of
 * energy or a word that cannot be held together, ending on the word whole and still.
 */
export const ScatterReturn: React.FC<ScatterReturnProps> = (props) =>
  useFacesReady(props.face) ? (
    <ScatterReturnBody {...props} />
  ) : (
    <Stage background={props.ground} grain={props.ground === "transparent" ? 0 : props.grain}>
      {null}
    </Stage>
  );

const ScatterReturnBody: React.FC<ScatterReturnProps> = (props) => {
  const { face, ground, mode, seed, width, grain } = props;
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const set = faceStyle(face);
  const uppercase = set.textTransform === "uppercase";
  const source = safe.vertical && props.verticalText.trim() !== "" ? props.verticalText : props.text;
  const rows = source.split(/\r?\n/u).map((line) => splitGraphemes(uppercase ? line.toUpperCase() : line));
  const glyphs = [...new Set(rows.flat())];
  const measured = useTextWidths(
    glyphs.map((g) => faceRun(face, g)),
    100,
  );
  const ink = resolveInk(props.ink, ground);
  const stageGrain = ground === "transparent" ? 0 : grain;
  if (measured === null || frame < props.startFrame)
    return (
      <Stage background={ground} grain={stageGrain}>
        {null}
      </Stage>
    );

  const advance = new Map(glyphs.map((g, i) => [g, (measured[i] ?? 50) / 100]));
  const rowWidths = rows.map((row) => row.reduce((sum, g) => sum + (advance.get(g) ?? 0.5), 0));
  const widest = Math.max(...rowWidths, 0.01);
  const blockHeight = rows.length * LINE_HEIGHT;
  const cap = (safe.height * (safe.vertical ? 0.42 : 0.6)) / blockHeight;
  // A wide frame leaves little room beside a long line, so a burst there sets the word a little narrower.
  const share = width * (mode === "burst" && !safe.vertical ? 0.8 : 1);
  const size = Math.min(cap, (safe.width * share) / widest);
  const at = props.point === "seeded" ? burstPoint(seed) : props.point;
  const origin: Point = { x: (at.x - 0.5) * widest, y: (at.y - 0.5) * blockHeight };
  const local = frame - burstAt(props);
  // Half the frame in em, less a letter's half-size, so the farthest flight still shows the whole letter.
  const room = { x: (safe.width / 2 + safe.side) / size - 0.45, y: (safe.height / 2 + safe.top) / size - 0.6 };

  const flights: Array<{ g: ScatterGlyph; centre: Point }>[] = [];
  let order = 0;
  rows.forEach((row, rowIndex) => {
    let cursor = -rowWidths[rowIndex]! / 2;
    flights.push(
      row.map((glyph) => {
        const w = advance.get(glyph) ?? 0.5;
        const centre = { x: cursor + w / 2, y: (rowIndex + 0.5) * LINE_HEIGHT - blockHeight / 2 };
        cursor += w;
        return { g: scatterGlyph(seed, glyph.trim() === "" ? -1 : order++, centre, origin, widest / 2, mode), centre };
      }),
    );
  });
  const k = burstScale(
    flights.flat().filter((_, i) => rows.flat()[i]!.trim() !== ""),
    room,
  );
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
          {rows.map((row, rowIndex) => {
            return (
              <div key={rowIndex} style={{ display: "flex", lineHeight: LINE_HEIGHT, whiteSpace: "pre" }}>
                {row.map((glyph, key) => {
                  if (glyph.trim() === "") return <span key={key}>{glyph}</span>;
                  const flight = flights[rowIndex]![key]!;
                  const g = keepInFrame(flight.g, flight.centre, room, k);
                  const pose = scatterPose(g, local, mode);
                  const before = scatterPose(g, local - 1, mode);
                  const speed = Math.hypot(pose.x - before.x, pose.y - before.y);
                  const blurPx = Math.min(10, speed * size * 0.05 * props.blur);
                  const moving = pose.x !== 0 || pose.y !== 0 || pose.rot !== 0;
                  return (
                    <span
                      key={key}
                      style={{
                        display: "inline-block",
                        transform: moving
                          ? `translate(${pose.x.toFixed(4)}em, ${pose.y.toFixed(4)}em) rotate(${pose.rot.toFixed(2)}deg) scale(${pose.scale.toFixed(4)})`
                          : undefined,
                        filter: blurPx > 0.4 ? `blur(${blurPx.toFixed(2)}px)` : undefined,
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

export const scatterReturnDefaults: ScatterReturnProps = {
  text: "Shake it up",
  verticalText: "Shake\nit up",
  face: "grotesk",
  ink: "#141414",
  ground: "#F1EEE8",
  mode: "burst",
  point: "seeded",
  startFrame: 2,
  burstFrame: 14,
  holdFrames: 30,
  seed: "scatter",
  width: 0.9,
  blur: 0.6,
  grain: 0.04,
};

export const scatterReturnCues = (props: ScatterReturnProps): Cue[] => [
  {
    frame: burstAt(props),
    kind: "hit",
    sfx: props.mode === "burst" ? "impact" : "whoosh",
    weight: "hero",
    label: props.mode === "burst" ? "letters burst" : "letters drift apart",
  },
  { frame: scatterReturnLand(props), kind: "land", sfx: "pop", weight: "support", label: "last letter home" },
];
