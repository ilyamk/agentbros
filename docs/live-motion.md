# Live motion

[Library](library/catalogue.json) · [Full-picture studies](reel-studies.md) · [Caption delivery](caption-delivery.md) · [Timeline](timeline-edit.md)

[![Twenty-eight live effects and the speech ribbon caption style](readme/live-motion.jpg)](readme/live-motion.jpg)

## Choose the edit

First screen the untreated cut at phone size with dialogue. Mark the word, gesture or change of place that motivates the edit. Shortlist one treatment and one clean alternative. Use the one that makes the point clearer. Preserve a quiet reading interval and return to the subject before introducing the next idea.

| Intent | Search with `pnpm library:list --query` | Check |
| --- | --- | --- |
| Stress or energy | `live-variable-type`, `live-elastic-type`, `caption-speech-ribbon` | Use measured samples or authored stress. Keep the line clear of eyes and captions. |
| Material in a title | `live-liquid-type`, `live-glass-type`, `live-dimensional-type`, `live-particle-type` | Check the settled contour, highlights and contrast over the lightest frame. |
| Change of meaning | `live-type-morph`, `live-cinematic-title` | Put the destination in `lines[0]` for a morph. Give both words time to read. |
| Draw attention into the shot | `live-depth-type`, `live-tracked-callout` | Check the mask edge and follow one physical feature throughout. |
| Optical movement | `live-optical-distortion`, `live-chromatic-dispersion`, `live-heat-distortion` | Preserve a stable centre. Reduce strength before it affects facial expression or legibility. |
| Light and colour | `live-light-wrap`, `live-volumetric-light`, `live-holographic-material`, `live-film-emulation` | Check the highlights and skin. Avoid applying film grain twice. |
| Separate planes | `live-depth-fog`, `live-motion-trails`, `live-disintegration` | Inspect silhouette chatter, the room after release and the start of the history buffer. |
| Connect matching details | `live-optical-flow`, `live-object-match` | Use corresponding shapes. Flow estimates local motion between similar pictures. It falls back to a match cut when correspondence is weak. |
| Change scene | `live-whip-pan`, `live-light-leak`, `live-liquid-cut`, `live-infinite-zoom` | Match the direction of travel and the light. Check both sides of the seam. |
| Pass a moving foreground | `live-depth-travel`, `live-foreground-wipe` | Check the outgoing matte and the reveal of the incoming shot. |

## Render one shot

The `live-*` effects own the complete picture. Keep dialogue on its parent track. Work on a separate visual layer or an isolated visual cutaway so replacing the picture cannot clear dialogue captions. For an ordinary title overlay use [Reel FX](reel-fx.md). The shot IDs have their own render path and are not timeline overlay or transition IDs.

Start with a graded, vertical shot. Export frames on a constant clock, starting at zero. For a transition, export the second shot to a sibling folder with the same numbering and rate. Both shots need enough frames for the entire overlap. Use [matte](matte.md) on the same trimmed sequence for any required subject. Use the RGBA cutouts with alpha. Keep the camera framing identical across colour, foreground, distance and empty room.

```sh
mkdir -p out/take/public/frames
ffmpeg -i take.mov -vf fps=30 -frames:v 72 -start_number 0 -q:v 2 out/take/public/frames/%05d.jpg
pnpm matte --input out/take/public/frames --out out/take/public/subject --kind person --refine
```

Save these props to `out/take/shot.json`. The first and last anchors are examples. Replace them with measured positions on the cropped shot.

```json
{
  "plate": "frames/%05d.jpg",
  "matte": "subject/cutout/frame-%05d.png",
  "sourceStart": 0,
  "sourceFps": 30,
  "sourceFrames": 72,
  "lengthFrames": 72,
  "word": "VOICE",
  "track": [{"frame":0,"x":0.49,"y":0.33},{"frame":71,"x":0.53,"y":0.35}]
}
```

```sh
pnpm motion:render --entry src/motion/library/effects/preview.tsx --composition Lib-live-depth-type-V --public-dir out/take/public --props out/take/shot.json --output out/take/voice.mp4
```

