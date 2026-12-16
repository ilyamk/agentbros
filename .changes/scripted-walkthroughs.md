---
category: command
bump: minor
breaking: false
pr: 151
authors: [ilyamk]
harness: claude-code
deps: Remotion's own player (@remotion/player, pinned to the same 4.0.548 as the other Remotion packages) shows the app replica blocks in the browser page that a walkthrough captures.
---
Add scripted product walkthroughs: one `walkthrough.json` is voiced, timed, captured from the real product, rendered in a chosen style and packaged with names, captions and a card (`walkthrough:*`, playbook `screen-walkthrough`). `walkthrough:drift` lists published beats whose product screens have changed. `render --profile` picks a shared quality profile.
