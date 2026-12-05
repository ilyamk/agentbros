# Reel FX sound

Sound is a property of the effect: every block's `cues` name a moment (`hit`, `land`, `click`, `cut`…) and a suggested family (`pop`, `tick`, `whoosh`, `impact`, `riser`, `sub-drop`, `glass`, `chime`, `click`). With `sfx: "auto"` the planned `fx:apply` turns those cues into SFX lanes through `planCueSounds` (the same path as `pnpm sfx:cues`). Starting points, not law; the user judges by ear. **Agents cannot hear**: never say a mix sounds good, only what was placed and measured.

## Roles

| Family | For | Not for |
|---|---|---|
| `pop`, `tick`, `click` | cards, UI, list items, stickers, counters | camera moves |
| `whoosh` | something visibly crossing the frame: reflow, whip, wipe | plain cuts (levels 1–3), static text |
| `impact`, `sub-drop` | stamps, a change of world, the heaviest hit of the reel | small accents |
| `riser` | into the hook word or a reveal | the last second |
| none | zooms, grades, captions, the breather | — |

Heavier means lower and longer: an impact or sub-drop for a stamp, a pop or tick for a card. A whoosh only for motion through the frame.

## Timing

- The sample's **attack** (the first sample above about −30 dB relative to its peak) lands on the contact frame, ±1 frame. The file starts that many milliseconds earlier; the measured value comes from `sfx-index.json`, not the file start. `FX_SFX_OFF_PEAK` checks it.
- A whoosh peaks in the middle of the move; a tick lands on the item's word, not on the card's entry.
- Hard cuts keep the audio hard; transitions never crossfade the voice.

## Density

- About 8 SFX in 18 s reads designed; about 20 reads like a template (video-use). Every SFX follows a visible action.
- Vary the file on repeated list items; never the same sample twice in a row at level 3 or above (`FX_SFX_REPEAT`).
- Per level: 1 transitions only; 2 quiet UI ticks; 3 a pop or tick on each effect, no whoosh on plain cuts (the default); 4 on every effect with varied samples; 5 almost every beat.
- `sfx: "none"` needs `sfxReason` in the plan.

## Levels and music

- SFX 0.3–0.5 as a starting gain (root AGENTS.md).
- Music is the user's choice (`--music <file|generate|none>` on the planned `fx` goal); `generate:music` is paid and needs a budget and the user's yes.
- Music sits about 11 dB under the voice (range 9–14 dB, Herk); duck it about 9 dB and ramp it out before a stinger. Voice 10–15 dB over music is the practical rule (idea from mattypark, no licence: ideas only).
- Never fade the last spoken word.
- Master: −14 LUFS integrated, true peak ≤ −1.5 dBTP, measured on the encoded stereo file (the `social` profile).

## What the user hears

`fx:excerpt` (planned) renders the densest 5–8 s with sound. The question to put is in the [QA checklist](qa-checklist.md#listening-prompt). Their verdict, not yours, decides "quieter" or "remove".
