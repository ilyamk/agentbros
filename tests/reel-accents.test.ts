import test from "node:test";
import assert from "node:assert/strict";
import { CAPTION_SAFE_ZONE } from "../src/lib/captions/readability";
import { boxMeetsFace, type FaceBox } from "../src/lib/fx/check";
import { combineCameras } from "../src/motion/fx-camera";
import { items } from "../src/motion/library/reel/accents";
import { previewDuration } from "../src/motion/library/types";
import { CUT_FLASH_PEAK, cutFlashOpacity } from "../src/motion/library/reel/accents/CutFlash";
import { logoLinkCues, logoLinkDefaults, logoLinkState } from "../src/motion/library/reel/accents/LogoLink";
import { MATCH_CUT_PEAK, matchCutState } from "../src/motion/library/reel/accents/MatchCut";
import {
  pausePointArrowCues,
  pausePointArrowDefaults,
  pausePointArrowState,
  pausePointAt,
  pausePointDefaults,
} from "../src/motion/library/reel/accents/PausePoint";
import {
  SCRIBBLE_SHAPES,
  scribbleBox,
  scribbleCues,
  scribbleDefaults,
  scribbleSchema,
  scribbleState,
  scribbleStrokes,
} from "../src/motion/library/reel/accents/Scribble";
import { editorialSchema, editorialFrames, editorialState } from "../src/motion/library/reel/accents/Editorial";
import { placeInSafe } from "../src/motion/library/reel/accents/shared";
import { stickerPopCues, stickerPopDefaults, stickerPopState } from "../src/motion/library/reel/accents/StickerPop";
import { tapeLabelCues, tapeLabelDefaults, tapeLabelState } from "../src/motion/library/reel/accents/TapeLabel";
import {
  UNINSTALL_MAX_FRAMES,
  uninstallAt,
  uninstallBands,
  uninstallDefaults,
  uninstallSlicesDefaults,
} from "../src/motion/library/reel/accents/Uninstall";
import { BeatKindSchema } from "../src/types/fx-plan";

const IDS = [
  "acc-focus-lock",
  "acc-tear-ticket",
  "acc-marker-pass",
  "acc-tape-label",
  "acc-scribble",
  "acc-pause-point",
  "acc-pause-point-arrow",
  "acc-uninstall",
  "acc-uninstall-slices",
  "acc-logo-link",
  "acc-sticker-pop",
];
const item = (id: string) => {
  const found = items.find((entry) => entry.id === id);
  assert.ok(found, `${id} is registered`);
  return found;
};
const hero = (cues: { weight?: string; frame: number }[]) => {
  const heroes = cues.filter((cue) => cue.weight === "hero");
  assert.equal(heroes.length, 1, "exactly one hero cue");
  return heroes[0]!.frame;
};

/** The showcase speaker's face on the 1080×1920 output (fx-showcase: a tight talking head, face half the width). */
const SHOWCASE_FACE: FaceBox = { cx: 0.5, cy: 0.333, w: 0.47, h: 0.32 };
/** The chin of that face in px, the anchor the showcases use. */
const SHOWCASE_CHIN = { anchorX: 540, anchorY: (0.333 + 0.16) * 1920 };
/** The preview portrait's face (LightPortrait: 410×520 px at 540×760). */
const PREVIEW_FACE: FaceBox = { cx: 0.5, cy: 760 / 1920, w: 410 / 1080, h: 520 / 1920 };

const insideSafe = (box: { x: number; y: number; w: number; h: number }) => {
  const zone = CAPTION_SAFE_ZONE.vertical;
  return (
    box.x * 1080 >= zone.left - 0.5 &&
    (box.x + box.w) * 1080 <= zone.right + 0.5 &&
    box.y * 1920 >= zone.top - 0.5 &&
    (box.y + box.h) * 1920 <= zone.bottom + 0.5
  );
};

test("family H registers its eight blocks with defaults that parse and durations that match", () => {
  assert.deepEqual(items.map((entry) => entry.id).sort(), [...IDS].sort());
  for (const id of IDS) {
    const entry = item(id);
    assert.ok(["typography", "effects"].includes(entry.category), `${id} category`);
    const parsed = entry.schema.parse({});
    assert.deepEqual(parsed, entry.defaultProps, `${id} defaults parse`);
    assert.equal(entry.durationForProps?.(entry.defaultProps), entry.durationInFrames, `${id} duration`);
    assert.ok(entry.cues, `${id} has cues`);
    hero(entry.cues!(entry.defaultProps));
  }
});

