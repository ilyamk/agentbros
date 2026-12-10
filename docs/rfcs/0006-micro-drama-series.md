# RFC 0006: Micro-drama series: a playbook for serialised vertical drama

Status: draft proposal (2026-12-10); nothing below is implemented yet.
Date: 2026-12-10
Owner: the maintainer (`@ilyamk`)
Builds on: [content-series](../../playbooks/content-series/AGENTS.md), [ai-film](../../playbooks/ai-film/AGENTS.md), [campaign production](../campaign-production.md), [entity cards](../entity-workflow.md), [reference packs](0003-reference-packs.md), [ElevenLabs speech](../elevenlabs-speech.md), [caption styles](../captions-styles.md), [delivery](../delivery.md)

## Summary

Users ask for **micro-dramas**: serialised vertical fiction for TikTok, Reels and Shorts. Each episode lasts 15–90 seconds, opens on a hook, turns once and ends on a cliffhanger. The same characters carry a season of 5–30 episodes. The user can star in it themselves, with their own face and voice.

No playbook covers this today:

- `ai-film` directs **one** generated film.
- `content-series` schedules recurring episodes of **informational** content.

Neither knows the micro-drama craft: season arc, episode grammar, cliffhanger, recap, comment bait. Neither carries identity, voice and story state across episodes.

This RFC proposes a new playbook, **`micro-drama`**, made of three parts:

- a craft skill (`micro-drama-writing`) for the story;
- a **season = campaign, episode = `ai-video` film** route;
- a small set of tooling fixes found while producing a pilot season by hand.

It adds no new film type and no new LLM service. It adds one artefact (the series bible) and closes six gaps.

## 1. Evidence from a hand-run pilot

Two 20-second episodes of an original micro-drama were produced end to end before this RFC: script, Higgsfield Seedance 2.5 reference-to-video at 720p, about $5.29 each. One lead was played by the requesting user from their own photo. The run, in general terms:

1. **One prompt per episode works.** A six-shot, 20-second episode prompt with timecoded shots and quoted lines produced a watchable episode with native speech in the requested language. A local transcript (`speech:local`) matched every scripted line.
2. **But beats get dropped.** Each episode lost two or three scripted beats: a dawn light change, a "mural now finished" state, a closing freeze on the lead's face. A whole-episode prompt has a beat budget.
3. **Previous-episode frames make the best references.** For episode 2, stills cut from approved episode-1 frames were used as references: the lead, two supporting characters, the location wide and an antagonist silhouette. Faces, wardrobe and set held. One wardrobe item migrated between characters.
4. **The governed path was bypassed.** Both episodes ran with `AGENTBROS_REFERENCE_PACKS=off`, without entity cards, without `likenessConsent` on a card, and without a script or beat sheet artefact. The playbook must make the gated path as fast as that bypass, not bless the bypass.
5. **Tooling gaps** (G1–G3 in §10):
   - A resume after a provider "credit balance too low" failure replayed the cached failure instead of resubmitting.
   - `fal:quote` could not price fal Seedance 2.5 reference-to-video.
   - Reservations stayed unsettled ($10.59 reserved, $0 settled), so the ceiling blocked the next episode.

## 2. What good looks like

These are house starting points, not facts. The public guidance comes from practitioner blogs (see References) and is not independently measured.

**Season**

- One logline, one **season question** answered in the finale, and 2–4 recurring characters with visual anchors (wardrobe, prop, silhouette).
- Season shape:
  - episodes 1–2 establish the conflict;
  - the middle complicates it;
  - there is a reversal near two thirds;
  - the finale answers the question and may open a hook for the next season.
- A **trope** is chosen deliberately (revenge, hidden identity, rivalry, sabotage, forbidden love, underdog business) and named in the bible, so writers play it or subvert it on purpose.

**Episode** (house grammar, scaled to length; the 20 s version in brackets)

- **Hook** [0–2 s]: start mid-action or with the previous cliffhanger's payoff; a face, a shock line or a reveal.
- **Bridge** [2–5 s]: who wants what, in one line or one title, for viewers arriving from the feed without episode 1.
- **Escalation** [5–12 s]: one obstacle, short lines, no politeness.
- **Turn** [12–17 s]: something is different by the end. This is the test for every episode.
- **Cliffhanger** [17–20 s]: stop one beat before resolution and hold on a face. Do not fade: the last frame is the cover and the loop point.

