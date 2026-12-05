import { defineItem, type LibraryItem } from "../types";
import { GradeSwipe, gradeSwipeCues, gradeSwipeDefaults, gradeSwipeFrames, gradeSwipeSchema } from "./light/GradeSwipe";
import { DotReveal, dotRevealCues, dotRevealDefaults, dotRevealFrames, dotRevealSchema } from "./light/DotReveal";
import {
  FilmTimeline,
  filmTimelineBox,
  filmTimelineCues,
  filmTimelineDefaults,
  filmTimelineFrames,
  filmTimelineSchema,
} from "./light/FilmTimeline";
import { Spotlight, spotlightCues, spotlightDefaults, spotlightFrames, spotlightSchema } from "./light/Spotlight";
import {
  MoodGradePreview,
  moodGradeAt,
  moodGradeCues,
  moodGradeDefaults,
  moodGradeFrames,
  moodGradeSchema,
} from "./light/MoodGrade";

/**
 * Reel FX family D: Light and grade: spotlight, mood grades, before/after grade swipe, film timeline, dot reveal.
 * Block files live in ./light/; register each block here with `defineItem`, never in a category index. Import only
 * block files and shared helpers, never a category `index.ts` (it imports this file) or three.js.
 */

const IDEA = (what: string) => `Reel FX (docs/reel-fx.md): ${what} (claude-reel-effects family, idea only, no code)`;

