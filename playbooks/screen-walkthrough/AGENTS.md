# Screen walkthrough playbook

Last updated: 2026-12-28

Choose it when a narrated walkthrough of a real website or app is made from one script and must look styled (zooms, a humanlike cursor, a device or frame, a background), be re-made when the interface changes, or be made in more languages; a promo told by walking through the product is its `walkthrough-promo` variant. A screencast the user recorded is [product-tutorial](../product-tutorial/AGENTS.md); a promo built from motion design around the product, [product-promo](../product-promo/AGENTS.md).

Draft ([RFC 0008](../../docs/rfcs/0008-scripted-walkthroughs.md)). The film type is `walkthrough`; `film:next` does not drive it, so the orchestrator runs the steps below itself and stops at each gate. Guides: [writing a walkthrough](../../docs/walkthrough-writing.md) (research, brief, lines, voice) and [walkthroughs](../../docs/walkthroughs.md) (script fields, camera, capture, style).

## Start

```bash
pnpm walkthrough:style --project <id> --style-action list   # presets and saved topic styles
pnpm walkthrough:verify --project <id>                      # every target resolves, no recording
pnpm walkthrough:script --project <id>                      # script.md for approval, with craft warnings
pnpm walkthrough:voice --project <id>                       # draft or quoted paid takes, word timings
pnpm walkthrough:time --project <id>                        # click frames, captions, camera; craft on real takes
pnpm walkthrough:capture --project <id>                     # the real product, frame by frame
pnpm walkthrough:render --project <id>                      # every format in walkthrough.json
```

Ask the `intake` questions in one message; `variants` give each kind of walkthrough its preset, structure and settings.

## What good looks like

- **The words carry it.** One goal and one audience; every value in the brief is proved by a beat on screen; the last line is the call to action.
- **Hook in 6 seconds:** the first line acts on the result or the product's aha moment, never a greeting over a still screen.
- **Nothing is still while the voice talks:** the cursor hovers what is named, a mark sweeps under it, or the camera holds a focus.
- **Said as seen:** labels spoken exactly as the screen shows them in that language; the pointer reaches a control as or just after the voice names it, never after the click.
- **A voice that performs:** one continuous take per chapter (eleven_v4), tone where the delivery turns, the brand pronounced right in every language.
- The real product with data written for the story; its own error, dialog and success states.
- Close on what the voice names while it acts, the whole screen while it explains; no pumping.
- One look per topic: every video in a series renders with the same saved style.
- Sound: voice first, music under it at 0.25-0.35, no click sounds unless the user asks for them.

## Method

Detail and checklists: [writing a walkthrough](../../docs/walkthrough-writing.md).

