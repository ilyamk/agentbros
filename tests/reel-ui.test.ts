import { test } from "node:test";
import assert from "node:assert/strict";
import { items } from "../src/motion/library/reel/ui";
import { captionSafeZone } from "../src/lib/captions/readability";
import { BeatKindSchema } from "../src/types/fx-plan";
import {
  TOGGLE_HIT,
  iosTogglesBox,
  iosTogglesCues,
  iosTogglesDefaults,
  iosTogglesFlips,
  iosTogglesFrames,
  iosTogglesSchema,
  iosTogglesState,
} from "../src/motion/library/reel/ui/IosToggles";
import {
  IMESSAGE_HIT,
  iMessageCues,
  iMessageDefaults,
  iMessageFrames,
  iMessageSchema,
  iMessageSends,
  iMessageState,
} from "../src/motion/library/reel/ui/IMessage";
import {
  iosWidgetsCues,
  iosWidgetsDefaults,
  iosWidgetsFrames,
  iosWidgetsLand,
  iosWidgetsSchema,
  iosWidgetsState,
} from "../src/motion/library/reel/ui/IosWidgets";
import {
  checkPillsCues,
  checkPillsDefaults,
  checkPillsFrames,
  checkPillsSchema,
  checkPillsState,
  checkPillsTicks,
} from "../src/motion/library/reel/ui/CheckPills";
import {
  tierListCues,
  tierListDefaults,
  tierListDrops,
  tierListFrames,
  tierListHitOffset,
  tierListSchema,
  tierListState,
} from "../src/motion/library/reel/ui/TierList";
import { itemTicks, mixHex } from "../src/motion/library/reel/ui/kit";

type Box = { x: number; y: number; w: number; h: number };
const zone = captionSafeZone("vertical", "organic");
const assertInSafeZone = (id: string, box: Box) => {
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= 1 && box.y + box.h <= 1, `${id} box inside the frame`);
  assert.ok(
    box.x * 1080 >= zone.left - 0.5 && (box.x + box.w) * 1080 <= zone.right + 0.5,
    `${id} box clear of the side UI`,
  );
  assert.ok(box.y * 1920 >= zone.top && (box.y + box.h) * 1920 <= zone.bottom, `${id} box clear of the top/bottom UI`);
};
const heroOf = (cues: { frame: number; weight?: string }[]) => {
  const heroes = cues.filter((cue) => cue.weight === "hero");
  assert.equal(heroes.length, 1, "exactly one hero cue");
  return heroes[0]!.frame;
};

const REPLICAS = ["ui-imessage", "ui-ios-toggles", "ui-ios-widgets"];

test("every family F block is registered with navigation metadata", () => {
  const ids = items.map((item) => item.id).sort();
  assert.deepEqual(ids, ["ui-check-pills", "ui-imessage", "ui-ios-toggles", "ui-ios-widgets", "ui-tier-list"]);
  for (const item of items) {
    assert.equal(item.category, "ui");
    assert.equal(item.overlay?.family, "ui", item.id);
    assert.equal(item.overlay?.class, "major", item.id);
    assert.ok(item.overlay?.beats?.length, item.id);
    for (const beat of item.overlay!.beats!) assert.ok(BeatKindSchema.safeParse(beat).success, `${item.id}: ${beat}`);
    const [lo, hi] = item.overlay!.intensity!;
    assert.ok(lo >= 1 && hi <= 5 && lo <= hi, item.id);
    const show = item.overlay!.showcase!;
    assert.ok(show.atSec! >= 1 && show.atSec! <= 8, item.id);
    assert.ok(show.durationSec! * 30 >= item.durationInFrames - 0.5, `${item.id} showcase covers the hold`);
    assert.deepEqual(item.overlay!.anchorProps, { x: "anchorX", y: "anchorY" });
    assert.equal(item.durationForProps?.(item.defaultProps), item.durationInFrames, item.id);
    assert.equal((item.defaultProps as { ground?: string }).ground !== undefined, true, `${item.id} has a ground`);
    assert.ok(item.overlayBox, item.id);
    assertInSafeZone(item.id, item.overlayBox!(item.defaultProps));
    assertInSafeZone(`${item.id} showcase`, item.overlayBox!({ ...item.defaultProps, ...show.props }));
    assert.ok(item.cues?.(item.defaultProps).length, item.id);
    if (REPLICAS.includes(item.id)) {
      assert.equal(item.overlay!.ui, "dated-replica", `${item.id} is a dated replica`);
      assert.match(item.description, /2026-12-05/, `${item.id} names its reference date`);
    } else assert.equal(item.overlay!.ui, undefined, `${item.id} is generic`);
    if (item.id !== "ui-ios-widgets") assert.equal(item.overlay!.ticks, "tickFrames", item.id);
  }
});

