import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { cardMarkdown } from "../src/lib/package/card";
import { compareVideoNames, sidecarName, slugify, STEM_MAX, videoStem } from "../src/lib/package/naming";
import {
  checkChapters,
  checkListing,
  checkLoudness,
  fullDescription,
  tagsLength,
  timestamp,
} from "../src/lib/package/youtube";
import { chapterListing, srv3 } from "../src/lib/walkthrough/package";
import { findManifests } from "../src/lib/walkthrough/drift";
import { storyboardTimes, writeIndex } from "../src/lib/walkthrough/package-run";
import type { ChapterTimeline } from "../src/lib/walkthrough/time";
import { walkthroughPublishSchema, type Walkthrough } from "../src/types/walkthrough";

const date = new Date("2026-12-15T00:00:00Z");

test("a stem names topic, order, slug, language, format, quality and date, within 50 characters", () => {
  assert.equal(
    videoStem({ topic: "OKKO", order: 3, slug: "Goals", lang: "ru", format: "landscape", quality: "2160p60", date }),
    "okko-03-goals_ru_2160p60_261215",
  );
  assert.equal(
    videoStem({ topic: "okko", slug: "goals", lang: "en", format: "vertical", quality: "1080p30", date }),
    "okko-goals_en_v1080p30_261215",
  );
  const long = videoStem({
    topic: "okko",
    order: 12,
    slug: "a very long slug that keeps going well past any sensible length",
    lang: "en",
    format: "square",
    quality: "1080p30",
    date,
  });
  assert.ok(long.length <= STEM_MAX, long);
  assert.match(long, /^okko-12-a-very-long-slug[a-z-]*_en_s1080p30_261215$/);
  assert.equal(slugify("Цели и задачи"), "tseli-i-zadachi");
  assert.equal(sidecarName("x", "storyboard"), "x.storyboard.jpg");
  // One topic sorts together, a series in order.
  const names = [3, 1, 2].map((order) =>
    videoStem({ topic: "okko", order, slug: "s", lang: "en", format: "landscape", quality: "1080p30", date }),
  );
  assert.deepEqual([...names].sort(), [names[1], names[2], names[0]]);
  assert.throws(() => videoStem({ topic: "", slug: "s", format: "landscape", quality: "1080p30", date }));
});

