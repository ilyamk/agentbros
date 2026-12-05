# Reel FX effects catalogue

> **Generated file.** Rendered from the library catalogue (`overlay` metadata) and `src/lib/fx/cut-transitions.ts` by `pnpm fx:grammar --write-doc`. Check one block with `pnpm library:list --id <id>`; filter with `--reel`, `--family` and `--beat`; watch it on stock footage with `pnpm fx:showcase --block <id>`.

Columns: **Layers** `camera` (moves the picture), `behind-subject` (between the picture and the matted subject), `below-captions`, `above-captions`. **Class** `major` (one at a time), `accent`, `camera`, `finish`, `cut`. **Needs** `subject` (face track and matte) or an interface source (`dated-replica`, `real-capture`).

## A. Camera

| Block | What it does | Layers | Class | Beats | Levels | Needs | Preview |
|---|---|---|---|---|---|---|---|
| `cam-dutch-tilt` | The frame snaps to a 4–8° roll on the beat, holds the unease and eases level again, zoomed on every frame just enough that no edge shows. For a contrast, a negation or an uneasy aside; one per few seconds at intensity 4–5. | camera | camera | contrast, negation, emotion | 3–5 | — | [sheet](../../../../docs/library/previews/cam-dutch-tilt.jpg) |
| `cam-headline-box` | The whole picture settles into a rounded card in the lower part of the frame on a flat ground colour, keeping the frame's shape (scaled, never squashed), with a gentle zoom on the face inside; the band above it holds `cam-headline-box-title`. For a hook or the one rule of a reel. | camera | camera | hook, reveal, claim | 3–5 | — | [sheet](../../../../docs/library/previews/cam-headline-box.jpg) |
| `cam-headline-box-title` | A fitted condensed headline ("THE ONE RULE") rises line by line from its baseline mask into the band above the card of `cam-headline-box`, and an accent bar draws under it. Dark ink on the default light ground; on footage alone set ink light and shadow. | above-captions | major | hook, reveal, claim | 3–5 | — | [sheet](../../../../docs/library/previews/cam-headline-box-title.jpg) |
| `cam-locked-on` | The camera eases onto the speaker's face (1.15–1.3, zoom origin on the face so it grows in place) and settles with one small give, the moment `cam-locked-on-brackets` closes four thin corner brackets around it. For introducing oneself, a reveal or the stressed claim; place both on the same word. | camera | camera | reveal, hook, claim | 2–5 | — | [sheet](../../../../docs/library/previews/cam-locked-on.jpg) |
| `cam-locked-on-brackets` | Four thin accent corner brackets close in around the face from wide and pinch once as they lock, with a click; only the corners are drawn, outside the face's oval, so eyes and mouth stay clear. The front half of `cam-locked-on`; set faceWidth to the speaker's face and zoom to the camera's scale. | above-captions | accent | reveal, hook, claim | 2–5 | subject | [sheet](../../../../docs/library/previews/cam-locked-on-brackets.jpg) |
| `cam-punch` | The picture zooms in on the speaker's face in a few frames, overshoots once, holds and eases back. Reels' basic emphasis: put it on the charged word (align hero-cue), 1.15–1.25 at intensity 3, never two at once. | camera | camera | claim, punchline, number, question, emotion | 2–5 | — | [sheet](../../../../docs/library/previews/cam-punch.jpg) |
| `cam-rabbit-hole` | The camera accelerates toward the face, rolls a few degrees (always zoomed enough to hide the edges) and darkens and blurs into the cut, a fall into the story; `cam-rabbit-hole-tunnel` adds frame outlines receding behind the speaker. For a transition into a story or a reveal, at intensity 4–5; end it on a cut. | camera | camera | transition, story-turn, reveal | 4–5 | — | [sheet](../../../../docs/library/previews/cam-rabbit-hole.jpg) |
| `cam-rabbit-hole-tunnel` | Frame-shaped outlines recede toward the face behind the speaker, faster and faster, under a closing vignette, while the speaker stays bright in front. The behind half of `cam-rabbit-hole`; same span, same fallFrames. | behind-subject | accent | transition, story-turn, reveal | 4–5 | subject | [sheet](../../../../docs/library/previews/cam-rabbit-hole-tunnel.jpg) |
| `cam-shoulder-zoom` | The camera pushes toward the speaker's shoulder on the card's side (zoom origin on that shoulder), so the face slides to the other side and leaves room for a card over the shoulder. Anchor it on shoulder-right with side right (or left with left) and put a type-lower-third or stamp on the same shoulder; for an example, a list item or a number. | camera | camera | list-item, number, proof, explanation | 2–5 | — | [sheet](../../../../docs/library/previews/cam-shoulder-zoom.jpg) |
| `cam-slow-push` | A barely visible push from 1.0 to about 1.1 over several seconds, so a long explanation never sits dead. Use under explanation beats instead of stacking effects; nothing on top fights it. | camera | camera | emotion, explanation | 3–5 | — | [sheet](../../../../docs/library/previews/cam-slow-push.jpg) |
| `camera-shake` | A seeded handheld kick that decays in a third of a second, with just enough zoom to hide the frame's edges. Pair it with a stamp or impact word at intensity 4–5; it carries an impact sound. | camera | camera | punchline, hook, reveal | 4–5 | — | [sheet](../../../../docs/library/previews/camera-shake.jpg) |

