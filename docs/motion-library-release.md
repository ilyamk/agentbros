# Motion library · screening copy

12 December 2026 · local review build · branch `codex/motion-direction`

The [production plan](motion-library-plan.md) starts at `89462e4`. The live registry now has 244 items, up from 226, and 534 format combinations, up from 509. All 226 original IDs remain. The changes extend shared tools, replace selected demonstrations and supply a new preview for each declared format. The original creative directions remain a backlog for individual edits.

## Where to look

| Area | Delivered | Inspect |
| --- | --- | --- |
| P0 · review | 244 strips, 12 category sheets, 534 uncropped posters, H.264 clips and receipts. Studio supports seeking and the offline gallery adds aligned comparisons, alternate sound and local references | [Rebuild instructions](motion-library.md#previews), [verification](../src/lib/library/verify-motion.ts) |
| P0 · edit | Eight presentations with timeline timing, editable fields and a dry run. A visual cut alone introduces no sound | [Timeline definitions](../src/lib/fx/cut-transitions.ts) |
| P1 · movement | Structured carry checks, path handles, optical camera, motion matching, shutter, material sound cues and editorial shortlist | [Shared carry](../src/motion/library/transitions/SharedCarry.tsx), [camera](../src/motion/library/camera/OpticalCamera.tsx), [sound](../src/lib/audio/cue-sounds.ts) |
| P1 · reading | Semantic emphasis, phrase holds, an illustrated portrait, interface dive and layer study | [Portrait](../src/motion/library/scenes/OneSentence.tsx), [interface](../src/motion/library/ui/InterfaceDive.tsx) |
| P2 · picture and evidence | Procedural instrument, Cycles plate, focus and grade comparisons, stable data identities and seven editable short and long recipe pairs | [Optics](../src/motion/library/three/SurfaceToObject.tsx), [ranked evidence](../src/motion/library/data/RankedEvidence.tsx), [recipes](../src/lib/templates/editorial.ts) |
| P3 · experiments | Eight continuity studies alongside six previous experimental 3D tools. Keep the studies out of automatic transition selection | [Study definitions](../src/motion/library/transitions/continuity-studies-plan.ts) |

## Editing in Studio

Studio's Transition form edits the outgoing picture cut. Choose cut, cross-fade
or a presentation. The presentation duration is expressed on a 30 fps
reference clock and converted to the exact timeline clock. Its visual peak
lands on the cut frame. The effect uses held boundary pictures without adding
time or moving audio and captions. Prepare checks the adjacent clips and the
effect's values. Apply commits the validated edit against the current revision.
Undo restores the prior transition. Reel FX preserves Studio-authored
presentations and places sound only for its own transitions. Its plan controls
automatic, named and silent accents.

One Red Dot compares carry, straight and matched cuts with the same artwork. `optical-camera` times its path, lens and focus independently. `SharedCarry.track` accepts a normalised `carryMotion` track with subject identity and source-frame anchors. The continuity study cards are research examples with source requirements.

## Review the same moment

Select a study in `out/library/index.html`. Step with the arrow keys or jump to the selected pose. Compare the first version muted, then listen to each side separately. Record a frame and a reason before changing the preferred cut. The clean picture contains no review graphics.

| Study | Full HD at 30 fps | Comparison | Local render time¹ |
| --- | --- | --- | ---: |
| One Red Dot | 180 frames, landscape | Follow the punctuation into the playhead and the sun. Compare straight, shape match and continuous movement | 17.2 s |
| One Sentence | 360 frames, portrait | Check the eye line and the word behind the head, then count the twelve prints. Compare captions only and the more energetic cut | 27.8 s |
| Aperture | 240 frames, landscape | Compare the engraved edge, contact shadow and focus. Step from 185 to 186 to check the change to ink. Compare silence with the single contact and the full cue mix | 40.3 s |

¹ One local pass, two concurrent jobs, excluding browser setup. These are wall times for an individual render and encode. The matching 186-frame Cycles plate took 643.7 seconds on Metal at 960 × 540, 20 samples, AgX. The Blender comparison uses this plate up to the print transition. The Full HD film uses WebGL. Record new measurements when changing the backend.

## Evidence and boundaries

- The offline set has 220 vertical, 198 landscape and 116 square clips. The full decode covers 57,907 frames. 396 clips include sound. Studio reported 244 available sheets, 534 posters and zero stale clips. Check the local receipts again after changing any inputs.
- The kinetic seek test compared seven GSAP scenes and a control at concurrency one and four, with 24 shuffled stills each. All passed the suite tolerance. Some rasterised frames differed at the pixel level.
- The original paper handset replaces a restricted sample. Retain third-party model and lighting credits in any review export. Check rights for the final selection and for any replacement footage.
- One Sentence uses an original illustrated character with timed cues. A recorded speaker, foreground matte and dialogue mix still need a production test. The interface work uses authored demonstrations. Test a second subject, genuine captures and revised copy before commissioning a particular treatment.
- A gallery clip documents one configuration. Companion layers depend on their partners. The eight continuity studies demonstrate specific compositions. No blind audience verdict, second GPU comparison, projection check or festival acceptance has been recorded. Keep the review files separate from cinema deliverables.
