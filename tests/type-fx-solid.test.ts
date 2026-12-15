import test from "node:test";
import assert from "node:assert/strict";
import {
  type CubeTiming,
  CUBE_ENTRY_TURNS,
  TILT_SETTLE,
  cubeCueFrames,
  cubeDuration,
  cubeLandFrames,
  cubePosition,
  cubeTilt,
  cubeTurnStarts,
  faceAngle,
  faceWord,
} from "../src/motion/library/typography/fx/cube-plan";
import {
  type FlipTiming,
  FLIP_FRAMES,
  FLIP_STAGGER,
  backOut,
  changeStarts,
  flipAngle,
  flipCells,
  flipDuration,
  flipSettleFrame,
  flipTickFrames,
} from "../src/motion/library/typography/fx/flip-plan";
import {
  type RibbonParams,
  type RibbonTiming,
  RIBBON_DRAW,
  ribbonClock,
  ribbonDrawn,
  ribbonDuration,
  ribbonGeometry,
  ribbonStillFrame,
  wrap,
} from "../src/motion/library/typography/fx/ribbon-plan";
import {
  type SilkTiming,
  calmFactor,
  gustEnvelope,
  silkAmplitude,
  silkDuration,
  silkPhase,
  silkShade,
  silkStillFrame,
  silkWave,
} from "../src/motion/library/typography/fx/silk-plan";

const cube: CubeTiming = { count: 6, startFrame: 6, enterFrames: 16, holdFrames: 20, turnFrames: 12, endHold: 34 };

test("cube lands square on every word and holds the last for 20+ frames", () => {
  const lands = cubeLandFrames(cube);
  assert.equal(lands.length, 6);
  lands.forEach((frame, k) => {
    assert.equal(cubePosition(frame, cube), k);
    assert.equal(cubePosition(frame + TILT_SETTLE, cube), k, "holds");
    assert.equal(cubeTilt(frame + TILT_SETTLE, cube), 0, "tilt settled before the hold reads");
  });
  const end = cubeDuration(cube);
  assert.ok(end - lands.at(-1)! >= 20);
  for (let f = end - 20; f < end; f++) {
    assert.equal(cubePosition(f, cube), 5);
    assert.equal(cubeTilt(f, cube), 0);
  }
  assert.equal(cubePosition(cube.startFrame, cube), -CUBE_ENTRY_TURNS);
  const mid = cubePosition(cubeTurnStarts(cube)[0]! + 6, cube);
  assert.ok(mid > 0 && mid < 1);
  assert.ok(cubeTilt(cubeTurnStarts(cube)[0]! + 6, cube) > 0.5, "tilts during a turn");
});

test("cube reuses a face for words five and six only while it is at the back", () => {
  for (let j = 0; j < 4; j++)
    for (let p = -0.45; p <= 5; p += 0.01) {
      const before = faceWord(j, p, 6);
      const after = faceWord(j, p + 0.01, 6);
      if (before !== after) assert.ok(Math.abs(Math.abs(faceAngle(j, p)) - 180) < 2, `face ${j} changed at ${p}`);
    }
  assert.equal(faceWord(0, 4, 6), 4, "word five sits on face 0");
  assert.equal(faceWord(1, 5, 6), 5, "word six sits on face 1");
  assert.equal(faceWord(3, 0, 6), -1, "face behind word 0 is blank");
  assert.equal(faceAngle(2, 2), 0);
  assert.equal(Math.abs(faceAngle(0, 2)), 180);
});

test("cube cues: a whoosh per turn and the reveal at the last landing", () => {
  const { whooshes, reveal } = cubeCueFrames(cube);
  assert.equal(whooshes.length, 5);
  assert.equal(reveal, cubeLandFrames(cube).at(-1));
  assert.ok(reveal < cubeDuration(cube));
});

const flip = (words: string[]): { t: FlipTiming; glyphs: string[][]; advances: number[][] } => {
  const glyphs = words.map((w) => [...w]);
  return {
    t: { startFrame: 6, holdFrames: 22, endHold: 34, lengths: glyphs.map((g) => g.length) },
    glyphs,
    advances: glyphs.map((g) => g.map(() => 50)),
  };
};

