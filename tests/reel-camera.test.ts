import test from "node:test";
import assert from "node:assert/strict";
import { combineCameras } from "../src/motion/fx-camera";
import { items } from "../src/motion/library/reel/camera";
import { projectPoint } from "../src/motion/library/reel/camera/camera-cover";
import {
  camDutchTiltAt,
  camDutchTiltDefaults,
  camDutchTiltFrames,
  camDutchTiltSchema,
  dutchTiltAngle,
} from "../src/motion/library/reel/camera/DutchTilt";
import {
  camHeadlineBoxAt,
  camHeadlineBoxDefaults,
  camHeadlineBoxFrames,
  camHeadlineBoxSchema,
  headlineBoxTitleBox,
  headlineBoxTitleDefaults,
  headlineBoxTitleState,
} from "../src/motion/library/reel/camera/HeadlineBox";
import {
  camLockedOnAt,
  camLockedOnDefaults,
  lockedOnBracketsBox,
  lockedOnBracketsCorners,
  lockedOnBracketsDefaults,
  lockedOnBracketsState,
} from "../src/motion/library/reel/camera/LockedOn";
import {
  camRabbitHoleAt,
  camRabbitHoleDefaults,
  camRabbitHoleSchema,
  rabbitHoleTunnelDefaults,
  rabbitHoleTunnelState,
} from "../src/motion/library/reel/camera/RabbitHole";
import {
  camShoulderZoomAt,
  camShoulderZoomDefaults,
  camShoulderZoomSchema,
} from "../src/motion/library/reel/camera/ShoulderZoom";
import { captionSafeZone } from "../src/lib/captions/readability";
import { BeatKindSchema } from "../src/types/fx-plan";
import type { CameraState, LibraryItem } from "../src/motion/library/types";

const IDS = [
  "cam-locked-on",
  "cam-locked-on-brackets",
  "cam-shoulder-zoom",
  "cam-headline-box",
  "cam-headline-box-title",
  "cam-rabbit-hole",
  "cam-rabbit-hole-tunnel",
  "cam-dutch-tilt",
];
const byId = new Map(items.map((item) => [item.id, item as LibraryItem]));
const block = (id: string) => {
  const item = byId.get(id);
  assert.ok(item, `${id} is registered`);
  return item;
};
const durationOf = (item: LibraryItem) => item.durationForProps?.(item.defaultProps) ?? item.durationInFrames;
const context = (item: LibraryItem) => ({ fps: 30, durationInFrames: durationOf(item), seed: item.id });
const states = (item: LibraryItem): CameraState[] =>
  Array.from({ length: durationOf(item) }, (_, frame) => item.cameraAt!(frame, item.defaultProps, context(item)));
const peakOf = (item: LibraryItem) => states(item).reduce((best, state) => (state.scale > best.scale ? state : best));

const SAFE = captionSafeZone("vertical", "organic");
const insideSafeZone = (box: { x: number; y: number; w: number; h: number }) =>
  box.x * 1080 >= SAFE.left &&
  (box.x + box.w) * 1080 <= SAFE.right &&
  box.y * 1920 >= SAFE.top &&
  (box.y + box.h) * 1920 <= SAFE.bottom;

test("the family registers exactly its blocks, with family, beats, intensity and an English showcase", () => {
  assert.deepEqual(items.map((item) => item.id).sort(), [...IDS].sort());
  for (const item of items) {
    const overlay = item.overlay!;
    assert.equal(item.category, "camera", item.id);
    assert.equal(overlay.family, "camera", item.id);
    assert.ok(overlay.beats?.length, `${item.id}: beats`);
    for (const beat of overlay.beats!) assert.ok(BeatKindSchema.options.includes(beat as never), `${item.id}: ${beat}`);
    const [low, high] = overlay.intensity!;
    assert.ok(low >= 1 && high <= 5 && low <= high, `${item.id}: intensity`);
    const show = overlay.showcase!;
    assert.ok(show.atSec! >= 1 && show.atSec! <= 8 && show.durationSec! > 0, `${item.id}: showcase`);
    for (const pair of overlay.pairsWith ?? [])
      if (pair.startsWith("cam-")) assert.ok(byId.has(pair) || pair === "cam-punch", `${item.id} pairs with ${pair}`);
  }
  // Each camera half names its front or behind half and back.
  for (const [camera, partner] of [
    ["cam-locked-on", "cam-locked-on-brackets"],
    ["cam-headline-box", "cam-headline-box-title"],
    ["cam-rabbit-hole", "cam-rabbit-hole-tunnel"],
  ] as const) {
    assert.ok(block(camera).overlay!.pairsWith!.includes(partner));
    assert.ok(block(partner).overlay!.pairsWith!.includes(camera));
  }
  assert.ok(block("cam-shoulder-zoom").overlay!.pairsWith!.some((id) => ["type-lower-third", "stamp"].includes(id)));
});

