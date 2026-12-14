import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { z } from "zod";
import { splitGraphemes } from "../../../text-split";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import {
  SHARD_LIMITS,
  assemblePose,
  cutGlyph,
  glyphWindow,
  impactPoint,
  lastLandFrame,
  shatterPose,
  shatterSpan,
  type GlyphCut,
  type Point,
  type ShardPose,
} from "./shard-plan";

export const shardAssembleSchema = z.object({
  /** The headline; `\n` breaks lines. */
  text: z.string().min(1),
  /** Used instead of `text` in vertical format when non-empty. */
  verticalText: z.string(),
  face: z.enum(FACE_NAMES),
  /** Ink colour, or "auto" for the ground's readable ink. */
  ink: z.string(),
  /** Ground colour, or "transparent" to lay the block over footage. */
  ground: z.string(),
  /** `solid`: flat ink. `glass`: translucent fill, white edge highlight and a faint refraction offset. */
  material: z.enum(["solid", "glass"]),
  /** Colour of the seam line that traces the cuts as each glyph lands. */
  edge: z.string(),
  /** Frame the first shard leaves. */
  startFrame: z.number().int().nonnegative(),
  /** Frames the assembled headline holds still after the last shard lands (the thumbnail). */
  holdFrames: z.number().int().min(20),
  /** `shatter`: after the hold the headline bursts from a seeded impact point and falls away. */
  exit: z.enum(["shatter", "none"]),
  /** Seed of the cuts, the scatter and the impact point. */
  seed: z.string(),
  /** Share of the safe width the longest line may take. */
  width: z.number().min(0.3).max(1),
  grain: z.number().min(0).max(0.2),
});

export type ShardAssembleProps = z.infer<typeof shardAssembleSchema>;

/** Bleed of each shard's clip box around the glyph's advance box, in em, so overhanging ink is never cut off. */
const PAD_X = 0.3;
const PAD_Y = 0.3;
const LINE_HEIGHT = 1.02;

const rowsOf = (text: string, uppercase: boolean) =>
  text.split(/\r?\n/u).map((line) => splitGraphemes(uppercase ? line.toUpperCase() : line));

/** Glyphs that assemble, across every line; spaces do not count. */
export const shardGlyphCount = (text: string, uppercase = false): number =>
  rowsOf(text, uppercase)
    .flat()
    .filter((g) => g.trim() !== "").length;

/** Glyph count as rendered: the face's case transform applies first ("ß" upper-cases to "SS"). */
const countFor = (props: ShardAssembleProps) => {
  const uppercase = faceStyle(props.face).textTransform === "uppercase";
  return Math.max(
    shardGlyphCount(props.text, uppercase),
    props.verticalText.trim() ? shardGlyphCount(props.verticalText, uppercase) : 0,
  );
};

export const shardAssembleFrames = (props: ShardAssembleProps) =>
  lastLandFrame(props.startFrame, countFor(props)) + props.holdFrames + (props.exit === "shatter" ? shatterSpan() : 0);

/** Frame of the shatter, or null with `exit: "none"`. */
export const shardShatterFrame = (props: ShardAssembleProps) =>
  props.exit === "shatter" ? lastLandFrame(props.startFrame, countFor(props)) + props.holdFrames : null;

const pct = (value: number) => `${(value * 100).toFixed(3)}%`;

const clipOf = (cut: GlyphCut, index: number, growPx: number) => {
  const shard = cut.shards[index];
  return `polygon(${shard.points
    .map((p, i) => {
      const vx = shard.points[i].x - shard.centroid.x;
      const vy = shard.points[i].y - shard.centroid.y;
      const length = Math.hypot(vx, vy) || 1;
      return `calc(${pct(p.x)} + ${((vx / length) * growPx).toFixed(2)}px) calc(${pct(p.y)} + ${((vy / length) * growPx).toFixed(2)}px)`;
    })
    .join(", ")})`;
};

/**
 * The seam lines of a cut as CSS gradients: each line from the core to a rim point is the diagonal of its own bounding
 * box, drawn by a hard-stopped linear gradient whose 50 % line is that diagonal. Clipped to the glyph with
 * `background-clip: text`, the lines show only on the ink. `reach` (0..1) draws them out from the core.
 */
