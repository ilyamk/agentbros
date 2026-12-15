import test from "node:test";
import assert from "node:assert/strict";
import { splitGraphemes } from "../src/motion/text-split";
import {
  MORPH_SPAN,
  lcsPairs,
  morphChangeFrames,
  morphGlyphs,
  morphPhase,
  morphSettleFrame,
} from "../src/motion/library/typography/fx/letter-morph-plan";
import {
  reelCell,
  reelCharset,
  reelCues,
  reelLength,
  reelLockFrames,
  reelPosition,
  reelSpeed,
} from "../src/motion/library/typography/fx/letter-reels-plan";
import {
  cellPeriod,
  phraseStarts,
  placePhrases,
  wallClock,
  wallCues,
  wallGlyph,
  wallSetFrame,
} from "../src/motion/library/typography/fx/glyph-wall-plan";
import {
  caretIndexAt,
  caretOnAt,
  caretSlot,
  fitWrap,
  ghostCharState,
  ghostCues,
  ghostPlan,
  wordRanges,
  wrapWords,
} from "../src/motion/library/typography/fx/ghost-complete-plan";

const g = (text: string) => splitGraphemes(text);
const linear = (t: number) => t;

test("lcsPairs matches build to bold in order", () => {
  assert.deepEqual(lcsPairs(g("build"), g("bold")), [
    [0, 0],
    [3, 2],
    [4, 3],
  ]);
});

test("lcsPairs is case-insensitive unless matchCase", () => {
  assert.deepEqual(lcsPairs(g("Ideals"), g("Details")).length, 5);
  assert.equal(lcsPairs(g("Dog"), g("dog"), true).length, 2);
  assert.equal(lcsPairs(g("Dog"), g("dog"), false).length, 3);
});

test("lcsPairs keeps a repeated letter near its index and never pairs spaces", () => {
  // "aab" -> "ab": two valid pairs whichever "a" is taken.
  const pairs = lcsPairs(g("aab"), g("ab"));
  assert.equal(pairs.length, 2);
  for (const [i, j] of pairs) assert.equal(g("aab")[i], g("ab")[j]);
  assert.deepEqual(lcsPairs(g("a b"), g("a b")), [
    [0, 0],
    [2, 2],
  ]);
  // Strictly increasing on both sides.
  const p = lcsPairs(g("banana"), g("bandana"));
  assert.equal(p.length, 6);
  for (let k = 1; k < p.length; k++) assert.ok(p[k]![0] > p[k - 1]![0] && p[k]![1] > p[k - 1]![1]);
});

test("lcsPairs works on Cyrillic graphemes", () => {
  assert.deepEqual(lcsPairs(g("Идея"), g("Идеал")), [
    [0, 0],
    [1, 1],
    [2, 2],
  ]);
  assert.equal(lcsPairs(g("ИДЕАЛ"), g("деталь")).length, 4);
  // A combined й stays one grapheme.
  assert.equal(g("йод").length, 3);
});

test("morph schedule: changes, phases and settle", () => {
  const timing = { startFrame: 6, holdFrames: 24, words: 3 };
  const changes = morphChangeFrames(timing);
  assert.deepEqual(changes, [40, 78]);
  assert.equal(morphSettleFrame(timing), 78 + MORPH_SPAN);
  assert.deepEqual(morphPhase(39, timing), { from: 0, to: 0, local: -1 });
  assert.deepEqual(morphPhase(45, timing), { from: 0, to: 1, local: 5 });
  assert.deepEqual(morphPhase(40 + MORPH_SPAN, timing), { from: 1, to: 1, local: -1 });
});

