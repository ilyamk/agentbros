# Agent Bros. Pictures · Motion library production plan

Planning baseline of 12 December 2026. See the [screening copy record](motion-library-release.md) for the implemented scope, measurements and outstanding artistic checks.

Baseline: `agentbros` at `89462e48ad0e869458b7f340dc4e3007f0bab0bf`, 11 December 2026. Use the tracked registry at that revision when reproducing the audit. Exclude local experiments and unfinished worktrees. Refresh the counts before scheduling an implementation.

## Creative brief

**A viewer should remember the idea and be able to follow what changed.** Build the collection around shots that can carry a real commission. A transition earns its place by revealing something, moving the eye, changing scale or advancing time. A quiet cut is the control in every comparison. Approve a reusable block only after it works with a second subject, different copy and another framing.

Start with three pieces that ask different questions. The product film tests continuity. The portrait tests restraint. The material study tests light, scale and surface. Show exact source frames, clean output, a real-time excerpt and one honest failure per technique. Keep diagnostics outside the clean picture.

**First decision.** Commission the product proof and a small review surface together. Use existing blocks before expanding the renderer. Let the first edit reveal which primitives are missing. Do not commission 226 bespoke redesigns or a new dependency stack in one change.

## 1. Evidence and corrections

The audit counted the [catalogue](library/catalogue.json), checked its live contract, inspected the published strips as contact sheets and traced representative paths through the renderer, editor, sound, camera, colour, templates and QA. A registered composition is a declared target. It does not prove successful playback, current asset availability or artistic acceptance. There was no new render pass or listening panel in this audit.

| Family | Blocks | Declared compositions | In category sheet¹ | Reel FX metadata | Editorial direction |
| --- | ---: | ---: | ---: | ---: | --- |
| Typography | 39 | 68 | 23 | 17 | Build a sentence around one verb, preserve the baseline |
| UI | 34 | 61 | 29 | 6 | Show a real action, response and readable result |
| Scenes | 29 | 48 | 10 | 19 | Show a complete editorial beat and its exit |
| Effects | 26 | 62 | 14 | 11 | Give light, paper, ink and occlusion a physical cause |
| Camera | 21 | 59 | 10 | 11 | Track a subject and carry a deliberate velocity |
| Data | 16 | 42 | 11 | 5 | Make quantities traceable through the move |
| Transitions | 15 | 45 | 15 | 0 | Show approach, exchange and landing |
| Three | 15 | 38 | 15 | 0 | Read scale through surface detail and changing light |
| Captions | 10 | 30 | 10 | 0 | Preserve the speaker, phrasing and safe areas |
| Backgrounds | 9 | 27 | 9 | 0 | Leave intentional negative space for the subject |
| Kinetic | 7 | 14 | 7 | 0 | Tie each reveal to one named event |
| Finish | 5 | 15 | 5 | 0 | Compare the same pixels before and after processing |
| **Total** | **226** | **509** | **158** | **69** | |

¹ Counts in the checked-in overview headers. Six headers lag the catalogue by 68 entries in aggregate. Check membership by ID on regeneration. A matching count alone cannot prove freshness.

