import test from "node:test";
import assert from "node:assert/strict";
import { items } from "../src/motion/library/reel/behind-arrays";
import { MAX_ITEMS, arcPoses, headOf } from "../src/motion/library/reel/behind-arrays/array-plan";
import {
  behindCarouselDefaults,
  behindCarouselRest,
  behindCarouselSchema,
  behindCarouselState,
  behindCarouselStopAt,
} from "../src/motion/library/reel/behind-arrays/Carousel";
import {
  behindFanBuildDefaults,
  behindFanBuildFrames,
  behindFanBuildLands,
  behindFanBuildSchema,
  behindFanBuildState,
} from "../src/motion/library/reel/behind-arrays/FanBuild";
import {
  behindLineupDefaults,
  behindLineupPickAt,
  behindLineupRest,
  behindLineupSchema,
  behindLineupSides,
  behindLineupState,
} from "../src/motion/library/reel/behind-arrays/Lineup";
import {
  behindOrbitDefaults,
  behindOrbitFormedAt,
  behindOrbitSchema,
  behindOrbitState,
} from "../src/motion/library/reel/behind-arrays/Orbit";
import {
  behindPhoneFanDefaults,
  behindPhoneFanOpenAt,
  behindPhoneFanSchema,
  behindPhoneFanState,
} from "../src/motion/library/reel/behind-arrays/PhoneFan";
import {
  behindProfileWallDefaults,
  behindProfileWallFullAt,
  behindProfileWallGrid,
  behindProfileWallSchema,
  behindProfileWallState,
} from "../src/motion/library/reel/behind-arrays/ProfileWall";
import { captionSafeZone } from "../src/lib/captions/readability";
import { BeatKindSchema } from "../src/types/fx-plan";
import type { LibraryItem } from "../src/motion/library/types";

const IDS = [
  "behind-orbit",
  "behind-carousel",
  "behind-fan-build",
  "behind-profile-wall",
  "behind-phone-fan",
  "behind-lineup",
];
const byId = new Map(items.map((item) => [item.id, item as LibraryItem]));
const block = (id: string) => {
  const item = byId.get(id);
  assert.ok(item, `${id} is registered`);
  return item;
};
const durationOf = (item: LibraryItem, props = item.defaultProps) => item.durationForProps!(props);
const heroOf = (id: string, props?: Record<string, unknown>) => {
  const item = block(id);
  const heroes = item.cues!(props ?? item.defaultProps).filter((cue) => cue.weight === "hero");
  assert.equal(heroes.length, 1, `${id}: one hero cue`);
  return heroes[0]!.frame;
};

/** Every block's state as a list of items with x, y, opacity, scale (the shapes differ only in extra fields). */
type Pose = { x: number; y: number; opacity: number; scale: number };
const STATES: Record<string, (frame: number, props: never) => Pose[]> = {
  "behind-orbit": behindOrbitState,
  "behind-carousel": behindCarouselState,
  "behind-fan-build": behindFanBuildState,
  "behind-profile-wall": behindProfileWallState,
  "behind-phone-fan": behindPhoneFanState,
  "behind-lineup": behindLineupState,
};
const stateOf = (id: string, frame: number, props?: Record<string, unknown>) =>
  STATES[id]!(frame, (props ?? block(id).defaultProps) as never);

const SAFE = captionSafeZone("vertical", "organic");
const insideSafeZone = (box: { x: number; y: number; w: number; h: number }) =>
  box.x >= 0 &&
  box.y >= 0 &&
  box.x + box.w <= 1 &&
  box.y + box.h <= 1 &&
  box.x * 1080 >= SAFE.left - 1e-6 &&
  (box.x + box.w) * 1080 <= SAFE.right + 1e-6 &&
  box.y * 1920 >= SAFE.top - 1e-6 &&
  (box.y + box.h) * 1920 <= SAFE.bottom + 1e-6;

