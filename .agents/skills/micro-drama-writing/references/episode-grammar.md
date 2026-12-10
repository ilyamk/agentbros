# Episode grammar

House starting points for a micro-drama episode, scaled to its length. They come from practitioner guidance and open-source short-drama skills (sources below) and from the harness's own pilot, not from measured audience data. Change a timing when the idea needs it and say why in the beat sheet.

## The five movements

Every episode, whatever its length, has the same five movements:

1. **Hook**: start mid-action, or on the previous cliffhanger's payoff. The hook is **in motion** (someone running with the case, a door slammed open), never a still close-up, a logo, an establishing wide or a fade from black. Kinds and rotation: [cliffhangers](cliffhangers.md#opening-hooks).
2. **Bridge**: who wants what, in one line or one on-screen title, for the viewer arriving from the feed without episode 1. It may be folded into the hook in short episodes.
3. **Escalation**: one obstacle. The character's move meets a counter and costs something. Short lines, no politeness, no small talk.
4. **Turn, a payoff**: something the viewer wanted lands **visibly**: a stage result, a win, a humiliation returned, a secret out. Something is different by the end. If the situation at the last frame equals the one at the first, rewrite.
5. **Cliffhanger, grown from the payoff**: the payoff opens a new danger, decision or doubt; stop one beat before its resolution and hold on a face or an object. No fade: the last frame is the cover and the loop point ([cliffhangers](cliffhangers.md)).

**Payoff, then hook.** Feed the viewer first, then leave the hook. A cliffhanger that arrives without a payoff before it reads as a stall, and a hard cut in the middle of a sentence is not a cliffhanger by itself.

**Reveal is not reversal.** A reveal says a secret aloud. A reversal voids someone's plan, excuse or position of power and makes earlier action read differently. Plant every reversal in an earlier episode (plant → the audience's assumption → reveal → reinterpretation → consequence) and ask of a big one: was it planted, who could know, why now, which excuse does it kill, whose plan can no longer proceed?

**The so / but test.** Read the beats aloud joined by "so" and "but": "she hides the key, **but** he finds the box, **so** she lies, **but** the guard saw her". Beats joined only by "and then" are missing a choice, a counter or a consequence.

Pacing: a cut every 1–3 s; one open question in the foreground at a time; every beat a **visible change** (a gesture, an entrance, an object, an expression), never a state the model has to infer.

## Timings per length

| Length | Hook | Bridge | Escalation | Turn | Cliffhanger | Beats, whole-episode request |
|---|---|---|---|---|---|---|
| 15 s | 0–2 s | inside the hook | 2–9 s | 9–12 s | 12–15 s | ≤ 4 |
| 20 s | 0–2 s | 2–5 s | 5–12 s | 12–17 s | 17–20 s | ≤ 5 |
| 30 s | 0–2 s | 2–5 s | 5–19 s | 19–26 s | 26–30 s | ≤ 6 |
| 60 s | 0–3 s | 3–8 s (recap may sit here) | 8–42 s, a mid-point complication near 28 s | 42–52 s | 52–60 s | two requests of ≤ 6 beats, seam at the mid-point |
| 90 s | 0–3 s | 3–10 s (recap) | 10–68 s, two complications near 30 s and 50 s | 68–80 s | 80–90 s | three requests, or shot-built |

The 20 s row is the reference; 15 and 30 s scale it. 60 and 90 s episodes behave like two or three short episodes joined at a mid-point complication, each with its own small payoff: write that seam as a hard cut on action, since it is also where generated clips join.

## Rhythm targets

Starting points the user may accept for a season, then checked as notes, never as blockers: average shot about 2.5 s; close and close-up shots at least 45 % of shots (faces carry micro-drama on a phone); at least one opposed reversal or counter-move per episode; the episode ends on its peak. A shot spent on an onlooker's reaction is cheap to generate and amplifies a payoff.

## Write for what models can show

Write actions models have seen countless times: sit, stand, turn round, hand over, grab a wrist, hug, slam a door, walk out. Avoid precise multi-object physics, micro-expressions, tiny displacements, and metaphor as action.