test("short freeze and glitch demos include setup and recovery on the preview clock only", () => {
  for (const id of ["acc-pause-point", "acc-pause-point-arrow", "acc-uninstall", "acc-uninstall-slices"]) {
    const entry = item(id);
    const rawCue = hero(entry.cues!(entry.defaultProps));
    assert.ok(entry.previewLead && entry.previewTail, id);
    assert.ok(rawCue >= 0 && rawCue < entry.durationInFrames, id);
    assert.equal(previewDuration(entry), entry.durationInFrames + entry.previewLead + entry.previewTail, id);
  }
  for (const id of [
    "acc-tape-label",
    "acc-scribble",
    "acc-pause-point-arrow",
    "acc-uninstall-slices",
    "acc-logo-link",
    "acc-sticker-pop",
  ]) {
    const entry = item(id);
    assert.ok(entry.previewComponent, id);
    assert.notEqual(entry.previewComponent, entry.component, id);
  }
});

test("every block carries family, beats from BeatKindSchema, intensity and a showcase; camera layer iff cameraAt", () => {
  for (const id of IDS) {
    const entry = item(id);
    const overlay = entry.overlay;
    assert.ok(overlay, `${id} has overlay metadata`);
    assert.equal(overlay.family, "accents");
    assert.ok(overlay.beats?.length, `${id} has beats`);
    for (const beat of overlay.beats!) assert.ok(BeatKindSchema.safeParse(beat).success, `${id}: ${beat}`);
    assert.ok(overlay.intensity && overlay.intensity[0] >= 1 && overlay.intensity[1] <= 5);
    const show = overlay.showcase!;
    assert.ok(show.atSec! >= 1 && show.atSec! <= 8, `${id} showcase second`);
    assert.ok(show.durationSec! > 0);
    assert.equal(overlay.layers.includes("camera"), Boolean(entry.cameraAt), `${id} camera layer iff cameraAt`);
    assert.equal(overlay.ui, undefined, `${id} sets no ui`);
    for (const pair of [...(overlay.pairsWith ?? []), ...(overlay.avoidWith ?? [])])
      assert.notEqual(pair, id, `${id} does not pair with itself`);
  }
});

test("anchored accents sit inside the safe zone and off the face, at defaults and in their showcase", () => {
  for (const id of IDS) {
    const entry = item(id);
    const overlay = entry.overlay!;
    if (!entry.overlayBox) continue;
    assert.deepEqual(overlay.box, entry.overlayBox(entry.defaultProps), `${id} default box`);
    const atRest = entry.overlayBox(entry.defaultProps);
    assert.ok(insideSafe(atRest), `${id} default box in the safe zone`);
    assert.equal(boxMeetsFace(atRest, PREVIEW_FACE), false, `${id} default box off the preview face`);
    const shown = entry.schema.parse({ ...entry.defaultProps, ...overlay.showcase!.props, ...SHOWCASE_CHIN });
    const box = entry.overlayBox(shown);
    assert.ok(insideSafe(box), `${id} showcase box in the safe zone`);
    assert.equal(boxMeetsFace(box, SHOWCASE_FACE), false, `${id} showcase box off the face`);
  }
  // Off-frame anchors (a shoulder of a tight shot) are pulled back into the safe zone.
  const placed = placeInSafe({ anchorX: 1305, anchorY: 1250, offsetX: 0, offsetY: 0 }, 300, 100);
  assert.ok(placed.x + 150 <= CAPTION_SAFE_ZONE.vertical.right);
  for (const shape of SCRIBBLE_SHAPES) {
    const box = scribbleBox(scribbleSchema.parse({ shape, anchorX: 1305, anchorY: 1250 }));
    assert.ok(insideSafe(box), `scribble ${shape} clamps`);
  }
});