**Pacing**

- A cut every 1–3 s.
- At most about 2.3 spoken words per second in Russian and 2.5 in English, with pauses counted.
- One open question at a time.

**Packaging**

- "Part N" on screen and in the caption, a pinned episode 1, a caption question that invites comments, consistent cover framing.

**Honesty**

- AI-generated people and scenes are labelled on every platform.
- A real person's face or voice appears only with their recorded consent.
- A real product is shown from the owner's photos, never invented.

## 3. Roles and expertise

Each role maps to an existing agent or skill. The only new piece is a craft skill.

| Expertise                                                       | Owner                                                                                  | New?            |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------- | --------------- |
| Audience, platform, proposition, hook mechanic                  | `strategist`                                                                           | no              |
| Series concept and tropes, several stances                      | `concept-director` (ideas), `creative-director` (blind review)                         | no              |
| Season arc, episode beat sheets, dialogue, cliffhangers         | `script-writer` with **`micro-drama-writing`**                                         | skill is new    |
| Story state across episodes (who knows what, open loops, props) | series bible (§5), kept by `script-writer`                                             | artefact is new |
| Characters, locations, props as versioned identities            | `world-and-entity-bible`, `entity:card`                                                | no              |
| Reference preparation per episode or shot                       | `reference-preparation`, `refs:*`                                                      | no              |
| Voices: casting, cloning the consenting user, performance       | `narrator-director`, `voices:manage`, `generate:dialogue`, `directing-and-performance` | no              |
| Shot grammar                                                    | `cinematography`                                                                       | no              |
| Model choice and price                                          | `models:pick`, `fal:find`, `hf:quote`, `fal:batch`                                     | no              |
| Generation                                                      | `generate:model` through jobs and budget                                               | no              |
| Assembly, music, SFX, captions, Reel FX                         | `motion-engineer`, `sound-director`, `captions-and-localization`, `reel-editing`       | no              |
| Technical QA and taste review                                   | `qa-reviewer`, `creative-critic`                                                       | no              |
| Platform versions                                               | `delivery.ts` formats and variants, `localise-campaign`                                | no              |

`micro-drama-writing` holds the craft that does not fit a 12 KiB playbook:

- episode grammar per length (15, 20, 30, 60, 90 s);
- the cliffhanger catalogue: reveal, threat, choice, arrival, object, line cut-off;
- recap patterns;
- a trope sheet with subversions;
- dialogue rules: subtext, no exposition, words-per-second budgets per language;
- comment-bait patterns;
- a season-arc template.

It is reference material in `references/`, linked from the playbook, never restated there.

## 4. Route: season as campaign, episode as `ai-video` film

**Decision**

- The `micro-drama` playbook binds a **campaign** project for the season, using the `content-series` mechanics: pinned identities, dated episodes, shared materials, allocations.
- Each **episode** is a child project on the existing `ai-video` film route, bound to `micro-drama`.

**Why**

- Seasons need shared, pinned identities and per-episode budgets. Campaigns already own those.
- Episodes need the film chain's gates and specialists. `ai-video` already provides them: reference, narration, material, look, beat sheet, animatic, build, sound.

**Single episode**

- A one-off micro-drama, or a pilot before the season is greenlit, binds the playbook directly on a film project (`film:init --type ai-video --playbook micro-drama`).
- It later becomes a campaign member through the campaign's existing-project adapter.

**Not chosen**

- A new film type `micro-drama`: the steps are the same as `ai-video`. Only the step briefs and QA lines differ, and playbook `qa` lines and `stepRead` already carry those. If a real step turns out to be missing, adding a type means changes to `src/lib/film/routes.ts`, `coverage.ts` and [architecture](../architecture.md). That is deferred until evidence demands it.

**To verify before implementation**

- Can a campaign member's bespoke-film adapter carry a child playbook other than `ai-film`? If not, the adapter gains a `playbook` field (G7).

## 5. The series bible

One new artefact per season: `pipeline/series-bible.json` (schema in `src/types/`), with a rendered `series-bible.md`. It holds:

- **Logline**, season question, trope, tone, platform set and episode length.
- **Characters**: an `entity:card` id and **pinned revision** for each; voice `VoiceRef` with `selection`/`selectionSha256`; speaking style; secret.
- **Locations and props**: card ids and revisions.
- **Arc**: one row per episode, with the turn, the cliffhanger and the open loops it opens or closes.
- **Story state after each delivered episode**: who knows what, where each prop is, what changed visually (a finished mural, a wound, a costume change).
- **Continuity frames**: for each character and location, the hashes of the approved frames from the latest delivered episode that the next episode will use as references.

Story state is what lets an agent continue a season without rereading every episode. The `script-writer` updates it at each episode's delivery, and the user approves it together with the episode.

**Continuity frames become card revisions.** The approved stills from episode N (the evidence in §1.3) are registered with `asset:import` and attached to a new `entity:card --action revise` revision with the same `fixedSentence`. Episode N+1's reference pack pins that revision. Identity then drifts only through reviewed revisions, never through ad-hoc stills.

## 6. Process

### Season setup (once)

| #   | Step                                                                                                                  | Owner, tool                                                | Gate                      |
| --- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------- |
| 1   | Brief: premise, audience, platforms, episode length and count, budget, autonomy                                       | `brief-collector`, `film:policy`                           | user                      |
| 2   | Strategy and three series concepts in different stances                                                               | `strategist`, `concept-director`, `creative-director`      | user picks one            |
| 3   | Bible draft: arc, characters, tropes, look                                                                            | `script-writer` + `micro-drama-writing`, `design-director` | user                      |
| 4   | Character and location cards: from the user's photos (with `likenessConsent`), or generated stills (`generate:image`) | `entity:card`, `world-and-entity-bible`                    | user approves each card   |
| 5   | Voices: library voices, or a clone of a consenting person; four calibration takes                                     | `narrator-director`, `voices:manage --action approve`      | user listens and approves |
| 6   | Pilot episode through the episode loop                                                                                | below                                                      | user                      |
| 7   | Campaign init with per-episode allocations                                                                            | `campaign:production --action plan/init`                   | user approves plan        |

### Episode loop (per episode)

| #   | Step                                                                        | Owner, tool                                                    | Gate                            |
| --- | --------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------- |
| 1   | Beat sheet and lines from the bible's arc row and the previous story state  | `script-writer`                                                | autopilot-passable (`script`)   |
| 2   | Generation plan: whole-episode or shot-built (§7); model and quote          | `asset-planner`, `models:pick`, quotes                         | money gate                      |
| 3   | Dialogue takes when voices are synthesised or cloned                        | `generate:dialogue`, `narration:check`                         | autopilot-passable within spend |
| 4   | Reference pack: pinned cards and continuity frames, speech takes            | `refs:plan`, `refs:derive`, `refs:pack`                        | pack approval                   |
| 5   | Generate                                                                    | `generate:model`                                               | within the policy's `spend-usd` |
| 6   | Episode QA (§8)                                                             | `qa-reviewer`, `creative-critic`                               | regenerate or accept            |
| 7   | Finish: assembly, captions, "Part N", music bed, Reel FX at a low intensity | `motion-engineer`, `captions-and-localization`, `reel-editing` | —                               |
| 8   | Platform versions and delivery check (§9)                                   | `delivery.ts`                                                  | user approves the episode       |
| 9   | Story-state update and continuity frames into new card revisions            | `script-writer`, `entity:card --action revise`                 | with step 8                     |

### Interactive versus autopilot

There is no new autonomy mechanism. `pnpm film:policy` already offers:

- `--autonomy autonomous`;
- `--spend-usd`, which lets the policy approve paid items within a bound;
- `--auto-pass concept,script,material-free`;
- `--final-review-only`;
- `--pre-answer` for format and caption style.

The campaign's allocations bound each episode. Autopilot can then run the episode loop end to end and stop only at the final review.

**Never autopilot**

- consent to a real person's likeness or voice;
- a budget raise beyond the user's words;
- publishing;
- a change to a pinned identity;
- music and quality verdicts, which belong to the user. Agents cannot hear.

## 7. Generation modes

**A. Whole-episode prompt**

- One reference-to-video request for the whole episode (Seedance 2.5 accepts 4–30 s), with timecoded shots and quoted lines.
- It is the cheapest and keeps one continuous take of light and sound.
- **Beat budget:** at most 5 beats per 20 s and 6 per 30 s. Every beat must be a visible change the model can show. State changes over time ("dawn arrives", "the wall is now finished") go in a beat of their own or in mode B.
- A dropped beat that carries story is a regeneration trigger, not a polish note.

