# Optical Lab

Last updated: 2026-12-13

Choose one material and a reason to move it. For a glass mark, try tracing a reflection with the camera and resolving on the actual silhouette. Compare that edit with a clean cut at phone size before adding a second effect.

## Screen a sequence

```bash
pnpm video:recipe --action preview --input examples/optical-lab/lumen.json
pnpm video:recipe --action materialize --input examples/optical-lab/lumen.json
pnpm next --project lumen-study
```

[Lumen](../examples/optical-lab/lumen.json) is a silent 12-second study. Ink becomes nacre, particles open up to a glass loop, then the light settles on a wordmark. All five shots are editable. Supply the actual mark, clear the assets and review sound and picture before delivery.

## Choose a treatment

Each `optical-` block maps to the corresponding `scene.optical` v1 `kind`. Use the stock colours from `pnpm library:list --id optical-liquid` as a starting point.

| Kind | Image and technique | Check in motion |
| --- | --- | --- |
| terrain | Aurum, a displaced mesh with height contours and a travelling highlight | Follow a ridge over the cut. Keep fictional terrain out of factual maps. |
| liquid | Inkwell, ink advected along a curved velocity field in a fragment shader | Preserve a continuous vein. This analytical flow has no collision solver. |
| fabric | Moiré, a procedural weave with broad directional highlights | Watch fine threads at delivery resolution. |
| optics | Arc light, spectral curves with additive highlights | Match a real edge and check the brightest channel. |
| atmosphere | Polar veil, layered luminous mist | Test title contrast through the brightest part. |
| particles | Perihelion, 131,072 seeded particles in the master | Check the disc edge and the centre for clipping. |
| glass | Vessel, a ribbed physical mesh with transmission, dispersion and studio reflections | Check the inner ring and the reflected strip on the turn. |
| organic | Nacre, a ray-marched implicit surface | Watch the silhouette and thin membrane for steps. |
| type | Foundry, a glyph texture with a moving bevel and brushed metal | Use a literal `label` of 1–24 characters. Check actual glyphs, margins and reading time. |

Use `crystal-gate` between two clips when a passing edge motivates the cut. Choose `left` or `right`, 3–12 facets and a hex edge colour. The change of source occurs under the shutter at the midpoint of a 10–36 frame window at 30 fps. Compare with a straight cut.

## Set the shot

```json
{
  "id": "scene.optical",
  "version": 1,
  "props": {
    "kind": "fabric",
    "ground": "#170414",
    "body": "#aa1239",
    "accent": "#ffd1ac",
    "focus": -0.3,
    "push": 0.14,
    "holdFrames": 12,
    "cycles": -1
  }
}
```

- `focus` moves the subject laterally. `scale` sets framing. `push` eases towards or away from the subject then returns. `cycles` is a signed integer from −3 to 3. Zero fixes the phase. `holdFrames` freezes the final pose and its light. Set it to zero for a continuous loop.
- `energy` controls light or motion. For sound, supply a shot-local `kick` array of measured 0–1 amplitudes at the delivery frame rate and `beatDrive` from 0 to 1. Slice `curves.kick` from `pnpm audio:curves` at the shot start. Missing samples are quiet. A custom composition can instead mount `AudioCurvesProvider` at the root.
- In a direction brief, set `beat.block` to pin a treatment. Specify `shot.headline` for Foundry, `shot.kick` for a score, the position in `shot.entry` and a reading hold in `beat.hold`. The planner requires at least 18 moving frames and respects exclusions and a locked picture. Check the actual key frames and the entire move.
- Use `quality: "draft"` for a lighter pass. Check the master at delivery resolution. The WebGL 2 pass uses a separate finish with highlight diffusion, edge fall-off and grain. Glass uses Three.js and React Three Fiber. A named `hdri` selects studio, loft, warm or softbox. Omit it for procedural lighting.
- Particle `backend: "webgpu"` prepares the seed buffer in WGSL with a matching CPU fallback. Projection and motion still require WebGL 2. Every frame can be sought independently. If the target lacks WebGL 2, render a plate on a supported machine first.

## Render and compare

```bash
pnpm library:preview --id optical-liquid,optical-glass,crystal-gate --motion
pnpm library:preview --id optical-liquid,optical-glass,crystal-gate --verify-motion
pnpm assets:sync --id hdri:studio
pnpm blender:run --script scripts/blender/optical_corona.py --resolution 960x540 --samples 8 --device auto --frames 1-120 --output out/corona --encode h264
```

Corona is a separate Cycles insert. Geometry Nodes instances a twisted blade 88 times under a moving key. The macro resolves to a complete iris. The shot does not loop. Use the PNG sequence to retain alpha. After placing those frames in the project's public asset directory, pass `plate={{src:"projects/lumen-study/assets/corona/frame-######.png",frameCount:120}}` to the React `Optical` component or use the existing plate block. Check the first, middle and last frames against the actual background. The wrapper's grey review movie flattens transparency.
