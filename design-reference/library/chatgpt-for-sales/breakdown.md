# Breakdown: a 51 s add-on launch film (study only)

1280×720, 30 fps, 50.77 s, music only with no voice. Rights: study-only. Frame evidence is in `visuals/a1/` (step-1 diff strips m01–m23).

## Idea
You switch on one add-on and a general assistant becomes a specialist that does a whole multi-tool job. The film shows this as one switch-on, one typed request and one finished result, all inside the real product. It closes on a list of five capabilities and a single instruction to act.

## Hook (0.0–4.27 s)
There is no problem statement. A four-word title with an inline icon builds word by word in its final centred layout (words on F2, F7, F13). On F60 (2.000 s) a hard cut takes us to the real product in a browser window over a warm gradient, with the cursor already moving to the add-on directory. A push-in (F103–F128) makes the list readable full-frame. The viewer sees proof within 2 s.

## Structure (corrected cuts)
| s | Shot | Role |
|---|---|---|
| 0–2.0 | title card | what launched, for whom |
| 2.0–11.27 | one stage: window, then push-in, then row becomes status chip, then done, then icon burst, then fly-through, then fade | switching it on feels big |
| 11.27–13.3 | claim card | the benefit in one sentence |
| 13.3–18.83 | floating prompt card types | the request |
| 18.83–19.77 | grey working label | the wait |
| 19.77–22.27 | large designed reply with step icons | progress |
| 22.27–37.0 | one stage: pull back to the app, side panel, push-in, cursor press, done, pull back, hold | proof in context |
| 37.0–45.67 | fixed line plus five swapped accent phrases | range of uses |
| 45.67–48.3 | one-line call to action | the ask |
| 48.3–50.77 | colour-cycling dot resolves into the wordmark | sign-off |

The detector found 8 shots and 7 cuts. After correction there are 14 shots and 13 cuts (6 hard cuts, 1 fade, 1 low-confidence match seam at 22.27 s and 5 text swaps). The median shot is 2.13 s. I rejected three detector cuts because each was a camera push or pull on the same window (3.83, 28.57 and 32.87 s), plus a fourth placed mid fly-through (9.13 s). Most of the pace comes from inside two long one-stage shots (9.3 s and 14.7 s), where something new happens every 0.8–2.0 s. By frame share, type cards take 35%, the real product 35%, designed close-ups 18% and the icon spectacle 12%.

## Sound and cuts (I cannot hear; everything here is measured or inferred)
- The tempo reads 119.88 BPM at confidence 0.45, but the loudness swells I computed repeat every 0.50 s from 6.1 to 48.25 s, so the pulse is real. Downbeat confidence is 0.07, so the downbeats are not usable.
- Cuts do not follow the beat. With the corrected list, 1 of 13 cuts lands within ±0.08 s of a beat, against 32% by chance. The signed median of cut minus beat is +0.14 s, spread across the whole beat. On the detector's cuts, `sync.json` agrees: 0.143 against 0.315 (lift 0.45).
- Onsets come 3.98 times per second, so the onset ratios are meaningless.
- The end-card swaps fall every 1.60–1.63 s (3.2 beats), so they run on a reading clock. Of the 5 arrivals, 1 lands within ±0.08 s of a beat; chance is 32%.
- Two coincidences, both inferred and picked after looking at the data:
  - The music steps up from a quiet intro at about 6.06 s, just as the status chip flips to done (6.100 s) and the icons burst out.
  - The music drops at 48.41 s, 0.11 s after the cut to the sign-off dot, and goes silent from 50.42 s.
- Taken together, the music marks the story's two turns but is not cut to the beat.

## Signature moves
1. **accelerate-out-cut-settle-in** (1.77–2.40, 13.03–13.67, 18.53–18.83, 45.33–45.67 s): the outgoing card speeds up as it leaves (power3.in, about 7 frames), a hard cut lands at peak speed, and the incoming picture settles in (circ.out, about 12 frames). The move hides the seam between designed type and real UI.
2. **window-push-pull** (3.40–4.27, 22.33–23.13, 28.10–29.07, 32.33–33.27 s): the real UI sits in a window covering 72% of the frame width over a static gradient. 0.8–1.0 s pushes in and out (in-out curve) carry the viewer from context to readable detail and back without cutting.
3. **state-flip-icon-burst** (4.83–11.27 s): the chosen row isolates (5 frames), grows into a centred chip (8 frames) and flips to done on F183. App tiles then burst from behind it, and the camera accelerates (from about 7.8 s) into a constant-speed fly-through with a slow roll (about 9.2–11.1 s) before fading to the ground.
4. **phrase-swap-end-card** (37.0–45.67 s): a fixed black first line sits over an orange second line that swaps whole every 49 frames and creeps down slightly between swaps.
5. **dot-colour-cycle-to-wordmark** (48.3–50.77 s): a centred dot holds 4 frames per colour through seven colours, becomes the first glyph, and the other glyphs pop in out of order. The last frame is still.

## Look
- Ground #F7FAF7, type #000000, a single accent at #F8780A.
- The gradient behind the window runs #8ABFE7 top left, #C0BCE4 top right, #F1A766 lower left, #FF9C29 bottom and #FF6A26 bottom right, and never moves.
- Type is a semibold neo-grotesque in sentence case, centred, with line boxes 7–11% of frame height. The face is inferred, not identified.

## What we can and cannot reproduce
- **Can, with Remotion:**
  - All type cards (`type-sentence-build` with its fixed-layout preset), the phrase swaps and the cut-across drift (`intentCurves`, `layoutSeries`).
  - The window over a gradient with pushes and pulls (`WindowFrame`, `ScreenPlayback`, `RegionCamera`, `ui-camera-read`).
  - The prompt card (`ui-prompt-bar`) and the sign-off (`kinetic-morph-mark`, `onSteps`).
- **Needs new parts (`missing:`); none of the near blocks (`ui-card-grid` status chips, `ui-ai-chat`, `placeholder-resolve` shimmer) does these:**
  - a status chip that flips from working to done
  - a seeded icon field that bursts from behind a centre object and is flown through (built from `Camera`, `DepthLayer` and `radialOrder`)
  - a light sweep over grey text
- **Must be the new product's own material:**
  - the interface: a real capture via `capture:app`, never a stand-in
  - the integrations shown as icons, licensed
  - copy that is true for the new product
- **Not ours to take:** the brand, wordmark, accent colour, gradient, icons, copy and music.
- **Uncertain:**
  - the 22.27 s seam, which is either a designed-to-capture hand-off or a single-frame artefact
  - the music lift and drop alignments
  - all ease names read off strips