- **Discovery.** 220 results from a plain `library:list`. Six entries require `three-shot-techniques@1` for normal search. The [search filter](../scripts/library-list.ts) and [3D guide](drei-techniques.md) explain the difference. 196 distinct import paths back 226 IDs. A preset, companion drawing layer and independent tool should have different descriptions. Ten catalogue items already carry `sparing` advice.
- **Formats.** 214 vertical, 181 landscape and 114 square compositions. 112 blocks declare all three formats, 59 two, 55 one. No kinetic block declares square. Extend a format only after its layout passes a real test. Keep intentionally portrait-only layouts.
- **Editorial reach.** 137 entries meet the [overlay registry](../src/motion/library/overlay-registry.ts) selection contract. 69 have Reel FX metadata across eight families, including 17 camera entries and 19 requiring a subject. The [Reel FX guide](reel-fx.md) still says 68. 34 entries suggest pairings and 27 exclusions. Respect the layer, subject and background restrictions. These sets overlap.
- **Music.** 210 blocks have a non-empty cue list. 189 suggest at least one sound other than `none`. A suggestion is not evidence of sound in a preview. Keep backgrounds and quiet holds silent when appropriate.
- **Templates.** The [template registry](../src/lib/templates/registry.ts) and [recipe definitions](../src/lib/templates/recipes.ts) are a separate system with 20 templates, seven recipes and eight style profiles. There are 13 motion styles and three finish presets. The 26 playbook manifests declare 17 ready and nine draft. Do not add these populations together.
- **Use in practice.** A local example recut plan included eight placements across seven distinct blocks plus a whip. A separate 25-shot motion plan referred to 20 distinct catalogue IDs. These observations indicate integration use only. They do not measure adoption, delivery or approval. The reproducible [capture proof](../examples/workflows/product-ad/library-proof/README.md), [motion lab](../src/motion/lab) and [Field Atlas](../examples/field-atlas/PIPELINES.md) are better regression fixtures than private projects.

### What the existing imagery actually shows

| Evidence | Consequence | Proposed replacement test |
| --- | --- | --- |
| [Whip](library/previews/whip-pan.jpg), [zoom](library/previews/zoom-through.jpg), [burn](library/previews/light-burn.jpg) and [panels](library/previews/slice-panels.jpg) end on the same “Not weeks.” frame | A late-frame gallery hides four distinct movements | Keep a common neutral A/B pair for calibration. Direct a second pair around an object and show the exchange |
| [Behind word](library/previews/behind-pop-word.jpg) shows lettering alone. [Subject occlusion](library/previews/subject-occlusion.jpg) uses a simplified bust | Neither demonstrates hair edges or a moving hand crossing letters | Use one cleared moving portrait and its matte, with an unmasked inset in the technical view |
| [Glass lens](library/previews/glass-lens.jpg) concentrates its action in a small part of the screen. [UI annotation](library/previews/ui-annotate.jpg) is subtle | A centre tile can miss the change | Show context, a real-scale detail and the returned composition. Keep the pointer and target visible |
| [Camera speed](library/previews/speed-ramp.jpg) uses a clock and strip. [Render plate](library/previews/render-plate.jpg) has an offline stand-in | Good calibration material can misrepresent the final shot | Keep calibration as a switch. Add a moving subject with a known event and a rights-cleared rendered plate with its source FPS |
| [Bars](library/previews/bars-form-number.jpg), [ink](library/previews/print-registration.jpg) and [device handoff](library/previews/ui-device-handoff.jpg) | A recognisable object changes meaning while the viewer can still follow it | Use these as starting points for new shots. Preserve the count, registration point or artwork identity |
| [Caption](library/previews/caption-word-box.jpg) on a soft background and [finish](library/previews/film-finish.jpg) on type | Useful isolation lacks production stress | Pair with a moving face, high-contrast footage and a quiet shot. Compare the same source and frame |

### Why the preview contract comes first

[Generation](../scripts/library-preview.ts) uses the first declared format, samples 12%, 50%, 88%, then builds the overview from the last sample. Local review packs already add endpoints and cue neighbours. [Studio](../apps/console/views/library/index.tsx) places the entire strip in a 16:9 `object-cover` box. 136 published strips measure 1198 × 278. The centred box therefore retains about 41% of their width. One further strip retains about 44%. The other 88 are taller. This is a geometric prediction from the assets and CSS, not a browser measurement.

[Publication rules](assets.md) and the [preview test](../tests/library-previews.test.ts) intentionally exclude `paper-collage-assemble` because the sample cut-out has unresolved publication rights. The other 225 strips exist. Do not force-add that sample. Use an original photographed or procedurally modelled object with recorded provenance.

