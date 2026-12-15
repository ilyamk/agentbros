import { defineItem, type LibraryItem } from "../../types";
import { TextCube, textCubeCues, textCubeDefaults, textCubeFrames, textCubeSchema } from "./TextCube";
import { RibbonBand, ribbonBandCues, ribbonBandDefaults, ribbonBandFrames, ribbonBandSchema } from "./RibbonBand";
import { SilkBanner, silkBannerCues, silkBannerDefaults, silkBannerFrames, silkBannerSchema } from "./SilkBanner";
import { FlipSwap, flipSwapCues, flipSwapDefaults, flipSwapFrames, flipSwapSchema } from "./FlipSwap";

const BASE = "src/motion/library/typography/fx";
const SPEC = "Agent Bros. type effects plan 2026-12 (behaviour spec, clean-room)";

/** Group solid of the type effects plan (docs/type-effects-plan.md). */
export const items: LibraryItem[] = [
  defineItem({
    id: "type-text-cube",
    category: "typography",
    title: "Words on a turning cube",
    description:
      'A solid cube in CSS 3D carries one word per face (two to six); it holds each word square to the viewer, then makes a quarter turn with a slight tilt that settles back, faces darkening as they turn away, under a soft contact shadow. `axis: "x"` rolls up, `"y"` turns sideways; faces alternate two colours. For a short list of verbs, steps or values that should feel like one solid object.',
    tags: ["cube", "3d", "turn", "rotate", "roll", "words", "list", "steps", "solid", "object"],
    component: TextCube,
    schema: textCubeSchema,
    defaultProps: textCubeDefaults,
    durationInFrames: textCubeFrames(textCubeDefaults),
    durationForProps: textCubeFrames,
    formats: ["vertical", "landscape"],
    inspiredBy: [SPEC],
    importPath: `${BASE}/TextCube`,
    cues: textCubeCues,
  }),
  defineItem({
    id: "type-ribbon-band",
    category: "typography",
    title: "Text printed on a twisting ribbon",
    description:
      'A long band runs across the frame on a gentle S or a helix (`shape`) and twists about its own length; a repeated phrase printed on it scrolls along the band, letters squashing where it turns edge-on, the back darker with its text mirrored and dim, an optional second band behind at lower contrast. It draws in from the left, runs, then brakes to a still pose with the middle square to the viewer. For a slogan, a brand line or a loopable title strip.',
    tags: ["ribbon", "band", "twist", "3d", "marquee", "scroll", "slogan", "banner", "helix", "strip"],
    component: RibbonBand,
    schema: ribbonBandSchema,
    defaultProps: ribbonBandDefaults,
    durationInFrames: ribbonBandFrames(ribbonBandDefaults),
    durationForProps: ribbonBandFrames,
    formats: ["vertical", "landscape"],
    inspiredBy: [SPEC],
    importPath: `${BASE}/RibbonBand`,
    cues: ribbonBandCues,
  }),
  defineItem({
    id: "type-silk-banner",
    category: "typography",
    title: "Headline on fabric in a breeze",
    description:
      'A headline printed on soft cloth (or type alone with `clothColor: "none"`) ripples in a breeze: a travelling wave with slow noise lifts each column of cloth and the letters with it, folds lighter as they rise and darker in the troughs. A gust doubles the ripple for 20 frames; with `calm` the cloth settles flat and still for the final hold. For a soft, tactile title: fashion, textiles, comfort, a calm brand line.',
    tags: ["silk", "cloth", "fabric", "flag", "banner", "wave", "ripple", "breeze", "soft", "headline"],
    component: SilkBanner,
    schema: silkBannerSchema,
    defaultProps: silkBannerDefaults,
    durationInFrames: silkBannerFrames(silkBannerDefaults),
    durationForProps: silkBannerFrames,
    formats: ["vertical", "landscape"],
    inspiredBy: [SPEC],
    importPath: `${BASE}/SilkBanner`,
    cues: silkBannerCues,
  }),
  defineItem({
    id: "type-flip-swap",
    category: "typography",
    title: "Letters flip in 3D to the next word",
    description:
      "Each letter is a 3D card with the old letter on its front and the new on its back; the cards flip one after another, left to right, with a small bounce past the half-turn, darkening edge-on, while cards fold in or out and the line re-centres when the words differ in length. The last word lands in an accent and holds. For a word that swaps into the next, a list of names or a status that updates.",
    tags: ["flip", "3d", "letters", "cards", "split flap", "swap", "rotate", "word change", "status", "list"],
    component: FlipSwap,
    schema: flipSwapSchema,
    defaultProps: flipSwapDefaults,
    durationInFrames: flipSwapFrames(flipSwapDefaults),
    durationForProps: flipSwapFrames,
    formats: ["vertical", "landscape"],
    inspiredBy: [SPEC],
    importPath: `${BASE}/FlipSwap`,
    cues: flipSwapCues,
  }),
];
