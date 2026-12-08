# Line to picture

Last updated: 2026-11-30

Every line a film reads or speaks has a picture that shows it. A beautiful frame that shows something else is a failure, not a style. This guide is the contract the script, the material, the look, the motion plan and the critic share; the vocabulary is in [`src/types/line-picture.ts`](../src/types/line-picture.ts), the measure in [`src/lib/film/line-picture.ts`](../src/lib/film/line-picture.ts).

## Why

A launch film was scored 26 of 40 by its critic while the picture told almost none of its lines: people of the right age in good light, chosen by type of person, not by what each line says. Four references the user held up as the target were analysed line by line (two narrated documentary montages, two interface-led launches, all private). Each shows most of its lines; none fills time with mood.

| Reference kind | Lines shown | Shown by the picture itself | Longest run on mood or metaphor |
|---|---|---|---|
| Interface launch | 0.94 | 0.88 | 1 |
| Interface launch with a parody opening | 0.75 | 0.54 | 3 |
| Narrated montage, split screen | 0.75 | 0.47 | 2 |
| Narrated documentary | 0.56 | 0.53 | 5 |

## Five rules

1. **Show the concrete literally.** Nouns, figures and people go over a picture of exactly them: the product interface doing what the line claims, footage of the object, the page or table with the figure, the person speaking.
2. **Set the abstract as type.** Verbs, connectives, negations and abstract nouns are set large on a flat ground: the word is the picture. Do not look for stock to stand for an abstraction.
3. **Prove a claim as a change of state.** Name the outcome, then show where it is recorded changing from before to after, where the eye already is: a field fills, a number counts, a notification arrives, a row is struck. The change lands within about six frames of its word; small text in it is read as change, not as text.
4. **Keep metaphor and mood between proofs.** They belong at openings, endings and on verbs, never more than five lines in a row, and a run ends on a proof (a page, a figure, the product). Then an analogy reads as interpretation, not evasion.
5. **Put the exact figure in type.** The caption or headline carries every number and name, which frees the picture to keep the pace.

## The contract

A picture is `{shows, link, source}`:

- `shows`: what the viewer sees, an action or an object ("a field fills with an email", "the invoice total counts up"), never a mood ("a confident woman in a bright office").
- `link`: `literal-object`, `literal-action`, `number-or-document`, `state-change`, `speaker`, `type-only` (shown); `metaphor`, `mood` (not shown); `no-line` for picture without words.
- `source`: `product-ui`, `third-party-ui`, `archival-news`, `stock`, `staged`, `generated`, `graphic`, `typography`, `device-mockup`.

| Where | Field | Gate |
|---|---|---|
| Script variants and the script | `beats[].picture` | done check `lines-pictured`: every beat with words has a typed picture, at least `MIN_SHOWN_SHARE` (0.5) of lines shown, no run on mood or metaphor longer than `MAX_UNSHOWN_RUN` (5) |
| Material | `items[].shots` lists the beat | done check `material-covers-lines`: a beat whose picture comes from footage, stock, an interface or generation has an item, found for what the beat shows |
| Motion plan | `shots[].picture` | plan:check `line-picture` (bespoke films): the same measure over shots with on-screen copy |
| Critic | `lineMatch` beside `scores` | under 4 blocks `approve-for-human` (`CritiqueSchema`) |
| Reference | `edit.json` `lineToPicture.rows` | `ref:corpus` metrics `lineShownShare`, `lineLiteralShare`, `lineTypeShare`, `longestUnshownRun` |

Work sealed before a check existed and unchanged since gets advisories, not failures, so an approved step does not reopen; anything rewritten is held to the contract.

## The order of work

Write the line, then what it shows, then find the material for that, then build. Material is searched by the `shows` column ("woman reads a message and nods"), never by a type of person; when no footage can show a line, set it as type or show the mechanism in code, and say which.

## Recipes seen in the references

- **Sentence completion.** One fixed stem ("Your X is…") stays in place while the ending swaps on each cut, and the proof for each ending arrives within a few frames beside it.
- **Name-swap opener.** The same announcement line with the named product swapped every half second, each on its own ground colour, interrupted by the real name.
- **State change as proof.** Notifications stacking, a metric counting with an S-curve, a table gaining rows under a push, an activity grid drawing column by column.
- **Proof page closes a mood run.** A press page or table lands on the frame the clause ends, with a highlighter growing over the figure.
