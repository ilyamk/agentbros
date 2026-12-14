# Type effects plan (2026-12)

Status: implemented (2026-12-14). Thirteen typography blocks and three caption entries that our videos, shorts and subtitles lack.

These are behaviour specs written in our own words. Implementers build from this file and from our own code only: no third-party component source, demo, preview, registry or bundle is opened, copied or ported, and no outside numbers are reused. Every number below is ours and may be tuned by eye.

## Shared rules for every block

- Category `typography`. Files live in `src/motion/library/typography/fx/`. Each group registers its items in its own `typography/fx/<group>.ts` (`export const items: LibraryItem[]`), which `typography/index.ts` already concatenates.
- One component per file, exporting the component, its zod schema, `defaults` and `cues(props)`. Pure numbers (schedules, glyph plans, seeded geometry) go in a sibling `*-plan.ts` with no React import, and a `tests/type-fx-<group>.test.ts` covers them.
- Deterministic: every value is a pure function of `useCurrentFrame()`. Randomness only via `random(seed)` from `remotion` or `noise2D`/`noise3D` from `@remotion/noise`. SVG filters may animate their attributes per frame (`seed`, `baseFrequency`, `stdDeviation`, `scale`); never SMIL `<animate>`, CSS animation or transitions.
- Text is real text in the target face (`typography/faces.ts`: `grotesk`, `wide`, `condensed`, `serif`, as a `face` prop). Size comes from the fitting helpers (`typography/fit.ts`, `useSafeArea` in `Stage.tsx`), never a fixed pixel size, so vertical, square, landscape and Cyrillic all fit. Default text is English; check one Russian string by eye too.
- `ground` prop: a colour or `"transparent"` (overlay use over footage, no grain); default a flat dark or paper colour through `<Stage>`.
- Timing props in frames at 30 fps, with a `startFrame` (default about 6) and `holdFrames`; the readable end state holds still for at least 20 frames (it is the thumbnail).
- `cues(props)`: `reveal` when the text becomes readable, plus the block's own moments named below (`tick`, `hit`, `whoosh`, `type`, `land`).
- Per-glyph splitting by grapheme (use `Intl.Segmenter` or the helpers in `src/motion/text-split.ts`), spaces kept as fixed-width slots so nothing reflows.
- `formats`: list only what you rendered and looked at; the first is the preview sheet's. Render `pnpm -s library:preview --id <id>`, open the jpg, fix until it reads at thumbnail size.
- `inspiredBy`: `"Agent Bros. type effects plan 2026-12 (behaviour spec, clean-room)"`.

## Group A: haze and light (`fx/haze.ts`)

### `type-condense`: words condense out of haze
A headline forms out of a drifting coloured haze, glyph by glyph in a chosen order (`order`: `left`, `right`, `centre-out`, `edges-in`, `seeded`). Each glyph starts as a soft, wide, low-opacity smear tinted `hazeColor` (default a pale lilac-grey `#C8BEDF`), sitting about 0.6 em below its place and drifting up while turbulence warps it; over its own window (default 16 frames, 3 frames between glyphs) the warp and blur fall to zero, the tint gives way to `color`, and it settles with no overshoot (ease out, `ARRIVE`). A faint plume keeps rising off the finished word and fades over 12 frames. `exit: "evaporate"` runs the reverse at the end: glyphs lift, warp and thin out into haze in the same order. Build the haze with an SVG filter per glyph or per word: `feTurbulence` (seeded, `baseFrequency` drifting with frame) into `feDisplacementMap`, then `feGaussianBlur`; amounts are props `turbulence` (0–2), `softness` (0–2). Cues: `reveal` when the last glyph settles, `whoosh` at the start.

### `type-neon-ignite`: a neon sign that strikes on
Letters drawn as lit tubes: the text in `tubeColor` with a stacked glow (two or three `drop-shadow` or blurred copies, widening, falling in opacity) and an unlit glass state (dim outline, about 15 % opacity) before. Each letter ignites on its own seeded schedule: two to four short flickers of 1–3 frames (full on, back to dim) within a 10–18 frame window, then holds lit; letters start in a seeded shuffle across the first 60 % of the block. Once lit, a slow hum: brightness wobbles ±4 % on `noise2D`, and one seeded letter may drop out for 2 frames once (`stutter: true`). Optional `backplate` (dark brick-ish flat colour, `"none"` for overlay), optional `mount: true` draws thin tube-holder lines. A soft coloured spill on the ground beneath the word grows with the number of lit letters. Cues: `tick` on each letter's first flicker (collapse to at most one per 3 frames), `reveal` when all are lit.

