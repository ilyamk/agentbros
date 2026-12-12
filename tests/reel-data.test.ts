import { test } from "node:test";
import assert from "node:assert/strict";
import { items } from "../src/motion/library/reel/data";
import { captionSafeZone } from "../src/lib/captions/readability";
import { BeatKindSchema } from "../src/types/fx-plan";
import {
  statOdometerBox,
  statOdometerCues,
  statOdometerDefaults,
  statOdometerFrames,
  statOdometerLand,
  statOdometerSchema,
  statOdometerState,
} from "../src/motion/library/reel/data/StatOdometer";
import {
  BENTO_STAGGER,
  glassGraphCues,
  glassGraphDefaults,
  glassGraphFrames,
  glassGraphLand,
  glassGraphSchema,
  glassGraphState,
  glassGraphBox,
  countedValue,
  DRAW_START,
} from "../src/motion/library/reel/data/GlassGraph";
import {
  selectResizeBox,
  selectResizeCues,
  selectResizeDefaults,
  selectResizeFrames,
  selectResizeLand,
  selectResizeSchema,
  selectResizeState,
  selectResizeFigure,
} from "../src/motion/library/reel/data/SelectResize";
import {
  countdownFlipCues,
  countdownFlipDefaults,
  countdownFlipFrames,
  countdownFlipHit,
  countdownFlipSchema,
  countdownFlipState,
  FOLD_FRAMES,
  countdownSchedule,
} from "../src/motion/library/reel/data/CountdownFlip";
import {
  waveBars,
  waveTrimCues,
  waveTrimDefaults,
  waveTrimFrames,
  waveTrimLand,
  waveTrimSchema,
  waveTrimState,
} from "../src/motion/library/reel/data/WaveTrim";

type Box = { x: number; y: number; w: number; h: number };
const zone = captionSafeZone("vertical", "organic");
const assertInSafeZone = (id: string, box: Box) => {
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= 1 && box.y + box.h <= 1, `${id} box inside the frame`);
  assert.ok(box.x * 1080 >= zone.left && (box.x + box.w) * 1080 <= zone.right, `${id} box clear of the side UI`);
  assert.ok(box.y * 1920 >= zone.top && (box.y + box.h) * 1920 <= zone.bottom, `${id} box clear of the top/bottom UI`);
};
const heroOf = (cues: { frame: number; weight?: string }[]) => {
  const heroes = cues.filter((cue) => cue.weight === "hero");
  assert.equal(heroes.length, 1, "exactly one hero cue");
  return heroes[0]!.frame;
};

test("every family G block is registered with navigation metadata", () => {
  const ids = items.map((item) => item.id).sort();
  assert.deepEqual(
    ids,
    ["data-countdown-flip", "data-glass-graph", "data-select-resize", "data-stat-odometer", "data-wave-trim"].sort(),
  );
  for (const item of items) {
    assert.equal(item.category, "data");
    assert.equal(item.overlay?.family, "data", item.id);
    assert.equal(item.overlay?.class, "major", item.id);
    assert.equal(item.overlay?.yieldCaptions, "hide", item.id);
    assert.ok(item.overlay?.beats?.length, item.id);
    for (const beat of item.overlay!.beats!) assert.ok(BeatKindSchema.safeParse(beat).success, `${item.id}: ${beat}`);
    const [lo, hi] = item.overlay!.intensity!;
    assert.ok(lo >= 1 && hi <= 5 && lo <= hi, item.id);
    const show = item.overlay!.showcase!;
    assert.ok(show.atSec! >= 1 && show.atSec! <= 8, item.id);
    assert.ok(show.durationSec! * 30 >= item.durationInFrames - 0.5, `${item.id} showcase covers the hold`);
    assert.ok(item.overlayBox, item.id);
    assert.deepEqual(item.overlay!.anchorProps, { x: "anchorX", y: "anchorY" });
    assert.equal(item.durationForProps?.(item.defaultProps), item.durationInFrames, item.id);
    assert.equal((item.defaultProps as { ground?: string }).ground !== undefined, true, `${item.id} has a ground`);
    assertInSafeZone(item.id, item.overlayBox!(item.defaultProps));
    const showProps = { ...item.defaultProps, ...show.props };
    assertInSafeZone(`${item.id} showcase`, item.overlayBox!(showProps));
    assert.ok(item.cues?.(item.defaultProps).length, item.id);
  }
});

