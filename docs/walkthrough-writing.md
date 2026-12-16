# Writing a walkthrough

Last updated: 2026-12-15

How the words of a [scripted walkthrough](walkthroughs.md) are made: the study of the product, the brief, the outline, the lines and the voice. The [screen-walkthrough playbook](../playbooks/screen-walkthrough/AGENTS.md) orders the steps; this page holds the craft. A walkthrough is judged by its words first: the camera, cursor and style only carry what the lines say.

## Order and gates

| Step | Output | Gate |
|---|---|---|
| 1. Brief | `brief` in `walkthrough.json`: audience, goal, values, call to action, placement | the user answers the intake |
| 2. Research | `walkthrough/research.md` | the user confirms the values and claims |
| 3. Outline | one row per chapter in `research.md`: task, value, proof on screen | the user approves the outline |
| 4. Lines | `chapters[].beats[].say`, actions, marks, `tone` | `walkthrough:verify` passes; the user approves `script.md` by its hash |
| 5. Voice | casting samples, then the takes | the user picks the voice and the spend; then listens |
| 6. Picture | `walkthrough:time`, `capture`, `render` | the user approves the film |

Nothing is voiced with a paid engine before step 4 is approved. `walkthrough:script` prints the craft warnings below at step 4, and `walkthrough:time` measures them again on the real takes (`metadata.craft`).

## 1. Brief

`brief` in `walkthrough.json` (schema in `src/types/walkthrough.ts`):

- `audience`: who watches and in what moment ("founders who lose track of warm intros", "a new admin on day one").
- `goal`: the one thing the viewer should understand or feel at the end, in one sentence.
- `values`: up to five, most important first. Each must be shown by a beat, not only said.
- `cta`: the last line's job, a verb and where ("Download OKKO at okko.app"). Per locale.
- `placement`: where it plays (site hero, help centre, YouTube, LinkedIn); it sets length and captions from the playbook's `profiles`.

## 2. Research the product

Study the product before writing a line. Sources, in order of trust:

1. **The running product**, opened in the build the walkthrough records: click every screen the film may show, note what each does and what it is called on screen.
2. **The user's words** about it: the brief, a pitch, a landing page they wrote.
3. **The product's own docs**: README, help pages, changelog, in-app empty states and onboarding copy.
4. **The code**, when the repository is at hand: route names, fixtures and demo scenarios show what the product can show with story data.

Write `walkthrough/research.md` with these sections:

- **What it is**: one sentence, in the user's terms, without adjectives.
- **For whom and when**: the audience's situation before the product; the job they hire it for.
- **Values**: three to five, each with the screen and state that proves it ("finds who can help: the goal map lights the three people with a path"). Drop a value nothing on screen can prove.
- **The moment it lands**: the one screen where the viewer gets it (the "aha"). It goes in the first 6 seconds or right after the hook.
- **How it differs**: from the obvious alternative (a spreadsheet, a CRM, doing nothing), in one or two lines.
- **Vocabulary**: every label the script will say, copied exactly as on screen in each locale, and the product's own nouns (a "goal", not a "project").
- **Claims**: each claim the script makes, marked `seen` (shown in the product), `stated` (from the user or docs, not shown) or `not true`. Only `seen` claims are said as facts.
- **Story data**: the people, numbers and messages the scenes need, all invented; never real people's data.
- **Outline**: one row per chapter: the task, its value, the proof on screen, the target length.

## 3. Shape the story

Pick the structure from the variant; each chapter still follows one task.

| Variant | Structure |
|---|---|
| tutorial, lesson, onboarding | result first (2-4 s), then the steps in order, a recap line on the finished state |
| promo | hook on the result or the aha, the pain in one line, the mechanism shown, one proof a competitor could not film, call to action |
| release | what is new in one line, before and after, how to use it, where to find it |
| social | one value, hook in the first 2 s, 15-30 s, captions carry it with sound off |

## 4. Write the lines

One beat is one spoken line and what the screen does while it is said.

- **Show while you say.** Every line longer than 2.5 s moves something: the cursor hovers what the voice names, a mark sweeps under the words, or the camera holds a `focus`. A still screen under a talking voice reads as a frozen video (`static` warning).
- **Hook in 6 seconds.** The first line acts on screen and lands within 6 s (`hook`). Open on the result or the aha, not on a greeting or the logo.
- **One idea per line**, benefit first, then what is seen: "Every goal shows who can help. These three already have a path." Not a feature list.
- **Say labels exactly** as the screen shows them, in that locale; put the anchor word (`on`) on the label so the click lands as it is said.
- **Concrete over abstract**: a named person, a real-looking number, a state that changes. Cut "simply", "just", "easy", "powerful", "seamless".
- **Rate**: about 2.5 words a second in English and 2.2 in Russian; above 1.2 times that the line is rushed (`pace`). Over 30 words, split the beat.
- **Write for the ear**: short sentences, contractions, no parentheses or abbreviations the voice would spell out; numbers as they are spoken.
- **End on the call to action** from the brief, its key words in the last line (`cta`), held on the final frame.
- **Read it aloud** at the target rate with a stopwatch before any take. If you stumble, the voice will too.

Each language is written, not translated: the same values and beats, its own sentences, its own labels and anchor words.

## 5. Direct the voice

- **Casting**: shortlist two or three voices (`pnpm voices`) in each locale, voice the hook line with each as a quoted sample, and let the user pick by ear. A different narrator per locale goes in `voice.locales`.
- **Model and take**: `eleven_v4` with `take: "chapter"`, so each chapter is read as one continuous performance and cut into beats afterwards ([walkthroughs](walkthroughs.md#voice)).
- **Tone per beat**: a `tone` where the delivery turns (`curious` on the hook, `warm` on the payoff, `excited` on the proof); leave the rest to the flow of the take. Never on every beat.
- **Pronunciation glossary**: every brand, product name, Latin word in a non-Latin script and acronym (`pronounce` warning lists them) gets IPA in `voice.pronunciations`, or the locale's own in `voice.locales.<locale>.pronunciations`, checked in a sample before the full take.
- **Pauses**: the chapter take keeps its own breath; add a `hold` only where the screen needs time to be read.
- **Listening**: agents cannot hear. Ask the user to check the brand name, stress on the labels, the energy of the hook and the last line, and the music level under the voice.

## 6. Review before the voice

Ask a fresh reviewer (the `creative-critic` agent or the user) to read `script.md` against the brief:

- Does the first line show the result or the aha within 6 s?
- Is every value in the brief proved by a beat on screen?
- Is every claim `seen` in research?
- Would a viewer from the audience know what to do after the last line?
- Is there any line where nothing moves?

Then fix the lines, rerun `walkthrough:script` until its craft warnings are either cleared or accepted by the user, and ask for the approval by hash.

## Craft warnings

| Rule | Means | Fix |
|---|---|---|
| `brief` | no `brief` in walkthrough.json | write audience, goal, values, cta |
| `research` | no `walkthrough/research.md` | study the product (step 2) |
| `hook` | the first line does not act, or runs over 6 s | open on the result; shorten |
| `static` | over 2.5 s of voice with nothing moving | hover what is named, add a mark or a focus |
| `pace` | rushed (measured on the takes) or over 30 words | cut words; split the beat |
| `vector` | a raster picture where a logo, icon or drawing belongs | find the original SVG with `pnpm logo:find`; only a wallpaper, a photo or the product's own screen may be raster |
| `pronounce` | brand, caps or Latin words with no IPA | check in a sample; add IPA where misread |
| `cta` | the last line lacks the brief's call to action | end on it |