### `type-light-sweep`: a light passes over dim text
A line or short paragraph sits dimmed (`dimOpacity` 0.18). A soft elliptical light (radius about 1.4 em, feathered) travels a path across the text (`path`: `left-right`, `diagonal`, `follow-words` which visits the marked words in order). Text under the light comes to full colour with a slight warm lift and a faint bloom; text the light has passed either falls back (`trail: "fade"`, 14 frames) or stays lit (`trail: "keep"`, default, so the end frame is fully readable). Mark key words with `*word*`; they stay lit and take `accent`. Implement with a mask or `background-clip: text` gradient whose centre is a pure function of frame. Cues: `reveal` when the sweep ends.

## Group B: glyph motion (`fx/glyph.ts`)

### `type-letter-morph`: one word becomes the next
A list of `words` (2–6) changes one into the next. Letters shared between the outgoing and incoming word (matched in order by longest common subsequence, case-insensitive per `matchCase`) glide from their old x to their new x over 14 frames (`STATE` ease); letters only in the old word shrink to 0.6 and fade with a 4-px downward drift over 8 frames; letters only in the new word grow in from 0.6 with a 6-frame delay. The whole word re-centres smoothly as its width changes (interpolate the measured widths, not a jump). Each word holds `holdFrames` (default 24). Optional `accentNew: true` tints the incoming letters `accent` for 10 frames then eases to `color`. Cues: `whoosh` at each change, `reveal` at the last word's settle.

### `type-letter-reels`: letters spin like reels and lock
Each glyph slot shows a vertical strip of characters scrolling fast (from `charset`: `letters`, `digits`, `alnum`, `symbols`; seeded order ending on the target glyph). Strip speed is shown with a vertical motion blur proportional to speed. Slots lock left to right (`lockStagger` 3 frames, first lock at frame 18 after start) with a small settle: overshoot by 0.12 em and return in 5 frames. Optional `window: true` draws each slot as a dark rounded cell with a thin highlight, like a counter; `false` is bare type. Locked letters take `color`; spinning ones `spinColor` (dimmer). Cues: `tick` per lock (at most one per 2 frames), `reveal` at the last lock.

### `type-glyph-wall`: a wall of glyphs clears to words
The frame fills with a monospaced grid of muted glyphs (rows and columns from the frame size and a `cellEm`), each re-rolling on a seeded per-cell period of 2–6 frames. Then, line by line (`lines`, 1–4 phrases), the cells that spell each phrase settle into it in `color` at full strength, scanning left to right at 1 frame per cell, while the rest of the wall dims to `wallOpacity` 0.12 and slows down. Phrases sit at seeded or given rows (`rows`), left-aligned to a seeded column inside the safe zone. Optional `clearWall: true` fades all non-phrase glyphs to 0 for the hold. Cues: `type` at each phrase start, `reveal` when the last phrase is set.

### `type-ghost-complete`: writing with inline suggestions
A line types in at about 1.3 frames per character with a bar caret. At given points (`segments`: an array of `{ typed, ghost }`), after the typed part a grey italic-free `ghostColor` suggestion appears all at once (3-frame fade), holds 10 frames, then is accepted: it ink-fills from left to right in 6 frames to `color` while the caret jumps to its end with a small 1.04 scale pulse on a `chip` that reads "Tab" (`acceptLabel`, `""` hides it) next to the caret. Wrap across up to three lines inside the safe width; the caret blinks only during holds (on 15 frames, off 15, frame-derived). Optional `frame: "editor"` puts the text in a soft rounded panel; `"none"` for bare type. Cues: `type` at the first keystroke, `click` at each accept, `reveal` at the end.

## Group C: physical (`fx/physical.ts`)

### `type-shard-assemble`: a headline assembles from glass shards
Each glyph is cut into 4–7 seeded polygonal shards (a seeded triangulation of the glyph box, rendered as `clip-path: polygon()` copies of the glyph). Shards start scattered (seeded offsets up to 1.8 em, rotations up to ±70°, slight 3D tilt via `rotateX/Y` with perspective) with low opacity, and fly into place over 18 frames per glyph with 2-frame glyph stagger, landing with a tiny 1.5 % overshoot. On landing a thin bright edge line traces the seams and fades over 8 frames, so the word looks like fitted glass; afterwards seams are invisible. `exit: "shatter"` at the end: a seeded impact point, shards burst outward with rotation and fall with gravity (quadratic y), fading over 20 frames. `material`: `solid` (flat colour) or `glass` (translucent fill, white edge highlight, faint refraction offset). Cues: `whoosh` at start, `land` when the last shard lands, `hit` at the shatter.