test("the family registers its six blocks as behind-subject scenes with family, beats, intensity and a showcase", () => {
  assert.deepEqual(items.map((item) => item.id).sort(), [...IDS].sort());
  for (const item of items) {
    const overlay = item.overlay!;
    assert.equal(item.category, "scenes", item.id);
    assert.equal(overlay.family, "behind-arrays", item.id);
    assert.deepEqual(overlay.layers, ["behind-subject"], item.id);
    assert.equal(overlay.needsSubject, true, item.id);
    assert.deepEqual(
      overlay.anchorProps,
      { x: "anchorX", y: "anchorY", scale: "faceWidth", headRise: "headRise" },
      item.id,
    );
    assert.ok(item.schema.safeParse({ ...item.defaultProps, headRise: 300 }).success, `${item.id}: headRise`);
    assert.ok(item.overlayBox, `${item.id}: overlayBox`);
    assert.ok(overlay.beats?.length, `${item.id}: beats`);
    for (const beat of overlay.beats!) assert.ok(BeatKindSchema.options.includes(beat as never), `${item.id}: ${beat}`);
    const [low, high] = overlay.intensity!;
    assert.ok(low >= 1 && high <= 5 && low <= high, `${item.id}: intensity`);
    assert.ok(!overlay.avoidWith?.includes(item.id), `${item.id} does not avoid itself`);
    const show = overlay.showcase!;
    assert.ok(show.atSec! >= 1 && show.atSec! <= 8, `${item.id}: showcase second`);
    const shown = item.schema.parse({ ...item.defaultProps, ...show.props });
    assert.ok(
      Math.abs(show.durationSec! * 30 - durationOf(item, shown)) < 1,
      `${item.id}: showcase runs the whole block`,
    );
    assert.equal(show.anchor, "face", `${item.id}: showcase anchor`);
    assert.ok(
      item.inspiredBy?.some((line) => line.includes("idea only, no code")),
      `${item.id}: credit`,
    );
    heroOf(item.id);
    assert.ok("ground" in item.defaultProps, `${item.id}: a ground prop the showcase clears`);
  }
  assert.equal(block("behind-fan-build").overlay!.ticks, "ticks");
  assert.equal(block("behind-lineup").overlay!.ticks, "ticks");
});

test("defaults parse, the duration follows the props, and an array holds at most eight items", () => {
  const nine = Array.from({ length: 9 }, (_, index) => ({ label: `Item ${index}`, icon: "star", color: "#4f8cff" }));
  for (const item of items) {
    assert.deepEqual(item.schema.parse({}), item.defaultProps, item.id);
    assert.equal(durationOf(item), item.durationInFrames, item.id);
    const props = item.defaultProps as { items?: unknown[]; featured?: unknown[]; screens?: unknown[] };
    const list = props.items ?? props.featured ?? props.screens;
    assert.ok(list && list.length <= MAX_ITEMS, `${item.id}: at most eight items`);
    if (props.items) assert.equal(item.schema.safeParse({ items: nine }).success, false, `${item.id}: nine refused`);
  }
  assert.equal(behindProfileWallSchema.safeParse({ featured: Array(9).fill("AB") }).success, false);
  assert.equal(behindPhoneFanSchema.safeParse({ screens: Array(6).fill("#fff") }).success, false);
  assert.ok(behindOrbitDefaults.items.length >= 5 && behindOrbitDefaults.items.length <= 8);
});

test("first frame: every item is entering (hidden or nearly); last frame: every item has gone", () => {
  for (const id of IDS) {
    const first = stateOf(id, 0);
    assert.ok(
      first.every((pose) => pose.opacity <= 0.5),
      `${id}: first frame`,
    );
    const last = stateOf(id, durationOf(block(id)) - 1);
    assert.ok(
      last.every((pose) => pose.opacity < 0.02),
      `${id}: last frame gone`,
    );
  }
});

