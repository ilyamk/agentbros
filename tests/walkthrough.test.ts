import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { captureScriptSchema } from "../src/lib/capture-app/steps";
import {
  captionPhrases,
  compileChapter,
  findAnchor,
  WalkthroughTimeError,
  type Take,
} from "../src/lib/walkthrough/time";
import { walkthroughSchema } from "../src/types/walkthrough";

const fixtures = path.resolve("tests/fixtures/walkthrough");
const script = walkthroughSchema.parse(JSON.parse(readFileSync(path.join(fixtures, "walkthrough.json"), "utf8")));
const raw = JSON.parse(readFileSync(path.join(fixtures, "takes-en.json"), "utf8")) as Record<
  string,
  Omit<Take, "file">
>;
const takes: Record<string, Take> = Object.fromEntries(
  Object.entries(raw).map(([id, take]) => [id, { ...take, file: `projects/demo/walkthrough/voice/en/${id}.mp3` }]),
);

test("the schema fills defaults and refuses what a compiler could not use", () => {
  assert.equal(script.style.use, "studio");
  assert.equal(script.chapters[0]!.beats[0]!.camera, "wide");
  const bad = (patch: (s: any) => void) => {
    const copy = JSON.parse(readFileSync(path.join(fixtures, "walkthrough.json"), "utf8"));
    patch(copy);
    return walkthroughSchema.safeParse(copy).success;
  };
  assert.equal(
    bad((s) => (s.chapters[0].beats[1].id = "open-invoices")),
    false,
    "beat ids are unique",
  );
  assert.equal(
    bad((s) => delete s.chapters[0].beats[1].focus),
    false,
    "zoom needs a focus",
  );
  assert.equal(
    bad((s) => (s.chapters[0].url = "http://x")),
    false,
    "scenario or url, not both",
  );
  assert.equal(
    bad((s) => (s.stage = { frame: "none" })),
    false,
    "the P1 stage block is gone: style replaces it",
  );
  assert.equal(
    bad((s) => (s.chapters[0].beats[0].actions[0].target = { tour: "a", css: "b" })),
    false,
  );
});

test("anchors match whole words across spelling, case and punctuation", () => {
  const words = [
    { text: "OKKO's", start: 0, end: 0.4 },
    { text: "metadata", start: 0.4, end: 0.9 },
    { text: "and", start: 0.9, end: 1 },
    { text: "data.", start: 1, end: 1.4 },
    { text: "Data", start: 1.5, end: 1.8 },
  ];
  assert.equal(findAnchor(words, "okkos"), 0);
  assert.equal(findAnchor(words, "data"), 3, "not inside metadata");
  assert.equal(findAnchor(words, "Data", 2), 4, "the second occurrence");
  assert.equal(findAnchor(words, "and data"), 2, "a phrase starts at its first word");
  assert.equal(findAnchor(words, "missing"), undefined);
});

test("a chapter compiles to capture steps on the anchor words and a timeline", () => {
  const { capture, timeline, warnings } = compileChapter(script, "first-invoice", "en", takes);
  assert.deepEqual(warnings, []);
  assert.equal(capture.url, "http://localhost:5173/gallery.html?scenario=invoices-empty&lang=en&theme=light");
  assert.equal(timeline.durationInFrames, 279);
  assert.deepEqual(
    timeline.beats.map((b) => [b.id, b.from]),
    [
      ["open-invoices", 18],
      ["new-invoice", 90],
      ["close", 204],
    ],
  );
  assert.deepEqual(
    capture.steps.map((s) => [s.at, s.action]),
    [
      [41, "hover"],
      [47, "click"],
      [94, "hover"],
      [101, "click"],
      [126, "type"],
      [198, "key"],
    ],
  );
  assert.deepEqual(capture.steps[1], {
    at: 47,
    action: "click",
    target: { role: "link", name: "Invoices" },
  });
  assert.deepEqual(capture.steps[3]!.action === "click" && capture.steps[3]!.point, [0.3, 0.5]);
  assert.deepEqual(capture.track, { "focus-1": { tour: "invoice-form" } });
  assert.equal(timeline.beats[1]!.focus, "focus-1");
  assert.deepEqual(timeline.clicks, [47, 101]);
  assert.deepEqual(timeline.keys, [198]);
  assert.equal(captureScriptSchema.safeParse(capture).success, true, "the output is a valid capture:app script");
});