test("itemTicks: plan ticks win, missing items follow the gap, nothing before the floor", () => {
  assert.deepEqual(itemTicks(3, { firstAt: 10, gap: 5 }), [10, 15, 20]);
  assert.deepEqual(itemTicks(3, { tickFrames: [30, 50], firstAt: 10, gap: 5 }), [30, 50, 55]);
  assert.deepEqual(itemTicks(2, { tickFrames: [0, 40], firstAt: 10, gap: 5 }, 7), [7, 40]);
  assert.equal(mixHex("#000000", "#ffffff", 0.5), "rgb(128,128,128)");
});

test("ui-ios-toggles: switches start off, flip on their ticks, the first flip is the hero", () => {
  const p = iosTogglesDefaults;
  assert.deepEqual(iosTogglesSchema.parse({}), p);
  const first = iosTogglesState(0, p);
  assert.equal(first.opacity, 0);
  for (const f of first.flips) assert.equal(f, 0);
  const flips = iosTogglesFlips(p);
  assert.equal(heroOf(iosTogglesCues(p)), flips[0]! + TOGGLE_HIT);
  assert.ok(iosTogglesState(flips[0]! + TOGGLE_HIT, p).flips[0]! >= 0.5, "first switch reads as on at the hero cue");
  assert.equal(iosTogglesState(flips[1]! - 1, p).flips[1], 0, "the second waits for its tick");
  const ticked = iosTogglesSchema.parse({ tickFrames: [20, 44, 70, 90] });
  assert.deepEqual(iosTogglesFlips(ticked), [20, 44, 70, 90]);
  assert.equal(iosTogglesFrames(ticked), 90 + ticked.flipFrames + ticked.holdFrames + ticked.exitFrames);
  const end = iosTogglesFrames(p) - 1;
  assert.ok(iosTogglesState(end, p).opacity < 0.3, "exits");
  const held = iosTogglesState(end - p.exitFrames - 1, p);
  for (const f of held.flips) assert.equal(f, 1, "all on through the hold");
  assert.deepEqual(iosTogglesState(33, p), iosTogglesState(33, p));
  const box = iosTogglesBox(p);
  assert.ok(Math.abs(box.w - (402 * p.ptScale) / 1080) < 1e-9, "the page keeps the 402 pt screen width");
});

test("ui-imessage: bubbles send on their ticks, Delivered after the last, the first send is the hero", () => {
  const p = iMessageDefaults;
  assert.deepEqual(iMessageSchema.parse({}), p);
  const first = iMessageState(0, p);
  assert.equal(first.opacity, 0);
  for (const b of first.bubbles) assert.equal(b.opacity, 0);
  assert.equal(first.receipt, 0);
  const sends = iMessageSends(p);
  assert.equal(heroOf(iMessageCues(p)), sends[0]! + IMESSAGE_HIT);
  assert.ok(iMessageState(sends[0]! + IMESSAGE_HIT, p).bubbles[0]!.pop >= 0.95, "first bubble full size at the hero");
  assert.ok(iMessageState(6, p).bubbles[0]!.opacity >= 1, "the first bubble reads in the first 6 frames");
  assert.equal(iMessageState(sends[2]! - 1, p).bubbles[2]!.opacity, 0, "the last waits for its tick");
  assert.equal(iMessageState(sends[2]! + p.popFrames - 1, p).receipt, 0, "Delivered waits for the last bubble");
  const end = iMessageFrames(p) - 1;
  assert.equal(iMessageState(end - p.exitFrames - 1, p).receipt, 1);
  assert.ok(iMessageState(end, p).opacity < 0.3, "exits");
  assert.deepEqual(iMessageState(29, p), iMessageState(29, p));
  const quiet = iMessageSchema.parse({ receipt: "" });
  assert.equal(iMessageFrames(quiet), iMessageFrames(p) - 5);
});