test("each accent starts invisible and reads within 6 frames, hero cue on its landing", () => {
  const tape = tapeLabelDefaults;
  assert.equal(tapeLabelState(-1, tape).opacity, 0);
  assert.ok(hero(tapeLabelCues(tape)) <= 6);
  assert.ok(tapeLabelState(Math.min(6, hero(tapeLabelCues(tape))), tape).opacity >= 0.95);
  assert.ok(Math.abs(tapeLabelState(hero(tapeLabelCues(tape)), tape).scale - 1) < 1e-6, "tape lands at full size");

  const sc = scribbleDefaults;
  assert.equal(scribbleState(-1, sc).drawn, 0);
  assert.ok(scribbleState(0, sc).drawn < 0.6, "the mark draws, it does not appear");
  assert.ok(hero(scribbleCues(sc)) <= 6);
  assert.ok(scribbleState(4, sc).drawn >= 0.85, "mostly drawn by frame 4");
  assert.equal(scribbleState(hero(scribbleCues(sc)), sc).drawn, 1);

  const arrow = pausePointArrowDefaults;
  assert.equal(pausePointArrowState(-1, arrow).opacity, 0);
  assert.ok(hero(pausePointArrowCues(arrow)) <= 6);
  assert.equal(pausePointArrowState(hero(pausePointArrowCues(arrow)), arrow).drawn, 1);

  const pill = logoLinkDefaults;
  assert.equal(logoLinkState(-1, pill).opacity, 0);
  assert.ok(hero(logoLinkCues(pill)) <= 6);
  const landed = logoLinkState(hero(logoLinkCues(pill)), pill);
  assert.ok(Math.abs(landed.slide) < 0.5 && landed.opacity === 1);

  const sticker = stickerPopDefaults;
  assert.equal(stickerPopState(-1, sticker).scale, 0);
  assert.ok(hero(stickerPopCues(sticker)) <= 6);
  const peak = Math.max(...Array.from({ length: sticker.popFrames }, (_, f) => stickerPopState(f, sticker).scale));
  assert.ok(peak > 1.02, "the sticker overshoots once");
  assert.ok(Math.abs(stickerPopState(sticker.popFrames, sticker).scale - 1) < 1e-6);
});

test("accents leave cleanly: the last frame is gone or fading, never stuck", () => {
  for (const id of ["acc-tape-label", "acc-scribble", "acc-pause-point-arrow", "acc-logo-link", "acc-sticker-pop"]) {
    const entry = item(id);
    const end = entry.durationInFrames;
    // The last rendered frame is end-1: past the middle of the exit, so it is clearly going.
    const states: Record<string, (f: number) => { opacity: number }> = {
      "acc-tape-label": (f) => tapeLabelState(f, tapeLabelDefaults),
      "acc-scribble": (f) => scribbleState(f, scribbleDefaults),
      "acc-pause-point-arrow": (f) => pausePointArrowState(f, pausePointArrowDefaults),
      "acc-logo-link": (f) => logoLinkState(f, logoLinkDefaults),
      "acc-sticker-pop": (f) => stickerPopState(f, stickerPopDefaults),
    };
    assert.ok(states[id]!(end).opacity <= 1e-6, `${id} gone at its end`);
    assert.ok(states[id]!(end - 1).opacity < 0.5, `${id} fading on its last frame`);
  }
});

