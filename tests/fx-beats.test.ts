import test from "node:test";
import assert from "node:assert/strict";
import { markBeats, sentencesOf, transcriptHashOf } from "../src/lib/fx/beats";
import { fxContextMarkdown, timecode } from "../src/lib/fx/context";
import type { ClockWord } from "../src/lib/fx/words";

/** Words at 30 fps: each 6 frames long with a 2-frame gap; `pauseAfter` adds a 1 s pause after an index. */
const say = (text: string, pauseAfter: number[] = []): ClockWord[] => {
  let at = 0;
  return text.split(" ").map((token, index) => {
    const word = {
      id: `w${index}`,
      text: token,
      start: at,
      end: at + 6,
      trackId: "captions",
      clipId: "K1",
      clipped: false,
    };
    at += 8 + (pauseAfter.includes(index) ? 30 : 0);
    return word;
  });
};

test("sentences split at terminal punctuation and at pauses", () => {
  const words = say("Hello there. How are you Fine thanks", [4]);
  assert.deepEqual(
    sentencesOf(words, 30).map((sentence) => sentence.map((word) => word.text).join(" ")),
    ["Hello there.", "How are you", "Fine thanks"],
  );
});

test("auto-beats: hook, number with its unit, negation, question, CTA and a list of ordinals", () => {
  const words = say(
    "Я удвоил охваты за 3 недели. Это не магия. Почему это работает? Во-первых монтаж. Во-вторых звук. Подпишитесь на канал.",
  );
  const beats = markBeats(words, 30);
  const kinds = beats.map((beat) => beat.kind);
  for (const kind of ["hook", "number", "negation", "question", "list", "cta"])
    assert.ok(kinds.includes(kind as never), kind);
  const number = beats.find((beat) => beat.kind === "number")!;
  assert.equal(number.text, "3 недели.");
  const list = beats.find((beat) => beat.kind === "list")!;
  assert.equal(list.items!.length, 2);
  assert.deepEqual(
    beats.map((beat) => beat.id),
    beats.map((_, index) => `b${index + 1}`),
  );
  assert.ok(beats.every((beat) => beat.source === "auto"));
});

test("a long sentence with nothing marked is an explanation; English negations count", () => {
  const long = say(Array.from({ length: 20 }, () => "lorem").join(" ") + ".");
  assert.ok(markBeats(long, 30).some((beat) => beat.kind === "explanation"));
  assert.ok(markBeats(say("This is not a trick."), 30).some((beat) => beat.kind === "negation"));
  const cta = markBeats(say("Подпишитесь, чтобы не пропустить разбор."), 30);
  assert.equal(cta.filter((beat) => beat.kind === "negation").length, 0, "a CTA's 'не' is not a negation beat");
});

test("the transcript hash follows ids and text, not timing", () => {
  const words = say("one two three");
  const shifted = words.map((word) => ({ ...word, start: word.start + 5, end: word.end + 5 }));
  assert.equal(transcriptHashOf(words), transcriptHashOf(shifted));
  assert.notEqual(transcriptHashOf(words), transcriptHashOf(say("one two four")));
  assert.match(transcriptHashOf(words), /^sha256:[a-f0-9]{64}$/);
});

test("fx-context.md carries the plan header, word ids by sentence, beats, cuts and room above the head", () => {
  const words = say("Это не магия. Подпишитесь.");
  const sentences = sentencesOf(words, 30);
  const markdown = fxContextMarkdown({
    project: "demo",
    revision: 4,
    fps: 30,
    durationFrames: 90,
    transcriptHash: transcriptHashOf(words),
    intensity: 3,
    platform: "reels",
    placement: "organic",
    sentences,
    beats: markBeats(words, 30),
    cuts: [{ afterClip: "K1", frame: 40, sameAsset: true }],
    subject: { faceShare: 0.9, faceWidth: 0.3 },
    rooms: sentences.map(() => ({ aboveHead: 0.2, faceX: 0.5 })),
  });
  assert.match(markdown, /"timelineRevision": 4/);
  assert.match(markdown, /"subject": "present"/);
  assert.match(markdown, /\[w1 00:00\.3\] не/);
  assert.match(markdown, /room 0\.20 · face x 0\.50/);
  assert.match(markdown, /\| K1 \| 00:01\.3 \| jump cut \|/);
  assert.equal(timecode(1845, 30), "01:01.5");
});
