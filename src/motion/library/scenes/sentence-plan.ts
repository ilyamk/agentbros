import { z } from "zod";
import type { Cue } from "../types";

export const sentenceSchema = z.object({
  language: z.enum(["ru", "en"]),
  edit: z.enum(["captions", "restrained", "energetic"]),
  /** Matched portrait and transparent foreground, aligned to frame zero. */
  performance: z
    .object({ picture: z.string().min(1), subject: z.string().min(1), voice: z.string().min(1).optional() })
    .optional(),
});
export type SentenceProps = z.infer<typeof sentenceSchema>;
export const sentenceDefaults: SentenceProps = { language: "ru", edit: "restrained" };
export const exposureFrames = Array.from({ length: 12 }, (_, i) => 195 + i * 3);
export const sentenceCues = ({ edit }: SentenceProps): Cue[] =>
  edit === "captions"
    ? []
    : [
        { kind: "reveal", frame: 75, sfx: "none", label: "Gather" },
        { kind: "land", frame: 99, sfx: "tick", label: "Word rests" },
        { kind: "cut", frame: 163, sfx: edit === "energetic" ? "whoosh" : "none", label: "Occlusion" },
        {
          kind: "hit",
          frame: 228,
          sfx: "click",
          foley: { material: "switch", speed: "quick" },
          weight: "hero",
          label: "Twelfth print",
        },
        { kind: "cut", frame: 270, sfx: "none", label: "Return to the speaker" },
      ];
export function sentenceFrame(frame: number, { language, edit }: SentenceProps) {
  const ru = language === "ru",
    control = edit === "captions";
  const t = Math.min(1, Math.max(0, (frame - 134) / 60));
  const travel = t * t * (3 - 2 * t);
  const index = frame < 75 ? 0 : frame < 134 ? 1 : frame < 195 ? 2 : frame < 270 ? 3 : 4;
  const word = ru ? "ВМЕСТЕ" : "TOGETHER";
  const lines = ru
    ? ["Я собрала", "вместе", "снимки за год.", "Двенадцать снимков.", "По одному на каждый месяц."]
    : ["I brought", "together", "a year of photographs.", "Twelve photographs.", "One for each month."];
  return {
    word,
    caption: !control && index === 1 ? "" : lines[index],
    showWord: !control && frame >= 75 && frame < 163,
    showPrints: !control && frame >= 163 && frame < 270,
    travel,
    showHand: !control && frame >= 134 && frame < 195,
    count: exposureFrames.filter((f) => frame >= f).length,
  };
}
