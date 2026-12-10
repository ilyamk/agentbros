# Dialogue, titles and captions

Micro-drama dialogue is short, charged and carried by faces. Lines are written to be generated or performed exactly as written, so every word costs screen time and model attention.

## Rules

- **Subtext over statement.** Characters want things and hide things; they rarely say either. "You kept the key" beats "I know you betrayed me".
- **No exposition.** Never "As you know, your father left the company to me". Show the will on the table, or let a hostile character use the fact as a weapon.
- **Conflict in every line.** Each line attacks, deflects, tests or refuses. Greetings, thanks and small talk are cut.
- **Short lines, one breath each.** Usually 3–8 words; at most about 15 English words or 35 Chinese characters, sayable in one breath. A longer line is a monologue the model will rush or drop.
- **Action between exchanges.** After two or three lines, an action or a reaction shot before the next line.
- **Voice-over is rare.** At most two or three voice-over lines per episode, never to explain the backstory.
- **Interruptions and silence.** A line cut by another speaker, or a held look instead of a reply, often plays better than the reply.
- **Names sparingly.** Use a name when it identifies who is addressed in a group or lands as a blow; avoid hard-to-pronounce names a native-speech model will mangle.
- **Speakable by the model.** Numbers, dates and abbreviations written out as spoken; no stage directions inside the quoted line.
- **Quoted exactly, with the speaker.** The beat sheet quotes every line; the generation prompt carries it verbatim; the transcript check compares against it.

## Words per second

House starting points with pauses counted. The planning rate sets the budget; nothing goes past the ceiling. Aim at 60–75 % of the planning-rate total for an episode ([episode grammar](episode-grammar.md#words-per-episode)).

| Language | Planning rate | Ceiling | 20 s at the planning rate | Note |
|---|---|---|---|---|
| English | 2.5 words/s | 2.5 words/s | about 50 words | Practitioners plan near 3 words/s; the house keeps 2.5 because native generated speech and held reactions need the room |
| Russian | 2.3 words/s | 2.3 words/s | about 46 words | Longer words; matches the calm spoken rate used elsewhere in the harness |
| Chinese (Mandarin) | 4 characters/s | 4.5 characters/s | about 80 characters | Count characters, not words; never stretch speech to fill time |
| Other languages | measure | — | Time one read-aloud of the lines with pauses and keep the episode under its length |

Actual timing comes from the generated or recorded speech and its transcript, never from this table. Remove a line rather than speed delivery until it is unintelligible.

## On-screen titles

- "Part N" on screen in the first seconds of every episode and in the caption; consistent placement and type across the season.
- A bridge title, when used, is three to five words of situation ("She knows. He doesn't."), set as type over picture, never generated inside the shot.
- Titles and burned captions sit inside the platforms' safe zones; the playbook links the placement rules.

## Caption and comment prompts

A caption invites a reply because the story leaves a real question open, not because it asks for engagement.

| Pattern | Example shape |
|---|---|
| **The viewer's choice** | "Would you have opened it?" |
| **Prediction** | "Who sent the letter? Your guess before Part 5." |
| **Side-taking** | "Was she right to stay silent?" |
| **Detail hunt** | "One thing in this scene was there in Part 1." |

Every caption carries "Part N" and the series name; pin episode 1 on the profile so new viewers can start there.

**Anti-pattern: engagement bait.** "Comment 1 for Part 2", "like if you want more", "tag a friend who…" and similar asks for interaction unrelated to the story. Meta has publicly said it demotes engagement bait; treat every platform as doing the same, and write a story question instead.

## Sources

Practitioner guidance, not independently measured: [StudioBinder](https://www.studiobinder.com/blog/micro-drama-script/); [Kapwing](https://www.kapwing.com/resources/how-to-create-a-high-quality-micro-drama/); [WaveSpeed](https://wavespeed.ai/blog/ai-guides/write-a-vertical-ai-short-drama-script-that-ends-on-a-cliffhanger/); series packaging: [socialk.it](https://socialk.it/en/blog/tiktok-series-content-strategy), [CapCut](https://www.capcut.com/create/cliffhanger-endings-short-form-video-series). Engagement bait: [Meta, fighting engagement bait on Facebook](https://about.fb.com/news/2017/12/news-feed-fyi-fighting-engagement-bait-on-facebook/). Ideas paraphrased from open-source short-drama skills (credited in CREDITS.md): the one-breath cap, action between exchanges, the voice-over limit and the Chinese rates from eternityspring/shuohao-skills, zenstory-ai/drama-skills and lixiaoxiao9888-create/manju-laoli-skill. Speech rates: house starting points ([RFC 0006 §2](../../../../docs/rfcs/0006-micro-drama-series.md#2-what-good-looks-like); Russian as in [script-and-education](../../script-and-education/SKILL.md)).
