import { defineItem, type LibraryItem } from "../../types";
import {
  ShardAssemble,
  shardAssembleCues,
  shardAssembleDefaults,
  shardAssembleFrames,
  shardAssembleSchema,
} from "./ShardAssemble";
import {
  DominoTopple,
  dominoToppleCues,
  dominoToppleDefaults,
  dominoToppleFrames,
  dominoToppleSchema,
} from "./DominoTopple";

const BASE = "src/motion/library/typography/fx";
const INSPIRED = "Agent Bros. type effects plan 2026-12 (behaviour spec, clean-room)";

/** Group physical of the type effects plan (docs/type-effects-plan.md). */
export const items: LibraryItem[] = [
  defineItem({
    id: "type-shard-assemble",
    category: "typography",
    title: "Shard assemble",
    description:
      "A headline assembles from glass shards: each glyph is cut into 4–7 seeded triangles that fly in tilting through 3D and land with a tiny overshoot, a bright line traces the seams once and the word holds whole and crisp; `exit: \"shatter\"` bursts it from an impact point and lets the pieces fall. For a reveal about clarity, precision or fragility; `material: \"solid\"` for flat ink.",
    tags: ["shards", "glass", "assemble", "shatter", "break", "3d", "physical", "headline", "reveal", "fragile", "precision"],
    component: ShardAssemble,
    schema: shardAssembleSchema,
    defaultProps: shardAssembleDefaults,
    durationInFrames: shardAssembleFrames(shardAssembleDefaults),
    durationForProps: shardAssembleFrames,
    formats: ["landscape", "vertical"],
    inspiredBy: [INSPIRED],
    importPath: `${BASE}/ShardAssemble`,
    cues: shardAssembleCues,
  }),
  defineItem({
    id: "type-domino-topple",
    category: "typography",
    title: "Domino topple",
    description:
      "Letters stand as slabs; a push tips the first about its baseline corner, it strikes the next and the word topples like dominoes, each letter leaning on the next and the last lying flat, with a short contact shadow; after a rest the letters spring back up in reverse order, or `rebuild: \"swap\"` raises `nextText`. For momentum, a knock-on effect or one action setting off many.",
    tags: ["domino", "topple", "chain reaction", "physical", "fall", "rebuild", "momentum", "letters", "knock-on", "swap"],
    component: DominoTopple,
    schema: dominoToppleSchema,
    defaultProps: dominoToppleDefaults,
    durationInFrames: dominoToppleFrames(dominoToppleDefaults),
    durationForProps: dominoToppleFrames,
    formats: ["landscape", "vertical"],
    inspiredBy: [INSPIRED],
    importPath: `${BASE}/DominoTopple`,
    cues: dominoToppleCues,
  }),
];