test("defaults parse and the duration follows the props", () => {
  for (const item of items) {
    assert.deepEqual(item.schema.parse({}), item.defaultProps, item.id);
    assert.ok(durationOf(item) > 0 && durationOf(item) <= item.durationInFrames, item.id);
  }
  assert.equal(
    block("cam-locked-on-brackets").durationForProps!(lockedOnBracketsDefaults),
    block("cam-locked-on-brackets").durationInFrames,
  );
  assert.equal(
    block("cam-headline-box-title").durationForProps!(headlineBoxTitleDefaults),
    block("cam-headline-box-title").durationInFrames,
  );
  assert.equal(camHeadlineBoxFrames(camHeadlineBoxDefaults), 84);
  assert.equal(camDutchTiltFrames(camDutchTiltDefaults), 32);
});

test("camera blocks: first and last frames are level, the peak stays at or under 1.8 and under 2 with a 1.1 punch-in", () => {
  for (const item of items.filter((entry) => entry.cameraAt)) {
    const all = states(item);
    const first = all[0]!;
    assert.ok(Math.abs(first.scale - 1) < 0.02 && Math.abs(first.rotate ?? 0) < 0.01, `${item.id}: starts level`);
    assert.equal(first.inset, undefined, `${item.id}: no inset on frame 0`);
    const peak = peakOf(item);
    assert.ok(peak.scale <= 1.8, `${item.id}: peak ${peak.scale}`);
    const withPunch = combineCameras([peak, { scale: 1.1, x: 0, y: 0, originX: 0.5, originY: 0.4 }]);
    assert.ok(withPunch.scale < 2, `${item.id}: ${withPunch.scale} with the recut's punch-in`);
    if (item.id !== "cam-rabbit-hole") {
      const last = all[all.length - 1]!;
      assert.ok(Math.abs(last.scale - 1) < 0.05 && Math.abs(last.rotate ?? 0) < 0.5, `${item.id}: ends near level`);
    }
  }
  // The extremes of the props stay under 1.8 too.
  const extremes: [string, Record<string, unknown>][] = [
    ["cam-dutch-tilt", camDutchTiltSchema.parse({ angleDeg: 8, originX: 0, originY: 1 })],
    ["cam-rabbit-hole", camRabbitHoleSchema.parse({ depth: 1.8, rotateDeg: -8, originX: 1, originY: 0 })],
    ["cam-shoulder-zoom", camShoulderZoomSchema.parse({ scale: 1.5 })],
    ["cam-headline-box", camHeadlineBoxSchema.parse({ pictureZoom: 1.4 })],
  ];
  for (const [id, props] of extremes) {
    const item = block(id);
    const duration = item.durationForProps!(props);
    for (let frame = 0; frame < duration; frame += 1)
      assert.ok(item.cameraAt!(frame, props, context(item)).scale <= 1.8 + 1e-9, `${id} at ${frame}`);
  }
});

