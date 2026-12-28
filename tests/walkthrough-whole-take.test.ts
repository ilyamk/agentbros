import assert from "node:assert/strict";
import test from "node:test";
import { chapterSpeech, splitHeardTake, splitTake, strayPieces, takeSound } from "../src/lib/walkthrough/whole-take";

const lines = [
  { beat: "hook", text: "Meet OKKO.", tone: "warm" },
  { beat: "find", text: "Find anyone, by topic." },
  { beat: "end", text: "OKKO. Everyone you know." },
];

test("a chapter take joins the lines, tags each tone and speaks OKKO by its IPA", () => {
  const speech = chapterSpeech(lines, { OKKO: "ˈoʊkoʊ" });
  assert.equal(speech.approvedText, "Meet OKKO. Find anyone, by topic. OKKO. Everyone you know.");
  assert.deepEqual(
    speech.spans.map((s) => speech.approvedText.slice(s.start, s.end)),
    lines.map((l) => l.text),
  );
  assert.equal(speech.pronunciations.length, 2);
  assert.match(speech.directedText, /^\[warm\] Meet \/ˈoʊkoʊ\/\. Find anyone/);
  assert.equal(speech.directedText.includes("OKKO"), false);
});

test("a whole take is cut into beats halfway through the pauses between them", () => {
  const words = [
    { text: "Meet", start: 0.1, end: 0.4 },
    { text: "OKKO.", start: 0.45, end: 0.9 },
    { text: "Find", start: 1.5, end: 1.7 },
    { text: "anyone,", start: 1.75, end: 2.1 },
    { text: "by", start: 2.2, end: 2.3 },
    { text: "topic.", start: 2.35, end: 2.8 },
    { text: "OKKO.", start: 3.4, end: 3.8 },
    { text: "Everyone", start: 4, end: 4.4 },
    { text: "you", start: 4.45, end: 4.6 },
    { text: "know.", start: 4.65, end: 5 },
  ];
  const pieces = splitTake(words, lines, 5.4);
  assert.deepEqual(
    pieces.map((p) => [p.beat, Math.round(p.from * 1000) / 1000, Math.round(p.to * 1000) / 1000]),
    [
      ["hook", 0, 1.2],
      ["find", 1.2, 3.1],
      ["end", 3.1, 5.4],
    ],
  );
  assert.deepEqual(
    pieces[1]!.words.map((w) => w.text),
    ["Find", "anyone,", "by", "topic."],
  );
  assert.ok(Math.abs(pieces[1]!.words[0]!.start - 0.3) < 1e-9);
  assert.throws(() => splitTake([...words, { text: "extra", start: 5.1, end: 5.3 }], lines, 5.4), /more word/);
});

test("a take timed by a recogniser is cut at the script's beats even where it misheard", () => {
  const lines = [
    { beat: "a", text: "Open OKKO and pick five files." },
    { beat: "b", text: "Then press Share." },
  ];
  const heard = ["Open", "Oko", "and", "pick", "5", "files.", "Then", "press", "share."].map((text, i) => ({
    text,
    start: i * 0.4 + (i > 5 ? 1 : 0),
    end: i * 0.4 + 0.3 + (i > 5 ? 1 : 0),
  }));
  const [a, b] = splitHeardTake(heard, lines, 5);
  assert.deepEqual(
    a!.words.map((w) => w.text),
    ["Open", "Oko", "and", "pick", "5", "files."],
  );
  assert.equal(b!.words[0]!.text, "Then");
  assert.ok(Math.abs(a!.to - (2.3 + 3.4) / 2) < 1e-9 && a!.to === b!.from && b!.to === 5);
  assert.throws(() => splitHeardTake(heard.slice(0, 3), lines, 5), /re-voice/);
});

/** A take that speaks in the given spans and is silent elsewhere. */
const spoken = (durationSec: number, spans: [number, number][]) => {
  const rate = 16_000;
  const samples = new Float32Array(durationSec * rate);
  for (const [from, to] of spans)
    for (let i = Math.round(from * rate); i < to * rate; i++) samples[i] = 0.2 * Math.sin(i * 0.2);
  return takeSound(samples, rate);
};
const two = [
  { beat: "a", text: "Check it." },
  { beat: "b", text: "Monday starts." },
];
// The provider says Monday starts at 1.474; it is heard from 1.36, so halfway between the words lies inside it.
const late = [
  { text: "Check", start: 0.1, end: 0.5 },
  { text: "it.", start: 0.6, end: 1.36 },
  { text: "Monday", start: 1.474, end: 1.84 },
  { text: "starts.", start: 1.92, end: 2.4 },
];

test("late word times do not cut the next beat's first word: the cut lies in the silence before it", () => {
  const sound = spoken(2.5, [
    [0.1, 0.56],
    [0.6, 1.06],
    [1.36, 1.9],
    [1.95, 2.4],
  ]);
  const [a, b] = splitTake(late, two, 2.5, sound);
  assert.ok(Math.abs(a!.to - 1.21) < 0.011, `${a!.to}`);
  assert.equal(b!.from, a!.to);
  assert.ok(Math.abs(b!.words[0]!.start - (1.474 - b!.from)) < 1e-9);
  assert.ok(splitTake(late, two, 2.5)[0]!.to > 1.36, "word times alone cut inside the word");
  assert.equal(splitHeardTake(late, two, 2.5, sound)[0]!.to, a!.to);
});

test("a take with no silence between two beats is refused, not cut through a word", () => {
  assert.throws(
    () => splitTake(late, two, 2.5, spoken(2.5, [[0.1, 2.4]])),
    /No silence between beats a and b near 1\.4/,
  );
});

test("a piece of the next word left at a take's end is found; a breath, a short word nearby and a lone word are not", () => {
  const found = strayPieces(
    spoken(3, [
      [0.1, 1.2],
      [2.6, 2.68],
    ]),
  );
  assert.equal(found.length, 1);
  assert.ok(Math.abs(found[0]!.at - 2.6) < 0.011 && Math.abs(found[0]!.sec - 0.08) < 0.011);

  const breath = spoken(3, [[0.1, 1.2]]);
  for (let i = 520; i < 536; i++) breath.levels[i] = -17 - 30;
  assert.deepEqual(strayPieces(breath), []);
  // prettier-ignore
  assert.deepEqual(strayPieces(spoken(3, [[0.1, 1.2], [1.3, 1.38], [1.5, 2.4]])), []);
  assert.deepEqual(strayPieces(spoken(1, [[0.4, 0.5]])), []);
});
