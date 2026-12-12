import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { cropAt, MIN_SPEED, moveProgress, planMove } from "../../../lib/photo/crop";
import { serifNormalFont } from "../../../lib/fonts";
import { IMAGE_CARD_PAPER, imageCardRect, secondCardPose } from "./camera-plan";

const rect = z.object({ x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive() });

export const photoMoveSchema = z.object({
  /** The photo: a `staticFile` name ("projects/ID/assets/imported/…jpg") or a URL; "" draws a stand-in. */
  src: z.string(),
  /** Displayed (EXIF-rotated) size in pixels, from `pnpm photo:focus`. */
  imageWidth: z.number().positive(),
  imageHeight: z.number().positive(),
  /** Start and end focus boxes, normalised to the image; each grows to the frame's aspect around its centre. */
  from: rect,
  to: rect,
  /** cover: the photo fills the frame. blur: the photo may show whole over a blurred, darkened copy of itself. */
  fill: z.enum(["cover", "blur"]),
  easing: z.enum(["linear", "ease-in", "ease-out", "ease-in-out"]),
  /** Slowest motion allowed, as a share of the frame a second; a slower move is carried further along its path. */
  minSpeed: z.number().min(0),
  /** Frames the move takes; 0 = the whole sequence. */
  moveFrames: z.number().int().min(0),
  blur: z.number().min(0),
  /** How much the blurred fill is darkened, 0..1. */
  dim: z.number().min(0).max(1),
  /**
   * `full` (default): the photo is the frame. `card` (abdulah t04): the photo moves inside a card with a 1 px edge on
   * a paper ground, optionally with a second card cut on behind it at a small rotation. Numbers in camera-plan.ts.
   */
  frame: z.enum(["full", "card"]).optional(),
  /** The card as shares of the frame; absent uses `imageCardRect` (abdulah: about 0.25 W x 0.45 H in the right third). */
  card: rect.optional(),
  /** Ground around the card (abdulah: #F8F6F2) and the card's 1 px edge colour. */
  paper: z.string().optional(),
  edge: z.string().optional(),
  /** Small serif word set under the card; empty sets none. */
  caption: z.string().optional(),
  /** Frame the second card cuts on behind the first (abdulah F177, 0.4 s after the card); -1 or absent: none. */
  secondAt: z.number().int().min(-1).optional(),
  /** The second card's photo ("" draws the stand-in), its rotation in degrees (about 3) and offset in shares of the card. */
  secondSrc: z.string().optional(),
  secondRotate: z.number().min(-15).max(15).optional(),
  secondOffset: z.object({ x: z.number(), y: z.number() }).optional(),
});

export type PhotoMoveProps = z.infer<typeof photoMoveSchema>;
export const PHOTO_MOVE_FRAMES = 120;

export const photoMoveDefaults: PhotoMoveProps = {
  src: "",
  imageWidth: 4032,
  imageHeight: 3024,
  from: { x: 0.5, y: 0.1, w: 0.36, h: 0.85 },
  to: { x: 0.6, y: 0.22, w: 0.16, h: 0.3 },
  fill: "cover",
  easing: "linear",
  minSpeed: MIN_SPEED,
  moveFrames: 0,
  blur: 48,
  dim: 0.45,
};

const resolve = (src: string) => (/^(https?:|data:|\/)/.test(src) ? src : staticFile(src));

/** A coastal print with a fixed point of interest at the end of the default crop. */
const StandIn: React.FC = () => (
  <svg viewBox="0 0 400 300" preserveAspectRatio="none" style={{ width: "100%", height: "100%", display: "block" }}>
    <defs>
      <linearGradient id="evening-sky" x2="0" y2="1">
        <stop stopColor="#486375" />
        <stop offset=".62" stopColor="#e7c7a0" />
        <stop offset="1" stopColor="#bc877c" />
      </linearGradient>
    </defs>
    <rect width="400" height="300" fill="url(#evening-sky)" />
    <circle cx="292" cy="103" r="35" fill="#ff774d" />
    <path fill="#8c8881" d="M0 174L115 130L175 157L224 142L281 178L391 131L410 163V205H0Z" />
    <path fill="#43565a" d="M0 178L132 149L201 188L325 168L373 147L410 169V193H0Z" />
    <path fill="#7d9691" d="M0 190H400V300H0Z" />
    {Array.from({ length: 34 }, (_, i) => (
      <path
        key={i}
        stroke={i % 3 ? "#dbbd95" : "#eb8860"}
        strokeWidth=".8"
        d={`M${282 + 7 * Math.sin(i * 5)} ${193 + i * 2}h${7 + 19 * Math.abs(Math.cos(i * 17))}`}
      />
    ))}
    <path fill="#152e38" d="M0 298L124 251L185 199L206 169L258 152L309 158L349 192L408 212V300Z" />
    <path fill="#fae9c7" d="M247 88H266L271 155L243 159Z" />
    <path fill="#8a543d" d="M260 88H266L271 155L263 156Z" />
    <path fill="#be4429" d="M245 106H267L268 119H245Z" />
    <path fill="#102832" d="M242 84H272V90H242ZM244 74L257 65L270 74ZM248 74H266V84H248ZM255 65V58H257V65Z" />
    <path fill="#ffdd8c" d="M250 76H258V83H250Z" />
    <path fill="#ca996a" d="M185 199L206 169L258 152L226 169L232 171Z" />
    <path fill="#0e242e" d="M0 237L72 201L132 224L166 213L196 230L269 199L400 240V300H0Z" />
    <g stroke="#18323c" fill="none" strokeWidth=".9">
      <path d="M210 106q4-1 6 2q3-4 6-4M227 92q3-2 5 1q2-4 5-4M204 89q2 0 4 2q1-2 4-3" />
    </g>
  </svg>
);

