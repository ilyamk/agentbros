import test from "node:test";
import assert from "node:assert/strict";
import { combineCameras, insetCss } from "../src/motion/fx-camera";
import {
  REFRAME_GROUNDS,
  framePicture,
  insetWindow,
  insideSafe,
  pictureCoversWindow,
  shownPoint,
} from "../src/motion/library/reel/reframe/reframe-math";
import { BeatKindSchema } from "../src/types/fx-plan";
import type { CameraState, LibraryItem } from "../src/motion/library/types";
import { loadOverlayRegistry } from "../src/lib/library/load";

// The b-roll panel plays clips through @remotion/media, which resolves in node only through the library loader's hook;
// the blocks load after it (and the overlay registry, loaded first, shows the family's blocks are in it).
let overlayIds = new Set<string>();
let family!: typeof import("../src/motion/library/reel/reframe");
let SH!: typeof import("../src/motion/library/reel/reframe/SplitHeadline");
let CD!: typeof import("../src/motion/library/reel/reframe/CardDrop");
let BS!: typeof import("../src/motion/library/reel/reframe/BrollSplit");
let RF!: typeof import("../src/motion/library/reel/reframe/ReelFrame");
let PG!: typeof import("../src/motion/library/reel/reframe/PlaceInGrid");
let CS!: typeof import("../src/motion/library/reel/reframe/CoverStar");
let HP!: typeof import("../src/motion/library/reel/reframe/HalftonePaper");
test.before(async () => {
  overlayIds = new Set((await loadOverlayRegistry()).map((item) => item.id));
  family = await import("../src/motion/library/reel/reframe");
  SH = await import("../src/motion/library/reel/reframe/SplitHeadline");
  CD = await import("../src/motion/library/reel/reframe/CardDrop");
  BS = await import("../src/motion/library/reel/reframe/BrollSplit");
  RF = await import("../src/motion/library/reel/reframe/ReelFrame");
  PG = await import("../src/motion/library/reel/reframe/PlaceInGrid");
  CS = await import("../src/motion/library/reel/reframe/CoverStar");
  HP = await import("../src/motion/library/reel/reframe/HalftonePaper");
});

const byId = () => new Map(family.items.map((item) => [item.id, item as LibraryItem]));
const block = (id: string) => {
  const item = byId().get(id);
  assert.ok(item, `${id} is registered`);
  return item;
};
const durationOf = (item: LibraryItem, props = item.defaultProps) =>
  item.durationForProps?.(props) ?? item.durationInFrames;
const context = (item: LibraryItem) => ({ fps: 30, durationInFrames: durationOf(item), seed: item.id });
const statesOf = (item: LibraryItem, props = item.defaultProps): CameraState[] =>
  Array.from({ length: durationOf(item, props) }, (_, frame) => item.cameraAt!(frame, props, context(item)));
const hero = (item: LibraryItem, props = item.defaultProps) => item.cues!(props).filter((cue) => cue.weight === "hero");

/** The required blocks of the family (ids fixed by the brief) and the drawing half each camera half pairs with. */
const PAIRS: [string, string | null][] = [
  ["re-split-headline", "re-split-headline-title"],
  ["re-card-drop", null],
  ["re-broll-split", "re-broll-split-panel"],
  ["re-reel-frame", "re-reel-frame-chrome"],
  ["re-place-in-grid", "re-place-in-grid-tiles"],
  ["re-cover-star", "re-cover-star-lines"],
  ["re-halftone-paper", "re-halftone-paper-print"],
];
/** Drawing halves that fill a region of the frame like the picture does (no text in it): their box may reach the edges;
 * the text they carry is checked through its own box. */
const FULL_BLEED = new Set(["re-broll-split-panel", "re-place-in-grid-tiles"]);
/** Blocks whose card leaves the frame on purpose for a moment (flies out of the top). */
const LEAVES_FRAME = new Set(["re-card-drop"]);

