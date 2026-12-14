import React, { useId } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { splitGraphemes } from "../../../text-split";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import {
  type FlowTiming,
  edgeOpacity,
  flowDuration,
  flowRevealFrame,
  guideLength,
  isFlowPath,
  marqueeOffset,
  pathGeometry,
  restOffset,
} from "./path-plan";

export const pathFlowSchema = z.object({
  text: z.string().min(1),
  /** "arc", "wave", "spiral", "s-curve", or a custom SVG path `d` drawn in a 1000-unit box (scaled uniformly). */
  path: z
    .string()
    .min(1)
    .refine(isFlowPath, { message: 'Expected "arc", "wave", "spiral", "s-curve" or a valid SVG path d' }),
  face: z.enum(FACE_NAMES),
  /** "auto" picks the ink that reads on the ground. */
  ink: z.string(),
  /** A colour, or "transparent" to lay the text over footage. */
  ground: z.string(),
  grain: z.number().min(0).max(0.2),
  /** "rest": flows in and stops; "marquee": the phrase repeats with `separator` and keeps flowing. */
  mode: z.enum(["rest", "marquee"]),
  separator: z.string(),
  /** Rest mode: share of the path the text covers (sets the size, capped by the curve). */
  fill: z.number().min(0.2).max(1),
  /** Rest mode: where the text rests, 0 at the path's start to 1 at its end (0.5 centred). */
  restAt: z.number().min(0).max(1),
  /** Draw the path as a thin line ahead of the text. */
  drawPath: z.boolean(),
  /** Colour of the drawn line; "auto" is the ink at low strength. */
  pathColour: z.string(),
  /** Glyphs fade in over this many em after the path's start. */
  fadeEm: z.number().min(0).max(6),
  /** Share of the safe area the curve may use, centred. */
  area: z.number().min(0.4).max(1),
  startFrame: z.number().int().nonnegative(),
  /** Rest mode: frames the text flows before it stops. */
  flowFrames: z.number().int().min(6).max(180),
  /** Rest mode: frames held at rest (at least 20: it is the thumbnail). */
  holdFrames: z.number().int().min(20).max(300),
  /** Marquee: path lengths a frame, and frames it runs. */
  speed: z.number().min(0.001).max(0.1),
  marqueeFrames: z.number().int().min(30).max(900),
});

export type PathFlowProps = z.infer<typeof pathFlowSchema>;

export const pathFlowTiming = (p: PathFlowProps): FlowTiming => ({
  startFrame: p.startFrame,
  flowFrames: p.flowFrames,
  holdFrames: p.holdFrames,
  mode: p.mode,
  speed: p.speed,
  marqueeFrames: p.marqueeFrames,
});

/**
 * Text set along an SVG curve with `<textPath>`. It flows in from the path's start, glyphs fading in at that edge, and
 * either glides to rest or keeps streaming as a repeated phrase. Presets are built in pixels inside the safe area, so
 * glyphs keep their shape in every format.
 */