test("a series runs to 999: order 166 gets three digits and is listed after 99", () => {
  assert.equal(walkthroughPublishSchema.parse({ order: 166 }).order, 166);
  assert.equal(walkthroughPublishSchema.safeParse({ order: 999 }).success, true);
  assert.equal(walkthroughPublishSchema.safeParse({ order: 1000 }).success, false);
  const stem = (order: number, topic = "okko") =>
    videoStem({ topic, order, slug: "s", lang: "en", format: "landscape", quality: "1080p30", date });
  assert.equal(stem(166), "okko-166-s_en_1080p30_261215");
  assert.equal(stem(1), "okko-01-s_en_1080p30_261215");
  assert.throws(() => stem(1000), /1-999/);

  const sorted = [1, 2, 10, 11, 16, 17, 99, 100, 166, 999];
  // A folder named after the topic, a folder of another name, and a topic with a number of its own.
  for (const [folder, topic] of [
    ["okko", "okko"],
    ["delivery", "okko"],
    ["macos-27", "macos-27"],
  ] as const) {
    const names = sorted.map((order) => stem(order, topic));
    assert.deepEqual([...names].reverse().sort(compareVideoNames(folder)), names, folder);
  }
  // Without a three-digit order the names sort as plain strings.
  const plain = ["okko-goals_en", "okko-02-b_en", "okko-01-20-tips_en", "okko-01-100-tips_en", "okko-02-a_en"];
  assert.deepEqual([...plain].sort(compareVideoNames("okko")), [...plain].sort());

  const dir = mkdtempSync(path.join(tmpdir(), "walkthrough-order-"));
  try {
    for (const order of [166, 17, 2]) {
      writeFileSync(path.join(dir, `${stem(order)}.mp4`), "");
      writeFileSync(path.join(dir, `${stem(order)}.screens.json`), JSON.stringify({ project: "p" }));
    }
    const rows = [...readFileSync(writeIndex(dir), "utf8").matchAll(/`(okko-[^`]+)\.mp4`/g)].map((m) => m[1]);
    assert.deepEqual(rows, [stem(2), stem(17), stem(166)]);
    assert.deepEqual(
      findManifests(dir, "p").map((file) => path.basename(file, ".screens.json")),
      rows,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("YouTube limits: chapters, title, description, tags and loudness", () => {
  assert.equal(timestamp(0), "0:00");
  assert.equal(timestamp(65.9), "1:05");
  assert.equal(timestamp(3723), "1:02:03");
  assert.deepEqual(
    checkChapters(
      [
        { startSec: 0, title: "a" },
        { startSec: 10, title: "b" },
        { startSec: 25, title: "c" },
      ],
      40,
    ),
    [],
  );
  const bad = checkChapters(
    [
      { startSec: 2, title: "a" },
      { startSec: 8, title: "b" },
    ],
    12,
  );
  assert.ok(bad.some((p) => p.includes("at least 3")));
  assert.ok(bad.some((p) => p.includes("0:00")));
  assert.ok(bad.some((p) => p.includes('"b" lasts 4.0 s')));
  assert.equal(tagsLength(["a b", "c"]), 7);
  const problems = checkListing({ title: "x".repeat(101), summary: "s", description: "a <b>", tags: ["t"] }, 30);
  assert.ok(problems.some((p) => p.includes("101 characters")));
  assert.ok(problems.some((p) => p.includes("< or >")));
  assert.deepEqual(checkListing({ title: "t", summary: "s", description: "d" }, 30), []);
  assert.equal(
    fullDescription({ summary: "s", description: "d", chapters: [{ startSec: 0, title: "a" }] }),
    "s\n\nd\n\n0:00 a",
  );
  assert.equal(checkLoudness(-14).length, 0);
  assert.match(checkLoudness(-23.4)[0]!, /plays quiet/);
  assert.match(checkLoudness(-9)[0]!, /turn it down/);
});

const timeline: ChapterTimeline = {
  version: 1,
  chapter: "c",
  locale: "en",
  fps: 30,
  durationInFrames: 90,
  url: "https://example.test",
  viewport: [1280, 720],
  scale: 2,
  beats: [{ id: "a", from: 0, to: 90 } as ChapterTimeline["beats"][number]],
  actions: [],
  captions: [
    { from: 15, to: 45, text: "Open <the> menu" },
    { from: 45, to: 75, text: "and pick one" },
  ],
  marks: [],
  clicks: [],
  keys: [],
};

test("SRV3 carries each word at its spoken offset, escaped, and spreads words it cannot match", () => {
  const xml = srv3(timeline, {
    a: [
      { text: "Open", start: 0.5, end: 0.8 },
      { text: "<the>", start: 0.9, end: 1.0 },
      { text: "menu", start: 1.1, end: 1.4 },
    ],
  });
  assert.match(xml, /<timedtext format="3">/);
  assert.match(xml, /<p t="500" d="1000"><s>Open<\/s><s t="400"> &lt;the&gt;<\/s><s t="600"> menu<\/s><\/p>/);
  assert.match(xml, /<p t="1500" d="1000"><s>and<\/s><s t="300"> pick<\/s><s t="600"> one<\/s><\/p>/);
});

test("the storyboard spans the first to the last frame in twelve steps", () => {
  const times = storyboardTimes(22.6, 60);
  assert.equal(times.length, 12);
  assert.equal(times[0], 0);
  assert.ok(Math.abs(times.at(-1)! - (22.6 - 1 / 60)) < 1e-9);
});

test("the card is written in the video's language and lists what is still to write", () => {
  const md = cardMarkdown({
    stem: "okko-01-x_ru_1080p30_261215",
    lang: "ru",
    facts: { durationSec: 30, width: 1920, height: 1080, fps: 30, videoCodec: "h264", sizeBytes: 1048576 },
    listing: { title: "Заголовок" },
    content: [{ startSec: 0, endSec: 5, line: "Привет | мир", screen: "click [a]" }],
    production: { Profile: "standard" },
    files: ["okko-01-x_ru_1080p30_261215.vtt"],
    problems: ["no short description"],
  });
  assert.match(md, /^# Заголовок/);
  assert.match(md, /## Технические характеристики/);
  assert.match(md, /Привет \\\| мир/);
  assert.match(md, /## Дописать\n\n- no short description/);
});

test("a cloning model that is free only with its credit puts it into the description", () => {
  const listing = (model?: string, engine = "clone") =>
    chapterListing(
      {
        voice: { engine, voice: "anna", ...(model ? { model } : {}) },
        publish: { description: "Words." },
      } as never as Walkthrough,
      "en",
      { fps: 30, beats: [] } as never as ChapterTimeline,
    ).description;
  assert.match(listing("higgs3")!, /^Words\.\n\n.*Boson AI's Higgs Audio/);
  assert.equal(listing("voxcpm2"), "Words.");
  assert.equal(listing(), "Words.");
  assert.equal(listing("higgs3", "elevenlabs"), "Words.");
});
