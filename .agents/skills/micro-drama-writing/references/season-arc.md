# Season arc and series bible

A season is one question asked in episode 1 and answered in the finale. Everything between complicates it. The series bible holds the season's plan and its running story state, so any agent can write the next episode without rewatching the season.

## Template

1. **Logline**: one sentence, protagonist + want + obstacle + stakes.
2. **Season question**: the yes-or-no or who-or-what the finale answers ("Will she get the shop back?", "Who sent the letters?").
3. **Trope** and whether it is played or subverted ([tropes](tropes.md)).
4. **Characters**: 2–4 recurring, each with a **visual anchor** a model can hold (a wardrobe item, a prop, a silhouette, a hair colour), a speaking style and a secret. Antagonists act from a motive of their own, never as props who provoke for no reason. More than four recurring faces costs cards, references and recognition.
5. **Shape**, scaled to the episode count:
   - episodes 1–2 establish the conflict and the season question, and land the first real payoff in episode 1;
   - the middle complicates it: each episode one new obstacle, loop or alliance; two steps forward, one back;
   - a **reversal near two thirds**: what the lead believed turns out false, the strongest reveal of the season;
   - the finale answers the season question and may open one hook for a next season.

| Episodes | Establish | Complicate | Reversal | Finale |
|---|---|---|---|---|
| 5 | 1 | 2–3 | 4 | 5 |
| 10 | 1–2 | 3–6 | 7 | 8–10 |
| 20 | 1–2 | 3–12 | 13–14 | 15–20 (a final run of escalating cliffhangers) |
| 30 | 1–3 | 4–19 | 20 | 21–30 (a secondary reversal near 25) |

## Payoff ladder

Plan each episode's payoff in the arc row, not only its cliffhanger. Kinds: identity revealed to those who scorned it, a wrong returned, a comeback, an emotional burst, a mystery answered. Never the same kind three episodes running; intensity rises across the season and the strongest comes last. A payoff needs a setup (the lead held down first) and is amplified by **onlookers' reactions**; keep the lead's low point short.

**Delete test.** For each arc row ask: if this episode were deleted, which later step breaks? If nothing breaks, the episode advances no thread; merge or rewrite it.

Outline in batches of at most ten episodes: longer batches repeat hooks and drift characters.

## Open loops

An open loop is a question the audience is waiting on. Each arc row lists the loops it **opens** and **closes**.

- One loop is in the foreground of each episode; at most two or three are open across the season at once.
- A loop opened must close, or be handed explicitly to the next season in the finale.
- Close an older loop in the same episode that opens a new one: viewers get a payoff and a new reason to watch.

## Story state and the handoff

After each delivered episode, the story state is written as a **handoff** to the next episode, concrete enough to act on: named objects, people, places and deadlines ("the key is in his coat; the meeting is at eight tomorrow at the warehouse"), never mood words ("tension rises").

- **Facts with a validity window.** A wound, a lost prop, an exposed secret or a costume change holds from the episode it happens until the episode a visible cause ends it. Nothing resets silently.
- **Knowledge, per character and for the audience.** Who knows each fact, and whether the audience knows it. A character never acts on knowledge not yet revealed to them; dramatic irony is planned from what the audience knows and they do not.

**Continuity check before writing.** Before an episode's beat sheet, the season's `series:bible` command runs its `check` action against the bible and the new episode's plan. Resolve every finding before writing: a character acting on knowledge they lack, a timeline paradox, an unexplained reset of a wound or prop, a reveal already made, a closed loop reopened, an identity conflict, or an episode that advances no thread.

## Series bible fields

The schema is the source of truth: `SeriesBibleSchema` in [series-bible.ts](../../../../src/types/series-bible.ts). In prose, it holds:

- **Season**: logline, season question, trope, tone, target platforms, episode length in seconds and episode count.
- **Characters**: for each, the entity card id and the **pinned revision** every episode uses, an optional voice reference (with its selection hash and recorded consent for a cloned voice), speaking style and secret.
- **Locations and props**: entity card ids and pinned revisions.
- **Arc**: one row per episode: title, turn, cliffhanger, loops opened and loops closed.
- **Story state**, appended after each delivered episode and approved by the user with it: the handoff (summary, objects, people, places, deadlines), facts with the episode they hold from and, once ended, until and by what, which character learned which fact and which facts the audience knows, the open loops with the episodes that opened and closed them, where each prop is, and what changed visually.
- **Continuity frames**: for each character, location or prop, the hash and path of the approved still from the latest delivered episode that the next episode uses as a reference, marked as taken before the first drift point, with a note of what drifted after it ([continuity](continuity.md)).

The `series:bible` command creates the file (`init`), validates it, runs the pre-episode `check`, renders `series-bible.md` and appends a delivered episode's story state with the user's words; never edit story state by hand around it.

## Sources

Season structure is practitioner guidance, not independently measured: [StudioBinder](https://www.studiobinder.com/blog/micro-drama-script/); [Filmustage](https://filmustage.com/blog/how-to-write-a-vertical-drama-script/); [socialk.it](https://socialk.it/en/blog/tiktok-series-content-strategy). Ideas paraphrased from open-source short-drama skills (credited in CREDITS.md): the payoff ladder, phases and short low point from 0xsline/short-drama; the concrete handoff from zenstory-ai/drama-skills; facts with validity windows, character and audience knowledge and the pre-episode memory check from xixihhhh/ai-short-drama-skill and lixiaoxiao9888-create/manju-laoli-skill; outline batches of ten from eternityspring/shuohao-skills. Bible: [RFC 0006 §5](../../../../docs/rfcs/0006-micro-drama-series.md#5-the-series-bible).
