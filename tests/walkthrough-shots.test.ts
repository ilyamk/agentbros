import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { CliErrorObject } from "../src/lib/cli";
import { frameChapter, shortProps } from "../src/lib/walkthrough/short";
import {
  draftShots,
  endCardFrom,
  hiddenByEndCard,
  regionAt,
  resolveShots,
  SHORT_CARD,
  shortSegments,
  wordStarts,
} from "../src/lib/walkthrough/shots";
import { resolveStyle } from "../src/lib/walkthrough/styles";
import { walkthroughSchema } from "../src/types/walkthrough";
import { walkthroughShotsSchema, type WalkthroughShotCrop } from "../src/types/walkthrough-shots";
import { walkthroughStyleSchema } from "../src/types/walkthrough-style";

const FPS = 60;
/** Two apps: `open` and `use` in the first, `other` and `end` in the second (a smaller window). */
const timeline = {
  fps: FPS,
  durationInFrames: 1200,
  viewport: [1440, 900] as [number, number],
  beats: [
    { id: "open", from: 36, to: 300 },
    { id: "use", from: 300, to: 600 },
    { id: "other", from: 600, to: 900 },
    { id: "end", from: 900, to: 1200 },
  ],
  segments: [
    { id: "app", from: 0, to: 600, viewport: [1440, 900] as [number, number], capture: "a.mp4" },
    { id: "chat", from: 600, to: 1200, viewport: [1166, 786] as [number, number], capture: "b.mp4" },
  ],
};
const events = [
  { frame: 100, action: "hover", box: [200, 100, 200, 40] },
  { frame: 400, action: "hover", box: [900, 600, 100, 40] },
  { frame: 420, action: "click", box: [900, 600, 100, 40] },
  { frame: 430, action: "char" },
  { frame: 500, action: "click", box: [100, 100, 100, 40] },
  { frame: 600, action: "state" },
  { frame: 720, action: "click", box: [500, 700, 100, 40] },
];
const whole = { x: 0, y: 0, w: 1440 };
const close = { x: 100, y: 50, w: 600 };
const base: WalkthroughShotCrop[] = [
  { beat: "open", ...whole },
  { beat: "open", part: 0.5, ...close },
  { beat: "other", x: 0, y: 0, w: 1166 },
];
const problemsOf = (shots: WalkthroughShotCrop[], at: Parameters<typeof resolveShots>[1] = timeline) =>
  resolveShots(shots, at, events).problems;

test("shots land on their beat, part, click or event, and typed characters are not events", () => {
  const { keys, problems } = resolveShots(
    [
      ...base.slice(0, 2),
      { beat: "use", ...close },
      { beat: "use", event: 1, lead: 0.5, ...close },
      { beat: "use", click: 1, lead: -0.25, sec: 0.5, ...close },
      base[2]!,
    ],
    timeline,
    events,
  );
  assert.deepEqual(problems, []);
  // A bare beat starts 0.2 s early; event 1 is the click at 420, click 1 the one at 500 (the typed character is skipped).
  assert.deepEqual(
    keys[0]!.map((k) => k.at),
    [24, 168, 288, 390, 515],
  );
  assert.deepEqual(
    keys[0]!.map((k) => k.length),
    [45, 45, 45, 45, 30],
  );
});

test("a segment's first beat starts with the segment, never in the app before it", () => {
  const { keys } = resolveShots(base, timeline, events);
  assert.equal(keys[1]![0]!.at, 600);
  assert.equal(keys[0]!.length, 2);
  // The film's first beat never starts before frame 0 either.
  const early = { ...timeline, beats: [{ id: "open", from: 5, to: 300 }, ...timeline.beats.slice(1)] };
  assert.equal(resolveShots(base, early, events).keys[0]![0]!.at, 0);
});

test("the same framing keeps its length in time at 30 fps", () => {
  const half = (n: number) => n / 2;
  const slow = {
    ...timeline,
    fps: 30,
    durationInFrames: 600,
    beats: timeline.beats.map((b) => ({ ...b, from: half(b.from), to: half(b.to) })),
    segments: timeline.segments.map((s) => ({ ...s, from: half(s.from), to: half(s.to) })),
  };
  const { keys } = resolveShots(base, slow, []);
  assert.deepEqual(
    keys[0]!.map((k) => k.at),
    [12, 84],
  );
  assert.equal(keys[0]![1]!.length, 23);
});

