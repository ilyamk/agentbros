import assert from "node:assert/strict";
import test from "node:test";
import { chapterSpeech, splitHeardTake, splitTake } from "../src/lib/walkthrough/whole-take";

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
