# Episode QA from the writer's side

The playbook's QA lines say what fails. This page says how a finding becomes a decision, what is fixed before the first paid request, and what to look at beyond the frames. Numbers are house starting points.

## Before the first paid request

- **Retry budget.** Fix how many paid attempts each episode, block and insert may take, and what "good enough" means for each, before anything is generated. The playbook's budget command holds the attempts; a retry beyond them is the user's decision.
- **Change one thing per retry.** An exploratory retry changes one variable (the prompt, a reference, the block length). The same defect twice under the same route is systematic: change the mode, the model or the block length, or rewrite the beat; never keep rerolling.
- **Spend where it shows.** Start economical; upgrade resolution or model only for the hook, the payoff, the cliffhanger or a failed repair.

## One decision per defect

Every defect found in an episode gets exactly one disposition, recorded with the frame or line it concerns:

| Disposition | When |
|---|---|
| **Keep** | Not visible at playback size, or it carries no story |
| **Trim** | The defect sits at a clip's edge; cut around it |
| **Fix in post** | Text, a small mark, colour, a caption: the overlay or grade repairs it |
| **Edit** | Re-order, extend a hold, use a reaction shot instead of the action |
| **Reroll** | Same brief, new attempt, within the retry budget |
| **Rewrite** | The beat, prompt or block is wrong: change the words, not the seed |

First decide whether the defect is a bad reference or a generation failure: a bad reference is fixed on the card or in the pack, never by rerolling.

## Cold-viewer pass

Before the user's review, a silent pass on the muted frame sheet or rough cut by someone who has not read the script (the `creative-critic` in the chain, the user as final judge): what did the lead **want**, what **stopped** them, what **changed**, and **why** did it end where it did? A wrong answer is a story failure, however good the frames look. Then the normal passes: with sound, frame by frame for identity and props, and on a phone speaker for the first words.

## Rhythm and money as notes

- Rhythm against the season's accepted targets ([episode grammar](episode-grammar.md#rhythm-targets)): average shot about 2.5 s, close shots at least 45 %, a cut every 1–3 s. Notes, not blockers.
- **Cost per accepted second**: the episode's total spend divided by the seconds the user accepted, reported with each delivery so a season's cost trend is visible.

## Sources

Ideas paraphrased from open-source short-drama skills (credited in CREDITS.md): dispositions, the cold-viewer pass, the retry budget set before spending, selective upgrades and cost per accepted second from xixihhhh/ai-short-drama-skill; dispositions, attribution first, one variable per retry and rhythm targets from zenstory-ai/drama-skills.
