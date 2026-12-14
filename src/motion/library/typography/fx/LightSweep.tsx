import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { z } from "zod";
import { mixHex } from "../../../text-modes";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { measureText } from "@remotion/layout-utils";
import { useSharedFit } from "../fit";
import { Stage, useSafeArea } from "../Stage";
import {
  SWEEP_PATHS,
  layoutTokens,
  lightAt,
  parseMarked,
  settleAt,
  straightPath,
  sweepCues,
  sweepFrames,
  trailSamples,
  type SweepGeometry,
  type SweepTiming,
  type TokenBox,
} from "./sweep-plan";

export const lightSweepSchema = z.object({
  /** One string per line; `*word*` marks a key word that takes `accent` and stays lit. */
  lines: z.array(z.string()).min(1),
  /** Used instead of `lines` in vertical format when non-empty. */
  verticalLines: z.array(z.string()),
  face: z.enum(FACE_NAMES),
  /** Ink of lit text (6-digit hex). */
  color: z.string(),
  /** Ink of marked words (6-digit hex). */
  accent: z.string(),
  /** CSS colour, or "transparent" to lay the block over footage. */
  ground: z.string(),
  /** Opacity of text the light has not reached. */
  dimOpacity: z.number().min(0).max(0.6),
  path: z.enum(SWEEP_PATHS),
  /** "keep": passed text stays lit (the end frame is fully readable); "fade": it falls back over 14 frames. */
  trail: z.enum(["keep", "fade"]),
  /** Light radius in em. */
  radius: z.number().min(0.6).max(3),
  startFrame: z.number().int().nonnegative(),
  /** Frames the light takes to cross. */
  sweepFrames: z.number().int().min(12).max(240),
  /** Frames the light rests on each marked word (`follow-words`). */
  dwellFrames: z.number().int().min(0).max(30),
  /** Frames over which text the light missed comes up after the sweep (`keep`). */
  settleFrames: z.number().int().min(1).max(30),
  holdFrames: z.number().int().min(20),
  /** Share of the safe width the longest line may take. */
  width: z.number().min(0.3).max(1),
  grain: z.number().min(0).max(0.2),
});

export type LightSweepProps = z.infer<typeof lightSweepSchema>;

const LINE_HEIGHT = 1.14;
const WARM = "#FFD7A1";

const timingOf = (p: LightSweepProps): SweepTiming => ({
  startFrame: p.startFrame,
  sweepFrames: p.sweepFrames,
  dwellFrames: p.dwellFrames,
  settleFrames: p.settleFrames,
  holdFrames: p.holdFrames,
  trail: p.trail,
});

export const lightSweepDuration = (p: LightSweepProps): number => sweepFrames(timingOf(p)).duration;
export const lightSweepCues = (p: LightSweepProps): Cue[] => sweepCues(timingOf(p));

const hex = (c: string, fallback: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : fallback);
const px = (v: number) => `${v.toFixed(1)}px`;

/**
 * A line or short paragraph sits dimmed until a soft warm light travels across it; text under the light comes up to
 * full colour with a faint bloom, marked words take the accent, and passed text stays lit (or falls back).
 */
