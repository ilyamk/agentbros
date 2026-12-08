import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { centredBox, IOS_FONT, uiTimingSchema, useFittedIosLines } from "./kit";

/**
 * A replica of iOS 27 Home Screen widgets (reference: iOS Simulator, iPhone 18 Pro, light mode, default wallpaper,
 * 2026-12-05): the medium Batteries widget in the Liquid Glass look, its green ring filling to the value as the number
 * counts up, and an optional small Calendar widget under it. Measured in points from the @3x screenshot, drawn at
 * `ptScale` output px per point. The glass is approximated (a backdrop blur with a tint and a thin rim): iOS refracts
 * the picture behind it, which CSS cannot.
 */

/** Points measured from ios-widgets-2026-12-05.png (@3x, 402×874 pt). */
export const IOS_WIDGETS = {
  medium: { w: 351, h: 164 },
  small: 164,
  /** Continuous corner, fitted as a circle on the glass rim and the Calendar widget's edge. */
  radius: 26.7,
  ring: { size: 65, stroke: 6, left: 19.7, top: 31.3, pitch: 82.2 },
  value: { size: 22, baseline: 131.3 },
  /** Widget name under a widget: its centre below the widget's bottom. */
  caption: { size: 12, centre: 12.7, room: 19 },
  /** From the medium widget's bottom to the small widget's top (the caption sits between). */
  rowGap: 37,
  calendar: { inset: 17.4, daySize: 11, dayCap: 20.3, dateSize: 34, dateCap: 36.7, noteSize: 15, noteCap: 102.3 },
  colours: {
    ring: "#30d158",
    emptyRing: "rgba(255,255,255,0.26)",
    value: "#ffffff",
    day: "#ff383c",
    date: "#000000",
    note: "#8a8a8e",
    small: "#ffffff",
  },
} as const;

const calendarSchema = z.object({
  day: z.string().max(12).default("SATURDAY"),
  date: z.string().max(3).default("5"),
  note: z.string().max(24).default("No Events Today"),
  caption: z.string().max(24).default("Calendar"),
});
/** A calendar prop as given (a plan may pass only some fields), completed from the defaults. */
const calendarOf = (c: Partial<z.infer<typeof calendarSchema>> | null | undefined) =>
  c ? { ...calendarSchema.parse({}), ...c } : null;

export const iosWidgetsSchema = z.object({
  /** One ring per device slot (up to four), 0-100; null draws an empty ring, as iOS shows a missing device. */
  rings: z.array(z.number().min(0).max(100).nullable()).min(1).max(4).default([84, null, null, null]),
  /** After the number; "" leaves it bare. */
  suffix: z.string().max(3).default("%"),
  /** The widget's name under it; empty hides it. */
  caption: z.string().max(24).default("Batteries"),
  /** A small Calendar widget under the medium one, right-aligned; null leaves it out. */
  calendar: calendarSchema.nullable().default(null),
  ringColour: z.string().default("#30d158"),
  /**
   * Glass tint over the blurred picture. The default matches the reference over a wallpaper; over bright footage (a
   * beige or white shirt) a plan sets about rgba(28,24,22,0.44) so the white number stays legible.
   */
  tint: z.string().default("rgba(36,30,26,0.26)"),
  /** Blur of the picture behind the glass, in points. */
  blur: z.number().min(0).max(30).default(9),
  /** Frames the widget takes to pop in, and the ring to fill (the number counts with it). */
  popFrames: z.number().int().min(4).max(16).default(10),
  countFrames: z.number().int().min(6).max(60).default(24),
  /** Output px per iOS point at 1080 wide; 2.2 keeps the 351 pt widget inside the organic safe zone. */
  ptScale: z.number().min(1.2).max(3).default(2.2),
  anchorX: z.number().min(0).max(1080).default(540),
  anchorY: z.number().min(0).max(1920).default(1250),
  ...uiTimingSchema,
  /** "wallpaper" paints an iOS-like wallpaper for previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("wallpaper"),
});
export type IosWidgetsProps = z.infer<typeof iosWidgetsSchema>;
export const iosWidgetsDefaults = iosWidgetsSchema.parse({});

/** Frames between the medium widget's pop and the small one's. */
export const CALENDAR_DELAY = 5;

export const iosWidgetsLand = (p: IosWidgetsProps) => p.popFrames - 2 + p.countFrames;
export const iosWidgetsFrames = (p: IosWidgetsProps) => iosWidgetsLand(p) + p.holdFrames + p.exitFrames;

const blockHeight = (p: IosWidgetsProps) => {
  const W = IOS_WIDGETS;
  const cal = calendarOf(p.calendar);
  if (!cal) return W.medium.h + (p.caption ? W.caption.room : 0);
  return W.medium.h + W.rowGap + W.small + (cal.caption ? W.caption.room : 0);
};

export const iosWidgetsBox = (p: IosWidgetsProps) =>
  centredBox(p.anchorX, p.anchorY, IOS_WIDGETS.medium.w * p.ptScale, blockHeight(p) * p.ptScale);

/** Pop of each widget (0..1, passing 1 once), opacity, the ring fill 0..1 and the shown numbers. */
export const iosWidgetsState = (frame: number, p: IosWidgetsProps) => {
  const exitAt = iosWidgetsLand(p) + p.holdFrames;
  const out = p.exitFrames > 0 ? progress(frame, exitAt, p.exitFrames, intentCurves.snap) : 0;
  const pop = (from: number) => ({
    scale: (0.86 + 0.14 * progress(frame, from, p.popFrames, intentCurves.punch)) * (1 - 0.03 * out),
    opacity: progress(frame, from, 4, "linear") * (1 - out),
  });
  const fill = progress(frame, p.popFrames - 2, p.countFrames, intentCurves.glide);
  return {
    medium: pop(0),
    calendar: pop(CALENDAR_DELAY),
    fill,
    shown: p.rings.map((v) => (v === null ? null : Math.round(v * fill))),
  };
};

export const iosWidgetsCues = (p: IosWidgetsProps): Cue[] => [
  { frame: 2, kind: "reveal", weight: "support", sfx: "pop", label: "widget pops in" },
  ...(calendarOf(p.calendar)
    ? [
        {
          frame: CALENDAR_DELAY + 2,
          kind: "reveal" as const,
          weight: "support" as const,
          sfx: "pop" as const,
          label: "calendar pops in",
        },
      ]
    : []),
  { frame: iosWidgetsLand(p), kind: "land", weight: "hero", sfx: "chime", label: "ring full, number lands" },
];

/** SF's cap top sits about 0.152 em below a line box of 1 em. */
const capTop = (capPt: number, sizePt: number) => capPt - 0.152 * sizePt;

const Ring: React.FC<{ value: number | null; fill: number; pt: number; colour: string }> = ({
  value,
  fill,
  pt,
  colour,
}) => {
  const { size, stroke } = IOS_WIDGETS.ring;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size * pt} height={size * pt} viewBox={`0 0 ${size} ${size}`} style={{ display: "block" }} aria-hidden>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={IOS_WIDGETS.colours.emptyRing}
        strokeWidth={stroke}
      />
      {value === null || value <= 0 ? null : (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={colour}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * (value / 100) * fill} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      )}
    </svg>
  );
};