Audit preflight with `assets:sync --check` found 21 missing shared manifest items across HDRI, models under `3d`, plates, collage, showcase and lab. The separate SFX family reported another ten missing. These are asset counts, not failed block counts. [Asset needs](../src/lib/shared-assets/needs.ts) currently expands `library-reel` to every listed dependency including collage. Trace the actual selected path before starting a bulk run, especially captures. Check declared dependencies against real loads and report inaccessible assets separately. Never pass a placeholder off as a finished render.

## 2. Existing systems to extend

| Responsibility | Current source of truth | Next change |
| --- | --- | --- |
| Direction | [Shot plan](../src/types/creative.ts), [plan checks](../src/lib/film/plan-check.ts), [rubric](../src/lib/film/creative-rubric.ts), [recent usage](../src/lib/library/usage.ts) | Add machine-checkable object continuity and explain the choices. Keep the current signature, pace and repetition checks |
| Editing | [Timeline contract](../src/types/timeline.ts), [FX compiler](../src/lib/fx/compile.ts), [cut definitions](../src/lib/fx/cut-transitions.ts), [renderer](../src/components/TimelineCutPresentation.tsx) | Surface the working presentations in [Studio commands](../apps/console/views/timeline/sections/edit-commands.ts) and [form](../apps/console/views/timeline/sections/edit-form.tsx) |
| Sound | [Cue planner](../src/lib/audio/cue-sounds.ts), [FX sound](../src/lib/fx/sound.ts), [sync map](../src/lib/audio/syncmap.ts), [mixing](editorial-audio.md) | Audit transients at the edit, protect speech and compare silence with one material-specific gesture |
| Picture | [Camera](../src/motion/camera-math.ts), [FX camera](../src/motion/fx-camera.ts), [3D shot plan](../src/motion/library/three/shot-plan.ts), [finish](../src/motion/library/finish/presets.ts) | Share motion intent across these different coordinate systems. Keep the existing defaults |
| Grade | [Colour workflow](colour-grading.md), [LUT processing](../src/lib/colour/grade.ts), [looks](library/looks.md) | Carry the chosen grade into previews and protect UI. Existing tools already handle cubes, matching and soft clipping |
| Templates | [Recipe contract](template-recipes.md), [library reel](../src/motion/library/scenes/LibraryReel.tsx), [capture](../src/motion/library/scenes/CaptureProof.tsx) | Parameterise the source, action, result and exit. Preserve the ordinary reel and capture-specific branch |
| Evidence | [Shot tournament](../scripts/shot-tournament.ts), [review packs](../src/lib/vision/review-adapters.ts), [creative comparisons](creative-benchmark.md) | Extend the comparison to seams and short sequences. Preserve human editorial decisions |

## 3. Commission three short films before scaling

Frame ranges below are proposed inclusive ranges at 30 fps. Do not interpolate them blindly at other frame rates. Preserve event time and re-quantise boundaries once. Use synthetic or cleared footage and the same source pair for each A/B.

### Film A · One red dot · 180 frames · product and motion

An original edit mark travels from the full stop in «Кадр.» to the playhead and then becomes the sun above a bay. One vermilion accent, precise black type, restrained grain. The shape changes its function twice. No extra flares or flying UI.

| Frames | Action | Technical proof |
| --- | --- | --- |
| 0–29 | Hold the complete word on warm paper. The eye finds the dot | Measure the actual glyph and its baseline in Cyrillic and Latin |
| 30–53 | The word clears upwards and the dot travels on a shallow arc to the ruler | One persistent object, no opacity hand-off or double edge |
| 54–89 | Filmstrip travels under the playhead and stops on the chosen bay | Keep the selected shot and its timeline frame tied to one source |
| 90–113 | The selected frame fills the screen. The mark becomes the sun | Match position, radius and velocity. The first ridge passes in front of it |
| 114–179 | Hold. Water and a distant flock keep moving at different speeds | Real depth planes, reflection driven by sun position. Let the final sound decay |

Control A uses straight cuts. B uses articulated carry. C tests an editorial hard cut exactly as the disc meets its new silhouette. Ask which makes the connection clearest. Reject B if the travel delays comprehension. Make 9:16 and 16:9 layouts separately.

### Film B · One sentence · 360 frames · portrait and speech

