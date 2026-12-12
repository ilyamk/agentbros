# The interview cut

Last updated: 2026-12-13

[Numbered storyboard](../README.md#shorts-editing) · [Shot settings](../scripts/reels/direction.ts) · [Reel FX](reel-fx.md)

Each of the 82 edits uses the same 132 frames at 30 fps. In the local gallery, choose a move, pause on a word and switch **Original** on and off. Use the arrow keys to move through the filtered list. Watch a transition at quarter speed to check its first and last frame. The MP4 link saves the selected edit.

## Reading the sheets

| Shots | What to compare |
| --- | --- |
| [01–13](readme/shorts-editing-accents.jpg) | The focus pull resolves on “refuel”. The ticket tab separates on exit. The marker changes the fill across the word “cost”. |
| [14–24](readme/shorts-editing-captions.jpg) | Compare how long a phrase remains readable with the time a single stressed word occupies the screen. |
| [25–32](readme/shorts-editing-camera.jpg) | Watch the eyes across each change of scale. The slow push continues through the last frame. |
| [33–41](readme/shorts-editing-cuts.jpg) | A medium shot cuts to a closer crop on frame 37. Each strip samples the last clean outgoing frame, the transition and the first clean incoming frame. |
| [42–57](readme/shorts-editing-depth.jpg) | Check type and contact sheets against the hairline and shoulders. The background darkens behind the graphic to separate it from the venue lettering. |
| [58–69](readme/shorts-editing-picture.jpg) | Look for a stable eye line, a legible secondary picture and clean skin tones as the lighting changes. |
| [70–82](readme/shorts-editing-cards.jpg) | Compare the duration of a card with the time it takes to read its contents. The line and bar charts use the voice envelope. The bento card describes the edit. |

The programme covers 72 overlay blocks. Twelve pairs share one demonstration each, including the camera move and its graphic, leaving 60 overlay examples. Add 11 caption styles, nine transitions and two more views of `data-glass-graph`. Each MP4 has its own number. The paired component IDs are in the gallery and `shots.json`.

## Editing decisions

The template and caption controls in [Meta’s Edits retrospective](https://about.fb.com/news/2026/04/one-year-of-edits-built-for-and-with-creators/) informed the choice to keep timing and type editable. The [Adobe 2026 creative trends discussion](https://blog.adobe.com/en/publish/2026/01/08/how-creators-leveraging-adobe-2026-creative-trends) prompted the paper edge, ink grain and optical focus studies. The graphics use original React and SVG components. No template files were imported.

- Choose `acc-focus-lock` for one stressed word, `acc-marker-pass` for one term, or `acc-tear-ticket` for a chapter break. Set `text` and `kicker`, then place the land cue on the word. Use `ground: "transparent"` over footage. Check the box against the face and captions.
- Give `re-place-in-grid-tiles` a `stills` array of paths under `public/` in row order, including a blank entry for the live cell. Missing entries retain the original tint.
- Give `data-wave-trim` 16–96 normalised `amplitudes` from the actual audio. The example uses 54 RMS windows from the excerpt, normalised to their peak. Omit them for a seeded demonstration. Use new measurements for another recording.
- The interview settings are examples. Adapt the anchors, timing, language, colours and sources to the next recording. For a production edit use the [checked timeline workflow](reel-fx.md#flow).

## Sources and changes

[Conversation with Elon Musk, World Economic Forum Annual Meeting 2026](https://commons.wikimedia.org/wiki/File:Conversation_with_Elon_Musk_-_World_Economic_Forum_Annual_Meeting_2026.webm) by the World Economic Forum, [original recording](https://youtu.be/IgifEgm1-e0), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Excerpt from 00:27:48.933 to 00:27:53.333, reframed to 9:16, levelled, captioned and composited with a person matte, camera moves, grade and graphics. The voice comes from the recording.

[A380 Taking off from YYZ](https://commons.wikimedia.org/wiki/File:A380_Taking_off_from_YYZ.webm) by LeoTor, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The cutaways use 00:12.800–00:17.200, cropped, retinted and composited. The added chapter labels, interface mock-ups, messages and edit notes are editorial examples. They do not represent statements by the speaker or imply endorsement.

## Rebuild the gallery

Use the original 1920 × 1080 WebM files linked above. The preparation step uses macOS Vision via the repository’s `matte` command. The render needs the project dependencies, FFmpeg, Chrome and access to the configured fonts. From the repository root run

```sh
pnpm exec tsx scripts/reels/prepare.ts /path/to/WEF.webm /path/to/A380.webm
pnpm exec tsx scripts/reels/render.ts
pnpm exec tsx scripts/reels/pack.ts
pnpm exec tsx scripts/reels/sheets.ts
```

Open `out/qa/reels/Reels/index.html`. Distribute the entire `Reels` directory with its credits, clips and stills. Review copies are H.264/AAC at 360 × 640. The last command replaces the eight README sheets. Full source videos, mattes and MP4 files stay outside Git.

Use `render.ts --sheet` for quick poster checks. To redo selected clips after a full render, use `render.ts --only=acc-focus-lock,acc-marker-pass`, then repeat the last two steps. Rerender all clips after changing the source, shot list or shared styling.
