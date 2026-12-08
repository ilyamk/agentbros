import { loadFont as loadCaveat } from "@remotion/google-fonts/Caveat";
import { CAPTION_SAFE_ZONE } from "../../../../lib/captions/readability";
import { CYRILLIC_FONT_SUBSETS } from "../../../../lib/fonts-cyrillic";

/**
 * Shared helpers of the accents family (family H): the handwritten face, the anchor convention and the safe-zone clamp.
 *
 * Anchor convention: `anchorX`/`anchorY` are a point on the speaker in output pixels (the fx compiler fills them from the
 * plan's anchor, usually `chin` or a shoulder), `offsetX`/`offsetY` move the accent's centre from it, and the resulting
 * box is clamped into the vertical caption safe zone, so a shoulder anchor that resolves off-frame on a tight shot still
 * lands on the speaker's coat beside or below the face instead of off the picture or in the platform interface.
 */

/** Caveat (OFL, latin and cyrillic): a marker-pen hand for tape labels and arrow notes. */
export const { fontFamily: handFont } = loadCaveat("normal", { weights: ["700"], subsets: CYRILLIC_FONT_SUBSETS });

/** The default anchor: the chin of the preview portrait (`LightPortrait`, face at 540×760). */
export const PREVIEW_CHIN = { x: 540, y: 1020 } as const;

/** The safe zone accents stay in, px on 1080×1920, with a margin. */
const SAFE = CAPTION_SAFE_ZONE.vertical;
const MARGIN = 8;

export type PxBox = { left: number; top: number; width: number; height: number };

/**
 * The centre of a `width`×`height` box (px at 1080 wide) placed at anchor plus offset, shifted the least distance that
 * keeps it inside the safe zone. Pure.
 */
export const placeInSafe = (
  p: { anchorX: number; anchorY: number; offsetX: number; offsetY: number },
  width: number,
  height: number,
): { x: number; y: number } => {
  const clampAxis = (centre: number, size: number, lo: number, hi: number) => {
    const min = lo + MARGIN + size / 2;
    const max = hi - MARGIN - size / 2;
    return min > max ? (lo + hi) / 2 : Math.min(max, Math.max(min, centre));
  };
  return {
    x: clampAxis(p.anchorX + p.offsetX, width, SAFE.left, SAFE.right),
    y: clampAxis(p.anchorY + p.offsetY, height, SAFE.top, SAFE.bottom),
  };
};

/** A px box centred on `centre`, as shares of the 1080×1920 frame. */
export const shareBox = (centre: { x: number; y: number }, width: number, height: number) => ({
  x: (centre.x - width / 2) / 1080,
  y: (centre.y - height / 2) / 1920,
  w: width / 1080,
  h: height / 1920,
});

/** Width and height (px) of a `w`×`h` rectangle rotated by `deg`. */
export const rotatedExtent = (w: number, h: number, deg: number) => {
  const r = (Math.abs(deg) * Math.PI) / 180;
  return { width: w * Math.cos(r) + h * Math.sin(r), height: w * Math.sin(r) + h * Math.cos(r) };
};

export const rgba = (hex: string, a: number) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1]!, 16) : 0xffffff;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
};

export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** Credit line for an idea from the claude-reel-effects pack: ideas only, never code (PolyForm Shield). */
export const ACCENT_IDEA = (what: string) =>
  `Reel FX (docs/reel-fx.md): ${what} (claude-reel-effects family, idea only, no code)`;