### `type-domino-topple`: letters topple like dominoes and rebuild
Letters stand as upright slabs. A push at the first letter tips it about its bottom-right edge (`transform-origin` at the baseline right); when a letter reaches about 25° it hits the next, which starts tipping (chain spacing derived from letter widths so contacts look real). Each falls to 78° resting on the next or to 90° flat for the last. After a `restFrames` hold, the letters rebuild: they spring back up in reverse order (spring damping about 14, small overshoot), or `rebuild: "swap"` rises as a new word (`nextText`). A short shadow under each slab follows its angle. Cues: `tick` per contact (at most one per 2 frames), `land` when the last letter lies down, `reveal` when the word stands again.

## Group D: 3D and path (`fx/space.ts`)

### `type-cylinder-lines`: lines turning on a drum
A list of `lines` (3–10) is mounted on the face of a horizontal drum (CSS 3D: each line `rotateX(i * step) translateZ(radius)`, perspective about 2.4 × radius). The drum turns so each line in turn reaches the front and holds there (`holdFrames` 18, turn 12 frames, `STATE` ease); lines away from the front dim by angle (cos falloff) and blur slightly. The active line can take `accent`. `mode: "loop"` keeps turning; `mode: "land"` ends on the last line. Cues: `tick` at each turn, `reveal` at the final land.

### `type-wave-lines`: a sea of text lines in swells
Many rows of the same or listed text fill the frame, each row displaced vertically by a travelling sine swell (amplitude about 0.35 em, wavelength about 6 em, phase moving with frame and differing per row). Rows nearer a moving focus band are sharp and full colour; rows away blur (up to 6 px) and fade, giving depth-of-field. Per-glyph displacement, not per-row, so letters ride the wave. `settle: true` calms the swell to zero over the last 30 frames and brings one chosen `heroRow` into focus as the readable end. Cues: `reveal` when the hero row settles.

### `type-path-flow`: text flowing along a curve
Text set along an SVG path (`path`: `arc`, `wave`, `spiral`, `s-curve`, or a custom `d` in a 1000-unit box scaled to the safe area) with `<textPath>`. The text flows in along the path from its start (`startOffset` animated from -100 % to the resting offset) with glyphs fading in at the leading edge, then either rests (`mode: "rest"`) or keeps flowing as a loop (`mode: "marquee"`, the phrase repeated with a separator). Optional `drawPath: true` draws the path as a thin line ahead of the text. Cues: `whoosh` at start, `reveal` at rest.

### `type-orbit-rings`: text rings around a globe
A sphere (a flat gradient disc with a soft terminator, or `globe: "none"`) with one to three rings of text orbiting it at different tilts and speeds. Place glyphs on each ellipse by projecting a 3D circle (radius, tilt, yaw), so glyphs on the far side go behind the sphere (z-order and a clip against the disc), shrink and dim by depth; each glyph faces the viewer with a small rotation following the ellipse tangent. Rings enter by scaling from 0.4 to 1 and fading in over 20 frames with 6-frame stagger. `phrases` gives each ring its text (repeated to fill the circumference with a separator). Cues: `reveal` when the last ring is in.

## Captions (`captions/`)

Add three entries to `ENTRIES` in `captions/style.ts`, implemented in `captions/plan.ts` and `captions/kit.tsx` alongside the existing ones, and one preset each in `CAPTION_PRESETS` with its catalogue entry in `captions/index.ts`:

- **`condense`**: each word arrives out of a short haze in 7 frames: blur 6 px to 0, a slight 0.25 em rise, tint from a lighter tone of the text colour to the text colour. Preset `haze-soft`: sentence-case grotesk, white on a soft shadow, 4 words a page, word reveal.
- **`ignite`**: the word strikes on in 6 frames with one seeded 1-frame dropout, then holds with a glow in the accent colour around the active word only. Preset `neon-sign`: condensed caps, white tube text, active word glows in hot pink `#FF3EA5`, outline backing, 3 words a page.
- **`ghost`**: the whole page is shown at once in a dim ghost tone (about 35 % opacity, the same face), and each word ink-fills from left to right in 4 frames as it is spoken (a horizontal mask, not an opacity fade). Preset `ghost-ink`: sentence-case serif italic for the ghost, upright grotesk once spoken (or one face if the swap reflows; never reflow), 6 words a page, page reveal.

Entries must keep captions on the voice (at most 8 frames), pass the legibility ladder and the existing caption tests, and render Cyrillic (`SAMPLE_RU`).

## Second batch (2026-12-14)

Nine more blocks under the same shared rules. Words made of points are already `particle-assemble` (category `three`), so it is not repeated here.

### Group E: solid 3D (`fx/solid.ts`)

#### `type-text-cube`: words on a turning cube
A cube in CSS 3D (perspective about 3× its edge) carries one word per face (`words`, 2–6; a fifth or sixth word reuses faces that are out of view). It holds a word facing the viewer (`holdFrames` 20), then turns a quarter (12 frames, `STATE` ease, with a slight 4° tilt on the other axis that settles back) to bring the next word round. Faces are flat panels in `faceColor` with the word fitted to the face; the side faces in view darken by their angle. `axis`: `x` (rolls up) or `y` (turns sideways). The edge length comes from the longest word so every word fits its face. Cues: `whoosh` at each turn, `reveal` at the last face's hold.

