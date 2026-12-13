import test from "node:test";
import assert from "node:assert/strict";
import {
  SUNO_LIMITS,
  checkConformance,
  chooseTempo,
  designMarkdown,
  designScore,
  negativesInStyle,
  type SunoBrief,
} from "../src/lib/audio-map/suno-score";
import type { AudioMap } from "../src/types/film";

// Events on a 120 BPM grid: one bar is 2 s.
const brief = (patch: Partial<SunoBrief> = {}): SunoBrief => ({
  title: "Test cue",
  durationSec: 16,
  tempoRange: [100, 140],
  style: "Cinematic trailer score, staccato strings, taiko, brass stabs, wide stereo",
  exclude: ["vocals", "choir"],
  events: [
    { atSec: 2, label: "first hit" },
    { atSec: 6, label: "break", kind: "silence", untilSec: 8 },
    { atSec: 8, label: "drop", kind: "drop" },
    { atSec: 14, label: "final", kind: "final-hit" },
  ],
  sections: [
    { name: "Intro", startSec: 0, cues: ["Rising whoosh"] },
    { name: "Build", startSec: 2.05, cues: ["Driving strings"] },
    { name: "Break", startSec: 6, cues: ["Silence"] },
    { name: "Drop", startSec: 8, cues: ["Big impact"] },
    { name: "Final Hit", startSec: 14, cues: ["Massive hit"] },
  ],
  ...patch,
});

const map = (patch: Partial<AudioMap> = {}): AudioMap =>
  ({
    schemaVersion: 1,
    source: { path: "take.mp3", sha256: "0".repeat(64), durationSec: 16.1 },
    tempo: { bpm: 120.4, confidence: 0.8, gridTrust: "reliable" },
    beatsSec: [],
    downbeatsSec: [0.02, 2.31, 4.05, 6.04, 8.03, 10.02, 12.0, 14.01],
    phrases: [],
    sections: [],
    events: [],
    keyMoments: [{ timeSec: 14.0, kind: "drop", strength: 1 }],
    silences: [{ startSec: 6.1, endSec: 7.4 }],
    risers: [],
    energyCurve: [],
    ...patch,
  }) as unknown as AudioMap;

test("tempo: picks the BPM whose bars hold the events, whole numbers first", () => {
  const [best] = chooseTempo(brief().events as never, { range: [100, 140] });
  assert.equal(best!.bpm, 120);
  assert.equal(best!.rmsErrorSec, 0);
  assert.deepEqual(
    best!.events.map((event) => event.bar),
    [2, 4, 5, 8],
  );
});

test("design: snaps sections to bars, writes bracketed cues and checks the limits", () => {
  const design = designScore(brief());
  assert.equal(design.bpm, 120);
  assert.equal(design.totalBars, 8);
  assert.deepEqual(
    design.sections.map((section) => [section.name, section.bar, section.bars]),
    [
      ["Intro", 1, 1],
      ["Build", 2, 2],
      ["Break", 4, 1],
      ["Drop", 5, 3],
      ["Final Hit", 8, 1],
    ],
  );
  assert.match(design.fields.lyrics, /^\[Instrumental\]\n\[Tempo: 120 BPM, 4\/4\]/);
  assert.match(design.fields.lyrics, /\[Drop – 3 bars\]\n\[Big impact\]/);
  assert.equal(design.fields.exclude, "vocals, choir");
  assert.deepEqual(design.warnings, []);
  assert.equal(design.lengths.lyrics, design.fields.lyrics.length);
  assert.match(designMarkdown(design), /## Style of music \(\d+\/1000\)/);
});

test("design: flags negatives in the style, over-long fields and off-grid events", () => {
  const long = "x".repeat(SUNO_LIMITS.style + 1);
  const design = designScore(
    brief({ style: `${long}, no vocals, without choir`, events: [{ atSec: 3, label: "late hit" }], bpm: 120 }),
  );
  assert.deepEqual(negativesInStyle("Funk groove, no vocals, without a choir"), ["no vocals", "without a choir"]);
  assert.ok(design.warnings.some((w) => w.startsWith("Style holds negative phrases")));
  assert.ok(design.warnings.some((w) => w.includes("over Suno's 1000")));
  assert.ok(design.warnings.some((w) => w.includes("late hit at 3 s is -1 s off bar 3")));
});

test("design: an instrumental brief drops lyric lines; a sung one keeps them", () => {
  const lyrics = { Drop: ["Everyone has the same AI"] };
  const instrumental = designScore(brief({ lyrics }));
  assert.doesNotMatch(instrumental.fields.lyrics, /Everyone/);
  assert.ok(instrumental.warnings.some((w) => w.includes("instrumental brief")));
  const sung = designScore(brief({ lyrics, instrumental: false }));
  assert.match(sung.fields.lyrics, /\[Big impact\]\nEveryone has the same AI/);
  assert.doesNotMatch(sung.fields.lyrics, /\[Instrumental\]/);
});

test("check: a close take asks to move the picture, names ignored silences, never retimes the end", () => {
  const design = designScore(
    brief({ events: [...(brief().events as never[]), { atSec: 16, label: "end", kind: "end" }] }),
  );
  const report = checkConformance(design, map({ silences: [] }));
  assert.equal(report.verdict, "retime-picture");
  assert.equal(report.tempo.errorPct, 0.33);
  const first = report.events.find((event) => event.label === "first hit")!;
  assert.equal(first.offsetSec, 0.31);
  assert.equal(report.events.find((event) => event.label === "break")!.found, false);
  assert.deepEqual(
    report.retime.map((move) => move.label),
    ["first hit"],
  );
  assert.ok(report.reasons.some((reason) => reason.startsWith("break: no silence")));
});

test("check: a take on the grid fits; a wrong tempo asks for a new take", () => {
  const design = designScore(brief());
  const fits = checkConformance(design, map({ downbeatsSec: [0, 2, 4, 6, 8, 10, 12, 14] }));
  assert.equal(fits.verdict, "fits");
  const slow = checkConformance(design, map({ tempo: { bpm: 108, confidence: 0.8, gridTrust: "reliable" } as never }));
  assert.equal(slow.verdict, "regenerate");
  assert.ok(slow.reasons[0]!.startsWith("Tempo is -10% off"));
  // A track measured at half or double time is the same grid.
  assert.equal(
    checkConformance(design, map({ tempo: { bpm: 60.2, confidence: 0.8, gridTrust: "reliable" } as never })).tempo
      .errorPct,
    0.33,
  );
});
