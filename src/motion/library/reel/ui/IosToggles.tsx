import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { cardPresence } from "../data/glass";
import { centredBox, IOS_FONT, itemTicks, mixHex, tickSchema, uiTimingSchema, useFittedIosLines } from "./kit";

/**
 * A replica of an iOS 27 Settings group (reference: iOS Simulator, iPhone 18 Pro, Settings > Camera, light mode,
 * 2026-12-05): a grouped white card of rows under a grey section header, each row's switch flipping on, one by one, on
 * the spoken items. Measured in points from the @3x screenshot and drawn at `ptScale` output px per point; `page`
 * paints the grey Settings page around it, the look of a cropped screen.
 */

/** Points measured from ios-toggles-2026-12-05.png (@3x, 402×874 pt). */
export const IOS_SETTINGS = {
  pageW: 402,
  cardInset: 20,
  rowH: 53,
  cardRadius: 26,
  labelX: 16,
  labelSize: 17,
  separatorInset: 16,
  separator: 1,
  headerSize: 17,
  /** From the header's cap top to the card's top. */
  headerCapToCard: 21.7,
  /** Page above the header's cap top (with a header) and below the card. */
  pageTop: 22,
  pageBottom: 20,
  pageRadius: 34,
  track: { w: 63, h: 28, right: 14 },
  thumb: { w: 36.67, h: 24, inset: 2 },
  colours: {
    page: "#f2f2f7",
    card: "#ffffff",
    label: "#000000",
    header: "#85858b",
    separator: "#e8e8e8",
    off: "#c5c5c7",
    thumb: "#ffffff",
  },
} as const;