test("the family registers its blocks with family, beats, intensity, scenes category and an English showcase", () => {
  for (const [camera, partner] of PAIRS) {
    block(camera);
    if (partner) {
      assert.ok(block(camera).overlay!.pairsWith!.includes(partner), `${camera} pairs with ${partner}`);
      assert.ok(block(partner).overlay!.pairsWith!.includes(camera), `${partner} pairs with ${camera}`);
    }
  }
  for (const item of family.items) {
    assert.ok(overlayIds.has(item.id), `${item.id} is in the overlay registry`);
    const overlay = item.overlay!;
    assert.equal(item.category, "scenes", item.id);
    assert.equal(overlay.family, "reframe", item.id);
    assert.ok(item.id.startsWith("re-"), item.id);
    assert.ok(overlay.beats?.length, `${item.id}: beats`);
    for (const beat of overlay.beats!) assert.ok(BeatKindSchema.options.includes(beat as never), `${item.id}: ${beat}`);
    const [low, high] = overlay.intensity!;
    assert.ok(low >= 1 && high <= 5 && low <= high, `${item.id}: intensity`);
    const show = overlay.showcase!;
    assert.ok(show.atSec! >= 1 && show.atSec! <= 8 && show.durationSec! > 0, `${item.id}: showcase`);
    for (const pair of overlay.pairsWith ?? []) if (pair.startsWith("re-")) assert.ok(byId().has(pair), pair);
    // Drawing halves sit on a front or behind layer; camera halves only on the camera layer.
    if (item.cameraAt) assert.deepEqual(overlay.layers, ["camera"], item.id);
    else assert.ok(!overlay.layers.includes("camera"), item.id);
    assert.ok(
      item.inspiredBy?.some((line) => line.includes("idea only, no code")),
      `${item.id}: credit`,
    );
  }
});

test("defaults parse and the duration follows the props", () => {
  for (const item of family.items) {
    assert.deepEqual(item.schema.parse({}), item.defaultProps, item.id);
    const duration = durationOf(item);
    assert.ok(duration > 0 && duration <= item.durationInFrames, item.id);
    if (!item.cameraAt) assert.equal(duration, item.durationInFrames, `${item.id}: durationForProps(defaults)`);
  }
});

test("one hero cue per block", () => {
  for (const item of family.items) assert.equal(hero(item).length, 1, item.id);
});

test("camera halves: no inset on the first frame, back to full frame at the end, peak zoom ≤ 1.8 and < 2 with a punch", () => {
  for (const item of family.items.filter((entry) => entry.cameraAt)) {
    const all = statesOf(item);
    const first = all[0]!;
    assert.ok(Math.abs(first.scale - 1) < 0.02, `${item.id}: starts at scale 1`);
    assert.equal(first.inset, undefined, `${item.id}: no inset on frame 0`);
    const last = all[all.length - 1]!;
    assert.ok(Math.abs(last.scale - 1) < 0.05, `${item.id}: ends near scale 1`);
    if (last.inset) assert.ok(last.inset.w > 0.9 && last.inset.h > 0.9, `${item.id}: ends near the full frame`);
    const peak = all.reduce((best, state) => (state.scale > best.scale ? state : best));
    assert.ok(peak.scale <= 1.8, `${item.id}: peak ${peak.scale}`);
    const withPunch = combineCameras([peak, { scale: 1.1, x: 0, y: 0, originX: 0.5, originY: 0.4 }]);
    assert.ok(withPunch.scale < 2, `${item.id}: ${withPunch.scale} with the recut's punch-in`);
  }
});

/** Insets keep the picture's aspect: one uniform scale that covers the card (insetCss), never a squash. */
const assertAspectKept = (id: string, frame: number, inset: NonNullable<CameraState["inset"]>) => {
  if (LEAVES_FRAME.has(id)) assert.ok(inset.y + inset.h <= 1 + 1e-9 && inset.x >= 0 && inset.x + inset.w <= 1);
  const css = insetCss(inset, 1080, 1920);
  const match = /^scale\(([\d.e-]+)\)$/.exec(css.picture.transform);
  assert.ok(match, `${id} ${frame}: uniform scale`);
  const scale = Number(match[1]);
  assert.ok(1080 * scale >= css.card.width - 1e-6 && 1920 * scale >= css.card.height - 1e-6, `${id} ${frame}: covers`);
  if (LEAVES_FRAME.has(id)) return;
  assert.ok(inset.x >= -1e-9 && inset.y >= -1e-9, `${id} ${frame}: inside the frame`);
  assert.ok(inset.x + inset.w <= 1 + 1e-9 && inset.y + inset.h <= 1 + 1e-9, `${id} ${frame}: inside the frame`);
};

