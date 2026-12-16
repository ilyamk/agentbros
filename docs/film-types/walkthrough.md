# `walkthrough`: Walkthrough

Generated from `src/lib/film/routes.ts` by `pnpm film:route --write-doc`; do not edit by hand. Every type, and each step's owner, inputs and outputs: [film types](../film-types.md).

A narrated screencast of the real product, recorded from one script: the cursor clicks as each control is named, the camera follows the voice, re-run when the interface changes (draft: run the walkthrough:* commands, not film:next).

| Step | Agent | Tools |
|---|---|---|
| script | script | `docs/walkthroughs.md`; `pnpm walkthrough:verify`; `pnpm walkthrough:script` |
| narration | narrator-director | `pnpm walkthrough:voice`; `pnpm elevenlabs:capabilities`; `pnpm voices`; skill `directing-and-performance` |
| material | asset-planner | `pnpm walkthrough:time`; `pnpm walkthrough:capture`; `docs/real-ui.md` |
| look | design-director | `docs/walkthroughs.md`; block `mesh-gradient` |
| build | motion-engineer | `pnpm viz:list`; `pnpm viz:prepare`; `pnpm viz:preview`; `pnpm viz:render`; `pnpm viz:mount`; `pnpm viz:check`; `pnpm walkthrough:render`; `pnpm sfx:cues` |
| sound | sound-director | `pnpm sfx:map`; `pnpm sfx:find-segment`; `pnpm audio:review`; `pnpm sfx:cues` |

Reference: A screencast or product tour: match how long a screen is held, how deep the camera reads it and how the pointer moves; take no layouts.

QA looks hardest at: Every click lands on the word that names its control; UI text readable at playback size after the zoom; the screen never shown above 1:1 capture pixels; Real captures of the product with demo data; no drawn placeholder, no real person's data.
