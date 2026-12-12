import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cyrillicCondensedFont, cyrillicGroteskFont } from "../../../../lib/fonts-cyrillic";
import { useFittedFontSize } from "../../../text";
import { placeInSafe, shareBox } from "./shared";

export const editorialSchema = z.object({
  text: z.string().trim().min(1).max(24).default("REPLAY"),
  kicker: z.string().trim().min(1).max(26).default("FIELD NOTES   /   01"),
  accent: z.string().default("#D8FF54"),
  paper: z.string().default("#FAF5EA"),
  ink: z.string().default("#10151F"),
  anchorX: z.number().min(0).max(1920).default(540),
  anchorY: z.number().min(0).max(1920).default(1020),
  offsetX: z.number().min(-1080).max(1080).default(0),
  offsetY: z.number().min(-1920).max(1920).default(276),
  inFrames: z.number().int().min(8).max(45).default(18),
  holdFrames: z.number().int().min(1).max(450).default(43),
  exitFrames: z.number().int().min(4).max(30).default(9),
  ground: z.string().default("#101937"),
});
type Props = z.infer<typeof editorialSchema>;
export const editorialDefaults = editorialSchema.parse({});
export const editorialFrames = (p: Props) => p.inFrames + p.holdFrames + p.exitFrames;
export const width = 750,
  height = 284;
export const editorialBox = (p: Props) => shareBox(placeInSafe(p, width, height), width, height);
const clamp = (t: number) => Math.min(1, Math.max(0, t));
export const brake = (t: number) => 1 - (1 - clamp(t)) ** 3;
export const editorialState = (f: number, p: Props) => {
  const enter = clamp(f / p.inFrames),
    leave = clamp((f - p.inFrames - p.holdFrames) / p.exitFrames);
  return { enter, leave, opacity: clamp(enter * 5) * (1 - leave ** 2) };
};
export type Art = Props & ReturnType<typeof editorialState> & { size: number; kickerSize: number };
export const slug: React.CSSProperties = {
  fontFamily: cyrillicGroteskFont,
  fontSize: 26,
  fontWeight: 650,
  letterSpacing: 2,
  whiteSpace: "pre",
};
export const display: React.CSSProperties = {
  fontFamily: cyrillicCondensedFont,
  fontWeight: 900,
  whiteSpace: "pre",
  lineHeight: 1,
};
export const centre: React.CSSProperties = {
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
};

export function artwork(Design: React.FC<Art>) {
  const Editorial: React.FC<Props> = (p) => {
    const { width: output } = useVideoConfig(),
      frame = useCurrentFrame();
    const s = editorialState(frame, p),
      { x, y } = placeInSafe(p, width, height);
    const fit = useFittedFontSize({
      text: p.text,
      withinWidth: 556,
      fontFamily: cyrillicCondensedFont,
      fontWeight: 900,
    });
    const kickerFit = useFittedFontSize({
      text: p.kicker,
      withinWidth: 556,
      letterSpacing: "2px",
      fontFamily: cyrillicGroteskFont,
      fontWeight: 650,
    });
    if (fit === null || kickerFit === null) return null;
    return (
      <AbsoluteFill style={{ backgroundColor: p.ground }}>
        <div
          style={{
            position: "absolute",
            left: ((x - width / 2) * output) / 1080,
            top: ((y - height / 2) * output) / 1080,
            width,
            height,
            transformOrigin: "top left",
            transform: `scale(${output / 1080}) translateY(${-26 * s.leave ** 2}px)`,
            opacity: s.opacity,
          }}
        >
          <Design kickerSize={Math.min(26, kickerFit)} {...p} {...s} size={Math.min(196, fit)} />
        </div>
      </AbsoluteFill>
    );
  };
  return Editorial;
}