/** A close-up face as on the stock clip: about 0.45 of the width, 1.2 times as tall as wide. */
const faceBox = (x: number, y: number) => {
  const w = 0.45;
  const h = (w * 1.2 * 1080) / 1920;
  return { left: x - w / 2, right: x + w / 2, top: y - h / 2, bottom: y + h / 2 };
};

test("inset cards keep the aspect, show no ground inside the card, and keep the face inside it", () => {
  for (const item of family.items.filter((entry) => entry.cameraAt)) {
    for (const originY of [0.3, 0.4, 0.5]) {
      for (const originX of [0.4, 0.5, 0.6]) {
        const props = item.schema.parse({ ...item.defaultProps, originX, originY }) as Record<string, unknown>;
        let shown = 0;
        statesOf(item, props).forEach((state, frame) => {
          if (!state.inset) return;
          shown += 1;
          assertAspectKept(item.id, frame, state.inset);
          assert.ok(pictureCoversWindow(state), `${item.id} frame ${frame}: ground shows inside the card`);
        });
        if (!shown) continue;
        // At rest (the hero frame), the face's centre and most of the face are inside the visible card.
        const rest = item.cameraAt!(hero(item, props)[0]!.frame + 2, props, context(item));
        const inset = rest.inset!;
        const face = faceBox(originX, originY);
        const centre = shownPoint(rest, { x: originX, y: originY });
        assert.ok(
          centre.x > inset.x && centre.x < inset.x + inset.w && centre.y > inset.y && centre.y < inset.y + inset.h,
          `${item.id} origin ${originX},${originY}: face centre at ${centre.x},${centre.y}`,
        );
        const topLeft = shownPoint(rest, { x: face.left, y: face.top });
        const bottomRight = shownPoint(rest, { x: face.right, y: face.bottom });
        const visibleW = Math.min(bottomRight.x, inset.x + inset.w) - Math.max(topLeft.x, inset.x);
        const visibleH = Math.min(bottomRight.y, inset.y + inset.h) - Math.max(topLeft.y, inset.y);
        const share = (visibleW * visibleH) / ((bottomRight.x - topLeft.x) * (bottomRight.y - topLeft.y));
        assert.ok(share > 0.8, `${item.id} origin ${originX},${originY}: ${share.toFixed(2)} of the face in the card`);
      }
    }
  }
});

test("inset grounds come from the palette that sits with the footage", () => {
  for (const item of family.items.filter((entry) => entry.cameraAt)) {
    const grounds = new Set(statesOf(item).flatMap((state) => (state.inset?.ground ? [state.inset.ground] : [])));
    for (const ground of grounds) assert.ok(REFRAME_GROUNDS.includes(ground), `${item.id}: ${ground}`);
  }
});

test("front boxes lie inside the frame and the safe zone", () => {
  for (const item of family.items.filter((entry) => !entry.cameraAt && entry.overlayBox)) {
    const box = item.overlayBox!(item.defaultProps);
    if (FULL_BLEED.has(item.id))
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= 1 + 1e-9 && box.y + box.h <= 1 + 1e-9, item.id);
    else assert.ok(insideSafe(box), `${item.id}: ${JSON.stringify(box)}`);
    assert.deepEqual(item.overlay!.box, box, `${item.id}: overlay.box is the default box`);
  }
});

test("framePicture covers any window and centres the face where it can", () => {
  for (const inset of [
    { w: 1, h: 0.5 },
    { w: 0.5, h: 1 },
    { w: 0.4, h: 0.4 },
    { w: 0.9, h: 0.3 },
  ])
    for (const faceY of [0.05, 0.3, 0.5, 0.95])
      for (const zoom of [1, 1.2]) {
        const state = { ...framePicture({ inset, faceX: 0.5, faceY, zoom }), inset: { x: 0, y: 0, ...inset } };
        assert.ok(pictureCoversWindow(state), `${JSON.stringify(inset)} ${faceY} ${zoom}`);
      }
  const win = insetWindow({ w: 1, h: 0.5 });
  assert.equal(win.h, 0.5);
  assert.equal(win.top, 0.25);
});

