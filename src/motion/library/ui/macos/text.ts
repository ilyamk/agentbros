import { measure, type TextFace } from "../finder/text";
import { SYSTEM_FONT } from "./kit";

export { measure, type TextFace };

export const face = (size: number, weight = 400): TextFace => ({
  fontFamily: SYSTEM_FONT,
  fontSize: size,
  fontWeight: weight,
});

/** Greedy word wrap by measured width, as AppKit wraps a label (no hyphenation). */
export const wrapLines = (text: string, f: TextFace, width: number): string[] => {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next, f) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
};
