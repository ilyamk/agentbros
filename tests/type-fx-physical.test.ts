import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SHARD_LIMITS,
  assemblePose,
  cutGlyph,
  glyphWindow,
  landCurve,
  lastLandFrame,
  polygonArea,
  shardArea,
  shatterPose,
} from "../src/motion/library/typography/fx/shard-plan";
import {
  DOMINO,
  contactAngle,
  dominoGeometry,
  dominoSchedule,
  dominoSlots,
  dominoTicks,
  fallAngles,
  overlapDepth,
  restAngles,
  riseAngles,
  slabCorners,
} from "../src/motion/library/typography/fx/domino-plan";
import {
  shardAssembleCues,
  shardAssembleDefaults,
  shardAssembleFrames,
} from "../src/motion/library/typography/fx/ShardAssemble";
import {
  dominoScheduleFor,
  dominoToppleCues,
  dominoToppleDefaults,
  dominoToppleFrames,
} from "../src/motion/library/typography/fx/DominoTopple";

describe("shard plan", () => {
  it("cuts every glyph box into 4-7 shards that tile it exactly", () => {
    for (let k = 0; k < 200; k++) {
      const cut = cutGlyph(`seed-${k}`);
      assert.ok(cut.shards.length >= 4 && cut.shards.length <= 7, `${cut.shards.length} shards`);
      const sum = cut.shards.reduce((total, shard) => total + shardArea(shard), 0);
      assert.ok(Math.abs(sum - 1) < 1e-9, `areas sum to ${sum}`);
      for (const shard of cut.shards) {
        assert.ok(polygonArea(shard.points) > 0.01, "no sliver shard");
        for (const p of shard.points) assert.ok(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1);
      }
    }
  });

  it("is seeded: the same seed gives the same cut, another seed a different one", () => {
    assert.deepEqual(cutGlyph("glass-3"), cutGlyph("glass-3"));
    assert.notDeepEqual(cutGlyph("glass-3"), cutGlyph("glass-4"));
  });

  it("starts scattered within the limits and lands exactly on the identity on the landing frame", () => {
    const cut = cutGlyph("pose");
    for (const shard of cut.shards) {
      assert.ok(Math.hypot(shard.dx, shard.dy) <= SHARD_LIMITS.scatterEm + 1e-9);
      assert.ok(Math.abs(shard.rotZ) <= SHARD_LIMITS.spinDeg);
      const landed = assemblePose(shard, SHARD_LIMITS.flyFrames);
      assert.deepEqual(
        [landed.x, landed.y, landed.rotZ, landed.rotX, landed.rotY].map((v) => Math.abs(v)),
        [0, 0, 0, 0, 0],
      );
      assert.equal(landed.opacity, 1);
    }
  });

  it("overshoots by about 1.5 % and settles to exactly 1", () => {
    let peak = 0;
    for (let t = 0; t <= 1; t += 0.001) peak = Math.max(peak, landCurve(t));
    assert.ok(Math.abs(peak - (1 + SHARD_LIMITS.overshoot)) < 1e-3, `peak ${peak}`);
    assert.equal(landCurve(1), 1);
    assert.equal(landCurve(0), 0);
  });

  it("staggers glyphs two frames apart over an 18-frame flight", () => {
    assert.deepEqual(glyphWindow(6, 0), { start: 6, land: 24 });
    assert.deepEqual(glyphWindow(6, 3), { start: 12, land: 30 });
    assert.equal(lastLandFrame(6, 4), 30);
  });

  it("shatters outward from the impact, falls with gravity and fades", () => {
    const shard = cutGlyph("burst").shards[0];
    const right = shatterPose(shard, { x: 1, y: 0 }, 12);
    const left = shatterPose(shard, { x: -1, y: 0 }, 12);
    assert.ok(right.x > 0 && left.x < 0);
    const early = shatterPose(shard, { x: 0.5, y: 0 }, 6);
    const late = shatterPose(shard, { x: 0.5, y: 0 }, 18);
    assert.ok(late.y - early.y > 0, "gravity pulls it down");
    assert.equal(shatterPose(shard, { x: 0.5, y: 0 }, SHARD_LIMITS.shatterFrames + 4).opacity, 0);
  });

  it("cues the whoosh, the landing and the shatter, with 20+ still frames between", () => {
    const cues = shardAssembleCues(shardAssembleDefaults);
    const land = cues.find((c) => c.kind === "land");
    const hit = cues.find((c) => c.kind === "hit");
    assert.equal(cues[0].frame, shardAssembleDefaults.startFrame);
    assert.equal(cues[0].sfx, "whoosh");
    assert.ok(land && hit);
    assert.equal(land.frame, lastLandFrame(6, 12));
    assert.equal(land.weight, "hero");
    assert.ok(hit.frame - land.frame >= 20);
    assert.ok(shardAssembleFrames(shardAssembleDefaults) > hit.frame + SHARD_LIMITS.shatterFrames);
    const still = shardAssembleCues({ ...shardAssembleDefaults, exit: "none" });
    assert.equal(still.filter((c) => c.kind === "hit").length, 0);
  });
});

