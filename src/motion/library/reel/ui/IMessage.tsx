import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { cardPresence } from "../data/glass";
import {
  centredBox,
  exitOpacity,
  IOS_FONT,
  itemTicks,
  mixHex,
  tickSchema,
  uiTimingSchema,
  useWrappedText,
} from "./kit";

/**
 * A replica of iOS 27 Messages (reference: iOS Simulator, iPhone 18 Pro, light mode, 2026-12-05): outgoing blue
 * iMessage bubbles that send one after another on the spoken lines, under a "Today" timestamp, with "Delivered" under
 * the last. Outgoing only: the grey incoming bubble has no reference screenshot yet (the simulator has no second
 * party), so it is not drawn. Measured in points from the @3x screenshot, drawn at `ptScale` output px per point on a
 * white panel the width of the phone screen.
 */

/** Points measured from imessage-2026-12-05.png (@3x, 402×874 pt). */
export const IMESSAGE = {
  screenW: 402,
  /** Bubble's right edge from the screen's right edge. */
  right: 16,
  radius: 20,
  padX: 14.5,
  padY: 10,
  lineH: 20,
  bodySize: 17,
  /** 0.6 of the screen; a wrapped message fills it, as iOS lays a multi-line bubble. */
  maxBubbleW: 241.7,
  gap: 4.33,
  metaSize: 11,
  /** Timestamp baseline above the first bubble; panel above the timestamp's cap top. */
  stampToBubble: 10.33,
  panelTop: 18,
  metaCap: 7.8,
  /** "Delivered": its right edge inside the bubble's right edge, its baseline under the bubble's bottom. */
  receiptRight: 20.3,
  receiptBaseline: 16.7,
  panelBottom: 17,
  panelRadius: 34,
  colours: {
    /** The fill is a screen-wide vertical gradient: lighter at the top of the stack, deeper at the bottom. */
    top: "#46b7fb",
    bottom: "#3baefc",
    text: "#ffffff",
    meta: "#8a8a8e",
    panel: "#ffffff",
  },
} as const;

