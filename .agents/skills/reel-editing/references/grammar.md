# Reel FX grammar: beat kind × intensity → effect

> **Generated file.** Rendered from `src/lib/fx/grammar.ts` by `pnpm fx:grammar --write-doc`; tests/fx-grammar.test.ts keeps it fresh. Edit the data, not this page.

A beat is a span of words with one job. The planner proposes the deterministic kinds; `reel-editor` confirms them and adds the semantic ones (`story-turn`, `punchline`, `emotion`, `proof`). For each beat take the **first choice** for the intensity. Take an alternative only when the first choice was used in the last 10 s, the space or the face does not allow it, or a real source is missing. Skipping a beat is better than exceeding the density of the level ([pacing](pacing.md)). Find a block's family, layers and fitting levels with `pnpm library:list --reel --beat <kind>`; the [effects catalogue](effects-catalogue.md) lists them all.

Blocks marked * are planned and not in the library yet.

## First choice by intensity

Read the row of the beat and the column of the level: that cell is the first choice. "skip" means the beat gets no effect at that level (captions keywords still mark it). Alternatives apply at any level where the first choice is not skip.

| Beat | Level 1–2 | Level 3 (default) | Level 4–5 | Alternatives | Class |
|---|---|---|---|---|---|
| hook | `hook-text` | `hook-text` + `cam-punch` on the first charged word (one major and a camera move); `behind-pop-word` waits for the next charged word after the card leaves | as 3, plus `camera-shake` on the hit at 5 | `acc-logo-link` (two spoken brands), `cam-locked-on` (introducing oneself), `fx-spotlight`, `acc-pause-point` | major |
| claim | skip at 1; `cam-punch` at 2 | `cam-punch` on the stressed word | `behind-pop-word` or `cam-headline-box` | `acc-focus-lock` for a stressed word or `acc-marker-pass` for a term (2–4), `acc-tape-label`, `behind-crayon-write` (4–5) | camera / accent |
| brand | `re-card-drop` with a real screenshot | `re-card-drop` | `re-card-drop` or `behind-led-sign` (the spoken name) | `acc-logo-link` (spoken, nominative; never in ads without rights), `re-broll-split`, `re-cover-star` | major |
| product-demo | `re-card-drop` with a real capture (`capture:app`) | same | same | `re-broll-split`, `data-wave-trim` (an edit of sound or video) | major |
| list | `ui-check-list` | `ui-check-list` (one tick per item word through `ticks`) when the frame has room beside the speaker; on a centred close-up `ui-check-pills` (short pills under the face, captions hidden only while they land) | as 3 | `data-countdown-flip`, `ui-ios-toggles`, `behind-shortcut-rain` (tips and shortcuts, 4–5) | major |
| list-item | a tick in the list card | a tick in the list card | a tick in the list card | `acc-tear-ticket` for a chapter (2–4), `ui-check-pills`, `acc-sticker-pop` when there is no list card (4–5) | accent |
| number | `data-stat-odometer` with `source` | same | same, plus `cam-punch` on the figure | `data-glass-graph`, `data-select-resize`, `behind-the-bill` (a price), `cam-shoulder-zoom` with a card, `ui-ios-widgets` | major |
| comparison, contrast, before-after | `before-after-split` | `before-after-split` | `before-after-split` or `fx-grade-swipe` | `ui-tier-list`, `re-split-headline` | major |
| negation | skip at 1; `cam-punch` at 2 | `stamp` | `stamp` or `behind-huge-strike` | `acc-uninstall` (only a final "delete") | accent |
| punchline | `cam-punch` | `cam-punch` + `behind-pop-word` | as 3, plus `camera-shake` at 5 | `behind-red-collage` or `behind-noise-wall` (4–5), `fx-spotlight` | camera + major |
| emotion | skip | `cam-slow-push` | `cam-punch` or `fx-mood-grade` (with `fx-mood-grade-vignette`) | `fx-spotlight`, `behind-pastel-word`, `cam-dutch-tilt` (5) | camera |
| question | skip | `cam-punch` on the question word | `cam-punch` | `acc-scribble` (4–5) | camera / accent |
| story-turn, transition | hard cut | `whip-pan` or `light-burn` presentation at the cut | same, or `zoom-through` | `fx-mood-grade` step, `acc-pause-point`, `cam-rabbit-hole` (5), `fx-film-timeline` (how it was made) | cut |
| reveal | `cam-punch` | `re-card-drop` or `fx-dot-reveal` | `fx-dot-reveal` + `camera-shake` at 5 | `acc-pause-point`, `fx-spotlight` | major |
| proof | `re-card-drop` with the source | `acc-tape-label` or `behind-headline-wall` from real sources | same, or `behind-profile-wall` / `behind-orbit` (real work) | `re-card-drop`, `behind-carousel`, `behind-phone-fan`, `behind-fan-build`, `behind-lineup` | accent / major |
| quote | `type-lower-third` | `acc-tape-label` | `acc-tape-label` or `ui-imessage` (a quoted message, dated replica) | `type-lower-third` | accent |
| explanation | skip (the breather) | skip, or `cam-slow-push` | `cam-slow-push` | `re-halftone-paper` (the breather at 4–5) | camera |
| example | skip, or `cam-slow-push` | `re-broll-split` (the example shown beside the speaker) | `re-card-drop` into the example, `ui-imessage` for a quoted message, `behind-phone-fan` for apps | `data-wave-trim`, `fx-film-timeline`, `behind-orbit` | major |
| cta | `end-card-loop` | `end-card-loop` or a dated-replica `ui-ig-comment`* / `ui-follow-tap`* | same, or `re-reel-frame` / `re-place-in-grid` (the next post) | `acc-sticker-pop` | major |
| loop | `end-card-loop` | `end-card-loop` | `end-card-loop` | — | finish |
| disclosure | `type-lower-third` "Ad" / "Paid partnership" 0–3 s, required in `ugc-ad` | same | same | — | accent |

## Sound by intensity

SFX start at level 3 (the user's policy). With `sfx: "auto"`, a level-1–2 effect is silent except transitions and, at 2, quiet UI ticks; from level 3 the block's cue sound plays.

| Beat | Level 1–2 | Level 3+ (`auto`) |
|---|---|---|
| hook | none | riser into the word, pop on the land |
| claim | none | none at 3; a soft sub or tick at 4–5 |
| brand | none | whoosh on the reflow, pop on the card |
| product-demo | none | whoosh on the reflow, pop on the card |
| list | quiet tick at 2 | pop on entry, a tick per item, files varied |
| list-item | quiet tick at 2 | a tick per item |
| number | quiet tick at 2 | counter ticks, pop on the stop |
| comparison, contrast, before-after | none | whoosh on the wipe |
| negation | none | impact |
| punchline | none | pop; light impact at 4–5 |
| emotion | none | none at 3; a soft sub at 4–5 |
| question | none | none at 3; a tick at 4–5 |
| story-turn, transition | none | whoosh peaking mid-move |
| reveal | none | riser into the reveal, pop on it |
| proof | none | tape rip; a tick per headline |
| quote | none | tape rip, or a message tick |
| explanation | none | none |
| example | none | whoosh on the card, a tick per item |
| cta | none | typing ticks, click; no tail on the last frame |
| loop | none | no tail on the last frame |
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
