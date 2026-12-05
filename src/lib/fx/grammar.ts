import { readFileSync } from "node:fs";
import type { BeatKind } from "../../types/fx-plan";

/**
 * The Reel FX grammar as data: for each beat kind, the first-choice effect at each intensity, the alternatives, the
 * class and the sound. `pnpm fx:grammar --write-doc` renders it into the reel-editing skill's references/grammar.md and
 * references/effects-catalogue.md; tests/fx-grammar.test.ts keeps both fresh and every named block real.
 *
 * Cells are short markdown: block ids in backticks, joined by "+" when they play together. "skip" means no effect at
 * that level (the captions' keyword still marks the beat).
 */
export type GrammarRow = {
  beats: BeatKind[];
  low: string;
  mid: string;
  high: string;
  alternatives: string;
  class: string;
  soundLow: string;
  soundHigh: string;
};

export const GRAMMAR: readonly GrammarRow[] = [
  {
    beats: ["hook"],
    low: "`hook-text`",
    mid: "`hook-text` + `behind-pop-word` on the first charged word, else + `cam-punch`",
    high: "as 3, plus `camera-shake` on the hit at 5",
    alternatives:
      "`acc-logo-link` (two spoken brands), `cam-locked-on` (introducing oneself), `fx-spotlight`, `acc-pause-point`",
    class: "major",
    soundLow: "none",
    soundHigh: "riser into the word, pop on the land",
  },
  {
    beats: ["claim"],
    low: "skip at 1; `cam-punch` at 2",
    mid: "`cam-punch` on the stressed word",
    high: "`behind-pop-word` or `cam-headline-box`",
    alternatives: "`acc-tape-label`, `behind-crayon-write` (4–5)",
    class: "camera / accent",
    soundLow: "none",
    soundHigh: "none at 3; a soft sub or tick at 4–5",
  },
  {
    beats: ["brand"],
    low: "`re-card-drop` with a real screenshot",
    mid: "`re-card-drop`",
    high: "`re-card-drop` or `behind-led-sign` (the spoken name)",
    alternatives:
      "`acc-logo-link` (spoken, nominative; never in ads without rights), `re-broll-split`, `re-cover-star`",
    class: "major",
    soundLow: "none",
    soundHigh: "whoosh on the reflow, pop on the card",
  },
  {
    beats: ["product-demo"],
    low: "`re-card-drop` with a real capture (`capture:app`)",
    mid: "same",
    high: "same",
    alternatives: "`re-broll-split`, `data-wave-trim` (an edit of sound or video)",
    class: "major",
    soundLow: "none",
    soundHigh: "whoosh on the reflow, pop on the card",
  },
  {
    beats: ["list"],
    low: "`ui-check-list`",
    mid: "`ui-check-list` (one tick per item word through `ticks`)",
    high: "`ui-check-list`",
    alternatives: "`data-countdown-flip`, `ui-ios-toggles`, `behind-shortcut-rain` (tips and shortcuts, 4–5)",
    class: "major",
    soundLow: "quiet tick at 2",
    soundHigh: "pop on entry, a tick per item, files varied",
  },
  {
    beats: ["list-item"],
    low: "a tick in the list card",
    mid: "a tick in the list card",
    high: "a tick in the list card",
    alternatives: "`ui-check-pills`, `acc-sticker-pop` when there is no list card (4–5)",
    class: "accent",
    soundLow: "quiet tick at 2",
    soundHigh: "a tick per item",
  },
  {
    beats: ["number"],
    low: "`data-stat-odometer` with `source`",
    mid: "same",
    high: "same, plus `cam-punch` on the figure",
    alternatives:
      "`data-glass-graph`, `data-select-resize`, `behind-the-bill` (a price), `cam-shoulder-zoom` with a card, `ui-ios-widgets`",
    class: "major",
    soundLow: "quiet tick at 2",
    soundHigh: "counter ticks, pop on the stop",
  },
  {
    beats: ["comparison", "contrast", "before-after"],
    low: "`before-after-split`",
    mid: "`before-after-split`",
    high: "`before-after-split` or `fx-grade-swipe`",
    alternatives: "`ui-tier-list`, `re-split-headline`",
    class: "major",
    soundLow: "none",
    soundHigh: "whoosh on the wipe",
  },
  {
    beats: ["negation"],
    low: "skip at 1; `cam-punch` at 2",
    mid: "`stamp`",
    high: "`stamp` or `behind-huge-strike`",
    alternatives: '`acc-uninstall` (only a final "delete")',
    class: "accent",
    soundLow: "none",
    soundHigh: "impact",
  },
  {
    beats: ["punchline"],
    low: "`cam-punch`",
    mid: "`cam-punch` + `behind-pop-word`",
    high: "as 3, plus `camera-shake` at 5",
    alternatives: "`behind-red-collage` or `behind-noise-wall` (4–5), `fx-spotlight`",
    class: "camera + major",
    soundLow: "none",
    soundHigh: "pop; light impact at 4–5",
  },
  {
    beats: ["emotion"],
    low: "skip",
    mid: "`cam-slow-push`",
    high: "`cam-punch` or `fx-mood-grade`",
    alternatives: "`fx-spotlight`, `behind-pastel-word`, `cam-dutch-tilt` (5)",
    class: "camera",
    soundLow: "none",
    soundHigh: "none at 3; a soft sub at 4–5",
  },
  {
    beats: ["question"],
    low: "skip",
    mid: "`cam-punch` on the question word",
    high: "`cam-punch`",
    alternatives: "`acc-scribble` (4–5)",
    class: "camera / accent",
    soundLow: "none",
    soundHigh: "none at 3; a tick at 4–5",
  },
  {
    beats: ["story-turn", "transition"],
    low: "hard cut",
    mid: "`whip-pan` or `light-burn` presentation at the cut",
    high: "same, or `zoom-through`",
    alternatives:
      "`fx-mood-grade` step, `acc-pause-point`, `cam-rabbit-hole` (5), `fx-film-timeline` (how it was made)",
    class: "cut",
    soundLow: "none",
    soundHigh: "whoosh peaking mid-move",
  },
  {
    beats: ["reveal"],
    low: "`cam-punch`",
    mid: "`re-card-drop` or `fx-dot-reveal`",
    high: "`fx-dot-reveal` + `camera-shake` at 5",
    alternatives: "`acc-pause-point`, `fx-spotlight`",
    class: "major",
    soundLow: "none",
    soundHigh: "riser into the reveal, pop on it",
  },
  {
    beats: ["proof"],
    low: "`re-card-drop` with the source",
    mid: "`acc-tape-label` or `behind-headline-wall` from real sources",
    high: "same, or `behind-profile-wall` / `behind-orbit` (real work)",
    alternatives: "`re-card-drop`, `behind-carousel`, `behind-phone-fan`, `behind-fan-build`, `behind-lineup`",
    class: "accent / major",
    soundLow: "none",
    soundHigh: "tape rip; a tick per headline",
  },
  {
    beats: ["quote"],
    low: "`type-lower-third`",
    mid: "`acc-tape-label`",
    high: "`acc-tape-label` or `ui-imessage` (a quoted message, dated replica)",
    alternatives: "`type-lower-third`",
    class: "accent",
    soundLow: "none",
    soundHigh: "tape rip, or a message tick",
  },
  {
    beats: ["explanation"],
    low: "skip (the breather)",
    mid: "skip, or `cam-slow-push`",
    high: "`cam-slow-push`",
    alternatives: "`re-halftone-paper` (the breather at 4–5)",
    class: "camera",
    soundLow: "none",
    soundHigh: "none",
  },
  {
    beats: ["cta"],
    low: "`end-card-loop`",
    mid: "`end-card-loop` or a dated-replica `ui-ig-comment` / `ui-follow-tap`",
    high: "same, or `re-reel-frame` / `re-place-in-grid` (the next post)",
    alternatives: "`acc-sticker-pop`",
    class: "major",
    soundLow: "none",
    soundHigh: "typing ticks, click; no tail on the last frame",
  },
  {
    beats: ["loop"],
    low: "`end-card-loop`",
    mid: "`end-card-loop`",
    high: "`end-card-loop`",
    alternatives: "—",
    class: "finish",
    soundLow: "none",
    soundHigh: "no tail on the last frame",
  },
  {
    beats: ["disclosure"],
    low: '`type-lower-third` "Ad" / "Paid partnership" 0–3 s, required in `ugc-ad`',
    mid: "same",
    high: "same",
    alternatives: "—",
    class: "accent",
    soundLow: "none",
    soundHigh: "none",
  },
];

