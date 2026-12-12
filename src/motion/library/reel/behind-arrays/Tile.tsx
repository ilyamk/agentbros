import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import {
  BookOpen,
  Briefcase,
  Calendar,
  Camera,
  Code,
  Coffee,
  Dumbbell,
  Gamepad2,
  Globe,
  Heart,
  Lightbulb,
  Mail,
  MapPin,
  Mic,
  Palette,
  Pencil,
  Rocket,
  ShoppingBag,
  Sparkles,
  Star,
  Target,
  Users,
  Video,
  Zap,
} from "lucide-static";
import { primaryFont } from "../../../../lib/fonts";
import { useFittedLinesFontSize } from "../../../text";
import { intendedOverflow } from "../../overflow";
import { PrintPortrait } from "../../scenes/PrintPortrait";
import { TONES, type ArrayItem, type IconKey } from "./array-plan";

/** lucide-static (ISC) SVG strings by the family's icon keys. */
const ICONS: Record<Exclude<IconKey, "none">, string> = {
  rocket: Rocket,
  camera: Camera,
  video: Video,
  mic: Mic,
  heart: Heart,
  star: Star,
  zap: Zap,
  globe: Globe,
  mail: Mail,
  calendar: Calendar,
  book: BookOpen,
  coffee: Coffee,
  bag: ShoppingBag,
  game: Gamepad2,
  palette: Palette,
  code: Code,
  pin: MapPin,
  bulb: Lightbulb,
  target: Target,
  users: Users,
  sparkles: Sparkles,
  briefcase: Briefcase,
  dumbbell: Dumbbell,
  pencil: Pencil,
};

/** An icon as an image (a data URL of the lucide SVG with its stroke in `ink`), so no markup is injected. */
export const iconSrc = (icon: IconKey, ink: string): string | null => {
  if (icon === "none") return null;
  const svg = ICONS[icon].replace(/currentColor/g, ink).replace(/stroke-width="2"/, 'stroke-width="2.2"');
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
};

/** An item image's URL: a data: or http(s) URL as given, a public/ path through staticFile. */
export const imageSrc = (src: string): string =>
  /^(?:data:|https?:)/.test(src) ? src : staticFile(src.replace(/^\/+/, ""));

/** One label size for every tile of an array (the smallest fit), capped and floored so it reads at half size. */
export const useTileLabelSize = (labels: readonly string[], tileWidth: number, max: number): number | null => {
  const fitted = useFittedLinesFontSize({
    lines: labels.length ? labels : ["A"],
    withinWidth: tileWidth * 0.84,
    fontFamily: primaryFont,
    fontWeight: 700,
  });
  return fitted === null ? null : Math.min(max, fitted);
};

/**
 * A generic rounded tile: a colour field with a flat icon on top, the label under it. `w` is its width in px; it is
 * 1.12 times as tall. Drawn centred on (x, y) with the given scale, opacity and blur, so arrays only place it.
 */
export const Tile: React.FC<{
  item: ArrayItem;
  x: number;
  y: number;
  w: number;
  scale: number;
  opacity: number;
  rotate?: number;
  blur?: number;
  tone: keyof typeof TONES;
  labelSize: number;
  /** 0–1: an accent outline and glow for the chosen tile. */
  highlight?: number;
  accent?: string;
  /** A darkening wash, 0–1, for the tiles not chosen. */
  dim?: number;
  /** Height as a multiple of the width (1.12 a square-ish tile, 2 a tall card). */
  aspect?: number;
  /** The tile reaches past the safe zone by design (an array with `bounds: "frame"`, or a strip's edge). */
  overflow?: boolean;
}> = ({
  item,
  x,
  y,
  w,
  scale,
  opacity,
  rotate = 0,
  blur = 0,
  tone,
  labelSize,
  highlight = 0,
  accent,
  dim = 0,
  aspect = 1.12,
  overflow = false,
}) => {
  const t = TONES[tone];
  const h = w * aspect;
  const radius = w * 0.2;
  // A tall card (aspect 1.6 and up) puts its label on top, so it reads while the shoulders still cover the bottom.
  const tall = aspect >= 1.6;
  const field = tall ? w * 0.7 : Math.min(w * 0.62, h - labelSize * 2.1);
  const src = iconSrc(item.icon, t.iconInk);
  const ring = accent ?? item.color;
  const chip = (
    <div
      style={{
        width: field,
        height: tall ? h - labelSize * 1.6 - w * 0.3 : field,
        borderRadius: field * 0.24,
        background: `linear-gradient(160deg, ${item.color}, ${item.color}bb)`,
        overflow: "hidden",
        display: "flex",
        alignItems: tall ? "flex-start" : "center",
        justifyContent: "center",
        paddingTop: tall ? field * 0.18 : 0,
        boxSizing: "border-box",
      }}
    >
      {item.src ? (
        <Img
          src={imageSrc(item.src)}
          style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }}
        />
      ) : src ? (
        <Img src={src} style={{ width: field * 0.56, height: field * 0.56 }} />
      ) : null}
    </div>
  );
  const label = (
    <div
      style={{
        fontFamily: primaryFont,
        fontWeight: 700,
        fontSize: labelSize,
        lineHeight: 1,
        color: t.ink,
        whiteSpace: "pre",
        letterSpacing: "-0.01em",
      }}
    >
      {item.label}
    </div>
  );
  return (
    <div
      {...intendedOverflow(overflow, "array item past the safe zone by design (bounds frame or a strip's edge)")}
      style={{
        position: "absolute",
        left: x - w / 2,
        top: y - h / 2,
        width: w,
        height: h,
        opacity,
        transform: `rotate(${rotate}deg) scale(${scale})`,
        filter: blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : undefined,
        borderRadius: radius,
        backgroundColor: t.card,
        border: `${Math.max(1, w * 0.008)}px solid ${t.edge}`,
        boxShadow: [
          `0 ${w * 0.05}px ${w * 0.18}px rgba(0,0,0,0.28)`,
          highlight > 0 ? `0 0 0 ${w * 0.035 * highlight}px ${ring}` : "",
          highlight > 0 ? `0 0 ${w * 0.28 * highlight}px ${ring}` : "",
        ]
          .filter(Boolean)
          .join(", "),
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: tall ? "flex-start" : "space-evenly",
        gap: tall ? w * 0.1 : 0,
        paddingTop: tall ? w * 0.12 : 0,
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      {tall ? label : chip}
      {tall ? chip : label}
      {dim > 0.001 ? (
        <AbsoluteFill style={{ backgroundColor: `rgba(10,10,12,${(0.5 * dim).toFixed(3)})`, borderRadius: radius }} />
      ) : null}
    </div>
  );
};

/**
 * The stage of a behind block: the array on its ground. On an opaque ground (the library preview) a flat stand-in
 * speaker is drawn over it, as the timeline's subject plate redraws the real speaker through the matte, so the sheet
 * shows the items passing behind; with ground "transparent" (a timeline overlay) only the array is drawn.
 */
export const BehindStage: React.FC<{
  ground: string;
  anchorX: number;
  anchorY: number;
  faceWidth: number;
  children: React.ReactNode;
}> = ({ ground, anchorX, anchorY, faceWidth, children }) =>
  ground === "transparent" ? (
    <AbsoluteFill style={{ overflow: "hidden" }}>{children}</AbsoluteFill>
  ) : (
    <PrintPortrait
      ground={ground}
      centre={anchorX / 1080}
      top={(anchorY - faceWidth * 0.59) / 1920}
      push={faceWidth / 710}
    >
      {children}
    </PrintPortrait>
  );
