import test from "node:test";
import assert from "node:assert/strict";
import { BeatKindSchema } from "../src/types/fx-plan";
import { items } from "../src/motion/library/reel/behind-words";
import { insideSafeZone } from "../src/motion/library/reel/behind-words/shared";
import {
  hugeStrikeCues,
  hugeStrikeFrames,
  hugeStrikeHit,
  hugeStrikeSchema,
  hugeStrikeState,
} from "../src/motion/library/reel/behind-words/HugeStrike";
import {
  crayonWriteCues,
  crayonWriteFrames,
  crayonWriteHit,
  crayonWriteSchema,
  crayonWriteState,
  crayonWrittenAt,
  passClip,
} from "../src/motion/library/reel/behind-words/CrayonWrite";
import {
  ledColumns,
  ledSignCues,
  ledSignFrames,
  ledSignHit,
  ledSignSchema,
  ledSignState,
} from "../src/motion/library/reel/behind-words/LedSign";
import {
  pastelWordCues,
  pastelWordFrames,
  pastelWordHit,
  pastelWordSchema,
  pastelWordState,
} from "../src/motion/library/reel/behind-words/PastelWord";
import {
  redCollageCues,
  redCollageFrames,
  redCollageHit,
  redCollagePlan,
  redCollageSchema,
  redCollageState,
} from "../src/motion/library/reel/behind-words/RedCollage";
import {
  headlineWallCues,
  headlineWallFrames,
  headlineWallHit,
  headlineWallSchema,
  headlineWallState,
} from "../src/motion/library/reel/behind-words/HeadlineWall";
import {
  shortcutRainCap,
  shortcutRainCues,
  shortcutRainFrames,
  shortcutRainHit,
  shortcutRainPlan,
  shortcutRainSchema,
  shortcutRainState,
} from "../src/motion/library/reel/behind-words/ShortcutRain";
import {
  noiseDensity,
  noiseWallCues,
  noiseWallFrames,
  noiseWallHit,
  noiseWallSchema,
  noiseWallState,
} from "../src/motion/library/reel/behind-words/NoiseWall";
import {
  theBillCues,
  theBillFrames,
  theBillHit,
  theBillSchema,
  theBillState,
  theBillX,
} from "../src/motion/library/reel/behind-words/TheBill";

const byId = (id: string) => {
  const item = items.find((entry) => entry.id === id);
  assert.ok(item, `${id} is registered`);
  return item;
};

const heroOf = (cues: { frame: number; weight?: string }[]) => {
  const heroes = cues.filter((cue) => cue.weight === "hero");
  assert.equal(heroes.length, 1, "exactly one hero cue");
  return heroes[0]!.frame;
};

const deterministic = <P>(state: (frame: number, p: P) => unknown, p: P, frames: number) => {
  for (let frame = 0; frame <= frames; frame += 1) assert.deepEqual(state(frame, p), state(frame, p));
};

test("every family B block: defaults parse, duration matches, metadata set, box inside the safe zone", () => {
  assert.ok(items.length >= 1);
  for (const item of items) {
    const parsed = item.schema.parse({});
    assert.deepEqual(parsed, item.defaultProps, `${item.id}: defaults parse`);
    assert.equal(item.durationForProps?.(item.defaultProps), item.durationInFrames, `${item.id}: duration`);
    const overlay = item.overlay!;
    assert.equal(overlay.family, "behind-words");
    assert.equal(overlay.layers[0], "behind-subject");
    assert.equal(overlay.needsSubject, true);
    assert.deepEqual(overlay.anchorProps, { x: "anchorX", y: "anchorY" });
    assert.ok(overlay.beats && overlay.beats.length > 0, `${item.id}: beats`);
    for (const beat of overlay.beats!) assert.ok(BeatKindSchema.safeParse(beat).success, `${item.id}: beat ${beat}`);
    assert.ok(overlay.intensity && overlay.intensity[0] <= overlay.intensity[1], `${item.id}: intensity`);
    const show = overlay.showcase!;
    assert.ok(show.atSec! >= 1 && show.atSec! <= 8 && show.durationSec! > 0, `${item.id}: showcase timing`);
    assert.ok(item.schema.safeParse({ ...show.props }).success, `${item.id}: showcase props parse`);
    const box = item.overlayBox!(item.defaultProps);
    assert.ok(insideSafeZone(box), `${item.id}: box ${JSON.stringify(box)} inside the safe zone`);
    assert.ok(insideSafeZone(item.overlayBox!(item.schema.parse({ ...show.props }))), `${item.id}: showcase box`);
    assert.deepEqual(overlay.box, box, `${item.id}: overlay.box is the default box`);
    assert.equal(item.category, "typography");
    assert.ok(item.cues!(item.defaultProps).every((cue) => cue.frame >= 0 && cue.frame < item.durationInFrames));
  }
});