test("acc-pause-point freezes the first frame, desaturates and stays under 2x with a punch-in", () => {
  const p = pausePointDefaults;
  const first = pausePointAt(0, p);
  assert.equal(first.freeze, 0);
  assert.match(first.filter ?? "", /saturate\(/);
  for (let f = 0; f < p.holdFrames; f++) {
    const state = pausePointAt(f, p);
    assert.equal(state.freeze, 0, "held on the block's first frame throughout");
    assert.ok(combineCameras([state, { scale: 1.1, x: 0, y: 0 }]).scale < 2);
  }
  assert.equal(pausePointAt(p.holdFrames, p).freeze, undefined, "live again after the block");
  assert.deepEqual(pausePointAt(7, p), pausePointAt(7, p));
});

test("acc-uninstall: seeded, at most 8 frames of distortion, level brightness, never repeated flashes", () => {
  const p = uninstallDefaults;
  assert.ok(p.glitchFrames <= UNINSTALL_MAX_FRAMES);
  assert.throws(() => item("acc-uninstall").schema.parse({ glitchFrames: 9 }));
  let distorted = 0;
  for (let f = -2; f < 30; f++) {
    const state = uninstallAt(f, p);
    if (state.x !== 0 || state.filter) distorted += 1;
    assert.doesNotMatch(state.filter ?? "", /brightness|invert/, "no brightness change, so no strobe");
    assert.ok(combineCameras([state, { scale: 1.1, x: 0, y: 0 }]).scale < 2);
  }
  assert.ok(distorted <= UNINSTALL_MAX_FRAMES);
  assert.deepEqual(uninstallAt(3, p), uninstallAt(3, p), "deterministic");
  assert.notDeepEqual(uninstallAt(1, p), uninstallAt(1, { ...p, seed: "other" }), "seeded");
  // On twos: frames 0 and 1 share a pose, frame 2 has a new one.
  assert.deepEqual(uninstallAt(0, p), uninstallAt(1, p));
  const s = uninstallSlicesDefaults;
  let tornFrames = 0;
  for (let f = 0; f < 30; f++) if (uninstallBands(f, s).length) tornFrames += 1;
  assert.ok(tornFrames <= UNINSTALL_MAX_FRAMES);
  assert.deepEqual(uninstallBands(2, s), uninstallBands(2, s));
  for (const band of uninstallBands(0, s)) assert.ok(band.y >= 0 && band.y + band.h <= 1920);
  for (let f = 0; f < s.glitchFrames; f++)
    for (const band of uninstallBands(f, s)) {
      assert.ok(band.h <= 52, "thin tears, never a slab across the face");
      assert.ok(Math.abs(band.hue) <= 14, "a small hue slip: skin never turns olive or pink");
    }
});

test("cut-flash is one pulse peaking on the cut; match-cut meets at the same scale on both sides", () => {
  assert.equal(cutFlashOpacity(0, 0.85), 0);
  assert.equal(cutFlashOpacity(1, 0.85), 0);
  assert.equal(cutFlashOpacity(CUT_FLASH_PEAK, 0.85), 0.85);
  let rising = true;
  let turns = 0;
  for (let i = 1; i <= 40; i++) {
    const up = cutFlashOpacity(i / 40, 1) >= cutFlashOpacity((i - 1) / 40, 1);
    if (up !== rising) turns += 1;
    rising = up;
  }
  assert.equal(turns, 1, "a single rise and fall");
  const o = { originX: 0.5, originY: 0.34, toX: 0.55, toY: 0.3, scale: 1.22, maxBlur: 9 };
  const out = matchCutState(MATCH_CUT_PEAK, "exiting", o);
  const into = matchCutState(MATCH_CUT_PEAK, "entering", o);
  assert.ok(Math.abs(out.scale - into.scale) < 1e-9, "same scale at the cut");
  // The two faces land on the same point: origin + offset on one side equals the incoming face + its offset.
  assert.ok(Math.abs(o.originX + out.x - (o.toX + into.x)) < 1e-9);
  assert.ok(Math.abs(o.originY + out.y - (o.toY + into.y)) < 1e-9);
  const rest = matchCutState(1, "entering", o);
  assert.ok(Math.abs(rest.scale - 1) < 1e-9 && rest.blur === 0 && rest.x === 0);
  assert.equal(matchCutState(0, "exiting", o).scale, 1);
  assert.ok(matchCutState(MATCH_CUT_PEAK, "exiting", { ...o, scale: 5 }).scale * 1.1 < 2, "capped under 2x");
});

test("scribble strokes are seeded and stable", () => {
  for (const shape of SCRIBBLE_SHAPES) {
    const p = scribbleSchema.parse({ shape });
    assert.deepEqual(scribbleStrokes(p), scribbleStrokes(p));
    assert.notDeepEqual(scribbleStrokes(p), scribbleStrokes({ ...p, seed: "other" }));
  }
});
test("editorial accents resolve on the cue, hold, then clear completely", () => {
  const p = editorialSchema.parse({ text: "СМЫСЛ", holdFrames: 32 });
  assert.equal(editorialState(-1, p).opacity, 0);
  assert.deepEqual(editorialState(p.inFrames, p), { enter: 1, leave: 0, opacity: 1 });
  assert.equal(editorialState(p.inFrames + p.holdFrames, p).leave, 0);
  assert.equal(editorialState(editorialFrames(p), p).opacity, 0);
  assert.equal(editorialSchema.safeParse({ text: "  " }).success, false);
});