Use a released performance with a pause, a named object, a number and a hand crossing the face. Frames 0–74 establish the speaker. 75–133 set one word behind the head. 134–194 follow the hand to a cutaway. 195–269 build the sourced number from physical units. 270–359 return to the face with clean captions. The cutaway keeps the spoken phrase continuous. Test in Russian and English, 9:16 first. Compare captions alone, a restrained composite and a more energetic edit. Review hair, glasses, hands, subtitles, background changes and silence. Remove any move that competes with the sentence.

### Film C · From surface to object · 240 frames · product craft

An engraved registration line on brushed metal becomes the horizon of a printed poster. 0–53 move a narrow light through the engraving. 54–110 pull focus towards the rim as the camera backs away. 111–161 reveal the complete optical instrument and its contact shadow. 162–191 align the rim with a printed circle and cut on motion. 192–239 let successive ink colours settle on paper. Use a real mesh and light interaction. Compare a deterministic WebGL shot and a Blender plate under matched framing. Review reflections, silhouette, focus, print texture and colour after compression. Deliver 16:9 and a recomposed 1:1 detail.

## 4. Implementation specifications

The identifiers below name proposed work packages. All API shapes are proposals. Changes stay opt-in and old project files must still render. Targets are acceptance criteria to validate on the pilots, not measurements of current performance.

### P0 · Reliable gallery and selection

**P0.1 · Make the current catalogue honest.** Change the [preview producer](../scripts/library-preview.ts) and [paths](../src/lib/library/paths.ts) before rebuilding images. Emit a versioned manifest per block and format with ID, composition, FPS, duration, sampled frame numbers, hero cue, source and prop digests, renderer/font and asset revisions, rights state, available media and an explicit failure reason. Use existing [review packs](../src/lib/vision/review-adapters.ts) for evidence. Distinguish sample, companion layer, complete composition, experiment and private plate. A failed render must leave the last known valid preview intact and marked stale. Publish an overview atomically only when its membership matches the eligible set. An intentional exclusion needs a visible reason.

**P0.2 · Select meaningful frames.** Reuse the block's own cue function. Prefer a manually authored hero, then the principal change, then evidence of the largest meaningful difference. Show anticipation, an identifiable intermediate pose and a readable result. A white-out, blurred exit or occluded target is a poor poster even if its frame difference is maximal. For `match-cut` inspect frames 47, 48 and 49 around the declared swap and frame 59 for the landing. For `frame-to-object` inspect cut 22, land 41 and reveal 92 instead of treating the midpoint as the whole story. For subtle treatments include identical-source bypass and a 1:1 crop. For paired FX show both isolated and mounted. Preserve technical strips for agents.

**P0.3 · Studio review.** Serve an uncropped single-frame poster, the full strip on expansion, and lazy, muted, seekable motion with a sound toggle. Support keyboard stepping, pause, reduced motion, native aspect, source vs processed and synchronised A/B. Match comparisons by event frame and report different clip lengths. A locally selected input stays local. When a block cannot accept footage, show its input contract instead of a non-functional button. Render on demand to ignored storage. Preserve the catalogue allowlist, file confinement and HTTP range handling in [library routes](../src/lib/console/http/library-routes.ts). Keep the public [site](../site/build.ts) limited to approved assets. Check for stale caches after changes.

**Acceptance.** Start with `match-cut`, `light-burn`, `ui-device-handoff`, `behind-pop-word` with subject, `caption-word-box`, `film-finish`, `render-plate` and `paper-collage-assemble`. Verify missing rights, offline, stale and failed states as well as success. At widths 320, 768 and 1440 the entire poster fits. Catalogue rows never trigger hundreds of simultaneous video loads. Plan 509 format checks, 226 item outcomes and 12 fresh overviews, counting exclusions separately. Make an original replacement collage before claiming complete public coverage.

