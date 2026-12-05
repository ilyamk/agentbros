import { defineItem, type LibraryItem, type LibraryOverlay } from "../types";
import { SAMPLE_ITEMS } from "./behind-arrays/array-plan";
import {
  BehindCarousel,
  behindCarouselBox,
  behindCarouselCues,
  behindCarouselDefaults,
  behindCarouselFrames,
  behindCarouselSchema,
} from "./behind-arrays/Carousel";
import {
  BehindFanBuild,
  behindFanBuildBox,
  behindFanBuildCues,
  behindFanBuildDefaults,
  behindFanBuildFrames,
  behindFanBuildSchema,
} from "./behind-arrays/FanBuild";
import {
  BehindLineup,
  behindLineupBox,
  behindLineupCues,
  behindLineupDefaults,
  behindLineupFrames,
  behindLineupSchema,
} from "./behind-arrays/Lineup";
import {
  BehindOrbit,
  behindOrbitBox,
  behindOrbitCues,
  behindOrbitDefaults,
  behindOrbitFrames,
  behindOrbitSchema,
} from "./behind-arrays/Orbit";
import {
  BehindPhoneFan,
  behindPhoneFanBox,
  behindPhoneFanCues,
  behindPhoneFanDefaults,
  behindPhoneFanFrames,
  behindPhoneFanSchema,
} from "./behind-arrays/PhoneFan";
import {
  BehindProfileWall,
  behindProfileWallBox,
  behindProfileWallCues,
  behindProfileWallDefaults,
  behindProfileWallFrames,
  behindProfileWallSchema,
} from "./behind-arrays/ProfileWall";

/**
 * Reel FX family C: Arrays behind the subject: orbit, carousel, fan build, profile wall, phone fan, line-up.
 * Block files live in ./behind-arrays/; register each block here with `defineItem`, never in a category index. Import only
 * block files and shared helpers, never a category `index.ts` (it imports this file) or three.js.
 *
 * Every block draws on the `behind-subject` layer: the timeline redraws the speaker through the subject matte over it,
 * so head and shoulders stay in front. Each takes the face centre (`anchorX`/`anchorY`, the `face` anchor) and the face
 * width (`faceWidth`, px), and keeps its items inside the organic safe zone.
 */

const IDEA = (move: string) => `Reel FX (docs/reel-fx.md): ${move} (claude-reel-effects family, idea only, no code)`;
const BASE = "src/motion/library/reel/behind-arrays";
const BEHIND_LAYER = "src/motion/library/typography/BehindPopWord (behind-subject layer, matte in front)";
const USAGE = (extra: string) =>
  `Timeline overlay on layer behind-subject with ground "transparent", anchor face (fills anchorX/anchorY); set faceWidth to the speaker's face width in px (fx-context.md gives it as a share of the width). ${extra}`;
/** The face width on the fx-showcase stock clip, px at 1080 wide. */
const SHOWCASE_FACE = 500;

/** The family's overlay metadata: behind the subject, anchored on the face, shown for the block's whole run. */
const behind = (
  o: Pick<LibraryOverlay, "beats" | "intensity" | "class" | "box" | "ticks" | "pairsWith" | "avoidWith"> & {
    props?: Record<string, unknown>;
    frames: number;
  },
): LibraryOverlay => ({
  family: "behind-arrays",
  layers: ["behind-subject"],
  needsSubject: true,
  anchorProps: { x: "anchorX", y: "anchorY", scale: "faceWidth", headRise: "headRise" },
  class: o.class,
  beats: o.beats,
  intensity: o.intensity,
  box: o.box,
  ...(o.ticks ? { ticks: o.ticks } : {}),
  ...(o.pairsWith ? { pairsWith: o.pairsWith } : {}),
  avoidWith: [
    ...(o.avoidWith ?? []),
    "behind-pop-word",
    ...[
      "behind-orbit",
      "behind-carousel",
      "behind-fan-build",
      "behind-profile-wall",
      "behind-phone-fan",
      "behind-lineup",
    ],
  ],
  showcase: { props: { faceWidth: SHOWCASE_FACE, ...o.props }, atSec: 1.5, durationSec: o.frames / 30, anchor: "face" },
});
/** Drops the block's own id from its avoid list. */
const own = (id: string, overlay: LibraryOverlay): LibraryOverlay => ({
  ...overlay,
  avoidWith: overlay.avoidWith?.filter((other) => other !== id),
});

/** On the close-up stock clip the head leaves ~150 px of safe width each side: showcases use the frame's width. */
const orbitShow = { tileWidth: 180, radius: 1, items: SAMPLE_ITEMS.slice(0, 5), bounds: "frame" };
const carouselShow = { chosen: 4 };
const fanShow = { bounds: "frame" };
const lineupShow = { cardWidth: 140, bounds: "frame" };
/** Dated iOS screenshots of the fx-showcase project (git-ignored reference-ui assets), as the plan's real screens. */
const REEL_UI = "projects/fx-showcase/assets/reference-ui/reel-ui";
const phoneShow = {
  screens: [
    { tint: "#f2f2f7", src: `${REEL_UI}/ios-toggles-2026-12-05.png` },
    { tint: "#ffffff", src: `${REEL_UI}/imessage-2026-12-05.png` },
    { tint: "#9db4c8", src: `${REEL_UI}/ios-widgets-2026-12-05.png` },
  ],
  phoneWidth: 230,
  bounds: "frame",
};