## B. Words behind the subject

| Block | What it does | Layers | Class | Beats | Levels | Needs | Preview |
|---|---|---|---|---|---|---|---|
| `behind-pop-word` | One condensed word pops in above the shoulders and the speaker's head covers its lower letters, so it reads as part of the room. The Reels punchline device: one word, the payoff, at most once or twice a reel. Needs the subject track (a matte); never on a face-free shot. | behind-subject, above-captions | major | hook, punchline, claim, brand | 3–5 | subject | [sheet](../../../../docs/library/previews/behind-pop-word.jpg) |

## D. Light and grade

| Block | What it does | Layers | Class | Beats | Levels | Needs | Preview |
|---|---|---|---|---|---|---|---|
| `fx-dot-reveal` | A halftone dot screen blooms out of the speaker to the frame's edges (tiny dots near the face, near-solid print towards the corners), holds a beat and resolves away from the face outward into the clean picture. For a reveal or a hook in a print or editorial look; the face stays readable throughout. | below-captions, above-captions | major | reveal, hook, transition | 3–5 | — | [sheet](../../../../docs/library/previews/fx-dot-reveal.jpg) |
| `fx-film-timeline` | A dark film strip with sprocket holes slides into the bottom third; a red playhead with a running timecode sweeps over a row of illustrative frames (tinted blocks, not real footage), lighting the frame under it with a tick each. For an example, a "here's the edit" moment or a transition between parts of a story; it hides the captions while it shows. | below-captions, above-captions | major | transition, story-turn, product-demo, explanation | 2–5 | — | [sheet](../../../../docs/library/previews/fx-film-timeline.jpg) |
| `fx-grade-swipe` | A thin bright seam with a slider knob sweeps across the speaker's picture; the side it has passed is graded (bw, moody, warm, cool or pop) and the other stays as shot, with small BEFORE and AFTER pills at the top. It rests mid-frame for the comparison, then the grade fades back. For a before/after or a comparison said over one shot. | below-captions | major | before-after, comparison, contrast | 2–5 | — | [sheet](../../../../docs/library/previews/fx-grade-swipe.jpg) |
| `fx-mood-grade` | The speaker's own picture is regraded for a beat: moody (darker, flatter colour), bw (silver print), warm, cool or pop, eased in over a few frames, held and eased out; captions stay ungraded. Skin-safe looks (no hue shift that turns skin green or magenta). Use on a contrast or a before/after said in one take, at most one at a time. | camera | camera | contrast, before-after, story-turn, emotion | 2–5 | — | [sheet](../../../../docs/library/previews/fx-mood-grade.jpg) |
| `fx-spotlight` | The frame around the speaker dims and loses colour while a soft warm pool opens on their face under a faint shaft of light, with an optional burst of seeded glitter specks around the pool on the hit (`glitter`). The face itself is never darkened. For a reveal, a hook or the moment the speaker becomes the point. | below-captions | major | reveal, hook, emotion, punchline | 2–5 | — | [sheet](../../../../docs/library/previews/fx-spotlight.jpg) |