export const LightSweep: React.FC<LightSweepProps> = (props) => {
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const set = faceStyle(props.face);
  const upper = set.textTransform === "uppercase";
  const rows = (safe.vertical && props.verticalLines.length > 0 ? props.verticalLines : props.lines).map((row) =>
    upper ? row.toUpperCase() : row,
  );
  const tokens = rows.map(parseMarked);
  const plain = tokens.map((line) => line.map((t) => t.text).join(""));
  const cap = (safe.height * (safe.vertical ? 0.5 : 0.62)) / (rows.length * LINE_HEIGHT);
  const size = useSharedFit(
    plain.map((row) => faceRun(props.face, row)),
    safe.width * props.width,
    cap,
  );
  const flat = tokens.flat();
  if (size === null)
    return (
      <Stage background={props.ground} grain={props.grain}>
        {null}
      </Stage>
    );

  // The fit above has loaded the face for every glyph of these lines, so they are measured directly: each token's
  // place is the width of the line up to it, so kerning and spaces match the browser's own layout of the line.
  const measure = (text: string) =>
    text === "" ? 0 : (measureText({ ...faceRun(props.face, text), text, fontSize: 100 }).width * size) / 100;
  const widthOf = new Map<(typeof flat)[number], number>();
  for (const line of tokens) {
    let prefix = "";
    let before = 0;
    for (const t of line) {
      prefix += t.text;
      const after = measure(prefix);
      widthOf.set(t, after - before);
      before = after;
    }
  }
  const lineWidths = tokens.map((line) => line.reduce((s, t) => s + widthOf.get(t)!, 0));
  const boxWidth = Math.max(...lineWidths, 1);
  const lh = size * LINE_HEIGHT;
  const { boxes, height } = layoutTokens(tokens, (t) => widthOf.get(t)!, lh, boxWidth);
  const marks = boxes
    .filter((b) => b.token.marked && !b.token.space)
    .map((b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 }));
  const radius = props.radius * size;
  // Layers reach past the measured box so no glyph is ever cut by a mask edge.
  const pad = size;
  const geometry: SweepGeometry = { width: boxWidth, height, radius, lineHeight: lh, lineCount: rows.length, marks };
  const timing = timingOf(props);
  const light = lightAt(frame, props.path, geometry, timing);
  const settle = settleAt(frame, timing);
  const started = frame >= props.startFrame;

  const color = hex(props.color, "#F2EEE6");
  const accent = hex(props.accent, "#FFB443");
  const straight = props.path !== "follow-words" || marks.length === 0;
  // A straight sweep lights a band: tall enough for every line on a left-right pass.
  const ry = props.path === "left-right" || straight ? Math.max(radius * 0.85, height / 2 + size * 0.45) : radius * 0.8;

  const maskFor = (trail: "keep" | "fade"): string[] => {
    if (!started) return [];
    const layers: string[] = [];
    if (straight) {
      const { from, to } = straightPath(props.path === "diagonal" ? "diagonal" : "left-right", geometry);
      const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
      const d = { x: (to.x - from.x) / len, y: (to.y - from.y) / len };
      const angle = (Math.atan2(d.x, -d.y) * 180) / Math.PI;
      // Mask coordinates belong to the padded layer, `pad` larger than the text box on every side.
      const span = (boxWidth + pad * 2) * Math.abs(d.x) + (height + pad * 2) * Math.abs(d.y);
      const along = (p: { x: number; y: number }) => (p.x - boxWidth / 2) * d.x + (p.y - height / 2) * d.y + span / 2;
      const front = along(light);
      const feather = radius * 0.9;
      if (trail === "keep" || frame >= props.startFrame + props.sweepFrames + 14) {
        if (trail === "keep")
          layers.push(
            `linear-gradient(${angle.toFixed(2)}deg, #000 0px, #000 ${px(front - feather * 0.3)}, transparent ${px(front + feather)})`,
          );
      } else {
        const back = along(lightAt(Math.max(props.startFrame, frame - 14), props.path, geometry, timing));
        layers.push(
          `linear-gradient(${angle.toFixed(2)}deg, transparent ${px(back - feather * 0.6)}, #000 ${px(front - feather * 0.3)}, transparent ${px(front + feather)})`,
        );
      }
    } else {
      const samples = trailSamples(frame, props.path, geometry, timing, trail);
      const stride = samples.length > 48 ? 2 : 1;
      samples.forEach((s, i) => {
        if (i % stride !== 0 && i !== samples.length - 1) return;
        layers.push(
          `radial-gradient(ellipse ${px(radius)} ${px(ry)} at ${px(s.x + pad)} ${px(s.y + pad)}, rgba(0,0,0,${s.weight.toFixed(3)}) 0%, rgba(0,0,0,${(s.weight * 0.75).toFixed(3)}) 38%, transparent 100%)`,
        );
      });
    }
    return layers;
  };

  const settleLayer =
    settle > 0 ? [`linear-gradient(rgba(0,0,0,${settle.toFixed(3)}), rgba(0,0,0,${settle.toFixed(3)}))`] : [];
  const masked = (layers: string[]): React.CSSProperties => {
    const image = layers.length > 0 ? layers.join(", ") : "linear-gradient(transparent, transparent)";
    return {
      maskImage: image,
      WebkitMaskImage: image,
      maskRepeat: "no-repeat",
      WebkitMaskRepeat: "no-repeat",
      maskSize: "100% 100%",
      WebkitMaskSize: "100% 100%",
    };
  };

  const textLayer = (key: string, colourOf: (b: TokenBox) => string | null, style: React.CSSProperties) => (
    <div
      key={key}
      style={{
        position: "absolute",
        left: -pad,
        top: -pad,
        width: boxWidth + pad * 2,
        height: height + pad * 2,
        padding: pad,
        boxSizing: "border-box",
        ...style,
      }}
    >
      {tokens.map((line, r) => (
        <div key={r} style={{ height: lh, lineHeight: `${lh}px`, textAlign: "center", width: boxWidth }}>
          {line.map((token, k) => {
            const box = boxes.find((b) => b.token === token)!;
            const c = token.space ? null : colourOf(box);
            return (
              <span key={k} style={{ color: c ?? "transparent" }}>
                {token.text}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );

  const keepMask = [...maskFor("keep"), ...settleLayer];
  const litMask = props.trail === "keep" ? keepMask : maskFor("fade");
  const hotMask = [
    `radial-gradient(ellipse ${px(radius * 0.95)} ${px(Math.min(ry, radius * 1.6))} at ${px(light.x + pad)} ${px(light.y + pad)}, #000 0%, rgba(0,0,0,0.55) 40%, transparent 100%)`,
  ];
  const hot = started ? light.strength : 0;
  const glowRadius = radius * 3.2;
  const boxLeft = (safe.width + safe.side * 2 - boxWidth) / 2;
  const boxTop = safe.top + (safe.height - height) / 2;

  return (
    <Stage background={props.ground} grain={props.grain}>
      {hot > 0.01 && props.ground !== "transparent" ? (
        <AbsoluteFill
          style={{
            background: `radial-gradient(circle ${px(glowRadius)} at ${px(boxLeft + light.x)} ${px(boxTop + light.y)}, rgba(255, 214, 160, ${(0.075 * hot).toFixed(3)}), rgba(255, 214, 160, 0))`,
          }}
        />
      ) : null}
      <div
        style={{
          position: "absolute",
          left: boxLeft,
          top: boxTop,
          width: boxWidth,
          height,
          fontFamily: set.fontFamily,
          fontWeight: set.fontWeight,
          letterSpacing: set.letterSpacing,
          fontVariationSettings: set.fontVariationSettings,
          fontSize: size,
          whiteSpace: "pre",
        }}
      >
        {textLayer("dim", (b) => (b.token.marked ? accent : color), { opacity: props.dimOpacity })}
        {textLayer("lit", (b) => (b.token.marked ? (props.trail === "keep" ? accent : null) : color), masked(litMask))}
        {props.trail === "fade" ? textLayer("accent", (b) => (b.token.marked ? accent : null), masked(keepMask)) : null}
        {hot > 0.01
          ? textLayer("hot", (b) => (b.token.marked ? mixHex(accent, "#FFF4DC", 0.35) : mixHex(color, WARM, 0.45)), {
              ...masked(hotMask),
              opacity: hot,
              textShadow: `0 0 ${px(size * 0.14)} rgba(255, 200, 140, 0.5)`,
            })
          : null}
      </div>
    </Stage>
  );
};

export const lightSweepDefaults: LightSweepProps = {
  lines: ["Some ideas only show", "when the *light* finds them."],
  verticalLines: ["Some ideas", "only show", "when the *light*", "finds them."],
  face: "grotesk",
  color: "#F2EEE6",
  accent: "#FFB443",
  ground: "#0D0C0B",
  dimOpacity: 0.18,
  path: "left-right",
  trail: "keep",
  radius: 1.4,
  startFrame: 6,
  sweepFrames: 54,
  dwellFrames: 8,
  settleFrames: 10,
  holdFrames: 30,
  width: 0.86,
  grain: 0.04,
};