test("everything wrong with a framing is named at once", () => {
  assert.deepEqual(problemsOf(base), []);
  assert.match(problemsOf([...base, { beat: "gone", ...close }]).join(), /shot 4 \(beat gone\).*no such beat/);
  assert.match(problemsOf([...base, { beat: "end", click: 0, ...close }]).join(), /no click 0: the beat has 0/);
  assert.match(problemsOf([...base, { beat: "other", event: 2, ...close }]).join(), /no event 2: the beat has 2/);
  assert.match(problemsOf([...base, { beat: "end", x: 700, y: 0, w: 600 }]).join(), /leaves the 1166x786 window/);
  assert.match(problemsOf([...base, { beat: "end", x: 0, y: 786, w: 600 }]).join(), /leaves the 1166x786 window/);
  assert.match(
    problemsOf([base[0]!, { beat: "use", ...close }, base[1]!, base[2]!]).join(),
    /shot 3 .* before the shot above it \(288\)/,
  );
  assert.match(problemsOf(base.slice(0, 2)).join(), /segment chat: has no shot/);
  assert.match(problemsOf([base[0]!, base[2]!]).join(), /segment app: needs two shots/);
  assert.match(
    problemsOf([...base.slice(0, 2), { beat: "use", click: 1, lead: -2, ...close }, base[2]!]).join(),
    /starts after app has left the screen/,
  );
  assert.equal(problemsOf([{ beat: "gone", ...close }]).length, 3, "the beat, and both segments left without a frame");
  const phone = { ...timeline, viewport: [390, 844] as [number, number], segments: undefined };
  assert.match(
    problemsOf(
      [
        { beat: "open", x: 0, y: 0, w: 390 },
        { beat: "use", x: 0, y: 0, w: 300 },
      ],
      phone,
    ).join(),
    /no room for the headline/,
  );
});

test("a chapter of one app is one segment over the whole film", () => {
  const { segments: _, ...single } = timeline;
  assert.deepEqual(shortSegments({ ...single, capture: "one.mp4" }), [
    { id: "all", from: 0, to: 1200, viewport: [1440, 900], capture: "one.mp4" },
  ]);
  assert.equal(resolveShots(base, single, events).keys.length, 1);
});

test("the crop holds the opening, moves in, creeps while held and stays inside the window", () => {
  const { keys } = resolveShots(
    [...base.slice(0, 2), { beat: "use", x: 900, y: 700, w: 540 }, base[2]!],
    timeline,
    events,
  );
  const at = (frame: number) => regionAt(frame, keys[0]!, [1440, 900], FPS);
  assert.deepEqual([at(0).x, at(0).w, at(167).w], [0, 1440, 1440], "the opening window is still");
  assert.equal(Math.round(at(168 + 45).w), 600);
  assert.ok(at(280).w < at(214).w, "a held crop eases in");
  assert.ok(at(280).w > 600 * 0.97);
  for (let frame = 0; frame < 600; frame++) {
    const r = at(frame);
    assert.ok(r.x > -0.001 && r.y > -0.001 && r.x + r.w <= 1440.001 && r.y + r.h <= 900.001, `frame ${frame}`);
    assert.ok(r.content <= SHORT_CARD.maxContent);
    if (frame) assert.ok(Math.abs(r.w - at(frame - 1).w) < 45, `no jump at ${frame}`);
  }
});

test("a drafted framing is valid, unapproved and follows the recorded events", () => {
  const draft = walkthroughShotsSchema.parse(draftShots(timeline, events));
  assert.equal(draft.approved, false);
  assert.deepEqual(resolveShots(draft.shots, timeline, events).problems, []);
  assert.deepEqual(draft.shots[0], { beat: "open", x: 0, y: 0, w: 1440 });
  assert.deepEqual(draft.shots.at(-1), { beat: "end", x: 0, y: 0, w: 1166 });
  // `use` acts far apart: its first element, then the far one, found by its event and reached before the pointer.
  const use = draft.shots.filter((s) => s.beat === "use");
  assert.equal(use.length, 2);
  assert.deepEqual([use[1]!.event, use[1]!.lead], [2, 0.65]);
  // No events at all still gives every segment a frame.
  assert.deepEqual(resolveShots(draftShots(timeline, []).shots, timeline, []).problems, []);
  const one = { ...timeline, beats: [{ id: "only", from: 10, to: 1200 }], segments: undefined };
  assert.deepEqual(resolveShots(draftShots(one, []).shots, one, []).problems, []);
});

