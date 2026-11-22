# Field Atlas in production

Field Atlas contains six interactive Canvas scenes and two standalone studies. They use configured routes, artefact dependencies, command aliases and ownership from the checkout. Their chronology, traffic intensity and cursor work are authored illustrations. Use execution telemetry for claims about live concurrency, throughput or completion.

## What the work exercised

- **Reference analysis.** FFprobe established duration, dimensions and frame rate. FFmpeg contact sheets and adjacent frames exposed motion cues such as the ledger's simultaneous cursor work. Reference cards in the local gallery map timecodes to original, repository-specific recreations.
- **Motion and typography.** The prototypes combine one readable focal change with quieter secondary motion. The revised examples preserve packet motion, contrast and pacing after removing hatch strokes and broad iris blades from the focal silhouettes. Apply this as a comparison to inspect on similar shots.
- **Runtime and resources.** The authored examples use TypeScript, Canvas 2D, HTML and CSS, bundled with esbuild through the installed Vite toolchain. A stage inspector and native controls keep evidence reachable. The snapshot builder reads film routes, agent and command definitions, playbooks and the motion catalogue. The supplied clips and frames are study material.
- **Related library trials.** D3, GSAP, PixiJS, p5.js, AntV G2/G6/Infographic, ECharts, Nivo, Vizzu and React Bits were separate lab trials. The [tool notes](TOOLKIT.md) record the exact versions, exercised features and candidates. Canvas sufficed for the authored Field Atlas studies. A future runtime choice should use an observed bottleneck or a required capability, such as PixiJS batching for many independently moving marks or stable D3 layout for a relation graph.
- **Review.** Playwright checks scene changes, deterministic seeking, interactive selection, equivalent replays, reduced-motion startup and offline loading. Browser draw-call timing gives local CPU-side evidence at the tested viewport. Review the image for readability and inspect a motion strip for cause and effect.

For the next hand-off, use `reference-analysis` to collect beats and provenance, `motion-library` to select a block, and `motion-and-typography` to plan reveal, work and reading holds. Use `engine-selection` when the same motion could be HTML, Remotion or a spatial renderer. Carry the user's visual verdict into the local review through `creative-postmortem`. Technical checks establish playback, layout and source contracts.

## Component and tool decisions

| Study             | Transferable mechanism                                                | Current integration or next implementation                                                                                                                                                                                                                                       |
| ----------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Context map       | Fixed-step camera focus, rings and source-bound hand-offs             | Prepare a network with the existing visualisation recipe. Extract the focus sampling from `src/clouds.ts` if the shot needs its spring camera.                                                                                                                                   |
| Coupled cores     | A tangible hand-off carried by a bundle of moving paths               | Compose `kinetic-path-travel` with an anchored destination. A generalized braid is useful when several shots require the same transfer geometry.                                                                                                                                 |
| Gate corona       | Projected ring with late centre activation                            | Use the Canvas scene for the gallery. For a spatial shot, carry the camera and activation beats into the existing Three or Blender preparation route and review the edge-on frame.                                                                                               |
| Dispatch circuit  | Stable dependency topology, ingress and egress pulses, review returns | Start with `viz:list` and a prepared process or network. Use real producer and consumer identifiers for the paths. Use a bounded `pulse` event on a compiled edge, with `direction: "reverse"` for a return.                                                                     |
| Routing vortex    | Seeded helical advection and an anchored front                        | Reuse `src/flows.ts` as an illustrative Canvas layer. Promote to a parameterised visual effect if multiple shots need the same silhouette with changed flow or palette.                                                                                                          |
| Protocol crawler  | Spring stops, source-bound labels and a short staggered burst         | Use `src/clouds.ts` as the reference for a graph walkthrough. Inspect the cluster transition around 11.5 seconds, then map each stop to a distinct reading task.                                                                                                                 |
| Production orbits | Chapter-level camera motion with a persistent hub                     | Reuse `src/orbit-field.ts` for browser effects. In film, pin focal chapter times and stage identifiers before carrying the geometry into a frame-driven shot.                                                                                                                    |
| Build ledger      | Independently scheduled cursors doing visible work                    | **Available now:** `ui-parallel-work` in the Remotion library. Configure read, link, run, check and write actions over a diagram or recorded workspace. For browser demos, `src/ledger-cursors.ts` resolves actual DOM targets and `src/studies.ts` supplies the stage evidence. |

## Choose the route