test("behind-huge-strike: word enters from large, the bar lands on the hero cue, then the word exits", () => {
  const p = hugeStrikeSchema.parse({});
  const hit = hugeStrikeHit(p);
  assert.equal(heroOf(hugeStrikeCues(p)), hit);
  assert.equal(hugeStrikeState(0, p).opacity, 0);
  assert.ok(hugeStrikeState(0, p).scale > 1.05);
  assert.equal(hugeStrikeState(hit - p.strikeFrames, p).strike, 0);
  assert.equal(hugeStrikeState(hit, p).strike, 1);
  assert.ok(hugeStrikeState(hit + 2, p).recoil > 0);
  assert.equal(hugeStrikeState(hit + 10, p).opacity, 1);
  assert.equal(hugeStrikeState(hugeStrikeFrames(p), p).opacity, 0);
  deterministic(hugeStrikeState, p, hugeStrikeFrames(p));
  assert.equal(byId("behind-huge-strike").overlay!.class, "accent");
});

test("behind-crayon-write: letters fill pass by pass in order, the underline lands on the hero cue", () => {
  const p = crayonWriteSchema.parse({ text: "ab c" });
  const first = crayonWriteState(0, p);
  assert.equal(first.letters.length, 3);
  assert.ok(first.letters.flat().every((v) => v === 0) && first.underline === 0);
  const mid = crayonWriteState(p.inFrames + Math.floor(p.letterFrames / 2), p);
  assert.ok(mid.letters[0]![0]! > 0 && mid.letters[1]!.every((v) => v === 0));
  assert.equal(heroOf(crayonWriteCues(p)), crayonWriteHit(p));
  assert.ok(
    crayonWriteState(crayonWrittenAt(p), p)
      .letters.flat()
      .every((v) => v === 1),
  );
  assert.equal(crayonWriteState(crayonWriteHit(p), p).underline, 1);
  assert.equal(crayonWriteState(crayonWriteFrames(p), p).opacity, 0);
  assert.match(passClip([1, 0.5, 0]), /^polygon\(/);
  deterministic(crayonWriteState, p, crayonWriteFrames(p));
});

test("behind-led-sign: dark at frame 0, lights whole columns left to right, fully lit and flashing on the hero cue", () => {
  const p = ledSignSchema.parse({});
  const columns = ledColumns(p);
  assert.ok(columns > 20);
  assert.deepEqual([ledSignState(0, p).panel, ledSignState(0, p).lit], [0, 0]);
  for (let frame = p.inFrames; frame <= ledSignHit(p); frame += 1) {
    const lit = ledSignState(frame, p).lit * columns;
    assert.ok(Math.abs(lit - Math.round(lit)) < 1e-6, "whole columns only");
    if (frame > p.inFrames) assert.ok(ledSignState(frame, p).lit >= ledSignState(frame - 1, p).lit);
  }
  assert.equal(heroOf(ledSignCues(p)), ledSignHit(p));
  assert.equal(ledSignState(ledSignHit(p), p).lit, 1);
  assert.ok(ledSignState(ledSignHit(p), p).bright > 1.3);
  assert.equal(ledSignState(ledSignHit(p) + 8, p).bright, 1);
  assert.equal(ledSignState(ledSignFrames(p), p).opacity, 0);
  deterministic(ledSignState, p, ledSignFrames(p));
});

test("behind-pastel-word: letters start invisible and small, overshoot once, rest at full size on the hero cue", () => {
  const p = pastelWordSchema.parse({});
  const first = pastelWordState(0, p);
  assert.ok(first.letters.every((l) => l.opacity === 0 && l.scale < 0.5));
  const lastStart = p.inFrames + (first.letters.length - 1) * p.letterStep;
  const peak = Math.max(
    ...Array.from({ length: p.letterFrames }, (_, k) => pastelWordState(lastStart + k, p).letters.at(-1)!.scale),
  );
  assert.ok(peak > 1.02 && peak < 1.2, `overshoot ${peak}`);
  assert.equal(heroOf(pastelWordCues(p)), pastelWordHit(p));
  assert.ok(
    pastelWordState(pastelWordHit(p), p).letters.every((l) => l.scale === 1 && l.opacity === 1 && l.rise === 0),
  );
  assert.equal(pastelWordState(pastelWordFrames(p), p).opacity, 0);
  deterministic(pastelWordState, p, pastelWordFrames(p));
});

test("behind-red-collage: each scrap lands on its own frame in a seeded order, on twos; the last is the hero", () => {
  const p = redCollageSchema.parse({});
  const plan = redCollagePlan(p);
  assert.equal(plan[3], null, "the space gets no scrap");
  const lands = plan.flatMap((scrap) => (scrap ? [scrap.land] : []));
  assert.equal(new Set(lands).size, lands.length, "one landing frame per scrap");
  const inOrder = [...lands].sort((a, b) => a - b);
  assert.notDeepEqual(lands, inOrder, "seeded order, not left to right");
  assert.ok(redCollageState(0, p).scraps.every((scrap) => scrap === null || !scrap.shown));
  assert.equal(heroOf(redCollageCues(p)), redCollageHit(p));
  assert.equal(redCollageHit(p), Math.max(...lands));
  const at = redCollageState(redCollageHit(p), p);
  assert.ok(at.scraps.every((scrap) => scrap === null || (scrap.shown && scrap.scale === 1 && scrap.spin === 0)));
  const first = plan.find((scrap) => scrap !== null)!;
  const a = redCollageState(first.land - 4, p).scraps[0]!;
  const b = redCollageState(first.land - 3, p).scraps[0]!;
  assert.deepEqual(a, b, "poses change on twos");
  assert.equal(redCollageState(redCollageFrames(p), p).opacity, 0);
  deterministic(redCollageState, p, redCollageFrames(p));
});

test("behind-headline-wall: rows start off their sides, alternate, brake in by the hero cue, then drift apart", () => {
  const p = headlineWallSchema.parse({});
  const first = headlineWallState(0, p);
  assert.ok(first.rows.every((row) => !row.shown));
  const start = headlineWallState(p.inFrames, p).rows;
  assert.ok(start[0]!.shown && start[0]!.x <= -1000);
  assert.ok(
    headlineWallState(p.inFrames + p.rowStep, p).rows[1]!.x >= 1000,
    "the second row comes from the other side",
  );
  const hit = headlineWallHit(p);
  assert.equal(heroOf(headlineWallCues(p)), hit);
  const at = headlineWallState(hit, p).rows;
  assert.ok(at.every((row) => row.shown && Math.abs(row.x) < 60));
  assert.equal(at.at(-1)!.x, 0);
  const later = headlineWallState(hit + 30, p).rows;
  assert.ok(later[0]!.x > at[0]!.x && later[1]!.x < at[1]!.x, "rows drift in opposite directions");
  assert.equal(headlineWallState(headlineWallFrames(p), p).opacity, 0);
  deterministic(headlineWallState, p, headlineWallFrames(p));
});

test("behind-shortcut-rain: caps start above the frame, land on seeded frames, settle by the hero cue", () => {
  const p = shortcutRainSchema.parse({});
  const plan = shortcutRainPlan(p);
  assert.deepEqual(plan[4]!.keys, ["⇧", "⌘", "P"]);
  assert.ok(shortcutRainState(0, p).combos.every((combo) => !combo.shown));
  for (const [i, combo] of plan.entries()) {
    const pose = shortcutRainState(combo.start, p).combos[i]!;
    assert.ok(pose.shown && combo.y + pose.dy < 0, "starts above the frame");
    assert.equal(shortcutRainState(combo.land, p).combos[i]!.dy, 0);
  }
  assert.ok(new Set(plan.map((combo) => Math.round(combo.x))).size === plan.length, "one lane each");
  const hit = shortcutRainHit(p);
  assert.equal(heroOf(shortcutRainCues(p)), hit);
  const rest = shortcutRainState(hit, p).combos;
  assert.ok(rest.every((combo, i) => combo.dy === 0 && Math.abs(combo.rotate - plan[i]!.tilt) < 1e-9));
  assert.deepEqual(shortcutRainPlan(p), shortcutRainPlan(p));
  assert.equal(shortcutRainState(shortcutRainFrames(p), p).opacity, 0);
  deterministic(shortcutRainState, p, shortcutRainFrames(p));
});

test("behind-shortcut-rain spread: every combo lies wholly left or right of the head's gap, inside the safe width", () => {
  const p = shortcutRainSchema.parse({
    combos: ["⌘ C", "⌘ V", "⌘ Z", "⌘ K", "⇧ ⌘ P"],
    spread: true,
    spreadGap: 0.5,
    anchorX: 500,
  });
  const cap = shortcutRainCap(p);
  assert.ok(cap < p.cap, "caps shrink to the room beside the head");
  const gap = (p.widthShare * 1080 * p.spreadGap) / 2;
  const plan = shortcutRainPlan(p);
  const sides = new Set<string>();
  for (const combo of plan) {
    const keys = combo.keys.length;
    const half = ((keys + 0.1 * (keys - 1)) * cap) / 2;
    const left = combo.x + half <= p.anchorX - gap + 1e-6;
    const right = combo.x - half >= p.anchorX + gap - 1e-6;
    assert.ok(left || right, `${combo.combo} clear of the gap`);
    assert.ok(combo.x - half >= 140 - 1e-6 && combo.x + half <= 940 + 1e-6, `${combo.combo} inside the safe width`);
    sides.add(left ? "left" : "right");
  }
  assert.equal(sides.size, 2, "both sides used");
  assert.ok(shortcutRainState(shortcutRainHit(p), p).combos.every((combo) => combo.dy === 0));
});

test("behind-the-bill: nothing out at frame 0, feeds row by row, the whole strip out when the total prints", () => {
  const p = theBillSchema.parse({});
  assert.deepEqual(theBillState(0, p), { out: 0, printed: 0, opacity: 0 });
  const hit = theBillHit(p);
  assert.equal(heroOf(theBillCues(p)), hit);
  const done = theBillState(hit, p);
  assert.equal(done.out, p.lines.length + 5);
  assert.equal(done.printed, p.lines.length + 1);
  let last = 0;
  for (let frame = 0; frame <= hit; frame += 1) {
    const out = theBillState(frame, p).out;
    assert.ok(out >= last - 1e-9, "paper only feeds up");
    last = out;
  }
  // Stepped feed: between two feeds the paper holds still.
  const rest = p.inFrames + p.lineStep + p.feedFrames;
  assert.equal(theBillState(rest, p).out, theBillState(rest + 1, p).out);
  assert.ok(theBillX(p) > 540 && theBillX({ ...p, side: "left" }) < 540 && theBillX({ ...p, side: "center" }) === 540);
  assert.equal(theBillState(theBillFrames(p), p).opacity, 0);
  deterministic(theBillState, p, theBillFrames(p));
});

test("behind-noise-wall: silent at frame 0, flickers on twos, clears to the one word on the hero cue", () => {
  const p = noiseWallSchema.parse({});
  const zero = noiseWallState(0, p);
  assert.ok(zero.lit.every((on) => !on) && zero.word.opacity === 0);
  const peak = p.inFrames + p.noiseFrames;
  assert.ok(noiseDensity(peak, p) > 0.8);
  const a = noiseWallState(peak - 4, p).lit;
  assert.deepEqual(a, noiseWallState(peak - 3, p).lit, "the noise changes on twos");
  assert.notDeepEqual(a, noiseWallState(peak - 2, p).lit, "and does change");
  const hit = noiseWallHit(p);
  assert.equal(heroOf(noiseWallCues(p)), hit);
  const at = noiseWallState(hit, p);
  assert.ok(at.lit.every((on) => !on));
  assert.deepEqual(at.word, { scale: 1, opacity: 1 });
  assert.equal(noiseWallState(noiseWallFrames(p), p).opacity, 0);
  deterministic(noiseWallState, p, noiseWallFrames(p));
});