test("hero cues sit on the state's impact frame", () => {
  const hero = (item: LibraryItem) => item.cues!(item.defaultProps).filter((cue) => cue.weight === "hero");
  for (const item of items) assert.equal(hero(item).length, 1, `${item.id}: one hero cue`);
  // The lock: the camera reaches its zoom, the brackets reach their size, on the same frame.
  const lockAt = hero(block("cam-locked-on"))[0]!.frame;
  assert.ok(Math.abs(camLockedOnAt(lockAt, camLockedOnDefaults).scale - camLockedOnDefaults.scale) < 1e-9);
  assert.ok(camLockedOnAt(lockAt - 4, camLockedOnDefaults).scale < camLockedOnDefaults.scale);
  assert.equal(hero(block("cam-locked-on-brackets"))[0]!.frame, lockAt);
  const lock = lockedOnBracketsState(lockAt, lockedOnBracketsDefaults);
  assert.ok(lock.opacity === 1 && lock.spread < 1, "the brackets pinch as they lock");
  assert.ok(lockedOnBracketsState(lockAt - 6, lockedOnBracketsDefaults).spread > 1.03, "and close in before it");
  // The shoulder push reaches its zoom on its cue.
  const shoulderAt = hero(block("cam-shoulder-zoom"))[0]!.frame;
  assert.ok(
    Math.abs(camShoulderZoomAt(shoulderAt, camShoulderZoomDefaults).scale - camShoulderZoomDefaults.scale) < 1e-9,
  );
  // The card has settled and the headline has landed.
  const boxAt = hero(block("cam-headline-box"))[0]!.frame;
  assert.ok(Math.abs(camHeadlineBoxAt(boxAt, camHeadlineBoxDefaults).inset!.w - camHeadlineBoxDefaults.shrink) < 1e-9);
  const titleAt = hero(block("cam-headline-box-title"))[0]!.frame;
  assert.equal(headlineBoxTitleState(titleAt, headlineBoxTitleDefaults).lines[0]!.rise, 0);
  assert.ok(headlineBoxTitleState(titleAt - 3, headlineBoxTitleDefaults).lines[0]!.rise > 0);
  // The fall's hero is its deepest, darkest frame.
  const fall = block("cam-rabbit-hole");
  const fallStates = states(fall);
  const deepest = fallStates.reduce((best, state, index) => (state.scale > fallStates[best]!.scale ? index : best), 0);
  assert.equal(hero(fall)[0]!.frame, deepest);
  assert.equal(hero(block("cam-rabbit-hole-tunnel"))[0]!.frame, hero(fall)[0]!.frame);
  // The tilt has reached its angle on its hit.
  const tiltAt = hero(block("cam-dutch-tilt"))[0]!.frame;
  assert.equal(dutchTiltAngle(tiltAt, camDutchTiltDefaults), camDutchTiltDefaults.angleDeg);
});

test("front blocks start invisible, end faded, and their boxes lie inside the frame and the safe zone", () => {
  const brackets = lockedOnBracketsDefaults;
  assert.equal(lockedOnBracketsState(0, brackets).opacity, 0);
  const bracketsEnd = brackets.inFrames + brackets.holdFrames + brackets.exitFrames;
  assert.ok(lockedOnBracketsState(bracketsEnd - 1, brackets).opacity < 0.2);
  assert.ok(insideSafeZone(lockedOnBracketsBox(brackets)), "brackets box");
  assert.ok(insideSafeZone(headlineBoxTitleBox(headlineBoxTitleDefaults)), "headline band");
  const title = headlineBoxTitleState(0, headlineBoxTitleDefaults);
  assert.ok(title.lines.every((line) => line.opacity === 0));
  const tunnel = rabbitHoleTunnelState(0, rabbitHoleTunnelDefaults);
  assert.equal(tunnel.opacity, 0);
});

test("the brackets draw only corners, clear of the face's oval (eyes and mouth stay uncovered)", () => {
  for (const props of [lockedOnBracketsDefaults, { ...lockedOnBracketsDefaults, padding: 0.1, armShare: 0.3 }]) {
    const rx = (props.faceWidth * props.zoom) / 2;
    const ry = (props.faceWidth * 1.2 * props.zoom) / 2;
    for (const line of lockedOnBracketsCorners(props, 1 - 0.04)) {
      const [a, b, c] = line;
      // Sample both arms of each corner.
      for (const [from, to] of [
        [a!, b!],
        [b!, c!],
      ])
        for (let t = 0; t <= 1; t += 0.05) {
          const x = from[0] + (to[0] - from[0]) * t - props.anchorX;
          const y = from[1] + (to[1] - from[1]) * t - props.anchorY;
          assert.ok((x / rx) ** 2 + (y / ry) ** 2 > 1, `stroke point ${x},${y} is on the face`);
        }
    }
  }
});

