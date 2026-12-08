# Reel FX QA checklist

`pnpm fx:check --project <id>` writes `pipeline/fx-check.json` in the `src/lib/sensors` findings format (a `code`, the frames, a message and a fix), with each finding naming its effect id and an `error` or `warn` severity. Fix every `error`. For a `warn`, fix it or write one line in `pipeline/fx-plan.md` saying why it stays. At most 3 rounds, then stop and report what still fails. Thresholds come from the intensity ([pacing](pacing.md)); they are sensors, not taste.

## Sensor → fix

| Code                   | Phase | Fires when                                                                                    | Fix                                                                                                                                                     |
| ---------------------- | ----- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FX_ORPHANED_WORD`     | P0    | an anchor word was cut by the recut (`cut-by-recut:Cn`), trimmed or is unknown                | Re-anchor to the nearest surviving word with the same meaning, or drop the effect. Never shift it by seconds.                                           |
| `FX_DENSITY`           | P0    | effects closer than the level's gap, or too many majors per 10 s                              | Drop the weakest beat's effect (skip beats before exceeding density), or merge into one major.                                                          |
| `FX_OVERLAP_MAJOR`     | P0    | two `major` effects overlap                                                                   | Shorten the first with `until`, move the second to its next word, or demote one to an accent. Camera + one overlay is allowed.                          |
| `FX_OVER_FACE`         | P0    | a `front` block's box meets the face ellipse for 3+ frames                                    | Anchor beside the face (`shoulder-left`, `shoulder-right`, `above-head`, `lower-third`) or use `behind-subject`.                                        |
| `FX_IN_UI_ZONE`        | P0    | an overlay is in the platform's UI zone, or a word behind the subject has its top above y 220 | Move the anchor up or in; shrink the card; use `reflow-card-top`. Behind the subject: move it down (`dy`) and look at the stills for the real head top. |
| `FX_IN_AD_ZONE`        | P0    | `placement: "ad"` and an overlay is in the ad zone (`AD_PLATFORMS`)                           | As above, against the ad profile (TikTok bottom 660 px).                                                                                                |
| `FX_ZOOM_OVER_2X`      | P0    | crop × punch × camera exceeds 2× the source                                                   | Lower the punch scale, drop a stacked camera effect, or start from a wider crop.                                                                        |
| `FX_NO_MATTE`          | P0    | a `behind-subject` effect has no matte window in `subject-track`                              | Run `subject:track --windows-from fx-plan`; if there is no face or no room above the head, use a front anchor beside the face.                          |
| `FX_HOOK_LATE`         | P0    | the first effect starts after 3 s                                                             | Put the text hook at frame 0 and a major on the first charged word ([hooks](hooks.md)).                                                                 |
| `FX_CTA_SHORT`         | P0    | the CTA is on screen for less than 2 s                                                        | Start it on an earlier word of the CTA beat; extend `until` to the last word + padding.                                                                 |
| `FX_CAPTION_COLLISION` | P0    | an overlay and the captions occupy the same area                                              | Set `yieldCaptions: "hide"` or `"below-card"`; move the anchor.                                                                                         |
| `FX_DEAD_VISUAL`       | P0    | any stretch with no visual change longer than the level allows (3: 6 s, 4: 4 s, 5: 2.5 s)     | Add a camera effect, a captions keyword or a B-roll split, unless it is the one breather (say so).                                                      |
| `FX_SFX_REPEAT`        | P0    | the same sample twice in a row at level ≥ 3                                                   | Let rotation pick another file; or set a different `sfx` kind.                                                                                          |
| `FX_SFX_OFF_PEAK`      | P0    | a sample starts after its cue, or ends before it                                              | Use `align: "hero-cue"`, or check the file's attack in `sfx-index.json`.                                                                                |
| `FX_SFX_DROPPED`       | P1    | a cue lost its sound to the level's budget or spacing                                         | Space the effects, set `sfx: "none"` where silence is meant, or say why in fx-plan.md.                                                                  |
| `FX_SFX_UNCHECKED`     | P0    | the sound plan did not build, so repeat, peak and drop checks did not run                     | Fix the reason in the message and run `fx:check` again.                                                                                                 |
| `FX_CARD_OVERLAP`      | P1    | two front cards cover the same pixels at once                                                 | Start the second after the first ends, or place them apart.                                                                                             |
| `FX_FAKE_UI`           | P0    | a UI block without `source.kind: dated-replica` or `capture` and a reference date             | Build a pixel-faithful replica from a fresh, dated screenshot ([real UI](../../../../docs/real-ui.md)) or capture the real product; otherwise drop it.  |
| `FX_UNSOURCED_NUMBER`  | P0    | a number, chart or counter without `source`                                                   | Add the spoken word ids or the user's document as `source`, or drop the figure.                                                                         |
| `FX_TRADEMARK`         | P0    | a brand not spoken within ±2 s, or any brand with `placement: "ad"`                           | Anchor to the spoken brand; in an ad, drop the logo unless the user confirms rights.                                                                    |

## Stills checklist

Open `out/qa/<id>/fx-stills.jpg` (`fx:stills`) and check every tile:

- [ ] No front element on the face, eyes or mouth; the first 2.5 s leave the mouth clear.
- [ ] Behind-subject words sit behind the head with a clean edge (no halo, no seam) and are readable.
- [ ] Text is legible at phone size and not cut by the frame or the platform UI zones.
- [ ] Captions and cards do not collide; captions moved below a card where `below-card` was set.
- [ ] Only one major is on screen in any tile.
- [ ] The punch keeps the face centred and the zoom does not show pixel softening.
- [ ] Each UI replica matches its dated reference at full size; each number shows its source.
- [ ] The first frame is a pattern break; the last frame is not faded and works as a thumbnail.

Name the tile (effect id and frame) for every problem; fix, re-run `fx:check`, re-render stills.

## Listening prompt

After `fx:apply`, `fx:excerpt` renders the densest 6 s with sound. Put this to the user, filled in:

> Here is the densest stretch, {start}–{end} ({effect ids}). Please listen with sound on. For the effects as a whole: keep, quieter, or remove? If any single sound is wrong, name its effect id (e1, e2…) and say "quieter" or "remove". Music, if any: keep, quieter, or none?

Record their words as the verdict (planned `fx` feedback route → `pipeline/fx-listen.json`) and in memory (`pnpm memory --add`). Do not answer for them and do not describe how it sounds.