export const PathFlow: React.FC<PathFlowProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const safe = useSafeArea();
  const id = useId().replace(/:/g, "");
  const set = faceStyle(p.face);
  const upper = set.textTransform === "uppercase";
  const phrase = splitGraphemes(upper ? p.text.toUpperCase() : p.text);
  const sep = splitGraphemes(upper ? p.separator.toUpperCase() : p.separator);
  const unit = p.mode === "marquee" ? [...phrase, ...sep] : phrase;
  const glyphSet = [...new Set(unit)];
  const measured = useTextWidths(
    [
      faceRun(p.face, p.mode === "marquee" ? p.text + p.separator : p.text),
      ...glyphSet.map((g) => ({ ...faceRun(p.face, g), text: g })),
    ],
    100,
  );
  if (measured === null)
    return (
      <Stage background={p.ground} grain={p.grain}>
        {null}
      </Stage>
    );

  const box = {
    x: safe.side + (safe.width * (1 - p.area)) / 2,
    y: safe.top + (safe.height * (1 - p.area)) / 2,
    w: safe.width * p.area,
    h: safe.height * p.area,
  };
  const geometry = pathGeometry(p.path, box);
  const L = geometry.length;
  const unitEm = measured[0]! / 100;
  const sizeByFill = p.mode === "rest" ? (L * p.fill) / Math.max(unitEm, 0.1) : geometry.maxSize;
  const size = Math.min(geometry.maxSize, sizeByFill);
  const advance = new Map(glyphSet.map((g, i) => [g, ((measured[i + 1] ?? 50) / 100) * size]));
  const unitLength = unitEm * size;
  const timing = pathFlowTiming(p);
  const copies = p.mode === "marquee" ? Math.ceil(L / Math.max(1, unitLength)) + 1 : 1;
  const glyphs = Array.from({ length: copies }, () => unit).flat();
  const textLength = unitLength * copies;
  const offset =
    p.mode === "rest"
      ? restOffset(frame, timing, textLength, (L - textLength) * p.restAt)
      : marqueeOffset(frame, timing, L, unitLength, copies);
  const ink = resolveInk(p.ink, p.ground);
  const fade = p.fadeEm * size;
  const drawn = p.drawPath ? guideLength(frame, timing, L) : 0;
  // Each glyph's centre along the path, from the measured advances (kerning aside), for its edge fade.
  let cursor = offset;
  const opacities = glyphs.map((g) => {
    const w = advance.get(g) ?? size * 0.5;
    const centre = cursor + w / 2;
    cursor += w;
    return edgeOpacity(centre, L, fade, p.mode === "marquee");
  });

  return (
    <Stage background={p.ground} grain={p.grain}>
      <AbsoluteFill>
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ overflow: "visible" }}>
          <defs>
            <path id={`flow-${id}`} d={geometry.d} />
          </defs>
          {p.drawPath && drawn > 0.5 ? (
            <path
              d={geometry.d}
              fill="none"
              stroke={p.pathColour === "auto" ? ink : p.pathColour}
              strokeOpacity={p.pathColour === "auto" ? 0.28 : 1}
              strokeWidth={Math.max(1.5, size * 0.025)}
              strokeLinecap="round"
              strokeDasharray={`${drawn.toFixed(2)} ${(L + 10).toFixed(2)}`}
            />
          ) : null}
          {frame >= p.startFrame ? (
            <text
              style={{
                fontFamily: set.fontFamily,
                fontWeight: set.fontWeight,
                letterSpacing: set.letterSpacing,
                fontVariationSettings: set.fontVariationSettings,
                fontSize: size,
                whiteSpace: "pre",
              }}
              fill={ink}
              dy={-size * 0.07}
            >
              <textPath href={`#flow-${id}`} startOffset={offset.toFixed(2)}>
                {glyphs.map((g, i) => (
                  <tspan key={i} fillOpacity={opacities[i]!.toFixed(3)}>
                    {g}
                  </tspan>
                ))}
              </textPath>
            </text>
          ) : null}
        </svg>
      </AbsoluteFill>
    </Stage>
  );
};

export const pathFlowDefaults: PathFlowProps = {
  text: "Every idea finds its line",
  path: "arc",
  face: "grotesk",
  ink: "auto",
  ground: "#F3F1EC",
  grain: 0.03,
  mode: "rest",
  separator: "  ·  ",
  fill: 0.8,
  restAt: 0.5,
  drawPath: true,
  pathColour: "auto",
  fadeEm: 1.2,
  area: 0.96,
  startFrame: 6,
  flowFrames: 40,
  holdFrames: 30,
  speed: 0.008,
  marqueeFrames: 150,
};

export const pathFlowFrames = (p: PathFlowProps): number => flowDuration(pathFlowTiming(p));

export const pathFlowCues = (p: PathFlowProps): Cue[] => [
  { frame: p.startFrame, kind: "cut", sfx: "whoosh", weight: "support", label: "text starts flowing" },
  {
    frame: flowRevealFrame(pathFlowTiming(p)),
    kind: "reveal",
    sfx: "none",
    weight: "hero",
    label: p.mode === "rest" ? "text at rest" : "text covers the path",
  },
];