const Caption: React.FC<{ text: string; top: number; width: number; pt: number; opacity?: number }> = ({
  text,
  top,
  width,
  pt,
  opacity = 1,
}) => (
  <div
    style={{
      position: "absolute",
      left: 0,
      width: width * pt,
      top: (top + IOS_WIDGETS.caption.centre - 0.5 * IOS_WIDGETS.caption.size) * pt,
      textAlign: "center",
      fontSize: IOS_WIDGETS.caption.size * pt,
      lineHeight: 1,
      fontWeight: 500,
      color: "#ffffff",
      textShadow: `0 ${0.5 * pt}px ${2 * pt}px rgba(0,0,0,0.35)`,
      whiteSpace: "nowrap",
      opacity,
      fontVariationSettings: `"opsz" ${IOS_WIDGETS.caption.size}`,
    }}
  >
    {text}
  </div>
);

export const IosWidgets: React.FC<IosWidgetsProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const W = IOS_WIDGETS;
  const unit = width / 1080;
  const pt = p.ptScale * unit;
  const s = iosWidgetsState(frame, p);
  const h = blockHeight(p);
  const ground =
    p.ground === "wallpaper"
      ? "radial-gradient(120% 70% at 20% 15%, #c99a63 0%, #8a5a33 38%, #4a3427 62%, #a99c93 82%, #3b3532 100%)"
      : p.ground;
  const glass: React.CSSProperties = {
    borderRadius: W.radius * pt,
    background: `linear-gradient(150deg, rgba(255,255,255,0.14), rgba(255,255,255,0) 45%, rgba(255,255,255,0.06)), ${p.tint}`,
    backdropFilter: `blur(${p.blur * pt}px) saturate(1.4)`,
    WebkitBackdropFilter: `blur(${p.blur * pt}px) saturate(1.4)`,
    // A thin dark rim with a light specular edge, top-left brighter, as the Liquid Glass edge reads.
    boxShadow: [
      `inset 0 0 0 ${0.6 * pt}px rgba(40,20,5,0.45)`,
      `inset ${1.2 * pt}px ${1.2 * pt}px ${0.8 * pt}px rgba(255,255,255,0.5)`,
      `inset -${1 * pt}px -${1 * pt}px ${0.8 * pt}px rgba(255,255,255,0.18)`,
      `0 ${6 * pt}px ${18 * pt}px rgba(0,0,0,0.18)`,
    ].join(", "),
  };
  const firstValue = p.rings.findIndex((v) => v !== null);
  const cal = calendarOf(p.calendar);
  // The day and the note fit the small widget's width: another language or a longer note shrinks, never clips.
  const calRoom = (W.small - W.calendar.inset - 8) * pt;
  const dayFit = useFittedIosLines({
    lines: [cal?.day || " "],
    maxFontSize: W.calendar.daySize * pt,
    withinWidth: calRoom,
    fontFamily: IOS_FONT,
    fontWeight: 600,
    opticalSize: W.calendar.daySize,
  });
  const noteFit = useFittedIosLines({
    lines: [cal?.note || " "],
    maxFontSize: W.calendar.noteSize * pt,
    withinWidth: calRoom,
    fontFamily: IOS_FONT,
    fontWeight: 400,
    letterSpacing: "-0.02em",
    opticalSize: W.calendar.noteSize,
  });
  const fittedPt = (fitted: number | null, size: number) => (fitted === null ? size : Math.min(size, fitted / pt));
  return (
    <AbsoluteFill style={{ background: ground, fontFamily: IOS_FONT }}>
      <div
        style={{
          position: "absolute",
          left: p.anchorX * unit - (W.medium.w * pt) / 2,
          top: p.anchorY * unit - (h * pt) / 2,
          width: W.medium.w * pt,
          height: h * pt,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: W.medium.w * pt,
            height: W.medium.h * pt,
            transform: `scale(${s.medium.scale})`,
          }}
        >
          {/* Opacity sits on the glass and on its content, never on an ancestor: an ancestor under 1 would cut the
          glass off from the picture behind it, and the blur would vanish while it fades. */}
          <div style={{ position: "absolute", inset: 0, ...glass, opacity: s.medium.opacity }} />
          <div style={{ position: "absolute", inset: 0, opacity: s.medium.opacity }}>
            {p.rings.map((v, i) => (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: (W.ring.left + i * W.ring.pitch) * pt,
                  top: W.ring.top * pt,
                }}
              >
                <Ring value={v} fill={s.fill} pt={pt} colour={p.ringColour} />
              </div>
            ))}
            {p.rings.map((v, i) =>
              v === null ? null : (
                <div
                  key={`v${i}`}
                  style={{
                    position: "absolute",
                    left: (W.ring.left + i * W.ring.pitch - 20) * pt,
                    width: (W.ring.size + 40) * pt,
                    top: (W.value.baseline - 0.857 * W.value.size) * pt,
                    textAlign: "center",
                    fontSize: W.value.size * pt,
                    lineHeight: 1,
                    color: W.colours.value,
                    fontWeight: 300,
                    // The widget sets its figure light and open; this spacing matches the reference width.
                    letterSpacing: "0.06em",
                    fontVariantNumeric: "tabular-nums",
                    fontVariationSettings: `"opsz" ${W.value.size}`,
                    whiteSpace: "nowrap",
                    textShadow: i === firstValue ? `0 ${0.5 * pt}px ${3 * pt}px rgba(0,0,0,0.18)` : undefined,
                  }}
                >
                  {`${s.shown[i]}${p.suffix}`}
                </div>
              ),
            )}
          </div>
        </div>
        {p.caption ? (
          <Caption text={p.caption} top={W.medium.h} width={W.medium.w} pt={pt} opacity={s.medium.opacity} />
        ) : null}
        {cal ? (
          <div
            style={{
              position: "absolute",
              left: (W.medium.w - W.small) * pt,
              top: (W.medium.h + W.rowGap) * pt,
              width: W.small * pt,
              height: (W.small + W.caption.room) * pt,
              opacity: s.calendar.opacity,
              transform: `scale(${s.calendar.scale})`,
              transformOrigin: `50% ${(W.small / 2) * pt}px`,
            }}
          >
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: W.small * pt,
                height: W.small * pt,
                borderRadius: W.radius * pt,
                background: W.colours.small,
                boxShadow: `0 ${6 * pt}px ${18 * pt}px rgba(0,0,0,0.18)`,
              }}
            >
              {(
                [
                  [cal.day, fittedPt(dayFit, W.calendar.daySize), W.calendar.dayCap, W.colours.day, 600, "0em"],
                  [cal.date, W.calendar.dateSize, W.calendar.dateCap, W.colours.date, 400, "0em"],
                  [
                    cal.note,
                    fittedPt(noteFit, W.calendar.noteSize),
                    W.calendar.noteCap,
                    W.colours.note,
                    400,
                    "-0.02em",
                  ],
                ] as const
              ).map(([text, size, cap, colour, weight, spacing]) => (
                <div
                  key={cap}
                  style={{
                    position: "absolute",
                    left: W.calendar.inset * pt,
                    right: 8 * pt,
                    top: capTop(cap, size) * pt,
                    fontSize: size * pt,
                    lineHeight: 1,
                    fontWeight: weight,
                    letterSpacing: spacing,
                    color: colour,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    fontVariationSettings: `"opsz" ${size}`,
                  }}
                >
                  {text}
                </div>
              ))}
            </div>
            {cal.caption ? <Caption text={cal.caption} top={W.small} width={W.small} pt={pt} /> : null}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
