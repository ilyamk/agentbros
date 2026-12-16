import type { FilmTargets } from "../../types/film";
import type { FilmType } from "../../types/pipeline";

// Default targets by film type, for the legs a manual or corpus target leaves open. On a real product film (2026-11-20 to 27)
// still-share, climax-shape and loudness-integrated were skipped for lack of a target, and the user saw the dips in
// picture and sound first. A film type's default makes those legs judge instead of skip; a target the film's own
// targets set always wins.

type Range = { min?: number; max?: number };
export type TypeDefaults = {
  stillShare?: Range;
  nearStillShare?: Range;
  pictureDipSec?: Range;
  soundDipSec?: Range;
  loudnessLufs?: Range;
  climax?: NonNullable<FilmTargets["climax"]>;
  /** The end card may sit this many dB under the film before the loudness-sections leg fails. */
  endCardFailDb?: number;
};

/** Loudness acceptable for delivery whatever the film (src/lib/film/targets.ts, LOUDNESS_ALWAYS_*). */
const DELIVERY_LOUDNESS = { min: -17, max: -11 };
/** A film should build to one hit somewhere after its first third: advisory, film:measure only warns on it. */
const CLIMAX = {
  timeShare: { min: 0.3, max: 0.95 },
  prominence: { min: 0.15 },
  breathDepth: {},
  riseFrames: {},
  holdSec: {},
  beatOffsetFrames: {},
};

// provisional: read against a real product film's renders (2026-11-27), not calibrated on the reference corpus. The render
// the user called dipping (round 2) read still-share 0.1, near-still share 0.26, a 3.4 s picture dip and a 4 s sound dip
// at 40-44 s; the re-edit after that feedback (round 3, d820) still fails here: a 2.2 s picture dip at the open, the
// same 4 s sound dip, and an end card 10.8 dB under the film.
const DESIGNED: TypeDefaults = {
  stillShare: { max: 0.1 },
  nearStillShare: { max: 0.2 },
  pictureDipSec: { max: 1.5 },
  soundDipSec: { max: 1.5 },
  loudnessLufs: DELIVERY_LOUDNESS,
  climax: CLIMAX,
  endCardFailDb: 10,
};

export const FILM_TYPE_DEFAULTS: Record<FilmType, TypeDefaults> = {
  "motion-graphics": DESIGNED,
  "ui-demo": DESIGNED,
  explainer: DESIGNED,
  collage: DESIGNED,
  "ai-video": DESIGNED,
  // Real footage breathes: holds and slow passages are part of it, so only long ones are flagged.
  footage: {
    stillShare: { max: 0.15 },
    nearStillShare: { max: 0.5 },
    pictureDipSec: { max: 3 },
    soundDipSec: { max: 2 },
    loudnessLufs: DELIVERY_LOUDNESS,
    climax: CLIMAX,
    endCardFailDb: 12,
  },
  // A presenter holds still by nature; the voice carries the film, so its dips are what matter.
  "talking-head": { stillShare: { max: 0.3 }, soundDipSec: { max: 2 }, loudnessLufs: DELIVERY_LOUDNESS },
  // A replica matches its reference's own numbers, which film:targets measures; a default would only blur them.
  replica: {},
  // provisional: a walkthrough holds a screen while the voice explains it, so stillness is expected; only long dips are flagged.
  walkthrough: {
    stillShare: { max: 0.5 },
    nearStillShare: { max: 0.8 },
    pictureDipSec: { max: 4 },
    soundDipSec: { max: 2.5 },
    loudnessLufs: DELIVERY_LOUDNESS,
  },
};

const open = (range: Range | undefined) => !range || (range.min === undefined && range.max === undefined);

export type EffectiveTargets = {
  targets: FilmTargets | undefined;
  /** The target keys filled in from the film type's defaults. */
  defaulted: Set<string>;
  endCardFailDb?: number;
};

/** The film's targets with every open range its type has a default for filled in. */
export function withTypeDefaults(targets: FilmTargets | undefined, filmType: FilmType | undefined): EffectiveTargets {
  const defaults = filmType ? FILM_TYPE_DEFAULTS[filmType] : undefined;
  const defaulted = new Set<string>();
  if (!defaults) return { targets, defaulted };
  const base: FilmTargets = targets ?? {
    schemaVersion: 1,
    source: "manual",
    reason: `no targets: ${filmType} defaults only`,
    measuredFrom: {},
    medianShotSec: {},
    shotLengthVariety: {},
    cutsPerMinute: {},
    stillShare: {},
    longestStillSec: {},
    audioRequired: true,
    loudnessLufs: {},
    cutsOnAudioRatio: {},
  };
  const filled: FilmTargets = { ...base };
  for (const key of ["stillShare", "nearStillShare", "pictureDipSec", "soundDipSec", "loudnessLufs"] as const) {
    const wanted = defaults[key];
    if (wanted && open(base[key])) {
      filled[key] = wanted;
      defaulted.add(key);
    }
  }
  if (defaults.climax && !base.climax) {
    filled.climax = defaults.climax;
    defaulted.add("climax");
  }
  return {
    targets: targets || defaulted.size ? filled : targets,
    defaulted,
    ...(defaults.endCardFailDb !== undefined ? { endCardFailDb: defaults.endCardFailDb } : {}),
  };
}