**P0.4 · Close the editor gap.** The engine accepts `presentation` as well as cut and fade. The current form serialises only a fade length. Preserve an existing presentation when opening, editing unrelated fields or cancelling the form. Use serialisable cut descriptors for ranges, fields, labels and preview frames. Avoid pulling Three.js into the console. Run a dry run before apply. Refuse unsupported values and missing source intervals with a useful reason. Respect revision checks, undo, captions and speech. Expose auto, manual and silent sound choices through the existing FX pathway. A visual edit alone must not silently add audio.

| Timeline ID | Current duration in frames | Peak fraction | Specific check |
| --- | ---: | ---: | --- |
| `whip-pan` | 6–16 | 0.50 | Direction across the cut and no exposed edges |
| `zoom-through` | 8–30 | 0.60 | Target and bounded depth on footage |
| `light-burn` | 8–20 | 0.55 | Skin detail survives the light sweep |
| `cut-flash` | 4–8 | 0.40 | Preserve the single pulse limit |
| `match-cut` | 6–12 | 0.50 | Origins on the two clips align. Test lost tracking |

The timeline's [face match](../src/motion/library/reel/accents/MatchCut.tsx) differs from the catalogue's [shape match](../src/motion/library/transitions/MatchCut.tsx). `cut-flash` belongs to the editor set. A shared ID is insufficient proof of interchangeable props. For each renderer test the shortest, longest and an odd length, a one-frame neighbour, adjacent presentations, a trim, mixed frame rates and an undo. The visual peak and cue must land on the intended cut after rational time conversion. Audio duration, source sync and caption timing remain unchanged.

### P1 · The language of motion

**P1.1 · A continuity contract.** Extend the existing named `carry` in the shot plan with an optional structured companion. Describe subject ID, local source and destination frames, normalised rectangles, pivot, curve tangents in frame-widths and frame-heights per second, depth order, matte reference, intent and fallback. Convert to output pixels after framing. Treat source and composition time separately. Reject impossible bounds, missing subjects or different identities. Keep the original textual explanation for editors. Support `match`, `continue`, `stop` and `break`. Apply velocity checks only to `continue`.

Start with [SharedCarry](../src/motion/library/transitions/SharedCarry.tsx). Keep the two-rectangle default. Add cubic path handles, rotation, depth and a single isolated foreground pass. The UI stays sharp at rest. For a vector match, target ≤1 output pixel of anchor error at 1080p. For uninterrupted travel, compare one-sided velocity on three frames either side. Flag more than 10% speed change or 5° heading change above a small motion floor, then inspect the cut. Tolerances are pilot hypotheses. Exempt authored reversals and stops. For tracked footage report confidence and allow manual correction.

**P1.2 · Camera and shutter.** Reuse shot paths, `RegionCamera`, the FX camera and [motion blur](../src/motion/library/finish/MotionBlur.tsx). Add independently keyed path progress, focal distance, lens and target. Separate perspective from flat crop. A change of lens cannot recover pixels outside a capture. For `zoom-through` compare the existing scale and trails with target-centred radial sampling during the fastest frames only. Render crisp titles after the optical pass. Test high contrast, diagonal pan, repeated seek and focus landing. Define precise, luxury, energetic, handheld, macro, orbit, fly-through and documentary as named example takes over the same controls. Keep only perceptually distinguishable takes.

**P1.3 · Transition policy for all 15 catalogue entries.**

| Treatment | Action |
| --- | --- |
| `whip-pan`, `zoom-through`, `light-burn`, `match-cut` | Expose existing timeline equivalents with the actual renderer contract. Compare matching and non-matching movement |
| `slice-panels`, `noise-matte-wipe`, `pixel-resolve` | First two-picture candidates. Expose panel order, seeded threshold or pixel grid only when a real scene benefits |
| `page-turn`, `colour-flood`, `ground-swap-cut` | Require a paper surface, palette or explicit ground. Prove the retained subject on both sides |
| `shared-element-carry`, `caused-morph`, `frame-to-object` | Require a separable object, trigger bounds or a destination container. The editor must ask for the required inputs |
| `accelerate-into-cut`, `speed-ramp-flurry` | Keep as time and sequence tools. Validate source handles, speed integration, speech protection and beat placement |