/**
 * A still that moves from one crop to another (Ken Burns), zoom geometric so its rate is even, never slower than
 * `minSpeed`. With fill "blur" a photo whose aspect differs from the frame sits whole over a blurred copy.
 */
export const PhotoMove: React.FC<PhotoMoveProps> = (props) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  if (props.frame !== "card") return <PhotoFill {...props} boxWidth={width} boxHeight={height} />;
  const card = props.card ?? imageCardRect(width, height);
  const cw = card.w * width;
  const ch = card.h * height;
  const edge = props.edge ?? "rgba(20,18,14,0.22)";
  const second = secondCardPose(
    frame,
    props.secondAt ?? -1,
    props.secondRotate ?? 3,
    props.secondOffset ?? { x: 0.07, y: -0.05 },
  );
  const u = Math.min(width, height) / 1080;
  const box = (children: React.ReactNode, extra?: React.CSSProperties) => (
    <div
      style={{
        position: "absolute",
        left: card.x * width,
        top: card.y * height,
        width: cw,
        height: ch,
        overflow: "hidden",
        border: `1px solid ${edge}`,
        boxSizing: "border-box",
        background: "#0b0b0d",
        ...extra,
      }}
    >
      {children}
    </div>
  );
  return (
    <AbsoluteFill style={{ background: props.paper ?? IMAGE_CARD_PAPER, overflow: "hidden" }}>
      {second.shown
        ? box(<PhotoFill {...props} src={props.secondSrc ?? ""} fill="cover" boxWidth={cw} boxHeight={ch} still />, {
            transform: `translate(${second.x * cw}px, ${second.y * ch}px) rotate(${second.rotate}deg)`,
          })
        : null}
      {box(<PhotoFill {...props} fill="cover" boxWidth={cw} boxHeight={ch} />)}
      {props.caption ? (
        <div
          style={{
            position: "absolute",
            left: card.x * width,
            width: cw,
            top: (card.y + card.h) * height + 22 * u,
            textAlign: "center",
            fontFamily: serifNormalFont,
            fontSize: 40 * u,
            color: "#1C1A16",
          }}
        >
          {props.caption}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

/** The photo's move inside a box of `boxWidth` x `boxHeight` (the frame, or a card). `still` holds the end crop. */
const PhotoFill: React.FC<PhotoMoveProps & { boxWidth: number; boxHeight: number; still?: boolean }> = ({
  boxWidth: width,
  boxHeight: height,
  still,
  ...props
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const frames = Math.max(1, props.moveFrames || durationInFrames);
  const imageAspect = props.imageWidth / props.imageHeight;
  const move = planMove({
    from: props.from,
    to: props.to,
    imageAspect,
    frameAspect: width / height,
    fill: props.fill,
    durationSec: frames / fps,
    easing: props.easing,
    minSpeed: props.minSpeed,
  });
  const crop = cropAt(move.from, move.to, still ? 1 : moveProgress(frame / Math.max(1, frames - 1), props.easing));
  const base = width / Math.min(move.from.w, move.to.w);
  const scale = width / crop.w / base;
  const picture = (style: React.CSSProperties) =>
    props.src ? (
      <Img src={resolve(props.src)} style={{ ...style, objectFit: "cover", display: "block" }} />
    ) : (
      <div style={style}>
        <StandIn />
      </div>
    );
  return (
    <AbsoluteFill style={{ background: "#0b0b0d", overflow: "hidden" }}>
      {props.fill === "blur" ? (
        <AbsoluteFill
          style={{ filter: `blur(${props.blur}px) brightness(${1 - props.dim})`, transform: "scale(1.15)" }}
        >
          {picture({ width: "100%", height: "100%" })}
        </AbsoluteFill>
      ) : null}
      {picture({
        position: "absolute",
        left: 0,
        top: 0,
        width: base,
        height: base / imageAspect,
        transformOrigin: "0 0",
        transform: `translate(${-crop.x * (width / crop.w)}px, ${-crop.y * (height / crop.h)}px) scale(${scale})`,
      })}
    </AbsoluteFill>
  );
};