## G. Lists and data (real sources)

| Block | What it does | Layers | Class | Beats | Levels | Needs | Preview |
|---|---|---|---|---|---|---|---|
| `ui-check-list` | A card of rows (title and grey subline) settles in about 0.25 s; each row's circle fills with a clock wipe in about 0.15 s and draws a white tick, rows about 0.37 then 0.3 s apart (11 then 9 f), linear. `pending: "spinner"` turns a ring until the fill, `arrival: "append"` adds each row just before it ticks and the list scrolls so the newest stays in view, `leaveOpen` keeps the last rows unchecked. Transparent ground available. Use for benefits, steps done and 'it handled all of it' proof. | above-captions, below-captions | major | list, list-item | 1–5 | — | [sheet](../../../../docs/library/previews/ui-check-list.jpg) |

## H. Accents, hooks and finishes

| Block | What it does | Layers | Class | Beats | Levels | Needs | Preview |
|---|---|---|---|---|---|---|---|
| `end-card-loop` | A dark card with a large call to action and a quieter second line rises in; under it an accent chip's arrow keeps nudging, so the held last frame still lives and the loop back to frame 0 is clean. It never fades out. Use for the closing CTA of a reel. | above-captions, below-captions | finish | cta, loop | 1–5 | — | [sheet](../../../../docs/library/previews/end-card-loop.jpg) |
| `hook-text` | One to three short upper-case lines, each on its own tight light box (or bare with a heavy shadow), one line in the accent. The first line is already on screen at frame 0, so the reel's first frame reads as its thumbnail; the others pop in 4 frames apart. Use for the hook of a reel in its first 3 seconds; one per reel. | above-captions, below-captions | major | hook | 1–5 | — | [sheet](../../../../docs/library/previews/hook-text.jpg) |
| `stamp` | One or two words in a tilted red double frame, thrown in from twice the size and landing with a short shudder and an impact. Use on a spoken negation, a myth or a verdict ("no", "myth", "done"); beside or below the face, never on it. | above-captions, below-captions | accent | negation | 3–5 | — | [sheet](../../../../docs/library/previews/stamp.jpg) |
| `type-lower-third` | A speaker's name and role (optional company and logo) over footage, transparent elsewhere, inside the format's safe area: `bar` (accent bar and solid plate wiping out), `outline` (hairline frame, no fill) or `editorial` (accent rule, serif name, tracked caps role); enters on `inAt`, dead still, leaves on `outAt`. Latin and Cyrillic. Over footage set `ground: "transparent"` (the default paints a stand-in for the preview); in vertical, `anchor: "top"` or `lift` clears the caption band. For interviews, case studies, podcasts and event soundbites. | above-captions, below-captions | accent | quote, disclosure, brand | 1–5 | — | [sheet](../../../../docs/library/previews/type-lower-third.jpg) |

## Cut presentations

Placed by a plan's `transitions` on an existing cut between two picture clips.

| Block | Length |
|---|---|
| `whip-pan` | 6–16 frames, centred on the cut |
| `zoom-through` | 8–30 frames, centred on the cut |
| `light-burn` | 8–20 frames, centred on the cut |

## Planned

Named by the grammar, not in the library yet: `acc-logo-link`, `acc-pause-point`, `acc-scribble`, `acc-sticker-pop`, `acc-tape-label`, `acc-uninstall`, `behind-carousel`, `behind-crayon-write`, `behind-fan-build`, `behind-headline-wall`, `behind-huge-strike`, `behind-led-sign`, `behind-lineup`, `behind-noise-wall`, `behind-orbit`, `behind-pastel-word`, `behind-phone-fan`, `behind-profile-wall`, `behind-red-collage`, `behind-shortcut-rain`, `behind-the-bill`, `data-countdown-flip`, `data-glass-graph`, `data-select-resize`, `data-stat-odometer`, `data-wave-trim`, `re-broll-split`, `re-card-drop`, `re-cover-star`, `re-halftone-paper`, `re-place-in-grid`, `re-reel-frame`, `re-split-headline`, `ui-check-pills`, `ui-follow-tap`, `ui-ig-comment`, `ui-imessage`, `ui-ios-toggles`, `ui-ios-widgets`, `ui-tier-list`.
