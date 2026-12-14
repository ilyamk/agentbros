import { defineItem, type LibraryItem } from "../../types";
import { ElasticStretch, elasticStretchCues, elasticStretchDefaults, elasticStretchFrames, elasticStretchSchema } from "./ElasticStretch";
import { GlitchHit, glitchHitCues, glitchHitDefaults, glitchHitFrames, glitchHitSchema } from "./GlitchHit";
import { GlyphRipple, glyphRippleCues, glyphRippleDefaults, glyphRippleFrames, glyphRippleSchema } from "./GlyphRipple";
import { ScatterReturn, scatterReturnCues, scatterReturnDefaults, scatterReturnFrames, scatterReturnSchema } from "./ScatterReturn";
import { SliceFall, sliceFallCues, sliceFallDefaults, sliceFallFrames, sliceFallSchema } from "./SliceFall";

const BASE = "src/motion/library/typography/fx";
const INSPIRED = "Agent Bros. type effects plan 2026-12 (behaviour spec, clean-room)";

/** Group break-up of the type effects plan (docs/type-effects-plan.md, second batch). */
export const items: LibraryItem[] = [
  defineItem({
    id: "type-glitch-hit",
    category: "typography",
    title: "Glitch hit",
    description:
      "A clean word glitches on the beat: at each hit it tears into 3–6 horizontal bands that jump sideways on twos with red and cyan copies split apart, one band flicks to scrambled glyphs and a scan line flashes; between hits it is perfectly still and clean. For a drop, an error, a hacked or lost signal; `intensity` 1–3.",
    tags: ["glitch", "rgb split", "chromatic", "scan line", "beat", "hit", "digital", "error", "signal", "tear", "headline"],
    component: GlitchHit,
    schema: glitchHitSchema,
    defaultProps: glitchHitDefaults,
    durationInFrames: glitchHitFrames(glitchHitDefaults),
    durationForProps: glitchHitFrames,
    formats: ["vertical", "landscape"],
    inspiredBy: [INSPIRED],
    importPath: `${BASE}/GlitchHit`,
    cues: glitchHitCues,
  }),
  defineItem({
    id: "type-scatter-return",
    category: "typography",
    title: "Scatter return",
    description:
      "On an impulse the letters burst outward from a point, spinning and slowing by drag, then spring back to their places with a slight overshoot, each a frame or two apart, and the word holds whole; `mode: \"breath\"` drifts them gently apart and back instead. For an impact, a jolt of energy, a word that will not stay together.",
    tags: ["scatter", "burst", "explode", "spring", "return", "letters", "impact", "energy", "physics", "breath", "headline"],
    component: ScatterReturn,
    schema: scatterReturnSchema,
    defaultProps: scatterReturnDefaults,
    durationInFrames: scatterReturnFrames(scatterReturnDefaults),
    durationForProps: scatterReturnFrames,
    formats: ["vertical", "landscape"],
    inspiredBy: [INSPIRED],
    importPath: `${BASE}/ScatterReturn`,
    cues: scatterReturnCues,
  }),
  defineItem({
    id: "type-slice-fall",
    category: "typography",
    title: "Slice fall",
    description:
      "A thin bright line cuts across the word at an angle; the part below slips along the cut and falls away, tipping and fading, leaving the top half; after a rest it rises back and snaps in with a flash along the seam, or (`rebuild: false`) stays gone. For a price cut, a split, a clean break or a before and after.",
    tags: ["slice", "cut", "split", "fall", "break", "seam", "price cut", "sale", "sharp", "headline", "rebuild"],
    component: SliceFall,
    schema: sliceFallSchema,
    defaultProps: sliceFallDefaults,
    durationInFrames: sliceFallFrames(sliceFallDefaults),
    durationForProps: sliceFallFrames,
    formats: ["vertical", "landscape"],
    inspiredBy: [INSPIRED],
    importPath: `${BASE}/SliceFall`,
    cues: sliceFallCues,
  }),
  defineItem({
    id: "type-elastic-stretch",
    category: "typography",
    title: "Elastic stretch",
    description:
      "A word is grabbed at one end and pulled like rubber: its letters stretch apart unevenly, widening most at the grabbed end and thinning a little, then it is released and snaps back with a damped wobble that compresses past rest once and settles still. `direction` left, right or up. For flexibility, tension and release, a playful bounce.",
    tags: ["elastic", "stretch", "rubber", "pull", "snap", "wobble", "bounce", "flexible", "playful", "tension", "headline"],
    component: ElasticStretch,
    schema: elasticStretchSchema,
    defaultProps: elasticStretchDefaults,
    durationInFrames: elasticStretchFrames(elasticStretchDefaults),
    durationForProps: elasticStretchFrames,
    formats: ["vertical", "landscape"],
    inspiredBy: [INSPIRED],
    importPath: `${BASE}/ElasticStretch`,
    cues: elasticStretchCues,
  }),
  defineItem({
    id: "type-glyph-ripple",
    category: "typography",
    title: "Glyph ripple",
    description:
      "Text set in a monospaced grid ripples like water: from seeded points at given frames rings spread across the grid, and as a crest passes each cell its glyph steps through a density ramp and back to its letter, brightening and lifting, over a faint field of dots; the first drop writes the text in and the words stay readable between rings. For a signal spreading, an idea that travels, data in motion.",
    tags: ["ripple", "ascii", "glyph", "grid", "monospace", "wave", "rings", "data", "signal", "spread", "tech", "water"],
    component: GlyphRipple,
    schema: glyphRippleSchema,
    defaultProps: glyphRippleDefaults,
    durationInFrames: glyphRippleFrames(glyphRippleDefaults),
    durationForProps: glyphRippleFrames,
    formats: ["vertical", "landscape"],
    inspiredBy: [INSPIRED],
    importPath: `${BASE}/GlyphRipple`,
    cues: glyphRippleCues,
  }),
];