/* ------------------------------------------------------------------ re-split-headline ------------------------- */

test("split headline: the card lands on its hero cue in the lower half, the headline above it", () => {
  const p = SH.reSplitHeadlineDefaults;
  const at = hero(block("re-split-headline"))[0]!.frame;
  const rest = SH.reSplitHeadlineAt(at, p).inset!;
  assert.ok(Math.abs(rest.y - p.top) < 1e-9);
  assert.ok(SH.reSplitHeadlineAt(Math.floor(at / 3), p).inset!.y < p.top - 0.05, "still moving before the hit");
  const band = SH.reSplitHeadlineTitleBox(SH.reSplitHeadlineTitleDefaults);
  assert.ok(band.y + band.h <= rest.y + 1e-9, "the headline sits above the card");
  const t = SH.reSplitHeadlineTitleDefaults;
  const land = SH.splitTitleLandFrame(t);
  assert.equal(hero(block("re-split-headline-title"))[0]!.frame, land);
  assert.ok(SH.reSplitHeadlineTitleState(land, t).lines.every((line) => line === 1));
  assert.ok(SH.reSplitHeadlineTitleState(land - 2, t).lines.at(-1)! < 1);
  assert.ok(
    SH.reSplitHeadlineTitleState(0, t).lines.every((line) => line === 0),
    "starts hidden",
  );
  const end = durationOf(block("re-split-headline-title")) - 1;
  assert.ok(SH.reSplitHeadlineTitleState(end, t).opacity < 0.2, "fades at its end");
  // The extremes stay inside the frame.
  const wide = SH.reSplitHeadlineSchema.parse({ top: 0.6, margin: 0.1, pictureZoom: 1.5 });
  for (let frame = 0; frame < 90; frame += 1) {
    const inset = SH.reSplitHeadlineAt(frame, wide).inset;
    if (inset) assert.ok(inset.y + inset.h <= 1 + 1e-9);
  }
});

/* ------------------------------------------------------------------ re-card-drop ------------------------------ */

test("card drop: a frame-shaped card lands on its hero cue, rebounds once, and its tilt rests off level", () => {
  const p = CD.reCardDropDefaults;
  const land = CD.cardDropLandFrame(p);
  assert.equal(hero(block("re-card-drop"))[0]!.frame, land);
  const at = CD.reCardDropAt(land, p).inset!;
  assert.ok(Math.abs(at.y - p.top) < 1e-9 && Math.abs(at.w - p.shrink) < 1e-9);
  assert.ok(CD.reCardDropAt(land - 2, p).inset!.y < p.top - 0.05, "falling before the hit");
  const rebound = Array.from({ length: p.reboundFrames }, (_, index) => CD.reCardDropAt(land + index, p).inset!.y);
  assert.ok(Math.min(...rebound) <= p.top - p.bounce * 0.95, "rebounds to its height");
  assert.ok(Math.abs(CD.reCardDropAt(land + p.reboundFrames, p).inset!.y - p.top) < 1e-9, "and rests");
  for (let frame = 0; frame < CD.reCardDropFrames(p); frame += 1) {
    const inset = CD.reCardDropAt(frame, p).inset;
    if (inset) assert.ok(Math.abs(inset.w - inset.h) < 1e-12, `frame ${frame}: frame-shaped`);
  }
  // The lift takes the card out of the top, but a sliver stays in: the frame never shows the bare ground alone.
  const top = CD.reCardDropAt(p.liftFrames, p).inset!;
  assert.ok(top.y + top.h > 0.1 && top.y + top.h < 0.3, `card bottom at ${top.y + top.h}`);
  for (let frame = 1; frame < land; frame += 1) {
    const inset = CD.reCardDropAt(frame, p).inset!;
    assert.ok(inset.y + inset.h > 0.1, `frame ${frame}: part of the card shows`);
  }
  // The fall blurs on its fast frames and the hold is sharp.
  assert.ok(CD.cardDropBlur(land - 1, p) > 1, "blur on the hit");
  assert.equal(CD.cardDropBlur(land + p.reboundFrames + 4, p), 0);
  const rest = CD.cardDropTilt(land + p.reboundFrames + 12, p);
  assert.ok(Math.abs(rest - p.tiltDeg) < 0.1, `rests at ${rest}`);
  assert.equal(CD.cardDropTilt(0, p), 0);
  assert.ok(Math.abs(CD.cardDropTilt(CD.reCardDropFrames(p) - 1, p)) < 0.5);
});

