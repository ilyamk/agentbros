# Scripted product walkthroughs

Last updated: 2026-12-28

A walkthrough is a screencast of a real product: a narrator explains it while a cursor moves through it, the camera zooms in on the part being discussed, and captions follow the voice. Here it is not recorded by hand. You write one script, `walkthrough.json`. The harness voices it, records the product on the frames the voice needs, and stages the result. When the product's interface changes, you run the commands again; nobody records anything again. Design and phases: [RFC 0008](rfcs/0008-scripted-walkthroughs.md). How the words are made (product research, brief, lines, voice casting and direction): [writing a walkthrough](walkthrough-writing.md).

## Files

Everything lives in the project's git-ignored folder, `public/projects/<id>/`:

| File | Written by | What it is |
|---|---|---|
| `walkthrough.json` | a person or agent | The script: product, source, style, voice, formats, locales, chapters and beats. It is the only file anyone edits, besides the framing of a short film. Schema: `src/types/walkthrough.ts` |
| `walkthrough/research.md` | a person or agent | The product study the script is written from: values and the screens that prove them, labels, claims ([template](walkthrough-writing.md#2-research-the-product)) |
| `walkthrough/script.md` | `walkthrough:script` | A readable version of the script, for approval. Approval refers to the JSON's hash, which the page prints |
| `walkthrough/voice/<locale>/` | `walkthrough:voice` | One take per beat (`<beat>.mp3`), its word timings (`<beat>.transcript.json`) and `takes.json`, the line cache |
| `walkthrough/<chapter>/<locale>/capture-steps.json` | `walkthrough:time` | The `capture:app` script: URL, viewport, scale, duration, steps on frames, tracked focus targets |
| `walkthrough/<chapter>/<locale>/timeline.json` | `walkthrough:time` | Beats, camera, captions and click frames, for the composition |
| `walkthrough/<chapter>/<locale>/capture/` | `walkthrough:capture` | `capture.mp4`, and `capture.json` with events (pointer point, element box, CSS cursor) and tracked boxes |
| `walkthrough/<chapter>/<locale>/capture-steps.<segment>.json`, `capture/<segment>/` | `walkthrough:time`, `walkthrough:capture` | A chapter across several apps: one capture script and one recording per segment; `capture/capture.json` merges them onto the chapter's frames ([several apps](#lessons-across-several-apps)) |
| `walkthrough/<chapter>/shots.json` | `walkthrough:shots`, then a person or agent | The framing of a [short vertical film](#short-vertical-films), one file for every locale |
| `walkthrough/style.lock.json` | `walkthrough:render` | The resolved style and its hash at the last render; a later render warns when it changed |
| `public/shared/walkthrough-styles/<topic>.json` | `walkthrough:style --style-action save` | A saved topic style (git-ignored), reused by every project on that topic |

## The script

`brief` holds the `audience`, `goal`, `values`, `cta` (per locale) and `placement` the lines are judged against; `walkthrough:script` prints it above the lines.

A chapter starts from one product state: a `scenario` filled into `source.urlTemplate`, or a full `url`; a lesson that moves across apps lists `segments` instead ([several apps](#lessons-across-several-apps)). A chapter has beats. A beat is one spoken line (`say`, per locale) plus:

- `actions`: things the beat shows: `click`, `hover`, `type`, `key`, `scroll`, `drag` (`to` a target or `by` pixels), `select` (the words of a target, dragged over line by line), `follow` (the pointer reads along a target) or `state` (below).
  - `on` ties an action to a word or phrase of the line, so the click lands as the voice names the control.
  - `offset` moves an action by some seconds, in either direction.
  - `point` places the pointer inside the element, as fractions of its box: `[0.1, 0.5]` is the left edge, mid-height.
- `focus`: what the camera frames, with an optional `pad` around it; `highlight: true` dims everything else.
- `camera`: `auto` (default), `wide`, `zoom`, `follow`, `loupe` or `keep` (Direction, below).
- `marks`: up to six highlights over words or controls while the voice names them: `target` (any target, or `{ "text": "…" }` for exact visible words on screen, with `closest` for the whole object they name), `colour` (yellow, green, pink, blue, orange, purple, or any CSS colour), `style` (`marker` a highlighter stroke that sweeps on, `underline`, `box`), `on`/`onNth`/`offset` like an action, `until` (`beat` or `end`).
- `hold`: the silence after the line. `read` is 1.2 s, the default is 0.6 s, `none` is 0.15 s, or give a number of seconds.

Targets, most stable first:

- `{ "tour": "<data-tour id>" }`
- `{ "testId": "<data-testid>" }`
- `{ "role": "button", "name": { "en": "Save", "de": "Speichern" } }`
- `{ "text": "2 days", "closest": "li.row" }`: the words find it, `closest` (a CSS selector) takes the whole row, card or chip around them. Mark and focus what the voice names, not one word in it: a box on a label reads as a miss.
- `{ "css": "…" }` as a last resort. `walkthrough:script` warns about it, because CSS breaks when the markup changes.

A target must match exactly one visible element. `nth` picks one of several. A missing or ambiguous target is an error with the frame and the match count; it is never a silent click on the wrong element.

## Commands

```bash
pnpm walkthrough:style --project <id> --style-action list  # presets and saved topic styles
pnpm walkthrough:verify --project <id>                 # every target resolves, before anything is voiced
pnpm walkthrough:script --project <id> --locale en     # validate; script.md and the voice request
pnpm walkthrough:voice --project <id> --locale en      # local draft takes and word timings, changed lines only, $0
pnpm walkthrough:time --project <id> --locale en       # capture steps and timeline per chapter
pnpm walkthrough:capture --project <id> --locale en    # record the product; --replace re-records after the user agrees
pnpm walkthrough:shots --project <id> --locale en      # short vertical films: draft the framing, or check it
pnpm walkthrough:render --project <id> --locale en     # every format in `formats`; --format one of them
pnpm walkthrough:render --project <id> --photo         # Blender Cycles on the real device model; hours, resumes
pnpm walkthrough:package --project <id> --locale en    # the final name and everything that goes beside the video
pnpm walkthrough:drift --out out                       # which published videos show a screen the product no longer has
pnpm walkthrough:series --series <file> --action run   # every step above for many projects, only what is missing or stale
pnpm walkthrough:style --project <id> --style-action save --name <topic>   # after the user approves the look
```

`walkthrough:script` also returns craft warnings (`brief`, `research`, `hook`, `static`, `pace`, `pronounce`, `cta`; [table](walkthrough-writing.md#craft-warnings)), estimated at the locale's speaking rate, and `walkthrough:time` measures `hook`, `static` and `pace` again on the real takes (`metadata.craft`). They warn; the user accepts or the lines change.

`walkthrough:time` refuses a beat whose line changed since its take, and an anchor word the take does not contain. A click that comes too soon after the previous action for the pointer to travel is reported as a warning. So is a sound under 160 ms that stands alone in a beat's take, which is how a word cut in two is heard; a breath is not reported.

## Capture and pointer

`walkthrough:time` moves the real mouse to each click's point a few frames before the press. That way `:hover` styles appear when the drawn cursor arrives. The capture records the exact point, the element's box and its CSS `cursor` on every pointer event. The drawn cursor follows those recorded points, so the real pointer and the drawn one cannot disagree.

A hand does not move a pointer at one speed along an arc. [cursor-path.ts](../src/motion/library/screen/cursor-path.ts) builds each travel from sigma-lognormal strokes (a fast rise, a longer tail), takes its length from Fitts's law, adds one or two small corrections near the target (Meyer's submovements), bends with the direction of travel, and carries a tremor under half a pixel. A press waits 150–320 ms after arrival. A drag starts slower and holds before letting go; a selection runs along the text lines the browser reports. Everything is seeded, so a render repeats exactly. `cursor.motion: "none"` turns it off.

## Render quality

The script's top-level `profile` picks the output. Project renders take the 30 fps ones too (`pnpm render --profile`, and the delivery request's `profile`).

| Profile | Picture | Use |
|---|---|---|
| `draft` | 1080p, quick | timing and sign-off |
| `standard` | 1080p, CRF 16 | the default |
| `youtube-1080p60` | 1080p at 60 fps | a light upload |
| `master-4k` | 2160p at 30 fps, 45 Mbps | the archive master |
| `master-4k60` | 2160p at 60 fps, 68 Mbps | the YouTube master of a screencast |

All of them follow [YouTube's recommended upload settings](https://support.google.com/youtube/answer/1722171): H.264 High, 4:2:0, BT.709, AAC-LC at 48 kHz. For real 4K detail the capture must hold it: set `source.scale` so that viewport × scale reaches the output (a 960-pixel-wide viewport needs 4); the command warns when it does not. A 60 fps profile changes the timeline, so run `walkthrough:time` and `walkthrough:capture --replace` again.

**Source master.** For later editing, a capture can keep `capture.master.mov`: ProRes 4444 (10-bit 4:4:4, intra-frame) encoded from the same PNG frames as `capture.mp4`, at the same rate, before they are deleted. `source.master` sets it: `prores4444` or `none`; unset, it is on for `master-4k60` and off for the other profiles. A segment of another app keeps the project's setting unless its own `source.master` overrides it. Masters live outside `public/`, which bundlers copy, in `out/<project>/masters/<chapter>/<locale>/` (a segment's in `<segment>/` below it); `capture.json` records the path from the repository root with codec, profile, pix_fmt, bytes and sha256, and the merged capture of a chapter of several apps lists each segment's. They are large. Measured on mostly static Finder replica screens, 60 fps: 5760×3600 about 36 MB a second (109 MB for 3 s, against a 0.18 MB mp4), 3096×1644 about 25 MB a second (101 MB for 4 s, against 0.11 MB). That is about 2.2 GB a minute per chapter, locale and segment at 5760×3600, and more with motion; the H.264 mp4 grows with motion much faster than the master, so these ratios hold only for still screens. Turning it on or off needs no `walkthrough:time`, only `walkthrough:capture --replace`, which also deletes the chapter's old masters. The render and `walkthrough:package` never read them, so they never reach a delivery package.

## The package beside a video

`walkthrough:package` copies each rendered chapter to `out/<topic>/` under its final name and writes what belongs to it. The words come from the script's `publish` block (`topic`, `order`, `slug`, and per chapter `title`, `summary`, `description`, `tags` and `chapters` by beat), in the video's language.

`finder-01-find-export_en_2160p60_261215.mp4` is topic, order, slug, language, resolution and render date (YYMMDD), at most 50 characters, so videos of one topic sort together. `order` is 1–999: two digits up to 99 (`01`, `02`), three from 100 (`166`). `index.md` and `walkthrough:drift` list 100 after 99 (when the topic has a number of its own, like `macos-27`, name the folder after it); a plain name sort puts it before `11`. Beside it, with the same stem:

| File | What it is |
|---|---|
| `.vtt` | Captions, for YouTube and web players |
| `.srt` | The same for editors and other platforms |
| `.srv3` | YouTube's own format with word timings and styling |
| `.md` | Card: technical data read from the file, then title, description with chapters, and tags ready to paste |
| `.storyboard.jpg` | Twelve frames with timecodes, first and last included |
| `.screens.json` | Every shown screen: time, image and text fingerprints, boxes and the product address or source |

`index.md` lists the topic. The command checks YouTube's limits (title, description, tags, chapter rules) and warns about loudness far from −14 LUFS.

**Drift.** `walkthrough:drift` opens the product again, walks the same steps without rendering and compares each screen with `.screens.json`: `same`, `moved`, `changed` or `missing`, per beat and with the time in the video. Run it after a product release; re-record only the chapters it names. `--manifest <file>` checks one video.

## A series of walkthroughs

`walkthrough:series` makes many walkthroughs from one list and may be stopped and started at any time. The list only names what to make; each script, look and voice stays in its project. Schema: `src/types/walkthrough-series.ts`.

```json
{
  "version": 1,
  "id": "getting-started",
  "out": "out/getting-started",
  "loudness": { "lufs": -14, "peakDb": -1.5 },
  "items": [{ "project": "lesson-import" }, { "project": "lesson-search", "locales": ["en"], "formats": ["vertical"] }]
}
```

```bash
pnpm walkthrough:series --series <file>                          # status: done, stale, missing or unfinished, step by step
pnpm walkthrough:series --series <file> --action run             # make the rest, in the order of the list
pnpm walkthrough:series --action pause                           # the running steps finish, no other starts; --action resume lifts it
pnpm walkthrough:series --series <file> --action run --steps verify,voice --project lesson-import
```

- **Steps.** Verify, voice, time, capture, then render and package for each format. Every finished step keeps a fingerprint of what it was made from (`walkthrough/<chapter>/<locale>/series.json`), so a new title only packages again and a new line records again. A replica or product that changed its look is not in the fingerprint: `walkthrough:drift` finds those.
- **Two lanes.** One recording and one film run side by side, never two of a kind, across every queue in the checkout. A recording that outlives a killed queue keeps its lane. The second job waits while macOS reports under 20% of memory free; the queue stops when the disk has less than `--min-free-gb` (20).
- **Nothing is lost.** What is out of date waits until `--replace`, which the user decides; earlier recordings and films move to `out/<project>/replaced/<time>/`. Clear that folder when it is no longer needed.
- **One failure holds back only what is made from it.** The answer lists `failed` steps with their logs (`.cache/walkthrough-series/logs/`) and `waiting` ones, which need a person: a price, a framing, a replacement.
- **Recording again.** A recording that fails or hangs is tried up to four times; one cut by the computer's sleep does not count. A render whose browser does not open in time is tried up to three times.
- **Paid voices** are quoted, and their films wait. After the user's yes: `--execute --max-cost-usd <one take> --max-total-usd <this run>`. Project budgets still admit each take, and the series never raises them.
- **Loudness** is optional. The film gets one constant gain and a limiter, its picture is copied, and the render stays beside it as `.raw.mp4`.

## Style

`style` in `walkthrough.json` is the template: `{ "use": "<preset or topic>", ...overrides }`. Overrides merge deeply into the named style, except `background`, which replaces it whole. Schema and defaults: `src/types/walkthrough-style.ts`; presets: `src/lib/walkthrough/styles.ts`; `--style-action show` prints the resolved style and its hash.

| Preset | Look |
|---|---|
| `studio` | Violet mesh light, rounded screen, focused zooms, ripple clicks (default) |
| `daylight` | Pale warm gradient, light browser frame, light caption pills |
| `midnight` | Dark grain gradient, dark window frame |
| `spotlight` | A studio light on near-black, cinematic camera |
| `paper` | Paper fibre, calm camera, light captions |
| `aurora` | Teal and violet light on near-black, spring camera, lens |
| `minimal` | Flat colour, no frame, instant cuts, no sounds |

| Group | Settings |
|---|---|
| Background | `block` (a motion-library backgrounds block with `props`), `color`, `gradient` (2–6 colours, linear or radial), `image` or `video` (project media); each with `blur`, images and video with `dim` |
| Screen | `frame` (`none`, `browser`, `window`, `laptop`, `tablet`, `phone`, `monitor`; `tone` light or dark; `label`; `render` flat or 3d; `finish` silver, graphite, midnight, white, sand), `padding`, `radius`, `inset` (width, colour), `shadow` (opacity, angle, distance, softness) |
| 3D shot | `shot`: `motion` (still, drift, float, sway, orbit, push-in, pull-out, dolly-zoom, crane, turntable, rise, fly-in, open-lid), `yaw`, `pitch`, `roll`, `fov`, `fill`, `introSec`, `intensity`, `follow` |
| Desktop | `desktop`: `show` (auto, on, off; `on` in a flat render makes the whole frame a Mac screen with the product in a window, for landscape), `window` (app, browser, none), `appName`, `menus`, `clock`, `dock` (left, bottom, hidden), `apps` (installed apps by name), `wallpaper` (`macos/26-tahoe-light`, `macos/27-golden-gate`, `raycast/glaze-1` and the rest of `public/shared/wallpapers/sources.json`, or a public/ image) |
| Finish | `finish`: `glare` (reflection on the glass), `glow`, `retina` (subpixel grid on close-ups) and `screenGrain` draw only on a 3D device, never over a flat recording, where they would tint the product; `grain` is film grain over the picture, off by default |
| Cursor | `style` (arrow, outline, bold, dot, touch, circle: a disc that swells over links and tightens on a press, ring: a hollow ring that fills on a press), `size`, `motion` (smooth, medium, rapid, none), `alwaysArrow`, `hideIdleSec`, `tilt`, `click` (press, ripple, circle, shockwave, none), `clickColor` |
| Camera | `style` (focused, smooth, snappy, spring, cinematic, instant), `moveSec`, `depth`, `pad`, `wideAfterSec`, `minHoldSec`, `motionBlur`, `vignette` (off by default; only the stage preset uses it), `vignetteColor`, `sway` |
| Loupe | `look` (lens, liquid), `glide`, `radius`, `zoom`, `refraction`, `dispersion`, `dim` (default 0), `rim` |
| Captions | `show` (`true`, `false`, or per format: `{ "landscape": false, "vertical": true }`; a format left out shows them), `position` (auto, bottom, top), `look` (pill, plain, bar), `tone` (dark, light), `size`. `walkthrough:package` writes .srt, .vtt and .srv3 either way, so a landscape lesson for YouTube ships clean and uploads its captions |
| Vertical | `vertical`: `layout` (`stage`, the default; `short`: [a phone film](#short-vertical-films)), `brand`, `outroSec`, `wallpaperFocus` |
| Keys | `keys`: key caps on screen for `key` actions |
| Sounds | `pack` (soft: a generated rounded tap and dark air; classic: a recorded desk mouse; crisp, mechanical, off), `volume`, `zoomVolume` (the camera move's share, default 0.2), per-event files (`click`, `type`, `key`, `zoom`, `open`, `error`, `success`), `music`, `musicVolume` (ducked under the voice) |

Frames are generic and unbranded. A named platform's chrome (Safari, a macOS window, an iPhone model) needs a fresh, dated reference screenshot first ([real-ui](real-ui.md)). Sound packs use files from `public/shared/sfx/` (`pnpm assets:sync`); a missing file is dropped with a warning.

**Topic styles.** Once the user approves a look, `--style-action save --name <topic>` writes the resolved style to `public/shared/walkthrough-styles/<topic>.json`. Later projects on that topic say `"style": { "use": "<topic>" }`, so every video in a series matches. Each render writes `walkthrough/style.lock.json`; a render whose style hash differs from the lock warns.

## 3D devices

`frame.render: "3d"` models the frame's device in three.js: bevelled metal or a glass slab, a black glass front, keys and trackpad on a laptop, a stand on a monitor, a lens module on a phone, studio reflections, the screen's light on the scene and a contact shadow. The screen is not a texture: the same DOM layer as in flat mode (capture, cursor, click rings, loupe) is drawn onto the glass through the exact homography of the device camera (`src/motion/library/screen/projection.ts`), so it stays sharp and every effect keeps working. The region camera zooms inside the screen; `shot` moves the camera round the device, and `shot.follow` lets it lean and push toward what the region camera magnifies. Poses are pure functions of the frame (`device-shot.ts`).

`frame.model` picks the body. `photo` (the default) loads the real phone or laptop model where `pnpm assets:sync --family 3d` has synced it (`src/motion/library/screen/device-model.ts` measures its glass from the screen mesh's UVs, and the frame waits until the model is in the scene); `drawn`, and the tablet, monitor and browser, use the generic drawn bodies. The models are CC BY 4.0: credit each `attribution` line in `public/shared/3d/sources.json`. They depict Apple products: for a film about a third-party product, use `drawn`.

**Desktop.** A laptop or monitor in 3D (and in the photographic route) shows a macOS desktop, not the product stretched over the display (`src/motion/library/screen/MacDesktop.tsx`): wallpaper, the menu bar (Apple menu, the app's bold name and menus, battery, Wi-Fi, search, Control Centre and a fixed clock), a floating glass Dock, and the product in an app window (traffic lights and title) or a browser window at its own size; the window shrinks only when it does not fit. The region camera then works over the whole desktop and zooms into the window, at most twice inside a device. Built from a dated reference of macOS 27.2 (December 2026), kept with the project, never tracked; refresh it when macOS changes its look. `walkthrough:render` extracts the Dock's icons from the installed apps (`CFBundleIconFile` through `sips`) into `walkthrough/desktop/icons/` of the project; the app the film shows is marked running. An app outside the usual folders is found through `WALKTHROUGH_APP_DIRS`, colon-separated absolute folders. Wallpapers come from the shared collection (`pnpm assets:sync --family wallpapers`: recent macOS defaults, Raycast's set, the Mac and iMac colours); `walkthrough:render` warns when the named one is not synced. Apple's icons, wallpapers and desktop are for films of the owner's own products; for a client film use their apps and wallpaper, or `dock: "hidden"`.

The real-time route is a fast preview, not a photograph. **Photographic route:** `walkthrough:render --photo` renders the screen alone (capture, region camera, pointer, loupes) as PNG frames at capture pixels, maps them in Blender Cycles onto the real model's glass as the display's own light (`scripts/blender/screen_swap.py`: anti-glare glass, `Khronos PBR Neutral` view so the UI's colours and dark text stay true), and plays that plate under the captions, keys and sound. The shot's `yaw`, `pitch` and `intensity` set the turn; `frame.tone` picks a dark or light studio. Only phone and laptop. It costs about 30 s a frame at 64 samples on this Mac, hours for a chapter, so preview in real time first; a stopped run resumes (`--samples` lowers the cost). Work files go to `out/<id>/walkthrough-photo/`.

## Direction

The camera plan comes from the beats ([screen-camera.ts](../src/motion/library/screen/screen-camera.ts)):

- `auto`: a beat that acts (click, hover, type, state) or names a `focus` goes close on its subject: the tracked focus, else the union of the boxes its pointer acts on. A beat with no actions that lasts at least `wideAfterSec` returns to the whole screen: the voice is explaining. Shorter quiet beats keep the framing.
- `minHoldSec` stops pumping: a framing is held at least that long before the next move, and two framings close enough are merged.
- `follow` pans at one depth as the pointer works; `zoom` frames the focus; `wide` the whole screen.
- `loupe`: the screen stays whole and a large round glass opens over the `focus`. Its flat middle holds the whole object magnified, pointer included; only the rim bends, splits the colours (`dispersion`) and diffuses. An object too large for `zoom` is magnified less, and the glass closes when the object leaves the screen. `look: liquid` is thicker glass with a stronger rim; `glide` makes it follow the pointer instead of the object.
- Camera styles set the curves: `focused` (fast in, drifting out), `smooth`, `snappy`, `spring` (a settled overshoot), `cinematic` (anticipation, long drift), `instant` (cuts).
- `vignette` darkens the edges in proportion to the zoom (a rare look, 0 by default); `motionBlur` blurs along the camera's movement only while it moves, at most 3 px, with a small share for zooms so text never goes soft.
- A close-up frames the panel the acted element sits in (its card, dialog or sheet, recorded by the capture as `around`), so no line of that panel is cut mid-word; elements without a panel are framed on their own box.

## Live states and story data

A walkthrough shows the product's own states, never a picture painted over them.

- **Story data.** `source.data` and a chapter's `data` (merged, chapter wins) are injected before the page loads as `window.__tourData`. A product or its demo harness reads it to show the names, amounts and messages the script talks about. Never real people's data.
- **Mocks.** `source.mocks` and a chapter's `mocks` answer network requests during the capture: `url` (a substring of the request URL), `method`, `status`, `json` or `body`, `headers`, and `fromFrame` (the answer applies from that frame on, for an error that appears after a click). Timing is by capture frame, so a request the page sends late may still meet the earlier answer.
- **State actions.** `{ "do": "state", "name": "upload-error", "data": {…} }` calls `window.__tour.state(name, data)` on its frame: a bridge the product exposes in a demo or test build to open a dialog, raise an error, finish a job. Without the bridge, capture stops with a validation error (verify mode reports it). Ask the user before adding a bridge or `data-tour` ids to their product.
- **Mobile.** `source.mobile: true` with a phone viewport emulates touch and a phone user agent; use the `phone` frame and the `touch` cursor.

## App replicas

A walkthrough can record an app that only exists as a motion-library replica: macOS Finder (`macos-finder`), the Codex desktop app (`codex-app`), the Claude desktop app's Code tab (`claude-code-app`), macOS System Settings (`macos-settings`: Internet Accounts, an account's switches, Full Disk Access, Calendars), Apple Mail with its Add Account sheet (`apple-mail`), Telegram Lite for macOS with its Export Your Data window (`telegram-lite`), macOS Contacts with its vCard export (`macos-contacts`), the Mac App Store's product page (`app-store`), WhatsApp for Mac (`whatsapp-mac`), OKKO Browser (`okko-browser`), and the web pages of Google Takeout (`google-takeout`) and the LinkedIn, X, Facebook and Fireflies exports (`export-site`), each rebuilt from dated reference screenshots. Set `source.adapter: "replica"`, `source.app` (`finder`, `codex`, `claude-code`, `macos-settings`, `apple-mail`, `telegram-lite`, `macos-contacts`, `app-store`, `whatsapp-mac`, `okko-browser`, `google-takeout`, `linkedin-export`, `x-export`, `facebook-export`, `fireflies-export`) and `source.viewport` to the window's size; `source.data` (then a chapter's `data`) holds the replica's props. A chapter's `scenario` is only a name.

`walkthrough:capture` builds a host page (`src/lib/walkthrough/replica-host/`, cached in `out/replica-host/`) that plays the replica on the capturer's clock and lays an invisible `data-tour` element over every box of its layout. So targets are layout names (`{ "tour": "send" }`, `sidebar.<label>`, `row.<column>.<name>`, `message.last`), text targets resolve on its text, and focus tracks follow it while it changes. A click becomes the app's own event (a sidebar row, a Finder row, send). A `state` action appends any script event of the replica at its frame: `{ "do": "state", "name": "type", "data": { "text": "…" } }`, `stream`, `think`, `tool`, `task`, `append`.

**Localized replicas.** `finder`, `macos-settings`, `apple-mail`, `macos-contacts` and `app-store` carry macOS's own English and Russian strings (each label names its string table and key in `src/motion/library/ui/{finder,settings,mail,contacts,appstore}/labels.ts`); `telegram-lite` carries Telegram's (each label names its Telegram Desktop lang key in `src/motion/library/ui/telegram/labels.ts`). They get the chapter's locale as their `locale` prop unless `data.locale` is set, and in a segment their menu bar name and menus follow it; the Dock name stays English. Their targets are locale-independent ids:

- `macos-settings` (740 x 522): `sidebar.<pane>` (navigate: `internet-accounts`, `privacy`, `general`…), `account.<id>` (open), `back`, `switch.<mail|contacts|calendars|notes>`, `fda.<app>`, `calendars.<app>` (toggle), `addAccount`, `details`, `deleteAccount`, `options.<app>`. Start panes: `pane: "internet-accounts" | "account:<id>" | "full-disk-access" | "calendars"`; `accounts`, `fullDiskAccess` and `calendarApps` hold demo rows; a `state` action `addAccount` adds one. The sidebar starts unscrolled, as in the reference, so rows below Displays are off screen: reach them with a `state` action `navigate` (`{ "pane": "internet-accounts" }`) or set `data.sidebarScroll` (points, or `"reveal"` for the selected row).
- `apple-mail` (1022 x 617): `sheet.email`, `sheet.chooseList`, `provider.<icloud|exchange|google|yahoo|aol|other>` (Google raises its browser alert), `alert.openBrowser`, `alert.cancel`, `sheet.cancel`, `mailbox.<id>`, `account.<id>`, `message.<n>`. Start states: `sheet: "none" | "email" | "providers" | "alert"`. The sheet opens from Mail ▸ Add Account… in the desktop's menu bar, which the replica does not draw: open it with a `state` action `openSheet` (or start at `sheet: "email"`). Typing into the email field is the `state` action `type` (`{ "text": "<a demo address>" }`), not keystrokes; `scroll` (`{ "to": 78 }`, the end, shows Other Mail Account) and `close` are `state` actions too. Tracked code holds no email addresses: the field's grey placeholder (macOS's example address, AccountsUISettings `EXAMPLE_EMAIL_ADDRESS`, the same in en and ru) defaults to empty, so a lesson sets `emailPlaceholder` to it in `data`, and demo account addresses (`accounts[].email` in `macos-settings`, account names in `apple-mail`) likewise live in the git-ignored project's `walkthrough.json`.

- `telegram-lite` (1005 x 726, night theme): `menu` (the ☰ button: the main menu slides in), `menu.settings` (Settings opens), `menu.outside` (closes it), `settings.advanced` (open), `advanced.back`, `settings.close`/`advanced.close`, `advanced.exportData` (the export window opens), `export.<option>` (`info`, `contacts`, `stories`, `music`, `personal`, `bots`, `privateGroups`, `privateChannels`, `publicGroups`, `publicChannels`, `photos`…`files`, `sessions`, `other`) and `export.onlyMy.<privateGroups|privateChannels>` (toggle; the public chats' Only my messages is forced and no target), `export.format.<html|json|both>`, `export.start`, `export.cancel`, `export.close`, `progress.stop`, `done.show`, `chat.<id>`, `menu`, `search`; targets exist only while in view, so scroll first. Start views: `view: "chats" | "settings" | "advanced" | "export" | "progress" | "done"`, with `advancedScroll` and `exportScroll` (points, `"end"`, or a row id); ticks start from `preset: "live"` (Telegram's defaults) or `"okko"` (what an OKKO lesson ticks), with `ticks` laid over it. Settings also opens from Telegram Lite ▸ Preferences…, which the replica does not draw: a `state` action `openSettings`. Scroll with a `state` action `scroll` to a row id rather than points (`{ "to": "publicGroups" }`, `"format"`, `"end"`): Russian help text wraps to more lines, so the same points land on different rows in a Russian take, and a row id lands on the same row in both. `scroll`, `sizeLimit` (`{ "mb": 8 }`), `progress` (`{ "chat": 3, "name": "Design Team", "messages": 700, "total": 2300, "overall": 0.4 }`) and `finish` (`{ "files": 4, "sizeMb": 61.4 }`) are `state` actions too. The finished state (Show my data) follows Telegram Desktop's source, not a screenshot. An open chat (`view: "chat"` with `chat: "<id>"`, or a click on `chat.<id>`): `composer`, `send`, `attach`, `header.<search|call|info|menu>`, `message.<i>`, `message.last`; `state` actions `type` (`{ "text": "…" }` or `{ "text": { "en", "ru" } }`; nothing is sent), `send` and `message` (an answer arrives). `chats[].messages` is the thread.
- `finder` (920 x 436, or the size in `data`): its targets are as before; in Russian the sidebar and system folders read «Загрузки», «Недавние», «Программы»… while targets keep the English names (`sidebar.Downloads`). `finderDownloadsProps(locale, options)` (`src/motion/library/ui/finder/downloads.ts`) builds the props of a Downloads with a `Telegram Lite` folder holding `ChatExport_<date>` and `DataExport_<date>`, a `takeout-….zip`, `OKKO.dmg` and the Contacts vCard; copy its output into `data` or set your own `tree`.
- `macos-contacts` (931 x 438): `contact.<id>` (select), `group.<all|id>`, `search`, `add`, `card.edit`, `card.<message|call|video|mail>`; with the File menu open `menu.file.<newCard|…|export|print>` (`export` opens the submenu) and `menu.export.<vcard|archive>` (`vcard` opens the save sheet); with the sheet `sheet.name`, `sheet.tags`, `sheet.where`, `sheet.cancel`, `sheet.save` (both close it; nothing is written). The File menu hangs from the desktop's menu bar and ⌘A is a key, neither of which the replica receives: use `state` actions `openMenu`, `selectAll` (the selection runs down the list and the card pane counts `total` cards), `highlight` (`{ "item": "export" }`), `exportVcard` and `closeSheet`. `me` names the exported file ("Alex Morgan and 312 others" / «Alex Morgan и еще 312» for `total: 313`). The host page is the window's size and clips what lies outside it, so the menu cannot hang from the desktop's File title as on a Mac: `menuOrigin` (window points, default `[92, 0]`) places it inside the window, under where File would be. Demo people only; a lesson's own people live in the git-ignored `walkthrough.json`.
- `app-store` (1180 x 724): `offer` (Get starts the waiting ring, the download ring and Open; a click on Open changes nothing), `back`, `share`, `search`, `tab.<discover|…|updates>`, `account`, `versionHistory`, `preview`. Start states: `offer: "get" | "waiting" | "progress" | "open"` with `progress` (0..1); `state` actions `progress` (`{ "to": 0.4, "duration": 20 }`) and `installed` pace an uneven download. `app` holds the page's facts (defaults: the Telegram Lite page of 2026-12-19); `ageCaption` and `languageCaption` are served by the store and stay as given in both languages. The Preview screenshots and the icon are the store's real artwork (`previews`, `icon`; default: Telegram Lite's, the `app-store` asset family): run `pnpm assets:sync --family app-store` once; the host page ships the synced files beside itself, and without them it logs the sync command and draws placeholders. Set `data.previews: []` for placeholders on purpose.
- `whatsapp-mac` (1200 x 800, dark): `chat.<id>` (opens it), `sidebar.<chats|updates|communities|calls|starred>`, `search`, `newChat`, `list.menu`, `account`; with a chat open `composer`, `composer.emoji`, `attach`, `send`, `header`, `header.<video|call|menu>`, `message.<n|last>`. Start state: `chat` (an id; none shows the empty pane), `chats` (demo rows with their `messages`). `type` (`{ "text": "…" }`), `receive` and `read` are `state` actions; its strings are WhatsApp's own (`src/motion/library/ui/whatsapp/labels.ts`).
- `google-takeout` (1440 x 813, a page for a browser window, English and Russian): `deselectAll`, `product.<id>` (`mail`…), `row.<id>`, `next` (opens the options); then `destination`, `frequency.<0..2>`, `type`, `size` (opens the list), `size.<0..4>` (1, 2, 4, 10, 50 GB), `create`. `state` action `scroll` (`{ "to": "mail" | "end", "duration": 24 }`): only parts in view have targets.
- `linkedin-export`, `x-export`, `facebook-export`, `fireflies-export` (1440 x 813, pages for a browser window, English): the path to each service's data export. A click opens the screen its target leads to; `data.screen` sets the first one and a `state` action `go` (`{ "screen": "form-end" }`) jumps. LinkedIn from `feed`: `me`, `settings`, `dataPrivacy`, `download`, `larger`, `request`. X from `home`: `more`, `settings`, `archive`, `password` (never typed into). Facebook from `info`: `export`, `create`, `profile`, `toDevice`, `dateRange`, `allTime`, `date.save`, `format`, `json`, `format.save`, `quality`, `lower`, `quality.save`, `start`. Fireflies from `meetings` (`more`, `menu.download`) or `form` (`email`, a `state` action `type`), then `form-end`: `reason.backup`, `team.no`, `submit`. Set `desktop.address` for the page's own address.
- `okko-browser` (1440 x 900, English and Russian): `tab.<id>`, `tab.agent` (the first grouped tab), `tab.<id>.close` (the active one), `group.<id>`, `newTab`, `profile.<n>`, `back`, `forward`, `reload`, `address`, `ublock`, `ublock.mode.<0..3>`, `extensions`, `menu`. The page is data: `data.pages.<id>` has `address`, static `html` with its own `data-tour` targets, `data-go="<page id>"` links and `data-slot` fields, and optionally `shot`, a picture of a real page under it (`{ "src": "projects/<id>/site.jpg", "width", "height" }`). `state` actions: `page` (`{ "page": "sent" }`), `fill` (`{ "slot": "name", "text": "…" }`), `scroll` (`{ "to": 400 }`), `tab`, `ublock`. Built-in pages: `newtab`, `import`, `import.<source>`, `import.run`, `import.done`.

```json
{ "adapter": "replica", "app": "macos-settings", "viewport": [740, 522], "data": { "pane": "full-disk-access" } }
{ "adapter": "replica", "app": "apple-mail", "viewport": [1022, 617], "data": { "sheet": "email" } }
{ "adapter": "replica", "app": "telegram-lite", "viewport": [1005, 726], "data": { "view": "advanced", "preset": "okko" } }
{ "adapter": "replica", "app": "macos-contacts", "viewport": [931, 438], "data": { "total": 313, "selected": "alex-morgan" } }
{ "adapter": "replica", "app": "app-store", "viewport": [1180, 724], "data": { "offer": "get" } }
{ "adapter": "replica", "app": "whatsapp-mac", "viewport": [1200, 800], "data": { "chat": "jordan" } }
{ "adapter": "replica", "app": "linkedin-export", "viewport": [1440, 813], "data": { "screen": "feed" } }
{ "adapter": "replica", "app": "okko-browser", "viewport": [1440, 900], "data": { "start": "main" } }
```

For a Mac screen recording, use `desktop.show: "on"` and `desktop.window: "none"` (the replica draws its own window chrome). Formats: landscape.

**Adding a replica** (a native app such as WhatsApp, the App Store, or a web page such as Google Takeout, LinkedIn, Facebook, X or Fireflies shown in a browser window):

1. **Reference.** Take fresh screenshots of the real app or page and keep them, dated, with the work ([real-ui](real-ui.md)): the block must be 90–100% identical, menus included. No real people's data in them or in the block.
2. **Block.** Build it in `src/motion/library/ui/` like `MacFinder.tsx` (`motion-library` skill): props for its content, a `script` of timed events it plays (`{ type, at, … }`), and a pure `layout(props, frame)` that returns the box of every named part (`sidebar.<label>`, `row.<n>.<name>`, `send`). A web page replica draws only the page; the desktop adds the browser window.
3. **Registry entry** in `src/lib/walkthrough/replica-host/registry.ts`: `sources` (the block's files: the host page rebuilds when they change), `appName` and `menus` for the menu bar (from the reference), `window` (`none` for a native app that draws its own chrome; `browser` for a web page, with `address` for its bar), and `dockName` when the Dock icon is another installed app's, and `localized` with `ru` (menu bar name and menus) for a block that takes `locale`.
4. **Adapter** in `src/lib/walkthrough/replica-host/apps.ts`: the component, `fixed` props (the window at the origin, no shadow), `size`, `layout`, `click` (a target to the app's own event) and `cursor`. TypeScript refuses a registry id without one.
5. **Check.** `pnpm test -- walkthrough-replica walkthrough-segments`, open the host page with `?app=<id>` (`out/replica-host/<hash>/index.html`, built by `walkthrough:verify`), and `walkthrough:verify` a one-beat script that clicks one of its targets.

The schema reads the ids from the registry, so `source.app` and a segment's `source.app` accept the new one at once.

## Lessons across several apps

A lesson often happens in more than one app: the user adds an account in Apple Mail, then presses sync in the product; exports from Telegram, finds the folder in Finder and opens it in the product. `segments` make that one continuous Mac screen recording with one voice: each segment starts at one of the chapter's beats and is recorded with its own source.

```json
{
  "id": "telegram-import",
  "segments": [
    {
      "id": "finder",
      "from": "find-export",
      "source": { "adapter": "replica", "app": "finder", "viewport": [1032, 548] },
      "scenario": "downloads",
      "data": { "path": ["Downloads"] }
    },
    {
      "id": "okko",
      "from": "open-in-okko",
      "source": {
        "adapter": "gallery",
        "urlTemplate": "http://127.0.0.1:4329/gallery.html?scenario={scenario}&theme={theme}&lang={locale}",
        "viewport": [1440, 900]
      },
      "scenario": "data-telegram-picker",
      "desktop": { "appName": "OKKO" }
    }
  ],
  "beats": [
    { "id": "find-export", "say": "…" },
    { "id": "open-in-okko", "say": "…" }
  ]
}
```

- **Beats stay in the chapter.** A segment runs from its `from` beat to the next segment's; the first starts at the chapter's first beat. The chapter then has no `scenario`, `url`, `data` or `mocks`: each segment has its own `scenario` or `url`, `data` and `mocks`.
- **Source.** A segment's `source` is laid over the project's. One with another adapter or replica app keeps only the project's capture settings (`theme`, `scale`, `settleMs`, `seed`, `mobile`); its `urlTemplate`, `app`, `viewport`, `data` and `mocks` are its own.
- **Window.** `desktop` sets the app's window (`app` with traffic lights and the title, `browser` with `address`, `none`), `appName` and `menus`. Defaults: a replica's registry entry, else the style's `desktop` (a page gets an app window when the style says `none`). `enter` is how the app comes forward: `dock` (default: the pointer clicks its Dock icon and the window zooms out of it in a third of a second), `window` (it rises without a click) or `cut`.
- **Voice.** The beats are one chapter, so `voice.take: "chapter"` reads the whole lesson in one take and cuts it at the beats as before; captions, package and drift cover the whole lesson.
- **Time and capture.** `walkthrough:time` compiles the chapter on one timeline, then writes `capture-steps.<segment>.json` per segment with its steps rebased to the segment's frame 0 and only its own tracked targets; an action timed before its segment starts runs on its first frame, with a warning. `walkthrough:capture` and `walkthrough:verify` record each segment on its own page (a replica on the host page) and merge events, tracks and visible-text runs onto the chapter's frames in `capture/capture.json`.
- **Render.** One flat Mac desktop of 1728×972 points: wallpaper, menu bar with the app in front, Dock, and a window per app, cascaded so they never sit exactly on top of each other. Every app opened so far stays behind, frozen on its last frame; the camera, the pointer, click rings and marks work in desktop points, so the camera continues across the switch and the pointer travels from one window, by way of the Dock, to the next. Around every switch the camera holds the whole desktop (1.1 s before, 1 s after: `SWITCH_WIDE_SEC`), so the trip to the Dock, the window opening and the menu bar naming the new app are all in view; windows always sit below the menu bar. The camera never leaves the desktop, and a framing either shows the desktop's whole width with its menu bar or starts below the menu bar, so a close-up never shows a cut piece of it (only a move passing between the two does). Outside landscape the desktop is never a band on the background: vertical and square are a crop of it at the frame's aspect, at most the desktop's full height under the menu bar (about 2 output pixels a point in vertical, 1.15 in square), which pans to what each beat acts on (in a beat that keeps its framing or holds a close-up, only to what is acted on outside it, framing the element rather than a panel wider than the crop, and staying on each act until it lands; a pointer crossing faster than a pan gets a quick one of a third of a second) and, around a switch, to the Dock click; close-ups zoom in from there, and a `loupe` beat is a close-up on its object (a lens over a crop would hang off its edges). That crop can go past the capture's own pixels; the camera plan then warns. The menu bar clock is the style's fixed `desktop.clock` (default `Mon Sep 22  9:41`), the same in every frame and every render. The render adds every segment's app to the Dock and marks it running once opened. Flat only: `--photo` and `frame.render: "3d"` are refused.
- **Package and drift.** The screens manifest names each beat's segment and its frame in that segment's capture, and lists every segment's capture; `walkthrough:drift` replays each segment on its own page.

## Voice

The local engine is the draft: free, for timing and the user's sign-off. The final voice is `voice.engine: "elevenlabs"` with `voice` (a voice id) and optionally `model`. `walkthrough:voice` then writes one typed request per line and runs `generate:voiceover --request` as a dry run with quotes. With the user's authorised bound, `--execute --max-cost-usd <usd>` makes the takes, word-times them locally and records the engine in the index. New takes move the click frames: run `walkthrough:time` and `walkthrough:capture --replace` again. For the expressive voice set `voice.model: "eleven_v4"` and `voice.take: "chapter"`: each chapter is read as one take, so the delivery flows from line to line, then cut into beats halfway through the pauses by the provider's word alignment (no local recognizer), and the timeline is built on those cuts. A beat without `hold` adds no silence there: the take holds its own pauses. A beat's `tone` (`warm`, `curious`) becomes a v4 audio tag at its start and is never shown, and `voice.pronunciations` (`{ "OKKO": "ˈoʊkoʊ" }`) speaks a word by IPA while captions and `on` anchors keep its spelling. `voice.locales` overrides `voice`, `model` and `pronunciations` per locale (`{ "ru": { "voice": "<id>", "pronunciations": { "OKKO": "ˈokə" } } }`; pronunciations merge, the locale's win), so one script voices every language with its own narrator. A walkthrough project (its `walkthrough.json`) owns a budget like any project: before the first paid take, set its ceiling with `pnpm budget --project <id> --ceiling-usd <usd> --answer "<the user's words>"`. A `generate:voiceover --request` without `--no-dry-run` only plans and quotes. A paid take whose submit failed ambiguously is never sent again on its own: once the user agrees to pay again, rerun `walkthrough:voice --execute` with `--retake 1`, a new operation.

| `voice.engine` | What it is | `voice.voice` | Price |
|---|---|---|---|
| `local` | The Mac's own voice, a draft | a system voice | free |
| `clone` | A registered person's voice on this Mac ([local cloning](voice-cloning.md#a-cloned-voice-on-this-mac)); `voice.model` picks the model | the voice card's id | free |
| `elevenlabs` | ElevenLabs; the only one that takes `pronunciations` | voice id | see `pnpm budget` |
| `fish` | Fish Audio S3 Pro: free-form tones, native Russian | a library id or a voice card after `voice:clone` | $15 per million bytes: about $0.02 a minute in English, $0.03 in Russian |
| `minimax` | MiniMax Speech 2.8 HD on fal: one of seven emotions a take | a MiniMax voice id | $0.10 per 1,000 characters, quoted per started thousand: use `take: "chapter"` |

Each engine gets a beat's `tone` in its own form (a bracketed direction, an emotion, an intensity); when it cannot act on it, the result says so and the line is read plainly. Fish and MiniMax return no word times, so the local recogniser hears the take and its words are matched to the script before the cut.

## Formats

`formats` lists `landscape` (1920×1080), `vertical` (1080×1920) and `square` (1080×1080); the screen is placed inside each with the style's padding. A desktop capture in vertical reads small; capture a phone viewport for a vertical-first film. A lesson across several apps is the exception: outside landscape it is a crop of the desktop that follows the action ([several apps](#lessons-across-several-apps)).

## Short vertical films

`style.vertical.layout: "short"` turns the vertical format into a film for Shorts, Reels and TikTok, made from the same landscape capture. It opens on a headline above the app window. A card then shows a moving crop of the capture, phrase by phrase, with captions that light word by word below it, clear of the platforms' buttons. It ends on a card with the icon, name, tagline and address. The card covers the last `outroSec` of the last beat, so end on a line that only speaks: a click or a shot the card would hide stops the render. Without the setting, vertical stays as above.

```json
"publish": { "title": { "en": "How do I plan a week?" }, "tagline": { "en": "One list for everything." } },
"style": {
  "vertical": {
    "layout": "short",
    "brand": { "name": "Demo", "nameNote": { "en": "for Mac" }, "address": "demo.example", "mark": "projects/<id>/mark.svg", "icon": "projects/<id>/icon.svg" },
    "outroSec": 3.4,
    "wallpaperFocus": 0.5
  }
}
```

- **Text.** The headline is `publish.title`, the end card's line `publish.tagline`. Only `brand.name` is required; `mark` and `icon` are public/ images.
- **Look.** The layout has its own pointer, card and type. From the style it takes `desktop.wallpaper` (`wallpaperFocus` picks the part in the frame; without a wallpaper, the `background`), the window's names and `captions.show`. It plays the voice alone: no `sounds` and no music.
- **Framing.** After the capture, `walkthrough:shots` drafts `walkthrough/<chapter>/shots.json` from the recorded events. Correct the crops, run it again to check them, then set `"approved": true`. `walkthrough:render` stops with `STAGE_INCOMPLETE` while the file is missing or not approved. `--replace` drafts again and keeps the old file as `shots.replaced-<n>.json`.

A shot is `{ "beat", "x", "y", "w" }`: the crop's left, top and width in the capture's CSS pixels. Its height follows from the card, so a crop that hangs below the window is moved up. A shot starts 0.2 s before its beat, or at one of these:

| Field | The move starts |
|---|---|
| `part` | at this share of the beat, 0 to 1 |
| `click` | on the beat's click with this index, from 0 |
| `event` | on the beat's recorded event with this index, from 0; typed characters do not count |

`lead` starts it that many seconds before the click or event (negative: after), and `sec` sets how long it takes (0.75). The first segment needs two shots, the opening window and the first move into it; every other segment needs one. The file names no frames, so one framing serves every locale: check each with `--locale`.

## Not yet

- Named platform chrome (Safari, macOS window, iPhone): needs dated reference screenshots.
- Photographic route for the tablet, monitor and browser (no real models yet), and Blender shot moves beyond the screen_swap turn.
- Masking or blurring sensitive regions.
- A cloned MiniMax voice (its use with Speech 2.8 on fal is unverified); local cloning outside Apple Silicon.
- `film:next` does not drive the `walkthrough` film type.
- A lesson across several apps in 3D or the photographic route; apps side by side (every window but the front one stays frozen).