test("ui-ios-widgets: pops in, the ring and number land together on the hero cue", () => {
  const p = iosWidgetsDefaults;
  assert.deepEqual(iosWidgetsSchema.parse({}), p);
  const first = iosWidgetsState(0, p);
  assert.equal(first.medium.opacity, 0);
  assert.equal(first.shown[0], 0);
  const land = iosWidgetsLand(p);
  assert.equal(heroOf(iosWidgetsCues(p)), land);
  const landed = iosWidgetsState(land, p);
  assert.equal(landed.fill, 1);
  assert.equal(landed.shown[0], p.rings[0]);
  assert.equal(landed.shown[1], null);
  assert.ok(iosWidgetsState(land - 6, p).shown[0]! < p.rings[0]!);
  for (let f = land; f < land + 20; f++) assert.equal(iosWidgetsState(f, p).shown[0], p.rings[0]);
  assert.ok(iosWidgetsState(iosWidgetsFrames(p) - 1, p).medium.opacity < 0.3, "exits");
  assert.deepEqual(iosWidgetsState(17, p), iosWidgetsState(17, p));
  const withCal = iosWidgetsSchema.parse({ calendar: {} });
  assert.equal(iosWidgetsCues(withCal).length, iosWidgetsCues(p).length + 1);
  const tall = items.find((i) => i.id === "ui-ios-widgets")!.overlayBox!(withCal);
  assert.ok(tall.h > items.find((i) => i.id === "ui-ios-widgets")!.overlayBox!(p).h);
});

test("ui-check-pills: pills slide in before their word and tick on it", () => {
  const p = checkPillsDefaults;
  assert.deepEqual(checkPillsSchema.parse({}), p);
  const ticks = checkPillsTicks(p);
  const first = checkPillsState(0, p);
  assert.equal(first.opacity, 1);
  assert.equal(first.pills[0], 0, "the first pill starts off screen");
  assert.ok(checkPillsState(ticks[0]!, p).pills[0]! > 0.5, "visible on its word");
  const hero = heroOf(checkPillsCues(p));
  assert.equal(checkPillsState(hero, p).sweeps[0], 360, "circle full at the hero cue");
  assert.equal(checkPillsState(ticks[1]! - p.leadFrames, p).pills[1], 0, "the second waits");
  const ticked = checkPillsSchema.parse({ tickFrames: [12, 40, 66] });
  assert.deepEqual(checkPillsTicks(ticked), [12, 40, 66]);
  assert.ok(checkPillsState(checkPillsFrames(p) - 1, p).opacity < 0.3, "exits");
  assert.deepEqual(checkPillsState(25, p), checkPillsState(25, p));
  const right = checkPillsSchema.parse({ side: "right", anchorX: 930 });
  const box = items.find((i) => i.id === "ui-check-pills")!.overlayBox!(right);
  assert.ok(Math.abs((box.x + box.w) * 1080 - 930) < 1e-6, "right-side stack ends at its anchor");
});

test("ui-tier-list: chips drop on their ticks into their rows, the first landing is the hero", () => {
  const p = tierListDefaults;
  assert.deepEqual(tierListSchema.parse({}), p);
  const first = tierListState(0, p);
  assert.equal(first.opacity, 0);
  for (const c of first.chips) assert.equal(c.opacity, 0);
  const drops = tierListDrops(p);
  const hit = tierListHitOffset(p.dropFrames);
  assert.ok(hit > 0 && hit <= p.dropFrames);
  assert.equal(heroOf(tierListCues(p)), drops[0]! + hit);
  assert.ok(tierListState(drops[0]! + hit, p).chips[0]!.fall >= 1, "chip in its row at the hero");
  assert.ok(tierListState(drops[0]! + hit - 1, p).chips[0]!.fall < 1, "and not before");
  const held = tierListState(tierListFrames(p) - p.exitFrames - 1, p);
  for (const c of held.chips) {
    assert.equal(c.fall, 1);
    assert.equal(c.tilt, 0, "tilt settles");
  }
  assert.ok(tierListState(tierListFrames(p) - 1, p).opacity < 0.3, "exits");
  assert.deepEqual(tierListState(31, p), tierListState(31, p));
});
