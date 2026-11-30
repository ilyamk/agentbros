import assert from "node:assert/strict";
import test from "node:test";
import { measureFilm } from "../src/lib/film/measure";
import { readCues } from "../src/lib/film/readings";
import { withTypeDefaults } from "../src/lib/film/type-defaults";
import type { FilmEvidence } from "../src/lib/film/evidence";
import { CueSheetSchema, FilmTargetsSchema, type CueSheet } from "../src/types/film";

// A real film's defects, as small evidence: four boundaries planned as carries, and dips in picture and sound
// that the user saw before any sensor did.

const DURATION = 12;

/** Ten motion samples a second at a steady 5% change, with what a test overrides by time. */
function evidence(
  shape: (timeSec: number) => number = () => 0.05,
  options: { boundaries?: { timeSec: number; kind: string }[]; lufs?: (second: number) => number } = {},
): FilmEvidence {
  const motion = Array.from({ length: DURATION * 10 - 1 }, (_, index) => {
    const timeSec = Math.round(index + 1) / 10;
    return { timeSec, energy: 3, changed: shape(timeSec) };
  });
  return {
    schemaVersion: 3,
    sha256: "b".repeat(64),
    path: "x.mp4",
    video: { width: 1920, height: 1080, fps: 30, frameCount: DURATION * 30, durationSec: DURATION, hasAudio: true },
    detector: "test",
    boundaries: (options.boundaries ?? []).map(({ timeSec, kind }) => ({
      timeSec,
      startSec: timeSec,
      endSec: timeSec,
      kind,
      confidence: 0.9,
      measures: { engines: 2, changedFraction: 0.9 },
    })),
    candidateCount: 0,
    motion,
    audio: {
      integratedLufs: -14,
      loudnessRangeLu: 5,
      truePeakDb: -1.5,
      perSecond: Array.from({ length: DURATION }, (_, second) => ({
        timeSec: second,
        lufs: options.lufs ? options.lufs(second) : -14,
      })),
      silences: [],
    },
  };
}

const leg = (measure: ReturnType<typeof measureFilm>, id: string) => {
  const found = measure.legs.find((row) => row.id === id);
  assert.ok(found, `no leg ${id}`);
  return found;
};

const sheet = (kind: "cut" | "carry"): CueSheet =>
  CueSheetSchema.parse({
    schemaVersion: 1,
    fps: 30,
    audioMapPath: "map.json",
    musicOffsetSec: 0,
    cues: [2, 4, 6, 8].map((sec) => ({
      id: `c${sec}`,
      kind,
      intentSec: sec,
      snap: "downbeat",
      snappedSec: sec,
      frame: sec * 30,
      deltaSec: 0,
    })),
  });

/** A push that builds into each boundary and lets go after it: twice the motion a second away, never a jump. */
const pushes = (timeSec: number) => {
  const nearest = Math.min(...[2, 4, 6, 8].map((sec) => Math.abs(sec - timeSec)));
  return nearest <= 0.3 ? 0.1 - nearest * 0.1 : 0.05;
};

test("a carry is judged by motion through its cue: the carries that failed as cuts pass without a flash", () => {
  const film = evidence(pushes);
  const asCuts = measureFilm({ evidence: film, cueSheet: sheet("cut") });
  assert.equal(leg(asCuts, "cue-sheet-drift").status, "fail", "as cuts, a continuous move shows no change");

  const asCarries = measureFilm({ evidence: film, cueSheet: sheet("carry") });
  const drift = leg(asCarries, "cue-sheet-drift");
  assert.equal(drift.status, "pass", drift.message);
  assert.match(drift.message, /Of 4 carries, 4 move through their cue with a peak/);
  const reading = readCues(film, sheet("carry"));
  assert.deepEqual(reading.confirmedTimes, [2, 4, 6, 8], "carried boundaries still count as shot boundaries");
  assert.ok(reading.rows.every((row) => row.state === "carried"));
});

test("a carry gamed with a flash reads as a cut; one that stalls fails; one with no peak warns", () => {
  // A white flash at 6 s: a detected hard cut and a spike where continuous motion was planned.
  const flashed = evidence((time) => (Math.abs(time - 6) < 0.05 ? 0.9 : pushes(time)), {
    boundaries: [{ timeSec: 6, kind: "cut" }],
  });
  const gamed = measureFilm({ evidence: flashed, cueSheet: sheet("carry") });
  assert.equal(leg(gamed, "cue-sheet-drift").status, "warn");
  assert.ok(leg(gamed, "cue-sheet-drift").evidence.some((line) => /c6: carry .* hard-cut/.test(line)));
  assert.match(leg(gamed, "cue-sheet-drift").fix ?? "", /remove the flash/);

  const stalled = evidence((time) => (Math.abs(time - 8) <= 0.4 ? 0 : pushes(time)));
  const stalls = measureFilm({ evidence: stalled, cueSheet: sheet("carry") });
  assert.equal(leg(stalls, "cue-sheet-drift").status, "fail", "a quarter of the boundaries stop");
  assert.equal(readCues(stalled, sheet("carry")).confirmedTimes.includes(8), false);

  const glide = measureFilm({ evidence: evidence(), cueSheet: sheet("carry") });
  assert.equal(leg(glide, "cue-sheet-drift").status, "warn");
  assert.match(leg(glide, "cue-sheet-drift").message, /4 move with no peak/);
});