/** Block ids the grammar names that the library does not have yet; each leaves this list the day it lands. */
export const PLANNED_BLOCKS: ReadonlySet<string> = new Set([
  "cam-locked-on",
  "cam-shoulder-zoom",
  "cam-headline-box",
  "cam-rabbit-hole",
  "cam-dutch-tilt",
  "behind-huge-strike",
  "behind-crayon-write",
  "behind-led-sign",
  "behind-pastel-word",
  "behind-red-collage",
  "behind-headline-wall",
  "behind-shortcut-rain",
  "behind-the-bill",
  "behind-noise-wall",
  "behind-orbit",
  "behind-carousel",
  "behind-fan-build",
  "behind-profile-wall",
  "behind-phone-fan",
  "behind-lineup",
  "fx-spotlight",
  "fx-mood-grade",
  "fx-grade-swipe",
  "fx-film-timeline",
  "fx-dot-reveal",
  "re-split-headline",
  "re-card-drop",
  "re-broll-split",
  "re-reel-frame",
  "re-place-in-grid",
  "re-cover-star",
  "re-halftone-paper",
  "ui-ig-comment",
  "ui-follow-tap",
  "ui-imessage",
  "ui-ios-toggles",
  "ui-ios-widgets",
  "ui-check-pills",
  "ui-tier-list",
  "data-glass-graph",
  "data-select-resize",
  "data-countdown-flip",
  "data-wave-trim",
  "data-stat-odometer",
  "acc-tape-label",
  "acc-scribble",
  "acc-pause-point",
  "acc-uninstall",
  "acc-logo-link",
  "acc-sticker-pop",
]);

