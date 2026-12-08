import test from "node:test";
import assert from "node:assert/strict";
import { CAPTION_SAFE_ZONE } from "../src/lib/captions/readability";
import { combineCameras } from "../src/motion/fx-camera";
import {
  dotDarkness,
  dotReach,
  dotRevealCues,
  dotRevealDefaults,
  dotRevealFrames,
  dotRevealState,
} from "../src/motion/library/reel/light/DotReveal";
import {
  gradeSwipeCues,
  gradeSwipeDefaults,
  gradeSwipeFrames,
  gradeSwipeState,
} from "../src/motion/library/reel/light/GradeSwipe";
import { LOOKS, SKIN_SAMPLES, applyLook, envelope, hueSat, lookFilter } from "../src/motion/library/reel/light/looks";
import {
  moodGradeAt,
  moodGradeCues,
  moodGradeDefaults,
  moodGradeFrames,
  moodGradeState,
  moodGradeVignetteCues,
  moodGradeVignetteDefaults,
  moodGradeVignetteFrames,
  moodGradeVignetteState,
} from "../src/motion/library/reel/light/MoodGrade";
import {
  spotlightCues,
  spotlightDefaults,
  spotlightFrames,
  spotlightState,
} from "../src/motion/library/reel/light/Spotlight";
import { BeatKindSchema } from "../src/types/fx-plan";
import type { LibraryItem } from "../src/motion/library/types";
import { loadOverlayRegistry } from "../src/lib/library/load";

// The film strip draws footage frames through @remotion/media, which resolves in node only through the library
// loader's hook; the family and the strip load after it.
let items: LibraryItem[] = [];
let FT!: typeof import("../src/motion/library/reel/light/FilmTimeline");
test.before(async () => {
  await loadOverlayRegistry();
  items = (await import("../src/motion/library/reel/light")).items;
  FT = await import("../src/motion/library/reel/light/FilmTimeline");
});

const IDS = [
  "fx-spotlight",
  "fx-mood-grade",
  "fx-mood-grade-vignette",
  "fx-grade-swipe",
  "fx-film-timeline",
  "fx-dot-reveal",
];
const item = (id: string) => {
  const found = items.find((entry) => entry.id === id);
  assert.ok(found, `${id} is registered`);
  return found;
};
const hero = (cues: { weight?: string; frame: number }[]) => {
  const heroes = cues.filter((cue) => cue.weight === "hero");
  assert.equal(heroes.length, 1, "exactly one hero cue");
  return heroes[0]!.frame;
};

test("family D registers its six blocks with defaults that parse and durations that match", () => {
  assert.deepEqual(items.map((entry) => entry.id).sort(), [...IDS].sort());
  for (const id of IDS) {
    const entry = item(id);
    assert.equal(entry.category, "effects");
    const parsed = entry.schema.parse({});
    assert.deepEqual(parsed, entry.defaultProps, `${id} defaults parse`);
    assert.equal(entry.durationForProps?.(entry.defaultProps), entry.durationInFrames, `${id} duration`);
    assert.ok(entry.cues, `${id} has cues`);
  }
});

test("every block carries family, beats from BeatKindSchema, intensity and a showcase", () => {
  for (const id of IDS) {
    const overlay = item(id).overlay;
    assert.ok(overlay, `${id} has overlay metadata`);
    assert.equal(overlay.family, "light");
    assert.ok(overlay.beats?.length, `${id} has beats`);
    for (const beat of overlay.beats!) assert.ok(BeatKindSchema.safeParse(beat).success, `${id}: ${beat}`);
    assert.ok(overlay.intensity && overlay.intensity[0] >= 1 && overlay.intensity[1] <= 5);
    const show = overlay.showcase!;
    assert.ok(show.atSec! >= 1 && show.atSec! <= 8, `${id} showcase second`);
    assert.ok(show.durationSec! > 0);
    // A front block must not list the camera layer: the showcase and the timeline would only run cameraAt.
    assert.equal(overlay.layers.includes("camera"), Boolean(item(id).cameraAt), `${id} camera layer iff cameraAt`);
  }
});