export const iosTogglesSchema = z.object({
  /** One row per item, top to bottom; every switch starts off and flips on at its tick. */
  labels: z
    .array(z.string().min(1).max(40))
    .min(1)
    .max(5)
    .default(["Grid", "Level", "Mirror Front Camera", "View Outside the Frame"]),
  /** Grey section header over the card (shown on the page only); empty hides it. */
  header: z.string().max(32).default("Composition"),
  /** Paint the grey Settings page around the card (a cropped screen); off leaves the white card alone. */
  page: z.boolean().default(true),
  onColour: z.string().default("#34c759"),
  ...tickSchema,
  /** Frames a switch takes from off to on. */
  flipFrames: z.number().int().min(3).max(14).default(7),
  /** Output px per iOS point at 1080 wide; 1.98 keeps the 402 pt page inside the organic safe zone. */
  ptScale: z.number().min(1.2).max(3).default(1.98),
  anchorX: z.number().min(0).max(1080).default(540),
  anchorY: z.number().min(0).max(1920).default(1235),
  ...uiTimingSchema,
  /** Paints behind the block in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#cfd3d8"),
});
export type IosTogglesProps = z.infer<typeof iosTogglesSchema>;
export const iosTogglesDefaults = iosTogglesSchema.parse({});

/** Frame from a switch's flip start to the frame it reads as on (thumb past the middle, track green). */
export const TOGGLE_HIT = 3;

export const iosTogglesFlips = (p: IosTogglesProps) => itemTicks(p.labels.length, p, p.inFrames - 2);
export const iosTogglesLand = (p: IosTogglesProps) => Math.max(...iosTogglesFlips(p)) + p.flipFrames;
export const iosTogglesFrames = (p: IosTogglesProps) => iosTogglesLand(p) + p.holdFrames + p.exitFrames;

const pageSize = (p: IosTogglesProps) => {
  const S = IOS_SETTINGS;
  const card = S.rowH * p.labels.length;
  if (!p.page) return { w: S.pageW - 2 * S.cardInset, h: card, cardTop: 0, cardX: 0 };
  const head = p.header ? S.pageTop + S.headerCapToCard : S.pageBottom;
  return { w: S.pageW, h: head + card + S.pageBottom, cardTop: head, cardX: S.cardInset };
};

export const iosTogglesBox = (p: IosTogglesProps) => {
  const s = pageSize(p);
  return centredBox(p.anchorX, p.anchorY, s.w * p.ptScale, s.h * p.ptScale);
};

/** Presence of the block and each switch's 0..1 flip at `frame`. */
export const iosTogglesState = (frame: number, p: IosTogglesProps) => {
  const exitAt = iosTogglesLand(p) + p.holdFrames;
  const card = cardPresence(frame, p.inFrames, exitAt, p.exitFrames);
  const flips = iosTogglesFlips(p).map((at) => progress(frame, at, p.flipFrames, intentCurves.settle));
  // The thumb stretches while it travels, as the iOS switch does under the finger.
  const stretch = iosTogglesFlips(p).map((at) => {
    const t = progress(frame, at, p.flipFrames, "linear");
    return 1 + 0.16 * Math.sin(Math.PI * t);
  });
  return { ...card, flips, stretch };
};

export const iosTogglesCues = (p: IosTogglesProps): Cue[] => [
  { frame: Math.max(0, p.inFrames - 3), kind: "land", weight: "support", sfx: "whoosh", label: "settings card lands" },
  ...iosTogglesFlips(p).map((at, i) => ({
    frame: at + TOGGLE_HIT,
    kind: "click" as const,
    weight: (i === 0 ? "hero" : "support") as "hero" | "support",
    sfx: "click" as const,
    label: `switch ${i + 1} on`,
  })),
];

const Switch: React.FC<{ t: number; stretch: number; pt: number; on: string }> = ({ t, stretch, pt, on }) => {
  const { track, thumb, colours } = IOS_SETTINGS;
  const w = thumb.w * stretch;
  const travel = track.w - 2 * thumb.inset - thumb.w;
  const left = thumb.inset + travel * t - (w - thumb.w) * t;
  return (
    <div
      style={{
        position: "relative",
        width: track.w * pt,
        height: track.h * pt,
        borderRadius: track.h * pt,
        background: mixHex(colours.off, on, t),
        flexShrink: 0,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: left * pt,
          top: thumb.inset * pt,
          width: w * pt,
          height: thumb.h * pt,
          borderRadius: thumb.h * pt,
          background: colours.thumb,
          boxShadow: `0 ${0.5 * pt}px ${1.5 * pt}px rgba(0,0,0,0.06)`,
        }}
      />
    </div>
  );
};

export const IosToggles: React.FC<IosTogglesProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const S = IOS_SETTINGS;
  const unit = width / 1080;
  const pt = p.ptScale * unit;
  const size = pageSize(p);
  const s = iosTogglesState(frame, p);
  const labelRoom = S.pageW - 2 * S.cardInset - S.labelX - S.track.w - S.track.right - 12;
  const fitted = useFittedIosLines({
    lines: p.labels,
    maxFontSize: S.labelSize * pt,
    withinWidth: labelRoom * pt,
    fontFamily: IOS_FONT,
    fontWeight: 400,
    letterSpacing: "-0.025em",
    opticalSize: S.labelSize,
  });
  const fit = fitted === null ? null : { fontSize: Math.min(fitted, S.labelSize * pt) };
  const cardW = S.pageW - 2 * S.cardInset;
  const card = (
    <div
      style={{
        position: "absolute",
        left: size.cardX * pt,
        top: size.cardTop * pt,
        width: cardW * pt,
        height: S.rowH * p.labels.length * pt,
        borderRadius: S.cardRadius * pt,
        background: S.colours.card,
        overflow: "hidden",
        boxShadow: p.page ? undefined : `0 ${10 * pt}px ${26 * pt}px rgba(0,0,0,0.22)`,
      }}
    >
      {p.labels.map((label, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: i * S.rowH * pt,
            height: S.rowH * pt,
            display: "flex",
            alignItems: "center",
            paddingLeft: S.labelX * pt,
            paddingRight: S.track.right * pt,
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              flex: 1,
              minWidth: 0,
              fontSize: fit?.fontSize,
              lineHeight: 1,
              color: S.colours.label,
              whiteSpace: "nowrap",
              fontVariationSettings: `"opsz" ${S.labelSize}`,
              // iOS tracks 17 pt text by -0.43 pt.
              letterSpacing: "-0.025em",
            }}
          >
            {label}
          </div>
          <Switch t={s.flips[i]!} stretch={s.stretch[i]!} pt={pt} on={p.onColour} />
          {i < p.labels.length - 1 ? (
            <div
              style={{
                position: "absolute",
                left: S.separatorInset * pt,
                right: S.separatorInset * pt,
                bottom: 0,
                height: S.separator * pt,
                background: S.colours.separator,
              }}
            />
          ) : null}
        </div>
      ))}
    </div>
  );
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground, fontFamily: IOS_FONT }}>
      {fit === null ? null : (
        <div
          style={{
            position: "absolute",
            left: p.anchorX * unit - (size.w * pt) / 2,
            top: p.anchorY * unit - (size.h * pt) / 2,
            width: size.w * pt,
            height: size.h * pt,
            borderRadius: p.page ? S.pageRadius * pt : 0,
            background: p.page ? S.colours.page : undefined,
            boxShadow: p.page ? `0 ${10 * pt}px ${28 * pt}px rgba(0,0,0,0.24)` : undefined,
            opacity: s.opacity,
            transform: `translateY(${s.lift * unit}px) scale(${s.scale})`,
          }}
        >
          {p.page && p.header ? (
            <div
              style={{
                position: "absolute",
                left: (S.cardInset + S.labelX + 0.5) * pt,
                // Line box 1 em; SF's cap top sits about 0.15 em below its top.
                top: (size.cardTop - S.headerCapToCard - 0.152 * S.headerSize) * pt,
                fontSize: S.headerSize * pt,
                lineHeight: 1,
                fontWeight: 600,
                color: S.colours.header,
                fontVariationSettings: `"opsz" ${S.headerSize}`,
                letterSpacing: "-0.025em",
                whiteSpace: "nowrap",
              }}
            >
              {p.header}
            </div>
          ) : null}
          {card}
        </div>
      )}
    </AbsoluteFill>
  );
};
