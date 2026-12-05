# Reel FX block recipe

Last updated: 2026-12-05

How one Reel FX block is built, tested and shown, so a family of them can be built in parallel. The chain they plug into is [Reel FX](reel-fx.md); the library's general rules are [src/motion/library/AGENTS.md](../src/motion/library/AGENTS.md). Read both first.

## Where a block lives

| Family | Folder for block files | Registration file |
|---|---|---|
| A camera | `src/motion/library/reel/camera/` | `src/motion/library/reel/camera.ts` |
| B behind-words | `src/motion/library/reel/behind-words/` | `src/motion/library/reel/behind-words.ts` |
| C behind-arrays | `src/motion/library/reel/behind-arrays/` | `src/motion/library/reel/behind-arrays.ts` |
| D light | `src/motion/library/reel/light/` | `src/motion/library/reel/light.ts` |
| E reframe | `src/motion/library/reel/reframe/` | `src/motion/library/reel/reframe.ts` |
| F ui | `src/motion/library/reel/ui/` | `src/motion/library/reel/ui.ts` |
| G data | `src/motion/library/reel/data/` | `src/motion/library/reel/data.ts` |
| H accents | `src/motion/library/reel/accents/` | `src/motion/library/reel/accents.ts` |

- A family touches only its folder, its registration file, its test `tests/reel-<family>.test.ts` and its `MANIFEST.json`.
- The registration file imports block files and shared helpers (`../../timing`, `../../text`, `../types`, `src/motion/fx-camera.ts`, `src/lib/fonts-cyrillic`). It never imports a category `index.ts`, which imports it back, and never three.js: `overlay-registry.ts` loads every family in node.
- `category` is the library category the block belongs to (`camera`, `typography`, `effects`, `scenes`, `ui`, `data`, `transitions`, `backgrounds`). The category index already adds the family's blocks through `reelItemsIn`.
- Generated and shared files are the integrator's: `docs/library/catalogue.json`, preview category sheets, `contrib/protected.json`, `.github/CODEOWNERS`, `credits/`, the skill references, `src/lib/fx/grammar.ts`. Family H alone also edits `src/lib/fx/cut-transitions.ts` and `src/components/TimelineCutPresentation.tsx` for its cut presentations.

## Anatomy

Model a front block on `typography/Stamp.tsx`, a behind block on `typography/BehindPopWord.tsx`, a camera move on `camera/ReelCamera.tsx`.

