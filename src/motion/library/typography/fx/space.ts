import { defineItem, type LibraryItem } from "../../types";
import {
  CylinderLines,
  cylinderLinesCues,
  cylinderLinesDefaults,
  cylinderLinesFrames,
  cylinderLinesSchema,
} from "./CylinderLines";
import { OrbitRings, orbitRingsCues, orbitRingsDefaults, orbitRingsFrames, orbitRingsSchema } from "./OrbitRings";
import { PathFlow, pathFlowCues, pathFlowDefaults, pathFlowFrames, pathFlowSchema } from "./PathFlow";
import { WaveLines, waveLinesCues, waveLinesDefaults, waveLinesFrames, waveLinesSchema } from "./WaveLines";

const BASE = "src/motion/library/typography/fx";
const SPEC = "Agent Bros. type effects plan 2026-12 (behaviour spec, clean-room)";

/** Group space of the type effects plan (docs/type-effects-plan.md). */
export const items: LibraryItem[] = [
  defineItem({
    id: "type-cylinder-lines",
    category: "typography",
    title: "Lines turning on a drum",
    description:
      'Three to ten lines sit on the face of a horizontal drum in CSS 3D; the drum turns line by line, each rising from below to the front and holding while the others dim and soften by angle, the front line in an accent. `mode: "land"` ends still on the last line; `"loop"` keeps turning. For a list of steps, features or claims that should read one at a time.',
    tags: ["drum", "cylinder", "3d", "list", "rotate", "turn", "steps", "features", "one at a time", "slot"],
    component: CylinderLines,
    schema: cylinderLinesSchema,
    defaultProps: cylinderLinesDefaults,
    durationInFrames: cylinderLinesFrames(cylinderLinesDefaults),
    durationForProps: cylinderLinesFrames,
    formats: ["vertical", "landscape"],
    inspiredBy: [SPEC],
    importPath: `${BASE}/CylinderLines`,
    cues: cylinderLinesCues,
  }),
  defineItem({
    id: "type-wave-lines",
    category: "typography",
    title: "Sea of text lines in swells",
    description:
      "Rows of repeated phrases fill the frame and every letter rides a travelling sine swell while a focus band drifts over them: rows near it are sharp, rows away blur and fade like depth of field. With `settle`, the swell calms to flat, the drift brakes and one hero row comes sharp, centred and accented. For an atmospheric opener or a mood line that should land out of motion.",
    tags: ["wave", "swell", "sea", "rows", "depth of field", "focus", "ambient", "settle", "repeat", "texture"],
    component: WaveLines,
    schema: waveLinesSchema,
    defaultProps: waveLinesDefaults,
    durationInFrames: waveLinesFrames(waveLinesDefaults),
    durationForProps: waveLinesFrames,
    formats: ["vertical", "landscape"],
    inspiredBy: [SPEC],
    importPath: `${BASE}/WaveLines`,
    cues: waveLinesCues,
  }),
  defineItem({
    id: "type-path-flow",
    category: "typography",
    title: "Text flowing along a curve",
    description:
      'A line of text set on an SVG curve (`arc`, `wave`, `spiral`, `s-curve` or a custom path) flows in from the curve\'s start, glyphs fading in at that edge, behind an optional thin guide line that draws ahead; `mode: "rest"` glides to a still, readable rest, `"marquee"` keeps a repeated phrase streaming. For a tagline that should feel like it travels, a route, a journey or a loop.',
    tags: ["path", "curve", "arc", "spiral", "wave", "flow", "marquee", "textPath", "journey", "tagline"],
    component: PathFlow,
    schema: pathFlowSchema,
    defaultProps: pathFlowDefaults,
    durationInFrames: pathFlowFrames(pathFlowDefaults),
    durationForProps: pathFlowFrames,
    formats: ["vertical", "landscape"],
    inspiredBy: [SPEC],
    importPath: `${BASE}/PathFlow`,
    cues: pathFlowCues,
  }),
  defineItem({
    id: "type-orbit-rings",
    category: "typography",
    title: "Text rings around a globe",
    description:
      "A shaded globe with one to three rings of repeated text orbiting it at different tilts and speeds; each glyph is projected from a 3D circle, so the far side passes behind the globe smaller and dimmer while the near side reads in front. Rings scale in one after another, then brake to a still end. For global reach, an ecosystem, or a brand world with several claims at once.",
    tags: ["orbit", "globe", "planet", "rings", "3d", "global", "world", "ecosystem", "rotate", "depth"],
    component: OrbitRings,
    schema: orbitRingsSchema,
    defaultProps: orbitRingsDefaults,
    durationInFrames: orbitRingsFrames(orbitRingsDefaults),
    durationForProps: orbitRingsFrames,
    formats: ["vertical", "landscape"],
    inspiredBy: [SPEC],
    importPath: `${BASE}/OrbitRings`,
    cues: orbitRingsCues,
  }),
];