test("the hero cue sits on the frame the array completes", () => {
  assert.equal(heroOf("behind-orbit"), behindOrbitFormedAt(behindOrbitDefaults));
  assert.ok(behindOrbitState(heroOf("behind-orbit"), behindOrbitDefaults).every((tile) => tile.opacity > 0.5));

  const stop = heroOf("behind-carousel");
  assert.equal(stop, behindCarouselStopAt(behindCarouselDefaults));
  const rest = behindCarouselRest(behindCarouselDefaults);
  const chosen = behindCarouselState(stop, behindCarouselDefaults)[behindCarouselDefaults.chosen]!;
  assert.ok(Math.abs(chosen.x - rest.x) < 0.5, "the chosen tile stops at its place");
  assert.ok(
    // Early in the slide (the settle curve passes its rest once mid-slide, so sample before that).
    Math.abs(behindCarouselState(stop - 15, behindCarouselDefaults)[behindCarouselDefaults.chosen]!.x - rest.x) > 1,
  );

  const lands = behindFanBuildLands(behindFanBuildDefaults);
  assert.equal(heroOf("behind-fan-build"), lands[0]);
  const cues = block("behind-fan-build").cues!(behindFanBuildDefaults);
  assert.deepEqual(
    cues.map((cue) => cue.frame),
    lands,
    "one cue per card landing",
  );

  assert.equal(heroOf("behind-profile-wall"), behindProfileWallFullAt(behindProfileWallDefaults));
  assert.ok(
    behindProfileWallState(heroOf("behind-profile-wall"), behindProfileWallDefaults).every((a) => a.opacity > 0.9),
  );

  assert.equal(heroOf("behind-phone-fan"), behindPhoneFanOpenAt(behindPhoneFanDefaults));
  assert.equal(heroOf("behind-lineup"), behindLineupPickAt(behindLineupDefaults));
  const picked = behindLineupState(behindLineupPickAt(behindLineupDefaults), behindLineupDefaults);
  const pick = picked[behindLineupDefaults.chosen]!;
  assert.equal(pick.lift, 1);
  assert.ok(
    picked.every((card) => card.index === pick.index || card.y > pick.y),
    "the chosen card stands highest",
  );
});

test("fan-build and line-up follow the plan's ticks, one item per frame", () => {
  const p = behindFanBuildSchema.parse({ ticks: [12, 30, 30, 55] });
  const lands = behindFanBuildLands(p);
  assert.deepEqual(lands.slice(0, 4), [12, 30, 32, 55]);
  assert.equal(lands[4], 55 + p.gapFrames);
  assert.equal(new Set(lands).size, lands.length, "no two cards land together");
  assert.equal(behindFanBuildFrames(p), block("behind-fan-build").durationForProps!(p));
  // A card is still travelling one frame before its tick and has arrived on it.
  const before = behindFanBuildState(29, p)[1]!;
  const on = behindFanBuildState(30, p)[1]!;
  assert.equal(on.scale, 1);
  assert.notEqual(before.scale, 1);
  const line = behindLineupSchema.parse({ ticks: [10, 20, 30, 40] });
  assert.ok(block("behind-lineup").cues!(line).some((cue) => cue.frame === 40));
});

test("the box at rest lies inside the frame and the organic safe zone, also for a big or off-centre face", () => {
  for (const item of items) {
    assert.ok(insideSafeZone(item.overlayBox!(item.defaultProps)), item.id);
    for (const face of [
      { anchorX: 260, anchorY: 560, faceWidth: 620 },
      { anchorX: 820, anchorY: 900, faceWidth: 300 },
    ])
      assert.ok(insideSafeZone(item.overlayBox!(item.schema.parse({ ...face }))), `${item.id} ${JSON.stringify(face)}`);
  }
});

test("the head occludes: items cross behind the head during the block, at the showcase's middle frame too", () => {
  for (const id of IDS) {
    const item = block(id);
    const props = item.schema.parse({ ...item.defaultProps, ...item.overlay!.showcase!.props }) as {
      anchorX: number;
      anchorY: number;
      faceWidth: number;
      tileWidth?: number;
      phoneWidth?: number;
    };
    const head = { x: props.anchorX, y: props.anchorY, w: props.faceWidth };
    // Behind the head means the item's box reaches behind the hair, not only its centre: a fan split around a crowded
    // crown tucks its nearest items' inner halves there.
    const reach = head.w * 0.55 + (props.tileWidth ?? props.phoneWidth ?? 0) * 0.25;
    const behindHead = (pose: Pose) =>
      pose.opacity > 0.2 &&
      Math.abs(pose.x - head.x) < reach &&
      pose.y > head.y - head.w * 1.2 &&
      pose.y < head.y + head.w * 1.3;
    const total = durationOf(item, props as never);
    const middle = Math.round(total / 2);
    if (id === "behind-lineup" && behindLineupSides(props as never)) {
      // Two stacks beside a close-up head: they rise from below the chin (behind the shoulders) and stand clear of it.
      const rising = stateOf(id, 1, props);
      assert.ok(
        rising.some((pose) => pose.opacity > 0.2 && pose.y > head.y + head.w * 0.6),
        `${id}: rises from below the chin`,
      );
      assert.ok(
        stateOf(id, middle, props).every((pose) => Math.abs(pose.x - head.x) > head.w * 0.55),
        `${id}: beside the head`,
      );
      continue;
    }
    assert.ok(stateOf(id, middle, props).some(behindHead), `${id}: something behind the head at the middle frame`);
  }
});