1. **Schema.** A zod object with defaults that look good alone: English sample text, `anchorX`/`anchorY` in output pixels when it is placed, timing props in frames (`inFrames`, `holdFrames`, `exitFrames`), and `ground` (a paper colour for the preview; an overlay sets `"transparent"`).
2. **State.** An exported pure `xState(frame, props)` that returns numbers (scale, opacity, offsets, progress). The component only draws it. No hooks besides `useCurrentFrame` and `useVideoConfig`; randomness only through `random(seed)`.
3. **Frames.** `xFrames(props)` for `durationInFrames` and `durationForProps`.
4. **Cues.** `xCues(props)`: the frame of each event the eye feels, with `kind`, `weight` (one `hero` at most) and `sfx` (`impact`, `whoosh`, `pop`, `click`, `tick`, `riser`, `glass`, `chime`, `sub-drop`). The compiler puts the hero cue on the word, and sound peaks there.
5. **Box.** `xBox(props)`: the box the block occupies at rest on 1080×1920, as shares of the frame, for the face, caption and safe-zone checks. Register it as `overlayBox`, and its default as `overlay.box`.
6. **Overlay metadata.**
   - `layers` (preferred first) and `class` (`camera`, `major`, `accent`, `finish`);
   - `anchorProps`, `needsSubject` (behind layers), `yieldCaptions` (a card on the caption band), `ticks` (a prop that takes tick frames), `ui` (`dated-replica` for another product's interface);
   - for navigation: `family`, `beats` (from `BeatKindSchema`), `intensity` `[min, max]`, `pairsWith`, `avoidWith`;
   - `showcase`: English `props`, `atSec`, `durationSec` and `anchor` for `fx:showcase`.
7. **Camera blocks.** No component of their own beyond a preview: `cameraAt(frame, props, {fps, durationInFrames, seed})` returns a `CameraState` (`scale`, `x`, `y`, `rotate`, `blur`, `filter`, `inset`, `freeze`). The timeline composes every active camera (`combineCameras`): scales multiply, filters chain, the smallest inset wins, the earliest freeze wins. Keep the peak scale at or under 1.8 so it stays under 2× over the recut's 1.1 punch-in.
8. **Text.** Fonts with Cyrillic (`cyrillicCondensedFont`, `primaryFont`); size from the fitting helpers (`useFittedFontSize`), never a fixed size.
9. **Credit.** `inspiredBy` names the idea's source; for the claude-reel-effects family say "idea only, no code". Never copy its code, assets, names of its files or its exact numbers (PolyForm Shield). Write the integrator's `credits/<id>.json` entry into `MANIFEST.json`.
10. **Interfaces of other products** (family F) are replicas of the dated screenshots in `public/projects/fx-showcase/assets/reference-ui/reel-ui/` (git-ignored; see its `meta.json`): measured colours, sizes and radii, checked side by side at full size ([real-ui](real-ui.md)). Generic blocks stay unbranded. A brand's mark (`acc-logo-link`) uses invented brands in defaults and demos.

## Test

`tests/reel-<family>.test.ts`, node only (import the block file, not a category index). For every block:

- defaults parse, and `durationForProps(defaults)` equals `durationInFrames`;
- the first and last frame's state (an entrance starts invisible or off; a finish block does not fade at its end);
- the hero cue sits on the impact frame of the state;
- the box at rest lies inside the frame and outside the platform interface (`FX_IN_UI_ZONE`);
- determinism: two calls of the state and of `cameraAt` give the same values;
- camera blocks: `combineCameras` of the block's peak with a 1.1 punch-in stays under 2;
- `overlay.family`, `beats` and `intensity` are set (`tests/fx-grammar.test.ts` also checks it after integration).

## Look at it

```bash
pnpm -s library:preview --id <id>          # docs/library/previews/<id>.jpg: early, middle and late frames
pnpm -s fx:showcase --block <id>           # out/showcase/<id>.mp4 and <id>.jpg on the vertical stock clip
pnpm exec tsx --test tests/reel-<family>.test.ts
pnpm exec tsc --noEmit -p .
```

`fx:showcase` needs the git-ignored project `public/projects/fx-showcase` (made once by `pnpm fx:showcase --setup --source reeldemo-recut`). In a worktree, link it from the main checkout: `ln -s <main>/public/projects/fx-showcase public/projects/fx-showcase`. On Node 26 the renderer runs with `--bundle-cache=false`, which `fx:showcase` already passes.

Open the jpg yourself and fix until it meets the bar:

- the text reads on a 1080×1920 frame shown at half size;
- nothing covers the face, apart from a behind layer that the matte puts behind the head;
- the matte edge shows no halo; a behind word is cut by the head and shoulders, not by a rectangle;
- motion uses a named curve from `intentCurves` that fits its feeling; no flicker, no jump between frames;
- the block reads in its first 6 frames and holds its result long enough to read;
- colours sit on the footage: no pure white boxes, shadows soft, accents from the block's props.

## Report

Write `src/motion/library/reel/<family>/MANIFEST.json`:

```json
{
  "family": "light",
  "blocks": [{ "id": "fx-spotlight", "files": ["src/motion/library/reel/light/Spotlight.tsx"], "credit": { "inspiredBy": "…" } }],
  "tests": ["tests/reel-light.test.ts"],
  "previews": ["docs/library/previews/fx-spotlight.jpg"],
  "showcase": ["out/showcase/fx-spotlight.jpg"],
  "weaknesses": ["…"]
}
```

Then stop: the integrator merges the branch, regenerates the catalogue, previews, credits, protection and grammar, and runs the critics.