**B. Shot-built**

- The `ai-film` method: key frames first, image-to-video per shot, cut on action.
- It costs more and takes longer, but every beat is directed. Use it when a beat must land exactly: the cliffhanger freeze, a prop close-up, an exact product.

**Hybrid**

- Mode A for the body of the episode, plus a mode B insert for the cliffhanger and any must-land beat. Cut together in assembly.

**Speech ownership** is decided per episode, as `compile.ts` already enforces for Seedance 2.x:

| Mode               | When                                                             | Speech                                                                       | Lip sync         |
| ------------------ | ---------------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------- |
| `native`           | Fastest; voices that are not a specific person                   | the video model generates it                                                 | native           |
| `reference-driven` | The voice must be a cloned or cast voice                         | ElevenLabs dialogue takes attached as audio references (`@Audio`)            | follows the take |
| `replace-in-edit`  | Exact words matter more than lip sync, or for localised versions | generated video without speech; the approved takes are laid over in assembly | approximate      |

A cloned voice is used only under `reference-driven` or `replace-in-edit`, and only with the consent recorded on its `VoiceRef`.

**Model choice** goes through `models:pick` and quotes, never a hard-coded favourite. At the 2026-12 quotes, the same Seedance 2.5 request was about 44% cheaper on Higgsfield than on fal at 480p, 720p and 1080p. fal alone offers 4K and a draft-then-complete mode. Single-clip 30 s models (Seedance 2.5, Wan 3.0, Cinema Studio 4.0) avoid seams. Two- or three-clip models need a seam-aware cut.

## 8. Episode QA

These checks go in the playbook's `qa`, on top of the `ai-video` QA.

1. **Lines:**
   - The transcript (`speech:local`, free) is diffed against the approved lines. A missing or wrong line fails.
   - Pronunciation of names is checked by the user, because agents cannot hear.
2. **Beats:** a frame sheet (one still per 1–1.5 s) is laid against the beat sheet. Each beat is present, partial or missing. A missing turn or cliffhanger fails.
3. **Identity:** `asset:board` places the episode's frames beside the pinned cards and checks face, wardrobe invariants and props. A swapped wardrobe item or a changed face is a regeneration, never a seed lottery on an approved card.
4. **Last frame:** it holds on the intended image, with no fade and no blur on the subject.
5. **Safe zones:** captions and "Part N" sit outside each platform's overlay areas ([caption styles](../captions-styles.md#placement)).
6. **Technical:** duration, fps, loudness through `delivery.ts`, plus `film:measure` for cut rhythm.

## 9. Platform versions and integrity

**Per-platform adaptation** is in scope and uses existing delivery formats and variants, or `localise-campaign` for languages:

- length cut-downs (a 90 s episode into a 30 s teaser);
- alternative hook openings (A/B, through `ad-experiments` mechanics);
- clean and captioned variants;
- caption placement per platform;
- subtitle languages and dubbing;
- cover frame and title per platform;
- aspect versions where a platform needs them.

**Out of scope, and an anti-pattern in the playbook.** Changing a video so that platform duplicate or fingerprint detection does not recognise it:

- invisible noise, mirroring, re-timing or cropping for that purpose;
- stripping metadata or Content Credentials (C2PA);
- removing or omitting AI-generated labels.

The harness does not build this, and an agent declines it. Each platform version must be a legitimate creative or format adaptation, and each carries the platform's AI label. The delivery hand-off lists the labels to set at upload: TikTok AI-generated, YouTube altered-or-synthetic, Meta AI info, EU Article 50 disclosure.

## 10. Gaps to close

