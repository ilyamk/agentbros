import test from "node:test";
import assert from "node:assert/strict";
import { behindPopWordBox, behindPopWordSchema } from "../src/motion/library/typography/BehindPopWord";
import {
  endCardLoopBox,
  endCardLoopFrames,
  endCardLoopSchema,
  endCardLoopState,
} from "../src/motion/library/typography/EndCardLoop";
import { hookLineState, hookTextBox, hookTextCues, hookTextSchema } from "../src/motion/library/typography/HookText";
import { lowerThirdBox } from "../src/motion/library/typography/LowerThird";
import { stampCues, stampFrames, stampSchema, stampState } from "../src/motion/library/typography/Stamp";
import { checkFills, uiCheckListBox, uiCheckListSchema } from "../src/motion/library/ui/UiCheckList";

test("hook-text: the first line is on screen at frame 0, later lines pop in after it", () => {
  const p = hookTextSchema.parse({ lines: ["A", "B", "C"], staggerFrames: 4 });
  assert.equal(hookLineState(0, 0, p).opacity, 1);
  assert.equal(hookLineState(0, 1, p).opacity, 0);
  assert.equal(hookLineState(30, 2, p).opacity, 1);
  assert.deepEqual(
    hookTextCues(p).map((cue) => [cue.frame, cue.weight]),
    [
      [0, "hero"],
      [8, "support"],
      [12, "support"],
    ],
  );
  const box = hookTextBox(p);
  assert.ok(Math.abs(box.x + box.w / 2 - 0.5) < 1e-9 && box.h > 0 && box.h < 0.3);
});

test("stamp: thrown in large, lands at full size on its hit cue, shudders, then holds still", () => {
  const p = stampSchema.parse({});
  assert.ok(stampState(0, p).scale > 2);
  assert.ok(Math.abs(stampState(p.slamFrames, p).scale - 1) < 1e-9);
  assert.deepEqual(stampCues(p), [
    { frame: p.slamFrames, kind: "hit", weight: "hero", sfx: "impact", label: "stamp lands" },
  ]);
  assert.notEqual(stampState(p.slamFrames + 1, p).dx, 0);
  const still = stampState(p.slamFrames + 10, p);
  assert.deepEqual([Math.abs(still.dx), Math.abs(still.dy), still.opacity], [0, 0, 1]);
  assert.ok(stampState(stampFrames(p) - 1, p).opacity < 0.5);
});

test("end-card-loop never fades: its last frame is fully on, and the arrow keeps moving", () => {
  const p = endCardLoopSchema.parse({});
  const last = endCardLoopState(endCardLoopFrames(p) - 1, p);
  assert.equal(last.opacity, 1);
  assert.equal(last.rise, 0);
  assert.notEqual(endCardLoopState(p.enterFrames + 6, p).nudge, endCardLoopState(p.enterFrames + 18, p).nudge);
});

test("ui-check-list: word ticks replace the schedule, extra rows follow the last gap; the box follows the props", () => {
  const p = uiCheckListSchema.parse({
    tone: "light",
    accent: "#000",
    heading: "",
    rows: [{ title: "a" }, { title: "b" }, { title: "c" }],
    start: 0,
    checkAt: 10,
    gaps: [9],
    fill: 4,
    pending: "empty",
    arrival: "all",
    ground: "transparent",
  });
  assert.deepEqual(checkFills(p), [10, 19, 28]);
  assert.deepEqual(checkFills({ ...p, tickFrames: [40, 120] }), [40, 120, 129]);
  const big = uiCheckListBox({ ...p, textScale: 1.6, centerX: 540, centerY: 1500, cardWidth: 900 });
  const small = uiCheckListBox(p);
  assert.ok(big.h > small.h * 1.5);
  assert.ok(Math.abs(big.y + big.h / 2 - 1500 / 1920) < 1e-9);
});

test("behind-pop-word's box is its own width; bottom alignment stands the word on its anchor", () => {
  const p = behindPopWordSchema.parse({ text: "ПРИЁМА", widthShare: 0.6, anchorY: 400 });
  assert.ok(Math.abs(behindPopWordBox(p).w - 0.6) < 1e-9);
  const bottom = behindPopWordBox({ ...p, align: "bottom" });
  assert.ok(bottom.y + bottom.h <= 400 / 1920 + 1e-9);
  assert.ok(behindPopWordBox(p).y + behindPopWordBox(p).h > 400 / 1920);
});

test("lower third: a larger scale makes a taller box on its anchored edge", () => {
  const base = {
    name: "N",
    role: "R",
    company: "",
    logo: "",
    look: "bar" as const,
    tone: "dark" as const,
    accent: "#fff",
    align: "left" as const,
    anchor: "top" as const,
    lift: 0,
    scrim: false,
    ground: "transparent",
    inAt: 0,
    outAt: -1,
  };
  const top = lowerThirdBox(base);
  // A vertical reel's safe zone (CAPTION_SAFE_ZONE): from y 220, 140 px in from each side, above y 1520 at the bottom.
  assert.equal(top.y, 220 / 1920);
  assert.deepEqual([top.x * 1080, (top.x + top.w) * 1080], [140, 940]);
  const bottom = lowerThirdBox({ ...base, anchor: "bottom" });
  assert.ok(Math.abs((bottom.y + bottom.h) * 1920 - 1520) < 1e-6);
  assert.ok(lowerThirdBox({ ...base, scale: 1.8 }).h > top.h * 1.7);
});

test("reel sizing: hook lines all on frame 0 with no stagger, a larger end card and check-list text", () => {
  const hook = hookTextSchema.parse({ lines: ["A", "B"], staggerFrames: 0 });
  assert.equal(hookLineState(0, 1, hook).opacity, 1);
  assert.deepEqual(
    hookTextCues(hook).map((cue) => cue.frame),
    [0],
  );
  const card = endCardLoopSchema.parse({});
  assert.ok(endCardLoopBox({ ...card, maxSize: 140 }).h > endCardLoopBox(card).h);
  assert.equal(uiCheckListSchema.shape.titleScale.parse(1.4), 1.4);
});