For production add `--project <id> --import --track <visual-track> --clip <visual-id>`. Review the returned asset hash, suggested timeline commands, complete frame count and caption ownership. Dry-run the command against the intended timeline revision. Preserve the source audio and verify sync again after import. Render the whole shot for handoff, including the handles the next edit needs.

### Input contract

- Use `liveDefaults(mode)` and `LiveShot` from [LiveShot.tsx](../src/motion/library/effects/live/LiveShot.tsx). A missing plate selects the procedural library demonstration. Production needs a numbered sequence. A supplied still or inadequate duration fails the shot. `sourceFrames` counts samples available from `sourceStart`.
- `matte` is required for occlusion, wrap, fog, trails, disintegration, foreground wipe and depth travel. Supply an aligned `clean` background for disintegration and depth travel. Trails sample the previous two, four, six and eight composition frames. Only history may clamp at the start.
- `next` is a second sequence for the eight transitions. `nextFocus` specifies normalised x and y and a scale from 1 to 4 for a match or zoom. Cover framing may require a larger zoom. Keep features away from the edge. Cross-check the end poses at the actual cut.
- `track` is an ascending list of shot-local frame numbers and normalised x and y coordinates. The renderer interpolates between anchors. `samples` is a normalised speech envelope. `strength` from 0 to 1 controls the lens treatments.
- Depth fog accepts an optional `depth` sequence with black near and white far. Without one, haze uses the foreground matte and a vertical distance approximation. Volumetric rays are screen-space scattering. Dimensional type extrudes glyph boundaries and shades the projected faces. The shots do not reconstruct hidden geometry.
- The renderer uses WebGL 2 for lens passes and can use WebGPU for repeatable particle seeds. Set `backend` to `canvas` to use the portable path. Compare the resulting look before moving a shot between render hosts. The Canvas optical approximations and shader treatments differ.

## Dialogue

Choose `speech-ribbon` in `footage:next` or set the timeline caption profile. The following options mark two syllable ends for the six-letter word “people”. Start and end times are in seconds on the word clock. Counts are cumulative graphemes. The tracked exclusion box uses normalised picture coordinates.

```json
{"type":"caption-style","style":{"profile":"speech-ribbon","options":{
  "performance":[{"start":0.46,"stress":0.92,"energy":0.65,"syllables":[{"end":0.62,"through":3},{"end":0.76,"through":6}]}],
  "avoid":[{"from":0,"to":2,"left":0.27,"top":0.13,"right":0.7,"bottom":0.52}]
}}}
```

The profile can use existing word timings alone. Supply measured timings and boxes when available. Review manual marks, platform margins and sentence endings in the final crop.

## Stock review

Footage by cottonbro studio on Pexels under the [Pexels licence](https://www.pexels.com/license/). The [speaker](https://www.pexels.com/video/man-doing-podcast-6878202/), [reverse](https://www.pexels.com/video/man-doing-podcast-6892735/) and [detail](https://www.pexels.com/video/a-man-talking-in-microphone-6878205/) were cropped, graded, masked and composited. Titles, figures and captions are illustrative. No quotation or endorsement is implied.

The contact sheets show three exposures from each block. The local review plays a 15 fps sample of a 30 fps composition, one format per block. Full-screen scenes, graphics and technical studies play as cutaways between shots. A calibration chart or a synthetic 3D scene keeps its original subject. The silent examples test picture motion independently of audio mixing.

To rebuild, provide the three licensed HD sources (1080 × 2048 at 25 fps) in that order. Prepare the shared assets for the library, including the phone turntable and studio lighting. Use a clean checkout of the review folder. Chrome is used to typeset the contact sheets.

```sh
pnpm exec tsx scripts/reels/stock-prepare.ts speaker.mp4 reverse.mp4 detail.mp4
pnpm exec tsx scripts/reels/stock-render.ts
pnpm exec tsx scripts/reels/stock-encode.ts
pnpm exec tsx scripts/reels/stock-sheets.ts
```

Inspect `out/qa/source-check.json` for fixed-phase comparisons and `out/qa/gallery/review.json` for decoded frame counts. A difference only establishes that the source affects the picture. Also inspect the tracking, readability, matte edges and both sides of the cut at full and quarter speed.
