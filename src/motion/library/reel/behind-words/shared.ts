import { z } from "zod";
import { intentCurves, progress } from "../../../timing";

/**
 * Shared numbers of family B (words behind the speaker): the 1080×1920 frame the boxes are measured on, the organic
 * platform-safe zone (`CAPTION_SAFE_ZONE.vertical`, copied so node tests need no caption module), the in/hold/out
 * envelope every block uses, and the box helpers. Pure; no React.
 */
export const FRAME_W = 1080;
export const FRAME_H = 1920;
/** The organic Reels/TikTok/Shorts safe zone on 1080×1920, in pixels (src/lib/captions/readability.ts). */
export const SAFE_PX = { left: 140, top: 220, right: 940, bottom: 1520 } as const;
/** Widest share of the frame a centred word can take and stay inside the safe zone. */
export const SAFE_WIDTH_SHARE = (SAFE_PX.right - SAFE_PX.left) / FRAME_W;

export type ShareBox = { x: number; y: number; w: number; h: number };

/** Timing props every block in the family takes, in frames, with the block's defaults. */
export const envelopeShape = (d: { inFrames: number; holdFrames: number; exitFrames: number }) => ({
  inFrames: z.number().int().min(2).max(60).default(d.inFrames),
  holdFrames: z.number().int().min(0).max(450).default(d.holdFrames),
  exitFrames: z.number().int().min(0).max(20).default(d.exitFrames),
});

/** Placement props: the block's centre in output pixels (the fx compiler fills them from the anchor). */
export const anchorShape = (d: { anchorX: number; anchorY: number }) => ({
  anchorX: z.number().min(0).max(1920).default(d.anchorX),
  anchorY: z.number().min(0).max(1920).default(d.anchorY),
  /**
   * `center` centres the block on `anchorY`; `bottom` stands it on `anchorY`, so a `chin` anchor puts it behind the
   * jaw and neck with its top beside the head, where a tight frame has no room above the head.
   */
  align: z.enum(["center", "bottom"]).default("center"),
});

/**
 * Letters spread edge to edge over the block's width instead of set tight in the middle: a short word then straddles
 * the head, its first and last letters beside it, on a close-up whose head covers the middle third of the frame.
 */
export const spreadShape = {
  spread: z.boolean().default(false),
  /** With `spread`, the share of the width left empty in the middle for the head; the letters are sized to the rest. */
  spreadGap: z.number().min(0).max(0.8).default(0.55),
};

/** The share of the frame width the letters are fitted to: the block's width, less the head's gap when spread. */
export const fitShare = (p: { widthShare: number; spread: boolean; spreadGap: number }): number =>
  p.widthShare * (p.spread ? 1 - p.spreadGap : 1);

/** The block's centre y in output pixels for its anchor, alignment and height in pixels. */
export const centreY = (anchorY: number, align: "center" | "bottom", heightPx: number): number =>
  align === "bottom" ? anchorY - heightPx / 2 : anchorY;

/**
 * Exit progress 0..1 of a block that holds after `restAt` for `holdFrames`, then leaves over `exitFrames` on the snap
 * curve. 0 while it holds.
 */
export const exitProgress = (frame: number, restAt: number, holdFrames: number, exitFrames: number): number =>
  exitFrames > 0 ? progress(frame, restAt + holdFrames, exitFrames, intentCurves.snap) : 0;

/** A box of `wPx`×`hPx` centred on the anchor, as shares of the 1080×1920 frame. */
export const centredBox = (anchorX: number, anchorY: number, wPx: number, hPx: number): ShareBox => ({
  x: (anchorX - wPx / 2) / FRAME_W,
  y: (anchorY - hPx / 2) / FRAME_H,
  w: wPx / FRAME_W,
  h: hPx / FRAME_H,
});

/** Whether a share box lies inside the organic safe zone (and so inside the frame). */
export const insideSafeZone = (box: ShareBox, eps = 1e-9): boolean =>
  box.x * FRAME_W >= SAFE_PX.left - eps &&
  (box.x + box.w) * FRAME_W <= SAFE_PX.right + eps &&
  box.y * FRAME_H >= SAFE_PX.top - eps &&
  (box.y + box.h) * FRAME_H <= SAFE_PX.bottom + eps;

/** Opacity 0..1 clamped, for styles. */
export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Whether the text needs a Cyrillic-capable face (Bebas and other Latin-only faces fall back). */
export const hasCyrillic = (text: string): boolean => /[Ѐ-ӿ]/.test(text);