const seamBackground = (cut: GlyphCut, reach: number, colour: string, thickness: number) => {
  const images: string[] = [];
  const sizes: string[] = [];
  const positions: string[] = [];
  const half = thickness / 2;
  for (const rim of cut.rim) {
    const end = { x: cut.core.x + (rim.x - cut.core.x) * reach, y: cut.core.y + (rim.y - cut.core.y) * reach };
    const x0 = Math.min(cut.core.x, end.x);
    const y0 = Math.min(cut.core.y, end.y);
    const w = Math.abs(end.x - cut.core.x);
    const h = Math.abs(end.y - cut.core.y);
    const falling = (end.x - cut.core.x) * (end.y - cut.core.y) >= 0; // top-left to bottom-right
    images.push(
      `linear-gradient(${falling ? "to top right" : "to bottom right"}, transparent calc(50% - ${(half + 0.9).toFixed(2)}px), ${colour} calc(50% - ${half.toFixed(2)}px), ${colour} calc(50% + ${half.toFixed(2)}px), transparent calc(50% + ${(half + 0.9).toFixed(2)}px))`,
    );
    sizes.push(`max(${pct(w)}, 3px) max(${pct(h)}, 3px)`);
    positions.push(`${w < 0.999 ? pct(x0 / (1 - w)) : "0%"} ${h < 0.999 ? pct(y0 / (1 - h)) : "0%"}`);
  }
  return {
    backgroundImage: images.join(", "),
    backgroundSize: sizes.join(", "),
    backgroundPosition: positions.join(", "),
    backgroundRepeat: "no-repeat",
  };
};

const mix = (colour: string, share: number) =>
  `color-mix(in srgb, ${colour} ${(share * 100).toFixed(1)}%, transparent)`;

/** Paint of a glyph copy in the chosen material. */
const materialStyle = (material: "solid" | "glass", ink: string, size: number): React.CSSProperties =>
  material === "solid"
    ? { color: ink }
    : {
        color: "transparent",
        backgroundImage: `linear-gradient(165deg, ${mix(ink, 0.96)} 0%, ${mix(ink, 0.62)} 34%, ${mix(ink, 0.26)} 52%, ${mix(ink, 0.36)} 78%, ${mix(ink, 0.7)} 100%)`,
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        WebkitTextStroke: `${Math.max(1, size * 0.008).toFixed(2)}px ${mix("#FFFFFF", 0.92)}`,
        textShadow: `${(size * 0.012).toFixed(2)}px ${(size * 0.008).toFixed(2)}px 0 ${mix(ink, 0.22)}`,
      };

const layerBox: React.CSSProperties = {
  position: "absolute",
  top: `${-PAD_Y}em`,
  bottom: `${-PAD_Y}em`,
  left: `${-PAD_X}em`,
  right: `${-PAD_X}em`,
  padding: `${PAD_Y}em ${PAD_X}em`,
  whiteSpace: "pre",
};

const poseTransform = (pose: ShardPose) =>
  `translate3d(${pose.x.toFixed(4)}em, ${pose.y.toFixed(4)}em, 0) rotateX(${pose.rotX.toFixed(2)}deg) rotateY(${pose.rotY.toFixed(2)}deg) rotateZ(${pose.rotZ.toFixed(2)}deg)`;

/**
 * A headline assembles from glass shards: each glyph is cut into 4–7 seeded triangles that fly in from a scatter, tilt
 * through 3D and land with a tiny overshoot; a bright line traces the seams on landing and fades, leaving the glyph
 * whole and crisp. With `exit: "shatter"` it bursts from a seeded impact point after the hold and falls away.
 */
