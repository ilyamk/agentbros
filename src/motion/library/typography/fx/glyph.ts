import { defineItem, type LibraryItem } from "../../types";
import {
  GhostComplete,
  ghostCompleteCues,
  ghostCompleteDefaults,
  ghostCompleteDuration,
  ghostCompleteSchema,
} from "./GhostComplete";
import { GlyphWall, glyphWallCues, glyphWallDefaults, glyphWallDuration, glyphWallSchema } from "./GlyphWall";
import {
  LetterMorph,
  letterMorphCues,
  letterMorphDefaults,
  letterMorphDuration,
  letterMorphSchema,
} from "./LetterMorph";
import {
  LetterReels,
  letterReelsCues,
  letterReelsDefaults,
  letterReelsDuration,
  letterReelsSchema,
} from "./LetterReels";

const BASE = "src/motion/library/typography/fx";
const SPEC = "Agent Bros. type effects plan 2026-12 (behaviour spec, clean-room)";

/** Group glyph of the type effects plan (docs/type-effects-plan.md). */
export const items: LibraryItem[] = [
  defineItem({
    id: "type-letter-morph",
    category: "typography",
    title: "Letter morph",
    description:
      "One word becomes the next: letters the words share glide from their measured place in the old word to their place in the new one, the others shrink away or grow in a beat later, and the line re-centres as its width changes. For a word that sharpens into a claim (Ideas → Ideals → Details), a verb turning into its result.",
    tags: ["morph", "word change", "letters", "glide", "shared letters", "transform", "headline", "calm", "premium"],
    component: LetterMorph,
    schema: letterMorphSchema,
    defaultProps: letterMorphDefaults,
    durationInFrames: letterMorphDuration(letterMorphDefaults),
    durationForProps: letterMorphDuration,
    formats: ["vertical", "landscape"],
    inspiredBy: [SPEC],
    importPath: `${BASE}/LetterMorph`,
    cues: letterMorphCues,
  }),
  defineItem({
    id: "type-letter-reels",
    category: "typography",
    title: "Letter reels",
    description:
      "Each letter is a reel of glyphs spinning fast enough to blur; the reels lock left to right onto the word with a small overshoot, in dark counter cells (`window`) or as bare type. For a reveal that should feel won: a launch, a name, a result, a departures-board line.",
    tags: ["reels", "slot", "counter", "departures board", "lock", "spin", "motion blur", "reveal", "tick"],
    component: LetterReels,
    schema: letterReelsSchema,
    defaultProps: letterReelsDefaults,
    durationInFrames: letterReelsDuration(letterReelsDefaults),
    durationForProps: letterReelsDuration,
    formats: ["vertical", "landscape"],
    inspiredBy: [SPEC],
    importPath: `${BASE}/LetterReels`,
    cues: letterReelsCues,
  }),
  defineItem({
    id: "type-glyph-wall",
    category: "typography",
    title: "Glyph wall",
    description:
      "The frame fills with a wall of monospaced glyphs re-rolling at their own pace; then, line by line, the cells that spell each phrase settle into it under a passing cursor while the rest of the wall dims and slows. For a message found in noise: data, search, security, a signal among many.",
    tags: ["matrix", "grid", "monospace", "noise", "signal", "decode", "data", "terminal", "reveal"],
    component: GlyphWall,
    schema: glyphWallSchema,
    defaultProps: glyphWallDefaults,
    durationInFrames: glyphWallDuration(glyphWallDefaults),
    durationForProps: glyphWallDuration,
    formats: ["vertical", "landscape"],
    inspiredBy: [SPEC],
    importPath: `${BASE}/GlyphWall`,
    cues: glyphWallCues,
  }),
  defineItem({
    id: "type-ghost-complete",
    category: "typography",
    title: "Ghost complete",
    description:
      "A line types with a caret; after each typed part a grey inline suggestion appears, holds and is accepted, inking in left to right while the caret jumps to its end beside a small Tab chip, in a soft editor panel or as bare type. For AI writing tools, autocomplete and 'it finishes your sentence'.",
    tags: ["typing", "autocomplete", "suggestion", "AI", "caret", "editor", "ghost text", "writing", "tab"],
    component: GhostComplete,
    schema: ghostCompleteSchema,
    defaultProps: ghostCompleteDefaults,
    durationInFrames: ghostCompleteDuration(ghostCompleteDefaults),
    durationForProps: ghostCompleteDuration,
    formats: ["vertical", "landscape"],
    inspiredBy: [SPEC],
    importPath: `${BASE}/GhostComplete`,
    cues: ghostCompleteCues,
  }),
];