/* ------------------------------------------------------------------ re-broll-split ---------------------------- */

test("b-roll split: the seam moves as one edge, the label sits in the safe zone, the media prop is optional", () => {
  for (const side of ["top", "bottom"] as const) {
    const camera = BS.reBrollSplitSchema.parse({ side });
    const panel = BS.reBrollSplitPanelSchema.parse({ side });
    for (let frame = 0; frame < BS.brollSplitFrames(camera); frame += 1) {
      const inset = BS.reBrollSplitAt(frame, camera).inset;
      const rect = BS.brollPanelRect(frame, panel);
      if (!inset) {
        assert.ok(rect.h < 1e-9, `${side} ${frame}: no panel without the split`);
        continue;
      }
      // The gap between the picture and the panel is the gutter, scaled by how far the split has come.
      const a = BS.brollSplitAmount(frame, camera);
      const gap = side === "top" ? rect.y - (inset.y + inset.h) : inset.y - (rect.y + rect.h);
      assert.ok(Math.abs(gap - camera.gutter * a) < 1e-9, `${side} ${frame}: gap ${gap}`);
    }
    assert.ok(insideSafe(BS.brollLabelBox(panel)), `${side}: label`);
  }
  assert.equal(BS.reBrollSplitPanelDefaults.media, "");
  const at = hero(block("re-broll-split"))[0]!.frame;
  assert.equal(hero(block("re-broll-split-panel"))[0]!.frame, at);
  assert.equal(BS.brollSplitAmount(at, BS.reBrollSplitDefaults), 1);
  assert.ok(BS.brollSplitAmount(at - 2, BS.reBrollSplitDefaults) < 1);
});

/* ------------------------------------------------------------------ re-reel-frame ----------------------------- */

test("reel frame: the chrome sits on the card, inside the safe zone, clear of the face, and the heart fills on its cue", () => {
  const camera = RF.reReelFrameDefaults;
  const chrome = RF.reReelFrameChromeDefaults;
  const land = hero(block("re-reel-frame"))[0]!.frame;
  const card = RF.reReelFrameAt(land, camera).inset!;
  assert.ok(Math.abs(card.w - card.h) < 1e-12 && Math.abs(card.w - camera.size) < 1e-9, "frame-shaped card at rest");
  const layout = RF.reelChromeLayout(chrome);
  for (const part of [layout.bar, layout.rail, layout.text]) {
    assert.ok(insideSafe(part), JSON.stringify(part));
    assert.ok(part.x >= card.x && part.x + part.w <= card.x + card.w + 1e-9, "on the card");
    assert.ok(part.y >= card.y && part.y + part.h <= card.y + card.h + 1e-9, "on the card");
  }
  // The face (shown through the card at rest) stays left of the rail and above the handle.
  const face = shownPoint(RF.reReelFrameAt(land, camera), { x: 0.5 + 0.45 / 2, y: 0.4 });
  assert.ok(face.x < layout.rail.x, `face edge ${face.x} vs rail ${layout.rail.x}`);
  const like = RF.reelLikeFrame(chrome);
  assert.equal(hero(block("re-reel-frame-chrome"))[0]!.frame, like);
  assert.equal(RF.reReelFrameChromeState(like, chrome).fill, 1);
  assert.equal(RF.reReelFrameChromeState(like - 3, chrome).fill, 0);
  const first = RF.reReelFrameChromeState(0, chrome);
  assert.equal(first.opacity, 0);
  assert.ok(first.icons.every((icon) => icon === 0));
  const end = RF.reReelFrameChromeFrames(chrome);
  assert.ok(RF.reReelFrameChromeState(end - 1, chrome).opacity < 0.3, "fades before the card leaves");
  assert.ok(end <= RF.reReelFrameFrames(camera) - camera.exitFrames + 1, "the chrome is gone before the card grows");
});

