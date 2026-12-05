# Hooks, per-short hooks and loop endings

## 0–3 s: the hook

The first frame is a pattern break, never a logo or a fade from black. The decision window is short: TikTok asks for the proposition in the first 3 s [OFFICIAL]; Opus reports a decision in under about 1.5–2 s [VENDOR]; in the Herk sample speech starts within 0.1 s and the first cut lands at 0.6–1.0 s on the first charged word [MEASURED, n=27].

The default pattern:

1. **A text hook** (`hook-text`, planned; today `scene-hook-title` or `type-hero-word`) `above-captions` from frame 0 to about 3 s. At most 6–8 words; it states the promise, the number or the contradiction, not the topic.
2. **One major effect on the first charged word** of the first sentence: `behind-pop-word` when there is a face (`align: "bottom"` on the hairline when the room above the head is under 0.12), otherwise `cam-punch`. Never two majors in the hook.
3. Captions start with the first word; the hook text yields (`yieldCaptions`) or sits above them.

Hook patterns that fit word anchors:

| Pattern | Spoken shape | Effect |
|---|---|---|
| Number | "3 tools that…", "I cut 40 % of…" | figure behind the head, or a stat card with `source` |
| Contradiction | "Stop doing X", "X is a lie" | `stamp` on the negation + text hook |
| Result first | "This took me 10 minutes" | punch on the result word + proof card |
| Question | "Why does nobody…?" | punch on the question word |
| Two brands | "Claude vs ChatGPT" (both spoken) | `logo-link` (nominative, not in paid ads) |

`reel-editor` writes **two hook variants** in `pipeline/fx-plan.md` (the chosen one and one alternative with its words) so the user can swap them before approving. `recut` keeps word order: if the strongest line is not first, propose a text hook carrying it, or a pickup take, never a reordering by FX. `FX_HOOK_LATE` fires when the hook's first effect starts after 3 s.

## Per-short hooks

Each short from a long recording starts on its own first word, so it needs its own hook and end card. The plan is built once on the recut; a short inherits the effects inside its range, and its hook and end card come through the shorts request (`fx {hook, endCard, drop[]}` per episode, planned), written into the episode at `create`. Never edit an episode's timeline after `shorts-series create`: its render guard refuses edited episodes. Hook lines per episode go into `proposals.md` with the quoted words.

## Loop ending

- The CTA is on screen for at least 2 s (`FX_CTA_SHORT`).
- The file ends 150–300 ms after the last word. The last frame does not fade: it is the thumbnail and the loop frame.
- The last words should lead back into the first line (Opus recommends looping the ending into the opening; no number given). Choose a last frame whose composition matches frame 0 when you can.
- No riser or tail across the last frame.

## A reel from scratch: beat prompt for script-writer

Use this when there is no recording (the planned `reel-from-scratch` recipe; the narration's word ids become the anchors). Give `script-writer` this brief:

> Write a reel of 7–30 s (entertainment 7–15 s, education 15–30 s). The hook is at most 3 s and carries a number or a contradiction. Then 2–4 beats, each with one visual idea. The payoff lands in the last 2 s. End with a CTA of at least 2 s whose last words lead back into the first line. Mark the load-bearing word of each beat once, in `*asterisks*`, and nothing else. No intro, no greeting, no outro card. Every number has a source the user supplied.

The marked words become the beats' first effects; everything else follows the [grammar](grammar.md).