test("caption words take the voice's times when it splits or joins them, and a dash lights with the next word", () => {
  const word = (text: string, start: number) => ({ text, start, end: start + 0.2 });
  assert.deepEqual(
    wordStarts(["One", "–", "two", "&", "three"], [word("One", 0), word("two", 1), word("three", 2)]),
    [0, 1, 1, 2, 2],
  );
  assert.deepEqual(wordStarts(["log-in", "now"], [word("log", 0), word("in", 0.5), word("now", 1)]), [0, 1]);
  assert.deepEqual(wordStarts(["said", "dropped"], [word("said", 0)]), [0, undefined]);
});

test("the shots schema takes one anchor a shot, and a lead only with a click or an event", () => {
  const file = (shot: object) =>
    walkthroughShotsSchema.safeParse({ version: 1, approved: true, shots: [{ beat: "a", ...close, ...shot }] }).success;
  assert.ok(file({}));
  assert.ok(file({ event: 0, lead: 0.5, sec: 1 }));
  assert.ok(!file({ event: 0, click: 0 }));
  assert.ok(!file({ click: 0, part: 0.5 }));
  assert.ok(!file({ lead: 0.5 }));
  assert.ok(!file({ part: 0.5, lead: 0.5 }));
  assert.ok(!file({ click: 0, lead: 40 }), "frames written as seconds");
  assert.ok(!file({ x: -1 }));
  assert.ok(!file({ w: 0 }));
  assert.ok(!walkthroughShotsSchema.safeParse({ version: 1, shots: [{ beat: "a", ...close }] }).success);
});

test("style.vertical is opt-in: styles without it keep the hashes they had before it existed", () => {
  const before = {
    studio: "eb576d416fd4de8d",
    daylight: "95e69ba1351bce1a",
    midnight: "b7cb0d4b9a07fcce",
    spotlight: "4677949b39829a9b",
    paper: "7f5f5bd72d56959f",
    aurora: "1695bf2a1b63f617",
    minimal: "21d509b7a3d2763c",
  };
  for (const [use, hash] of Object.entries(before)) assert.equal(resolveStyle({ use }).hash, hash, use);
  const tuned = { use: "midnight", padding: 0.05, desktop: { show: "on", wallpaper: "macos/26-tahoe-light" } };
  assert.equal(resolveStyle(tuned).hash, "e62cb849b98eac55");
  assert.ok(!("vertical" in resolveStyle(undefined).style));
  const short = resolveStyle({ vertical: { layout: "short", brand: { name: "Demo" } } });
  assert.deepEqual(short.style.vertical, {
    layout: "short",
    brand: { name: "Demo" },
    outroSec: 3.4,
    wallpaperFocus: 0.5,
  });
  assert.notEqual(short.hash, before.studio);
  assert.equal(walkthroughStyleSchema.parse({ vertical: {} }).vertical!.layout, "stage");
  assert.throws(() => resolveStyle({ vertical: { layout: "short" } }), /needs brand\.name/);
});

test("an end card that would hide a click or a shot is named; one over a spoken line is fine", () => {
  const { keys } = resolveShots(base, timeline, events);
  assert.equal(endCardFrom(timeline, 3.4), 996);
  assert.equal(endCardFrom(timeline, 15), 900, "never before the last beat");
  assert.deepEqual(hiddenByEndCard(keys, timeline, events, 3.4), []);
  const brief = { fps: FPS, beats: [{ id: "one", from: 0, to: 240 }] };
  const moves = [[{ at: 0, length: 45, ...whole }, { at: 108, length: 45, ...close }]]; // prettier-ignore
  assert.deepEqual(hiddenByEndCard(moves, brief, [{ frame: 90, action: "click" }], 3), [
    "the click at 1.5 s",
    "the shot that starts at 1.8 s",
  ]);
});

