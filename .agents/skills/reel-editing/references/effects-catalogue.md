# Reel FX effects catalogue

> **Generated file (seed).** This page will be generated from `src/lib/fx/grammar.ts` and the library catalogue (`overlay` metadata) by the planned `fx:plan --write-doc` and replaced whole. Until then it is hand-written from the Reel FX plan. Check what exists with `pnpm library:list --id <id>`.

Columns: **Layer** `camera` (transform of the clip picture), `behind-subject` (between the picture and the matted subject), `below-captions`, `above-captions`, `reflow` (re-lays the frame), `cut` (a presentation on an existing cut). **Class** `major` (at most one at a time), `accent`, `camera`, `finish`, `cut`. **P** is the planned phase. **Exists** is the library block it builds on today.

## Camera and time

| Planned block | Trigger | Length | Layer | Class | Exists today | P |
|---|---|---|---|---|---|---|
| `cam-punch` | stress, punchline, number | 0.3–1.5 s | camera | camera | `snap-zoom` | P0 |
| `cam-slow-push` | serious point, "the secret", conclusion | 2–5 s, ≤ 1.3× | camera | camera | `camera-breath` | P0 |
| `camera-shake` | "boom", stop, a hit | 0.2–0.4 s | camera | camera | shake prop only | P0 |
| `face-lock-brackets` | "look", introducing oneself | 1–2 s | camera + front | accent | — | P1 |
| `freeze-callout` | "this moment", "stop" | 1–2 s | above-captions | accent | `kinetic-line-draw` | P1 |
| `speed-ramp-clip` | action, B-roll, only on clips without speech | 0.5–1.5 s | camera | camera | `speed-ramp` | P2 |
| `letterbox` | dramatic moment | 2–4 s | above-captions | finish | — | P2 |
| `rabbit-hole`, `dutch-tilt` | "deeper", a turn of thought | 0.5–3 s | camera | camera | — | P3 |

## Behind the speaker (needs a face and a matte)

| Planned block | Trigger | Layer | Class | Exists today | P |
|---|---|---|---|---|---|
| `behind-pop-word` | brand, main claim, punchline | behind-subject | major | `subject-occlusion` (films), `word-backdrop` | P0 |
| `behind-word-strike` | "no", "forget", a myth | behind-subject | accent | — | P1 |
| `card-orbit`, `card-fan` | "my reels", portfolio, "hundreds of examples" | behind-subject / front by depth | major | `orbit-ring` | P1 |
| `led-sign`, `headline-stack` | a name or slogan; "everyone writes about this" (real headlines only) | behind-subject | major | — | P2 |
| `halftone-paper-subject`, `red-collage` | the breather; a manifesto | reflow | major | `halftone-image`, `paper-fibre`, `paper-collage-assemble` | P2 |

## Light, colour, texture

| Planned block | Trigger | Class | Exists today | P |
|---|---|---|---|---|
| `spotlight-subject` | a reveal, "the secret" | major | `spotlight-studio`, `light-rays` (backgrounds) | P1 |
| `silhouette-flash` | a hit, a change of world | accent | `grade-step-flash` | P1 |
| `grade-step-fx` | change of tone, flashback | finish | `grade-step-flash` | P1 |
| film, grain, VHS overlays | retro, glitch accent | finish | `film-finish`, `crt-tape`, `film-damage`, `chroma-edge` | P1 |
| `dot-reveal` | an opening, "magic" | accent | `dot-field`, `pixel-resolve` | P2 |

## Reflow

| Planned block | Trigger | Class | Exists today | P |
|---|---|---|---|---|
| `reflow-card-top` | what the product does; a screenshot; proof | major | — (captions go below the card) | P0 |
| `broll-split` | illustrating a word | major | `media:broll` (full frame only) | P1 |
| `split-screen` | comparison, reaction | major | `quad-split` | P2 |
| `reel-frame`, `place-in-grid` | "this is what a reel looks like", "my profile" (dated replica only) | major | — | P3 |

## Lists, numbers, data

| Planned block | Trigger | Class | Exists today | P |
|---|---|---|---|---|
| `ui-check-list` | enumeration; a tick on each item's word (`ticks` → `tickFrames`; anchor → `centerX`/`centerY`; `textScale` 1.5–1.8 on a phone) | major | `ui-settings-toggle` | landed |
| `stat-odometer-card` | a number, growth, "2×" (with `source`) | major | `hero-stat-odometer`, `type-odometer-stat`, `line-chart-glow-draw` | P1 |
| `select-resize` | "twice as much" | accent | `ui-annotate`, `ui-cursor-click` | P2 |
| `countdown-flip` | "3 steps" | major | — | P2 |
| `tier-list` | ranking | major | — | P3 |

## Accents, stickers, CTA

| Planned block | Trigger | Class | Exists today | P |
|---|---|---|---|---|
| `stamp` | "no", "don't", "myth" | accent | `type-impact-slam` | landed |
| `hook-text` | 0–3 s; its first line is on frame 0 | major | `scene-hook-title`, `type-hero-word` | landed |
| `end-card-loop` | the last 2 s; never fades | finish | `scene-end-card` | landed |
| `tape-label` | a quote, a thesis | accent | — | P1 |
| `scribble-around` | "look here", emotion | accent | `kinetic-line-draw` | P1 |
| `sticker-pop` | a reaction (licensed sticker sets) | accent | — | P1 |
| `logo-link` | two spoken brands (trademark flag) | major | `icon-visual` | P1 |
| `follow-tap`, `comment-type`, `notification-stack` | CTA "follow", "comment the word…" (dated replica) | major | — | P1 |
| `glitch-endcard` | "delete", a breaking point | accent | `chroma-edge`, `crt-tape` | P2 |

## Transitions at cuts

| Presentation | When | Sound | Exists today | P |
|---|---|---|---|---|
| hard cut on the first syllable | default | none | yes | — |
| punch 1.1–1.2× over a jump cut | every second cut in a talking head | none | `recut:plan --punch-in` | — |
| `whip-pan` | change of topic or world | whoosh peaking mid-move | `whip-pan` (films) | P1 |
| `zoom-through` | "inside", towards a detail | whoosh + sub | `zoom-through` (films) | P1 |
| `cut-flash`, `light-burn-cut` | a hit, a new section | hit + shutter | `light-burn`, `grade-step-flash` | P1 |
| `match-cut` | one object in two worlds | none / impact | `match-cut` | P2 |
| `torn-paper-wipe` | change of world | paper rip | — | P2 |

A transition at a cut keeps the audio as a hard cut; it is applied after reframing (`reframe-visual` refuses clips that carry a transition).
