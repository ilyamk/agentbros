import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GLITCH,
  bandCount,
  glitchCleanFrame,
  glitchState,
  hitWindows,
  scrambleLine,
  stepBands,
} from "../src/motion/library/typography/fx/glitch-plan";
import {
  SCATTER,
  burstPoint,
  scatterGlyph,
  scatterLandFrame,
  scatterPose,
} from "../src/motion/library/typography/fx/scatter-plan";
import {
  SLICE,
  cutPolygons,
  fallPose,
  lineDrawn,
  risePose,
  seamFlash,
  sliceSchedule,
  sliceWhole,
} from "../src/motion/library/typography/fx/slice-plan";
import {
  ELASTIC,
  elasticSchedule,
  fullReach,
  releaseCurve,
  stretchLine,
  tensionAt,
} from "../src/motion/library/typography/fx/elastic-plan";
import {
  RIPPLE,
  calmFrame,
  cellStrength,
  dropPoints,
  rampGlyph,
  rippleEffect,
} from "../src/motion/library/typography/fx/ripple-plan";
import { glitchHitCues, glitchHitDefaults, glitchHitFrames } from "../src/motion/library/typography/fx/GlitchHit";
import {
  scatterReturnCues,
  scatterReturnDefaults,
  scatterReturnFrames,
  scatterReturnLand,
} from "../src/motion/library/typography/fx/ScatterReturn";
import { sliceFallCues, sliceFallDefaults, sliceFallFrames } from "../src/motion/library/typography/fx/SliceFall";
import {
  elasticStretchCues,
  elasticStretchDefaults,
  elasticStretchFrames,
  elasticStretchLand,
} from "../src/motion/library/typography/fx/ElasticStretch";
import {
  glyphRippleCalm,
  glyphRippleCues,
  glyphRippleDefaults,
  glyphRippleFrames,
} from "../src/motion/library/typography/fx/GlyphRipple";

describe("glitch plan", () => {
  const hits = [14, 36];
  it("hits last 6-9 frames and never overlap", () => {
    const windows = hitWindows([10, 12, 30], "s");
    for (const w of windows) {
      assert.ok(w.end - w.start >= GLITCH.minFrames && w.end - w.start <= GLITCH.maxFrames);
    }
    for (let i = 1; i < windows.length; i++) assert.ok(windows[i]!.start >= windows[i - 1]!.end);
  });

  it("is exactly clean outside the hit windows and through the hold", () => {
    const windows = hitWindows(hits, "glitch");
    const end = glitchHitFrames(glitchHitDefaults);
    for (let f = 0; f < end; f++) {
      const inside = windows.some((w) => f >= w.start && f < w.end);
      assert.equal(glitchState(f, hits, "glitch", 3) === null, !inside, `frame ${f}`);
    }
    assert.ok(end - glitchCleanFrame(hits, "glitch") >= 20);
  });

  it("jumps change only on twos and stay within the limits", () => {
    const [w] = hitWindows(hits, "glitch");
    for (let f = w!.start; f < w!.end; f += 2) {
      const a = glitchState(f, hits, "glitch", 3)!;
      const b = f + 1 < w!.end ? glitchState(f + 1, hits, "glitch", 3) : null;
      if (b) assert.deepEqual(a.bands, b.bands);
      assert.ok(a.bands.length >= 3 && a.bands.length <= 6);
      for (const band of a.bands) assert.ok(Math.abs(band.shift) <= GLITCH.shiftEm + 1e-9);
      assert.ok(Math.abs(a.split) <= GLITCH.splitEm + 1e-9);
      assert.equal(a.bands[0]!.top, 0);
      assert.equal(a.bands.at(-1)!.bottom, 1);
    }
  });

  it("scales band count and jumps with intensity", () => {
    assert.ok(bandCount(1, 0.9) <= bandCount(2, 0.9) && bandCount(2, 0.9) <= bandCount(3, 0.9));
    const peak = (i: number) => Math.max(...stepBands("x", 0, 0, i, 1).map((b) => Math.abs(b.shift)));
    assert.ok(peak(1) < peak(3));
  });

  it("is deterministic and scrambles only visible glyphs", () => {
    assert.deepEqual(glitchState(16, hits, "glitch", 2), glitchState(16, hits, "glitch", 2));
    const line = scrambleLine(["A", " ", "B"], "k");
    assert.equal([...line][1], " ");
    assert.equal(line, scrambleLine(["A", " ", "B"], "k"));
  });

  it("cues a hit per window and a hero reveal at the first clean frame", () => {
    const cues = glitchHitCues(glitchHitDefaults);
    assert.equal(cues.filter((c) => c.kind === "hit").length, 2);
    const reveal = cues.find((c) => c.kind === "reveal")!;
    assert.equal(reveal.weight, "hero");
    assert.equal(glitchState(reveal.frame, glitchHitDefaults.hits, glitchHitDefaults.seed, 2), null);
    assert.notEqual(glitchState(reveal.frame - 1, glitchHitDefaults.hits, glitchHitDefaults.seed, 2), null);
  });
});