export const iMessageSchema = z.object({
  /** Outgoing messages, top to bottom; each sends on its tick. */
  messages: z
    .array(z.string().min(1).max(90))
    .min(1)
    .max(4)
    .default(["Did you see the new edit?", "It looks amazing", "Posting it tonight"]),
  /** Centred over the thread; the first word is semibold, as iOS sets "Today". Empty hides it. */
  timestamp: z.string().max(24).default("Today 9:41"),
  /** Under the last bubble once it has landed; empty hides it. */
  receipt: z.string().max(16).default("Delivered"),
  /** Paint the white Messages screen behind the bubbles; off sets them straight on the picture. */
  panel: z.boolean().default(true),
  ...tickSchema,
  /** The first message sends while the panel pops in (never before frame 3), so the thread never shows empty. */
  firstAt: z.number().int().min(0).max(120).default(3),
  gap: z.number().int().min(3).max(90).default(16),
  /** Frames a bubble takes to send. */
  popFrames: z.number().int().min(3).max(14).default(8),
  /**
   * Width of the screen shown, in points: 402 is the whole iPhone screen; less crops it from the left (bubbles keep
   * their right margin, the timestamp centres on the crop), so the bubbles can be drawn larger.
   */
  panelWidth: z.number().min(270).max(402).default(300),
  /** Output px per iOS point at 1080 wide; with the 300 pt crop, 2.6 keeps it inside the organic safe zone. */
  ptScale: z.number().min(1.2).max(3).default(2.6),
  anchorX: z.number().min(0).max(1080).default(540),
  anchorY: z.number().min(0).max(1920).default(1230),
  ...uiTimingSchema,
  /** Paints behind the block in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#d6d2ca"),
});
export type IMessageProps = z.infer<typeof iMessageSchema>;
export const iMessageDefaults = iMessageSchema.parse({});

/** Frame from a bubble's send to its landing (the curve's first pass through full size). */
export const IMESSAGE_HIT = 4;
const RECEIPT_DELAY = 5;

export const iMessageSends = (p: IMessageProps) =>
  itemTicks(p.messages.length, p, Math.max(0, Math.min(3, p.inFrames - 2)));
export const iMessageLand = (p: IMessageProps) =>
  Math.max(...iMessageSends(p)) + p.popFrames + (p.receipt ? RECEIPT_DELAY : 0);
export const iMessageFrames = (p: IMessageProps) => iMessageLand(p) + p.holdFrames + p.exitFrames;

/** Conservative line count for node (no font): about 26 characters per line at the full bubble width (the reference sets about 28). */
const estimateLines = (text: string) => Math.max(1, Math.ceil(text.length / 26));

const headPt = (p: IMessageProps) =>
  p.timestamp ? IMESSAGE.panelTop + IMESSAGE.metaCap + IMESSAGE.stampToBubble : IMESSAGE.panelTop;
const tailPt = (p: IMessageProps) => (p.receipt ? IMESSAGE.receiptBaseline + 3 : 6) + IMESSAGE.panelBottom;
const panelHeightPt = (p: IMessageProps, lines: number[]) =>
  headPt(p) +
  lines.reduce((sum, n) => sum + n * IMESSAGE.lineH + 2 * IMESSAGE.padY, 0) +
  (lines.length - 1) * IMESSAGE.gap +
  tailPt(p);

export const iMessageBox = (p: IMessageProps) =>
  centredBox(
    p.anchorX,
    p.anchorY,
    p.panelWidth * p.ptScale,
    panelHeightPt(p, p.messages.map(estimateLines)) * p.ptScale,
  );

/** Panel presence, each bubble's send (0..1, passing 1 once) and its opacity, and the receipt's opacity. */
export const iMessageState = (frame: number, p: IMessageProps) => {
  const exitAt = iMessageLand(p) + p.holdFrames;
  const panel = cardPresence(frame, p.inFrames, exitAt, p.exitFrames);
  const sends = iMessageSends(p);
  const bubbles = sends.map((at) => ({
    pop: progress(frame, at, p.popFrames, intentCurves.punch),
    opacity: progress(frame, at, 3, "linear"),
  }));
  const last = sends[sends.length - 1]! + p.popFrames;
  const receipt = p.receipt ? progress(frame, last, RECEIPT_DELAY, "linear") : 0;
  // On exit the thread fades as one group inside the panel and ahead of it, so no blue bubble outlasts its screen.
  const content = exitOpacity(frame, exitAt, p.exitFrames);
  return { ...panel, bubbles, receipt, content };
};

export const iMessageCues = (p: IMessageProps): Cue[] => [
  { frame: Math.max(0, p.inFrames - 3), kind: "land", weight: "support", sfx: "whoosh", label: "thread lands" },
  ...iMessageSends(p).map((at, i) => ({
    frame: at + IMESSAGE_HIT,
    kind: "reveal" as const,
    weight: (i === 0 ? "hero" : "support") as "hero" | "support",
    sfx: "pop" as const,
    label: `message ${i + 1} sent`,
  })),
];

/** iOS tracks 17 pt text tightly; -0.034 em matches the reference line widths within 1%. */
const BODY_TRACKING = "-0.034em";

/** The tail of the last outgoing bubble: a small hook under its bottom-right corner (points, origin there). */
const TAIL =
  "M -26 -6 L -22.2 -0.4 C -18.2 2.2 -14.6 4.6 -11.8 6.4 C -9.8 7.1 -8.6 7.1 -8.4 6.2 C -8.3 5.5 -8.8 4.6 -9.2 3.4 C -9.8 1.5 -9.6 -1.5 -9 -4 Z";

export const IMessage: React.FC<IMessageProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const M = IMESSAGE;
  const unit = width / 1080;
  const pt = p.ptScale * unit;
  const wrap = useWrappedText({
    texts: p.messages,
    maxFontSize: M.bodySize * pt,
    withinWidth: (M.maxBubbleW - 2 * M.padX) * pt,
    fontFamily: IOS_FONT,
    fontWeight: 400,
    letterSpacing: BODY_TRACKING,
    opticalSize: M.bodySize,
  });
  const s = iMessageState(frame, p);
  if (wrap === null) return <AbsoluteFill style={{ backgroundColor: p.ground }} />;
  const lines = wrap.lines.map((l) => l.length);
  // The screen grows down as messages arrive, as a thread does: the timestamp first, then each bubble's row.
  const panelH =
    headPt(p) +
    lines.reduce(
      (sum, n, i) => sum + Math.min(1, s.bubbles[i]!.pop) * (n * M.lineH + 2 * M.padY + (i > 0 ? M.gap : 0)),
      0,
    ) +
    tailPt(p);
  const estH = panelHeightPt(p, p.messages.map(estimateLines));
  const head = headPt(p);
  // Bubble tops, in points from the panel's top.
  const tops: number[] = [];
  let y = head;
  for (const n of lines) {
    tops.push(y);
    y += n * M.lineH + 2 * M.padY + M.gap;
  }
  const stackTop = tops[0]!;
  const stackBottom = y - M.gap;
  const fillAt = (yPt: number) =>
    mixHex(M.colours.top, M.colours.bottom, (yPt - stackTop) / (stackBottom - stackTop || 1));
  const right = p.panelWidth - M.right;
  const [first, ...rest] = p.timestamp.split(" ");
  const last = p.messages.length - 1;
  const lastBottom = stackBottom;
  const lastW = Math.max(...wrap.widths[last]!) / pt + 2 * M.padX;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground, fontFamily: IOS_FONT }}>
      <div
        style={{
          position: "absolute",
          left: p.anchorX * unit - (p.panelWidth * pt) / 2,
          // Top fixed by the conservative box, so the measured panel never leaves it.
          top: p.anchorY * unit - (estH * pt) / 2,
          width: p.panelWidth * pt,
          height: panelH * pt,
          overflow: "hidden",
          borderRadius: p.panel ? M.panelRadius * pt : 0,
          background: p.panel ? M.colours.panel : undefined,
          boxShadow: p.panel ? `0 ${10 * pt}px ${28 * pt}px rgba(0,0,0,0.24)` : undefined,
          opacity: s.opacity,
          transform: `translateY(${s.lift * unit}px) scale(${s.scale})`,
          fontVariationSettings: `"opsz" ${M.bodySize}`,
        }}
      >
        <div style={{ position: "absolute", inset: 0, opacity: s.content }}>
          {p.timestamp ? (
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: (M.panelTop - 0.152 * M.metaSize) * pt,
                textAlign: "center",
                fontSize: M.metaSize * pt,
                lineHeight: 1,
                color: M.colours.meta,
                whiteSpace: "nowrap",
                fontVariationSettings: `"opsz" ${M.metaSize}`,
              }}
            >
              <span style={{ fontWeight: 600 }}>{first}</span>
              {rest.length ? ` ${rest.join(" ")}` : ""}
            </div>
          ) : null}
          {p.messages.map((_, i) => {
            const b = s.bubbles[i]!;
            if (b.opacity <= 0) return null;
            const n = lines[i]!;
            const h = n * M.lineH + 2 * M.padY;
            const w = n > 1 ? M.maxBubbleW : Math.max(...wrap.widths[i]!) / pt + 2 * M.padX;
            const top = tops[i]!;
            const scale = 0.55 + 0.45 * b.pop;
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: (right - w) * pt,
                  top: top * pt,
                  width: w * pt,
                  height: h * pt,
                  opacity: b.opacity,
                  transform: `translateY(${(1 - b.pop) * 10 * pt}px) scale(${scale})`,
                  transformOrigin: "100% 100%",
                }}
              >
                {i === last ? (
                  <svg
                    width={30 * pt}
                    height={12 * pt}
                    viewBox="-28 -4 30 12"
                    style={{ position: "absolute", right: -2 * pt, bottom: -8 * pt, overflow: "visible" }}
                    aria-hidden
                  >
                    <path d={TAIL} fill={M.colours.bottom} />
                  </svg>
                ) : null}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    borderRadius: M.radius * pt,
                    background: `linear-gradient(180deg, ${fillAt(top)}, ${fillAt(top + h)})`,
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    left: M.padX * pt,
                    top: M.padY * pt,
                    fontSize: wrap.fontSize,
                    lineHeight: `${M.lineH * pt}px`,
                    color: M.colours.text,
                    whiteSpace: "pre",
                    letterSpacing: BODY_TRACKING,
                  }}
                >
                  {wrap.lines[i]!.join("\n")}
                </div>
              </div>
            );
          })}
          {p.receipt && s.receipt > 0 ? (
            <div
              style={{
                position: "absolute",
                left: (right - Math.max(lastW, 120)) * pt,
                width: (Math.max(lastW, 120) - M.receiptRight) * pt,
                top: (lastBottom + M.receiptBaseline - 0.857 * M.metaSize) * pt,
                textAlign: "right",
                fontSize: M.metaSize * pt,
                lineHeight: 1,
                fontWeight: 600,
                color: M.colours.meta,
                opacity: s.receipt,
                whiteSpace: "nowrap",
                fontVariationSettings: `"opsz" ${M.metaSize}`,
              }}
            >
              {p.receipt}
            </div>
          ) : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};