test("data-stat-odometer: rolls up, lands on the hero cue, holds still", () => {
  const p = statOdometerDefaults;
  assert.deepEqual(statOdometerSchema.parse({}), p);
  assert.equal(statOdometerFrames(p), p.inFrames + p.countFrames + p.holdFrames + p.exitFrames);
  const first = statOdometerState(0, p);
  assert.equal(first.opacity, 0);
  assert.equal(first.value, 0);
  const land = statOdometerLand(p);
  assert.equal(heroOf(statOdometerCues(p)), land);
  assert.equal(statOdometerState(land, p).value, p.value);
  assert.equal(statOdometerState(land, p).shown, p.value);
  assert.ok(statOdometerState(land - 6, p).value < p.value);
  const still = statOdometerState(land + 12, p);
  for (let f = land + 12; f < land + 32; f++) assert.deepEqual(statOdometerState(f, p), still, `frame ${f} still`);
  for (let f = land; f < land + 20; f++) assert.equal(statOdometerState(f, p).value, p.value);
  assert.equal(statOdometerState(statOdometerFrames(p) - 1, p).opacity < 0.3, true, "exits");
  assert.deepEqual(statOdometerState(20, p), statOdometerState(20, p));
  const box = statOdometerBox(p);
  assert.ok(box.h > 0.1 && box.w > 0.5);
});

const stillFrom = <T>(state: (f: number) => T, from: number, frames = 20, pick: (s: T) => unknown = (s) => s) => {
  const ref = pick(state(from));
  for (let f = from; f < from + frames; f++) assert.deepEqual(pick(state(f)), ref, `frame ${f} holds still`);
};

test("data-glass-graph: draws on, lands on the hero cue, pulses only the point", () => {
  const p = glassGraphDefaults;
  assert.deepEqual(glassGraphSchema.parse({}), p);
  assert.equal(glassGraphFrames(p), p.inFrames + p.drawFrames + p.holdFrames + p.exitFrames);
  const first = glassGraphState(0, p);
  assert.equal(first.opacity, 0);
  assert.equal(first.draw, 0);
  assert.equal(first.pulse, -1);
  const land = glassGraphLand(p);
  assert.equal(heroOf(glassGraphCues(p)), land);
  assert.equal(glassGraphState(land, p).draw, 1);
  assert.ok(glassGraphState(land - 4, p).draw < 1);
  assert.equal(glassGraphState(land, p).pulse, 0);
  // Card, chart and bars hold still for the hold's first 20 frames; only the pulse ring moves.
  stillFrom(
    (f) => glassGraphState(f, p),
    land,
    20,
    ({ pulse: _pulse, ...rest }) => rest,
  );
  assert.ok(glassGraphState(glassGraphFrames(p) - 1, p).opacity < 0.3);
  const bars = { ...p, kind: "bars" as const };
  assert.ok(glassGraphState(land, bars).bars.every((b) => b === 1));
  const bento = glassGraphSchema.parse({ variant: "bento" });
  const bentoLand = glassGraphLand(bento);
  assert.equal(bentoLand, (bento.tiles.length - 1) * BENTO_STAGGER + bento.inFrames);
  assert.equal(heroOf(glassGraphCues(bento)), bentoLand);
  assert.equal(glassGraphState(0, bento).tiles[2]!.opacity, 0);
  stillFrom((f) => glassGraphState(f, bento).tiles, bentoLand, 20);
  for (const variant of [p, bento, glassGraphSchema.parse({ variant: "bento", tiles: bento.tiles.slice(0, 2) })]) {
    const box = glassGraphBox(variant);
    assert.ok(box.y + box.h <= 1520 / 1920 && box.y >= 220 / 1920);
  }
  assert.deepEqual(glassGraphState(17, p), glassGraphState(17, p));
  // The line is already moving in the card's first frames, and the value counts up with it to land exactly.
  assert.ok(glassGraphState(DRAW_START + 3, p).draw > 0.15, "the line leaves its first point at once");
  assert.equal(glassGraphState(0, p).count, 0);
  assert.equal(glassGraphState(land, p).count, 1);
  assert.equal(countedValue("2,480", 1), "2,480");
  assert.equal(countedValue("2,480", 0), "0");
  assert.equal(countedValue("2,480", 0.5), "1,240");
  assert.equal(countedValue("$1.25K", 0.5), "$0.62K");
  assert.equal(countedValue("n/a", 0.5), "n/a");
});

test("data-select-resize: grows from the start size to the final size on the hero cue", () => {
  const p = selectResizeDefaults;
  assert.deepEqual(selectResizeSchema.parse({}), p);
  assert.equal(selectResizeFrames(p), p.inFrames + p.lookFrames + p.resizeFrames + p.holdFrames + p.exitFrames);
  const first = selectResizeState(0, p);
  assert.equal(first.opacity, 0);
  assert.equal(first.swap, 0);
  const land = selectResizeLand(p);
  assert.equal(heroOf(selectResizeCues(p)), land);
  const start = selectResizeState(p.inFrames + p.lookFrames, p);
  const end = selectResizeState(land, p);
  assert.ok(Math.abs(start.boxW / end.boxW - p.startScale) < 1e-9);
  assert.equal(end.swap, 1);
  // The figure counts with the drag: from exactly the old value to exactly the new one through values in between.
  assert.equal(first.figure, p.from);
  assert.equal(end.figure, p.to);
  const mid = selectResizeState(p.inFrames + p.lookFrames + Math.round(p.resizeFrames / 3), p).figure!;
  assert.ok(mid !== p.from && mid !== p.to && /K$/.test(mid), `mid-drag ${mid}`);
  assert.equal(selectResizeFigure({ from: "slow", to: "fast" }, 0.5), null, "text crossfades instead");
  assert.ok(selectResizeState(land - 3, p).boxW < end.boxW);
  stillFrom(
    (f) => selectResizeState(f, p),
    land,
    20,
    ({ pointer: _pointer, ...rest }) => rest,
  );
  assert.ok(selectResizeState(selectResizeFrames(p) - 1, p).opacity < 0.3);
  assert.ok(selectResizeBox(p).w <= 0.74);
  assert.deepEqual(selectResizeState(23, p), selectResizeState(23, p));
});

