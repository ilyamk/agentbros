# Directing and checking a cut

Last updated: 2026-12-13

For shader plates, physical glass and a five-shot example, see [Optical Lab](optical-lab.md).

## Start with one decision

Write down what the viewer should notice and which source proves it. Screen the simplest cut at delivery size. Spend movement on the moment that changes what the viewer understands. Keep the clean cut for comparison.

```bash
pnpm playbook --match "A title sequence in which a copper ring catches the light"
pnpm playbook --id motion-design --format landscape
pnpm video:recipe --action preview --input examples/studio-craft/iris.json
pnpm video:recipe --action materialize --input examples/studio-craft/iris.json
pnpm next --project study-iris
```

Materialisation creates a new draft. Each [study](../examples/studio-craft) is a silent 12-second edit at 30 fps. The five shots remain editable. These are abstract timing examples, without product claims or live action.

| Recipe file | Editorial idea | Review at speed |
| --- | --- | --- |
| `iris.json` | A copper detail resolves into the whole instrument | Specular edges and the last readable title |
| `silk.json` | Fold, reversal and release on an eight-bar grid | Direction at the shortest cut |
| `relief.json` | Move from terrain to a single contour and back | Fine lines at phone size |
| `prism.json` | A glass outline disperses and returns | Continuity of the curve |
| `resonance.json` | A cloud becomes a ribbon | Particle density and the quietest frame |
| `tide.json` | Change the scale of the wake | Silhouette at the lateral edges |

`scene.light-form` takes `form`, `ground`, `ink` and `glint`. Use `align` for the long axis, `scale` for framing and integer `turns` for direction and speed. `aperture` controls depth fall-off on filaments and particles. `seed` fixes particle identity. Its period follows the shot. For a neutral study use `pnpm library:preview --id light-form-iris --motion`.

## Plan critical beats

For a bound project, use `pnpm playbook --project <id> --direction plan --input brief.json`. This [brief](../src/types/playbook-plan.ts) assumes an existing landscape motion-design project with a local approved sketch. Replace the source and intent with actual evidence.

```json
{
  "platform": "youtube",
  "format": "landscape",
  "objective": "Recognise the ring after the macro shot",
  "exclusions": ["No added wordmark"],
  "motif": "One grazing highlight",
  "art": {
    "palette": { "background": "#100e0e", "text": "#fff0c8", "accent": "#ca8152" },
    "typography": "One centred sans serif title",
    "lens": "100 mm macro",
    "light": "Long warm strip at camera left",
    "material": "Machined copper",
    "motion": "restrained",
    "sound": "material",
    "avoid": ["film-finish"]
  },
  "beats": [
    {
      "id": "turn",
      "start": 0, "end": 120, "hold": 18,
      "source": "assets/ring-sketch.png",
      "claim": "The outline resolves into a ring",
      "focus": "Inside edge of the aperture",
      "sound": "One muted contact at the apex",
      "fallback": "Hold a clean still of the ring",
      "shot": {
        "family": "geometry", "size": "macro", "subject": "Copper ring",
        "entry": [0.42, 0.5], "exit": [0.5, 0.5], "shape": "circle"
      }
    }
  ]
}
```

- Run `pnpm playbook --project <id> --direction show`. Read `craft.shots` for compatible tools, rejected options, the fallback, frame numbers and inspection instructions. `next` surfaces the pending decision. A Light Form option includes a versioned `template` ready for a recipe beat. Set `selfContained` for a full-frame plate. A standalone plate cannot be assumed to be a transparent overlay.
- Copy `art` into `editorial.art` in a recipe. The palette drives project colours. Silent art rejects a soundtrack. Descriptive notes direct the operator. Use exact library IDs in `avoid` for machine filtering. An explicit template has its own colours. Check their contrast and adjust them before rendering.
- Use normalised screen coordinates for entry and exit. Compare `inMotion` and `outMotion` over equal intervals. Adjacent beats can suggest a cut on action, shape match or anchored change of scale. On the outgoing beat set `dialogue` to `lead` for incoming speech or `trail` for outgoing speech. Supply `audioHandle` in frames only after listening. `audioFrame` is an edit proposal. Apply it to the dialogue track and listen again. A gap, silence or insufficient room keeps sound in sync.
- A declared matte or evidence note is a planning signal. Check the real subject track, UI capture, denominator or claim before using the block. Prefer a clean cut when the list is empty. Never fabricate a source or review.

## Make and verify the edit

1. For several camera or microphone streams, add `--source <file> --video-stream 0 --audio-stream 1` to `pnpm footage:next --project <id>`. Ordinals are zero-based within each type. Check the separate copy against a visible sync point. For a multicamera overlap of at least 30 seconds, review low confidence when the final drift measurement is missing.
2. On a presentation transition choose `handles: "source"` to use real surrounding frames. Both clips need unlooped registered video, sufficient handles and a frame-exact start. The default holds edges. Use Studio Dry Run or `pnpm timeline:edit --dry-run` before applying the journal change. Inspect the lead, peak and tail.
3. Run `pnpm captions:place` on the delivery framing. It samples the first, middle, settled and last visible frames. `--sampling single` is a quick check. Inspect the complete line against moving faces and bright frames.
4. For timeline audio, run `pnpm audio:mix --project <id> --output public/projects/<id>/music/monitor.wav`. Its sidecar opts Studio, `next` and timeline delivery into the same mix. Supply that sidecar explicitly as `--audio-master` for direct renders or `audioMaster` in a delivery request. An explicit delivery master takes precedence. Review changes before rebuilding with `--force`. Move the sidecar out of `music` to disable monitoring and rerender.
5. In [colour grading](colour-grading.md), inspect masks at both shot boundaries. Supply the correct input conversion for tagged log or HDR. Run `pnpm colour:check --input <render.mp4> --output <directory> --temporal` and inspect flagged frames at full size.
6. Follow [cut review](playbooks.md) with two real renders and one stated variable. For an exact primary master set `lockSelectedMaster: true` in the brief before comparison. Every critical beat must choose the same complete file for the planned format. When both variants ship the captioned master is primary. A clean-only request checks the clean file. Use the ordinary review path for excerpts. A changed source or master requires renewed comparison. Every variant still needs its own [delivery evidence](delivery.md) and the user's decision where required.
