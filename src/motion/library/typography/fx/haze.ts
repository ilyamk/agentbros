import type { LibraryItem } from "../../types";
import { defineItem } from "../../types";
import { Condense, condenseCuesOf, condenseDefaults, condenseDuration, condenseSchema } from "./Condense";
import { NeonIgnite, neonIgniteCues, neonIgniteDefaults, neonIgniteDuration, neonIgniteSchema } from "./NeonIgnite";
import { LightSweep, lightSweepCues, lightSweepDefaults, lightSweepDuration, lightSweepSchema } from "./LightSweep";

const BASE = "src/motion/library/typography/fx";
const INSPIRED = "Agent Bros. type effects plan 2026-12 (behaviour spec, clean-room)";

/** Group haze of the type effects plan (docs/type-effects-plan.md). */
export const items: LibraryItem[] = [
  defineItem({
    id: "type-condense",
    category: "typography",
    title: "Condense out of haze",
    description:
      'A headline condenses out of a drifting coloured haze glyph by glyph (left, right, centre-out, edges-in or seeded order): each starts as a soft, wide, warped smear below its place and settles into crisp ink with no overshoot, while a faint plume rises off the finished word; `exit: "evaporate"` lifts it back into haze. For calm, atmospheric titles: an idea taking shape, something appearing from nothing.',
    tags: [
      "haze",
      "smoke",
      "vapour",
      "condense",
      "per-glyph",
      "turbulence",
      "soft",
      "atmospheric",
      "title",
      "calm",
      "entrance",
      "evaporate",
    ],
    component: Condense,
    schema: condenseSchema,
    defaultProps: condenseDefaults,
    durationInFrames: condenseDuration(condenseDefaults),
    durationForProps: condenseDuration,
    formats: ["landscape", "vertical"],
    inspiredBy: [INSPIRED],
    importPath: `${BASE}/Condense`,
    cues: condenseCuesOf,
  }),
  defineItem({
    id: "type-neon-ignite",
    category: "typography",
    title: "Neon sign strikes on",
    description:
      'Letters hang as dim, unlit glass tubes, then strike on one by one in a seeded order, each with two to four short flickers before it holds, a pale hot core and a stacked coloured glow; the spill on the wall grows with every lit letter, and a slow hum and one stutter keep it alive. For night, nightlife, late-hours, retro and "we\'re open" moments; `backplate: "none"` with a transparent ground lays it over footage.',
    tags: [
      "neon",
      "sign",
      "glow",
      "flicker",
      "strike on",
      "night",
      "retro",
      "per-letter",
      "light",
      "tube",
      "bar",
      "open",
    ],
    component: NeonIgnite,
    schema: neonIgniteSchema,
    defaultProps: neonIgniteDefaults,
    durationInFrames: neonIgniteDuration(neonIgniteDefaults),
    durationForProps: neonIgniteDuration,
    formats: ["landscape", "vertical"],
    inspiredBy: [INSPIRED],
    importPath: `${BASE}/NeonIgnite`,
    cues: neonIgniteCues,
  }),
  defineItem({
    id: "type-light-sweep",
    category: "typography",
    title: "Light sweeps over dim text",
    description:
      'A line or short paragraph sits dimmed until a soft warm light travels across it (left-right, diagonal, or `follow-words` visiting the `*marked*` words in order); text under the light comes up to full colour with a faint bloom, marked words take the accent, and passed text stays lit (`trail: "keep"`) or falls back (`"fade"`). For a quote, a thesis line or a reveal that should be read as it is lit.',
    tags: [
      "light",
      "sweep",
      "reveal",
      "spotlight",
      "dim",
      "quote",
      "paragraph",
      "highlight",
      "warm",
      "calm",
      "premium",
      "key words",
    ],
    component: LightSweep,
    schema: lightSweepSchema,
    defaultProps: lightSweepDefaults,
    durationInFrames: lightSweepDuration(lightSweepDefaults),
    durationForProps: lightSweepDuration,
    formats: ["landscape", "vertical"],
    inspiredBy: [INSPIRED],
    importPath: `${BASE}/LightSweep`,
    cues: lightSweepCues,
  }),
];