/* ------------------------------------------------------------------ re-place-in-grid -------------------------- */

test("place in grid: frame-shaped cells inside the frame, the picture lands in its cell, tiles ripple out and leave first", () => {
  for (const grid of [2, 3] as const) {
    const cells = PG.gridCells({ grid, gap: 0.024 });
    assert.equal(cells.length, grid * grid);
    for (const cell of cells) {
      assert.ok(Math.abs(cell.w - cell.h) < 1e-12, "frame-shaped");
      assert.ok(cell.x > 0 && cell.y > 0 && cell.x + cell.w < 1 && cell.y + cell.h < 1, JSON.stringify(cell));
    }
    for (let a = 0; a < cells.length; a += 1)
      for (let b = a + 1; b < cells.length; b += 1) {
        const [p, q] = [cells[a]!, cells[b]!];
        const apart = p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y;
        assert.ok(apart, `cells ${a} and ${b} overlap`);
      }
    for (let cell = 0; cell < grid * grid; cell += 1) {
      const camera = PG.rePlaceInGridSchema.parse({ grid, cell });
      const tiles = PG.rePlaceInGridTilesSchema.parse({ grid, cell });
      const land = hero(block("re-place-in-grid"), camera)[0]!.frame;
      const inset = PG.rePlaceInGridAt(land, camera).inset!;
      const target = cells[cell]!;
      assert.ok(Math.abs(inset.x - target.x) < 1e-9 && Math.abs(inset.y - target.y) < 1e-9, `${grid}: cell ${cell}`);
      const lands = PG.tileLandFrames(tiles);
      assert.equal(lands[cell], -1, "no tile over the picture");
      assert.ok(lands.filter((frame) => frame >= 0).length === grid * grid - 1);
      const rings = PG.tileRings(tiles);
      lands.forEach((frame, index) => {
        if (frame < 0) return;
        lands.forEach((other, j) => {
          if (other >= 0 && rings[j]! > rings[index]!) assert.ok(other > frame, "outer rings land later");
        });
      });
      const end = PG.rePlaceInGridTilesFrames(tiles);
      assert.ok(end <= camera.inFrames + camera.holdFrames, "tiles gone before the picture grows back");
      assert.ok(PG.rePlaceInGridTilesState(end - 1, tiles).opacity < 0.2);
      assert.equal(hero(block("re-place-in-grid-tiles"), tiles)[0]!.frame, Math.max(...lands));
    }
  }
  // Tiles arrive one at a time (a 2×2 grid is a single ring), each sliding out of the picture's cell as it lands.
  for (const grid of [2, 3] as const)
    for (let cell = 0; cell < grid * grid; cell += 1) {
      const tiles = PG.rePlaceInGridTilesSchema.parse({ grid, cell });
      const lands = PG.tileLandFrames(tiles).filter((frame) => frame >= 0);
      assert.equal(new Set(lands).size, lands.length, `${grid}/${cell}: one tile per frame`);
    }
  {
    const tiles = PG.rePlaceInGridTilesDefaults;
    const lands = PG.tileLandFrames(tiles);
    const index = lands.findIndex((frame) => frame >= 0);
    const mid = PG.rePlaceInGridTilesState(lands[index]! - 4, tiles).tiles[index]!;
    const dir = PG.tileDirections(tiles)[index]!;
    assert.ok(mid.dx * dir.x + mid.dy * dir.y < 0, "starts toward the picture's cell");
    const landed = PG.rePlaceInGridTilesState(lands[index]!, tiles).tiles[index]!;
    assert.ok(Math.abs(landed.dx) < 1e-9 && Math.abs(landed.dy) < 1e-9, "and lands in its own");
  }
  const first = PG.rePlaceInGridTilesState(0, PG.rePlaceInGridTilesDefaults);
  assert.ok(first.tiles.every((tile) => tile.opacity === 0));
});

/* ------------------------------------------------------------------ re-cover-star ----------------------------- */