const workspace = () => {
  const root = mkdtempSync(path.join(tmpdir(), "walkthrough-short-"));
  const project = path.join(root, "public", "projects", "demo");
  const write = (file: string, value: unknown) => {
    mkdirSync(path.dirname(path.join(project, file)), { recursive: true });
    writeFileSync(path.join(project, file), JSON.stringify(value));
  };
  write("walkthrough/tour/en/timeline.json", { ...timeline, captions: [] });
  write("walkthrough/tour/en/capture/capture.json", { events });
  for (const { id } of timeline.beats)
    write(`walkthrough/voice/en/${id}.transcript.json`, { words: [{ text: id, start: 0, end: 0.4 }] });
  return { root, write, file: path.join(project, "walkthrough", "tour", "shots.json") };
};
const codeOf = (work: () => unknown) => {
  try {
    work();
  } catch (error) {
    if (error instanceof CliErrorObject) return `${error.code}: ${error.message}`;
    throw error;
  }
  return "no error";
};

test("walkthrough:shots drafts once, then checks, and --replace keeps the file it replaces", () => {
  const { root, file, write } = workspace();
  const at = { root, project: "demo", chapter: "tour", locale: "en" };
  assert.equal(frameChapter(at).status, "drafted");
  const mine = { version: 1, approved: true, shots: base };
  write("walkthrough/tour/shots.json", mine);
  const checked = frameChapter(at);
  assert.deepEqual([checked.status, checked.approved], ["valid", true]);
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), mine, "checking never rewrites the file");
  const again = frameChapter(at, true);
  assert.equal(again.approved, false);
  assert.deepEqual(JSON.parse(readFileSync(again.previous!, "utf8")), mine);
  const third = frameChapter(at, true);
  assert.notEqual(third.previous, again.previous);
  assert.ok(existsSync(again.previous!));
  write("walkthrough/tour/shots.json", { ...mine, shots: base.slice(0, 2) });
  assert.match(
    codeOf(() => frameChapter(at)),
    /^VALIDATION: .*segment chat: has no shot/,
  );
  assert.match(
    codeOf(() => frameChapter({ ...at, locale: "de" })),
    /^STAGE_INCOMPLETE: .*walkthrough:time/,
  );
});

test("a short renders only with an approved framing and its words in this locale", () => {
  const { root, write } = workspace();
  const at = { root, project: "demo", chapter: "tour", locale: "en" };
  const script = (publish: object) =>
    walkthroughSchema.parse({
      version: 1,
      product: { name: "Demo" },
      publish,
      source: { adapter: "web", urlTemplate: "http://localhost/{scenario}" },
      locales: ["en"],
      chapters: [{ id: "tour", scenario: "a", beats: timeline.beats.map(({ id }) => ({ id, say: id })) }],
    });
  const publish = { title: { en: "A headline" }, tagline: { en: "A tagline" } };
  const { style } = resolveStyle({
    vertical: { layout: "short", brand: { name: "Demo", address: { en: "demo.test" } } },
  });
  const render = (p: object = publish, look = style) => shortProps(at, script(p), look);
  assert.match(codeOf(render), /^STAGE_INCOMPLETE: .*walkthrough:shots --project demo --chapter tour --locale en/);
  frameChapter(at);
  assert.match(codeOf(render), /^STAGE_INCOMPLETE: .*not approved.*"approved": true/);
  write("walkthrough/tour/shots.json", { version: 1, approved: true, shots: base });
  const props = render();
  assert.deepEqual([props.headline, props.tagline, props.shots!.length], ["A headline", "A tagline", 3]);
  assert.deepEqual(props.words!["use"], [{ text: "use", start: 0, end: 0.4 }]);
  assert.equal(render({ title: "One for all" }).tagline, undefined);
  assert.match(
    codeOf(() => render({ tagline: "x" })),
    /^VALIDATION: .*publish\.title/,
  );
  assert.match(
    codeOf(() => render({ title: "x", tagline: { de: "y" } })),
    /^VALIDATION: .*publish\.tagline/,
  );
  const branded = resolveStyle({
    vertical: { layout: "short", brand: { name: "Demo", icon: "projects/demo/no.svg" } },
  });
  assert.match(
    codeOf(() => render(publish, branded.style)),
    /^FILE_NOT_FOUND: .*no\.svg/,
  );
  const papered = resolveStyle({
    desktop: { wallpaper: "macos/none" },
    vertical: { layout: "short", brand: { name: "Demo" } },
  });
  assert.match(
    codeOf(() => render(publish, papered.style)),
    /^ASSET_MISSING: .*assets:sync --family wallpapers/,
  );
});
