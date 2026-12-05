# Reel FX grammar: beat kind × intensity → effect

> **Generated file (seed).** This page will be generated from `src/lib/fx/grammar.ts` by the planned `fx:plan --write-doc` and replaced whole, with a freshness test. Until then it is hand-written from [Reel FX](../../../../docs/reel-fx.md); when the two disagree, the code wins. Edit the data, not this page.

A beat is a span of words with one job. The planner proposes the deterministic kinds; `reel-editor` confirms them and adds the semantic ones (`story-turn`, `punchline`, `emotion`, `proof`). For each beat take the **first choice** for the intensity. Take an alternative only when the first choice was used in the last 10 s, the space or the face does not allow it, or a real source is missing. Skipping a beat is better than exceeding the density of the level ([pacing](pacing.md)).

Blocks marked * are planned (Reel FX P0–P2); the rest exist in the library today (`cam-punch`, `cam-slow-push` and `camera-shake` landed 2026-12-04; `hook-text`, `stamp` and `end-card-loop` 2026-12-05, and `ui-check-list` takes word ticks, a position and `textScale`). See the [effects catalogue](effects-catalogue.md).

## Beat kinds

`hook, claim, brand, product-demo, list, list-item, number, comparison, before-after, negation, punchline, emotion, question, story-turn, proof, quote, explanation, cta, disclosure` (19).

## First choice by intensity

Read the row of the beat and the column of the level: that cell is the first choice. "skip" means the beat gets no effect at that level (captions keywords still mark it). Alternatives apply at any level where the first choice is not skip.

| Beat | Level 1–2 | Level 3 (default) | Level 4–5 | Alternatives | Class |
|---|---|---|---|---|---|
| hook | `hook-text` | `hook-text` + `behind-pop-word`* on the first charged word, else + `cam-punch` | as 3, plus `camera-shake` on the hit at 5 | `logo-link`* (two spoken brands), `spotlight-subject`*, `freeze-callout`* | major |
| claim | skip at 1; `cam-punch` at 2 | `cam-punch` on the stressed word | `behind-pop-word`* | `tape-label`* | camera / accent |
| brand | `reflow-card-top`* with a real screenshot | `reflow-card-top`* | `reflow-card-top`* | `logo-link`* (spoken, nominative), `broll-split`* | major |
| product-demo | `reflow-card-top`* with a real capture (`capture:app`) | same | same | `broll-split`* | major |
| list | `ui-check-list` | `ui-check-list` (one tick per item word through `ticks`) | `ui-check-list` | `countdown-flip`*, `card-fan`* | major |
| list-item | a tick in the list card | a tick in the list card | a tick in the list card | `sticker-pop`* when there is no list card (4–5) | accent |
| number | `stat-odometer-card`* with `source` | same | same, plus `cam-punch` on the figure | `type-odometer-stat`, `behind-pop-word`* with the figure, `select-resize`* | major |
| comparison, before-after | `before-after-split` | `before-after-split` | `before-after-split` | `grade-step-fx`*, `split-screen`*, `tier-list`* | major |
| negation | skip at 1; `cam-punch` at 2 | `stamp` | `stamp` | `behind-word-strike`*, `glitch-endcard`* (only a final "delete") | accent |
| punchline | `cam-punch` | `cam-punch` + `behind-pop-word`* | as 3, plus `camera-shake` at 5 | `silhouette-flash`* (4–5) | camera + major |
| emotion | skip | `cam-slow-push` | `cam-punch` | `spotlight-subject`* | camera |
| question | skip | `cam-punch` on the question word | `cam-punch` | `scribble-around`* (4–5) | camera / accent |
| story-turn | hard cut | `whip-pan` or `light-burn` presentation at the cut | same | `grade-step-fx`*, `freeze-callout`* | cut |
| proof | `reflow-card-top`* with the source | `tape-label`* or `headline-stack`* from real sources | same | `reflow-card-top`* | accent / major |
| quote | `type-lower-third` | `tape-label`* | `tape-label`* | `type-lower-third` | accent |
| explanation (≥ 4 s) | skip (the breather) | skip, or `cam-slow-push` | `cam-slow-push` | `halftone-paper-subject`* | camera |
| cta | `end-card-loop` | `end-card-loop` or a dated-replica `comment-type`* / `follow-tap`* | same | `sticker-pop`* | major |
| disclosure | `type-lower-third` "Ad" / "Paid partnership" 0–3 s, required in `ugc-ad` | same | same | — | accent |

## Sound by intensity

SFX start at level 3 (the user's policy). With `sfx: "auto"`, a level-1–2 effect is silent except transitions and, at 2, quiet UI ticks; from level 3 the block's cue sound plays.

| Beat | Level 1–2 | Level 3+ (`auto`) |
|---|---|---|
| hook | none | riser into the word, pop on the land |
| claim, emotion, question, explanation | none | none at 3; a soft sub or tick at 4–5 |
| brand, product-demo | none | whoosh on the reflow, pop on the card |
| list, list-item | quiet tick at 2 | pop on entry, a tick per item, files varied |
| number | quiet tick at 2 | counter ticks, pop on the stop |
| comparison, before-after | none | whoosh on the wipe |
| negation | none | impact |
| punchline | none | pop; light impact at 4–5 |
| story-turn | none | whoosh peaking mid-move |
| proof, quote | none | tape rip; a tick per headline |
| cta | none | typing ticks, click; no tail on the last frame |
| disclosure | none | none |

## Level rules

| Level | Rule |
|---|---|
| 1 lecture, case study | no stamps, shakes, flashes or stickers; transitions as hard cuts |
| 2 SaaS explainer | adds punches on claims and negations; no whoosh on plain cuts |
| 3 expert talking head | one breather on reels over 30 s; at most one major at a time; no whoosh on plain cuts |
| 4 UGC ad, creator | rotate alternatives so no block repeats within 10 s; never the same sample twice in a row |
| 5 hype reel, showreel | shakes, flashes and cut transitions on most beats; still nothing on the face and zoom ≤ 2× |

## From scratch (`subject: none`)

No `behind-subject` layer and no `anchor` (the schema refuses both with `subject: "none"`). Replace reflow with full-frame `scene-*` blocks, `media:broll` shots or kinetic type; snap cuts to the music's beat grid (`audio:map`, `edit:snap`). The beat table above still decides what each beat needs.