export const items: LibraryItem[] = [
  defineItem({
    id: "fx-mood-grade",
    category: "effects",
    title: "Mood grade on the footage",
    description:
      "The speaker's own picture is regraded for a beat: moody (darker, flatter colour), bw (silver print), warm, cool or pop, eased in over a few frames, held and eased out; captions stay ungraded. Skin-safe looks (no hue shift that turns skin green or magenta). Use on a contrast or a before/after said in one take, at most one at a time.",
    tags: [
      "grade",
      "colour",
      "mood",
      "black and white",
      "warm",
      "cool",
      "pop",
      "filter",
      "contrast",
      "footage",
      "reel",
    ],
    component: MoodGradePreview,
    schema: moodGradeSchema,
    defaultProps: moodGradeDefaults,
    durationInFrames: moodGradeFrames(moodGradeDefaults),
    durationForProps: moodGradeFrames,
    formats: ["vertical", "square", "landscape"],
    inspiredBy: [
      IDEA("a mood grade on a contrast beat"),
      "src/motion/library/effects/GradeStepFlash (whole-frame grade as a state of the picture; here a held, eased look)",
    ],
    importPath: "src/motion/library/reel/light/MoodGrade",
    usage: "Timeline overlay on layer camera (no anchor). In scene code: moodGradeAt(frame, props) with cameraCss",
    cues: moodGradeCues,
    overlay: {
      family: "light",
      beats: ["contrast", "before-after", "story-turn", "emotion"],
      intensity: [2, 5],
      pairsWith: ["cam-punch", "cam-slow-push"],
      avoidWith: ["fx-grade-swipe"],
      showcase: { props: { look: "moody" }, atSec: 2.0, durationSec: 2.6 },
      layers: ["camera"],
      class: "camera",
    },
    cameraAt: (frame, p) => moodGradeAt(frame, p),
  }),
  defineItem({
    id: "fx-grade-swipe",
    category: "effects",
    title: "Before/after grade swipe",
    description:
      "A thin bright seam with a slider knob sweeps across the speaker's picture; the side it has passed is graded (bw, moody, warm, cool or pop) and the other stays as shot, with small BEFORE and AFTER pills at the top. It rests mid-frame for the comparison, then the grade fades back. For a before/after or a comparison said over one shot.",
    tags: ["before after", "comparison", "split", "seam", "slider", "grade", "swipe", "footage", "reel"],
    component: GradeSwipe,
    schema: gradeSwipeSchema,
    defaultProps: gradeSwipeDefaults,
    durationInFrames: gradeSwipeFrames(gradeSwipeDefaults),
    durationForProps: gradeSwipeFrames,
    formats: ["vertical"],
    inspiredBy: [
      IDEA("a before/after grade wipe"),
      "src/motion/library/effects/GradeStepFlash (graded plate states; here split by a seam through backdrop-filter)",
    ],
    importPath: "src/motion/library/reel/light/GradeSwipe",
    usage:
      'Timeline overlay on layer below-captions with ground "transparent" (directly over the picture: the graded side is a backdrop-filter)',
    cues: gradeSwipeCues,
    overlay: {
      family: "light",
      beats: ["before-after", "comparison", "contrast"],
      intensity: [2, 5],
      avoidWith: ["fx-mood-grade"],
      showcase: { props: { look: "bw" }, atSec: 2.0, durationSec: 2.7 },
      layers: ["below-captions"],
      class: "major",
    },
  }),
  defineItem({
    id: "fx-spotlight",
    category: "effects",
    title: "Spotlight on the speaker",
    description:
      "The frame around the speaker dims and loses colour while a soft warm pool opens on their face under a faint shaft of light, with an optional burst of seeded glitter specks around the pool on the hit (`glitter`). The face itself is never darkened. For a reveal, a hook or the moment the speaker becomes the point.",
    tags: ["spotlight", "light", "pool", "dim", "glitter", "sparkle", "reveal", "hook", "stage", "footage", "reel"],
    component: Spotlight,
    schema: spotlightSchema,
    defaultProps: spotlightDefaults,
    durationInFrames: spotlightFrames(spotlightDefaults),
    durationForProps: spotlightFrames,
    formats: ["vertical"],
    inspiredBy: [
      IDEA("a spotlight with glitter on the speaker"),
      "src/motion/library/backgrounds/SpotlightStudio (soft key pool and shaft of light in screen blend; here on footage, masked at the face)",
    ],
    importPath: "src/motion/library/reel/light/Spotlight",
    usage:
      'Timeline overlay on layer below-captions with ground "transparent", anchor face (directly over the picture: the dim is a masked backdrop-filter)',
    cues: spotlightCues,
    overlay: {
      family: "light",
      beats: ["reveal", "hook", "emotion", "punchline"],
      intensity: [2, 5],
      pairsWith: ["cam-slow-push", "cam-punch"],
      avoidWith: ["fx-dot-reveal", "fx-mood-grade"],
      showcase: { props: { radius: 480 }, atSec: 2.0, durationSec: 2.6, anchor: "face" },
      layers: ["below-captions"],
      class: "major",
      anchorProps: { x: "anchorX", y: "anchorY" },
    },
  }),
  defineItem({
    id: "fx-dot-reveal",
    category: "effects",
    title: "Halftone dot reveal",
    description:
      "A halftone dot screen blooms out of the speaker to the frame's edges (tiny dots near the face, near-solid print towards the corners), holds a beat and resolves away from the face outward into the clean picture. For a reveal or a hook in a print or editorial look; the face stays readable throughout.",
    tags: ["halftone", "dots", "print", "reveal", "hook", "bloom", "screen", "editorial", "footage", "reel"],
    component: DotReveal,
    schema: dotRevealSchema,
    defaultProps: dotRevealDefaults,
    durationInFrames: dotRevealFrames(dotRevealDefaults),
    durationForProps: dotRevealFrames,
    formats: ["vertical"],
    inspiredBy: [
      IDEA("a halftone dot reveal"),
      "src/motion/library/effects/HalftoneImage and flash-plan halftoneDotRadius (dot area follows darkness; here a dot field on footage)",
    ],
    importPath: "src/motion/library/reel/light/DotReveal",
    usage: 'Timeline overlay on layer below-captions with ground "transparent", anchor face',
    cues: dotRevealCues,
    overlay: {
      family: "light",
      beats: ["reveal", "hook", "transition"],
      intensity: [3, 5],
      avoidWith: ["fx-spotlight"],
      showcase: { atSec: 2.0, durationSec: 1.4, anchor: "face" },
      layers: ["below-captions", "above-captions"],
      class: "major",
      anchorProps: { x: "originX", y: "originY" },
    },
  }),
  defineItem({
    id: "fx-film-timeline",
    category: "effects",
    title: "Film strip timeline in the bottom third",
    description:
      'A dark film strip with sprocket holes slides into the bottom third; a red playhead with a running timecode sweeps over a row of illustrative frames (tinted blocks, not real footage), lighting the frame under it with a tick each. For an example, a "here\'s the edit" moment or a transition between parts of a story; it hides the captions while it shows.',
    tags: [
      "film strip",
      "timeline",
      "playhead",
      "timecode",
      "edit",
      "sprockets",
      "example",
      "transition",
      "footage",
      "reel",
    ],
    component: FilmTimeline,
    schema: filmTimelineSchema,
    defaultProps: filmTimelineDefaults,
    durationInFrames: filmTimelineFrames(filmTimelineDefaults),
    durationForProps: filmTimelineFrames,
    formats: ["vertical"],
    inspiredBy: [
      IDEA("a film-strip timeline with a playhead"),
      "src/motion/library/effects/FilmDamage (projected-film world: sprockets and frames as the motif, no damage)",
    ],
    importPath: "src/motion/library/reel/light/FilmTimeline",
    usage:
      'Timeline overlay on layer below-captions with ground "transparent", no anchor (its default sits in the bottom third inside the safe zone); the lower-third anchor point (y 5/6) is below the safe zone',
    cues: filmTimelineCues,
    overlay: {
      family: "light",
      beats: ["transition", "story-turn", "example", "product-demo", "explanation"],
      intensity: [2, 5],
      showcase: { atSec: 2.0, durationSec: 2.8 },
      layers: ["below-captions", "above-captions"],
      class: "major",
      yieldCaptions: "hide",
      anchorProps: { x: "anchorX", y: "anchorY" },
      box: filmTimelineBox(filmTimelineDefaults),
    },
    overlayBox: filmTimelineBox,
  }),
];