**P1.4 · Type and speech.** Start with [Roboto Flex](../src/motion/fonts-flex.ts), [kinetic type](../src/motion/kinetic-type.tsx), [GSAP gateway](../src/motion/gsap.ts), `glyph-to-shape` and existing text presets. Map the intention of a phrase to a small optional movement vocabulary. “Рост” grows on the baseline. “Вместе” closes tracking around the centre. “Точность” settles on a grid. Keep the exact spoken wording. An ambiguous phrase stays still. Test ink bounds at variable-axis extremes, ligatures, punctuation, mixed scripts, emoji, long product names and line changes. Intro and exit cannot consume the reading hold. Restrict physical collisions to short hero type with a fixed final lock-up.

For captions retain [placement and legibility](../src/motion/library/captions/legibility.ts). Compare a neutral sentence and one editorial emphasis against real portrait material. Protect eye line, mouth, hands showing a product, numeric values and platform controls. Run a speaker change, noisy background, missing word time and bilingual line. Preserve exported subtitle timing. Reject emphasis on every word.

**P1.5 · Interface direction.** Connect `ui-camera-read`, `ui-state-morph`, `ui-parallel-work`, `ui-inspector-geometry`, `ui-accept-revision` and `ui-device-handoff`. A recorded pointer decelerates onto a control, the pressed state triggers a change, and the changed region holds. Use a dated, accurate capture for a named product. Offer isolation by contrast and focus around a supplied rectangle. For an exploded view require actual separable source layers. For a screen dive require the same source frame, crop and playback time inside and outside the device. Avoid inventing hidden interfaces behind a flat screenshot. Verify click inside the control and a stable 1:1 result crop.

**P1.6 · Sound and editorial direction.** Link visual `cueFrame` to the measured sound onset or peak. Give each cue an optional material, weight, speed, spatial intention and silence interval. Compare silence, one dry accent and a short approach/contact/tail group. Use existing pack alignment and masking checks. Glass, paper, switches and brushed metal must have distinguishable envelopes. Reserve bass for one structural moment. Never turn every UI action into a generic whoosh. Test peak within one output frame, no duplicate event after seeking, no cut-off tails, dialogue intelligibility, mono and phone playback. Use the existing mix and delivery limits. Record the listener's decision separately.

Extend [grammar](../src/lib/fx/grammar.ts) and [plan checks](../scripts/plan-check.ts) with a ranked shortlist per shot, required inputs, pairs, incompatible layers, estimated cost and a reason for silence or a cut. Return the strongest two executions plus a plain control. Honour manually locked choices and prior approvals. Preserve existing reference, novelty and blind tournament evidence.

### P2 · Physical detail and reusable formats

**P2.1 · Materials and light.** Use [model shots](../src/motion/library/three/ModelShot.tsx), the [Blender arsenal](blender-arsenal/README.md) and existing plates. Build a reproducible device study with brushed metal, frosted glass and one plastic surface, separate key, rim and reflection cards. Camera motion must account for scale, focus and contact. Test the same asset at three roughness values. Inspect shimmer, transparent edges, banding, reflected typography and black crush. A geometry or lighting change belongs in 3D. Use depth, object IDs and shadow passes for compositing where supported. Keep [Vork](vork.md) experimental until its existing qualification is complete.

**P2.2 · Grade discipline.** Maintain distinct layers for footage, 3D, UI, type and grain. Declare working space, input transform and output transform. Reuse `colour:grade`, `colour:match`, `colour:shots` and existing LUT imports. One transform per purpose, no second application to display-referred plates. Test a subtle halation pass isolated to highlights against bypass, protected text, brand swatches, skin and a neutral ramp. Compare [scene finish](../src/motion/library/scenes/shared.tsx) with the two explicit settings in `LibraryReel`. Opt into style-driven inheritance, keeping old defaults. Treat proposed commercial, analogue, editorial and luxury looks as recipes over the existing styles. Promote only those that win a controlled comparison.