- **Interactive demo or product documentation.** Build the local showcase from [the example instructions](README.md). Use the native HTML controls, a frozen input snapshot and the exported scene renderer where it fits. Put a real plate under pointing overlays when explaining a named product.
- **Source-backed diagram in a film.** Use `viz:list`, `viz:prepare`, `viz:preview` and `viz:mount` through the [prepared visualisation contract](../../docs/visualisations.md). Use `network-light-up` for a broad staged reveal, and `ui-parallel-work` for independent actions with different consequences. Check the available props with `pnpm library:list --id ui-parallel-work`. The registered preview is landscape.
- **Browser visual as a film plate.** The built `routing-vortex-capture.html` embeds the authored Canvas renderer with its fixed route and seed. It supplies synchronous absolute-time `seek` to the existing [offline HTML capture contract](../../docs/html-capture.md). The build produces an inspection request with frames 180, 0 and 240, plus an ordered two-second 720p MP4 request.
- **Execution replay.** Use the Console's recorded `pipeline/events.jsonl`. The local exporter projects recorded command, agent and job transitions into stable IDs, actor, target, timestamp, action and state. CLI arguments, payloads and output paths stay in the input journal. The browser plays elapsed time and identifies each row by its journal ID. Optional film anchors turn the same observed timestamps into `ui-parallel-work` props with an evidence list.

## Run the integrations

Build the eight authored studies and the nine library trials:

```bash
node_modules/.bin/tsx examples/field-atlas/snapshot.ts
node examples/field-atlas/build.cjs --trials
open out/data-viz-lab/index.html
```

The explicit trials build installs the isolated [npm lockfile](lab/package-lock.json) under the ignored output, using integrity-pinned packages with install scripts disabled. All pages then open offline. The React routing trial uses an original Canvas thread field. [Tool notes](TOOLKIT.md) retain the earlier React Bits research.

Prepare a pulse diagram for an existing project by passing `examples/field-atlas/dispatch-pulse.json` to `viz:prepare --request`. Keep the edge IDs stable across formats and bind the prepared revision through the ordinary mount workflow.

Inspect the vortex and export the clip with the existing capture CLI:

```bash
pnpm capture:html --request out/data-viz-lab/field-atlas/routing-vortex-request.json --output out/qa/field-atlas-capture
pnpm capture:html --request out/data-viz-lab/field-atlas/routing-vortex-clip.json --output out/field-atlas-plates
```

Prepare a small recorded journal window and open the resulting JSON in `out/data-viz-lab/event-replay.html`:

```bash
node_modules/.bin/tsx examples/field-atlas/prepare-replay.ts --journal INPUT.jsonl > out/replay.json
```

The adapter preserves source timestamps and distinct recorded outcomes such as interrupted, failed and unknown. Use the journal IDs as local evidence. It projects journal coverage as recorded, including runs with a missing completion. When sharing a replay, review the exported identifiers and labels.

For film, pass `--layout LAYOUT.json` with a mapping such as `{"actors":[{"id":"run-1","name":"Renderer","colour":"#C1A9FC"}],"targets":{"film:render":[0.38,0.52]},"fps":30,"holdFrames":12}`. The response includes `metadata.cursorPlan.props`, `evidence` and the required duration. Set the composition frame rate to the returned value. Work holds are presentation timings. A film cursor supports up to twelve stops per actor. Select a narrower window when events within one lane leave insufficient frames for a hold and travel.

## Prompts for agents

### From a reference clip to a build brief

> Review the supplied clip at the opening, first focal change, widest view and final hold. Record the time and visible change for each beat. Name the layer that carries attention, the layers that stay stable, and the visual consequence of each action. Map the beats onto our subject and give one source or record ID per factual label. Return a shot plan and three frames to inspect. Keep the visual attribution in the reference notes.

### From workflow records to a cursor pass

> Read the activity records and locate each producer, reviewer, target and result. Propose a frame schedule with one independently timed lane per role. Each stop supplies normalized x/y, arrival frame, work duration, an action from read/link/run/check/write, and concise evidence text. Leave frames between stops for travel. Discover `ui-parallel-work` via `library:list` and use it over our diagram or recorded workspace. Label authored timings as illustrative. Provide the active frame, an overlapping work frame and a saved-result frame for review.

### From a chart request to an accepted visual

> Return a table of values, units, sources and their stable entity IDs. Pick the supported `viz:list` recipe and pin its prepared revision. Show what changes, what triggers the change and where the viewer reads the outcome. Review the reveal and settled result at final output size. For an interactive version, also verify reduced motion, pointer and keyboard inspection, and the same result after seeking to the same time twice.

### Review checklist

- Can a viewer follow one action from its trigger to a visible local result?
- Do concurrent cursors act on distinct targets with readable tags? Do they land before the local effect starts?
- Are claimed values traceable to inputs, units and source IDs? Is simulated timing identified on the visual?
- Does the frame remain legible at the actual aspect ratio, and does the paused result contain enough evidence to understand the action?
