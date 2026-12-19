# RFC 0008: Scripted product walkthroughs

Status: draft, P1 core and the P2 style layer implemented (2026-12-14), lessons across several apps (2026-12-19); guide: [walkthroughs](../walkthroughs.md); playbook: [screen-walkthrough](../../playbooks/screen-walkthrough/AGENTS.md). What is left is listed under Phases.

## Problem

A 5-minute onboarding screencast of a desktop product was made by hand in a screen recorder: real app window on a purple gradient, auto-zooms, a presenter bubble, the author's voice. The interface has since changed, so the whole film must be recorded and voiced again. Every UI release, every language and every output format repeats that cost.

We want a walkthrough to be **a program, not a recording**: one script file says what is said and what is done on which screen; the harness re-captures the real product, re-voices it in the author's cloned voice, re-times everything to the voice and renders every language and format. When the UI changes, a check names the beats whose controls moved, the agent fixes the script, and only those chapters are captured again.

Look and feel target: a screen-recorder finish (Screen Studio class): soft wallpaper with blur, a rounded window or a Safari or iPhone frame, a humanlike cursor, smooth auto-zoom on what the voice talks about, captions, click sounds, an optional presenter bubble.

## Decision: extend `product-tutorial`, do not add a playbook

_Superseded (2026-12-14):_ the user asked for this to grow as its own story, with its own templates and tasks. The [screen-walkthrough](../../playbooks/screen-walkthrough/AGENTS.md) playbook now owns the `walkthrough` film type; `product-tutorial` points to it from `notFor`. The original reasoning follows.

[product-tutorial](../../playbooks/product-tutorial/AGENTS.md) already owns this kind of film: one task per chapter, voice first then capture, `capture:app`, the drawn `Cursor`, `ui-camera-read`, seeded data, sound and localisation. What it lacks is the layer that makes the film **re-runnable from one source**. This RFC adds:

- a variant `walkthrough` (long onboarding tours and product presentations, chaptered, 2–10 min), and
- a deterministic pipeline behind it (`walkthrough:*` commands) and a film type `walkthrough` that runs it without the creative chain (see Orchestration); any `product-tutorial` film may use the commands.

`feature-update` and `app-store-preview` (both `ui-demo`) get the same pipeline for free.

## What exists and what is missing

| Need | Exists | Missing |
|---|---|---|
| Frame-exact capture of a web UI | `capture:app` (injected page clock, seeded, SHA per frame, click log) | Locators by role and accessible name or test id (CSS only today); per-frame bounding boxes of tracked elements; the hovered element's CSS `cursor`; a saved login state (`storageState`) |
| A product's data and screens | Product repos with their own fixtures (the OKKO desktop app has a gallery harness: `gallery.html?scenario=<id>&theme=&lang=`, hundreds of scenarios with fixtures and `steps`) | A coherent _demo workspace_ fixture pack and stable `data-tour` ids, in the product repo |
| Cursor | `Cursor` in `src/motion/ui.tsx`: linear `trackPoint` over hand keys, press scale | Humanlike paths derived from the click log; cursor shapes (arrow, hand, I-beam); hide while typing |
| Zoom | `ui-camera-read`, `ui-punch-reframe`, `motion-blur` | An automatic zoom plan from beat focus regions; soft follow of the cursor inside a zoom; a cap at source resolution |
| Stage | `WindowFrame`, `DeviceFrame`, backgrounds (`mesh-gradient`, `grain-gradient`), dated iOS 27 replicas (`ui-ios-*`) | Dated replicas of the macOS window chrome, Safari 26/27 chrome (with a typed URL) and an iPhone 18 Pro frame; wallpaper plus blur, padding, radius, shadow as one `StageFrame` |
| Voice | `generate:voiceover`, `voiceover:local`, `narration:check` (word timings), ElevenLabs `clone-instant` and `clone-professional` in `voices:manage` | Per-line cache so only changed lines are paid again |
| Captions, SFX | Phrase captions, `captions:export`, `sfx:synth`, `sfx:cues` | Wiring from the walkthrough timeline |
| Localisation | `text:translate`, `dubbing`, time-warp method (`captions-and-localization`) | Re-capture per locale timed to that locale's voice (no time-warp needed) |
| Mobile | `ui-touch-hotspot`, iOS Simulator tools, `aiscreen` MCP (wall clock) | A mobile-web adapter (viewport, DPR, touch); a native iOS adapter that turns a wall-clock recording into beats |
| Presenter | `avatar-presenter` (draft, no lip-sync live-accepted), `talking-head` | A presenter-bubble slot fed by a webcam take or an avatar clip |
| Orchestration | `pnpm next`, film chain gates, console | A `walkthrough` step set that skips the creative chain on re-runs |