test("looks are skin-safe: no green or magenta shift, never clipped to white", () => {
  for (const look of LOOKS)
    for (const skin of SKIN_SAMPLES) {
      const out = applyLook(look, skin);
      const { hue, sat } = hueSat(out);
      if (look !== "bw") {
        assert.ok(sat > 0.08, `${look} keeps skin coloured`);
        assert.ok(hue >= 8 && hue <= 45, `${look} keeps skin hue orange (${hue.toFixed(1)}°)`);
      } else assert.ok(sat < 0.02, "bw is neutral");
      const luma = 0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2];
      assert.ok(luma < 0.93 && Math.min(...out) < 0.9, `${look} does not clip skin to white`);
    }
  assert.equal(lookFilter("pop", 0), "", "no filter at strength 0");
  assert.match(lookFilter("bw", 1), /grayscale\(1\.0000\)/);
  assert.doesNotMatch(
    Object.values(LOOKS)
      .map((look) => lookFilter(look, 1))
      .join(" "),
    /hue-rotate\((-?[1-9]\d|[6-9])/,
  );
});

test("envelope rises, holds and returns to nothing", () => {
  assert.equal(envelope(-1, 6, 10, 6), 0);
  assert.equal(envelope(0, 6, 10, 6), 0);
  assert.equal(envelope(6, 6, 10, 6), 1);
  assert.equal(envelope(15, 6, 10, 6), 1);
  assert.equal(envelope(22, 6, 10, 6), 0);
});

test("fx-mood-grade: a camera filter only, eased in to the hero cue, gone at the end, under 2x with a punch", () => {
  const p = moodGradeDefaults;
  const end = moodGradeFrames(p);
  assert.equal(moodGradeAt(0, p).filter, undefined, "first frame untouched");
  assert.equal(moodGradeState(hero(moodGradeCues(p)), p).strength, 1, "hero cue on full strength");
  assert.equal(moodGradeAt(end, p).filter, undefined, "last frame untouched");
  for (let f = 0; f <= end; f++) {
    const state = moodGradeAt(f, p);
    assert.deepEqual([state.scale, state.x, state.y], [1, 0, 0]);
    assert.deepEqual(state, moodGradeAt(f, p), "deterministic");
  }
  const peak = combineCameras([moodGradeAt(p.inFrames, p), { scale: 1.1, x: 0, y: 0 }]);
  assert.ok(peak.scale < 2);
  assert.match(peak.filter, /saturate/);
  const at = item("fx-mood-grade").cameraAt!;
  assert.deepEqual(at(10, p, { fps: 30, durationInFrames: end, seed: "a" }), moodGradeAt(10, p));
});

test("fx-grade-swipe: seam sweeps to rest on the hero cue, grade and seam leave the picture clean", () => {
  const p = gradeSwipeDefaults;
  const first = gradeSwipeState(0, p);
  assert.equal(first.seam, 0);
  assert.equal(first.strength, 0);
  const rest = gradeSwipeState(hero(gradeSwipeCues(p)), p);
  assert.equal(rest.seam, p.restShare);
  assert.equal(rest.strength, p.amount);
  const last = gradeSwipeState(gradeSwipeFrames(p), p);
  assert.equal(last.strength, 0);
  assert.equal(last.seamOpacity, 0);
  assert.deepEqual(gradeSwipeState(30, p), gradeSwipeState(30, p));
  assert.equal(item("fx-grade-swipe").overlayBox, undefined, "a full-frame grade has no card box");
});

test("fx-spotlight: dark at first, opens on the hero cue, seeded glitter, gone at the end", () => {
  const p = spotlightDefaults;
  assert.equal(spotlightState(0, p).strength, 0);
  const hit = hero(spotlightCues(p));
  assert.equal(spotlightState(hit, p).strength, 1);
  assert.ok(spotlightState(hit + 4, p).specks.length > 0, "glitter on the hit");
  assert.equal(spotlightState(hit + 4, { ...p, glitter: false }).specks.length, 0);
  const last = spotlightState(spotlightFrames(p), p);
  assert.equal(last.strength, 0);
  assert.deepEqual(spotlightState(hit + 6, p), spotlightState(hit + 6, p), "deterministic");
  assert.notDeepEqual(spotlightState(hit + 6, p).specks, spotlightState(hit + 6, { ...p, seed: "other" }).specks);
  // Glitter stays off the face: never nearer the anchor than the pool's rim.
  for (let f = 0; f < spotlightFrames(p); f++)
    for (const speck of spotlightState(f, p).specks)
      assert.ok(Math.hypot(speck.x - p.anchorX, speck.y - p.anchorY) > p.radius * 0.8);
  assert.equal(item("fx-spotlight").overlayBox, undefined, "full-frame light: no card box");
  // Few, large glints: at most eight at once, each at least 14 px (7 px at half size) at its peak.
  for (let f = 0; f < spotlightFrames(p); f++) {
    const visible = spotlightState(f, p).specks.filter((speck) => speck.size > 2);
    assert.ok(visible.length <= 8 || f < hit, `frame ${f}: ${visible.length} glints`);
  }
});