describe("scatter plan", () => {
  const origin = { x: 0, y: 0 };
  it("flies farther the nearer a letter is to the point, within 2.5 em of impulse", () => {
    const near = scatterGlyph("s", 0, { x: 0.3, y: 0 }, origin, 3, "burst");
    const far = scatterGlyph("s", 0, { x: 3, y: 0 }, origin, 3, "burst");
    const impulse = (g: { dx: number; dy: number }, c: { x: number; y: number }) =>
      Math.hypot(g.dx - c.x * SCATTER.expand, g.dy - c.y * SCATTER.expand);
    assert.ok(impulse(near, { x: 0.3, y: 0 }) > impulse(far, { x: 3, y: 0 }));
    for (let i = 0; i < 40; i++) {
      const c = { x: (i % 8) - 4, y: (i % 3) - 1 };
      const g = scatterGlyph("seed", i, c, origin, 4, "burst");
      assert.ok(impulse(g, c) <= SCATTER.reachEm + 0.3 + 1e-9);
    }
  });

  it("is exactly at rest before the burst and from the land frame on", () => {
    for (const mode of ["burst", "breath"] as const) {
      const land = scatterLandFrame(0, mode);
      for (let i = 0; i < 12; i++) {
        const g = scatterGlyph("seed", i, { x: i - 6, y: 0 }, origin, 6, mode);
        assert.deepEqual(scatterPose(g, 0, mode), { x: 0, y: 0, rot: 0, scale: 1 });
        for (let f = land; f < land + 25; f++) assert.deepEqual(scatterPose(g, f, mode), { x: 0, y: 0, rot: 0, scale: 1 });
        const before = scatterPose(g, land - 1, mode);
        assert.ok(Math.hypot(before.x, before.y) < 0.02, `${mode} ${i} residual ${before.x},${before.y}`);
      }
    }
  });

  it("breath moves much less than burst", () => {
    const b = scatterGlyph("seed", 2, { x: 2, y: 0 }, origin, 3, "breath");
    const x = scatterGlyph("seed", 2, { x: 2, y: 0 }, origin, 3, "burst");
    assert.ok(Math.hypot(b.dx, b.dy) < Math.hypot(x.dx, x.dy));
  });

  it("seeds the point inside the block and holds 20+ frames after the land", () => {
    const p = burstPoint("abc");
    assert.ok(p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1);
    assert.ok(scatterReturnFrames(scatterReturnDefaults) - scatterReturnLand(scatterReturnDefaults) >= 20);
    const cues = scatterReturnCues(scatterReturnDefaults);
    assert.deepEqual(
      cues.map((c) => c.kind),
      ["hit", "land"],
    );
  });
});

