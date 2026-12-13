# Suno's three fields

Checked 2026-12. Suno publishes no field specification for v6.
- **User's observation:** the style limit of 1,000 characters and the lyrics limit of 5,000, read from the form's counters.
- **Reported by third-party guides only:** the exclude limit, the Variety control and Max Mode.
- **Validation:** `music:suno --action design` checks all three lengths against these limits.

## The brief `music:suno` reads

```json
{
  "title": "Street walk",
  "durationSec": 35.8,
  "key": "D minor to D major",
  "tempoRange": [100, 130],
  "instrumental": true,
  "style": "Cinematic action-comedy trailer score, hybrid orchestra, staccato strings, taiko, brass stabs, slap bass, muted funk guitar, risers, sub-boom impacts; tense and chaotic, then confident and playful; polished trailer mix, wide stereo, clean low end, room for a voiceover; short cue that starts on the first beat",
  "exclude": ["vocals", "choir", "humming", "spoken word", "lo-fi", "fade in", "fade out"],
  "events": [
    { "atSec": 2.1, "label": "first gag", "kind": "hit" },
    { "atSec": 10.5, "label": "slow motion", "kind": "silence", "untilSec": 14.7 },
    { "atSec": 14.7, "label": "the drop", "kind": "drop" },
    { "atSec": 29.5, "label": "end card", "kind": "final-hit" },
    { "atSec": 35.8, "label": "ring-out ends", "kind": "end", "weight": 0.3 }
  ],
  "sections": [
    { "name": "Intro", "startSec": 0, "cues": ["Rising whoosh, snare roll crescendo"] },
    { "name": "Build", "startSec": 2.1, "cues": ["Impact on the downbeat", "Driving staccato strings, taiko on every downbeat"] },
    { "name": "Break", "startSec": 10.5, "cues": ["Single deep sub-boom, then near silence", "High string harmonic, ticking clock"] },
    { "name": "Drop", "startSec": 14.7, "cues": ["Big impact", "Funky groove: slap bass, breakbeat drums, brass answers"] },
    { "name": "Final Hit", "startSec": 29.5, "cues": ["Massive orchestral hit on the downbeat, D major"] },
    { "name": "Outro", "startSec": 31.6, "cues": ["Ringing D major chord, glassy shimmer, ring out to silence"] }
  ]
}
```

Event kinds:
- `hit`, `drop`, `cut`: should land on a downbeat;
- `silence` (needs `untilSec`): should be a measured silence or break;
- `riser-end`: a riser should end on the bar;
- `final-hit`: a downbeat or a key moment;
- `end`: the end of the file.

`weight` (0..1) says how much the bar matters when the tempo is chosen.

## Style of music

Order it so the words carry their weight; guides report that earlier words count more:

1. genre and era;
2. mood and its arc;
3. two to four named instruments;
4. rhythm feel and production (mix, stereo, low end, the voiceover's space);
5. length and how it starts and ends.

Rules:
- **Positive only.** Every "no X" goes to exclude. Several guides report Suno can add what the style negates; `design` warns when the style holds one.
- **Write the BPM and the key in the style as well;** the lyrics header repeats them.
- **Under a voiceover, ask for it in so many words:** "leaves room for a voiceover", "mid-range kept clear".
- **No artist names.** Describe the sound.

## Exclude styles

A comma list of what must not appear: vocals, choir, humming, spoken word, a genre, fade in or out. Free accounts may not show the field; if it is missing, put the strongest exclusion as a positive in the style ("instrumental, wordless").

## Lyrics: the score

For an instrumental, the lyrics field is the arrangement. `design` writes it:

```text
[Instrumental]
[Tempo: 114 BPM, 4/4, D minor]

[Build – 4 bars]
[Impact on the downbeat]
[Driving staccato strings, taiko on every downbeat]
```

- **Every line of an instrumental is bracketed.** A bare line is sung.
- **One section per part of the film,** named for what it does (Intro, Build, Break, Drop, Final Hit, Outro), with its length in bars.
- **Cues are concrete:** an instrument and what it does, on which beat, how it ends. "Cut dead on the last beat" beats "exciting".
- **A song:** set `instrumental: false`, give each section its lines in `lyrics`, and put the vocal character in the style. Lines must be speakable in the bar count: about two to four words a beat at mid tempo is already dense.
- **Tags are suggestions to the model, not commands.** Guides agree on this, and a measured take confirmed it.

## Kinds of brief

| Kind | Style emphasis | Structure |
|---|---|---|
| Trailer or product hit | hybrid orchestra, impacts, risers, hard stops | build, break, drop, final hit, ring-out |
| Bed under a voiceover | steady pulse, sparse mid-range, no lead melody | one or two long sections, a lift at the product |
| Jingle or logo sting | 2–6 s, one motif, one final chord | a pickup and a hit |
| Song | genre, vocal character, hook | verse, chorus and so on, with words |

## After a take

Suno v6 can edit one section in plain language, swap a lyric and extend a song (first-party, [suno.com/blog/introducing-v6](https://suno.com/blog/introducing-v6)). Use them for a take that fits apart from one part; the `check` report names which part.

## Sources

| Claim | Source | Kind |
|---|---|---|
| Download rights and limits by plan | [suno.com/blog/suno-updates-tos](https://suno.com/blog/suno-updates-tos), 2026-08-10 | first-party |
| v6 models, section editing, lyric swap | [suno.com/blog/introducing-v6](https://suno.com/blog/introducing-v6), 2026-09-09 | first-party |
| Suno MCP setup, credits | [suno.com/mcp](https://suno.com/mcp), [help.suno.com](https://help.suno.com/en/categories/2817153-suno-mcp) | first-party |
| Field limits 1,000 / 5,000 | Suno's form counters, seen by the user, 2026-12-11 | observed |
| Negatives in style, Variety low, word order | third-party v6 prompt guides (music2prompt, HookGenius, Roo), 2026 | reported |