| #   | Gap                                                                                                                                                  | Proposed fix                                                                                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | Resuming an operation that failed with a provider credit or balance error replays the stored failure; the user must start a new operation            | Classify "insufficient balance" as a retryable pre-billing failure: the same operation resubmits on resume, with no charge recorded. Test with a fixture response |
| G2  | `fal:quote` and the `generate:model` dry-run cannot price fal Seedance 2.5 reference-to-video, although `fal-unit-semantics.json` has the tier table | Derive the generated-seconds quantity from `duration` (a string enum on fal) and `resolution`                                                                     |
| G3  | Published Higgsfield jobs stay reserved, not settled, so the ceiling fills and blocks the next episode                                               | A settle-or-reconcile step after publication (provider usage or a `--receipt`), surfaced by `campaign:next` before the next episode's admission                   |
| G4  | Whole-episode prompts have no reference-pack shape: a pack is per shot                                                                               | Allow a pack for a multi-shot, single-request episode: one requirement set, all cards and frames, markers compiled once                                           |
| G5  | No beat check: dropped beats were found only by eye                                                                                                  | A `beats:check` helper: a frame sheet plus the beat list rendered side by side for the critic and the user, with optional vision inspection (`vision:inspect`)    |
| G6  | No series bible artefact or story-state update                                                                                                       | Schema, render to Markdown, update at episode delivery (§5)                                                                                                       |
| G7  | Unverified: a campaign member may not carry a child playbook other than `ai-film`                                                                    | If confirmed, add `playbook` to the bespoke-film adapter                                                                                                          |

## 11. What lands in the repository

1. `playbooks/micro-drama/`:
   - `AGENTS.md` in the required section order, at most 12 KiB, status `draft`;
   - `playbook.json` with:
     - triggers in en, ru and zh (`micro drama`, `vertical drama`, `mini series`, `мини-драма`, `мини-сериал`, `вертикальный сериал`, `微短剧`, `竖屏短剧`), with `短剧` and `сериал` in `generic`;
     - `notFor` both ways with `ai-film`, `content-series`, `ugc-ad` and `teaser-trailer`;
     - `qa` lines from §8;
     - `stepRead` pointing to the skill's references at the script and material steps;
     - profiles for TikTok, Reels and Shorts.
2. `.agents/skills/micro-drama-writing/` with `SKILL.md` and `references/`: episode grammar, cliffhangers, tropes, season arc, dialogue budgets.
3. Neighbours:
   - move the `ai-film` zh trigger `ai短剧` to `micro-drama`;
   - add `notFor` entries in `ai-film` and `content-series`.
4. `tests/fixtures/playbooks/match-corpus.json` with requests in three languages, plus neighbours' requests it must not steal. `pnpm playbook --eval` must not lose a top-1.
5. Series-bible schema and a test; gap fixes G1–G7, each with its test.
6. `pnpm playbook --check`, `pnpm playbook --write-doc`, `docs/AGENTS.md` RFC index line.

## 12. Rollout

1. **Draft playbook and skill.** No code. Run one pilot season by hand on the gated path: cards, pack, dialogue takes, QA as described. Record the user's verdicts in memory.
2. **G1–G3.** These fix money and resume safety and block autopilot.
3. **G4–G6.** Whole-episode packs, beat check, series bible. Then autopilot for the episode loop.
4. **`ready`.** After a second season, by a different user or premise, passes the method without hand fixes. **`proven`** only after a user accepts a delivered season recorded in `evidence`.

## 13. Open questions

1. Episode length default: 20, 30 or 60 s? Platforms reward different lengths, and costs scale linearly. Proposal: ask at intake, default to 30 s.
2. Should the user's own recorded footage (they act, the model fills the other roles) be a variant using `footage:next` for their shots? Likely yes, as `variant: hybrid-footage`.
3. Where should the story state live once a season spans several campaigns, for example a season 2?
4. Is a paywall or "episode 8–10 cliffhanger" strategy in scope? It is a monetisation choice outside the harness.

## References

- Episode structure and cliffhangers (practitioner guidance): [StudioBinder](https://www.studiobinder.com/blog/micro-drama-script/), [Kapwing](https://www.kapwing.com/resources/how-to-create-a-high-quality-micro-drama/), [Filmustage](https://filmustage.com/blog/how-to-write-a-vertical-drama-script/), [WaveSpeed](https://wavespeed.ai/blog/ai-guides/write-a-vertical-ai-short-drama-script-that-ends-on-a-cliffhanger/).
- Series packaging on TikTok: [socialk.it](https://socialk.it/en/blog/tiktok-series-content-strategy), [CapCut](https://www.capcut.com/create/cliffhanger-endings-short-form-video-series).
- Labelling: see the links in [ai-film](../../playbooks/ai-film/AGENTS.md#references) (YouTube, TikTok, Meta, EU AI Act Article 50).
- Seedance 2.5 at Higgsfield: [higgsfield prompting](../higgsfield-prompting.md#seedance-25-at-higgsfield). fal tiers: `src/lib/models/fal-unit-semantics.json`.