test("morph glyphs: shared letters land exactly on the new word's measured x", () => {
  const timing = { startFrame: 0, holdFrames: 10, words: 2 };
  const layout = {
    glyphs: [g("build"), g("bold")],
    xs: [
      [0, 10, 20, 25, 30],
      [0, 10, 20, 25],
    ],
    widths: [40, 35],
  };
  const options = { matchCase: false, accentNew: false, glide: linear, arrive: linear, exit: linear };
  const [change] = morphChangeFrames(timing);
  const atStart = morphGlyphs(change!, timing, layout, options);
  const settled = morphGlyphs(change! + MORPH_SPAN, timing, layout, options);
  const d = settled.find((x) => x.glyph === "d")!;
  assert.equal(d.x, -35 / 2 + 25);
  const dStart = atStart.find((x) => x.key.startsWith("0-4>"))!;
  assert.equal(dStart.x, -40 / 2 + 30);
  // The glide's last frame equals the rest frame: no jump at the hand-over.
  const end = morphGlyphs(change! + MORPH_SPAN - 1, timing, layout, { ...options, glide: () => 1, arrive: () => 1 });
  assert.equal(end.find((x) => x.key.startsWith("0-4>"))!.x, d.x);
});

test("reel locks run left to right, skip spaces and land on the target", () => {
  const glyphs = g("GO NOW");
  const locks = reelLockFrames(glyphs, { startFrame: 6, firstLock: 18, lockStagger: 3 });
  assert.deepEqual(locks, [24, 27, null, 30, 33, 36]);
  const lock = locks[0]!;
  const length = reelLength(6, lock);
  assert.equal(reelPosition(lock, 6, lock, 5, 0.1), length);
  assert.equal(reelPosition(lock + 5, 6, lock, 5, 0.1), length);
  assert.ok(reelPosition(lock + 2, 6, lock, 5, 0.1) > length, "overshoots past the lock");
  assert.ok(reelSpeed(14, 6, lock, 5, 0.1) > reelSpeed(lock - 1, 6, lock, 5, 0.1), "slows into the lock");
  assert.equal(reelCell(length, { target: "G", length, charset: reelCharset("letters", "G"), seed: "s" }), "G");
  for (const k of [length - 1, length + 1])
    assert.notEqual(reelCell(k, { target: "G", length, charset: reelCharset("letters", "G"), seed: "s" }), "G");
});

test("reel strips are seeded and follow the target's script", () => {
  const charset = reelCharset("letters", "Ж");
  assert.ok(charset.includes("Ж") && !charset.includes("A"));
  assert.ok(reelCharset("letters", "a").includes("q"));
  const a = Array.from({ length: 12 }, (_, k) => reelCell(k, { target: "X", length: 12, charset, seed: "x" }));
  const b = Array.from({ length: 12 }, (_, k) => reelCell(k, { target: "X", length: 12, charset, seed: "x" }));
  assert.deepEqual(a, b);
});

test("reel cues: a tick per lock at most every two frames and a reveal at the last", () => {
  const cues = reelCues([10, 11, 13, null, 20]);
  assert.deepEqual(
    cues.filter((c) => c.sfx === "tick").map((c) => c.frame),
    [10, 13, 20],
  );
  assert.deepEqual(cues.at(-1), { frame: 20, kind: "reveal", sfx: "none", weight: "hero", label: "last letter locks" });
});

test("glyph wall: periods, monotonic clock, seeded glyphs", () => {
  for (let c = 0; c < 200; c++) {
    const p = cellPeriod("w", c);
    assert.ok(p >= 2 && p <= 6);
  }
  let last = -1;
  for (let f = 0; f < 120; f++) {
    const c = wallClock(f, 30);
    assert.ok(c >= last);
    last = c;
  }
  assert.ok(wallClock(100, 30) - wallClock(99, 30) < 0.5, "slowed after the dim");
  assert.equal(wallGlyph("w", 7, 12.5), wallGlyph("w", 7, 12.5));
});

test("glyph wall phrases: rows in the safe band, settle one cell a frame, cues", () => {
  const lengths = [10, 10, 13];
  const placed = placePhrases(lengths, { seed: "wall", rows: [], safeRows: [3, 20], safeCols: [2, 27] });
  for (const { row, col } of placed) {
    assert.ok(row >= 3 && row <= 20);
    assert.ok(col >= 2 && col + 13 - 1 <= 27);
  }
  assert.ok(placed[1]!.row > placed[0]!.row && placed[2]!.row > placed[1]!.row);
  assert.deepEqual(
    placePhrases([4], { seed: "x", rows: [5], safeRows: [3, 20], safeCols: [2, 27] }).map((p) => p.row),
    [5],
  );
  assert.deepEqual(phraseStarts(lengths, 28, 6), [28, 44, 60]);
  assert.equal(wallSetFrame(lengths, 28, 6), 72);
  const cues = wallCues(lengths, 28, 6);
  assert.deepEqual(
    cues.map((c) => [c.kind, c.frame]),
    [
      ["type", 28],
      ["type", 44],
      ["type", 60],
      ["reveal", 72],
    ],
  );
});

