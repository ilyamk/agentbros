import test from "node:test";
import assert from "node:assert/strict";
import {
  type DrumTiming,
  drumCueFrames,
  drumDuration,
  drumLandFrames,
  drumPosition,
  frontLine,
  slotAngle,
  slotLook,
  visibleSlots,
} from "../src/motion/library/typography/fx/cylinder-plan";
import {
  type WaveTiming,
  brakingClock,
  glyphLift,
  rowFocus,
  settleEnd,
  swellEnvelope,
  waveDuration,
} from "../src/motion/library/typography/fx/wave-plan";
import {
  type FlowTiming,
  edgeOpacity,
  flowRevealFrame,
  marqueeOffset,
  pathGeometry,
  restOffset,
} from "../src/motion/library/typography/fx/path-plan";
import {
  type OrbitTiming,
  ORBIT_STILL,
  depthOpacity,
  glyphAngles,
  orbitDuration,
  orbitRevealFrame,
  ringEntry,
  ringPoint,
  spinPhase,
  tangentAngle,
} from "../src/motion/library/typography/fx/orbit-plan";

const drum: DrumTiming = {
  count: 5,
  startFrame: 6,
  enterFrames: 16,
  turnFrames: 12,
  holdFrames: 18,
  mode: "land",
  loopTurns: 5,
  endHold: 30,
};

test("drum lands exactly on each line and ends on the last", () => {
  const lands = drumLandFrames(drum);
  assert.equal(lands.length, 5);
  lands.forEach((frame, i) => {
    assert.equal(drumPosition(frame, drum), i);
    assert.equal(drumPosition(frame + 5, drum), i, "holds still");
  });
  const end = drumDuration(drum) - 1;
  assert.equal(drumPosition(end, drum), 4);
  assert.equal(frontLine(drumPosition(end, drum), 5), 4);
  assert.ok(drumDuration(drum) - lands.at(-1)! >= 20, "end state holds 20 frames");
  const mid = drumPosition(lands[1]! - 6, drum);
  assert.ok(mid > 0 && mid < 1, "turning between lines");
});

test("loop mode wraps back to the first line", () => {
  const loop = { ...drum, mode: "loop" as const, loopTurns: 5 };
  const end = drumDuration(loop) - 1;
  assert.equal(frontLine(drumPosition(end, loop), 5), 0);
  assert.ok(visibleSlots(4.5, 26, 5, "loop").includes(5));
  assert.ok(!visibleSlots(4.5, 26, 5, "land").includes(5));
});

test("drum line look: sharp at the front, dim and soft away", () => {
  assert.equal(slotAngle(2, 2, 26), 0);
  assert.ok(slotAngle(3, 2, 26) < 0, "next line waits below");
  const front = slotLook(0, 0.1, 3);
  assert.equal(front.opacity, 1);
  assert.equal(front.blur, 0);
  const side = slotLook(60, 0.1, 3);
  assert.ok(side.opacity < 0.5 && side.blur > 0);
});

test("drum cues: a tick per turn and reveal at the final land", () => {
  const { ticks, reveal } = drumCueFrames(drum);
  assert.deepEqual(ticks, drumLandFrames(drum).slice(1));
  assert.equal(reveal, drumLandFrames(drum).at(-1));
});

const wave: WaveTiming = { startFrame: 6, swellFrames: 66, settleFrames: 30, holdFrames: 30, settle: true };

test("wave settles to zero amplitude and the clock stops", () => {
  const end = settleEnd(wave);
  assert.equal(swellEnvelope(end, wave), 0);
  assert.equal(
    glyphLift(3.2, 4, brakingClock(end, wave), swellEnvelope(end, wave), {
      amplitude: 0.35,
      wavelength: 6,
      speed: 0.45,
      rowPhase: 0.7,
    }),
    0,
  );
  assert.equal(brakingClock(end, wave), brakingClock(waveDuration(wave) - 1, wave));
  assert.ok(swellEnvelope(40, wave) > 0.9);
  assert.ok(waveDuration(wave) - end >= 20);
});

test("wave lift is a pure function and letters along a row differ", () => {
  const swell = { amplitude: 0.35, wavelength: 6, speed: 0.45, rowPhase: 0.7 };
  const a = glyphLift(1, 2, 30, 1, swell);
  assert.equal(a, glyphLift(1, 2, 30, 1, swell));
  assert.notEqual(a, glyphLift(2.5, 2, 30, 1, swell));
  assert.ok(Math.abs(a) <= 0.35);
  const sharp = rowFocus(5, 5, 0.6, 6, 0.16);
  assert.equal(sharp.blur, 0);
  assert.equal(sharp.opacity, 1);
  const far = rowFocus(0, 5, 0.6, 6, 0.16);
  assert.equal(far.blur, 6);
});

const flow: FlowTiming = {
  startFrame: 6,
  flowFrames: 40,
  holdFrames: 30,
  mode: "rest",
  speed: 0.008,
  marqueeFrames: 150,
};

