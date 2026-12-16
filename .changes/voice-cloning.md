---
category: command
bump: minor
breaking: false
pr: 148
authors: [ilyamk]
harness: claude-code
---
Add narrator voices beyond ElevenLabs: `voice:register` records a person's voice with their consent, `voiceover:local --engine clone` reads in it on an Apple Silicon Mac, `voice:clone` hands it to Fish Audio, and `voice:take` makes one quoted take with Fish Audio or MiniMax. `generate:voiceover` studio requests now spend only with an explicit `--no-dry-run`.