## Architecture

```
walkthrough.json (script: chapters → beats → say + actions + focus + camera)
        │
        ├─► walkthrough:verify ──► target report (missing / ambiguous / moved / text changed)
        │
        ├─► voice (per locale, per line hash) ──► takes + word timings (narration:check)
        │
        ├─► walkthrough:time ──► capture steps per chapter × locale (frames on words)
        │                         + beat timeline (focus, camera, overlays, captions)
        │
        ├─► capture (source adapter) ──► frames + capture.json (events, boxes, cursor shapes)
        │
        └─► compose (Remotion): StageFrame ⟶ ScreenCamera ⟶ capture + HumanCursor + overlays
                                 + captions + voice + music + SFX + presenter bubble
                │
                └─► render per format × locale ──► QA sensors ──► delivery check
```

Everything after the script is computed. Agents write and fix the script; code compiles it; the user approves the script, the spend and the film.

### 1. Script: `walkthrough.json`

A Zod schema in `src/types/walkthrough.ts`. Sketch:

```jsonc
{
  "version": 1,
  "product": { "name": "OKKO", "repo": "<product repo>", "build": "<git sha or version>" },
  "source": {
    "adapter": "gallery",
    "urlTemplate": "http://localhost:4319/gallery.html?scenario={scenario}&theme={theme}&lang={locale}",
    "theme": "light",
    "viewport": [1440, 900],
    "scale": 3,
  },
  "stage": {
    "frame": "mac-window",
    "background": { "kind": "mesh-gradient", "palette": "violet-cyan", "blur": 24 },
    "padding": 0.06,
    "radius": 14,
    "presenter": null,
  },
  "locales": ["en", "ru"],
  "voice": { "provider": "elevenlabs", "voiceRef": "voices/author-ivc", "consentCard": "entities/author" },
  "formats": ["landscape", "vertical"],
  "chapters": [
    {
      "id": "import-data",
      "title": { "en": "Bring in your data", "ru": "Загрузите данные" },
      "scenario": "data-sources-empty",
      "beats": [
        {
          "id": "open-data",
          "say": { "en": "Everything starts in Data.", "ru": "Всё начинается в разделе «Данные»." },
          "actions": [{ "do": "click", "target": { "tour": "nav-data" }, "on": { "en": "Data", "ru": "Данные" } }],
          "focus": { "target": { "tour": "nav-data" } },
          "camera": "wide",
          "hold": "read",
        },
        {
          "id": "add-telegram",
          "say": { "en": "Pick Telegram, and OKKO shows exactly where to get the export.", "ru": "…" },
          "actions": [
            {
              "do": "click",
              "target": { "role": "button", "name": { "en": "Add an export", "ru": "Добавить выгрузку" } },
              "on": { "en": "Telegram" },
            },
          ],
          "focus": { "target": { "tour": "export-guide" }, "pad": 0.08 },
          "camera": "zoom",
          "overlays": [{ "kind": "spotlight", "target": { "tour": "export-guide" } }],
        },
      ],
    },
  ],
}
```

Rules the schema enforces:

- **Targets are locale-independent first**: `tour` (a `data-tour` attribute in the product), then `testId`, then `role` + per-locale `name`, CSS last. `walkthrough:verify` warns on CSS.
- **`on` anchors an action to a word** of `say` in each locale: the click lands on that word, so the voice names the control before or as it is pressed (product-tutorial step 4).
- **`type` actions carry per-locale text**; long text is split by the compiler (product-tutorial step 7).
- **`hold`** is `read` (the reading floor from `plan:check`), a number of seconds, or `none`.
- **`camera`** is `wide`, `zoom` (fit the focus region), `follow` (zoom and track the cursor) or `keep` (stay at the previous framing: a run of clicks in one panel).
- About 12 actions per chapter at most (playbook rule); the schema check warns above that.

Markdown is a view, not the source: `walkthrough:script --md` renders a readable script for the user's approval (voice lines with their actions in the margin), and the approval hashes the JSON.

### 2. Source adapters

| Adapter | Deterministic | For | Notes |
|---|---|---|---|
| `gallery` | yes | A product repo with a fixture harness (OKKO) | Each chapter opens a scenario URL; `lang=` gives the locale; no login, no network. Native parts (window chrome, vibrancy, file pickers, menus, system dialogs) do not exist here: replicas or out of the script |
| `web` | yes, if data is seeded | A local or staging build | `storageState` from a test account the user names; fixture or seeded backend; never production data |
| `mobile-web` | yes | Responsive web apps | Viewport, DPR 3, touch events, `ui-touch-hotspot` instead of a cursor |
| `ios-sim` | no (wall clock) | Native iOS apps | Drive with XCUITest or Maestro from the same beats (accessibility ids), record with `simctl io recordVideo`, log a timestamp per action; the compose step cuts and freezes to the voice instead of capturing to it |
| `aiscreen` | no (wall clock) | Native desktop apps, anything else | `aiscreen` MCP with a context mark per beat; treated as footage |

The deterministic adapters all go through `capture:app`; the two wall-clock adapters produce the same `capture.json` shape (events, beat marks) from their logs so the rest of the pipeline does not care.

`capture:app` extensions (backwards compatible):

- `target` locators (`tour`, `testId`, `role`+`name`) next to `selector`.
- `--track <targets.json>`: per-frame bounding boxes of named targets into `capture.json` (focus regions follow layout changes and scrolling).
- Per event: the hovered element's computed `cursor` (arrow, pointer, text) and its box.
- `--storage-state <file>` for a logged-in test account.
- `--viewport-preset mobile` (touch, DPR 3, mobile UA).

#### Segments: one lesson across several apps (2026-12-19)

An onboarding lesson often spans apps (Apple Mail, then the product; Telegram, Finder, then the product) and must play as one Mac screen recording with one voice. A chapter may list `segments`, each starting at one of its beats with its own source (adapter, replica app, URL template, viewport, scale, data, mocks) and window (`desktop`: kind, app name, menus, address; `enter`: dock, window, cut).

Why this shape, and not nested beats or a source per chapter:

- **Beats stay flat in the chapter.** Everything that reads beats (the voice request and the whole-chapter take, `loadTakes`, script checks, captions, the package's content rows and screens) keeps working unchanged, and `voice.take: "chapter"` reads the whole lesson as one performance. A segment is only a cut in the beat list plus a source.
- **A source per chapter would split the voice.** One app per chapter means one take per app and a cut between them; the lesson would no longer play as one recording.
- **One timeline, one capture per page.** The compiler times the chapter exactly as before, then partitions the capture steps and tracked targets by segment and rebases them to each segment's frame 0. Each page is captured on its own clock (`capture:app` has one URL and viewport), and the merge shifts events, tracks and visible-text runs back onto the chapter's frames. The merged `capture.json` keeps the one-capture shape, so render warnings, package and drift read it, with each event and track tagged by segment.
- **Coordinates are placed at render.** The window layout depends on the output frame, so events stay in each app's CSS pixels in the files and the composition moves them into desktop points (`app-switch.ts`). The camera, pointer, click rings and marks then work in one space: the camera continues across a switch and the pointer travels to the Dock and into the next window.
- **Backwards compatible by construction.** A chapter without segments takes the old path and writes byte-identical capture steps and timelines (checked against every existing project); merged files and per-segment fields are written only for segmented chapters, and new manifest fields are optional.

### 3. Timing compiler: `walkthrough:time`

Input: the script, one locale's voice takes with word timings (`narration:check` output). Output: per chapter `capture-steps.<locale>.json` (the `capture:app` steps with `at` frames) and `timeline.<locale>.json` (beats, focus, camera stops, overlays, caption words, SFX cues).

- Chapter time is voice time plus holds: each beat starts at its first word, minus a lead-in; gaps between lines are the beat's `hold`.
- An action anchored on word _w_ lands its click at `w.start + lag` (lag 2–4 frames; the hover before it starts at the cursor's arrival time from the cursor model, see 4).
- A navigation or a load the voice does not cover is cut: the compiler splits the capture there and the composition cuts on the click (no spinner, no wait).
- The reading floor is checked per beat; a beat too short for its new screen gets more hold, never faster speech.

Because capture is frame-scripted after the voice exists, **each locale is captured to its own voice**. No time-warp is needed for walkthroughs; the time-warp method stays for films that keep one capture.

### 4. Humanlike cursor: `HumanCursor`

A pure function of the frame (determinism law), in `src/motion/cursor/`:

- **Path from the click log**, not hand keys: every hover, click and type focus in `capture.json` is a waypoint.
- **Duration by Fitts's law**: `T = a + b·log2(D/W + 1)`, `W` the target's box width, clamped to 0.25–0.9 s.
- **Minimum-jerk velocity profile** with a slight seeded arc (a few degrees of curvature, alternating side), not a straight line.
- **Long moves** (over about 40% of the viewport) may overshoot by 2–4% and correct once (seeded).
- **Dwell** 4–8 frames on the target before the press; press scale only, no click ring (craft rule, see Decisions).
- **Idle**: a sub-pixel to 2 px seeded drift while the voice talks; no circling, no wandering.
- **Shape** follows the recorded CSS `cursor` (macOS arrow, pointing hand, I-beam); hidden from the first typed character until the next move.
- **Real mouse in sync**: the compiler moves the capture's real mouse to the target on the frame the drawn cursor arrives, so `:hover` styles appear when the drawn cursor gets there.
- Drawn inside the camera so zooms carry it; size scales with zoom like a real pointer.

`Cursor` stays as is; `HumanCursor` is a new component, with a library block `ui-human-cursor` and stills in `docs/library/previews/`.

### 5. Auto camera: `ScreenCamera`

Built on `ui-camera-read`:

- Stops come from beat `focus` (tracked boxes, so they follow scrolling), with `camera` modes `wide`, `zoom`, `follow`, `keep`.
- Zoom fits the focus box plus padding into the output frame, capped by **source pixels**: `zoomMax = captureScale × viewportWidth / outputWidth` (with `--scale 3` and a 1440 px viewport, a 1920 output can zoom 2.25× with no upscaling; 4K output needs `--scale 3` for 1.1×).
- Transitions 0.6–0.9 s on an ease-in-out, with `motion-blur` on fast pans; never zoom on every click (playbook anti-pattern): `keep` while actions stay in one panel.
- `follow` keeps the cursor inside a dead zone (middle 60%) with a critically damped spring, computed per frame from the cursor path.
- A per-format camera plan: the same focus boxes fitted to 16:9, 9:16 and 1:1, so vertical is a real reframe, not a crop of the landscape render. A 900 px-minimum desktop UI in 9:16 is shown as zoomed regions with a short establishing wide (whole window, small) at each new screen.

### 6. Stage: `StageFrame`

A library block `ui-stage-frame` with these layers, all frame-pure:

1. **Background**: our own wallpaper (procedural `mesh-gradient`/`grain-gradient`, or an image with a licence), Gaussian blur 0–40 px, optional slow `camera-breath` drift. Apple's own wallpapers are not used: they are not ours to license.
2. **Frame**: `none`, `mac-window` (replica of the product's real macOS window: title bar, traffic lights, vibrancy sidebar if the product has one), `safari` (Safari replica with the URL field showing `source.url`'s host and path; the URL can type in on navigation), `iphone` (iPhone 18 Pro replica: Dynamic Island, status bar with a fixed 9:41, home indicator). Each replica follows the real-ui rule: built from a dated reference screenshot and compared side by side before use, like the `ui-ios-*` blocks.
3. **Window geometry**: padding, corner radius, shadow, an optional inset border.
4. **Overlays**: captions (existing phrase captions, burned or not), spotlight (dim around the focus box), keystroke badge (⌘K), chapter title card, step counter.
5. **Presenter bubble**: a circle or rounded rect in a chosen corner, fed by a clip (webcam take or avatar, see 9); it moves out of the way of the focus box.

### 7. Voice, captions and sound

- **Voice**: the author's cloned voice. Instant clone (`voices:manage clone-instant`, 1–2 min of clean speech) for a start; professional clone (30 min to 3 h) if instant is not good enough. A consent card (`entity:card`, `voice.consent: documented`) is required before any clone. Generation is paid: admission through `budget`, and **a cache by line hash** (`say[locale]`, voice id, model, settings) so a re-run pays only for changed lines. `voiceover:local` for free drafts.
- **Captions** from the takes' word timings (`narration:check`), burned in for social formats, SRT/VTT sidecars by `captions:export`.
- **SFX**: soft clicks and keys on the capture's events through `sfx:cues`; music bed 0.25–0.35 under the voice or none. Agents cannot hear: the mix is the user's call.

### 8. Formats and quality

- One master composition per locale; each format is a render of it with its own camera plan and caption safe zones.
- Capture resolution is chosen from the largest output and the deepest zoom (formula in 5); `walkthrough:time` refuses a plan whose zoom would upscale.
- Sensor `ui-sharpness` (new): renders a still at each zoom peak and fails if the screen layer is sampled above 1:1 source pixels.
- Capture size: a 1440×900 viewport at `--scale 3` is 4320×2700 per frame. Capture per chapter with `--format mp4` for the master and PNGs only for review stills; check that Remotion decodes H.264 that wide (many decoders stop at 4096 px). If not, `--scale 2.5` (3600 px, the width of the current hand-made film) caps zoom at 1.9× for a 1920 output.
- Frame rate: 30 fps by default; 60 fps is possible (`capture:app --fps 60`) at twice the capture time (see Open questions).
- Text at playback size: `motion:still` at each action, `review:sheet`.

### 9. Presenter (later phase)

- **Recorded**: the author records a webcam take to the approved script; `footage` tools cut it; the bubble plays it.
- **Generated**: one photo plus fal lip-sync per locale through `avatar-presenter` (draft: no lip-sync operation live-accepted yet). Needs a `likenessConsent` card and budget. The bubble is small, so a cheaper model may pass; the playbook's acceptance applies.
- The bubble is optional per chapter (off over dense screens).

### 10. Localisation

Per locale: `text:translate` of `say`, `title`, `type` texts and `on` anchors → **a fluent human reviews** → voice in the cloned voice (multilingual model) → `walkthrough:time` → capture with `lang=<locale>` → compose. Product UI strings come from the product's own i18n, never from our translation. A locale whose anchors cannot be found in its line fails the time step with the beat named.

### 11. When the UI changes

`walkthrough:verify --locale <l>` opens each chapter's start state, runs its actions without recording and reports per beat: target missing, ambiguous, moved (box shifted more than a threshold), focus text changed, screenshot difference against the last approved capture. The agent fixes the script (targets, lines, actions) and shows the user the diff of what is said. Then:

- chapters whose script, product build or adapter changed are captured again (cache key: hash of chapter script, product build, locale, adapter, stage);
- voice is regenerated only for changed lines;
- the render uses cached captures for unchanged chapters.

A product-side test (`data-tour` ids present on every screen a walkthrough uses) is the cheapest guard against silent drift: it fails the product's CI before the film breaks.

## Orchestration

A playbook variant cannot change the chain: the **film type** switches chain steps on and off (`src/lib/film/routes.ts`, [film types](../film-types.md); `replica` is the precedent for a type that skips the creative steps). So the lever is a new film type:

```bash
pnpm film:init --project <id> --type walkthrough --playbook product-tutorial --product <script or brief>
pnpm film:next --project <id>
```

`walkthrough` switches off truth, strategy, discovery, ideas, idea-review, concept, script-variants and script-review (a walkthrough's idea is its task), keeps narration, look (the stage), build and sound, and adds the walkthrough steps below. Its tools come from the route like any type's. `ui-demo` stays the type for short demos and promos that want the full creative chain; they may still call the `walkthrough:*` tools.

Steps of the `walkthrough` type:

| Step | Owner | Gate |
|---|---|---|
| brief | `brief-collector`: task per chapter, audience, product build, source adapter, locales, formats, voice | user answers intake |
| demo-data | product repo work (fixture pack, `data-tour` ids) | user's go-ahead for changes in the product repo |
| script | `script-writer` writes `walkthrough.json`; `walkthrough:verify` must pass | **user approves the script** (hash) |
| voice | `narrator-director` (clone, takes, `narration:check`) | **user approves the spend**, then listens |
| time + capture | code (`walkthrough:time`, adapter) | none |
| compose | code, plus `motion-engineer` only for custom overlays | none |
| review | `qa-reviewer` (sensors, stills), `creative-critic` (one round) | **user approves the film** |
| render + deliver | code (`render`, `delivery`) per format × locale | delivery check |

A **re-run** (UI changed, new locale, new format) enters at `script` with `walkthrough:verify`, and goes straight through when only captures changed. The creative chain (strategy, ideas, concept teams) is not used: a walkthrough's idea is the task.

New agents: none at first. If `script-writer` struggles with action-level JSON, a leaf `walkthrough-director` may be added later.

## Product side (OKKO as the first product)

Changes in the product repo, under its own rules and only with the user's go-ahead:

1. **Demo workspace fixtures**: one coherent fictional world (people, companies, chats, mail, meetings, goals) with realistic volumes and dates, in English and Russian, used by every tour scenario. No real contacts: OKKO is a people database, and the film is public.
2. **Tour scenarios**: one gallery scenario per chapter start state (empty, importing, imported, with agent connected…).
3. **`data-tour` ids** on every control and region a walkthrough targets, plus a product test that they exist.
4. **Native chrome reference**: dated screenshots of the real macOS window (both themes) for the `mac-window` replica.

## Phases

- **P0, proof with today's tools (no new code).** One 45–60 s chapter of the OKKO onboarding: gallery scenario → `capture:app` (CSS selectors) → `Cursor` + `ui-camera-read` + `WindowFrame` on a `mesh-gradient`, `voiceover:local` voice. Output: the film and a findings list that confirms or corrects the gap table above. Needs the user's OK to run the product's gallery server.
- **P1, core.** Film type `walkthrough` in `src/lib/film/routes.ts` (regenerate `film:route --write-doc`), schema, `walkthrough:script`/`verify`/`time`, `capture:app` locators and tracking, `HumanCursor`, `ScreenCamera`, `StageFrame` with the macOS window replica, captions and SFX wiring, one locale, landscape. Tests: compiler fixtures, cursor path determinism (same SHA per frame), zoom cap.
  - _Done (2026-12-14):_
    - The `walkthrough` film type and its route.
    - The `src/types/walkthrough.ts` schema.
    - `walkthrough:script`, `:verify`, `:voice` (local, with a line cache), `:time`, `:capture` and `:render`.
    - `capture:app` targets, points, tracked boxes, CSS cursor per event and `--verify`.
    - `HumanCursor`, `screenCameraKeys` and `StageFrame` in `src/motion/library/screen/`.
    - Captions, voice and clicks in `WalkthroughChapter`.
    - Tests: compiler fixtures, cursor determinism and arrival, the zoom cap, capture targets in a real browser.
    - Acceptance: the P0 chapter was rebuilt from a `walkthrough.json` with these commands only. Its clicks landed on the same frames, and `walkthrough:verify` took 5 s for 34 s of film.
  - _Left for later:_
    - The `mac-window`, `safari` and `iphone` frames. Each waits for a dated reference screenshot of the real chrome (decision 3).
    - The library blocks `ui-human-cursor` and `ui-stage-frame`, with preview sheets. The primitives exist in `src/motion/library/screen/`.
    - Captions still sit over the UI when the camera is zoomed.
    - The chain's `script` and `narration` steps still expect their usual artefacts, so `film:next` does not yet treat `walkthrough.json` and the walkthrough takes as those steps' outputs. The commands run on their own.
    - Click sounds are placed in the composition, not through `sfx:cues`.
- **P2a, style layer (done 2026-12-14).** Researched against Screen Studio's public settings and changelog; no names, wallpapers or assets copied.
  - One style schema (`src/types/walkthrough-style.ts`): background (library block, colour, gradient, image, video, with blur and dim), generic frames (browser, window, laptop, tablet, phone), padding, corners, inset, shadow, cursor (five looks, four motion presets, idle hide, tilt, four click effects), camera (six curve styles, depth, anti-pumping hold, motion blur, zoom vignette), the glass loupe, captions, key caps and sound packs.
  - Seven generic presets and topic styles saved per subject with a style lock per project (`walkthrough:style`).
  - Directed camera: `auto` goes close while a beat acts and wide while the voice explains; `follow` pans at one depth; `loupe` keeps the screen whole under a refracting lens.
  - Live states: `state` actions on a `window.__tour` bridge, story data as `window.__tourData`, network mocks from a frame, mobile emulation.
  - Voice in two passes: local draft, then ElevenLabs through `generate:voiceover --request` with the user's bound.
  - Formats landscape, vertical and square.
  - 3D devices in three.js (laptop, phone, tablet, monitor, glass window) with the DOM screen projected onto the glass by homography, thirteen camera moves round them, and a screen finish (subpixel grid on close-ups, grain, glare, glow, film grain).
  - Real phone and laptop models in the real-time 3D mode, and a photographic route (`walkthrough:render --photo`): the screen rendered alone, mapped in Blender Cycles onto the model's glass, captions and sound on the plate.
  - Left: the photographic route for other devices, named platform chrome (dated references), sensitive-region masks, other voice engines, library blocks and preview sheets for the screen primitives.
- **P2, re-runs, voice, languages, formats.** Voice clone with consent and line cache, per-locale capture, vertical and square camera plans, `ui-sharpness` sensor, chapter cache, console view of beats.
- **P3, mobile.** `mobile-web` adapter, Safari and iPhone replicas, `ios-sim` adapter (wall clock to beats).
- **P4, presenter.** Bubble from a webcam take, then an avatar through `avatar-presenter` once a lip-sync operation is accepted.

## Decisions for the user

1. **Extend `product-tutorial`** (recommended) or create a separate `product-walkthrough` playbook.
2. **Click ring.** The craft rules forbid click rings (press scale only). Screen-recorder films often show one. Recommendation: keep the rule, allow a subtle ring per film as an explicit style choice.
3. **Window chrome.** `WindowFrame` deliberately has no traffic lights (a generic window). For a real Mac app the real-ui rule asks for the real chrome: a dated replica with traffic lights. Recommendation: replica for named products, `WindowFrame` stays for generic ones.
4. **Wallpapers.** Our own procedural or licensed images, never Apple's.
5. **Resolution and frame rate.** The current film is 3624×2160 at 60 fps. Recommendation: 1920×1080 and 2560×1440 masters at 30 fps; 60 fps only if smooth scrolling matters.
6. **Voice.** Instant clone first, professional if needed; the user records the samples and signs the consent card.

## Open questions

- Does the gallery harness cover every screen of the onboarding tour, or do some states need new scenarios?
- Which OKKO surfaces are native only (file pickers, menus, notifications), and do the tours need them?
- Should `walkthrough.json` live in the project (git-ignored) or in the product repo next to its tour scenarios, so product CI can run `walkthrough:verify`?
- Is a cheaper lip-sync model good enough for a 300 px bubble?