test("the headline box keeps the frame's aspect and lies inside the frame on every frame", () => {
  const item = block("cam-headline-box");
  for (const props of [camHeadlineBoxDefaults, camHeadlineBoxSchema.parse({ shrink: 0.8, top: 0.4 })]) {
    const duration = item.durationForProps!(props);
    let shown = 0;
    for (let frame = 0; frame < duration; frame += 1) {
      const inset = camHeadlineBoxAt(frame, props).inset;
      if (!inset) continue;
      shown += 1;
      // Equal shares of a frame keep its shape: the card is width:height = 1080:1920, so nothing is squashed.
      assert.ok(Math.abs(inset.w - inset.h) < 1e-12, `frame ${frame}: ${inset.w} × ${inset.h}`);
      assert.ok(inset.x >= 0 && inset.y >= 0 && inset.x + inset.w <= 1 + 1e-9 && inset.y + inset.h <= 1 + 1e-9);
      assert.ok(Math.abs(inset.x + inset.w / 2 - 0.5) < 1e-9, "centred");
      assert.equal(inset.ground, props.groundColor);
    }
    assert.ok(shown > duration / 2);
  }
  // Room above the card for the headline band.
  const rest = camHeadlineBoxAt(camHeadlineBoxDefaults.inFrames + 2, camHeadlineBoxDefaults).inset!;
  const band = headlineBoxTitleBox(headlineBoxTitleDefaults);
  assert.ok(band.y + band.h <= rest.y, "the headline sits above the card");
});

/** Whether a frame corner lies inside the transformed picture (a convex quadrilateral). */
const covered = (state: CameraState, width: number, height: number) => {
  const quad = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ].map(([x, y]) => projectPoint(state, { x: x!, y: y! }, width, height));
  const corners = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  return corners.every(([cx, cy]) =>
    quad.every((a, index) => {
      const b = quad[(index + 1) % 4]!;
      // Same side of every edge: a cross product of one sign (scaled to pixels).
      return (b.x - a.x) * width * ((cy! - a.y) * height) - (b.y - a.y) * height * ((cx! - a.x) * width) >= -1e-6;
    }),
  );
};

test("the dutch tilt's zoom covers the frame's corners on every frame, in every format", () => {
  const item = block("cam-dutch-tilt");
  for (const props of [
    camDutchTiltDefaults,
    camDutchTiltSchema.parse({ angleDeg: 8, direction: "left", originX: 0.2, originY: 0.25 }),
    camDutchTiltSchema.parse({ angleDeg: 4, originX: 0.9, originY: 0.8 }),
  ]) {
    const duration = item.durationForProps!(props);
    let tilted = 0;
    for (let frame = 0; frame < duration; frame += 1) {
      const state = camDutchTiltAt(frame, props);
      if (Math.abs(state.rotate ?? 0) > 0.01) tilted += 1;
      for (const [width, height] of [
        [1080, 1920],
        [1080, 1080],
        [1920, 1080],
      ])
        assert.ok(covered(state, width!, height!), `frame ${frame} ${width}×${height}: an edge shows`);
    }
    assert.ok(tilted > duration / 2);
    const angles = Array.from({ length: duration }, (_, frame) => Math.abs(camDutchTiltAt(frame, props).rotate ?? 0));
    assert.ok(Math.max(...angles) >= props.angleDeg && Math.max(...angles) <= props.angleDeg * 1.15);
  }
  // The rabbit hole rolls too: covered on every frame of its fall.
  const fall = block("cam-rabbit-hole");
  for (const props of [camRabbitHoleDefaults, camRabbitHoleSchema.parse({ depth: 1.2, rotateDeg: 8 })])
    for (let frame = 0; frame < fall.durationForProps!(props); frame += 1)
      assert.ok(covered(camRabbitHoleAt(frame, props), 1080, 1920), `rabbit hole frame ${frame}`);
});