test("cover star: the masthead drops behind the head, the cover lines stay low and clear of the face", () => {
  const p = CS.reCoverStarDefaults;
  const masthead = block("re-cover-star");
  assert.deepEqual(masthead.overlay!.layers, ["behind-subject"]);
  assert.equal(masthead.overlay!.needsSubject, true);
  const land = CS.coverMastheadLandFrame(p);
  assert.equal(hero(masthead)[0]!.frame, land);
  assert.ok(CS.reCoverStarState(land, p).letters.every((letter) => letter === 1));
  assert.ok(CS.reCoverStarState(land - 2, p).letters.at(-1)! < 1);
  assert.ok(
    CS.reCoverStarState(0, p).letters.every((letter) => letter === 0),
    "starts hidden",
  );
  assert.ok(insideSafe(CS.reCoverStarBox(p)));
  const lines = CS.reCoverStarLinesDefaults;
  assert.equal(hero(block("re-cover-star-lines"))[0]!.frame, CS.coverStickerLandFrame(lines));
  const first = CS.reCoverStarLinesState(0, lines);
  assert.ok(first.kicker === 0 && first.sticker === 0 && first.lines.every((line) => line === 0));
  // The stock clip's close-up face spans about 0.25–0.75 across and 0.08–0.46 down: the lines start below it.
  const box = CS.reCoverStarLinesBox(lines);
  assert.ok(box.y >= 0.5, `cover lines from ${box.y}`);
  assert.ok(insideSafe(CS.coverStickerBox(lines)));
  const end = CS.reCoverStarLinesFrames(lines);
  assert.ok(CS.reCoverStarLinesState(end - 1, lines).opacity < 0.2);
  assert.ok(CS.reCoverStarState(CS.reCoverStarFrames(p) - 1, p).opacity < 0.2);
});

/* ------------------------------------------------------------------ re-halftone-paper ------------------------- */

test("halftone paper: a plain CSS grade (no url filter) that swaps in on its cue, a print layer with no box", () => {
  const p = HP.reHalftonePaperDefaults;
  const at = hero(block("re-halftone-paper"))[0]!.frame;
  const full = HP.reHalftonePaperAt(at, p).filter!;
  assert.match(full, /^grayscale\(1\) contrast\(1\.6\) brightness\(1\.08\) sepia\(0\.22\)$/);
  assert.ok(!/url\(/.test(full), "no reference to an SVG filter another layer would have to mount");
  assert.equal(HP.reHalftonePaperAt(0, p).filter, undefined);
  assert.equal(HP.reHalftonePaperAt(HP.halftonePaperFrames(p), p).filter, undefined);
  for (let frame = 0; frame < HP.halftonePaperFrames(p); frame += 1) {
    const state = HP.reHalftonePaperAt(frame, p);
    assert.equal(state.scale, 1);
    assert.equal(state.inset, undefined);
  }
  const print = block("re-halftone-paper-print");
  assert.equal(print.overlayBox, undefined, "a texture over the whole frame has no card box");
  assert.equal(print.overlay!.box, undefined);
  assert.equal(hero(print)[0]!.frame, at);
  const t = HP.reHalftonePaperPrintDefaults;
  assert.equal(HP.reHalftonePaperPrintState(0, t).opacity, 0);
  assert.equal(HP.reHalftonePaperPrintState(t.inFrames, t).opacity, 1);
  // The dots clear the face: a mask only with a known face, centred on it when the screen is not turned.
  assert.equal(HP.halftoneFaceHole(t, 1080, 1920, 2400), undefined, "no face, no cut");
  assert.equal(HP.halftoneFaceHole({ ...t, faceWidth: 400, clearFace: false }, 1080, 1920, 2400), undefined);
  const hole = HP.halftoneFaceHole({ ...t, faceWidth: 400, faceX: 0.5, faceY: 0.5, angle: 0 }, 1080, 1920, 2400)!;
  assert.match(hole, /circle 300px at 1200px 1200px/);
  assert.deepEqual(print.overlay!.anchorProps, { x: "faceX", y: "faceY", scale: "faceWidth", unit: "share" });
});

test("states and cameras are deterministic", () => {
  for (const item of family.items) if (item.cameraAt) assert.deepEqual(statesOf(item), statesOf(item), item.id);
  assert.deepEqual(
    SH.reSplitHeadlineTitleState(9, SH.reSplitHeadlineTitleDefaults),
    SH.reSplitHeadlineTitleState(9, SH.reSplitHeadlineTitleDefaults),
  );
});