**P2.3 · Truthful data.** Reuse [prepared visualisations](visualisations.md), [chart evidence](chart-evidence.md), `bars-form-number` and `data-unit-tray`. Keep stable IDs through sorting, conversion and grouping. Show units and provenance on the held frame. Verify totals at all meaningful frames, zero, negative, tie, locale and rounding cases. If a mark is decorative, prevent it from being read as a scale. An unsourced claim blocks the proof variant.

**P2.4 · Templates as editable sequences.** Each recipe accepts source slots, locked evidence, named beats, duration, permitted crops, language, palette, sound, alternate quiet exit and fallback for missing inputs. Use existing recipe preview and dry-run materialisation. Check each with two unrelated sources and two durations. Preserve custom edits when replacing media. Start with these briefs.

| Brief | Existing base | Signature | Acceptance |
| --- | --- | --- | --- |
| Product launch, 15/30 s | `product-demo` | One object is passed between screen, detail and result | The result can be described with the audio muted |
| Portrait essay, 20/45 s | `social-hook` | A spoken noun appears behind the speaker once | Same transcript, intact pause and readable mouth |
| Evidence-led case study, 30/60 s | `documentary-story` | One object turns into a verified unit of data | Claim, unit, source and limitation survive the short cut |
| Product lesson, 30/90 s | `educational-explainer` | One camera move tracks the dependency between controls | A viewer can repeat the action without pausing |
| Chapter ident, 6/12 s | `youtube-chapter` | A repeated visual motif changes material across chapters | Distinguishable chapters with a recognisable common identity |
| Rhythm study, 8/16 bars | `music-motion` | One silence, a held image and a single dense burst | Phrasing still reads when the tempo changes |
| Offer film, 10/20 s | `ad-direct` | A real action supplies the proof before the end card | The correct next action and qualification remain readable |

Durations are proposed variants. Validate each against existing schema limits before promotion. Short idents can occupy a beat inside a longer recipe.

### P3 · Research with an exit test

| Experiment | Prototype | Reject or fall back when |
| --- | --- | --- |
| Object wipe | A foreground hand uncovers the next shot through a tracked matte | Edge chatter or tracking gaps. Cut at maximum occlusion |
| Portal dive | A glyph counter becomes a real opening in a depth scene | The viewer loses orientation. Match the two outlines directly |
| Infinite canvas | Three views share a world transform and persistent subject | Text shrinks below the reading target. Return to separate shots |
| Liquid morph | A signed-distance field preserves silhouette and controlled area | The identity dissolves. Use the existing caused morph |
| Material transform | Keep geometry fixed while roughness, print and light change | Light slides independently of the surface. Use two rendered plates |
| Depth collapse | Layers settle into a single registered layout | Z-order reverses or the final grid drifts. Use flat layout morph |
| Reflection cut | A reflected scene becomes direct view through a matched camera | Parity, angle or exposure jumps. Use a motivated hard cut |
| Motion match | Rank candidate seams by motion, scale, silhouette and colour. Require a human choice | Low confidence or a false semantic match. Use manual anchors |

## 5. Technology choices and operating limits

Inspect [installed dependencies](../package.json) before adding any. The present stack already includes React 19, Remotion 4, GSAP, Three.js, React Three Fiber, Drei, postprocessing and D3. Keep calculations pure and inspect the proposed dependency's licence, bundle cost and render behaviour before adoption.

