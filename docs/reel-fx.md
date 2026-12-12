# Reel FX

Last updated: 2026-12-13

Reel FX is the editing layer that puts Reels, Shorts and TikTok effects on an edited video: camera punches, words behind the speaker, cards beside the face, checklists ticking on spoken items, stamps, transitions at cuts, and their sound. Every effect is anchored to a transcript word, not a second, so a recut never silently moves it. The `reel-editor` agent writes the plan ([reel-editing skill](../.agents/skills/reel-editing/SKILL.md)); the user approves its hash and listens.

Status: the chain runs end to end by commands (`subject:track`, `fx:plan`, `fx:check`, `fx:stills`, `fx:apply`, `fx:excerpt`, `fx:showcase`) with 72 blocks in eight families, nine cut transitions and their sound. Marked _planned_ below: the `footage:next` goal `fx`, captions moving below a card, the two Instagram replicas and the playbooks.

[38 full-picture editing studies](reel-studies.md) · [Interview storyboard and edit settings](reels-interview.md) · [See all 82 edits](../README.md#shorts-editing)

## Families

Every block names its family, the beats it serves and its intensity range (`library:list --family <f> --beat <b>`); the beat grammar ([src/lib/fx/grammar.ts](../src/lib/fx/grammar.ts)) picks the first choice and alternatives per beat and level. `pnpm fx:showcase --block <id>` shows one on stock footage, `--all` the whole library as one reel with a contact sheet. A camera block and its drawing half (`cam-locked-on` and `cam-locked-on-brackets`) share a span and are shown together.

| Family        | Blocks                                                                                                                                                                                                                |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| camera        | `cam-punch`, `cam-slow-push`, `camera-shake`, `cam-locked-on` (+ brackets), `cam-shoulder-zoom`, `cam-headline-box` (+ title), `cam-rabbit-hole` (+ tunnel), `cam-dutch-tilt`                                         |
| behind-words  | `behind-pop-word`, `behind-huge-strike`, `behind-crayon-write`, `behind-led-sign`, `behind-pastel-word`, `behind-red-collage`, `behind-headline-wall`, `behind-shortcut-rain`, `behind-the-bill`, `behind-noise-wall` |
| behind-arrays | `behind-orbit`, `behind-carousel`, `behind-fan-build`, `behind-profile-wall`, `behind-phone-fan`, `behind-lineup`                                                                                                     |
| light         | `fx-spotlight`, `fx-mood-grade`, `fx-grade-swipe`, `fx-film-timeline`, `fx-dot-reveal`                                                                                                                                |
| reframe       | `re-split-headline`, `re-card-drop`, `re-broll-split`, `re-reel-frame`, `re-place-in-grid`, `re-cover-star`, `re-halftone-paper` (each but the card drop with its drawing half)                                       |
| ui            | `ui-ios-toggles`, `ui-imessage`, `ui-ios-widgets` (dated iOS replicas), `ui-check-pills`, `ui-tier-list`; `ui-ig-comment` and `ui-follow-tap` _planned_ (they need signed-in Instagram screenshots)                   |
| data          | `ui-check-list`, `data-glass-graph`, `data-select-resize`, `data-countdown-flip`, `data-wave-trim`, `data-stat-odometer`                                                                                              |
| accents       | `acc-focus-lock`, `acc-tear-ticket`, `acc-marker-pass`, `hook-text`, `stamp`, `type-lower-third`, `end-card-loop`, `acc-tape-label`, `acc-scribble`, `acc-pause-point` (+ arrow), `acc-uninstall` (+ slices), `acc-logo-link`, `acc-sticker-pop`                              |

## Flow

```
recut → captions → vertical (final framing) → subject:track → fx plan (reel-editor) → fx:check → user approves the hash → fx:apply → excerpt to listen → render
```

| Command                                                                                             | Does                                                                                                                                                                                                                                                                                             | Writes                                                                                                           |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `pnpm subject:track --project <id>`                                                                 | Detects the face per source frame (smoothed, gaps filled) and mattes only the windows effects need behind the subject                                                                                                                                                                            | `pipeline/subject-track.json`, `pipeline/subject/matte/w<start>-<end>/`                                          |
| `pnpm fx:check --project <id> [--zone organic\|ad]`                                                 | Compiles the plan against the timeline and runs the sensors below                                                                                                                                                                                                                                | `pipeline/fx-check.json`                                                                                         |
| `pnpm fx:apply --project <id> [--write] [--no-sound]`                                               | Dry run by default. Refuses a plan whose `review.approvedFxHash` differs from its hash or whose timeline revision is stale; clears the previous fx, then adds overlays, cut transitions and `fx-sfx-N` lanes in journal batches of at most 100 commands. Applying twice gives the same timeline  | timeline journal, `pipeline/fx-apply.json`                                                                       |
| `pnpm fx:plan --project <id> [--intensity 3] [--platform reels] [--placement organic] [--no-sheet]` | Marks the beats a word list shows (hook, numbers, negations, questions, ordinal lists, CTAs, explanations of 4 s or more; English and Russian words), sums up the subject (face share, room above the head and face position per sentence) and the cuts, and hands the plan to the `reel-editor` | `pipeline/fx-context.md` (with the plan header to copy), `pipeline/fx-beats.json`, `out/qa/<id>/fx-timeline.jpg` |
| `pnpm fx:stills --project <id>`                                                                     | Applies the plan in memory (never written) and renders the first frame, every effect's middle, every major's hit, the frame after every cut transition and the last frame                                                                                                                        | `out/qa/<id>/fx-stills.jpg`                                                                                      |
| `pnpm fx:excerpt --project <id> [--seconds 6] [--start S]`                                          | The densest seconds (effect hits, sound events, cut transitions) of the plan applied in memory, rendered with sound for the user                                                                                                                                                                 | `out/qa/<id>/fx-excerpt.mp4`                                                                                     |

Agents never write `review`, `approvedFxHash` or any other approval. Agents cannot hear: the user judges the sound.

## The plan

`pipeline/fx-plan.json`, schema `FxPlanSchema` in [src/types/fx-plan.ts](../src/types/fx-plan.ts); its hash (`fxPlanHash`) is the SHA-256 of its canonical JSON without `review`.

- **Header:** `timelineRevision`, `transcriptHash`, `intensity` 1–5, `platform`, `placement` (organic or ad), `subject` (`present`, or `none` for a reel from scratch, which forbids behind-subject layers and anchors).
- **Beats:** `{id, kind, words: [first, last], items?}`, with kinds hook, claim, brand, product-demo, list, list-item, number, comparison, before-after, negation, punchline, emotion, question, story-turn, proof, quote, explanation, cta, disclosure.
- **Effects** (at most 60): `block`, `at: {word, offsetMs?}`, `until` or `durationMs`, `align` (`onset`, or `hero-cue` so the block's hero cue lands on the word's first frame), `layer`, `anchor`, `yieldCaptions`, `ticks`, `props`, `class` (major, accent, camera, finish, cut), `sfx` (`auto`, `none` with `sfxReason`, or a kind), `source` for numbers, quotes and interfaces, and a `reason` quoting the words.
- **Transitions:** `{afterClip, block, durationMs}`, a presentation on an existing cut.

The compiler ([src/lib/fx/compile.ts](../src/lib/fx/compile.ts)) reads word times from the compiled timeline's captions, so trims and recuts move effects with their words. A word the recut removed excludes its effect with a reason (cut by recut, trimmed); it is never shifted quietly. Text starts two frames before its word; no effect lasts longer than 15 s.

Anchors resolve from `subject-track.json`: the face point (face, chin, head-top, above-head, shoulders) projected through cover, crop path and punch onto the vertical master, the median over the effect's own frames, ignoring detections under 0.5 confidence, shifted by `dx`/`dy` face widths. A block receives it in the props its `overlay.anchorProps` names, in pixels or (camera origins) as shares of the frame. An anchor with no face in its window leaves the block where it is and warns.

## Timeline layers

Overlays gain two layers and three optional fields ([src/types/timeline.ts](../src/types/timeline.ts)); older timelines and their hashes are unchanged.

- **`camera`:** blocks with `cameraAt(frame, props)` move the picture. Active moves compose (scales multiply, offsets add, the strongest blur wins, filters chain, the smallest inset card wins and may roll, the earliest freeze holds) in `CameraLayer` ([src/components/TimelineFx.tsx](../src/components/TimelineFx.tsx)), which moves the picture, the behind-subject layer and the subject plate together; captions do not move.
- **`behind-subject`:** the block draws over the picture, then the same clip is drawn again through the subject's luminance matte, so the speaker covers the block. The plate mounts only while a behind-subject overlay is active and paints nothing on a frame without a matte.
- **Cut transitions:** `whip-pan`, `zoom-through`, `light-burn`, `cut-flash` (one flash frame, never longer than 8 frames) and `match-cut` (the two shots meet on the face: the compiler takes the outgoing and incoming face from the subject track unless the plan sets `originX`/`toX`), each centred so its swap lands on the cut, where the sound cuts: the incoming clip shows its first frame before the cut, the outgoing clip holds its last frame after it. Other blocks are excluded with a reason; durations keep to each block's range. A zoom-through dives 1.6× unless the plan sets `depth` (at most 2).
- **`anchor`, `yieldCaptions`, `fx`:** a point on the subject (face, chin, above-head, head-top, shoulders, lower-third, frame), how captions give way to a card (they hide while it shows and fade back over 3 frames; `below-card` hides too until captions can move under a card, _planned_), and the plan hash and effect id that placed the overlay.

A block may sit on the `camera` or `behind-subject` layer only when its catalogue entry declares it (`overlay.layers`); behind-subject blocks and anchors need `subject-track.json`. FX layers are refused on talking-head presenter projects. Block metadata rules: [motion library](motion-library.md#reel-fx-overlays).

## Intensity

One value sets density and loudness. Starting points, each checked as a sensor rather than a ban:

| Level | Genre                         | Gap between effects | Major per 10 s | Sound                                                      |
| ----- | ----------------------------- | ------------------- | -------------- | ---------------------------------------------------------- |
| 1     | lecture, case study           | ≥ 8 s               | ≤ 1            | transitions only                                           |
| 2     | SaaS explainer, LinkedIn      | 5–8 s               | 1–2            | quiet UI ticks                                             |
| 3     | talking-head expert (default) | 3–6 s               | 2              | a pop or tick per effect, a whoosh on cut transitions only |
| 4     | UGC ad, creator               | 2–4 s               | 3              | every effect, varied samples                               |
| 5     | hype reel, showreel           | 0.5–2 s             | 4+             | nearly every beat                                          |

Composition: at most one major effect at a time (a camera move plus one overlay is fine); nothing in front of the face; overlays inside the platform's safe zones (ad zones when `placement` is ad); total zoom under 2×; the hook lands within 3 s; a CTA stays at least 2 s; the last frame does not fade.

## Sound

`fx:apply` turns the cues of placed blocks into sound lanes `fx-sfx-1…N` that never overlap ([src/lib/fx/sound.ts](../src/lib/fx/sound.ts)): the synth pack first, the measured library when present, seeded by the plan hash, with per-level gaps and budgets. A presentation cut sounds at every level, with its own sound on `auto` (a whoosh on a move, an impact on a cut flash); a plain cut never does. SFX are on from level 3; music is optional and the user's choice. Heavier hits sound lower and longer; a sample never repeats back to back from level 3.

## Checks

`fx:check` sensors (the face comes from the subject track, projected onto every output frame and moved by the plan's own camera blocks, so a split or a card moves it; a `ring` box such as brackets covers the face only by its band, and a `picture` layout drawn around a moved picture is not checked against face or interface) ([src/lib/fx/check.ts](../src/lib/fx/check.ts)):

- placement: `FX_ORPHANED_WORD`, `FX_EXCLUDED`, `FX_DENSITY`, `FX_OVERLAP_MAJOR`, `FX_OVER_FACE`, `FX_NO_MATTE`, `FX_CAPTION_COLLISION` (a front card on the caption band that keeps the captions), `FX_CARD_OVERLAP` (two front cards on the same pixels at once);
- interface zones: `FX_IN_UI_ZONE` (warning; also a word behind the subject whose top is under the platform's top bar or past the frame) and `FX_IN_AD_ZONE` (error on paid placement);
- camera: `FX_ZOOM_OVER_2X` (camera moves times the recut's punch-in, and a zoom-through's depth);
- rhythm: `FX_HOOK_LATE`, `FX_CTA_SHORT`, `FX_DEAD_VISUAL` (each stretch with nothing new on screen for longer than 6 s at level 3, 4 s at 4, 2.5 s at 5);
- sound, from what `fx:apply` would place: `FX_SFX_REPEAT` (the same file back to back from level 3), `FX_SFX_OFF_PEAK`, `FX_SFX_DROPPED` (a cue the sound budget or spacing dropped), `FX_SFX_UNCHECKED` (the sound plan did not build, so these did not run);
- truth: `FX_FAKE_UI` (another product's interface without a dated reference screenshot, or one older than 180 days), `FX_UNSOURCED_NUMBER` (an effect on a number beat without `source`), `FX_TRADEMARK` (a brand's mark not spoken within 2 s, or in a paid placement).

New blocks follow the [block recipe](reel-fx-block-recipe.md).

## Rules

- Interfaces of other platforms (Instagram, TikTok, iOS) only as pixel-faithful replicas from a fresh, dated reference screenshot, or a real capture ([real interfaces](real-ui.md)).
- Numbers and quotes carry a source; brands appear only when spoken, and not in paid placement without rights.
- Reel FX takes ideas, never code or assets, from the claude-reel-effects and claude-video-effects skill packs (PolyForm Shield); blocks credit them in `inspiredBy`.
- The plan never reorders words; a stronger opening is a text hook or a pickup take, not a moved sentence.