test("fx-dot-reveal: nothing at the ends, the screen fills on the hero cue, the face stays clean", () => {
  const p = dotRevealDefaults;
  const reach = dotReach(p);
  const darkAt = (frame: number, dist: number) => dotDarkness(dist, p, dotRevealState(frame, p, reach), reach);
  assert.equal(darkAt(0, reach * 0.8), 0, "first frame clean");
  const hit = hero(dotRevealCues(p));
  assert.ok(darkAt(hit, reach * 0.9) > 0.6, "far field near solid at the hit");
  assert.equal(darkAt(dotRevealFrames(p) - 1, reach * 0.9), 0, "last frame clean");
  for (let f = 0; f < dotRevealFrames(p); f++) assert.equal(darkAt(f, p.faceRadius), 0, "no dots on the face");
  assert.equal(darkAt(hit + 2, 600), darkAt(hit + 2, 600), "deterministic");
});

test("fx-film-timeline: slides in to land on the hero cue, ticks per frame, box inside the safe zone", () => {
  const p = FT.filmTimelineDefaults;
  assert.equal(FT.filmTimelineState(0, p).opacity, 0);
  const cues = FT.filmTimelineCues(p);
  const land = FT.filmTimelineState(hero(cues), p);
  assert.equal(land.slide, 0);
  assert.equal(land.opacity, 1);
  assert.equal(cues.filter((cue) => cue.sfx === "tick").length, p.count - 1, "a tick per frame boundary");
  assert.equal(FT.filmTimelineState(FT.filmTimelineFrames(p), p).opacity, 0);
  assert.deepEqual(FT.filmTimelineState(40, p), FT.filmTimelineState(40, p));
  const box = FT.filmTimelineBox(p);
  const zone = CAPTION_SAFE_ZONE.vertical;
  assert.ok(box.x * 1080 >= zone.left && (box.x + box.w) * 1080 <= zone.right, "inside horizontally");
  assert.ok(box.y * 1920 >= zone.top && (box.y + box.h) * 1920 <= zone.bottom, "inside vertically");
  assert.deepEqual(item("fx-film-timeline").overlay!.box, box);
  assert.equal(item("fx-film-timeline").overlay!.yieldCaptions, "hide");
});

test("fx-film-timeline: frames sampled evenly from the source, the code reads source m:ss", () => {
  assert.deepEqual(FT.filmFrameTimes({ count: 4, fromSec: 10, toSec: 18 }), [11, 13, 15, 17]);
  assert.equal(FT.filmTimecode(0), "0:00");
  assert.equal(FT.filmTimecode(75.9), "1:15");
  assert.equal(FT.filmTimecode(3725), "1:02:05");
  const p = FT.filmTimelineSchema.parse({ media: "projects/x/clip.mp4", fromSec: 2, toSec: 12 });
  assert.equal(p.media, "projects/x/clip.mp4");
});

test("fx-mood-grade-vignette: the front half shares the grade's envelope and lands silently with it", () => {
  const grade = moodGradeDefaults;
  const vignette = moodGradeVignetteDefaults;
  assert.equal(moodGradeFrames(grade), moodGradeVignetteFrames(vignette));
  for (let f = 0; f <= moodGradeFrames(grade); f++)
    assert.ok(
      Math.abs(moodGradeVignetteState(f, vignette).darkness / vignette.strength - moodGradeState(f, grade).strength) <
        1e-9,
      `frame ${f}`,
    );
  assert.equal(moodGradeVignetteCues(vignette)[0]!.sfx, "none");
  assert.ok(item("fx-mood-grade").overlay!.pairsWith!.includes("fx-mood-grade-vignette"));
});