#### `type-ribbon-band`: text printed on a twisting ribbon
A long band (`ribbonColor`) runs across the frame on a gentle S or helix (`shape`) and twists about its own length (one to two half-turns across the frame). The phrase, repeated with a separator, is printed along the band and scrolls along it (`speed`). Build the band from many thin vertical slices: each slice has a position on the curve, a twist angle and a width given by `cos(twist)`; the text is a long strip clipped per slice, so letters squash where the band turns edge-on. Where the back of the band faces the viewer it is darker (`backColor`) and its text is mirrored and dim. Optional second band behind at lower contrast. Cues: `reveal` once the band has drawn in from the left (first 18 frames).

#### `type-silk-banner`: a headline on fabric in a breeze
The headline is printed on a soft cloth (`clothColor`, or `"none"` for type alone) that ripples: a travelling wave (noise plus a sine, phase from frame) displaces the cloth and the letters with it (SVG `feDisplacementMap` from a frame-driven `feTurbulence`, or a grid of slices with vertical offsets and skew). A shading layer follows the wave slope: lighter on rising folds, darker in troughs, about ±12 %. `gust`: at a chosen frame the amplitude doubles for 20 frames and decays. `calm: true` lets the cloth settle almost flat for the final hold so the word reads cleanly. Cues: `peak` at the gust, `reveal` when calm.

#### `type-flip-swap`: letters flip in 3D from one word to the next
A list of `words` of any lengths. Each letter cell is a 3D card: the old letter on the front, the new on the back. Cells flip on `rotateX` (or `rotateY` with `axis`) one after another, left to right, 2 frames apart, each flip 10 frames with a small bounce past 180° and back. Cells added or removed when lengths differ fold in or out from zero width while the line re-centres smoothly. Letters on the way round get slightly darker. Cues: `tick` per flip (at most one per 2 frames), `reveal` when the last word lands.

### Group F: break-up (`fx/breakup.ts`)

#### `type-glitch-hit`: a word glitches on the beat
A clean word glitches at given `hits` (frames, default two). Each hit lasts 6–9 frames: the word splits into 3–6 seeded horizontal bands that jump sideways (up to 0.4 em) on twos; red and cyan copies separate by up to 0.08 em; one band may swap to a scrambled string for 2 frames; a thin bright scan line flashes. Between hits it is perfectly still and clean; the last 20 frames are clean. Intensity 1–3 scales offsets and band count. Cues: `hit` at each glitch, `reveal` at the first clean frame.

#### `type-scatter-return`: letters burst out and spring back
On an impulse at `burstFrame` from a seeded or given point, letters fly outward with spin (distance falls off with distance from the point, up to 2.5 em), slow by drag, then spring back to their places (spring damping about 12, slight overshoot), each with a small seeded delay. `mode: "burst"` (from the point) or `"breath"` (all letters drift a little apart and back, calmer). Cues: `hit` at the burst, `land` when the last letter returns.

#### `type-slice-fall`: a cut slices the word and the piece falls
A thin bright line draws across the word at an angle (`angle`, default −12°) in 6 frames. The part below the cut then slips along the cut and falls away (gravity, slight rotation, fade), leaving the top part. After `restFrames`, the lower part rises back from below and snaps into place with a 2-frame flash along the seam (`rebuild: true`), or stays gone (`false`). Implement with two `clip-path: polygon()` copies of the word split along the line. Cues: `hit` at the cut, `land` when the piece is rebuilt.

#### `type-elastic-stretch`: a word pulled like rubber and released
A word is grabbed at one side and pulled: its letters stretch apart unevenly (the grabbed end most, falling off towards the anchored end), and each letter scales in x by up to 1.6 while thinning a little in y. After the pull (`pullFrames` 14), it is released and snaps back with a damped elastic oscillation (two or three visible wobbles that decay, a damped sine), compressing past rest once. `direction`: left, right, up. Cues: `peak` at the release, `land` when the wobble is under 1 %.

#### `type-glyph-ripple`: text as a field of glyphs that ripples
A block of text set in a monospaced grid. Ripples spread from one or more seeded points at given frames: as a ring passes a cell, the cell's character steps through a density ramp (for example `.:-=+*#%@` and back to its own letter), its brightness rises, and it lifts about 0.2 em, so the words stay readable between rings. Rings travel about 0.6 cells a frame and fade after 2–3 rings. Optional faint background field of dots in the empty cells (`field: true`). Cues: `hit` at each drop, `reveal` when the field is calm.
