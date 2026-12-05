import React from "react";
import { Video } from "@remotion/media";
import { AbsoluteFill, Freeze, Img, random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cyrillicCondensedFont } from "../../../../lib/fonts-cyrillic";
import { useFittedFontSize } from "../../../text";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { LightPortrait } from "./LightPortrait";

/**
 * A strip of film slides into the bottom third: sprocket holes along both edges, a row of frames of the speaker's own
 * footage (`media`, a video under public/, sampled evenly between `fromSec` and `toSec`; or `frames`, stills), and a
 * playhead with the source timecode (m:ss) sweeping over them, the frame under it lit. Without footage the frames fall
 * back to illustrative tinted blocks. For an example, a "here's the edit" moment or a transition between parts of a story.
 * `anchorX`/`anchorY` are the strip's centre in output pixels; it stays inside the platform's safe zone.
 */
export const filmTimelineSchema = z.object({
  anchorX: z.number().min(0).max(1920).default(540),
  anchorY: z.number().min(0).max(1920).default(1330),
  /** Share of the frame width the strip spans. */
  widthShare: z.number().min(0.4).max(0.74).default(0.74),
  /** Frames visible on the strip. */
  count: z.number().int().min(3).max(9).default(5),
  /** The source video (a path under public/) the frames are sampled from; the fx compiler can fill it with the clip. */
  media: z.string().optional(),
  /** Stills (paths under public/), one per frame, used when there is no `media`. */
  frames: z.array(z.string()).max(12).optional(),
  /** Horizontal focus of the footage inside each frame (0 left, 1 right): the speaker's face. */
  focusX: z.number().min(0).max(1).default(0.5),
  /** Vertical focus (0 top, 1 bottom): the face, about a third down in a talking-head shot. */
  focusY: z.number().min(0).max(1).default(0.35),
  /** How far each frame crops in on the focus: 1 shows the picture's full height. */
  frameZoom: z.number().min(1).max(3).default(1.7),
  /** Fallback tints when neither `media` nor `frames` is given. */
  tints: z.array(z.string()).min(1).max(12).default(["#E39B6F", "#7FB2BA", "#D8C27A", "#9C8BB8", "#86A873", "#D9877A"]),
  film: z.string().default("#141316"),
  accent: z.string().default("#FF5A3C"),
  /** Source seconds the strip covers: the first frame is at `fromSec`, the last at `toSec`; the timecode shows them. */
  fromSec: z.number().min(0).max(36000).default(0),
  toSec: z.number().min(0.5).max(36000).default(12),
  seed: z.string().default("film-timeline"),
  inFrames: z.number().int().min(4).max(24).default(12),
  holdFrames: z.number().int().min(10).max(450).default(60),
  exitFrames: z.number().int().min(0).max(20).default(10),
  /** Paints a preview plate under the block; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#0b0b0c"),
});
export type FilmTimelineProps = z.infer<typeof filmTimelineSchema>;
export const filmTimelineDefaults = filmTimelineSchema.parse({});
export const filmTimelineFrames = (p: FilmTimelineProps) => p.inFrames + p.holdFrames + p.exitFrames;

/** The strip's size in px at 1080 wide, and the timecode chip's overhang above it. */
const stripSize = (p: FilmTimelineProps) => {
  const w = p.widthShare * 1080;
  return { w, h: w * 0.27, overhang: 96 };
};

/** Playhead travel: from the first frame's start to the last frame's end, as shares of the strip's width. */
const PLAYHEAD_FROM = 0.05;
const PLAYHEAD_TO = 0.95;

/**
 * Slide (px at 1080 wide; positive enters from the right, negative leaves to the left), opacity and the playhead's
 * position along the strip (0..1) at `frame`.
 */
export const filmTimelineState = (
  frame: number,
  p: FilmTimelineProps,
): { slide: number; opacity: number; playhead: number } => {
  const exitAt = p.inFrames + p.holdFrames;
  const playhead = progress(frame, p.inFrames - 4, p.holdFrames + 4, intentCurves.glide);
  if (frame < 0) return { slide: 1080, opacity: 0, playhead: 0 };
  if (p.exitFrames > 0 && frame >= exitAt) {
    const out = progress(frame, exitAt, p.exitFrames, intentCurves.snap);
    return { slide: -260 * out, opacity: 1 - out, playhead };
  }
  const t = progress(frame, 0, p.inFrames, intentCurves.brake);
  return { slide: (1 - t) * 1080, opacity: Math.min(1, t * 2.5), playhead };
};

/** The frame index under the playhead at a playhead share (0..1 of the strip). */
const frameUnder = (share: number, count: number) => Math.max(0, Math.min(count - 1, Math.floor(share * count)));

export const filmTimelineCues = (p: FilmTimelineProps): Cue[] => {
  const cues: Cue[] = [{ frame: p.inFrames, kind: "land", weight: "hero", sfx: "whoosh", label: "strip lands" }];
  let last = frameUnder(filmTimelineState(p.inFrames, p).playhead, p.count);
  for (let f = p.inFrames + 1; f < p.inFrames + p.holdFrames; f++) {
    const now = frameUnder(filmTimelineState(f, p).playhead, p.count);
    if (now !== last) cues.push({ frame: f, kind: "click", weight: "support", sfx: "tick", label: `frame ${now + 1}` });
    last = now;
  }
  return cues;
};

/** The box the strip and its timecode occupy at rest, as shares of a 1080×1920 frame. */
export const filmTimelineBox = (p: FilmTimelineProps) => {
  const { w, h, overhang } = stripSize(p);
  return {
    x: (p.anchorX - w / 2) / 1080,
    y: (p.anchorY - h / 2 - overhang) / 1920,
    w: w / 1080,
    h: (h + overhang) / 1920,
  };
};

/** Source time as m:ss (h:mm:ss past an hour). */
export const filmTimecode = (seconds: number) => {
  const whole = Math.max(0, Math.floor(seconds));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const ss = String(whole % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

/** The source second each frame shows: evenly spaced, each at its frame's own middle on the strip. */
export const filmFrameTimes = (p: Pick<FilmTimelineProps, "count" | "fromSec" | "toSec">) =>
  Array.from(
    { length: p.count },
    (_, i) => p.fromSec + ((Math.max(p.fromSec, p.toSec) - p.fromSec) * (i + 0.5)) / p.count,
  );

/** One frame of footage: a still, or the video held on its source second. */
const FootageFrame: React.FC<{
  media?: string;
  still?: string;
  atSec: number;
  focusX: number;
  focusY: number;
  zoom: number;
  lit: number;
}> = (props) => {
  const { fps } = useVideoConfig();
  // Height-driven, so the picture keeps its own aspect (a video draws to a canvas, where object-fit does not apply),
  // scaled past the frame and centred on the focus: the speaker, not the room, fills each frame.
  const fit: React.CSSProperties = {
    position: "absolute",
    left: "50%",
    top: "50%",
    height: `${props.zoom * 100}%`,
    width: "auto",
    maxWidth: "none",
    transform: `translate(${-props.focusX * 100}%, ${-props.focusY * 100}%)`,
    filter: `brightness(${(0.72 + 0.28 * props.lit).toFixed(3)})`,
  };
  return props.still ? (
    <Img src={staticFile(props.still)} style={fit} />
  ) : (
    <Freeze frame={0}>
      <Video src={staticFile(props.media!)} trimBefore={Math.round(props.atSec * fps)} muted style={fit} />
    </Freeze>
  );
};

const Thumb: React.FC<{ tint: string; seed: string; w: number; h: number; lit: number }> = ({
  tint,
  seed,
  w,
  h,
  lit,
}) => {
  const horizon = 0.55 + 0.2 * random(`${seed}-h`);
  const sx = 0.25 + 0.5 * random(`${seed}-x`);
  const sr = 0.14 + 0.1 * random(`${seed}-r`);
  return (
    <svg width={w} height={h} viewBox="0 0 100 100" preserveAspectRatio="none" style={{ display: "block" }} aria-hidden>
      <rect width={100} height={100} fill={tint} />
      <rect width={100} height={100} fill="#fff" opacity={0.18 + 0.12 * lit} />
      <rect y={horizon * 100} width={100} height={100} fill="#000" opacity={0.28} />
      <ellipse cx={sx * 100} cy={horizon * 100 - sr * 60} rx={sr * 60} ry={sr * 80} fill="#000" opacity={0.22} />
      <rect width={100} height={100} fill="#000" opacity={0.22 * (1 - lit)} />
    </svg>
  );
};

export const FilmTimeline: React.FC<FilmTimelineProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const s = filmTimelineState(frame, p);
  const { w, h } = stripSize(p);
  const W = w * unit;
  const H = h * unit;
  const band = H * 0.18;
  const holeW = H * 0.07;
  const holeH = H * 0.08;
  const holePitch = H * 0.15;
  const holes = Math.floor(W / holePitch);
  const pad = W * PLAYHEAD_FROM;
  const inner = W * (PLAYHEAD_TO - PLAYHEAD_FROM);
  const gap = H * 0.05;
  const thumbW = (inner - gap * (p.count - 1)) / p.count;
  const thumbH = H - band * 2 - H * 0.04;
  const headX = pad + inner * s.playhead;
  const under = frameUnder(s.playhead, p.count);
  // The playhead runs from the first frame's middle to the last one's, so the code under it is that frame's source time.
  const times = filmFrameTimes(p);
  const headSec =
    times[0]! +
    (times[times.length - 1]! - times[0]!) *
      Math.max(0, Math.min(1, (s.playhead * p.count - 0.5) / Math.max(1, p.count - 1)));
  const code = filmTimecode(headSec);
  const fitted = useFittedFontSize({
    text: "00:00",
    withinWidth: 150 * unit,
    fontFamily: cyrillicCondensedFont,
    fontWeight: 800,
    letterSpacing: "0.06em",
  });
  const codeSize = fitted === null ? null : Math.min(fitted, 52 * unit);
  const left = p.anchorX * unit - W / 2;
  const top = p.anchorY * unit - H / 2;
  return (
    <AbsoluteFill>
      {p.ground !== "transparent" ? (
        <AbsoluteFill style={{ backgroundColor: p.ground }}>
          <LightPortrait />
        </AbsoluteFill>
      ) : null}
      {s.opacity > 0 ? (
        <div
          style={{
            position: "absolute",
            left,
            top,
            width: W,
            height: H,
            transform: `translateX(${s.slide * unit}px)`,
            opacity: s.opacity,
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: H * 0.08,
              backgroundColor: p.film,
              opacity: 0.9,
              boxShadow: `0 ${14 * unit}px ${40 * unit}px rgba(0,0,0,0.35)`,
            }}
          />
          {[band / 2 - holeH / 2, H - band / 2 - holeH / 2].map((y, row) =>
            Array.from({ length: holes }, (_, i) => (
              <div
                key={`${row}-${i}`}
                style={{
                  position: "absolute",
                  left: (W - (holes - 1) * holePitch) / 2 + i * holePitch - holeW / 2,
                  top: y,
                  width: holeW,
                  height: holeH,
                  borderRadius: holeW * 0.3,
                  backgroundColor: "rgba(246,240,228,0.86)",
                }}
              />
            )),
          )}
          {Array.from({ length: p.count }, (_, i) => {
            const lit = i === under ? 1 : 0;
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: pad + i * (thumbW + gap),
                  top: band + H * 0.02,
                  width: thumbW,
                  height: thumbH,
                  borderRadius: H * 0.03,
                  overflow: "hidden",
                  outline: lit ? `${3 * unit}px solid ${p.accent}` : "none",
                  outlineOffset: 2 * unit,
                }}
              >
                {p.media || p.frames?.[i] ? (
                  <FootageFrame
                    media={p.media}
                    still={p.media ? undefined : p.frames![i]}
                    atSec={times[i]!}
                    focusX={p.focusX}
                    focusY={p.focusY}
                    zoom={p.frameZoom}
                    lit={lit}
                  />
                ) : (
                  <Thumb tint={p.tints[i % p.tints.length]!} seed={`${p.seed}-${i}`} w={thumbW} h={thumbH} lit={lit} />
                )}
              </div>
            );
          })}
          <div
            style={{
              position: "absolute",
              left: headX - 2 * unit,
              top: -18 * unit,
              width: 4 * unit,
              height: H + 30 * unit,
              borderRadius: 2 * unit,
              backgroundColor: p.accent,
              boxShadow: `0 0 ${10 * unit}px rgba(0,0,0,0.4)`,
            }}
          />
          {codeSize !== null ? (
            <div
              style={{
                position: "absolute",
                left: headX,
                top: -18 * unit,
                transform: "translate(-50%, -100%)",
                padding: `${codeSize * 0.26}px ${codeSize * 0.45}px ${codeSize * 0.16}px`,
                borderRadius: codeSize * 0.3,
                backgroundColor: p.accent,
                color: "#fff",
                fontFamily: cyrillicCondensedFont,
                fontWeight: 800,
                fontSize: codeSize,
                lineHeight: 1,
                letterSpacing: "0.06em",
                whiteSpace: "pre",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {code}
            </div>
          ) : null}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