describe("domino plan", () => {
  const timing = { count: 8, wordStarts: [] as number[], pushFrame: 8, restFrames: 22 };

  it("counts slabs and word starts without spaces", () => {
    assert.deepEqual(dominoSlots([..."AB CD"]), { count: 4, wordStarts: [2] });
    assert.deepEqual(dominoSlots([..." AB "]), { count: 2, wordStarts: [] });
  });

  it("strikes each slab after the one before, at a strictly later frame", () => {
    const schedule = dominoSchedule(timing);
    for (let i = 1; i < schedule.starts.length; i++) assert.ok(schedule.starts[i] > schedule.starts[i - 1]);
    assert.ok(schedule.land > schedule.starts.at(-1)!);
    assert.ok(schedule.rebuild >= schedule.land + timing.restFrames);
    assert.ok(schedule.reveal > schedule.rebuild);
    for (let i = 1; i < schedule.riseStarts.length; i++)
      assert.ok(schedule.riseStarts[i] < schedule.riseStarts[i - 1], "rises in reverse order");
  });

  it("speeds up along the chain and ticks at most once per two frames", () => {
    const schedule = dominoSchedule({ ...timing, count: 14 });
    const gaps = schedule.starts.slice(1).map((s, i) => s - schedule.starts[i]);
    assert.ok(gaps.at(-1)! < gaps[0], "later contacts come faster");
    const ticks = dominoTicks(schedule);
    for (let i = 1; i < ticks.length; i++) assert.ok(ticks[i] - ticks[i - 1] >= DOMINO.tickSpacing);
  });

  it("meets the next slab at the contact angle the gap was cut for", () => {
    const geometry = dominoGeometry([0.42, 0.5, 0.38], 0.86, [DOMINO.contactDeg, DOMINO.wordDeg, 90]);
    assert.ok(Math.abs(contactAngle(geometry, 0, 0) - DOMINO.contactDeg) < 0.05);
    assert.ok(Math.abs(contactAngle(geometry, 1, 0) - DOMINO.wordDeg) < 0.05);
    assert.equal(contactAngle(geometry, 2, 0), 90);
  });

  it("pivots on the baseline right corner and never passes into the next slab", () => {
    const widths = [0.48, 0.42, 0.5, 0.36, 0.44, 0.4, 0.46, 0.5];
    const schedule = dominoSchedule(timing);
    const geometry = dominoGeometry(widths, 0.86, schedule.contactDeg);
    const corners = slabCorners(geometry, 0, 40);
    assert.deepEqual(corners[0], { x: geometry.rights[0], y: 0 });
    const rest = restAngles(geometry);
    assert.equal(rest.at(-1), 90);
    for (let frame = 0; frame < schedule.reveal + 10; frame++) {
      const angles = frame < schedule.rebuild ? fallAngles(schedule, geometry, frame) : riseAngles(schedule, geometry, rest, frame);
      for (let i = 0; i < angles.length - 1; i++) {
        const depth = overlapDepth(slabCorners(geometry, i, angles[i]), slabCorners(geometry, i + 1, angles[i + 1]));
        assert.ok(depth < 1e-3, `frame ${frame}: slab ${i} passes into ${i + 1} by ${depth}`);
      }
      for (const angle of angles) assert.ok(angle >= -15 && angle <= 90);
    }
    assert.ok(fallAngles(schedule, geometry, 0).every((a) => a === 0), "stands before the push");
    assert.ok(riseAngles(schedule, geometry, rest, schedule.reveal).every((a) => a === 0), "upright at the reveal");
  });

  it("is deterministic", () => {
    assert.deepEqual(dominoSchedule(timing), dominoSchedule(timing));
  });

  it("cues ticks, the landing and the reveal in order", () => {
    const cues = dominoToppleCues(dominoToppleDefaults);
    const schedule = dominoScheduleFor(dominoToppleDefaults);
    const ticks = cues.filter((c) => c.sfx === "tick");
    assert.equal(ticks[0].frame, dominoToppleDefaults.startFrame);
    const land = cues.find((c) => c.kind === "land")!;
    const reveal = cues.find((c) => c.kind === "reveal")!;
    assert.ok(ticks.at(-1)!.frame < land.frame && land.frame < reveal.frame);
    assert.equal(reveal.frame, schedule.reveal);
    assert.equal(dominoToppleFrames(dominoToppleDefaults), schedule.reveal + dominoToppleDefaults.holdFrames);
  });
});