const MANUAL = FilmTargetsSchema.parse({
  schemaVersion: 1,
  source: "manual",
  reason: "pace by hand, as on a real film",
  medianShotSec: {},
  shotLengthVariety: {},
  cutsPerMinute: {},
  stillShare: {},
  longestStillSec: { max: 5 },
  audioRequired: true,
  loudnessLufs: {},
  cutsOnAudioRatio: {},
});

test("a bespoke film type's defaults judge what manual targets leave open: dips fail instead of skipping", () => {
  // A 2.5 s lull in the picture at 3 s and a 3 s slide in the sound at 6 s, as on the render the user called dipping.
  const dipping = evidence((time) => (time >= 3 && time < 5.5 ? 0.004 : 0.05), {
    lufs: (second) => (second >= 6 && second < 9 ? -27 : -14),
  });
  const untyped = measureFilm({ evidence: dipping, targets: MANUAL });
  for (const id of [
    "still-share",
    "near-still-share",
    "picture-dips",
    "sound-dips",
    "loudness-integrated",
    "climax-shape",
  ])
    assert.equal(leg(untyped, id).status, "skipped", `${id} without a film type has no target`);

  const typed = measureFilm({ evidence: dipping, targets: MANUAL, filmType: "motion-graphics" });
  assert.equal(leg(typed, "picture-dips").status, "fail");
  assert.match(leg(typed, "picture-dips").evidence.join(), /^3\.\d-5\.\d s$/);
  assert.match(leg(typed, "picture-dips").message, /motion-graphics default/);
  assert.equal(leg(typed, "sound-dips").status, "fail");
  assert.deepEqual(leg(typed, "sound-dips").evidence, ["6-9 s"]);
  assert.equal(leg(typed, "near-still-share").status, "fail");
  assert.equal(leg(typed, "loudness-integrated").status, "pass");
  assert.notEqual(leg(typed, "climax-shape").status, "fail", "the climax stays advisory");
  assert.equal(typed.verdict, "fail");

  const steady = measureFilm({ evidence: evidence(), targets: MANUAL, filmType: "motion-graphics" });
  for (const id of ["still-share", "near-still-share", "picture-dips", "sound-dips", "loudness-integrated"])
    assert.equal(leg(steady, id).status, "pass", `${id}: ${leg(steady, id).message}`);
});

test("a dip the audio map names as a silence is allowed; the film's own target beats the default; a replica gets none", () => {
  const silent = evidence(() => 0.05, { lufs: (second) => (second >= 6 && second < 9 ? -40 : -14) });
  const audioMap = {
    silences: [{ startSec: 6, endSec: 9 }],
    sections: [],
    phrases: [],
    events: [],
    keyMoments: [],
    beatsSec: [],
    downbeatsSec: [],
    tempo: { gridTrust: "none" },
  } as unknown as Parameters<typeof measureFilm>[0]["audioMap"];
  const named = measureFilm({ evidence: silent, targets: MANUAL, filmType: "explainer", audioMap });
  assert.equal(leg(named, "sound-dips").status, "pass");

  const own = withTypeDefaults({ ...MANUAL, soundDipSec: { max: 4 } }, "motion-graphics");
  assert.deepEqual(own.targets?.soundDipSec, { max: 4 });
  assert.equal(own.defaulted.has("soundDipSec"), false);
  assert.equal(withTypeDefaults(MANUAL, "replica").defaulted.size, 0);
  assert.equal(
    withTypeDefaults(undefined, "talking-head").targets?.nearStillShare,
    undefined,
    "a presenter may hold still",
  );
});

test("for a bespoke type the end card fails at 10 dB under the film, where the generic limit only warned", () => {
  const fading = evidence(() => 0.05, { lufs: (second) => (second >= 9 ? -25 : -14) });
  assert.equal(leg(measureFilm({ evidence: fading, targets: MANUAL }), "loudness-sections").status, "warn");
  assert.equal(
    leg(measureFilm({ evidence: fading, targets: MANUAL, filmType: "motion-graphics" }), "loudness-sections").status,
    "fail",
  );
});
