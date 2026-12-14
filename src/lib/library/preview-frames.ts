import { previewDuration, type LibraryItem } from "../../motion/library/types";

// The middle exposure is also the poster. Keep transient flashes off the cover.
const authored: Record<string, [number, number, number]> = {
  "live-depth-type": [12, 46, 68],
  "live-type-morph": [12, 46, 66],
  "live-particle-type": [14, 38, 60],
  "live-dimensional-type": [8, 16, 55],
  "live-glass-type": [16, 38, 61],
  "live-cinematic-title": [15, 50, 67],
  "live-tracked-callout": [8, 36, 64],
  "caption-speech-ribbon": [10, 18, 64],
  "reel-paper-tear": [0, 36, 69],
  "reel-blow-away": [0, 32, 68],
  "reel-zoom-through": [16, 32, 59],
  "reel-impact-frame": [14, 27, 62],
  "reel-letter-dive": [7, 22, 59],
  "reel-layer-explode": [0, 34, 71],
  "reel-rack-focus": [0, 38, 71],
  "reel-dolly-zoom": [0, 35, 71],
  "reel-vertigo": [0, 35, 71],
  "reel-digital-zoom": [0, 22, 54],
  "reel-blade-slice": [0, 34, 71],
  "reel-frame-break": [0, 43, 68],
  "reel-sketch-words": [8, 57, 69],
  "type-scramble-hero": [16, 55, 68],
  "type-odometer-stat": [28, 75, 93],
  "lead-plus-value-word": [39, 137, 154],
  "orbit-ring": [24, 72, 95],
  "scene-stat-moment": [28, 61, 81],
  "scene-bento-collage": [14, 62, 80],
  "ui-card-grid": [20, 69, 97],
  "type-caret-track": [38, 131, 151],
  "pixel-resolve": [32, 40, 54],
  "match-cut": [47, 48, 59],
  "frame-to-object": [22, 36, 108],
  "light-burn": [29, 42, 55],
  "behind-pop-word": [2, 12, 34],
  "paper-collage-assemble": [24, 58, 92],
  "one-red-dot": [30, 102, 158],
  "one-sentence": [52, 113, 244],
  "surface-to-object": [35, 111, 219],
  "type-semantic-word": [31, 107, 191],
  "ui-interface-dive": [26, 95, 153],
  "ui-layer-study": [22, 89, 150],
  "grade-comparison": [0, 48, 95],
};
export function previewFrames(
  item: Pick<
    LibraryItem,
    "id" | "defaultProps" | "cues" | "durationInFrames" | "previewLead" | "previewTail" | "durationForProps"
  >,
  count = previewDuration(item),
) {
  const last = count - 1;
  const planned = authored[item.id];
  if (planned && planned[2] <= last) return [...planned];
  const cues = (item.cues?.(item.defaultProps) ?? []).filter(
    (c) => c.frame > 0 && c.frame < last && c.kind !== "exit" && c.kind !== "stop",
  );
  const event =
    cues.find((c) => c.weight === "hero") ??
    cues.find((c) => ["cut", "peak", "hit", "click"].includes(c.kind)) ??
    [...cues].reverse().find((c) => c.kind === "land");
  const at = event ? event.frame + (item.previewLead ?? 0) : Math.round(last * 0.52);
  const hold = event && ["hit", "land", "click"].includes(event.kind) ? 3 : 0;
  const hero = Math.max(1, Math.min(last - 1, Math.max(Math.round(last * 0.2), at + hold)));
  return [
    Math.max(0, Math.min(hero - 1, Math.round(hero * 0.48))),
    hero,
    Math.min(last, hero + Math.max(1, Math.round((last - hero) * 0.68))),
  ].map((f) => Math.min(last, f));
}
