import { measureText } from "@remotion/layout-utils";

/**
 * Finder's middle truncation ("Screenshot…t 9.25.37 AM"): keep the head and the tail, drop the
 * middle, and drop spaces that would touch the ellipsis. Widths are measured in the DOM with the
 * same font stack as the drawn text; outside a browser an average advance is used.
 */

export type TextFace = { fontFamily: string; fontSize: number; fontWeight: number };

const cache = new Map<string, number>();

export const measure = (text: string, face: TextFace) => {
  const key = `${face.fontFamily}|${face.fontSize}|${face.fontWeight}|${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const w =
    typeof document === "undefined"
      ? text.length * face.fontSize * 0.56
      : measureText({
          text,
          fontFamily: face.fontFamily,
          fontSize: face.fontSize,
          fontWeight: face.fontWeight,
          validateFontIsLoaded: false,
        }).width;
  cache.set(key, w);
  return w;
};

const ELLIPSIS = "…";

export const middleEllipsis = (text: string, face: TextFace, maxWidth: number) => {
  if (maxWidth <= 0) return "";
  if (measure(text, face) <= maxWidth) return text;
  // Balance by width, not characters: the head gets up to half the room, the tail the rest.
  const avail = maxWidth - measure(ELLIPSIS, face);
  let head = 0;
  while (head < text.length && measure(text.slice(0, head + 1).trimEnd(), face) <= avail / 2) head += 1;
  const headText = text.slice(0, head).trimEnd();
  const rest = avail - measure(headText, face);
  let tail = 0;
  while (tail < text.length - head && measure(text.slice(text.length - tail - 1).trimStart(), face) <= rest) tail += 1;
  return headText + ELLIPSIS + text.slice(text.length - tail).trimStart();
};