test("flip angle bounces past the half-turn and lands exactly on it", () => {
  assert.equal(flipAngle(0), 0);
  assert.equal(flipAngle(FLIP_FRAMES), 180);
  let peak = 0;
  for (let f = 0; f <= FLIP_FRAMES; f += 0.25) peak = Math.max(peak, flipAngle(f));
  assert.ok(peak > 185 && peak < 200, `bounce ${peak}`);
  assert.equal(backOut(1), 1);
});

test("flip cells re-centre as the line changes length and land on the new word", () => {
  const { t, glyphs, advances } = flip(["Draft", "Refine", "Release"]);
  const starts = changeStarts(t);
  assert.equal(starts.length, 3);
  const settle = flipSettleFrame(t);
  const cells = flipCells(settle, t, glyphs, advances);
  assert.equal(cells.length, 7);
  assert.deepEqual(
    cells.map((c) => c.to),
    [..."Release"],
  );
  assert.ok(cells.every((c) => c.angle === 180));
  const total = cells.reduce((s, c) => s + c.width, 0);
  assert.equal(cells[0]!.x, -total / 2, "centred");
  // Mid-change, the added cell is between zero and full width.
  const mid = flipCells(starts[2]! + FLIP_STAGGER * 6 + 4, t, glyphs, advances);
  assert.ok(mid[6]!.width > 0 && mid[6]!.width < 50);
  // The end holds still for at least 20 frames.
  const end = flipDuration(t);
  assert.ok(end - settle >= 20);
  const last = JSON.stringify(flipCells(end - 1, t, glyphs, advances));
  assert.equal(JSON.stringify(flipCells(end - 21, t, glyphs, advances)), last);
});

test("flip ticks: one per changing card, never closer than two frames", () => {
  const { t, glyphs } = flip(["Draft", "Refine", "Release"]);
  const ticks = flipTickFrames(t, glyphs);
  assert.ok(ticks.length > 0);
  for (let i = 1; i < ticks.length; i++) assert.ok(ticks[i]! - ticks[i - 1]! >= 2);
  // Refine -> Release keeps R and e, so its first tick is the third card.
  const last = changeStarts(t)[2]!;
  assert.equal(ticks.filter((f) => f >= last)[0], last + FLIP_STAGGER * 2);
  assert.ok(ticks.at(-1)! < flipSettleFrame(t));
});

const ribbon: RibbonTiming = { startFrame: 6, runFrames: 84, brakeFrames: 36, endHold: 30 };
const params: RibbonParams = {
  shape: "s",
  length: 1400,
  slices: 200,
  amplitude: 100,
  halfTurns: 1.3,
  twistRate: 0.05,
  twistSwing: 1.25,
  waveRate: 0.03,
  phase: 0,
};

test("ribbon clock runs, brakes smoothly and rests at exactly zero", () => {
  const still = ribbonStillFrame(ribbon);
  assert.equal(ribbonClock(still, ribbon), 0);
  assert.equal(ribbonClock(still + 25, ribbon), 0);
  assert.ok(ribbonClock(ribbon.startFrame, ribbon) < 0);
  // Speed is one frame per frame in the run, then falls toward zero.
  const runSpeed = ribbonClock(40, ribbon) - ribbonClock(39, ribbon);
  const lateSpeed = ribbonClock(still - 2, ribbon) - ribbonClock(still - 3, ribbon);
  assert.ok(Math.abs(runSpeed - 1) < 1e-9);
  assert.ok(lateSpeed > 0 && lateSpeed < 0.1);
  assert.ok(ribbonDuration(ribbon) - still >= 20);
  assert.ok(ribbonDrawn(ribbon.startFrame + RIBBON_DRAW, ribbon) >= 1);
  assert.equal(ribbonDrawn(ribbon.startFrame, ribbon), 0);
});