At outline time, flag each beat that carries a known generation risk, and decide its route before the generation plan:

| Risk | Route |
|---|---|
| Rain, smoke, water, fire | a shot-built insert, or move the beat indoors |
| Physical contact (a slap, a fight, an embrace with hands visible) | a shot-built insert cut before the contact lands, or the reaction instead of the action |
| Three or more people in frame | a crowd plan: who is carried by back or over-shoulder; or split into singles |
| Hand close-ups and small objects | a shot-built insert from an approved key frame |
| Readable text: a phone message, a report, a contract, a note | a Remotion overlay, never generated text (below) |

**On-screen text is an overlay.** Phone messages, medical or DNA reports, contracts, letters and signs are standard micro-drama hook devices and exactly where video models garble text. Generate the prop blank or out of focus, and set the exact copy from the beat sheet as a deterministic overlay tracked onto the prop or as a full-screen insert, built from library blocks. Generated readable text that carries story fails QA.

## Beat budget and generation mode

A whole-episode prompt (one reference-to-video request with timecoded shots and quoted lines) drops beats when it carries too many. The house budget is **at most 5 beats per 20 s and 6 per 30 s**, about one observable beat every 4–7 s; open-source practice arrived at the same range independently.

- A **state change over time** (dawn arriving, a wall now painted, a wound healing) is a beat of its own, or goes into a shot-built insert. Models do not show "later" unless a shot is spent on it.
- A beat that carries story (the payoff, the cliffhanger, a prop the next episode needs) and is dropped is a **regeneration trigger**, not a polish note.
- Beats that must land exactly (the cliffhanger freeze, a prop close-up, a real product, every flagged risk above) are **shot-built inserts**: a key frame first, then image-to-video for that shot, cut in during assembly. The playbook calls this the hybrid mode. Tag each insert with a camera id so reverse shots reuse the same references.
- When a whole-episode prompt must be shortened, cut from the bottom of this order: verbatim lines and the payoff and cliffhanger; each shot's purpose, start and end state and duration; continuity and pinned references; the look; model syntax; decoration.
- Mark each beat in the beat sheet with its mode: `whole` or `insert`.

## Words per episode

Budget the spoken words before writing lines: seconds × the language's planning rate ([dialogue](dialogue.md#words-per-second)), then aim at 60–75 % of that total, because reactions, silences and the held cliffhanger carry no words. A 20 s episode in English has a ceiling near 50 words and a working budget of about 30–37. Over budget, cut action beats first; under, add conflict, never small talk.

## Beat sheet row

Each row: number, movement (hook, bridge, escalation, turn, cliffhanger), start and end in seconds, what is **seen** (one visible change), who speaks and the exact quoted line, the shot size, any generation risk, and the mode (`whole` or `insert`). After any edit, reread the three beats around it for positions, props in hand and who is present. The beat sheet is what the episode QA's frame sheet is laid against: the `beats:check` command takes each beat's id, description, movement as its `kind` and expected start and end.

## Sources

Practitioner guidance, not independently measured: [StudioBinder](https://www.studiobinder.com/blog/micro-drama-script/); [Kapwing](https://www.kapwing.com/resources/how-to-create-a-high-quality-micro-drama/); [Filmustage](https://filmustage.com/blog/how-to-write-a-vertical-drama-script/); [WaveSpeed](https://wavespeed.ai/blog/ai-guides/write-a-vertical-ai-short-drama-script-that-ends-on-a-cliffhanger/). Ideas paraphrased from open-source short-drama skills (credited in CREDITS.md): payoff-then-hook, reveal versus reversal, the so / but test, rhythm targets and prompt-compression order from zenstory-ai/drama-skills; observable beats per block, reversal tracking and text props as post overlays from xixihhhh/ai-short-drama-skill; common actions, generation-risk flags and the hook in motion from eternityspring/shuohao-skills; camera-tagged shots from HKUDS/ViMax. Beat budget: the harness's hand-run pilot ([RFC 0006](../../../../docs/rfcs/0006-micro-drama-series.md#1-evidence-from-a-hand-run-pilot)).