/** Every block id a grammar cell names, in order of appearance. */
export function grammarBlocks(rows: readonly GrammarRow[] = GRAMMAR): string[] {
  const ids = new Set<string>();
  for (const row of rows)
    for (const cell of [row.low, row.mid, row.high, row.alternatives])
      for (const match of cell.matchAll(/`([a-z0-9-]+)`/g))
        if (!["ticks", "capture:app", "ugc-ad", "source"].includes(match[1]!)) ids.add(match[1]!);
  return [...ids];
}

const cell = (text: string, planned: ReadonlySet<string>) =>
  text.replace(/`([a-z0-9-]+)`/g, (whole, id: string) => (planned.has(id) ? `${whole}*` : whole));

/** The skill's references/grammar.md, rendered from the data. */
export function grammarMarkdown(planned: ReadonlySet<string> = PLANNED_BLOCKS): string {
  const rows = GRAMMAR.map(
    (row) =>
      `| ${row.beats.join(", ")} | ${cell(row.low, planned)} | ${cell(row.mid, planned)} | ${cell(row.high, planned)} | ${cell(row.alternatives, planned)} | ${row.class} |`,
  );
  const sound = GRAMMAR.map((row) => `| ${row.beats.join(", ")} | ${row.soundLow} | ${row.soundHigh} |`);
  return `# Reel FX grammar: beat kind × intensity → effect

> **Generated file.** Rendered from \`src/lib/fx/grammar.ts\` by \`pnpm fx:grammar --write-doc\`; tests/fx-grammar.test.ts keeps it fresh. Edit the data, not this page.

A beat is a span of words with one job. The planner proposes the deterministic kinds; \`reel-editor\` confirms them and adds the semantic ones (\`story-turn\`, \`punchline\`, \`emotion\`, \`proof\`). For each beat take the **first choice** for the intensity. Take an alternative only when the first choice was used in the last 10 s, the space or the face does not allow it, or a real source is missing. Skipping a beat is better than exceeding the density of the level ([pacing](pacing.md)). Find a block's family, layers and fitting levels with \`pnpm library:list --reel --beat <kind>\`; the [effects catalogue](effects-catalogue.md) lists them all.${planned.size ? "\n\nBlocks marked * are planned and not in the library yet." : ""}

## First choice by intensity

Read the row of the beat and the column of the level: that cell is the first choice. "skip" means the beat gets no effect at that level (captions keywords still mark it). Alternatives apply at any level where the first choice is not skip.

| Beat | Level 1–2 | Level 3 (default) | Level 4–5 | Alternatives | Class |
|---|---|---|---|---|---|
${rows.join("\n")}

## Sound by intensity

SFX start at level 3 (the user's policy). With \`sfx: "auto"\`, a level-1–2 effect is silent except transitions and, at 2, quiet UI ticks; from level 3 the block's cue sound plays.

| Beat | Level 1–2 | Level 3+ (\`auto\`) |
|---|---|---|
${sound.join("\n")}

## Level rules

| Level | Rule |
|---|---|
| 1 lecture, case study | no stamps, shakes, flashes or stickers; transitions as hard cuts |
| 2 SaaS explainer | adds punches on claims and negations; no whoosh on plain cuts |
| 3 expert talking head | one breather on reels over 30 s; at most one major at a time; no whoosh on plain cuts |
| 4 UGC ad, creator | rotate alternatives so no block repeats within 10 s; never the same sample twice in a row |
| 5 hype reel, showreel | shakes, flashes and cut transitions on most beats; still nothing on the face and zoom ≤ 2× |

## From scratch (\`subject: none\`)

No \`behind-subject\` layer and no \`anchor\` (the schema refuses both with \`subject: "none"\`). Replace reflow with full-frame \`scene-*\` blocks, \`media:broll\` shots or kinetic type; snap cuts to the music's beat grid (\`audio:map\`, \`edit:snap\`). The beat table above still decides what each beat needs.
`;
}

