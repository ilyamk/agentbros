import assert from "node:assert/strict";
import test from "node:test";
import type { CaptionPage, CaptionWord } from "../src/lib/captions/pages";
import { planCaptionFrame, presetLayout, type Measure } from "../src/motion/library/captions/plan";
import { phraseOpacity, sweepAt, sweepClip } from "../src/motion/library/captions/speech";
import { CAPTION_PRESETS, captionStyleSchema, type CaptionStyleProps } from "../src/motion/library/captions/style";

const width = 1080;
const height = 1920;
const fps = 30;
const measure: Measure = { width: (text) => Array.from(text).length * 0.55, ascent: () => 0.9, descent: () => 0.2 };
const words: CaptionWord[] = [
  { text: "A", start: 0, end: 0.12 },
  { text: "cinematic", start: 0.13, end: 0.8 },
  { text: "portrait", start: 0.82, end: 1.31 },
];
const props = (override: Partial<CaptionStyleProps> = {}) =>
  captionStyleSchema.parse({ ...CAPTION_PRESETS["speech-ribbon"], words, ...override });
const planAt = (p: CaptionStyleProps, frame: number) =>
  planCaptionFrame(p, presetLayout(p, width, height), measure, frame, fps, height)!;

test("beats use measured syllable widths and skip incompatible annotations", () => {
  const word = { text: "A\u0301br", start: 1, end: 2 };
  const entry = {
    start: 1,
    syllables: [
      { end: 1.8, through: 1 },
      { end: 2, through: 3 },
    ],
  };
  const widthOfPrefix = (text: string) => (text === word.text ? 70 : text === "A\u0301" ? 20 : 0);
  assert.equal(sweepAt(word, entry, 1, "en", widthOfPrefix), 0);
  assert.equal(sweepAt(word, entry, 1.8, "en", widthOfPrefix), 20 / 70);
  assert.equal(sweepAt(word, entry, 2, "en", widthOfPrefix), 1);
  assert.equal(sweepAt(word, { start: 1, syllables: [{ end: 2.1, through: 4 }] }, 1.5, "en", widthOfPrefix), 0.5);
  assert.equal(props({ performance: [entry] }).performance?.[0]?.syllables?.length, 2);
});

test("stress ranks content words and defers to an editor's marked word", () => {
  const performance = [
    { start: 0, stress: 1 },
    { start: 0.82, stress: 0.95, energy: 0.75 },
  ];
  assert.equal(planAt(props({ performance }), 29).words.find((word) => word.role === "key")?.text, "portrait");
  const marked = words.map((word) => ({ ...word, emphasis: word.text === "cinematic" }));
  assert.equal(
    planAt(props({ words: marked, performance }), 29).words.find((word) => word.role === "key")?.text,
    "cinematic",
  );
});

test("tracked bands keep the page at one position while explicit placement takes precedence", () => {
  const p = props({
    uiZone: "ad-reels",
    avoid: [{ from: 0.5, to: 1.1, left: 0.1, right: 0.9, top: 0.42, bottom: 0.67 }],
  });
  const frame = planAt(p, 14);
  assert.equal(frame.position, "upper");
  assert.equal(planAt(p, 30).position, frame.position);
  assert.equal(planAt({ ...p, positions: [{ from: 0, to: 2, position: "middle" }] }, 14).position, "middle");
});

test("new captions reveal lines without disturbing word positions, and remain clear through the last syllable", () => {
  const p = props();
  const opening = planAt(p, 1);
  const settled = planAt(p, 20);
  assert.equal(opening.words[0]?.left, settled.words[0]?.left);
  assert.ok((opening.words[0]?.speech?.reveal ?? 1) < (settled.words[0]?.speech?.reveal ?? 0));
  const page: CaptionPage = { words, start: 0, end: 1.62, lines: [[0, 1, 2]] };
  assert.equal(phraseOpacity(page, 1.31), 1);
  assert.ok(phraseOpacity(page, 1.58) < 1);
  const old = captionStyleSchema.parse({ ...CAPTION_PRESETS["clean-sentence"], words });
  assert.ok(!planAt(old, 20).words.some((word) => word.speech));
});

test("speech accents reveal prefixes in the word's reading direction", () => {
  assert.equal(sweepClip("voice", 100, 0, 0.3), "inset(-50% 70% -50% -25%)");
  assert.equal(sweepClip("«صوت»", 100, 0, 0.3), "inset(-50% -25% -50% 70%)");
  assert.equal(sweepClip("שלום", 100, 0, 0.3), "inset(-50% -25% -50% 70%)");
});