test("path flow: presets have length and the text glides to rest", () => {
  const box = { x: 60, y: 200, w: 960, h: 1420 };
  for (const name of ["arc", "wave", "spiral", "s-curve"]) {
    const g = pathGeometry(name, box);
    assert.ok(g.length > 500, `${name} length`);
    assert.ok(g.maxSize > 0);
  }
  const custom = pathGeometry("M 0 500 Q 500 0 1000 500", box);
  assert.ok(custom.length > 500);
  assert.equal(restOffset(flow.startFrame, flow, 800, 100), -800);
  assert.equal(restOffset(flow.startFrame + flow.flowFrames, flow, 800, 100), 100);
  assert.equal(flowRevealFrame(flow), 46);
  assert.equal(edgeOpacity(0, 1000, 100, false), 0);
  assert.equal(edgeOpacity(500, 1000, 100, false), 1);
});

test("path marquee wraps by whole periods", () => {
  const m = { ...flow, mode: "marquee" as const };
  for (let f = 0; f < 200; f += 7) {
    const o = marqueeOffset(f, m, 1000, 300, 5);
    assert.ok(o < 0 + 1e-9);
    assert.ok(o >= -1500);
  }
  assert.equal(flowRevealFrame(m), 6 + 125);
});

const orbit: OrbitTiming = { startFrame: 6, rings: 3, globeLead: 8, ringFrames: 20, stagger: 6, holdFrames: 80 };

test("orbit projection: far side behind, smaller and dimmer", () => {
  const pose = { radius: 400, tilt: 16, yaw: 0, roll: -12 };
  const near = ringPoint(Math.PI / 2, pose, 1400);
  const far = ringPoint(-Math.PI / 2, pose, 1400);
  assert.ok(near.z > 0 && far.z < 0);
  assert.ok(far.scale < 1 && near.scale > 1);
  assert.ok(depthOpacity(far.z, 400, 0.2) < depthOpacity(near.z, 400, 0.2));
  assert.ok(near.y > far.y, "looking down on the ring: near side below");
  const t = tangentAngle(Math.PI / 2, pose, 1400);
  assert.ok(t > -90 && t <= 90);
  const { angles } = glyphAngles([10, 20, 10], 2 * Math.PI * 400);
  assert.ok(angles[1]! < angles[0]!, "reading order runs by decreasing angle");
});

test("orbit rings enter staggered and the end holds still", () => {
  assert.deepEqual(ringEntry(orbit.startFrame + orbit.globeLead, orbit, 0), { scale: 0.4, opacity: 0 });
  const done = ringEntry(orbitRevealFrame(orbit), orbit, 2);
  assert.equal(done.scale, 1);
  assert.equal(done.opacity, 1);
  assert.equal(orbitRevealFrame(orbit), 6 + 8 + 12 + 20);
  const end = orbitDuration(orbit);
  assert.equal(spinPhase(end - 1, orbit, 0.1, 30), spinPhase(end - ORBIT_STILL, orbit, 0.1, 30));
  assert.ok(spinPhase(40, orbit, 0.1, 30) > spinPhase(30, orbit, 0.1, 30));
});

test("wave lines: the hero row is clamped to rows wholly inside the safe area", async () => {
  const { heroRowOffset } = await import("../src/motion/library/typography/fx/wave-plan");
  const cases = [
    { height: 1920, pitch: 260, safeTop: 200, safeBottom: 1620 },
    { height: 1080, pitch: 140, safeTop: 97, safeBottom: 983 },
    { height: 1080, pitch: 300, safeTop: 97, safeBottom: 983 },
  ];
  for (const c of cases) {
    const half = Math.ceil((c.height / 2 + c.pitch) / c.pitch);
    for (let requested = -6; requested <= 6; requested++) {
      const o = heroRowOffset(requested, { ...c, half });
      assert.ok(Math.abs(o) <= half, "within the rows drawn");
      const top = c.height / 2 + (o - 0.5) * c.pitch;
      assert.ok(top >= c.safeTop - 1e-6 && top + c.pitch <= c.safeBottom + 1e-6, `${JSON.stringify(c)} ${requested}`);
    }
    assert.equal(heroRowOffset(0, { ...c, half }), 0);
  }
  assert.equal(heroRowOffset(1, { height: 1920, pitch: 200, safeTop: 200, safeBottom: 1620, half: 6 }), 1);
});

test("path flow: an invalid path is refused by the schema and falls back to the arc at runtime", async () => {
  const { pathFlowDefaults, pathFlowSchema } = await import("../src/motion/library/typography/fx/PathFlow");
  assert.equal(pathFlowSchema.safeParse({ ...pathFlowDefaults, path: "arch" }).success, false);
  assert.equal(
    pathFlowSchema.safeParse({ ...pathFlowDefaults, path: "M 0 500 C 300 0 700 1000 1000 500" }).success,
    true,
  );
  assert.equal(pathFlowSchema.safeParse({ ...pathFlowDefaults, path: "spiral" }).success, true);
  const box = { x: 100, y: 200, w: 800, h: 600 };
  assert.deepEqual(pathGeometry("arch", box), pathGeometry("arc", box));
});