/** A Reel FX block as the catalogue describes it, for the effects catalogue page. */
export type CatalogueReelBlock = {
  id: string;
  title: string;
  description: string;
  overlay: {
    layers: string[];
    class: string;
    family?: string;
    beats?: string[];
    intensity?: [number, number];
    needsSubject?: boolean;
    ui?: string;
  };
};

const FAMILY_TITLES: Record<string, string> = {
  camera: "A. Camera",
  "behind-words": "B. Words behind the subject",
  "behind-arrays": "C. Arrays behind the subject",
  light: "D. Light and grade",
  reframe: "E. Reframing the picture",
  ui: "F. Interface replicas (dated reference screenshots)",
  data: "G. Lists and data (real sources)",
  accents: "H. Accents, hooks and finishes",
};

/** The skill's references/effects-catalogue.md: every Reel FX block by family, the cut presentations, what is planned. */
export function effectsCatalogueMarkdown(
  blocks: readonly CatalogueReelBlock[],
  cuts: Readonly<Record<string, { minFrames: number; maxFrames: number }>>,
  planned: ReadonlySet<string> = PLANNED_BLOCKS,
): string {
  const families = Object.keys(FAMILY_TITLES);
  const familyOf = (block: CatalogueReelBlock) => block.overlay.family ?? "accents";
  const sections = families.flatMap((family) => {
    const rows = blocks
      .filter((block) => familyOf(block) === family)
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((block) => {
        const o = block.overlay;
        const levels = o.intensity ? `${o.intensity[0]}–${o.intensity[1]}` : "any";
        const needs = [o.needsSubject ? "subject" : "", o.ui ? o.ui : ""].filter(Boolean).join(", ") || "—";
        return `| \`${block.id}\` | ${block.description.replace(/\|/g, "\\|")} | ${o.layers.join(", ")} | ${o.class} | ${(o.beats ?? []).join(", ") || "—"} | ${levels} | ${needs} | [sheet](../../../../docs/library/previews/${block.id}.jpg) |`;
      });
    return rows.length
      ? [
          `## ${FAMILY_TITLES[family]}\n\n| Block | What it does | Layers | Class | Beats | Levels | Needs | Preview |\n|---|---|---|---|---|---|---|---|\n${rows.join("\n")}`,
        ]
      : [];
  });
  const cutRows = Object.entries(cuts).map(
    ([id, range]) => `| \`${id}\` | ${range.minFrames}–${range.maxFrames} frames, centred on the cut |`,
  );
  const plannedList = [...planned].sort().map((id) => `\`${id}\``);
  return `# Reel FX effects catalogue

> **Generated file.** Rendered from the library catalogue (\`overlay\` metadata) and \`src/lib/fx/cut-transitions.ts\` by \`pnpm fx:grammar --write-doc\`. Check one block with \`pnpm library:list --id <id>\`; filter with \`--reel\`, \`--family\` and \`--beat\`; watch it on stock footage with \`pnpm fx:showcase --block <id>\`.

Columns: **Layers** \`camera\` (moves the picture), \`behind-subject\` (between the picture and the matted subject), \`below-captions\`, \`above-captions\`. **Class** \`major\` (one at a time), \`accent\`, \`camera\`, \`finish\`, \`cut\`. **Needs** \`subject\` (face track and matte) or an interface source (\`dated-replica\`, \`real-capture\`).

${sections.join("\n\n")}

## Cut presentations

Placed by a plan's \`transitions\` on an existing cut between two picture clips.

| Block | Length |
|---|---|
${cutRows.join("\n")}
${plannedList.length ? `\n## Planned\n\nNamed by the grammar, not in the library yet: ${plannedList.join(", ")}.\n` : ""}`;
}

export const GRAMMAR_DOC = ".agents/skills/reel-editing/references/grammar.md";
export const EFFECTS_DOC = ".agents/skills/reel-editing/references/effects-catalogue.md";

/** The Reel FX blocks of docs/library/catalogue.json (run `pnpm library:catalogue` first). */
export function catalogueReelBlocks(file = "docs/library/catalogue.json"): CatalogueReelBlock[] {
  const catalogue = JSON.parse(readFileSync(file, "utf8")) as { items: CatalogueReelBlock[] };
  return catalogue.items.filter((item) => item.overlay?.class);
}