test("data-countdown-flip: seeded per-digit schedules all lock on the hit", () => {
  const p = countdownFlipDefaults;
  assert.deepEqual(countdownFlipSchema.parse({}), p);
  assert.equal(countdownFlipFrames(p), p.inFrames + p.flipFrames + p.holdFrames + p.exitFrames);
  assert.equal(countdownFlipState(0, p).opacity, 0);
  assert.deepEqual(
    countdownFlipState(0, p).columns.map((c) => c.current),
    [3, 6, 5],
  );
  const hit = countdownFlipHit(p);
  assert.equal(heroOf(countdownFlipCues(p)), hit);
  const landed = countdownFlipState(hit, p).columns;
  assert.deepEqual(
    landed.map((c) => c.current),
    [-1, 3, 0],
  );
  assert.ok(landed.every((c) => c.phase === 0));
  assert.notDeepEqual(countdownFlipState(hit - 12, p).columns, landed, "still flipping before the hit");
  stillFrom((f) => countdownFlipState(f, p).columns, hit, 20);
  stillFrom((f) => countdownFlipState(f, p), hit + Math.max(6, FOLD_FRAMES), 20);
  // The blank flap folds away after the lock; the digits stay.
  assert.deepEqual(countdownFlipState(hit, p).folds, [0, 0, 0]);
  assert.deepEqual(countdownFlipState(hit + FOLD_FRAMES, p).folds, [1, 0, 0]);
  assert.deepEqual(countdownFlipState(hit + FOLD_FRAMES, { ...p, blankZeros: false }).folds, [0, 0, 0]);
  // Seeded: the same seed gives the same schedule, another seed another one.
  assert.deepEqual(countdownSchedule(p), countdownSchedule({ ...p }));
  const other = ["a", "b", "c", "d", "e"].map((seed) => JSON.stringify(countdownSchedule({ ...p, seed })));
  assert.ok(new Set(other).size > 1);
  assert.deepEqual(
    countdownFlipState(hit, { ...p, blankZeros: false }).columns.map((c) => c.current),
    [0, 3, 0],
  );
  // Counting up works too and also lands, from blank flaps.
  const up = countdownFlipSchema.parse({ from: 7, to: 120 });
  assert.deepEqual(
    countdownFlipState(countdownFlipHit(up), up).columns.map((c) => c.current),
    [1, 2, 0],
  );
  assert.ok(countdownFlipState(countdownFlipFrames(p) - 1, p).opacity < 0.3);
});

test("data-wave-trim: handles close to the kept span on the hero cue", () => {
  const p = waveTrimDefaults;
  assert.deepEqual(waveTrimSchema.parse({}), p);
  assert.equal(waveTrimFrames(p), waveTrimLand(p) + p.holdFrames + p.exitFrames);
  const first = waveTrimState(0, p);
  assert.equal(first.opacity, 0);
  assert.equal(first.left, 0);
  assert.equal(first.right, 1);
  assert.equal(first.readout, "0:42");
  const land = waveTrimLand(p);
  assert.equal(heroOf(waveTrimCues(p)), land);
  const end = waveTrimState(land, p);
  assert.ok(Math.abs(end.left - p.keepStart) < 1e-9 && Math.abs(end.right - p.keepEnd) < 1e-9);
  assert.equal(end.readout, "0:13");
  stillFrom(
    (f) => waveTrimState(f, p),
    land,
    20,
    ({ play: _play, ...rest }) => rest,
  );
  assert.deepEqual(waveBars(p), waveBars({ ...p }));
  assert.ok(waveBars(p).every((b) => b >= 0.18 && b <= 1));
  assert.ok(waveTrimState(waveTrimFrames(p) - 1, p).opacity < 0.3);
});
test("measured waveform bins supersede the preview generator and preserve silence", () => {
  const amplitudes = Array.from({ length: 48 }, (_, i) => i / 47);
  const p = waveTrimSchema.parse({ amplitudes });
  assert.deepEqual(waveBars(p), amplitudes);
  assert.equal(waveTrimSchema.safeParse({ amplitudes: [...amplitudes, 1.5] }).success, false);
});