describe("slice plan", () => {
  it("draws the cut line in six frames", () => {
    const s = sliceSchedule(10, 14, true);
    assert.equal(s.hit - s.cut, SLICE.drawFrames);
    assert.equal(lineDrawn(9, s), 0);
    assert.ok(lineDrawn(10, s) > 0 && lineDrawn(14, s) < 1);
    assert.equal(lineDrawn(s.hit, s), 1);
  });

  it("splits the box into two polygons that meet on the cut", () => {
    const cut = cutPolygons({ x0: 0, x1: 4, y0: 0, y1: 2 }, { x: 2, y: 1 }, -12);
    assert.ok(cut.right.y < cut.left.y, "negative angle rises to the right");
    assert.deepEqual(cut.top.slice(2), [cut.right, cut.left]);
    assert.deepEqual(cut.bottom.slice(0, 2), [cut.left, cut.right]);
  });

  it("the piece slides downhill, falls and fades out", () => {
    const early = fallPose(4, -12);
    assert.ok(early.x < 0 && early.y > 0);
    const late = fallPose(SLICE.fallFrames, -12);
    assert.ok(late.y > 2);
    assert.equal(late.opacity, 0);
  });

  it("rebuild lands exactly at rest; no rebuild stays gone", () => {
    const s = sliceSchedule(10, 14, true);
    assert.deepEqual(risePose(SLICE.riseFrames), { x: 0, y: 0, rot: 0, opacity: 1 });
    assert.equal(seamFlash(s.land!, s), 1);
    assert.equal(seamFlash(s.land! + SLICE.flashFrames, s), 0);
    const gone = sliceSchedule(10, 14, false);
    assert.equal(gone.land, null);
    assert.equal(gone.rise, null);
    assert.equal(sliceFallFrames({ ...sliceFallDefaults, rebuild: false }) - gone.settled, sliceFallDefaults.holdFrames);
  });

  it("cues the cut as hero and the snap as land", () => {
    const cues = sliceFallCues(sliceFallDefaults);
    assert.equal(cues.find((c) => c.weight === "hero")!.kind, "hit");
    assert.ok(cues.some((c) => c.kind === "land"));
    assert.ok(!sliceFallCues({ ...sliceFallDefaults, rebuild: false }).some((c) => c.kind === "land"));
  });
});

describe("elastic plan", () => {
  const s = elasticSchedule(8, 14);
  it("pulls to full tension at the release and wobbles under 1 % by the land", () => {
    assert.equal(tensionAt(8, s), 0);
    assert.equal(tensionAt(s.release, s), 1);
    assert.ok(Math.abs(releaseCurve(s.land - s.release)) < ELASTIC.still);
    for (let f = s.land; f < s.land + 30; f++) assert.equal(tensionAt(f, s), 0);
  });

  it("compresses past rest clearly once, then only faintly", () => {
    const after = Array.from({ length: s.land - s.release }, (_, i) => releaseCurve(i));
    const lows = after.filter((v, i) => v < 0 && (i === 0 || after[i - 1]! >= v) && (after[i + 1] ?? 0) >= v);
    assert.ok(Math.min(...after) < -0.2, "one clear compression");
    assert.ok(lows.filter((v) => v < -0.15).length === 1);
  });

  it("stretches the grabbed end most, up to 1.6, and keeps the anchor in place", () => {
    const widths = [0.6, 0.6, 0.6, 0.6, 0.6];
    const line = stretchLine(widths, 1);
    assert.equal(line[0]!.offset, 0);
    for (let i = 1; i < line.length; i++) {
      assert.ok(line[i]!.scaleAlong >= line[i - 1]!.scaleAlong);
      assert.ok(line[i]!.offset > line[i - 1]!.offset);
    }
    assert.ok(Math.max(...line.map((l) => l.scaleAlong)) <= ELASTIC.maxScale);
    assert.ok(line.at(-1)!.scaleAcross < 1);
    assert.ok(fullReach(widths) > 0);
    const rest = stretchLine(widths, 0);
    assert.ok(rest.every((l) => l.offset === 0 && l.scaleAlong === 1 && l.scaleAcross === 1));
  });

  it("holds 20+ still frames and cues the release as hero", () => {
    assert.ok(elasticStretchFrames(elasticStretchDefaults) - elasticStretchLand(elasticStretchDefaults) >= 20);
    const hero = elasticStretchCues(elasticStretchDefaults).find((c) => c.weight === "hero")!;
    assert.equal(hero.frame, elasticSchedule(8, 14).release);
  });
});