test("motion is staggered: items never all move in lockstep, and far orbit tiles are smaller and dimmer", () => {
  for (const id of IDS) {
    const total = durationOf(block(id));
    let staggered = false;
    for (let frame = 1; frame < total && !staggered; frame++) {
      const now = stateOf(id, frame);
      const before = stateOf(id, frame - 1);
      const moves = now.map(
        (pose, index) =>
          Math.hypot(pose.x - before[index]!.x, pose.y - before[index]!.y) +
          50 * (Math.abs(pose.opacity - before[index]!.opacity) + Math.abs(pose.scale - before[index]!.scale)),
      );
      if (Math.max(...moves) - Math.min(...moves) > 0.5) staggered = true;
    }
    assert.ok(staggered, `${id}: staggered`);
  }
  const rest = behindOrbitState(behindOrbitFormedAt(behindOrbitDefaults) + 10, behindOrbitDefaults).sort(
    (a, b) => a.z - b.z,
  );
  assert.ok(rest[0]!.scale < rest.at(-1)!.scale && rest[0]!.opacity < rest.at(-1)!.opacity);
});

test("the profile wall fills the safe zone in rows and pulses outward from the head", () => {
  const grid = behindProfileWallGrid(behindProfileWallDefaults);
  assert.ok(grid.cells.length >= 24);
  const full = behindProfileWallFullAt(behindProfileWallDefaults);
  const pulses = Array.from({ length: 30 }, (_, k) => behindProfileWallState(full + k, behindProfileWallDefaults));
  assert.ok(
    pulses.some((frame) => frame.some((avatar) => avatar.pulse > 0.5)),
    "a wave passes",
  );
});

test("phone screens take a tint or a real screenshot; a bled wall keeps its initials and box inside the safe zone", () => {
  const p = behindPhoneFanSchema.parse({
    screens: ["#4f8cff", { tint: "#fff", src: "projects/x/shot.png" }, { src: "projects/x/b.png" }],
  });
  assert.equal(p.screens.length, 3);
  assert.deepEqual(p.screens[2], { tint: "#1d1e22", src: "projects/x/b.png" });
  const grid = behindProfileWallGrid(behindProfileWallDefaults);
  assert.ok(Math.min(...grid.cells.map((c) => c.x)) - grid.size / 2 < 0, "the wall runs past the left edge");
  assert.ok(Math.max(...grid.cells.map((c) => c.x)) + grid.size / 2 > 1080, "and past the right edge");
  assert.ok(insideSafeZone(block("behind-profile-wall").overlayBox!(behindProfileWallDefaults)));
});

test("determinism: two calls give the same state", () => {
  for (const id of IDS) assert.deepEqual(stateOf(id, 23), stateOf(id, 23), id);
});

test("the head's top follows the face engine's rise when the compiler gives it, else the model's 0.8 face heights", () => {
  assert.equal(headOf({ anchorX: 540, anchorY: 700, faceWidth: 400 }).top, 700 - 400 * 1.2 * 0.8);
  assert.equal(headOf({ anchorX: 540, anchorY: 700, faceWidth: 400, headRise: 290 }).top, 410);
});

test("a fan around a crowded crown splits to both sides: none hides whole behind the hair, the nearest tuck in", () => {
  const crowded = arcPoses(5, {
    cx: 540,
    cy: 600,
    radius: 420,
    spread: 120,
    turn: 0.3,
    w: 160,
    h: 180,
    crown: { top: 230, half: 250 },
  });
  assert.ok(
    crowded.every((pose) => Math.abs(pose.x - 540) >= 250 - 1e-6),
    "every centre at or past the hair's edge",
  );
  assert.equal(crowded.filter((pose) => pose.x < 540).length, 3);
  const roomy = arcPoses(5, {
    cx: 540,
    cy: 900,
    radius: 420,
    spread: 120,
    turn: 0.3,
    w: 160,
    h: 180,
    crown: { top: 600, half: 250 },
  });
  assert.equal(roomy[2]!.angle, 0, "with room above the head the middle item stays on top");
});
