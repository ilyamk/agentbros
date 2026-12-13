# Lessons from a measured take

A 30-second product film, 2026-12. The score was designed by hand, generated once in Suno v6 by the user, mapped with `audio:map` and compared with the design. `music:suno` reproduces the comparison: given the same events it chooses the same 114 BPM, and its check returns the numbers below.

## The design

- **Tempo:** 114 BPM in 4/4, so one bar is 2.105 s.
- **Events:** the first gag on bar 2, a van on bar 3, a slow-motion break on bars 6–7 requested as silence, the drop on bar 8, a close-up on bar 13, the final hit on bar 15 (29.5 s), then a ring-out to 35.8 s.
- **Fields:** style 754 characters, lyrics 702, eight exclusions.

## What came back

| Designed | Measured | Reading |
|---|---|---|
| 114 BPM | 114.93 BPM, grid reliable | tempo held, within 0.8% |
| 35.8 s | 36.0 s | length held |
| bar 2 at 2.105 s | downbeat 2.39 s | first bars ran late, by 0.28 s: a long pickup |
| bar 3 at 4.21 s | 4.49 s | same offset |
| silence, bars 6–7 | no silence, a riser 10.9–12.4 s | the silence was ignored |
| drop, bar 8 at 14.74 s | 14.91 s | offset shrinking |
| bar 13 at 25.26 s | 25.36 s | on the bar |
| final hit, bar 15 at 29.47 s | downbeat 29.50 s | on the bar |

The verdict was `retime-picture`. The cuts were fitted to the measured track, and the slow-motion break was made in the mix by dipping the music with keyframes. The film shipped with this take.

## Rules taken from it

- Spend design effort on tempo and length. They hold, and the late anchors hold with them.
- Expect the first two or three bars to drift: put no critical cut there, or cut to the measured downbeat.
- Do not rely on a requested silence; make it in the mix.
- Keep the style positive. That style ended with nine "no X" phrases; `design` now warns about them, and exclude is their place. Whether they hurt was not measured: one take is not a test.
- One take was enough here because the check said `retime-picture`. Ask for two to four when the structure matters more than this.