export const items: LibraryItem[] = [
  defineItem({
    id: "behind-orbit",
    category: "scenes",
    title: "Tiles orbit behind the speaker's head",
    description:
      "Five to eight labelled tiles come out from behind the speaker's head and orbit it on a tilted ellipse, the far arc smaller and dimmer, the head covering each tile as it crosses; they fall back behind the head at the end. For a run of examples or an 'all of these' line; once per reel.",
    tags: ["orbit", "ring", "tiles", "behind the head", "behind subject", "list", "examples", "reel", "footage"],
    component: BehindOrbit,
    schema: behindOrbitSchema,
    defaultProps: behindOrbitDefaults,
    durationInFrames: behindOrbitFrames(behindOrbitDefaults),
    durationForProps: behindOrbitFrames,
    formats: ["vertical"],
    inspiredBy: [
      IDEA("items orbiting behind the speaker's head"),
      "src/motion/library/effects/OrbitRing (orbitPoints: tipped ellipse with perspective)",
      BEHIND_LAYER,
    ],
    importPath: `${BASE}/Orbit`,
    usage: USAGE("items: 5–8 { label, icon, color }, one-word labels."),
    cues: behindOrbitCues,
    overlay: own(
      "behind-orbit",
      behind({
        beats: ["example", "list-item", "list", "explanation"],
        intensity: [3, 5],
        class: "major",
        box: behindOrbitBox(behindOrbitDefaults),
        props: orbitShow,
        frames: behindOrbitFrames(behindOrbitSchema.parse(orbitShow)),
      }),
    ),
    overlayBox: behindOrbitBox,
  }),
  defineItem({
    id: "behind-carousel",
    category: "scenes",
    title: "Strip of tiles slides behind the speaker",
    description:
      "A horizontal strip of labelled tiles slides in behind the speaker's head and neck and stops with the chosen tile above one shoulder; the chosen tile lifts with an accent ring while the rest dim. For 'out of all these, this one': a pick from a list, or one option compared with others.",
    tags: [
      "carousel",
      "strip",
      "slide",
      "pick",
      "choice",
      "behind the head",
      "behind subject",
      "comparison",
      "reel",
      "footage",
    ],
    component: BehindCarousel,
    schema: behindCarouselSchema,
    defaultProps: behindCarouselDefaults,
    durationInFrames: behindCarouselFrames(behindCarouselDefaults),
    durationForProps: behindCarouselFrames,
    formats: ["vertical"],
    inspiredBy: [IDEA("a carousel of cards passing behind the speaker"), BEHIND_LAYER],
    importPath: `${BASE}/Carousel`,
    usage: USAGE("items: 3–8 tiles, chosen: the index that stops above the shoulder, side: left or right."),
    cues: behindCarouselCues,
    overlay: own(
      "behind-carousel",
      behind({
        beats: ["list-item", "comparison"],
        intensity: [3, 5],
        class: "major",
        box: behindCarouselBox(behindCarouselDefaults),
        props: carouselShow,
        frames: behindCarouselFrames(behindCarouselSchema.parse(carouselShow)),
      }),
    ),
    overlayBox: behindCarouselBox,
  }),
  defineItem({
    id: "behind-fan-build",
    category: "scenes",
    title: "Cards fan out from behind the head, one per item",
    description:
      "Labelled cards slide out from behind the speaker's head one at a time and fan into an arc around it, each landing on its own frame: one per spoken item when a plan gives ticks. For a list said aloud (steps, ingredients, reasons), up to eight items.",
    tags: [
      "fan",
      "cards",
      "arc",
      "build",
      "list",
      "steps",
      "ticks",
      "behind the head",
      "behind subject",
      "reel",
      "footage",
    ],
    component: BehindFanBuild,
    schema: behindFanBuildSchema,
    defaultProps: behindFanBuildDefaults,
    durationInFrames: behindFanBuildFrames(behindFanBuildDefaults),
    durationForProps: behindFanBuildFrames,
    formats: ["vertical"],
    inspiredBy: [IDEA("cards fanning out from behind the speaker"), BEHIND_LAYER],
    importPath: `${BASE}/FanBuild`,
    usage: USAGE("items: 2–8 cards; ticks: each card's landing frame (the plan's ticks, one per spoken item)."),
    cues: behindFanBuildCues,
    overlay: own(
      "behind-fan-build",
      behind({
        beats: ["list-item", "list"],
        intensity: [2, 5],
        class: "major",
        ticks: "ticks",
        box: behindFanBuildBox(behindFanBuildDefaults),
        props: fanShow,
        frames: behindFanBuildFrames(behindFanBuildSchema.parse(fanShow)),
      }),
    ),
    overlayBox: behindFanBuildBox,
  }),
  defineItem({
    id: "behind-profile-wall",
    category: "scenes",
    title: "Wall of profile circles behind the speaker",
    description:
      "A wall of avatar-like circles (coloured rings, a generic person glyph, initials on up to eight) spreads out from behind the speaker's head to fill the wall, then pulses in waves running outward. For a crowd: an audience, a community, 'thousands of people'; put the sourced number in captions or a data block.",
    tags: [
      "crowd",
      "audience",
      "community",
      "avatars",
      "profiles",
      "wall",
      "pulse",
      "behind subject",
      "number",
      "hook",
      "reel",
      "footage",
    ],
    component: BehindProfileWall,
    schema: behindProfileWallSchema,
    defaultProps: behindProfileWallDefaults,
    durationInFrames: behindProfileWallFrames(behindProfileWallDefaults),
    durationForProps: behindProfileWallFrames,
    formats: ["vertical"],
    inspiredBy: [IDEA("a wall of profiles behind the speaker"), BEHIND_LAYER],
    importPath: `${BASE}/ProfileWall`,
    usage: USAGE("featured: up to 8 initials; columns and rows set the crowd's density."),
    cues: behindProfileWallCues,
    overlay: own(
      "behind-profile-wall",
      behind({
        beats: ["number", "hook", "proof"],
        intensity: [3, 5],
        class: "major",
        box: behindProfileWallBox(behindProfileWallDefaults),
        frames: behindProfileWallFrames(behindProfileWallDefaults),
      }),
    ),
    overlayBox: behindProfileWallBox,
  }),
  defineItem({
    id: "behind-phone-fan",
    category: "scenes",
    title: "Phones fan out behind the speaker",
    description:
      "Three to five generic phone frames (plain bodies, no real device's features) rise from behind the speaker's head and fan out around it, the centre one first; each screen is a tint or the product's real, dated screenshot (`screens[].src`). For an app or product that lives on phones, or 'on every device'.",
    tags: [
      "phones",
      "devices",
      "fan",
      "app",
      "product",
      "mobile",
      "behind the head",
      "behind subject",
      "reel",
      "footage",
    ],
    component: BehindPhoneFan,
    schema: behindPhoneFanSchema,
    defaultProps: behindPhoneFanDefaults,
    durationInFrames: behindPhoneFanFrames(behindPhoneFanDefaults),
    durationForProps: behindPhoneFanFrames,
    formats: ["vertical"],
    inspiredBy: [IDEA("phones fanning out behind the speaker"), BEHIND_LAYER],
    importPath: `${BASE}/PhoneFan`,
    usage: USAGE("screens: 3–5 tints, one per phone."),
    cues: behindPhoneFanCues,
    overlay: own(
      "behind-phone-fan",
      behind({
        beats: ["example", "product-demo", "explanation"],
        intensity: [3, 5],
        class: "major",
        box: behindPhoneFanBox(behindPhoneFanDefaults),
        props: phoneShow,
        frames: behindPhoneFanFrames(behindPhoneFanSchema.parse(phoneShow)),
      }),
    ),
    overlayBox: behindPhoneFanBox,
  }),
  defineItem({
    id: "behind-lineup",
    category: "scenes",
    title: "Line-up of tall cards rises behind the shoulders",
    description:
      "A row of tall labelled cards rises from behind the speaker's shoulders one after another, labels on top, then the chosen card lifts higher with an accent ring while the rest dim. For options compared (plans, tools, candidates) and the pick; cards can rise on the plan's ticks.",
    tags: [
      "line-up",
      "cards",
      "options",
      "compare",
      "pick",
      "ranking",
      "rise",
      "behind subject",
      "comparison",
      "reel",
      "footage",
    ],
    component: BehindLineup,
    schema: behindLineupSchema,
    defaultProps: behindLineupDefaults,
    durationInFrames: behindLineupFrames(behindLineupDefaults),
    durationForProps: behindLineupFrames,
    formats: ["vertical"],
    inspiredBy: [IDEA("a line-up of cards rising behind the speaker"), BEHIND_LAYER],
    importPath: `${BASE}/Lineup`,
    usage: USAGE("items: 2–8 cards, chosen: the index that lifts; ticks: each card's rise frame."),
    cues: behindLineupCues,
    overlay: own(
      "behind-lineup",
      behind({
        beats: ["comparison", "list-item"],
        intensity: [3, 5],
        class: "major",
        ticks: "ticks",
        box: behindLineupBox(behindLineupDefaults),
        props: lineupShow,
        frames: behindLineupFrames(behindLineupSchema.parse(lineupShow)),
      }),
    ),
    overlayBox: behindLineupBox,
  }),
];