test("ghost plan: typing pace, suggestion, accept and cues", () => {
  const plan = ghostPlan(
    [
      { typed: g("Hi "), ghost: g("there") },
      { typed: g("!"), ghost: [] },
    ],
    {
      startFrame: 10,
      framesPerChar: 1.3,
    },
  );
  assert.deepEqual(
    plan.chars.slice(0, 3).map((c) => c.typedAt),
    [10, 11, 13],
  );
  const seg = plan.segments[0]!;
  assert.equal(seg.ghostAt, 17);
  assert.equal(seg.acceptAt, 30);
  const ghost = plan.chars[3]!;
  assert.equal(ghostCharState(ghost, 16).visible, false);
  assert.equal(ghostCharState(ghost, 29).ink, 0);
  assert.equal(ghostCharState(ghost, 40).ink, 1);
  assert.equal(caretIndexAt(plan, 20), 3, "caret waits before the suggestion");
  assert.equal(caretIndexAt(plan, 30), 8, "caret jumps to the suggestion's end on accept");
  assert.equal(caretOnAt(plan, 12, 6), true, "solid while typing");
  const cues = ghostCues(plan);
  assert.deepEqual(
    cues.map((c) => [c.kind, c.frame]),
    [
      ["type", 10],
      ["click", 30],
      ["reveal", plan.end],
    ],
  );
});

test("ghost wrap: greedy lines, fit to at most three, caret slots", () => {
  const glyphs = g("aa bb cc dd");
  const words = wordRanges(glyphs);
  assert.deepEqual(words, [
    { from: 0, to: 2 },
    { from: 3, to: 5 },
    { from: 6, to: 8 },
    { from: 9, to: 11 },
  ]);
  const lines = wrapWords(words, [20, 20, 20, 20], 5, 45);
  assert.deepEqual(lines, [
    { from: 0, to: 5 },
    { from: 6, to: 11 },
  ]);
  const fit = fitWrap(words, [100, 100, 100, 100], 20, 250, 100, 1);
  assert.equal(fit.lines.length, 1);
  assert.ok(fit.size < 100);
  assert.deepEqual(caretSlot(lines, 5), { line: 0, column: 5 });
  assert.deepEqual(caretSlot(lines, 6), { line: 1, column: 0 });
  assert.deepEqual(caretSlot(lines, 11), { line: 1, column: 5 });
});

test("letter reels: lock stagger is whole frames, so every lock and the duration are integers", async () => {
  const { letterReelsDefaults, letterReelsDuration, letterReelsLocks, letterReelsSchema } =
    await import("../src/motion/library/typography/fx/LetterReels");
  assert.equal(letterReelsSchema.safeParse({ ...letterReelsDefaults, lockStagger: 2.5 }).success, false);
  assert.equal(letterReelsSchema.safeParse({ ...letterReelsDefaults, lockStagger: 3 }).success, true);
  // Defensive: a fractional stagger that slips past the schema still yields whole frames.
  const loose = { ...letterReelsDefaults, lockStagger: 2.5 };
  for (const f of letterReelsLocks(loose)) if (f !== null) assert.ok(Number.isInteger(f), `${f}`);
  assert.ok(Number.isInteger(letterReelsDuration(loose)));
  for (const f of reelLockFrames([..."AB CD"], { startFrame: 1, firstLock: 4, lockStagger: 1.5 }))
    if (f !== null) assert.ok(Number.isInteger(f), `${f}`);
});

test("ghost complete: the panel sizes its padding inside its width without a global CSS reset", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(
    new URL("../src/motion/library/typography/fx/GhostComplete.tsx", import.meta.url),
    "utf8",
  );
  const panel = source.slice(source.indexOf("padding: pad,"), source.indexOf("borderRadius: editor"));
  assert.match(panel, /boxSizing: "border-box"/);
});