test("the shoulder push moves the face away from the card's side without showing an edge", () => {
  for (const side of ["right", "left"] as const) {
    const props = camShoulderZoomSchema.parse({ side, originX: side === "right" ? 0.8 : 0.2 });
    const peak = camShoulderZoomAt(props.inFrames + 5, props);
    const face = projectPoint(peak, { x: 0.5, y: 0.4 });
    if (side === "right") assert.ok(face.x < 0.5 - 0.08, `face at ${face.x}`);
    else assert.ok(face.x > 0.5 + 0.08, `face at ${face.x}`);
    for (let frame = 0; frame < props.inFrames + props.holdFrames + props.releaseFrames; frame += 1)
      assert.ok(covered(camShoulderZoomAt(frame, props), 1080, 1920), `${side} frame ${frame}`);
  }
});

test("the rabbit hole falls faster every frame, darkens into the cut, and its tunnel recedes continuously", () => {
  const p = camRabbitHoleDefaults;
  const scales = Array.from({ length: p.fallFrames + 1 }, (_, frame) => camRabbitHoleAt(frame, p).scale);
  const steps = scales.slice(1).map((value, index) => Math.log(value) - Math.log(scales[index]!));
  assert.ok(steps[steps.length - 1]! > steps[2]! * 2, "accelerates");
  assert.match(camRabbitHoleAt(p.fallFrames, p).filter ?? "", /brightness\(0\.22/);
  const tunnel = rabbitHoleTunnelDefaults;
  for (let frame = 1; frame <= tunnel.fallFrames; frame += 1) {
    const a = rabbitHoleTunnelState(frame - 1, tunnel).rings;
    const b = rabbitHoleTunnelState(frame, tunnel).rings;
    // Every outline shrinks or is replaced by the next one inward: no ring ever jumps outward.
    const visibleA = a.filter((ring) => ring.opacity > 0.05).map((ring) => ring.size);
    const visibleB = b.filter((ring) => ring.opacity > 0.05).map((ring) => ring.size);
    assert.ok(Math.max(...visibleB) <= Math.max(...visibleA) + 0.3, `frame ${frame}`);
  }
});

test("states and cameras are deterministic", () => {
  for (const item of items) {
    if (item.cameraAt) assert.deepEqual(states(item), states(item), item.id);
  }
  assert.deepEqual(
    lockedOnBracketsState(9, lockedOnBracketsDefaults),
    lockedOnBracketsState(9, lockedOnBracketsDefaults),
  );
  assert.deepEqual(
    headlineBoxTitleState(9, headlineBoxTitleDefaults),
    headlineBoxTitleState(9, headlineBoxTitleDefaults),
  );
  assert.deepEqual(
    rabbitHoleTunnelState(9, rabbitHoleTunnelDefaults),
    rabbitHoleTunnelState(9, rabbitHoleTunnelDefaults),
  );
});

test("the lock and the card arrive without a jump: no frame carries more than a quarter of the move", () => {
  const lockLogs = Array.from({ length: camLockedOnDefaults.inFrames + 1 }, (_, frame) =>
    Math.log(camLockedOnAt(frame, camLockedOnDefaults).scale),
  );
  const cardSizes = Array.from(
    { length: camHeadlineBoxDefaults.inFrames + 1 },
    (_, frame) => camHeadlineBoxAt(frame, camHeadlineBoxDefaults).inset?.w ?? 1,
  );
  for (const [name, values] of [
    ["lock", lockLogs],
    ["card", cardSizes],
  ] as const) {
    const total = Math.abs(values[values.length - 1]! - values[0]!);
    const steps = values.slice(1).map((value, index) => Math.abs(value - values[index]!));
    assert.ok(Math.max(...steps) <= total * 0.25, `${name}: largest step ${Math.max(...steps) / total}`);
    // At least four visibly distinct intermediate sizes (each over 5% of the move from the ends).
    const between = values.filter(
      (value) => Math.abs(value - values[0]!) > total * 0.05 && Math.abs(values.at(-1)! - value) > total * 0.05,
    );
    assert.ok(between.length >= 4, `${name}: ${between.length} intermediate sizes`);
  }
});
