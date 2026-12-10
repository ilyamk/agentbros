---
name: micro-drama-writing
description: Write micro-drama seasons and episodes: arc, beats, lines, cliffhangers.
---

# Micro-drama writing

The story craft of the [micro-drama playbook](../../../playbooks/micro-drama/AGENTS.md): serialised vertical fiction, 15–90 s per episode, the same characters across a season of 5–30 episodes. The playbook owns the route, the gates, generation and QA; this skill owns the words and the structure. The `script-writer` agent uses it for the season arc, each episode's beat sheet and lines, and the story-state update after each delivered episode.

Read the approved brief, the season's series bible (`pipeline/series-bible.json` in the season project, rendered to Markdown) and the previous episode's story state first. Existing approval and no-spend instructions take precedence. Every number in the references is a **house starting point** drawn from practitioner guidance, not a measured fact: change it when the episode's idea needs it, and say why.

## What to read, and when

| Writing | Read |
|---|---|
| A season: logline, season question, trope, arc rows, bible fields | [season arc](references/season-arc.md), [tropes](references/tropes.md) |
| One episode's beat sheet at its length (15, 20, 30, 60, 90 s) and its generation beat budget | [episode grammar](references/episode-grammar.md) |
| The opening hook, the ending, their rotation, and the recap policy per platform | [cliffhangers](references/cliffhangers.md) |
| Lines, words-per-second budgets, on-screen titles, the caption question | [dialogue](references/dialogue.md) |
| References across episodes: authorities, continuity frames, location plates, turnarounds, voices | [continuity](references/continuity.md) |
| Dispositions for defects, the cold-viewer pass, the retry budget, cost per accepted second | [episode QA](references/episode-qa.md) |

## Decision and output

- **Season**: the bible's logline, season question, trope (played or subverted on purpose), tone, platforms, episode length and count, characters with their secrets and speaking styles, and one arc row per episode (title, turn, cliffhanger, the open loops it opens and closes). The schema is `SeriesBibleSchema` in [series-bible.ts](../../../src/types/series-bible.ts); the `series:bible` command creates it, validates it, checks a new episode against it, renders the Markdown and appends story state. Never invent fields beside the schema.
- **Episode**: a beat sheet whose rows are hook, bridge, escalation, turn and cliffhanger at the episode's timings, each beat a visible change a model can show, generation risks flagged, and every line quoted exactly as it must be spoken, with the speaker. The turn lands a visible payoff and the cliffhanger grows out of it: if nothing is different at the end, the episode is not ready.
- **After delivery**: the story-state handoff (named objects, people, places and deadlines; facts with the episodes they hold for; what each character and the audience knows) that the user approves with the episode, so the next episode is written from the bible rather than by rewatching. Before the next beat sheet, the bible's pre-episode `check` must be clean.

## Worked decisions

- A 20 s episode with six scripted beats goes into a whole-episode request: cut one beat or move the cliffhanger freeze into a shot-built insert. Five beats is the house budget for 20 s.
- The previous episode ended on a choice; this one opens on the consequence already under way, not on the choice being made again.
- A villain explains their plan in a line: cut it, and show one action that reveals the plan instead.

- A phone message carries the cliffhanger: the phone is generated with a blank or unreadable screen, and the message is a deterministic overlay with the exact words.

Failure to avoid: an episode that only repeats the last one's conflict at a higher volume. Escalation must change the situation, not the shouting.

Ideas in the references are paraphrased from open-source short-drama skills, credited in [CREDITS.md](../../../CREDITS.md); none of their text or code is copied, and nothing from GPL, AGPL, non-commercial or unlicensed sources is used.

## Review

Does each episode land a payoff and turn? Do the beats pass the so / but test? Does the cliffhanger stop one beat before resolution on a face or object the model can hold? Do the lines fit the words-per-second budget with pauses counted? Is exactly one question foregrounded? Is every real person, voice and product cleared under the playbook's consent rules? Agents cannot hear: pronunciation and performance are the user's verdict.
