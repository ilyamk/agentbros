/**
 * Presentations the timeline renderer draws on a cut between two picture clips (`transition.kind: "presentation"`).
 * Each sits on the cut so its swap point (`peak`, a share of the duration) lands on the cut itself, where the sound
 * cuts: the incoming clip shows its first frame for the `lead` frames before the cut, the outgoing clip holds its last
 * frame for the `rest` after it. `sfx` is the sound a plan's `auto` puts on the cut: a flash hits, a move whooshes.
 */
export const CUT_PRESENTATIONS = {
  "whip-pan": { sfx: "whoosh", peak: 0.5, minFrames: 6, maxFrames: 16 },
  "zoom-through": { sfx: "whoosh", peak: 0.6, minFrames: 8, maxFrames: 30 },
  // The sweep's peak (LIGHT_BURN_PEAK in src/motion/library/transitions/LightBurn.tsx): the cut hides in the flash.
  "light-burn": { sfx: "whoosh", peak: 0.55, minFrames: 8, maxFrames: 20 },
  // One flash frame on the cut (CUT_FLASH_PEAK in src/motion/library/reel/accents/CutFlash.tsx): a single pulse, never
  // longer than 8 frames, so it cannot strobe.
  "cut-flash": { sfx: "impact", peak: 0.4, minFrames: 4, maxFrames: 8 },
  // The shots meet on the face at the deepest push (MATCH_CUT_PEAK in src/motion/library/reel/accents/MatchCut.tsx).
  "match-cut": { sfx: "whoosh", peak: 0.5, minFrames: 6, maxFrames: 12 },
} as const;

export type CutPresentationBlock = keyof typeof CUT_PRESENTATIONS;

export const isCutPresentation = (block: string): block is CutPresentationBlock => block in CUT_PRESENTATIONS;

/** Frames of a presentation before the cut (`lead`) and after it (`rest`). */
export function cutSplit(block: string, frames: number): { lead: number; rest: number } {
  const peak = isCutPresentation(block) ? CUT_PRESENTATIONS[block].peak : 0.5;
  const lead = Math.min(frames, Math.max(0, Math.round(frames * peak)));
  return { lead, rest: frames - lead };
}

/** zoom-through depth on a timeline cut when the plan gives none; fx:check refuses more than 2. */
export const CUT_ZOOM_DEPTH = 1.6;
