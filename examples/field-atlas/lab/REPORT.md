# Data visualisation lab

Open [the interactive catalogue](index.html) locally. Each experiment has its own offline entry point, implementation source and notes. Run the isolated locked npm build documented in the Field Atlas README.

[Field Atlas](field-atlas/showcase.html) adds six interactive Canvas studies. The [critique](field-atlas/CRITIQUE.md)
records changes to the nine experiments. The [reference cards](field-atlas/REFERENCES.md) and
[tool trials](field-atlas/TOOLKIT.md) describe the methods and follow-up candidates.

## Dataset

The snapshot builder reads repository configuration to produce [the shared snapshot](data.js). It covers 23 agent definitions, 8 film route types, 166 stage occurrences across those routes, 355 CLI aliases, 158 motion blocks and 24 playbooks. The same stage can appear in several routes.

Route order, stage gates, named owners, declared tools and catalogue memberships come from the repository. A tool mention is a reference in a stage definition. It does not measure activity, latency or throughput. The animations use illustrative timing. Graph weights and category totals use the definitions explained in each scene.

## Review method

Each experiment independently exercises a named library or published agent skill. Reusable source sits beside the example. [Browser measurements](results.json) cover the default first scene, captured over the same time window in local Chromium. They describe the browser's requestAnimationFrame cadence for this particular scene. The 390 px profile with 4× CPU throttling is a simulation. The experiments have different layouts and levels of detail, so the numbers characterise the prototypes rather than isolating library performance.

[Verification script](verify-lab.cjs) checks snapshot invariants, visible chart surfaces, browser errors, remote requests, responsive width and the gallery links/filter. The variant notes describe additional interaction checks performed on each implementation.

## Findings

| Experiment                                                                                | Component worth taking forward                                                        | What the trial exposed                                                                                                                                                                                               |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [D3 + snow-d3](variants/d3/index.html)                                                    | Circular tool relationships with selectable SVG links and force-independent layout    | The agent used the hierarchy, curve and chord recipes. A native selector helps with dense mobile labels.                                                                                                             |
| [GSAP](variants/gsap/index.html)                                                          | Seekable production hand-off, one playhead controlling a route map and an owner score | The timeline skill translates well to templated motion. The scene already separates stage timing from its persistent geometry.                                                                                       |
| [PixiJS](variants/pixi/index.html)                                                        | A dense, filterable atlas with WebGL hit testing and a native inspector               | Sprite batching and retained geometry kept the DOM small. The measured default scene contains one Canvas.                                                                                                            |
| [AntV](variants/antv/index.html)                                                          | A ready graph inspector, polar chart, and template-based route infographic            | G6, G2 and Infographic all ran. The combined version loaded 3,280 KiB of local JS and had a 33.3 ms p95 frame interval on the narrow profile. Individual scenes can be loaded separately in a future implementation. |
| [ECharts](variants/echarts/index.html) and [Vizzu](variants/vizzu/index.html)             | Metric morph and animated analytical sequences                                        | ECharts paired persistent IDs through ring and ranked-bars views. Vizzu moved the same 355 commands through four analytical states using Canvas and WebAssembly.                                                     |
| [Nivo](variants/nivo/index.html)                                                          | React chord and filterable heatmap                                                    | Built-in transitions cover conventional view changes. The matrix uses its own scroll region at mobile widths.                                                                                                        |
| [p5.js](variants/algorithmic/index.html) and [React Bits](variants/react_bits/index.html) | Seeded procedural layer and a data-reactive hero                                      | The p5 sketch gives more authoring control over the visual encoding. The source trial used React Bits Threads. The library appendix now draws an original Canvas thread field in React.                              |

All nine studies loaded offline. Observed desktop p95 intervals were 16.7–16.8 ms. Eight held about the same range at the narrow profile. These timings concern the sampled default scenes and include the browser display cadence. A library's individual draw loop can intentionally update more slowly.

## Candidate components

- **Prepared visualisation recipes.** Use the repository’s existing [VizSpec and prepared-visualisation workflow](../../docs/visualisations.md) when a scene can use a bars, process, network or Sankey recipe. Reuse its stable IDs, frozen inputs, source evidence and per-format layouts for any new recipe.
- **Production route map.** Ordered stages, owners, gate types and output counts. Use interactive SVG with a seekable timeline for a website. For a motion-library block, extract the layout and cue math into a pure frame-driven plan. The existing [Prepared visualisation](../../src/motion/library/data/index.ts#L35) and [Network light-up](../../src/motion/library/data/index.ts#L228) blocks give two integration points.
- **Relations atlas.** Bind layout and weights to traceable entity IDs. Keep labels and the high-value selected entity accessible as HTML. Render dense links in Canvas or WebGL when the scene requires them.
- **Metric morph.** Encode the same aggregate consistently across chart states. Preserve category labels and drill-down so the motion has a data explanation.
- **Procedural backdrop.** Pass small, meaningfully mapped parameters from the data layer. Keep illustrative motion out of metric claims. An adjustable runtime effect can be a website component. For Remotion, recreate the motion as a function of frame and seed.

The reusable boundary for these experiments is the normalised input plus the layout or timing plan. A route map needs ordered stage IDs, owners, gates and a selected stage. A relations atlas needs stable source and target IDs plus a declared weight. A metric morph needs one cohort, named views and a key for matching items across states. The browser renderers can share those inputs with the repository’s frame-driven recipes.

## Reproduce

From the repository root:

```sh
node_modules/.bin/tsx examples/field-atlas/snapshot.ts
node examples/field-atlas/build.cjs --trials
node out/data-viz-lab/verify-lab.cjs
```

The catalogue and previews are generated by the last command. Chromium can open the HTML files directly. The lab is a local research artefact under the repository’s ignored `out/` directory.
