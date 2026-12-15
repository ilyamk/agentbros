# Voices: cards, local cloning, Fish Audio and MiniMax

Last updated: 2026-12-15

Voiceover in a consented person's voice on this Mac, and paid narrators beside ElevenLabs. Ordinary local and paid speech: [speech](speech.md). In a walkthrough these are `voice.engine` values ([walkthroughs](walkthroughs.md)).

## Registering a voice

Cloning starts from a voice card in git-ignored `memory/voices/<id>/`: 5–30 s of one clean voice, the exact words said in it, and the speaker's permission. Without a card nothing is cloned, and a replaced recording invalidates it.

```bash
pnpm voice:register --voice anna --from recording.wav --start 3 --end 18 --language ru --speaker "Anna" --consent "<their permission, in the user's words>"
pnpm voice:list
```

The words are recognised locally unless `--transcript` gives them. Check them against the recording: a wrong word spoils every clone.

## A cloned voice on this Mac

`voiceover:local --engine clone` reads lines in a registered voice on Apple Silicon, free and offline. The runtime (`voice-clone` Python profile, mlx-audio) and the weights are installed only when a task needs them; every file is pinned to a commit and a hash.

```bash
pnpm voiceover:local --engine clone --model voxcpm2 --prepare --dry-run   # size and licence, downloads nothing
pnpm voiceover:local --engine clone --model voxcpm2 --prepare             # with the user's yes
pnpm voiceover:local --engine clone --voice anna --input voice-request.json --output out/voice.json
```

| `--model` | Download | Licence | Tone | Notes |
|---|---|---|---|---|
| `voxcpm2` (default) | 3.2 GB | Apache-2.0 | free words | closest to the speaker in Russian in published tests |
| `qwen3-tts` | 3.1 GB | Apache-2.0 | none when cloning | |
| `chatterbox` | 3.2 GB | MIT | intensity | output carries the Perth watermark |
| `zonos3` | 1.4 GB | Apache-2.0 | none | lightest |
| `higgs3` | 9.3 GB | non-commercial with a creator grant | emotion tags | the video must credit Boson AI; needs the user's yes and `--accept-licence` |

The word aligner (Qwen3-ForcedAligner, 1.3 GB) comes with the first model. It times the words of the line itself, so a misheard name does not move a caption. A take that skips words, rushes or rambles is flagged; another `--seed` gives another take. A unit's `tone` is plain words, translated for each model. The result file records the speaker, the consent date, the licence and any credit the video owes. Non-commercial models (F5-TTS, XTTS-v2, OmniVoice, Fish S2) are left out on purpose.

## Paid takes from Fish Audio and MiniMax

```bash
pnpm voice:take --project <id> --engine fish --voice <id> --tone warm --text "…" --language ru --output public/projects/<id>/voiceover/line.mp3
pnpm voice:clone --project <id> --voice anna   # uploads the card's recording to Fish Audio as a private voice
```

Both only plan and quote until `--execute --max-cost-usd <usd>` carries the user's bound. Takes go through the project's budget and journal, so a repeat replays the paid answer. A refused attempt (no credit, too many requests) stays closed: run again with `--retake 1`. Fish Audio publishes no price for making a voice. Fish needs `FISH_AUDIO_API_KEY`, MiniMax `FAL_KEY`.