describe("review fixes: counts follow the rendered case", () => {
  it("domino plans one slab per rendered glyph: 'Straße' on a capitals face is the seven slabs of STRASSE", () => {
    const props = { ...dominoToppleDefaults, face: "condensed" as const, text: "Straße" };
    const schedule = dominoScheduleFor(props);
    assert.equal(schedule.starts.length, 7);
    assert.equal(schedule.riseStarts.length, 7);
    const swap = dominoScheduleFor({ ...props, text: "Go", rebuild: "swap", nextText: "Straße" });
    assert.equal(swap.starts.length, 2);
    assert.equal(swap.riseStarts.length, 7);
    assert.deepEqual(dominoScheduleFor(props), dominoScheduleFor({ ...props, text: "STRASSE" }));
  });

  it("shard duration and cues count the upper-cased glyphs", () => {
    const props = { ...shardAssembleDefaults, face: "wide" as const, text: "Straße", verticalText: "" };
    const upper = { ...props, text: "STRASSE" };
    assert.equal(shardAssembleFrames(props), shardAssembleFrames(upper));
    assert.deepEqual(shardAssembleCues(props), shardAssembleCues(upper));
  });
});

describe("review fixes: font gate and shatter frame", () => {
  it("domino measures only once its face is ready, and falls back without a 2D canvas", async () => {
    const { FALLBACK_FACE_METRICS } = await import("../src/motion/library/typography/fx/DominoTopple");
    assert.ok(FALLBACK_FACE_METRICS.capHeight > 0 && FALLBACK_FACE_METRICS.capHeight < 1);
    assert.ok(FALLBACK_FACE_METRICS.baseline > FALLBACK_FACE_METRICS.capHeight && FALLBACK_FACE_METRICS.baseline <= 1);
    const { readFile } = await import("node:fs/promises");
    const source = await readFile(
      new URL("../src/motion/library/typography/fx/DominoTopple.tsx", import.meta.url),
      "utf8",
    );
    const hook = source.slice(source.indexOf("const useFaceMetrics"), source.indexOf("type Chain"));
    assert.match(hook, /useFacesReady\(face\)/);
    assert.match(hook, /if \(!facesReady\) return;/);
    assert.doesNotMatch(hook, /if \(!context\) return;/);
  });

  it("shard shatters at the planned frame of the larger layout, not the current one", async () => {
    const { readFile } = await import("node:fs/promises");
    const source = await readFile(
      new URL("../src/motion/library/typography/fx/ShardAssemble.tsx", import.meta.url),
      "utf8",
    );
    assert.match(source, /const shatterAt = shardShatterFrame\(props\)/);
    assert.doesNotMatch(source, /lastLandFrame\(startFrame, count\)/);
  });
});