- **Vector and type.** Keep [GSAP seek](https://gsap.com/docs/v3/GSAP/Timeline/seek%28%29/) behind the project gateway. The composition clock drives path, mask and glyph animation. Load fonts before measurement. Never rely on browser playback history.
- **3D.** [ThreeCanvas](https://www.remotion.dev/docs/three-canvas) takes animation time from Remotion. Use [physical materials](https://threejs.org/docs/pages/MeshPhysicalMaterial.html) for purposeful transmission, coating and anisotropy with environment lighting. Use [instancing](https://threejs.org/docs/pages/InstancedMesh.html) for repeated meshes. Benchmark value per pixel against a pre-rendered plate.
- **Optics.** Prototype render targets for depth-aware isolation and radial blur. Compare the existing [sub-frame shutter](https://www.remotion.dev/docs/motion-blur/camera-motion-blur) against a velocity pass on identical colour patches. Apply sampling only where fast motion makes the difference visible.
- **Simulation.** [Rapier](https://rapier.rs/docs/user_guides/javascript/determinism/) is an optional evaluation for contact and collision. Bake fixed-step transforms with pinned version, scale, initial conditions and insertion order. Seek cached transforms from React. Never advance simulation on render order.
- **GPU research.** Evaluate [WebGPURenderer](https://threejs.org/docs/pages/WebGPURenderer.html) and node materials on one eligible effect. Explicitly test the headless production backend and WebGL 2. Automatic backend selection does not prove visual equivalence. A validated plate is the fallback for an unsupported device. Keep compute-only code out of the baseline.
- **Cost.** Record median and slowest frame, cold start, bundle size, peak memory, renderer version and hardware on the same machine. Compare to the control. Investigate a twofold cost increase before promotion. Never silently downgrade the final render.

## 6. Release sequence and acceptance record

| Order | Unit of work | Required evidence before the next unit |
| --- | --- | --- |
| 1 | P0.1–3 and film A storyboard | Accurate inventory, input rights, eight pilot previews, no cropping, honest status |
| 2 | P0.4 and P1.1–2 | Five editable presentations, cue alignment, deterministic seek, three versions of film A |
| 3 | P1.3–6 and film B | One mounted transition candidate, speech and matte stress test, reviewed audio decision |
| 4 | P2.1–3 and film C | Matched 3D comparison, colour bypass, data integrity and cost report |
| 5 | P2.4 and the approved P3 trials | Editable replacements, bilingual revisions and short/long cuts |
| 6 | Full preview pass | Eligible IDs, format manifest, exceptions, 12 complete overviews, live and cached catalogue parity |

**Review protocol.** Keep the same footage, text, duration and mix for A and B unless that variable is under test. Watch once at full speed muted, once with sound, then step the seam. Randomise order and repeat reversed. Ask what changed, where the eye went, which moment felt unmotivated and what could be removed. Keep a timecoded reason. An undecided comparison retains the simpler version. A rendering success never certifies a creative win.

**Engineering checks.** Use isolated test fixtures. Check start, peak ±1, landing, last frame, repeated random seek and out-of-order rendering. Compare geometry exactly on a pinned backend, then review perceptual differences across GPUs. Test main output, phone preview, compression, different aspect ratios, mixed frame rates and missing assets. Preserve `cut` and `fade`, public IDs, current default props, optional experiments and revision/approval protections. Provide a disabling flag for each new rendering path. Do not change a project's media or publish external previews as a side effect of a test.

**Evidence per item.** Record ID, revision, family, input licence, intended action, decisive frame, default and alternate footage, composition IDs, paired layers, reader hold, expected sound or silence, baseline, competing take, timings, QA result, human verdict, next change and owner. Store local footage and diagnostics in ignored QA storage. Keep only cleared, reproducible assets in tracked docs. A new block also needs a schema, defaults, cues, source, provenance, usage, affected playbooks, tests, regenerated catalogue and previews under the [library rules](../src/motion/library/AGENTS.md).

**Start the next work session** by checking the revision, reading this plan and [motion library guide](motion-library.md), comparing `pnpm library:list` to the live registry and running `pnpm assets:sync --check`. Capture the eight pilot baselines before editing their defaults. Run the [registry](../tests/motion-library.test.ts), [preview](../tests/library-previews.test.ts), [overlay](../tests/overlay-registry.test.ts), [cut](../tests/fx-cut-transitions.test.ts), [sound](../tests/fx-sound.test.ts), [recipe](../tests/templates-recipes.test.ts) and related browser suites at the relevant step. Run lint, both TypeScript checks and Studio tests. Rebuild generated files through their CLIs only after the corresponding implementation is accepted.