test("ribbon rests with its middle square to the viewer and its arc length consistent", () => {
  const g = ribbonGeometry(params, 0);
  const mid = g.twist[Math.floor(params.slices / 2)]!;
  assert.ok(Math.cos(mid) > 0.99, "front faces the viewer at rest");
  assert.ok(g.twist.some((phi) => Math.cos(phi) < 0.2), "the band turns toward edge-on near its ends");
  assert.equal(g.edgeY.length, params.slices + 1);
  const total = g.span.reduce((s, x) => s + x, 0);
  assert.ok(total >= params.length);
  assert.ok(Math.abs(g.arc.at(-1)! + g.span.at(-1)! - total) < 1e-6);
  const helix = ribbonGeometry({ ...params, shape: "helix", halfTurns: 2 }, 0);
  assert.ok(Math.abs(helix.edgeY[params.slices / 2]!) < 1e-6, "helix crosses the axis at the middle");
  assert.equal(wrap(-3, 10), 7);
  assert.deepEqual(ribbonGeometry(params, -40), ribbonGeometry(params, -40), "pure");
});

const silk: SilkTiming = { startFrame: 6, gustFrame: 50, calm: true, calmStart: 86, calmFrames: 30, endHold: 30 };

test("silk gust doubles the ripple for 20 frames and calm reaches exactly zero", () => {
  assert.equal(gustEnvelope(50, silk), 0);
  assert.equal(gustEnvelope(55, silk), 1);
  assert.equal(gustEnvelope(70, silk), 0);
  assert.equal(silkAmplitude(55, silk), 2);
  assert.equal(silkAmplitude(30, silk), 1);
  const still = silkStillFrame(silk);
  assert.equal(calmFactor(still, silk), 0);
  assert.equal(silkAmplitude(still, silk), 0);
  assert.equal(calmFactor(still, { ...silk, calm: false }), 1);
  assert.ok(silkDuration(silk) - still >= 20);
});

test("silk phase advances faster in the gust and stops once calm", () => {
  const step = (f: number) => silkPhase(f + 1, silk) - silkPhase(f, silk);
  assert.ok(step(55) > step(30) * 1.5, "gust speeds the wave");
  const still = silkStillFrame(silk);
  assert.equal(silkPhase(still + 20, silk), silkPhase(still, silk), "phase frozen in the hold");
  assert.equal(silkPhase(silk.startFrame, silk), 0);
});

test("silk wave is bounded and its shade stays within ±12%", () => {
  for (let s = 0; s <= 1; s += 0.05) {
    const v = silkWave(s, 3.2, 1.3, "silk");
    assert.ok(Math.abs(v) <= 1.2);
    assert.equal(v, silkWave(s, 3.2, 1.3, "silk"), "deterministic");
  }
  assert.equal(silkShade(10), -0.12);
  assert.equal(silkShade(-10), 0.12);
  assert.ok(silkShade(-0.01) > 0, "a rising fold (y falling to the right) is lighter");
});

test("silk: a late start still unfurls and ripples before it calms", async () => {
  const { SILK_UNFURL, silkCalmStart } = await import("../src/motion/library/typography/fx/silk-plan");
  const late: SilkTiming = { startFrame: 120, gustFrame: 400, calm: true, calmStart: 86, calmFrames: 30, endHold: 30 };
  assert.equal(silkCalmStart(late), 120 + SILK_UNFURL);
  assert.equal(silkStillFrame(late), 120 + SILK_UNFURL + 30);
  assert.ok(silkDuration(late) >= silkStillFrame(late) + 20);
  // Full ripple through the unfurl, calming only after it.
  for (let f = late.startFrame; f <= late.startFrame + SILK_UNFURL; f++) assert.equal(calmFactor(f, late), 1, `${f}`);
  assert.equal(silkAmplitude(silkStillFrame(late), late), 0);
  // An on-time calm is unchanged.
  const onTime: SilkTiming = { ...late, startFrame: 6 };
  assert.equal(silkCalmStart(onTime), 86);
  assert.equal(silkStillFrame(onTime), 116);
});
