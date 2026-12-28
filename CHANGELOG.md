# Changelog

## 0.7.0

### Motion library

- The Mac desktop block can play several apps in one recording: each app gets its own window below the menu bar, comes forward from its Dock icon with the menu bar switching to it, earlier windows stay behind frozen on their last frame, and the camera holds the whole desktop across a switch. `MacDesktop` now exports its menu bar, Dock and title bar for reuse. ([#161](https://github.com/ilyamk/agentbros/pull/161))

- Two more macOS 26 app replicas join the motion library for walkthroughs that leave the product: `macos-contacts` (sidebar groups, the list with initials avatars, a card, ⌘A, File ▸ Export ▸ Export vCard… and its save sheet named after My Card) and `app-store` (a product page whose offer button goes Get, waiting ring, download ring, Open). `macos-finder` now speaks Russian with macOS's own folder names, and `finderDownloadsProps` builds a Downloads holding a Telegram export folder, a Google Takeout archive, a disk image and a vCard. All draw demo data only, in English and Russian, each Russian label citing the macOS string table and key it comes from; a shared `ui/macos/menu.tsx` draws macOS 26 menus and submenus. The App Store block takes the store's real Preview screenshots and icon (`previews`, `icon`) and draws placeholders without them. ([#170](https://github.com/ilyamk/agentbros/pull/170))

- `google-takeout` and `export-site` join the motion library's replicas: Google Takeout in English and Russian, and the pages that lead to a data export on LinkedIn, X, Facebook and Fireflies, rebuilt from dated captures of 2026-12-25. Fireflies also has Settings and the page with the API key, always masked, which scrolls. A click opens the screen its target leads to, so a scripted scene follows the exact path. Demo account only. ([#178](https://github.com/ilyamk/agentbros/pull/178))

- Two macOS 26 app replicas join the motion library for walkthroughs that leave the product: `macos-settings` (Internet Accounts, an account page with its Mail, Contacts, Calendars and Notes switches, Full Disk Access, Calendars) and `apple-mail` (the main window, the Add Account sheet with its provider list, and the Google browser-sign-in alert). Both draw demo data only, in English and Russian, with every Russian label taken from the macOS string tables it names. ([#164](https://github.com/ilyamk/agentbros/pull/164))

- A Telegram Lite for macOS replica joins the motion library for walkthroughs: `telegram-lite` draws the night-theme main window with its chat list, main menu, Settings, Advanced scrolled to Export Telegram data, and the Export Your Data window with every tick as data (presets `live` and `okko`), then the export's progress and finished states. Demo data only, in English and Russian with Telegram's own strings. ([#168](https://github.com/ilyamk/agentbros/pull/168))

- `whatsapp-mac` joins the motion library's app replicas: WhatsApp for Mac 26.49.75 in dark mode, rebuilt from dated captures of 2026-12-24, in English and Russian with WhatsApp's own strings. Its script opens a chat, types, sends, shows read ticks and receives a reply. Demo people only. ([#174](https://github.com/ilyamk/agentbros/pull/174))

### CLI commands

- App captures can keep a ProRes 4444 master for later editing: `capture:app --master prores4444` writes `capture.master.mov` from the same frames as `capture.mp4` before they are deleted, into a folder under `out/` (never `public/`, which bundlers copy), and records its size and SHA-256 in `capture.json`. Walkthroughs set it with `source.master` (`prores4444` or `none`); unset, it is on for the `master-4k60` profile. Walkthrough masters go to `out/<project>/masters/<chapter>/<locale>/[<segment>/]`, the merged capture lists each segment's, and `walkthrough:package` never ships them. A 5760×3600, 60 fps master of a still screen measured about 36 MB a second (2.2 GB a minute), more with motion. ([#166](https://github.com/ilyamk/agentbros/pull/166))

- `capture:app` settles a page in 16 ms steps, so a page that opens in stages (each awaiting the one before) is ready at frame 0. It retries removing its temporary browser profile while the closing browser still writes to it, and `walkthrough:voice` cuts takes from integer samples, which ffmpeg 9.1's MP3 encoder needs for some short last frames. ([#177](https://github.com/ilyamk/agentbros/pull/177))

- Walkthroughs can record the new `macos-contacts` and `app-store` replicas, alone or as segments of a lesson across several apps, and Finder is now localized. All three get the chapter's locale unless `data.locale` is set; in a segment the menu bar shows the app's Russian name and menus while the Dock keeps the English name. Contacts' menu, ⌘A and vCard sheet are `state` actions, since the replica does not receive the desktop's menu bar or keys. The App Store page shows the store's real Telegram Lite screenshots and icon by default: a new `app-store` asset family (`public/shared/app-store/sources.json`) pins them from the store page, `pnpm assets:sync --family app-store` fetches them into a git-ignored folder, and the host page ships them beside itself and draws placeholders without them. ([#171](https://github.com/ilyamk/agentbros/pull/171))

- Walkthroughs can record the `telegram-lite` replica, alone or as a segment of a lesson across several apps: its Settings, Advanced and Export Your Data targets map to the app's own events (open Advanced, open the export window, toggle a tick, pick a format, export, close). It is localized: a Russian chapter passes its locale and the menu bar shows Telegram's Russian menus. ([#169](https://github.com/ilyamk/agentbros/pull/169))

- Walkthroughs can record the `whatsapp-mac` replica, alone or as a segment of a lesson across several apps: a click on a chat opens it, a click on send sends the draft, and `type`, `receive` and `read` are state actions. It is localized: a Russian chapter passes its locale and the menu bar shows WhatsApp's Russian menus. ([#176](https://github.com/ilyamk/agentbros/pull/176))

- Walkthroughs can record the new `macos-settings` and `apple-mail` replicas, alone or as segments of a lesson across several apps. Both are localized: a Russian chapter passes its locale to the replica unless `data.locale` is set, and in a segment the menu bar shows the app's Russian name and menus while the Dock keeps the English name. ([#165](https://github.com/ilyamk/agentbros/pull/165))

- Walkthrough lessons can move across several apps as one Mac screen recording with one voice: a chapter lists segments, each starting at a beat with its own source (gallery, web page or app replica), captured on its own page and merged onto one timeline. The render keeps one desktop, brings each app forward from its Dock icon, switches the menu bar and keeps the camera and pointer continuous. Captions can be burned in per format (landscape clean, vertical captioned) while the package still writes .srt, .vtt and .srv3, and a new app replica is a block plus one registry entry. ([#159](https://github.com/ilyamk/agentbros/pull/159))

- `walkthrough:series` makes many walkthroughs from one list: it runs only the steps that are missing or out of date, records and renders side by side in two lanes, tries a hung recording or a render that timed out again, pauses and resumes, keeps every earlier file, and can bring films to one loudness. Paid voices are only quoted until the user gives bounds.

  Walkthroughs can make a phone film for Shorts, Reels and TikTok from the same landscape capture: `style.vertical.layout: "short"` renders a headline above the app window, a card with a moving crop per phrase, captions that light word by word and an end card. `walkthrough:shots` drafts and checks the framing, one file for every locale, and a render waits until it is approved. Styles without the setting keep their look and hash.

  A chapter voiced as one take is cut into beats in its real silences. The voice's word times can run late, and a cut halfway between two words could leave the first sound of a word in the beat before, heard on its own as a stutter. `walkthrough:time` also listens for such a piece in every beat's take, old ones included, and warns where to listen. ([#179](https://github.com/ilyamk/agentbros/pull/179))

### Shared asset manifests

- The wallpaper collection gains seven macOS wallpapers from the owner's own copies: three Golden Gate views (day, dusk, night), Big Sur's road and colour layers, Monterey's black layers and the 2021 MacBook Pro wallpaper. They have no stable download link, so they are `manual` entries pinned by sha256; like the rest of Apple's wallpapers they stay local and are never tracked. ([#162](https://github.com/ilyamk/agentbros/pull/162))

### Bug fixes

- On a Mac desktop of several apps the camera no longer shows a cut piece of the menu bar: a framing shows the desktop's whole width with its menu bar or starts below it. Vertical and square no longer show the desktop as a thin band on the background: they are a crop of it at the frame's aspect that pans to what each beat acts on and to the Dock around a switch, with loupe beats framed as close-ups. ([#167](https://github.com/ilyamk/agentbros/pull/167))

- The daily model refresh survives three changes at the providers: Higgsfield's Seedance 2.5 rates are read again now that the 4K rate is joined with a comma, an empty fal usage average no longer overwrites a real one, and a newly proposed successor carries the catalogue facts the slot table requires. Seven fal schemas reviewed on 2026-12-16 are verified again, and the price shards name each source URL once. ([#153](https://github.com/ilyamk/agentbros/pull/153))

### Security fixes

- Bump transformers to 5.25.0 for GHSA-p9cj-vqc4-6qf6, and accept Pillow's GHSA-rr9w-vmjp-9cg9 in the Python audit only until a fixed Pillow is released; no worker uses the affected ImageMath module. ([#175](https://github.com/ilyamk/agentbros/pull/175))

### Contributors

- Motion library: [@ilyamk](https://github.com/ilyamk)
- CLI commands: [@ilyamk](https://github.com/ilyamk)
- Shared asset manifests: [@ilyamk](https://github.com/ilyamk)
- Bug fixes: [@ilyamk](https://github.com/ilyamk)
- Security fixes: [@ilyamk](https://github.com/ilyamk)

## 0.6.0

### Motion library

- Add three app replica blocks for screencast scenes: `macos-finder`, `codex-app` and `claude-code-app`. Each is drawn in code from dated reference screenshots, takes a frame-timed script of clicks, typing and answers, and exports a layout of its targets so a cursor or camera can land on them. ([#139](https://github.com/ilyamk/agentbros/pull/139))

- Add four blocks for showing a real product screen: `ui-stage-frame`, `ui-mac-desktop`, `device-screen-stage` and `ui-human-cursor`, a pointer that travels like a hand. Their parts (pointer path, region camera, click effects, highlights, loupe) live in `src/motion/library/screen/`. ([#142](https://github.com/ilyamk/agentbros/pull/142))

- Add 22 clean-room type-animation blocks in typography/fx (haze, glyph, physical, space, solid and break-up groups), three caption looks (haze-soft, neon-sign, ghost-ink) with condense, ignite and ghost entries, a shared font gate in typography/fit.ts, and landscape and vertical board and reel demos. ([#134](https://github.com/ilyamk/agentbros/pull/134))

### Providers and pricing

- fal:sync keeps a pinned schema when an endpoint's OpenAPI document changes only in the queue cancel route, using contract hashes in fal-verified-contracts.json; the next fal plumbing change no longer demotes every verified endpoint ([#133](https://github.com/ilyamk/agentbros/pull/133))

- Price ElevenLabs v4 and Fish Audio S3 Pro narration, the latter per thousand UTF-8 bytes, and verify the MiniMax Speech 2.8 HD schema on fal. The paid audio boundary can name a direct service other than ElevenLabs on its jobs. ([#145](https://github.com/ilyamk/agentbros/pull/145))

### CLI commands

- `capture:app` steps can name an element by a stable target (tour id, test id, role and name, words), place the pointer inside it, drag, select text, follow lines, put the product into a named state and answer requests with mocks; `--verify` reports missing or ambiguous targets without recording. `logo:find` finds a brand's vector logo with its licence and saves the SVG. ([#144](https://github.com/ilyamk/agentbros/pull/144))

- Add scripted product walkthroughs: one `walkthrough.json` is voiced, timed, captured from the real product, rendered in a chosen style and packaged with names, captions and a card (`walkthrough:*`, playbook `screen-walkthrough`). `walkthrough:drift` lists published beats whose product screens have changed. `render --profile` picks a shared quality profile. ([#151](https://github.com/ilyamk/agentbros/pull/151))

- Add narrator voices beyond ElevenLabs: `voice:register` records a person's voice with their consent, `voiceover:local --engine clone` reads in it on an Apple Silicon Mac, `voice:clone` hands it to Fish Audio, and `voice:take` makes one quoted take with Fish Audio or MiniMax. `generate:voiceover` studio requests now spend only with an explicit `--no-dry-run`. ([#148](https://github.com/ilyamk/agentbros/pull/148))

### Agent and skill definitions

- The `resource-discovery` skill finds a brand's logo with `logo:find` instead of drawing or tracing it. ([#146](https://github.com/ilyamk/agentbros/pull/146))

### Bug fixes

- Let a command pull request pass intake with the domain code its command runs: a short list of folders (app capture, speech, walkthroughs, logo search, video packages) and the registration, credit, licence and lock files that go with them. Gate, release, budget, price, job and provider code stays outside the category. `plannedPaths` marks approved places that hold no files yet. ([#140](https://github.com/ilyamk/agentbros/pull/140))

- Let a motion library pull request pass intake with the files its own gate requires: JPG preview sheets in docs/library/previews, source credits and the licence inventory, protected paths with CODEOWNERS, and the caption registration points. Other media and paths stay blocked, and protected files still need the maintainer. ([#137](https://github.com/ilyamk/agentbros/pull/137))

### Guides and documentation

- The README shows the first product walkthrough as the third premiere, with the request, the method and the paid steps behind it. ([#152](https://github.com/ilyamk/agentbros/pull/152))

### Contributors

- Motion library: [@ilyamk](https://github.com/ilyamk)
- Providers and pricing: [@ilyamk](https://github.com/ilyamk)
- CLI commands: [@ilyamk](https://github.com/ilyamk)
- Agent and skill definitions: [@ilyamk](https://github.com/ilyamk)
- Bug fixes: [@ilyamk](https://github.com/ilyamk)
- Guides and documentation: [@ilyamk](https://github.com/ilyamk)

## 0.5.0

### Breaking changes

- Keep studio costs, media and review requests visible across projects, separate reservations from spend and refresh the console layout.

  Migration: Rebuild the console with `pnpm console:build`, restart the server and reload open tabs together. Update standalone strict clients to accept the new optional fields, `step.planned` and job identifiers up to 200 characters. Existing projects and financial records need no migration. ([#120](https://github.com/ilyamk/agentbros/pull/120))

### Motion library

- Add 18 motion library blocks, editable timeline transitions and seven recipe pairs, with a local gallery and verified previews for all 534 formats. ([#118](https://github.com/ilyamk/agentbros/pull/118))

### Providers and pricing

- Partial fal catalogue refresh of 2026-12-10/11: add Nano Banana 3 Edit (google/nano-banana-3/edit, price unknown), cache the Happy Wan reference-to-video schema, refresh the ByteDance video upscaler schema, and regenerate the three affected price-matrix shards ([#117](https://github.com/ilyamk/agentbros/pull/117))

- Large local references in fal requests (over 10 MiB, or past a 10 MiB inline body) are uploaded to fal storage and sent as URLs; uploads are reused on resume and the submit timeout grows with the body ([#111](https://github.com/ilyamk/agentbros/pull/111))

### CLI commands

- generate:model --dry-run reports which fal references would be uploaded to storage and which stay inline (metadata.referenceTransport); RFC 0007 and the harness-assets guide describe fal storage uploads ([#115](https://github.com/ilyamk/agentbros/pull/115))

- pnpm music:suno: --action tempo ranks tempos whose bars hold the film's events, --action design writes suno-design.json and a paste-ready suno-prompt.md (style, exclude, lyrics within Suno's limits), --action check compares a take's audio map with the design ([#130](https://github.com/ilyamk/agentbros/pull/130))

### Audio analysis and mixing

- audio-map/suno-score.ts: choose a tempo whose bars hold the film's events, lay sections on bars, write Suno's style, exclude and lyrics fields within their limits, and check a returned take's audio map against the design ([#129](https://github.com/ilyamk/agentbros/pull/129))

### Agent and skill definitions

- New suno-scoring skill: rights by Suno plan, a seven-step method around music:suno, two generation routes (the user in Suno by default, or the official Suno MCP with consent per generation), prompt-field reference, MCP reference and a measured-take lesson; linked from the teaser-trailer playbook ([#131](https://github.com/ilyamk/agentbros/pull/131))

### Bug fixes

- Daily model refresh: a time-boxed fal historical rotation is no longer a failure; 429s pause both workers and are counted ([#116](https://github.com/ilyamk/agentbros/pull/116))

- Keep the picture moving through typography, optical treatments and transitions. Add 28 full-shot treatments, the speech ribbon caption preset and a stock-backed review of every library item. ([#124](https://github.com/ilyamk/agentbros/pull/124))

- Respect exclusions and multi-clip requests, resolve playable starters by aspect and close the eight missing benchmark links. All 26 playbooks now include editorial direction, with optional source-bound cut comparisons and offline review. ([#122](https://github.com/ilyamk/agentbros/pull/122))

- Keep Studio playback, edits and delivery checks aligned with the chosen source frames, mix and master. Preserve microphone offsets, check source handles, inspect moving captions and grade shot windows. Let playbooks reserve reading time and respond to measured beats.

  Add six light studies, nine optical treatments, Crystal Gate, a Blender iris and the Lumen study. Expand short-form editing with three accents, measured waveform bins, 38 full-picture treatments and two timed layouts. Compare 82 edits on the same interview and inspect individual techniques through the shot map and preview sheets. ([#123](https://github.com/ilyamk/agentbros/pull/123))

### Guides and documentation

- README Premieres: the OKKO product film and the Stark VFX breakdown, with previews, storyboards, what the crew did and links to the films; the placeholder posters and the number-race still are gone ([#126](https://github.com/ilyamk/agentbros/pull/126))

### Security fixes

- Allow rest.fal.ai, fal's storage upload host, in the instruction URL allow-list (RFC 0007) ([#113](https://github.com/ilyamk/agentbros/pull/113))

- Allow suno.com, help.suno.com and api.suno.com, Suno's own documentation and MCP endpoint, in the instruction URL allow-list ([#128](https://github.com/ilyamk/agentbros/pull/128))

### Contributors

- Motion library: [@ilyamk](https://github.com/ilyamk)
- Providers and pricing: [@ilyamk](https://github.com/ilyamk)
- CLI commands: [@ilyamk](https://github.com/ilyamk)
- Audio analysis and mixing: [@ilyamk](https://github.com/ilyamk)
- Agent and skill definitions: [@ilyamk](https://github.com/ilyamk)
- Bug fixes: [@ilyamk](https://github.com/ilyamk)
- Guides and documentation: [@ilyamk](https://github.com/ilyamk)
- Security fixes: [@ilyamk](https://github.com/ilyamk)

## 0.4.0

### Task playbooks

- Micro-drama series playbook (draft): a vertical drama season as a campaign of AI-video episodes with a series bible, entity cards for the cast and per-episode cliffhangers; paid jobs no longer reopen a refused attempt over a live peer, budget reconcile waits only on billing receipts, the console shows each video's cost and keeps the main chat's context, job logs redact provider keys; Higgsfield prices Happy Wan and Happy Wan Prime; dependency patch updates that pass the licence gate; the chatgpt-for-sales reference breakdown ([#106](https://github.com/ilyamk/agentbros/pull/106))

### Providers and pricing

- Higgsfield: Happy Wan and Happy Wan Prime reference-to-video, video-edit and image-to-video, which have no documentation, are indexed with schemas recorded from the provider's estimate validator; text-to-video now refuses reference media the provider would silently drop ([#108](https://github.com/ilyamk/agentbros/pull/108))

### Bug fixes

- Remotion 4.0.547: browser checks no longer fail with an installed Chromium, and exact-version licence reviews cover the new packages ([#99](https://github.com/ilyamk/agentbros/pull/99))

- Remotion 4.0.548: every remotion and @remotion/* package moves together, with exact-version licence reviews for the new packages ([#110](https://github.com/ilyamk/agentbros/pull/110))

### Contributors

- Task playbooks: [@ilyamk](https://github.com/ilyamk)
- Providers and pricing: [@ilyamk](https://github.com/ilyamk)
- Bug fixes: [@ilyamk](https://github.com/ilyamk)

## 0.3.0

### Motion library

- Reel FX: 68 word-anchored effects in eight families (camera, words and arrays behind the speaker, light, reframe, UI, data, accents) with cut transitions, subject tracking per face engine, fx:check sensors, fx:showcase renders and the reel-editor agent; the READMEs gain a Shorts editing section with a grid of real showcase frames. ([#95](https://github.com/ilyamk/agentbros/pull/95))

### Task playbooks

- Add the product-hud-story playbook (draft): animated product HUD loops, camera-flight stories, localised versions and a logo intro, with three example GIFs in the READMEs ([#75](https://github.com/ilyamk/agentbros/pull/75))

### Bug fixes

- Add the frame-driven ui-parallel-work cursor block, recorded workflow replay into its props, prepared edge pulses, a captured Canvas plate and the offline Field Atlas showcase; the film chain's script-on-music check no longer fails a beat sum that matches the track up to floating-point noise. ([#88](https://github.com/ilyamk/agentbros/pull/88))

- Film chain: the user's go-on at the critic's ask is read, bound to the judged film and measurement; sound-cues.json belongs to the sound step, so sfx:cues no longer unseals the build; a lease made stale only by another step's seal is refreshed in place with the same tools; past the active-hours limit alone, a free render and measure of a built film still finishes ([#79](https://github.com/ilyamk/agentbros/pull/79))

- Film chain: the user's feedback decisions reach the critic and fixer briefs as protected items; the critic judges only their execution and the fixer marks a conflicting action not attempted for the user ([#77](https://github.com/ilyamk/agentbros/pull/77))

- Sensors catch what the user saw first on a real product film: motion:check counts text under an opaque box and stray near-black blocks; cue sheets mark carries that film:measure judges by motion; film types give default targets for near-still share and picture and sound dips; agent-time claims cite measured active time (journal:active); tournament packets promise a reference row only when the strips have one ([#84](https://github.com/ilyamk/agentbros/pull/84))

- Every line a bespoke film reads or speaks is shown: scripts give each line a typed picture (lines-pictured, material-covers-lines, plan:check line-picture, critic lineMatch), sealed work only advises; makers and critics study the user's reference (guideReference) and plan:check warns on a pace far from it; the user's own words may go on past a critic that judged the exact artefact, and film:approve takes --adopt and --choice; ref:analyze measures a finish layer; film:pilot records an approved pilot ([#86](https://github.com/ilyamk/agentbros/pull/86))

- Refresh the fal and Higgsfield catalogues and prices of 2026-12-07 and re-trust 131 verified fal schemas after fal changed every endpoint's queue cancel response; the Seedance 2.5 schemas also add an optional return_last_frame input and last_frame output, and FLUX.2 [max] adds WebP output, both still refused by the operation snapshots ([#71](https://github.com/ilyamk/agentbros/pull/71))

- motion:check ends a hung frame or run with a TIMEOUT naming the stage, prints frame N/M, closes only the browser it started, and --output keeps the film chain's result through a refused or failed run

- Free-stock music: production-quality gates (clipping, loudness, encode, author, licence, open-upload archives), an honest not-credible shortlist that offers Pixabay, YouTube Audio Library or the user's own track, Internet Archive's uploaded MP3 over its 64 kbps copy, and Incompetech reachable again (Node's 500 ms per-address connect) ([#76](https://github.com/ilyamk/agentbros/pull/76))

### Security fixes

- Override ws and bump the Python filelock to 4.3.3 so the npm and Python audits pass, and refresh cross-spawn, terser, lucide, vitest, user-event and the Node and React types ([#94](https://github.com/ilyamk/agentbros/pull/94))

### Contributors

- Motion library: [@ilyamk](https://github.com/ilyamk)
- Task playbooks: [@ilyamk](https://github.com/ilyamk)
- Bug fixes: [@ilyamk](https://github.com/ilyamk)
- Security fixes: [@ilyamk](https://github.com/ilyamk)

## 0.2.0

### Agent and skill definitions

- Motion agents try the decisive moment first: the director names the turn's action and visible consequence and may mark its staging open with two stagings, the engineer roughs both for the user, and the critic plays the film at viewing size when it can ([#58](https://github.com/ilyamk/agentbros/pull/58))

### Tests and continuous integration

- The console projector test for journal durations and agent runs no longer fails when CI runs in the last minutes before local midnight ([#52](https://github.com/ilyamk/agentbros/pull/52))

### Generalised lessons

- Add project-local opt-in experiments for tutorial series, reading cameras and recipe proof scenes, with a same-commit blind comparison workflow.

### Bug fixes

- The instruction security scan allows the fal hosts (api.fal.ai, v3.fal.media, v3b.fal.media and fal's storage.googleapis.com examples) already present in the tracked fal operation snapshots, so refreshing a snapshot is no longer blocked ([#55](https://github.com/ilyamk/agentbros/pull/55))

- Add `pnpm camera:solve`: solve a moving plate camera (KLT tracks outside a subject matte, epipolar filter, Blender libmv with outlier rounds, metric scale from the subject's width) into an OpenCV camera.json, and `vorkCamera` to render Vork inserts through it with a keyed focus pull

- Pull requests run CI on the primary Node only, so a PR needs half the runner jobs and waits less in the queue; pushes to main and the merge queue still run both Node versions. Dependabot groups every GitHub Actions bump into one pull request ([#34](https://github.com/ilyamk/agentbros/pull/34))

- CI's checks job no longer repeats test:fast, whose files the full-suite shards already run, and the workflow contracts run as their own parallel job, so the checks job no longer sets the length of a CI run ([#38](https://github.com/ilyamk/agentbros/pull/38))

- Colour grading: colour:scopes, colour:compare (CIEDE2000 diagnosis), colour:match (editable grade.json), colour:grade (deterministic render, Resolve .cube export, tracked and matte windows), colour:shots, colour:track, colour:check (skin, levels and saturation gate) and colour:looks (twelve genre looks with skin held, mood, palette and finish, ranked by mood), colour:target (per-shot reference profiles, colour script and mood plans, checked by colour:check --target), colour:lut (licensed .cube and HaldCLUT import), the generated Looks & colour library page, a skin-aware per-shot match, the colourist agent and the colour-grading skill ([#45](https://github.com/ilyamk/agentbros/pull/45))

- Studio console: a project-level Media tab and paid model generations as content. The Media tab groups every media file of the project in albums by lineage (sources, preparation, generations, builds, not registered), read from the asset registry, job store, model preparations and renders, with each item's player, the file it was made from and an A/B compare; files under footage/ and assets/ that nothing lists appear marked not registered, and copies of a registered file appear as aliases. Its Generations album shows every job of the job store newest first (endpoint, state, the provider's error as written, reserved and settled money, quote, elapsed time, prompt, references) and plays the result once the job is published; the canvas panel shows the running jobs and the newest result with a link there. The Preparation album holds the latest model preparation (prompt, references, board samples, approval in the user's words, rights). The top bar and home card show reserved money beside spent, so a reservation never reads as $0. History folds consecutive identical successful runs (an agent re-running generate:model to resume a queued job) into one row with a count; the journal is unchanged. A project:new template that only holds generations no longer presents the template render as its current step or offers Remotion Studio. Contract: optional view.generations, view.gallery and ProjectSummary.reservedUsd.

  The large video view works like an editing table: no rounded frame or dark band, a timeline with a seconds ruler that shows the exact frame and its time to the millisecond under the pointer and seeks to it, a millisecond readout, J/K/L, frame and second stepping, and C to mark the frame. On the frame the user clicks a point (an arrow) or drags an area (a box) and writes words for each; Send to the agent posts a new `frame-note` decision on any route, and `pnpm frame:note` writes the exact frame from the file with the marks drawn on it as `pipeline/frame-notes/<id>.png` plus a JSON note, whose paths `console:wait` returns as `note` and `still`. Contract: decision kind `frame-note`, `FrameComment.marks`, `DecisionRequest.overlay`, `FrameNote`. ([#46](https://github.com/ilyamk/agentbros/pull/46))

- The console's GitHub button shows the star count again: it asks for the count once the session is ready instead of on mount, when the server refused the request and it was never retried ([#56](https://github.com/ilyamk/agentbros/pull/56))

- Studio console: a new project header (a live strip with the state, the current step, a pill that jumps to a waiting decision, spend as a proportion and the fitting action) with page-tab icons, and a new step rail (one ring per step whose motion shows its status, filling connectors, Step n of N, origin badge and legend); docs/console-steps.md records the design and proposes journal step events ([#47](https://github.com/ilyamk/agentbros/pull/47))

- A Dependabot npm bump can carry its regenerated DEPENDENCY_LICENCES.json and .md and still take the Dependabot intake route; before, the inventory CI requires pushed the PR out of that route, so no npm bump could pass both. lucide-react and lucide-static now arrive in one Dependabot PR ([#48](https://github.com/ilyamk/agentbros/pull/48))

- Fifteen frame-driven motion library blocks: continuity and reveal blocks (`ui-state-morph`, `ui-swipe-deck`, `glass-lens`, `page-turn`, an elastic `caption-word-box`), three English text entrances and production proof blocks (`ui-inspector-geometry`, `ui-accept-revision`, `ui-evidence-scroll`, `ui-variation-select`, `ui-device-handoff`, `kinetic-binary-text` and others), studied from DesignBookmark Motion, Kokonut UI and shadcn.io text effects (method only) ([#66](https://github.com/ilyamk/agentbros/pull/66))

- Add an opt-in catalogue of six frame-driven 3D shot techniques with worked examples and project-level discovery. ([#63](https://github.com/ilyamk/agentbros/pull/63))

- PR facts rebuild the patch of a modified file that GitHub lists with neither a patch nor counts (past its diff limits, as on the 153-file models refresh), so its added lines reach the leak scan, and a rebuilt patch carries its own line counts, so the models-refresh intake route accepts a bot refresh whose large files GitHub omits ([#49](https://github.com/ilyamk/agentbros/pull/49))

- Add versioned film style cards, stage guidance and paired render fixtures for Paper Signal and Physical Data. ([#67](https://github.com/ilyamk/agentbros/pull/67))

- Library previews for the blocks added in #63, #66 and #67 and a refreshed overview sheet for every category they joined, so `library:list`, the console Library page and the docs show them; the README shows the Drei study again ([#70](https://github.com/ilyamk/agentbros/pull/70))

- meshy/v7.1/text-to-3d is verified again on fal's 2026-11-20 schema, and its guard refuses texture_image_url with texture_prompt, which that schema now forbids. Slot 3d.edit uses meshy/n1/retexture as its hero and meshy/v7/retexture as a budget candidate, since fal removed fal-ai/hunyuan-3d/v3.1/smart-topology

- The release planner reads git output larger than 1 MiB: `docs/api/surface.json` outgrew execFileSync's default buffer, so `release:plan` failed with ENOBUFS and no release PR was opened ([#68](https://github.com/ilyamk/agentbros/pull/68))

- Seedance 2.5 accepts fal's schemas of 2026-11-20: 4K output is priced from the reviewed page rate on the global text-to-video and image-to-video endpoints ($0.0094 per 1,000 tokens) and 1080p now has its published rate there; any resolution without a reviewed rate stays unknown instead of falling back to the 480p/720p base rate. Drafts can be completed within 14 days. MOV output, an automatic reference task and drafts on the US endpoints are refused until the pipeline supports them. ([#54](https://github.com/ilyamk/agentbros/pull/54))

### Guides and documentation

- Document branch naming and lifetime for contributors and the owner: one <category>/<slug> branch per PR, reserved prefixes, rebasing, PR titles and branch cleanup ([#57](https://github.com/ilyamk/agentbros/pull/57))

### Contributors

- Agent and skill definitions: [@ilyamk](https://github.com/ilyamk)
- Tests and continuous integration: [@ilyamk](https://github.com/ilyamk)
- Generalised lessons: [@ilyamk](https://github.com/ilyamk)
- Bug fixes: [@ilyamk](https://github.com/ilyamk)
- Guides and documentation: [@ilyamk](https://github.com/ilyamk)

## 0.1.0

### Breaking changes

- Prepare and approve Genjutsu source segments, pinned references and marker prompts in three distinct modes; retain dated motion candidates, source-use rights and exact-result reviews through durable generation and delivery.

  Migration: Fresh Genjutsu motion-transfer, object-swap and restyle operations need an approved `model:prepare` request with `context.modelPreparation`. Existing durable jobs without that field retain their original resume contract. Record non-replica source-use rights with `film:rights --preparation`; use a new preparation ID for changed inputs or permissions.

- Remove legacy duplicate modules and dead code: scripts/generate-meme.ts (pnpm generate:meme already runs generate-image.ts --model gpt-image-2), the unused src/lib/apis barrel and Pollinations client, dead fal helpers and the unused @fal-ai/client dependency, generateSoundEffect and transcribeAndSave; src/lib/elevenlabs.ts moves to src/lib/elevenlabs/tts.ts.

  Migration: Replace pnpm exec tsx scripts/generate-meme.ts with pnpm generate:meme --prompt TEXT --output public/projects/ID/assets/memes/NAME.png --project ID --quality high. Import voiceover and forced-alignment helpers from src/lib/elevenlabs/tts.ts instead of src/lib/elevenlabs.ts.

- Remove the frozen 16-stage template-mode pipeline: `pipeline:init`, `pipeline:stage` and their MCP tools (`pipeline_init`, `pipeline_stage`), the stage state machine (`src/lib/pipeline/state.ts`), the `template` route of `pnpm next`, and the stage-only agents `character-bible`, `storyboarder`, `rhythm-editor`, `audio-mixer` and `composer` with the template-mode references. Every project.json project now goes to the timeline route (render, editorial QA, delivery), and a leftover `pipeline/pipeline-state.json` is ignored and noted in `detectedBy`; delivery and campaign final outputs always need `manualApproval`, and `qa:editorial` no longer reads stage statuses. `pipeline:check` stays as a stateless findings probe (artefact schemas, file references, charts, creative, film and music-rights findings) with no stage status or capture. `film:init` no longer writes `pipeline-state.json`; an older film's `approve` entries in it still count.

  Migration: an old template project resumes with `pnpm next --project <id>` and is delivered with `approvalMode: "manual"` and the user's `manualApproval`; its stage approvals in `pipeline-state.json` no longer count. Replace `pipeline:init` with `pnpm project:new` or `pnpm video:recipe --action materialize`, and drop `pipeline:stage` calls. A campaign `child-gates` package no longer offers template stage approvals.

- Raising a project's spend ceiling, or setting a first one above zero, needs the user's own words (`pnpm budget --ceiling-usd N --answer "..."`), recorded with when and why in `operations.json` `policyEvents`; lowering stays free, the MCP `budget` tool cannot raise it, and a null `brief.budgetUsd` no longer installs a $10 ceiling on the first paid command

  Migration: Existing stores keep their ceiling. To raise one, ask the user and pass their words with `--answer`. A project whose brief has no `budgetUsd` now needs `pnpm budget --project ID --ceiling-usd N --answer "<the user's words>"` before its first paid command. Code calling `OperationStore.configure` to raise a ceiling passes a `CeilingGrant` as the second argument.

### Motion library

- The library reel can show a captured product interaction: real before/after plates, camera stops and an optional carried control in landscape and portrait (CaptureProof), and it performs the matched ground-swap and caused-morph transitions (TransitionCut, TurnedRing) on one frame plan that also schedules the local sound accents ([#24](https://github.com/ilyamk/agentbros/pull/24))

### Task playbooks

- Playbook matching reads Chinese: every playbook has `zh` triggers, matched as character runs, and the reference, replica, remix and project modifiers understand Chinese. One extra word may stand inside a phrase; `triggers.generic` marks broad triggers that score half and never bind on their own; a trigger shared with a variant names the variant. `pnpm playbook --eval` scores matching on a labelled corpus of 221 English, Russian and Chinese requests, and the tests hold its floors (no wrong clear match)

### Providers and pricing

- Propose task-slot successors and freshness flags in daily model refresh, record local verdict acceptance evidence, and admit only verified model-refresh bot PRs for human review

- Unsplash and Pixabay join Pexels as stock adapters behind one interface (`src/lib/resources/stock/`): `pnpm resources --action search --provider auto` searches every source with a key and ranks the results for the frame (`--format`, `--zoom`), aspect, words and colour; acquisition downloads the size the frame needs, refuses a too-small file, reports Unsplash downloads and writes the usual receipt. Pixabay searches are cached 24 hours, rate-limit headers are remembered between runs, and creators reach release credits only on request (`--credit`, `--action credits`). The legacy `fetch:stock` and `fetch:pixabay` fetchers, which kept no licence record, are removed; asset-plan stock items now acquire through the same service. Set `UNSPLASH_ACCESS_KEY` (Access Key only) in `.env`.

### CLI commands

- The studio console's "Open in Remotion Studio" now starts Studio for the project in its current state on the user's click and opens it in a new tab: a bespoke film's build.json composition, or a project's format composition with exactly the render's props, updated live when opened again. New `studio:open` (`--status`, `--stop`) and console routes `GET`/`POST /api/projects/<id>/studio` and `…/studio/stop`. Studio runs under a loopback preload (127.0.0.1 only, non-loopback Host and cross-site writes refused), one per target, and stops with the console.

- pnpm harness:setup wires Codex, Cursor, Copilot, Antigravity, OpenCode, Devin, Cline, Amp, Kilo and Goose to the skills, agents and agentbros MCP server; MCP toolsets, avc_call and avc_guide

- Resolve public page/file links, import checked originals and bind exact Higgsfield URL fields without reuploading. Genjutsu can retain an entire conforming remote source through preparation, approval and result review; fresh operations recheck bytes while queued resumes keep their original URL identity and lineage. Historical requests and jobs need no new fields.

- Reference packs (RFC 0003) prepare the images, videos and audio a generation model receives instead of leaving them to hand-written prompts. `pnpm refs:plan` drafts each generated shot's reference inputs from approved entity cards and the target model's reference profile (`pnpm refs:profiles`), and checks them against that model's slots, limits and real-face policy; `pnpm entity:card --action coverage` reports which views a card still lacks. When an input is outside a model's limits, the plan proposes a reproducible derivative (trim, crop, scale, snap, frame extraction, flatten, audio trim and more) that `pnpm refs:derive` makes with a receipt, locally or through a durable paid job. `pnpm refs:pack` compiles an immutable pack with the model's own markers, a board for review, the user's rights and approval, and the exact request; `generate:model` verifies a bound pack and warns when reference fields are sent without one (`AGENTBROS_REFERENCE_PACKS=enforce` refuses them). The film chain's material step now requires planned references before approval and approved packs after it, and three new instruction benchmark tasks check that agents plan references, prefer derivatives and never type markers by hand.

- Add the studio console (RFC 0004, docs/console.md): a local page on 127.0.0.1 that shows every project live and takes the user's decisions. `pnpm next`, `film:next`, `footage:next` and `film:init` start it and add `console` and `hooks` blocks to their answers (`AGENTBROS_CONSOLE=off` starts nothing); `pnpm console [--open|--stop|--port]` starts it by hand. Pages: home, a project canvas with film, footage, replica, recipe and campaign panels, history from the new event journal (`pipeline/events.jsonl`, `AGENTBROS_EVENTS=off`), a timeline review, metrics, the motion library and settings, in English, Russian and Chinese, dark and light. Decisions (gates, choices, quotes, autonomy, budget, the final verdict, ratings with `ref:rate`, frame comments with `feedback --frame`, the recut plan's edit hash) are applied by running the owning CLI with the user's words, bound to the hashes the user saw (`--expect`), recorded in `pipeline/inbox/` and signed with a short-lived console grant. `console:control` pauses, resumes or stops a project: other commands then fail with the new error code `PAUSED`, and `job:cancel` cancels one paid job where the provider can. Agents post cards with `console:card` (MCP `avc_console_card`, read-only `avc_console_url` and `avc_console_view`) and wait with `console:wait`. Opt-in harness hooks for Claude Code and Codex (`harness:setup --hooks`: observe, guard, orient, relay, surface, wake), opt-in macOS notifications (`AGENTBROS_NOTIFY=off` holds them off), `console:snapshot` (read-only HTML, never published by the command) and an optional Claude Code status line (`harness:setup --statusline`). `pnpm review:ui` now opens the console's Timeline page; the old HTML-string review client is removed and the review services are unchanged. The session is hardened: the cookie holds a derived media-only value, no route returns the token, and agent-visible output (next-step answers, a non-terminal `pnpm console` or `review:ui`) carries a one-use pairing link instead of the token; console attribution needs a verified grant. The top bar changes autonomy and the budget ceiling (a raise shown with its command and amounts first), Stop cancels in-flight paid jobs one at a time, Settings shows and installs the hooks, History compares two versions, and metrics show wasted spend (unknown never as $0). Codex hooks match `spawn_agent` and guard `apply_patch`. Existing hook installs show as stale: re-run `pnpm harness:setup --hooks --apply`.

### Audio analysis and mixing

- Earshot now works inside the film chain instead of beside it. sfx:audition chooses each hero cue's sound from measured candidates (Earshot takes, the measured library, the synth pack) by fit and Earshot's model-free audit, writes sfx-selection.json, and sfx:cues --selection places the choices; the sound step's done check hero-sounds-selected (advisory in promo) holds the placed sound to the selection. film:measure's cut-sound-coverage measures each cue's lead from the placed sounds instead of fixed constants, and a new advisory sfx-evidence leg and critic:pack's audio-reviews.json carry saved audits of the exact bytes. sfx:map records a reference's candidate sound events by family, which the critic sees beside the placed density, and recut:plan --room-tone-span takes a chosen, checked room-tone span. Every Earshot reading stays advisory, and every step works when Earshot is not prepared.

### Agent instructions

- Agent instructions agree with their agents and tests: model-specific prompt markers live in the Higgsfield prompting guide, agent models are valid in both harnesses with a README consistency test, one AGENTS.md size rule with headroom, clearer playbook matching for typical EN/RU requests, and a one-page how-it-works guide

- Step-scoped reading: the production chain and film types split into an index plus per-step and per-type pages, playbooks gain stepRead, and playbook --id names each field once (--full for the rest), so a product promo's first step reads about half as much

### Harness and MCP integration

- Fast first-run setup for agents: SETUP.md, `./setup.sh` / `./setup.ps1` plan prerequisites by consent scope (repo, user, system) and install the approved ones, `pnpm bootstrap` applies repository steps with an optional one-second test render and writes out/setup/REPORT.md (machine limits, what works with no keys, keys by goal), and `pnpm keys` reports which service keys are set, never their values; one key registry now feeds doctor, keys and bootstrap, kept equal to .env.example by a test

- Film briefs go by reference: `film:brief` writes the brief and returns its path, a summary and a one-line `metadata.dispatch` that the orchestrator gives the subagent instead of the brief's text (`--print` still returns it), cutting the simulated product-promo run from 140k to 107k orchestrator tokens. Briefs quote the needed section of the creative teams, methods and rubric references instead of sending every agent to the whole file, and the new read-only `film:show` (also an MCP tool) prints a bounded digest of a step's inputs and outputs or one artefact, so agents no longer write scripts to look inside pipeline JSON.

- Coordinate video campaigns through five playbooks, explicit variant/catalogue plans, immutable budget allocations, shared material ownership, durable resource queues and input-bound agent decisions. Exact review packages retain child approval and strict delivery gates; local review drafts and supplied outcome metrics remain separate from approvals. No-spend campaigns forbid inherited submissions; explicit archive releases retention without deleting media.

- Make campaign orchestration distinguish waiting, bounded failures and completed work. Preserve compare-and-swap agent decision history, scoped presentation repair journals, strict scenario checks and exact pilot approvals. Add five local public-CLI flows through critique, repair and strict delivery; exclude delivery snapshots from authored shared-media discovery.

- Console project header: an Editing table button opens the timeline in a signed-in new tab, Edit myself pauses the agent with a hand-back banner, and Open in Remotion Studio starts Studio for the project instead of only copying the command

- Studio console: a banner at the top of every page asks the user to connect the agent hooks while Claude Code's or Codex's are missing or out of date; its dialog explains why the hooks matter for the console, shows each harness's status, checks again and installs or updates them (`harness:setup --hooks --apply`) on the user's click, and the banner can be hidden for good in this browser; Settings and the banner share one hooks status.

- context:budget --simulate estimates a whole run offline: the orchestrator's one conversation step by step in chain order (real next answers and film briefs rendered on a scratch project, estimated reports, user gates and command results, expected or worst rounds), where it crosses 100k and 200k tokens, its biggest contributors, and the fresh context of every subagent dispatch

- Contribution follow-ups: failing-on-base proof and novelty gates, release-PR intake route, showcase media and benchmark-bundle intake, playbook benchmark ids, deduplicated local gates that name failing tests

- Creative pools reopen: an upstream change or the user's feedback that reaches the concept teams or script writers starts a new blind round (every lane dispatched, briefs carry the user's quotes and the previous winner), a new review and a new pick, instead of leaving the chain stuck; `pnpm feedback` now routes concept to `ideas` and hook-line, words and ending-cta to `script-variants`, and asks the user after two feedback-driven reopens of one pool

- Curated contribution tasks carry task-contract fields (priority, value, requires, read, verify) and outrank scouted rows; every scout row states its source, `pnpm contrib:scout --can <caps>` drops tasks whose requirements the contributor cannot meet, the needs board features rows by source, and library rows ask for a renderable preview instead of a contributed image

- Autonomy as a project policy and a global guard for the film chain: `pnpm film:policy` grants, in the user's own words, an autonomous policy (`pipeline/policy.json`: budget bound to OperationStore, pre-answers, auto-pass steps, limits) under which film:next passes only the gates it names, each decision recorded in `pipeline/decisions.jsonl` and revocable with `pnpm film:revert`; every project, interactive too, now stops at its round, re-entry, active-hour and spend limits (`pipeline/guard.jsonl`) and presents the best kept version, raised only on the user's words

  Migration: Interactive projects answer exactly as before until a limit is reached (defaults: 30 rounds, 6 per step, 2 re-entries per step, 4 active hours); raise one with `pnpm film:policy --project ID --raise <limit>=<n> --answer "<the user's words>"`. A policy with a budget refuses OperationStore ceilings above its cap and providers outside its list.

- `pnpm feedback` turns the user's verdict on a watched film into a structured step input: each quoted item is routed by code to the step that owns its aspect, and on `--confirm` the step's open-feedback file reopens it and everything downstream through the receipt hashes; resealing with changed outputs marks the items addressed, the same objection twice asks the user

- The film guard's defaults now follow the mode: interactive projects stop at 60 rounds and 12 active hours, autonomous ones keep 30 and 4 (limits the user set still win); `film:revert` counts as a re-entry. `pnpm film:policy --spend-usd N` (on the user's words) lets an autonomous policy approve paid material: pending generated items with their bound, while every autonomously approved item's bound sums within N and the plan fits the durable budget; each approval is a `spend` decision with `amountUsd` in `pipeline/decisions.jsonl`, revocable with `film:revert`

  Migration: Policies written before this change stored every default limit, so an interactive project with such a policy keeps 30 rounds and 4 hours until its limits are revised; raise them with `pnpm film:policy --project ID --raise maxTotalRounds=60 --raise maxActiveHours=12 --answer "<the user's words>"`.

- Film chain narration step: explainer, ui-demo and ai-video films (and hybrids with them) direct the narrator after the script (`narrator-director`, `pipeline/narrator-direction.json`), get the user's yes to the voice and its spend bound before paid takes (the lease allows `generate:voiceover` spending only then, never at sound), and `pnpm narration:check` measures the takes, checks receipts and word timings and writes caption words and `pipeline/narration.json` for the beat sheet, build and sound; skippable when the script has no voice

- Every film render is kept as `out/<id>/versions/<sha256 prefix>.mp4` with an index of its steps and measure verdict, so a later render no longer loses an earlier one; `listFilmVersions` and `bestFilmVersion` rank them by measure pass, then critic total

- Template mode is frozen: `pnpm next` sends a project.json without pipeline state (recipe drafts, campaign children, project:new) to a new timeline route (render, editorial QA, delivery), while projects with pipeline-state.json keep the legacy template route, marked legacy; pipeline:init, pipeline:stage and the template-only commands move to the legacy section, and the explainer, motion-design and product-tutorial playbooks drop their template alternatives

- Add project icon and logo discovery, style profiles and verified local exports

- Bespoke film code is now linted: the animatic and build steps fail through a new `project-lint-clean` done check when `src/projects/<id>/` breaks a render rule (unseeded randomness, wall clock, CSS or library animation, native media tags), each finding a `file:line CODE: message. Fix: …` line, and `pnpm lint --project <id>` fails on the same findings. Two new render rules: `STATIC_PATH` (a bare `projects/…`, `shared/…` or `public/…` media `src` without `staticFile()`) and `CSS_BG_IMAGE` (a CSS background with `url()`). `repo:hygiene --check` now fails on media binaries outside the documented exceptions, and a test keeps every leaf agent's tools free of Task, Agent and wildcards; the root rules and motion-engineer's law are shorter now that code enforces them.

- Scout groups mechanical findings into contribution-sized rows, adds draft technique, slop threshold and curated sources, and reports per-category counts on the needs board

- ElevenLabs API references move from skills to docs/reference/elevenlabs, and overlapping skill descriptions are narrowed so agents pick one skill per request

- Step guard: with `AGENTBROS_STEP_GUARD` unset, a project with an autonomous policy or a benchmark run (a `--proxy benchmark` approval, or `AGENTBROS_INTERACTION_MODE=autonomous`) is enforced, interactive work still warns; `pnpm step:violations` (MCP `step_violations`) reports out-of-step runs by step, command and code with `clean`; `film:policy` and `film:revert` are always admitted

- Step lease: `next`, `film:next`, `film:brief` and `footage:next` write the current step's allow list and spend authority to `pipeline/session/lease.json`; every CLI and the MCP bridge check it (warn by default, `AGENTBROS_STEP_GUARD=enforce` refuses), `pnpm step:unlock --reason` is the recorded escape hatch, `film:status` reports out-of-step runs, and an optional Claude Code PreToolUse hook gives early feedback

- Triage: OpenRouter judge slots across two model families, off by default; settled budget, intake and trust gating, owner quotas; triage:local on the maintainer's Codex or Claude Code

- Add local Vork scene, render, recipe, Blender interchange, footage VFX and evaluation commands with source-bound receipts and agent guidance

- Separate complete-clip Vork qualification from short proofs, add explicit physical Cycles inserts and returned-geometry receipts, and improve bounded simulation authoring. Refine manufactured edges, seeded instance finishes and UV-bound textile shading; retain visual qualification as a separate gate.

  The full nine-case visual qualification and matched Blender comparison remain deferred; existing rendered examples carry no creative approval.

### Tests and continuous integration

- Opportunity issues from the community open with `needs-triage` and reach the public needs board only after a maintainer applies `agent-ready`; the showcases guide gains a table of who fills each page of the site

- Make releases retryable and idempotent: dispatch retry, one release at a time, tag-exists skip, metrics.json asset, open-PR-only release PR edits, showcase-media never Latest, and release notes without bots, unknown authors or empty sections

- OpenSSF Scorecard workflow and badge, CodeQL badge, signed build-provenance attestations on release source archives, and a repository security setup checklist with Best Practices evidence

- The Pages needs board drops claimed work and work in open PRs, and the site rebuilds nightly so the board and metrics stay current without a push

- Release gates are green on a fresh clone: CLIs accept later Node 26.13+/24.22+ patches with a warning, AGENTBROS_NO_DOTENV=1 keeps .env keys out of tests, spawned-process deadlines share a 30 s helper, the rhythm metadata helper tolerates a builtin _ctypes, the licence inventory and command catalogue are regenerated, and install docs add Chromium setup and HIGGSFIELD_API_KEY.

### Bug fixes

- category-gates no longer fails every Dependabot, release and models-refresh PR: without a change entry the catch-all fix and security categories (paths "**") matched every file, so a dependency bump needed a failing-on-base test. Catch-all categories now apply only when a change entry declares them. ([#22](https://github.com/ilyamk/agentbros/pull/22))

- Split autoclose closures into closed:slop and closed:process, count slop over 90 days, and limit appeals to bot closures and the appealed rule

- Collect dependency licence notices and validate inventory freshness in CI and public exports

  Collect every locked package identity, deduplicated licence texts and declared
  integration evidence in a committed JSON/Markdown inventory. Validate freshness in
  CI and regenerate after the credit ledger; strict checks retain unresolved reviews.

  Evaluate permitted SPDX AND/OR combinations without granting exceptions for ELK,
  Remotion or GSAP. Preserve public copyright attribution through exact leak-scan
  exceptions while continuing to block new addresses and credentials.

  Use the tsx CLI for inline memory and rhythm test probes so named imports work
  with the configured Node 22 runtime.

- Studio Console: accessible names include visible text on the GitHub button and version link, a long clip ID no longer widens the Timeline at 390 px, anchors and focus clear the sticky app bar, and collapsible blocks share one Disclosure component.

- Studio Console checkboxes, sliders and the document editor use the shared shadcn components, so they follow the theme in light and dark.

- Studio Console dropdowns all use the themed shadcn Select: no OS-drawn option lists, consistent width, alignment and truncation at 390 px, and no 'null' in the current-revision label.

- All repository environment variables now use the `AGENTBROS_` prefix; the old `AVC_` names (for example `AVC_MEMORY_ROOT`, `AVC_NO_SPEND`, `AVC_FAL_PRICES`) are renamed with the same suffix. No release has shipped the old names.

- preflight reports stale harness wiring, repo:hygiene checks harness links, and the playbook evaluator is a protected automation module

- Intake counts docs/api/surface.json as a generated file, like the library catalogue: a library PR that changes block props must carry the regenerated surface for CI, and intake no longer refuses it as outside the library category ([#26](https://github.com/ilyamk/agentbros/pull/26))

- PR intake accepts a rebuilt patch of a large text file when GitHub's counts come from its heuristic diff: GitHub counted uv.lock at +428/-289 where the minimal diff is +424/-285, so every PR touching uv.lock stayed uncertain. The rebuilt diff must have the same net change and no more lines than GitHub's counts ([#30](https://github.com/ilyamk/agentbros/pull/30))

- The test suite and CI pass on Linux (Ubuntu 26.04, FFmpeg 8). Fixed for Linux users: studio:open's per-project lock no longer removes another opener's lock when the file system reuses an inode; fal:quote and fal batches hand the request to generate:model on descriptor 0 instead of opening /dev/stdin, which Linux refuses for a socket; recording checks ignore AAC end padding that FFmpeg 8 decodes past the declared duration and report the WebM remux hint before an Opus start offset; motion:check counts Chromium's console echo of an uncaught exception once. Render, native-preparation and Vork process cleanup identify a process by pid and start time, not its name: Linux renames a starting Node process ("MainThread"), which let detached children escape cleanup. The stems and diarize profiles take torchaudio and torchcodec from the PyTorch CPU index, since their PyPI Linux x64 wheels are CUDA builds. CI installs the pinned Python before python:check, and category-gates installs FFmpeg and Chromium for the failing-on-base proof, which now names the head tests that fail and why; a failing category gate reports its JSON verdict. PR intake rebuilds the patch GitHub omits for a large text file such as uv.lock from the merge base and head (blobs over 1 MB), accepts it only when its line counts equal GitHub's and leak-scans it, instead of always deferring such a PR. Rhythm tests that need macOS's sandbox-exec skip elsewhere. ([#12](https://github.com/ilyamk/agentbros/pull/12))

- Rebuild local picture edits into verified MP4 masters, report readability during motion checks, and synthesise portable English and Russian narration with word timing. ([#29](https://github.com/ilyamk/agentbros/pull/29))

- motion:render prepares a composition's shared assets from its input props: a flat screen product reveal with its own screen image and a library reel built from a capture no longer fetch the studio phone model and HDRIs they never show. A reproducible capture-based library proof is in examples/workflows/product-ad/library-proof ([#23](https://github.com/ilyamk/agentbros/pull/23))

- ElevenLabs music generation works end to end: every composition-plan section is sent with lines (the API refused plans without them), the request waits up to its own 10-minute limit instead of being cut by fetch's 300 s header wait, and the film chain's music step may run generate:music once the project budget ceiling was raised in the user's words ([#13](https://github.com/ilyamk/agentbros/pull/13))

- Any Node 26.x or 24.x now runs the CLIs, MCP and contribution tools (with a warning off the CI-tested 26.13.1/24.22.3 pins); `engines` is `^26.0.0 || ^24.0.0`. The pre-push hook switches to `.nvmrc` through nvm when the shell default is another major, and prints the leak check's reason when it blocks a push.

- CLIs no longer hang after printing their result: on Node 24 and 26 (V8 13.6 and 14.6) process.exit could deadlock when platform shutdown joined a background Sparkplug or Maglev compile waiting for a garbage collection only the exiting main thread could run. The CLI helper turns off concurrent Sparkplug and Maglev before other modules load and runs one collection right before exit, which releases a compile started earlier; TurboFan stays. ([#16](https://github.com/ilyamk/agentbros/pull/16))

- Public export keeps the .claude skill and agent symlinks, passes its leak scan and treats the non-redistributable Remotion skill as an optional install

- Public release readiness: pnpm studio runs Remotion Studio under the loopback preload (127.0.0.1 only); CI installs Remotion's Chromium before the fast and full test suites; the console's review security tests ship in the public export; Blender examples carry their GPL-3.0-or-later headers; the triage judge no longer receives GitHub credentials; the licence documents clarify redistribution, Remotion thresholds, Python dependencies, the Vork bridge's licence evidence and the CC BY phone-model renders

- Release notes no longer fail on two pending change entries filed under an unknown feature category; a test now renders every pending entry, so an unknown category fails CI before it reaches main ([#14](https://github.com/ilyamk/agentbros/pull/14))

- Scope MCP plan and request files through a scopeRoot flag (audio_mix track sources, backend export assets, viz), dispatch elevenlabs-sfx assets through budgeted SFX generation, require explicit --provider pollinations with bounded downloads, refuse non-public ref:add links, add render-determinism lint rules and a CLI JSON contract test, and rename the cache override to AGENTBROS_MODEL_CACHE (AI_VIDEO_CREATOR_MODEL_CACHE still read)

- Review all 205 dependency licence findings with integrity-pinned source-distribution decisions

  Verify all 205 exact npm archives against locked SRI and retain manifests,
  licence notices, upstream evidence, conditions and source-only decisions in a
  protected ledger. Preserve original missing/UNLICENSED declarations and require
  fresh review for changed artefacts or versions.

  CI enforces the explicit repository-source scope. Binary/native/WASM and browser
  bundle redistribution remains excluded, including Remotion FFmpeg and Mediabunny
  codec obligations; operator entitlements and GSAP permitted-use terms still apply.

- Stabilise contributor checks: trust-root discovery follows only code and JSON modules, so ignored `out/qa` reports no longer fail the workflow test; the FIFO refusal test allows a cold tsx start; `contrib/AGENTS.md` regains byte headroom

- WebVTT cue identifiers no longer contain the --> timing arrow

- WebVTT cue identifiers stay free of --> for overlapping arrows and ids that start with ->

### Guides and documentation

- Agent Bros. Pictures (agentbros) replaces the old product name everywhere it is still used, including the CLA, NOTICE and commercial licence; the licensing contact moves to the hello address; the CLA lets the Licensor transfer it to a successor or a company the Licensor controls

- Add docs/architecture.md: layers, directory map, request flow, single sources of truth, invariants and extension paths for agents changing the harness; dated, linked from the root, kept current with every structural change and guarded by tests/agents-md.test.ts; a whiteboard cover of the two brothers drawing the system as a graph (prompt in docs/readme/PROMPTS.md, section H)

- Agent Bros. Pictures is source-available under the Business Source License 1.1 (BUSL-1.1) instead of AGPL-3.0-or-later with a commercial licence. The Additional Use Grant allows free production use by individuals (including films and media for their clients), organisations with no more than three Personnel together with their Affiliates, and non-profits and accredited educational or research institutions for non-commercial activities, provided the software is not offered to third parties as a hosted, managed or embedded service, API or platform, or distributed, sold or bundled in a product or service; delivering films made with it is not distribution. Everyone may use it for evaluation, testing, development and study. Other production use needs a commercial licence (COMMERCIAL-LICENSE.md). Each version converts to AGPL-3.0-or-later on the fourth anniversary of its first public release under the BSL. Python that runs inside Blender is GPL-3.0-or-later (LICENSE-GPL-3.0) and carries an SPDX header. The CLA moves to version 2.0, effective 17 November 2026, and TRADEMARKS.md sets the policy for the Agent Bros. Pictures and agentbros names and logos.

- docs/github.md records the settings applied to the public repository on 2026-11-18: no merge queue for a personal account, data-branch rules that keep GITHUB_TOKEN writes working, the allowed-actions list, the completed App split, and why GITHUB_TOKEN may not open pull requests ([#6](https://github.com/ilyamk/agentbros/pull/6))

- Translate the 19 reference breakdowns, the agent video systems survey and the chart evidence guide into English; the film's own copy stays described, not quoted

- Mark LLM triage as inactive and describe likely-slop accurately, and fix benchmark, pnpm check and macOS CI documentation drift

- The CLA and commercial licence are final, with one CLA for individuals and organisations (signed by an authorised person) and third-party work excluded from the commercial licence where its licence requires; NOTICE adds the GPL Vork Blender integration and bridge, the seven ElevenLabs skills and exact Remotion terms; the README adds a trademark and non-affiliation notice; GSAP is recorded as cleared; two images showing third-party branding are removed and legacy test fixtures use fictional products

### Showcase entries

- The Pages site is redesigned as the studio's art-deco lot: a landing page, genre pages, the motion library with rendered strips, the crew and a filterable needs board with pre-filled opportunity issues, all without external requests

### Security fixes

- github.com joins the instruction URL allowlist, so protected scripts and workers may name GitHub release downloads (the portable sherpa-onnx voice and speech models) without failing the instruction security scan ([#31](https://github.com/ilyamk/agentbros/pull/31))

- CLA.md now documents the short-form signing statement the bot accepts, and coding-agent co-author trailers (Claude Code, Codex, Copilot, Cursor) listed in contrib/agent-coauthors.json count as the submitting human's Contribution.

- CodeQL's init, analyze and upload-sarif actions move to v4.39.3 together (pinned to commit 33d7b85), and Dependabot now groups them, since a split bump leaves CodeQL on mismatched majors. ([#19](https://github.com/ilyamk/agentbros/pull/19))

- Launch-ready contribution automation: a tier-3 override for the maintainer (no protected-path block, never autoclosed, can `/unclaim`), a Dependabot intake route, CLA signatures by the `CLA.md` statement bound to the current `CLA.md` blob with refusals answered on the PR, releases triggered by the push to `main`, separate reviewer-gated `release` and unattended `automation` environments, a seven-day reminder before closing unapproved protected-path changes, early comment filters and per-source concurrency keys, job timeouts, read-only job tokens for App-token pushes, rebase-and-retry for bot pushes to `main` and a nightly whole-tree leak scan.

- The motion library reel's new scene modules (CaptureProof, TransitionCut, TurnedRing, transition-cut-plan) are protected paths with a code owner before they land, since privileged automation imports them through the library

- Unattended bot workflows mint their token from a separate automation App (falling back to the release App until it is configured) and commit as the minting App, so the release key can live only in the reviewer-gated `release` environment; contributors set up with `pnpm bootstrap --apply`, which installs the Chromium the vision tests need

### Contributors

- Motion library: [@ilyamk](https://github.com/ilyamk)
- Task playbooks: [@ilyamk](https://github.com/ilyamk)
- Providers and pricing: [@ilyamk](https://github.com/ilyamk)
- CLI commands: [@ilyamk](https://github.com/ilyamk)
- Audio analysis and mixing: [@ilyamk](https://github.com/ilyamk)
- Agent instructions: [@ilyamk](https://github.com/ilyamk)
- Harness and MCP integration: [@ilyamk](https://github.com/ilyamk)
- Tests and continuous integration: [@ilyamk](https://github.com/ilyamk)
- Bug fixes: [@ilyamk](https://github.com/ilyamk)
- Guides and documentation: [@ilyamk](https://github.com/ilyamk)
- Showcase entries: [@ilyamk](https://github.com/ilyamk)
- Security fixes: [@ilyamk](https://github.com/ilyamk)
