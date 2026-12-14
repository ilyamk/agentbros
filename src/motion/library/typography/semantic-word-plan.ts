import { splitGraphemes } from "../../text-split";
import { progress } from "../../timing";

export const WORD_INTENTS = ["auto", "grow", "gather", "align", "impact", "still"] as const;
export type WordIntent = (typeof WORD_INTENTS)[number];
type ResolvedIntent = Exclude<WordIntent, "auto">;

const wordIntents = new Map<string, ResolvedIntent>([
  ["growth", "grow"],
  ["grow", "grow"],
  ["рост", "grow"],
  ["расти", "grow"],
  ["together", "gather"],
  ["вместе", "gather"],
  ["collect", "gather"],
  ["собрать", "gather"],
  ["precision", "align"],
  ["точность", "align"],
  ["точно", "align"],
  ["align", "align"],
  ["impact", "impact"],
  ["удар", "impact"],
]);

export const resolveWordIntent = (text: string, intent: WordIntent): ResolvedIntent => {
  if (intent !== "auto") return intent;
  const term = text
    .normalize("NFC")
    .toLowerCase()
    .replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, "");
  return wordIntents.get(term) ?? "still";
};

export const variationStyle = (weight: number, width: number) => `"wght" ${weight}, "wdth" ${width}, "opsz" 72`;

/** Track full-word axes as one shaped run. Transforms happen beneath the letterforms' established baseline. */
export const wordPose = (frame: number, at: number, frames: number, intent: ResolvedIntent) => {
  const settle = progress(frame, at, frames, "drift");
  const take = progress(frame, at, Math.max(1, Math.round(frames * 0.67)), "expoOut");
  const opacity = frame < at ? 0 : 1;
  if (intent === "grow") {
    return { opacity, weight: 445 + take * 335, width: 92 + settle * 8, tracking: -0.035, scaleY: 0.57 + take * 0.43 };
  }
  if (intent === "gather") {
    return { opacity, weight: 570 + settle * 150, width: 92 + settle * 8, tracking: 0.13 - settle * 0.163, scaleY: 1 };
  }
  if (intent === "align") {
    return { opacity, weight: 795 - settle * 75, width: 119 - take * 19, tracking: -0.033, scaleY: 1 };
  }
  return { opacity, weight: 720, width: 100, tracking: -0.033, scaleY: 1 };
};

/** Isolated movement is safe for short plain capitals only. Keep complex text in a single shaped run. */
export const collisionGlyphs = (text: string): string[] | undefined =>
  /^[\p{Lu}]{2,6}[.!?]?$/u.test(text.trim()) && /^[\p{Script=Latin}\p{Script=Cyrillic}.!?]+$/u.test(text.trim())
    ? splitGraphemes(text)
    : undefined;

export const impactLandingOffset = (index: number, frames: number) =>
  Math.max(0, Math.round(frames * (0.55 + Math.min(5, index) * 0.045)));

/** A gravity-driven approach and one damped recoil on collision with the baseline. Output in em. */
export const collisionOffset = (localFrame: number, impact: number, frames: number, index: number): number => {
  if (localFrame >= frames) return 0;
  if (localFrame < impact) {
    const fall = Math.min(1, Math.max(0, localFrame / Math.max(1, impact)));
    return -(0.44 + index * 0.085) * (1 - fall * fall);
  }
  const recoil = Math.min(1, (localFrame - impact) / Math.max(1, frames - impact));
  return -0.12 * Math.sin(Math.PI * recoil) * (1 - recoil) ** 2;
};