describe("ripple plan", () => {
  const drops = dropPoints([6, 34], "ripple", { c0: 0, c1: 12, r0: 0, r1: 1 });
  it("seeds drops inside the block", () => {
    for (const d of drops) assert.ok(d.x >= 0 && d.x <= 12 && d.y >= 0 && d.y <= 1);
  });

  it("a cell steps through the ramp as a crest passes and returns to its own glyph", () => {
    const d = drops[0]!;
    const col = Math.round(d.x) + 4;
    const row = Math.round(d.y);
    const seen = Array.from({ length: 30 }, (_, i) =>
      rampGlyph(cellStrength([d], col, row, d.frame + i, 1, 2, RIPPLE.reach), "A"),
    );
    assert.ok(seen.some((g) => g !== "A"), "the crest changes the glyph");
    assert.equal(seen.at(-1), "A");
    assert.equal(rampGlyph(0, "A"), "A");
    assert.equal(rampGlyph(1, "A"), RIPPLE.ramp.at(-1));
  });

  it("is calm everywhere from the calm frame on", () => {
    const calm = calmFrame(drops, 3, Number.POSITIVE_INFINITY, RIPPLE.reach);
    for (let f = calm; f < calm + 10; f++)
      for (let col = -10; col < 24; col++)
        for (let row = -6; row < 8; row++)
          assert.ok(cellStrength(drops, col, row, f, 3, 2, RIPPLE.reach) < RIPPLE.threshold);
  });

  it("holds 20+ calm frames and cues a hit per drop", () => {
    assert.ok(glyphRippleFrames(glyphRippleDefaults) - glyphRippleCalm(glyphRippleDefaults) >= 20);
    const cues = glyphRippleCues(glyphRippleDefaults);
    assert.equal(cues.filter((c) => c.kind === "hit").length, glyphRippleDefaults.drops.length);
    assert.equal(cues.at(-1)!.kind, "reveal");
  });
});

describe("review fixes: slice end state and ripple calm hold", () => {
  it("without a rebuild only the clipped top piece remains after the lower piece is gone", () => {
    const s = sliceSchedule(10, 12, false);
    for (let f = 0; f < s.hit; f++) assert.equal(sliceWhole(f, s), true, `frame ${f}`);
    for (let f = s.hit; f < s.settled + 60; f++) assert.equal(sliceWhole(f, s), false, `frame ${f}`);
    const r = sliceSchedule(10, 12, true);
    assert.equal(sliceWhole(r.settled - 1, r), false);
    assert.equal(sliceWhole(r.settled, r), true);
  });

  it("after the calm frame no cell lifts, tints or brightens: the hold is still", () => {
    const p = glyphRippleDefaults;
    const calm = glyphRippleCalm(p);
    const drops = dropPoints(
      [...p.drops].sort((a, b) => a - b),
      p.seed,
      { c0: 0, c1: 12, r0: 0, r1: 1 },
    );
    let rawAfterCalm = 0;
    for (let frame = calm; frame < calm + p.holdFrames; frame++)
      for (let row = -12; row <= 14; row++)
        for (let col = -24; col <= 36; col++) {
          const strength = cellStrength(drops, col, row, frame, p.rings, 2, RIPPLE.reach);
          rawAfterCalm = Math.max(rawAfterCalm, strength);
          assert.equal(rippleEffect(strength), 0, `frame ${frame} cell ${col},${row}`);
        }
    // The raw strength is not yet zero there: lift and tint must not follow it directly.
    assert.ok(rawAfterCalm > 0.001 && rawAfterCalm < RIPPLE.threshold, `${rawAfterCalm}`);
    assert.equal(rippleEffect(1), 1);
    assert.ok(rippleEffect(RIPPLE.threshold + 0.01) > 0);
  });
});
