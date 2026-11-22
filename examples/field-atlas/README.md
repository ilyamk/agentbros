# Field Atlas

Six self-contained Canvas 2D studies show relationships in the Agent Bros. production system. Renderers draw paths, particles and labels in code. Playback, route selection and stage evidence use HTML controls with keyboard support. The gallery runs from disk with no runtime dependencies.

Open the generated `showcase.html` for all eight studies with saved timecodes. The [pipeline guide](PIPELINES.md) maps techniques to production tools and supplies prompts and review checks.

The [lab critique](CRITIQUE.md) describes revisions to the nine earlier experiments. The [tool trials](TOOLKIT.md) record tested library features and follow-up candidates.

| Scene ID           | Length   | Reusable technique                                                        | Repository binding                                                                  |
| ------------------ | -------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `context-map`      | 21.00 s  | Seeded cluster graph, fixed-step spring and focused depth layers          | Stages in the selected route                                                        |
| `coupled-cores`    | 19.95 s  | Two coupled particle systems, elliptical braid and radial fibres          | Declared tools and their active stage                                               |
| `gate-corona`      | 25.05 s  | Seeded 3D branches projected into Canvas, keyframed tilt and inner vortex | Gate and stage focus                                                                |
| `dispatch-circuit` | 22.375 s | Layered routing, Bézier packets, parallel lanes and return arcs           | Stage order, artefact dependencies, parallel variants and configured review returns |
| `routing-vortex`   | 24.52 s  | Analytic helical flow, tapered trails and ballistic sparks with drag      | Route totals and current stage                                                      |
| `protocol-crawler` | 19.853 s | Spring-driven crawler, explicit contact tendrils and a packet burst       | Stages and declared tools                                                           |

## Standalone pages

The build also writes two offline pages beside the gallery. **Production orbits** (`production-orbits.html`, 20 s) follows four stages from the motion graphics route. A cloud of particles expands around each focal stage while fibres carry packets across the core. **Build ledger** (`build-ledger.html`, 22 s) traces the final twelve configured stages, their dependencies, owners and declared outputs. Select a card or drag the playhead to inspect a record. The playback rhythm and packet motion are simulated.

## Run locally

From the repository root after installing its dependencies:

```sh
node_modules/.bin/tsx examples/field-atlas/snapshot.ts
node examples/field-atlas/build.cjs --trials
open out/data-viz-lab/index.html
```

Omit `--trials` for the dependency-free Field Atlas build. The trials use a separate npm lockfile and open offline after building. The reverse-edge pulse, recorded-journal replay and seekable Canvas clip recipes are in the [pipeline guide](PIPELINES.md).

The snapshot is generated from the route and command registries, agent definitions, the motion catalogue and playbooks. `snapshot.ts` pairs each input with preceding stages that declare the same path as an output. The inspector identifies configuration evidence. Replay timing, particle trajectories and implied workload are simulated.

On a page URL use `?scene=dispatch-circuit&t=6.5&route=replica` to open a fixed phase. Each scene also provides manual seek, detail and stage controls. **Remix field** generates a new particle or packet pattern. The address captures the seed, time, route, selected stage and detail setting. Reopening it restores that variation.

## Reuse a scene

Import a scene from `src/clouds.ts`, `src/radial.ts` or `src/flows.ts`. The `Scene.render(context, frame)` interface in `src/core.ts` takes seconds, duration, the selected route, an optional focus and density. Map the logical `W` × `H` coordinate system from `src/core.ts` to the Canvas buffer before drawing. The result gives the active stage, hit regions and optional immersive view state. The core functions also provide seeded samples, spring tables, projection and cubic path geometry for new scenes. Each renderer can be called with any time without replaying the previous frames.

`src/main.ts` shows a full browser adapter with a native stage selector and a replay clock that pauses drawing offscreen. In React, keep the selected route and stage in component state and supply the Canvas ref and playback time to the same renderer. Use the pure geometry and timing functions as a starting point for a frame-driven Remotion block.

## Verify

```sh
node_modules/.bin/tsc -p examples/field-atlas
node examples/field-atlas/verify.cjs
```

The verifier requires Google Chrome. It checks arbitrary-time replay, movement between checkpoints, playback controls, route and stage evidence, a 390 px viewport, reduced motion and offline loading. It captures preview frames and local draw-call timings in the generated gallery directory.

## Motion checkpoints

- **Context map.** At 4.2, 8.5, 12.4 and 16.7 seconds the focus moves across clusters. Keep the panel geometry fixed while the camera springs towards a target and the ring expands. Use brighter larger particles close to the focus and thin neighbours at the periphery.
- **Coupled cores.** Keep the two centres and the connecting braid anchored. Offset the phases of rim tags, radial fibres and core particles so the layers move independently.
- **Gate corona.** Turn edge-on around 6.8 and 17.3 seconds, return to a frontal view around 10.6, then bring particles into the empty aperture after 18.9. Fade the panel layer out of the close composition as the annulus passes its zoom threshold.
- **Dispatch circuit.** Keep ranks, side lanes and the background grid stable. Route packets down forward paths and use a separate curve and colour for review returns. Change emphasis at the selected stage.
- **Routing vortex.** Keep the root and outer silhouette stable while the trail direction changes with vertical position. Layer sparse broad strokes, denser luminous bands and lower ballistic sparks.
- **Protocol crawler.** Move across focus islands around 2, 4.5, 7.5, 10.5, 13, 16 and 18.5 seconds. Let curved feelers reach nearby stage labels while the core settles. Concentrate the packet burst between 10 and 13 seconds.