test("the German line is compiled with German names and anchors, or fails naming the beat", () => {
  const de = Object.fromEntries(
    Object.entries(takes).map(([id, take]) => [
      id,
      {
        ...take,
        words: take.words.map((w) => ({
          ...w,
          text:
            ({ invoices: "Rechnungen", new: "Neue", type: "tippen" } as Record<string, string>)[
              w.text.replace(/\W/g, "").toLowerCase()
            ] ?? w.text,
        })),
      },
    ]),
  );
  const { capture } = compileChapter(script, "first-invoice", "de", de);
  assert.deepEqual(capture.steps[1]!.action === "click" && capture.steps[1]!.target, {
    role: "link",
    name: "Rechnungen",
  });
  assert.throws(
    () => compileChapter(script, "first-invoice", "de", takes),
    (error: unknown) =>
      error instanceof WalkthroughTimeError && /beat open-invoices.*"Rechnungen" is not spoken/.test(error.message),
  );
  assert.throws(() => compileChapter(script, "first-invoice", "fr", takes), /not in the script's locales/);
});

test("captions keep the script's spelling, take the voice's timing and never overlap", () => {
  const phrases = captionPhrases("Press New invoice, and type the client's name.", takes["new-invoice"]!.words, 3, 30);
  assert.deepEqual(
    phrases.map((p) => p.text),
    ["Press New invoice,", "and type the client's name."],
  );
  assert.equal(phrases[0]!.from, 90);
  const { timeline } = compileChapter(script, "first-invoice", "en", takes);
  timeline.captions.forEach((c, i) => {
    const next = timeline.captions[i + 1];
    if (next) assert.ok(c.to <= next.from);
  });
});

test("long caption lines split evenly and never strand one word", () => {
  const text = "But it all starts with your data. Not sure where to get an export? Yes, click here.";
  const words = text.split(" ").map((w, i) => ({ text: w, start: i * 0.3, end: i * 0.3 + 0.25 }));
  assert.deepEqual(
    captionPhrases(text, words, 0, 30).map((p) => p.text),
    ["But it all starts", "with your data.", "Not sure where to", "get an export?", "Yes, click here."],
  );
});

test("marks sweep on at their word, take named colours and stay to the beat's end or the chapter's", () => {
  const marked = structuredClone(script);
  marked.chapters[0]!.beats[1]!.marks = [
    {
      target: { text: { en: "Client", de: "Kunde" } },
      colour: "green",
      style: "marker",
      until: "beat",
      on: { en: "client's", de: "Kunden" },
    },
    { target: { tour: "total" }, colour: "#ff0000", style: "box", until: "end" },
  ];
  const { timeline, capture } = compileChapter(marked, "first-invoice", "en", takes);
  const beat = timeline.beats[1]!;
  const [word, box] = timeline.marks;
  assert.equal(word!.colour, "rgba(52, 211, 120, 0.45)");
  assert.ok(word!.from > beat.from && word!.to === beat.to, "on its word, to the beat's end");
  assert.equal(box!.from, beat.from);
  assert.equal(box!.to, timeline.durationInFrames);
  assert.equal(box!.colour, "#ff0000");
  assert.deepEqual(capture.track?.[word!.focus], { text: "Client" }, "a text target is tracked by its words");
});

test("actions too close for the pointer to travel are reported, not silently squeezed", () => {
  const tight = structuredClone(script);
  tight.chapters[0]!.beats[1]!.actions.unshift({
    do: "click",
    target: { tour: "first" },
    on: { en: "Press", de: "Drücken" },
    offset: 0.25,
  });
  const { warnings } = compileChapter(tight, "first-invoice", "en", takes);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0]!, /beat new-invoice action 2 \(click\).*no time to travel/);
});
