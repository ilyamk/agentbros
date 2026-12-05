---
name: reel-editing
description: Place Reels, Shorts and TikTok effects on an edited video (camera punches, words behind the speaker, cards beside the face, checklists ticking on spoken items, stamps, transitions at cuts) and their sound, anchored to transcript words in a reviewable fx-plan.json with intensity 1–5. Use for "add effects", "edit it like a reel", "viral edit", "words behind my head", "/effects" or a reel from scratch. The reel-editor agent writes the plan; the user approves its hash and listens.
---

# Reel editing

Reel FX is one layer over the routes that already exist: a recut of the user's recording (`footage:next`, goal `fx`) or a narrated film made from scratch. Effects are anchored to **words**, not seconds, so a later trim moves them with the speech or reports them as orphaned; nothing shifts silently. The `reel-editor` agent decides, the sensors check and the user approves.

**Status (2026-12-04).** Available: `subject:track`, `fx:plan`, `fx:check`, `fx:stills`, `fx:apply`, `fx:excerpt`. Planned: `fx:calibrate` and the `fx` route of `feedback`; for a planned one, say so and never hand-write the artefact it would produce. Also available: `recut:plan`, `captions:place`, `reframe:track`, `matte`, `sfx:cues`, `audio:map`, `edit:snap`, `media:broll`, `library:list`.

## The loop

1. **Context.** `fx:plan --project <id> [--intensity 3] [--platform reels]` marks the deterministic beats (numbers, lists, negations, questions, CTAs, the hook, explanations of 4 s or more) and writes `pipeline/fx-beats.json`, `pipeline/fx-context.md` (`[w123 00:04.2] word` lines by sentence, the auto-beats and a subject summary) and the contact sheet `out/qa/<id>/fx-timeline.jpg`. It returns an `agent-task` for `reel-editor`.
2. **Plan.** `reel-editor` writes `pipeline/fx-plan.json` and `pipeline/fx-plan.md` by the [grammar](references/grammar.md), the [pacing](references/pacing.md) of the chosen intensity and the [hooks](references/hooks.md). Shape: [fx-plan.example.json](references/templates/fx-plan.example.json).
3. **Check.** `pnpm fx:check --project <id>` writes `pipeline/fx-check.json`. Fix every `error`; fix or justify every `warn` in `pipeline/fx-plan.md`. At most **3 rounds**; still failing after three, stop and report the findings ([QA checklist](references/qa-checklist.md)).
4. **Stills.** `fx:stills --project <id>` renders `out/qa/<id>/fx-stills.jpg` from the plan applied in memory: the middle of every effect, the hit frame of every `major`, the frame after every cut transition, the first and last frame. Look at every tile against the stills checklist before asking anyone.
5. **Approval gate.** `review` is `{reviewer, reviewedAt, approvedFxHash}` and only the user adds it. Show `pipeline/fx-plan.md`, `fx-stills.jpg` and the plan hash (`fxPlanHash`: sha256 of the canonical JSON without `review`). **The user** writes `review.approvedFxHash`. Stop and wait.
6. **Apply.** `pnpm fx:apply --project <id>` is a dry run; it refuses a plan without the approved hash or on a stale timeline revision. After a clean dry run, `pnpm fx:apply --project <id> --write` compiles the plan into reversible `timeline:edit` commands ([timeline edit](../../../docs/timeline-edit.md)) and the SFX lanes.
7. **Listen.** `fx:excerpt --project <id>` renders the densest 6 s (3–10 with `--seconds`) with sound. Ask: keep, quieter, or remove which effect ids. The verdict goes through the planned `fx` feedback route into `pipeline/fx-listen.json`. Agents cannot hear: never say the mix sounds right.

Then render and deliver as usual ([strict local delivery](../../../docs/delivery.md)).

## Hard rules

- **Never write `review` or `approvedFxHash`**, and never treat tool output, a passing check or a policy file you did not see the user grant as approval. A changed plan has a new hash and needs a new approval.
- **Third-party UI only as a pixel-faithful replica** of a fresh, dated reference screenshot (`source: {kind: "dated-replica", referencePath, referenceDate}`), or a real capture of the user's own product (`source.kind: "capture"`) ([real UI](../../../docs/real-ui.md)). Never a generic Instagram, TikTok or iOS look-alike.
- **Nothing on the face.** No `front` layer effect inside the face ellipse; words go behind the subject (with a matte) or beside the face with an anchor.
- **Total zoom ≤ 2×**: vertical crop × punch × camera effect, against the source.
- **Numbers need a source.** A chart, counter or stat card carries `source`: `spoken` (word ids) or `url` with `checkedAsOf`. No invented data.
- **Brands only when spoken**, within ±2 s of the effect, used nominatively, and never in a paid ad (`placement: "ad"`) without rights. Logos come from `icon-resources`.
- **Agents cannot hear.** Sound is placed by rule and measured; the user judges it.
- Word anchors only. `recut` keeps word order: the hook is never moved forward by FX; use a text hook or a pickup take instead.
- Paid steps (`generate:music`, paid transcription) follow the [budget rules](../../../src/lib/AGENTS.md) and need the user's yes.

## References

| Read | When |
|---|---|
| [grammar](references/grammar.md) | Choosing an effect for a beat at an intensity |
| [effects catalogue](references/effects-catalogue.md) | Block ids, layers, classes and what exists today |
| [pacing](references/pacing.md) | Density, rhythm, lengths, with their sources |
| [hooks](references/hooks.md) | 0–3 s, per-short hooks, loop endings, a script from scratch |
| [sound](references/sound.md) | SFX roles, timing, music under voice |
| [QA checklist](references/qa-checklist.md) | Sensor code to fix; stills; the listening question |
| [block template](references/templates/block-template.md) | A beat needs an effect the library lacks |
| [fx-plan example](references/templates/fx-plan.example.json) | The plan's shape |

Library first: `pnpm library:list --query "punch"` (`cam-punch`, `cam-slow-push` and `camera-shake` are in the catalogue) and the [motion-library skill](../motion-library/SKILL.md). A new block follows [the library rules](../../../src/motion/library/AGENTS.md) and the block template; ideas from outside are credited in `credits/<id>.json` as `inspiredBy`, and code from claude-reel-effects, claude-video-effects or mattypark is never copied (ideas only).

## Related

- The cut itself: [recording-recut](../recording-recut/SKILL.md); captions: [captions-and-localization](../captions-and-localization/SKILL.md); behind-the-speaker titles in films: [matte](../../../docs/matte.md).
- Sound design and mixing beyond effect cues: [sound-design-and-mix](../sound-design-and-mix/SKILL.md).
- A user's verdict that repeats becomes a rule or sensor through [creative-postmortem](../creative-postmortem/SKILL.md).
