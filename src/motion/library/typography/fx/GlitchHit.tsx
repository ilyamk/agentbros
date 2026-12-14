import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { z } from "zod";
import { splitGraphemes } from "../../../text-split";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import { useFacesReady } from "../fit";
import { GLITCH, glitchCleanFrame, glitchState, hitWindows, scrambleLine } from "./glitch-plan";

export const glitchHitSchema = z.object({
  /** The word or short headline; `\n` breaks lines. */
  text: z.string().min(1),
  /** Used instead of `text` in vertical format when non-empty. */
  verticalText: z.string(),
  face: z.enum(FACE_NAMES),
  /** Ink colour, or "auto" for the ground's readable ink. */
  ink: z.string(),
  /** Ground colour, or "transparent" to lay the block over footage. */
  ground: z.string(),
  /** Colours of the two split copies and of the scan line. */
  red: z.string(),
  cyan: z.string(),
  scan: z.string(),
  /** Frame the clean word cuts on. */
  startFrame: z.number().int().nonnegative(),
  /** Frames of each glitch, relative to the block; each lasts 6–9 frames (seeded). */
  hits: z.array(z.number().int().nonnegative()).min(1).max(8),
  /** 1 subtle, 2 firm, 3 hard: scales the jumps, the split and the band count. */
  intensity: z.number().int().min(1).max(3),
  /** Frames the clean word holds after the last hit (the thumbnail). */
  holdFrames: z.number().int().min(GLITCH.cleanTail),
  seed: z.string(),
  /** Share of the safe width the longest line may take. */
  width: z.number().min(0.3).max(1),
  grain: z.number().min(0).max(0.2),
});

export type GlitchHitProps = z.infer<typeof glitchHitSchema>;

const LINE_HEIGHT = 1.0;
/** Bleed of every band copy around the text block, in em, so a jumping band is never cut off. */
const PAD_X = 0.6;
const PAD_Y = 0.22;

export const glitchHitFrames = (props: GlitchHitProps) =>
  Math.max(props.startFrame + 1, glitchCleanFrame(props.hits, props.seed)) + props.holdFrames;

const layerBox: React.CSSProperties = {
  position: "absolute",
  top: `${-PAD_Y}em`,
  bottom: `${-PAD_Y}em`,
  left: `${-PAD_X}em`,
  right: `${-PAD_X}em`,
  padding: `${PAD_Y}em ${PAD_X}em`,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
};

const Lines: React.FC<{ rows: string[] }> = ({ rows }) => (
  <>
    {rows.map((row, i) => (
      <div key={i} style={{ lineHeight: LINE_HEIGHT, whiteSpace: "pre" }}>
        {row}
      </div>
    ))}
  </>
);

/**
 * A clean word glitches at given frames: each hit tears it into 3–6 seeded horizontal bands that jump sideways on twos
 * with red and cyan copies split either side, one band flicks to scrambled glyphs for two frames and a thin bright scan
 * line flashes. Between hits it is one plain, still copy. For a beat drop, a system error, a hacked or broken signal.
 */
export const GlitchHit: React.FC<GlitchHitProps> = (props) =>
  useFacesReady(props.face) ? (
    <GlitchHitBody {...props} />
  ) : (
    <Stage background={props.ground} grain={props.ground === "transparent" ? 0 : props.grain}>
      {null}
    </Stage>
  );

const GlitchHitBody: React.FC<GlitchHitProps> = (props) => {
  const { face, ground, startFrame, hits, intensity, seed, width, grain } = props;
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const set = faceStyle(face);
  const uppercase = set.textTransform === "uppercase";
  const source = safe.vertical && props.verticalText.trim() !== "" ? props.verticalText : props.text;
  const rows = source.split(/\r?\n/u).map((line) => (uppercase ? line.toUpperCase() : line));
  const measured = useTextWidths(
    rows.map((row) => faceRun(face, row)),
    100,
  );
  const ink = resolveInk(props.ink, ground);
  const stageGrain = ground === "transparent" ? 0 : grain;
  if (measured === null || frame < startFrame)
    return (
      <Stage background={ground} grain={stageGrain}>
        {null}
      </Stage>
    );

  const widest = Math.max(...measured, 1);
  const cap = (safe.height * (safe.vertical ? 0.4 : 0.6)) / (rows.length * LINE_HEIGHT);
  const size = Math.min(cap, (safe.width * width * 100) / widest);
  const state = glitchState(frame, hits, seed, intensity);

  let layers: React.ReactNode = null;
  if (state) {
    const scrambled = rows.map((row, i) =>
      scrambleLine(splitGraphemes(row), `${seed}-${state.hit}-${state.local}-${i}`),
    );
    layers = (
      <>
        {state.bands.map((band, b) => {
          const clip = `inset(${(band.top * 100).toFixed(3)}% 0 ${((1 - band.bottom) * 100).toFixed(3)}% 0)`;
          const shown = b === state.scramble ? scrambled : rows;
          const copy = (colour: string, dx: number, key: string, opacity = 1) => (
            <div
              key={key}
              style={{
                ...layerBox,
                color: colour,
                clipPath: clip,
                transform: `translateX(${(band.shift + dx).toFixed(4)}em)`,
                opacity,
              }}
            >
              <Lines rows={shown} />
            </div>
          );
          return (
            <React.Fragment key={b}>
              {copy(props.red, -state.split, `r${b}`, 0.92)}
              {copy(props.cyan, state.split, `c${b}`, 0.92)}
              {copy(ink, 0, `i${b}`)}
            </React.Fragment>
          );
        })}
        {state.scan ? (
          <div
            style={{
              position: "absolute",
              left: `${-PAD_X - 0.4}em`,
              right: `${-PAD_X - 0.4}em`,
              top: `calc(${(state.scan.y * 100).toFixed(2)}% - ${Math.max(2, size * 0.011).toFixed(2)}px)`,
              height: Math.max(4, size * 0.022),
              background: props.scan,
              opacity: state.scan.alpha,
              boxShadow: `0 0 ${(size * 0.05).toFixed(1)}px ${props.scan}`,
            }}
          />
        ) : null}
      </>
    );
  }

  return (
    <Stage background={ground} grain={stageGrain}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div
          style={{
            ...set,
            textTransform: undefined,
            fontSize: size,
            position: "relative",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            color: ink,
          }}
        >
          <div style={{ visibility: state ? "hidden" : "visible", display: "contents" }}>
            <Lines rows={rows} />
          </div>
          {layers}
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

export const glitchHitDefaults: GlitchHitProps = {
  text: "SIGNAL LOST",
  verticalText: "SIGNAL\nLOST",
  face: "wide",
  ink: "#F4F6FA",
  ground: "#08090D",
  red: "#FF2A4F",
  cyan: "#22E4FF",
  scan: "#FFFFFF",
  startFrame: 4,
  hits: [14, 36],
  intensity: 2,
  holdFrames: 30,
  seed: "glitch",
  width: 0.92,
  grain: 0.04,
};

export const glitchHitCues = (props: GlitchHitProps): Cue[] => [
  ...hitWindows(props.hits, props.seed).map((w, i): Cue => ({
    frame: w.start,
    kind: "hit",
    sfx: "tick",
    weight: "support",
    label: `glitch ${i + 1}`,
  })),
  {
    frame: glitchCleanFrame(props.hits, props.seed),
    kind: "reveal",
    sfx: "none",
    weight: "hero",
    label: "word clean again",
  },
];