1. **Brief.** Ask the intake together. Write `brief` in walkthrough.json: `audience`, `goal`, `values` (most important first), `cta` per locale, `placement`. Gate: the user's answers.
2. **Research the product.** Open the build the film records and click every screen it may show; read the user's pitch, the product's docs, changelog and, with the repository at hand, its fixtures and demo scenarios. Write `walkthrough/research.md`: what it is, for whom and when, three to five values each with the screen that proves it, the aha moment, how it differs, the exact labels per locale, every claim marked `seen`, `stated` or `not true`, and the story data needed. Gate: the user confirms values and claims.
3. **Outline.** One chapter per task, each row: task, value, proof on screen, length; the structure comes from the variant (result first for tutorials, hook-pain-mechanism-proof-CTA for a promo). Gate: the user approves the outline.
4. **Data for the story.** Names, amounts and messages the lines talk about go in `source.data`, a chapter's `data` (`window.__tourData`) or `mocks`. Never real people's data. Live states come from the product's `window.__tour.state(name, data)` bridge or a mock; ask before adding the bridge or `data-tour` ids to the user's product.
5. **Write the lines.** One beat per spoken line, written for the ear at about 2.5 words a second in English and 2.2 in Russian; one idea per line, benefit first, then what is seen; labels exactly as on screen with the `on` anchor on them; a hover, mark or focus on every line over 2.5 s; `tone` only where the delivery turns. Each language is written, not translated. Targets: `tour`, `testId`, `role` + name; `css` last. `walkthrough:verify` must pass.
6. **Review the script.** A fresh reader (`creative-critic`, or the user) checks it against the brief ([questions](../../docs/walkthrough-writing.md#6-review-before-the-voice)); `walkthrough:script` craft warnings (`brief`, `research`, `hook`, `static`, `pace`, `pronounce`, `cta`) are cleared or accepted by the user. Gate: **the user approves script.md by its hash**.
7. **Cast and direct the voice.** Two or three voices per locale (`pnpm voices`), the hook line voiced with each as a quoted sample, the user picks by ear; a different narrator or brand reading per locale goes in `voice.locales`. Every word the `pronounce` warning lists is checked in the sample and gets IPA in `voice.pronunciations` where it is misread. Then `voice.model: "eleven_v4"`, `voice.take: "chapter"`, a budget ceiling (`pnpm budget --project <id> --ceiling-usd … --answer "<the user's words>"`) and `walkthrough:voice --execute --max-cost-usd` within the user's bound. Gate: **the user approves the spend**, then listens.
8. **Time and capture.** `walkthrough:time` (its `metadata.craft` re-measures pace and still screens on the takes; fix the lines or the beats' marks), `walkthrough:capture`, frame strips at playback size.
9. **Style once per topic.** Start from the variant's preset, override it in the script's `style`, render stills, show the user, then `walkthrough:style --style-action save --name <topic>`. Later projects say `"style": { "use": "<topic>" }`.
10. **Render and review.** `walkthrough:render` for every format (vertical-first: capture a phone viewport, `source.mobile`). Look at the frames; the user listens to voice and mix. Gate: **the user approves the film**.
11. **Master and package.** Set `profile: "master-4k60"` with `source.scale` 4 (time, capture and render again), fill the `publish` block (topic, order, titles, description, tags, chapters) in the video's language, then `walkthrough:package`. Read the card and look at the storyboard. After a product release `walkthrough:drift` names the videos and beats to redo.

## Tools

- Guides: [writing a walkthrough](../../docs/walkthrough-writing.md) (research template, structures, line rules, voice direction, craft warnings); skill `script-and-education` for the lines; `directing-and-performance` for delivery; agent `creative-critic` for the script review.
- Styles (the playbook's templates): presets `studio`, `daylight`, `midnight`, `spotlight`, `paper`, `aurora`, `minimal`; every setting is in `src/types/walkthrough-style.ts`.
- Backgrounds: motion-library blocks of the backgrounds category (`library:list --category backgrounds`), colour, gradient, project image or video.
- Frames: flat `browser`, `window`, `phone`, `tablet`, `laptop`; `frame.render: "3d"` models and lights the device (also `monitor`) and `shot` moves a camera round it. Generic devices only; a named model needs a dated reference ([real-ui](../../docs/real-ui.md)).
- `finish`: glass glare, glow, subpixel grid and screen grain, on 3D devices only; a flat recording stays clean.
- Desktop: `desktop.show: "on"` puts the product in a window on a Mac desktop (wallpaper, menu bar, Dock) for landscape.
- Many videos on one topic: `walkthrough:series` makes them from one list, resumes, and re-makes only what changed ([a series](../../docs/walkthroughs.md#a-series-of-walkthroughs)).
- App replicas (Finder, Codex, Claude Code) as the product: `source.adapter: "replica"`; a new app or web page is a block plus a registry entry ([app replicas](../../docs/walkthroughs.md#app-replicas)).
- A lesson across several apps (Apple Mail, then the product) as one Mac recording with one voice: chapter `segments`, each with its own source and window ([several apps](../../docs/walkthroughs.md#lessons-across-several-apps)).
- Captions per format: `style.captions.show: { "landscape": false, "vertical": true }` for YouTube lessons; the package still writes .srt, .vtt and .srv3.
- `capture:app` states, data and mocks ([app capture](../../docs/capture-app.md)); `generate:voiceover` for the paid voice; a music bed only on the user's approval.

## Anti-patterns

- Writing lines before the product was studied, or claiming what the screen does not show.
- A feature list instead of values; a greeting, logo or "in this video" as the hook.
- Voice over a still screen; a long hold waiting for the narrator to finish.
- A label paraphrased instead of said as on screen; a language translated word for word.
- One flat take per line when the film needs a performance; a brand name nobody checked by ear.
- Zooming on every click, or in and out within a second.
- An error or dialog painted over the screen instead of the product's own.
- A different look for each chapter of one topic.
- The paid voice before the user approved the script; platform chrome or a named device drawn from memory.

## References

- Screen Studio and its changelog ([source](../../credits/screen-studio-walkthrough-settings.json), read 2026-12-14): the settings vocabulary of styled screencasts; ideas only.
- React Bits Center Stage ([source](../../credits/react-bits-center-stage-research.json), read 2026-12-14): device shots and camera moves; ideas only, its code is not redistributable.

## Done when

- research.md and the brief were confirmed, the script was approved by its hash with its craft warnings cleared or accepted, and the voice was cast and approved by the user.
- `walkthrough:render` produced every format with no unaccepted warnings, stills were reviewed at playback size, and the user approved voice and mix (agents cannot hear).
- Missing for `ready`: `film:next` does not drive the `walkthrough` type, so the gates above are kept by the orchestrator, not the chain.