export const ShardAssemble: React.FC<ShardAssembleProps> = (props) => {
  const { face, ground, material, edge, startFrame, seed, width, grain } = props;
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const set = faceStyle(face);
  const uppercase = set.textTransform === "uppercase";
  const source = safe.vertical && props.verticalText.trim() !== "" ? props.verticalText : props.text;
  const rows = rowsOf(source, uppercase);
  const glyphs = [...new Set(rows.flat())];
  const measured = useTextWidths(
    [...rows.map((row) => faceRun(face, row.join(""))), ...glyphs.map((g) => faceRun(face, g))],
    100,
  );
  const ink = resolveInk(props.ink, ground);
  if (measured === null)
    return (
      <Stage background={ground} grain={grain}>
        {null}
      </Stage>
    );

  const lineWidths = measured.slice(0, rows.length);
  const glyphWidth = new Map(glyphs.map((g, i) => [g, (measured[rows.length + i] ?? 0) / 100]));
  const widest = Math.max(...lineWidths, 1);
  const cap = (safe.height * (safe.vertical ? 0.36 : 0.62)) / (rows.length * LINE_HEIGHT);
  const size = Math.min(cap, (safe.width * width * 100) / widest);
  // The same frame as the duration and cues: planned for the larger of the two layouts.
  const shatterAt = shardShatterFrame(props) ?? Number.POSITIVE_INFINITY;
  const impact = impactPoint(seed);
  const blockWidth = widest / 100;
  const blockHeight = rows.length * LINE_HEIGHT;
  const impactEm = { x: (impact.x - 0.5) * blockWidth, y: (impact.y - 0.5) * blockHeight };
  const thickness = Math.max(1.4, size * 0.007);
  const paint = materialStyle(material, ink, size);

  let order = 0;
  const renderRow = (row: string[], rowIndex: number) => {
    const rowWidth = row.reduce((sum, g) => sum + (glyphWidth.get(g) ?? 0), 0);
    let cursor = -rowWidth / 2;
    return (
      <div
        key={rowIndex}
        style={{ display: "flex", justifyContent: "center", lineHeight: LINE_HEIGHT, whiteSpace: "pre" }}
      >
        {row.map((glyph, key) => {
          const advance = glyphWidth.get(glyph) ?? 0;
          const left = cursor;
          cursor += advance;
          if (glyph.trim() === "") return <span key={key}>{glyph}</span>;
          const index = order++;
          const cut = cutGlyph(`${seed}-${rowIndex}-${key}-${glyph}`);
          const { start, land } = glyphWindow(startFrame, index);
          const boxW = advance + PAD_X * 2;
          const boxH = LINE_HEIGHT + PAD_Y * 2;
          const centreY = (rowIndex + 0.5) * LINE_HEIGHT - blockHeight / 2;
          const spacer = <span style={{ visibility: "hidden" }}>{glyph}</span>;
          let layers: React.ReactNode = null;
          if (frame >= start && (frame < land || frame >= shatterAt)) {
            const shattering = frame >= shatterAt;
            layers = cut.shards.map((shard, s) => {
              const centre: Point = {
                x: left - PAD_X + shard.centroid.x * boxW - impactEm.x,
                y: centreY - boxH / 2 + shard.centroid.y * boxH - impactEm.y,
              };
              const pose = shattering
                ? shatterPose(shard, centre, frame - shatterAt)
                : assemblePose(shard, frame - start);
              if (pose.opacity <= 0.001) return null;
              return (
                <span
                  key={s}
                  style={{
                    ...layerBox,
                    ...paint,
                    clipPath: clipOf(cut, s, 0.6),
                    transformOrigin: `${pct(shard.centroid.x)} ${pct(shard.centroid.y)}`,
                    transform: poseTransform(pose),
                    opacity: pose.opacity,
                  }}
                >
                  {glyph}
                </span>
              );
            });
          } else if (frame >= land) {
            // Landed: the whole glyph, so no hairline can show between shards. The seams flash once, tracing out
            // from the core, then fade; they crack again just before a shatter.
            const sinceLand = frame - land;
            const toShatter = shatterAt - frame;
            const glint =
              sinceLand < SHARD_LIMITS.glintFrames
                ? { reach: Math.min(1, (sinceLand + 1) / 3), alpha: (1 - sinceLand / SHARD_LIMITS.glintFrames) ** 1.4 }
                : toShatter <= 4
                  ? { reach: Math.min(1, (5 - toShatter) / 4), alpha: 0.9 }
                  : null;
            layers = (
              <>
                <span style={{ ...layerBox, ...paint }}>{glyph}</span>
                {glint ? (
                  <span
                    style={{
                      ...layerBox,
                      color: "transparent",
                      ...seamBackground(cut, glint.reach, edge, thickness),
                      WebkitBackgroundClip: "text",
                      backgroundClip: "text",
                      opacity: glint.alpha,
                    }}
                  >
                    {glyph}
                  </span>
                ) : null}
              </>
            );
          }
          return (
            <span key={key} style={{ position: "relative", display: "inline-block", perspective: "7em" }}>
              {spacer}
              {layers}
            </span>
          );
        })}
      </div>
    );
  };

  return (
    <Stage background={ground} grain={ground === "transparent" ? 0 : grain}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div
          style={{
            ...set,
            textTransform: undefined,
            fontSize: size,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          {rows.map(renderRow)}
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

export const shardAssembleDefaults: ShardAssembleProps = {
  text: "Clear as glass",
  verticalText: "Clear\nas glass",
  face: "wide",
  ink: "#EAF1FF",
  ground: "#0A0D14",
  material: "glass",
  edge: "#FFFFFF",
  startFrame: 6,
  holdFrames: 40,
  exit: "shatter",
  seed: "shards",
  width: 0.86,
  grain: 0.04,
};

export const shardAssembleCues = (props: ShardAssembleProps): Cue[] => {
  const land = lastLandFrame(props.startFrame, countFor(props));
  const shatter = shardShatterFrame(props);
  return [
    { frame: props.startFrame, kind: "peak", sfx: "whoosh", weight: "support", label: "shards fly in" },
    {
      frame: Math.max(props.startFrame, land - 4),
      kind: "reveal",
      sfx: "none",
      weight: "support",
      label: "headline reads",
    },
    { frame: land, kind: "land", sfx: "glass", weight: "hero", label: "last shard lands" },
    ...(shatter === null
      ? []
      : [
          {
            frame: shatter,
            kind: "hit" as const,
            sfx: "glass" as const,
            weight: "support" as const,
            label: "headline shatters",
          },
        ]),
  ];
};
