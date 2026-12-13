import { liveItems } from "./live/LiveShot";
import { LightForm } from "./LightForm";
import {
  lightFormStock,
  lightFormFrames,
  lightFormSchema,
  lightFormCues,
  lightFormKinds,
  type LightFormKind,
} from "./light-form-plan";
import { defineItem, type LibraryItem } from "../types";
import {
  AUDIO_PULSE_DEMO_FRAMES,
  AudioPulseDemo,
  audioPulseDemoCues,
  audioPulseDemoDefaults,
  audioPulseDemoSchema,
} from "./AudioPulseDemo";
import { CrtTapePreview, crtTapeCues, crtTapeDefaults, crtTapeSchema } from "./CrtTape";
import { DOT_FIELD_FRAMES, DotField, dotFieldCues, dotFieldDefaults, dotFieldSchema } from "./DotField";
import {
  SCATTER_FIELD_FRAMES,
  ScatterField,
  scatterFieldCues,
  scatterFieldDefaults,
  scatterFieldSchema,
} from "./ScatterField";
import { SYMBOL_DISC_FRAMES, SymbolDisc, symbolDiscCues, symbolDiscDefaults, symbolDiscSchema } from "./SymbolDisc";
import { FilmDamagePreview, filmDamageDefaults, filmDamageSchema } from "./FilmDamage";
import {
  GRADE_STEP_FLASH_FRAMES,
  GradeStepFlashPreview,
  gradeStepFlashDefaults,
  gradeStepFlashPreviewCues,
  gradeStepFlashSchema,
} from "./GradeStepFlash";
import {
  HALFTONE_IMAGE_FRAMES,
  HalftoneImage,
  halftoneImageCues,
  halftoneImageDefaults,
  halftoneImageSchema,
} from "./HalftoneImage";
import { ORBIT_RING_FRAMES, OrbitRingPreview, orbitRingCues, orbitRingDefaults, orbitRingSchema } from "./OrbitRing";
import { GATHER_SEAL_FRAMES, GatherSeal, gatherSealCues, gatherSealSchema } from "./GatherSeal";
import { IMPACT_SPLIT_FRAMES, ImpactSplit, impactSplitCues, impactSplitSchema } from "./ImpactSplit";
import {
  PAPER_COLLAGE_FRAMES,
  PaperCollage,
  paperCollageCues,
  paperCollageDefaults,
  paperCollageSchema,
} from "./PaperCollage";
import { RIPPLE_DRAIN_FRAMES, RippleDrainPreview, rippleDrainCues, rippleDrainSchema } from "./RippleDrain";
import {
  SUBJECT_OCCLUSION_FRAMES,
  SubjectOcclusion,
  subjectOcclusionCues,
  subjectOcclusionDefaults,
  subjectOcclusionSchema,
} from "./SubjectOcclusion";

import {
  PrintRegistration,
  printRegistrationCues,
  printRegistrationDefaults,
  printRegistrationSchema,
} from "./PrintRegistration";
import { reelItemsIn } from "../reel";

const studies: Record<LightFormKind, [string, string, string[]]> = {
  iris: [
    "Escapement",
    "An articulated copper iris changes diameter as the viewpoint crosses its axis. Match its opening to a dial or introduce a precision mechanism.",
    ["metal", "mechanical", "macro"],
  ],
  silk: [
    "Shot silk",
    "A violet warp twists across the light. Follow a change of tension or the release of a knot.",
    ["thread", "textile", "twist"],
  ],
  relief: [
    "Survey plate",
    "Contour lines uncover a ridge and its moving crest. Use as an illustrative chapter break, never as geographic evidence.",
    ["map", "paper", "illustration"],
  ],
  prism: [
    "Prismatic return",
    "A green glass braid turns through its own reflection. Carry a closed outline between two related ideas.",
    ["glass", "refraction", "knot"],
  ],
  resonance: [
    "Standing wave",
    "A cloud of suspended points contracts into nodes, then expands. A visual metaphor for rhythm, independent of audio samples.",
    ["particles", "rhythm", "wave"],
  ],
  tide: [
    "Under current",
    "Warm filaments curl into a travelling wake. Move from a static frame to a broad sweep without strobing.",
    ["current", "fluid", "wave"],
  ],
};
import { Optical } from "./optical/Optical";
import { kinds, opticalStock, opticalSchema, frames, profiles, opticalCues } from "./optical/plan";

import { ReelStudy } from "./reel-studies/ReelStudy";
import {
  modes as studyModes,
  profiles as studyProfiles,
  studyDefaults,
  studySchema,
  studyCues,
} from "./reel-studies/plan";

const own: LibraryItem[] = [
  ...liveItems,
  ...studyModes.map((mode) => {
    const profile = studyProfiles[mode];
    const defaults = studyDefaults(mode);
    return defineItem({
      id: "reel-" + mode,
      category: "effects",
      title: profile.title,
      description: profile.description,
      tags: ["reel", "shorts", "vertical", "footage", ...mode.split("-")],
      component: ReelStudy,
      schema: studySchema,
      defaultProps: defaults,
      durationInFrames: defaults.lengthFrames,
      durationForProps: (p) => p.lengthFrames,
      formats: ["vertical"],
      importPath: "src/motion/library/effects/reel-studies/ReelStudy",
      usage: `<ReelStudy {...studyDefaults("${mode}")} plate="take/%03d.jpg" matte="mask/%03d.png" clean="room.jpg" />. Frame sequences under public/. See docs/reel-studies.md for inputs and timing.`,
      inspiredBy: [`User-supplied editing study ${profile.source}, visual technique only. See docs/reel-studies.md.`],
      cues: studyCues,
    });
  }),
  ...kinds.map((kind) =>
    defineItem({
      id: "optical-" + kind,
      category: "effects",
      title: profiles[kind][0] + " · " + kind,
      description: profiles[kind][1],
      tags: [kind, "optical", "material", "cinematic", kind === "type" ? "title" : "plate"],
      component: Optical,
      schema: opticalSchema,
      defaultProps: opticalStock(kind),
      durationInFrames: frames,
      formats: ["landscape", "vertical", "square"],
      importPath: "src/motion/library/effects/optical/Optical",
      usage:
        "<Optical {...props} lengthFrames={shotFrames} />. Use WebGL 2 or a local plate. Energy follows light intensity or movement. See docs/optical-lab.md.",
      cues: opticalCues,
    }),
  ),
  ...lightFormKinds.map((form) =>
    defineItem({
      id: "light-form-" + form,
      category: "effects",
      title: studies[form][0],
      description: studies[form][1],
      tags: studies[form][2],
      component: LightForm,
      schema: lightFormSchema,
      defaultProps: lightFormStock(form),
      durationInFrames: lightFormFrames,
      formats: ["landscape", "vertical", "square"],
      importPath: "src/motion/library/effects/LightForm",
      usage:
        "<LightForm {...props} lengthFrames={shotFrames} />. Keep an integer number of turns for a seamless loop. Use align to leave space for type.",
      cues: lightFormCues,
    }),
  ),

  defineItem({
    id: "print-registration",
    category: "effects",
    title: "Four-colour print registration",
    description:
      "Four offset ink passes progressively register on a sheet to reveal a print title and line art. Use when the material of the picture calls for print.",
    tags: ["ink", "paper", "register", "print", "editorial"],
    component: PrintRegistration,
    schema: printRegistrationSchema,
    defaultProps: printRegistrationDefaults,
    durationInFrames: 85,
    formats: ["landscape"],
    importPath: "src/motion/library/effects/PrintRegistration",
    cues: printRegistrationCues,
  }),
  defineItem({
    id: "orbit-ring",
    category: "effects",
    title: "Orbit ring",
    description:
      "A ring of cells (a dot matrix of seeded glyphs, plain dots or rounded thumbnail cards) orbits a subject on a tipped ellipse with perspective, its back half passing behind the subject and its front half in front; it can arrive contracting from beyond the frame and leave by flying past the camera, expanding off every edge in about 12 frames (accelerating) so the subject is left alone and can be replaced by a headline. For a centred line or product that a world of things circles.",
    tags: [
      "orbit",
      "ring",
      "dot matrix",
      "glyphs",
      "thumbnails",
      "circle",
      "around",
      "fly past",
      "perspective",
      "hook",
      "carry",
    ],
    component: OrbitRingPreview,
    schema: orbitRingSchema,
    defaultProps: orbitRingDefaults,
    durationInFrames: ORBIT_RING_FRAMES,
    formats: ["landscape", "vertical", "square"],
    inspiredBy: [
      "design-reference/library/motionfly t13-orbit-ring-around-line, t14-ring-flies-past-frame (expands off all edges in 12 frames, power2.in; line alone 1 frame, then the headline)",
      "design-reference/library/airform frame-strobe-graphic-open (dot-matrix ring of character cells, about 0.55 of frame height)",
      "design-reference/library/muse t03 (icons orbiting inside a dome)",
    ],
    importPath: "src/motion/library/effects/OrbitRing",
    usage:
      'import { OrbitRing, orbitRingDefaults, orbitGoneAt } from "src/motion/library/effects/OrbitRing"; <OrbitRing {...orbitRingDefaults} ground="transparent" flyAt={cut - 12}>{subject}</OrbitRing>. shape="card" images={[...]} for thumbnails; enterAt={-1} flyAt={-1} for a ring that only turns.',
    cues: (props) => orbitRingCues(props as Parameters<typeof orbitRingCues>[0]),
  }),
  defineItem({
    id: "grade-step-flash",
    category: "effects",
    title: "Grade-step flash on a held plate",
    description:
      "A held plate leaves through whole-frame grade steps of one to three frames each (by default monochrome 3, negative 2, a two-token duotone with an RGB fringe 2, then the cut) and the next plate enters on one negative frame; steps can also be polarity, halftone, a ground blink (flat ground, the subject in light dots), a white bleach decaying over the step, a sine wave displacement in bands, the subject darkened on black, a supplied subject matte tinted (an x-ray: `src` artwork, or `matteSrc` the plate subject's alpha cut-out masking the plate into a tinted negative; make it free and local with `pnpm matte`), or any ground and ink colour with or without the plate (a content-free flash, an inverted title); presets PAPER_BLEACH_ENTER, ABDULAH_WAVE_EXIT, GOJIBERRY_DARK_EXIT, gojiberryXrayExit(src), gojiberryXrayFromCutout(matteSrc) and NOWAK_STROBE_ENTER replay the references' frames. A plate can arrive in seeded horizontal slices jumping sideways that resolve in about 10 frames, its first frame polarity-flipped (`chaos` 1 re-rolls the bands each step, the jumpier look, which then needs a FLASH_RISK check). The cut as an event without a wipe. Default timing stays within three flashes a second (WCAG 2.3.1); keep one such event per second.",
    tags: [
      "grade",
      "flash",
      "negative",
      "invert",
      "duotone",
      "monochrome",
      "polarity",
      "glitch",
      "slice",
      "cut",
      "transition",
      "frame-exact",
      "ground blink",
      "bleach",
      "white flash",
      "wave",
      "x-ray",
      "strobe",
    ],
    component: GradeStepFlashPreview,
    schema: gradeStepFlashSchema,
    defaultProps: gradeStepFlashDefaults,
    durationInFrames: GRADE_STEP_FLASH_FRAMES,
    formats: ["landscape", "vertical", "square"],
    inspiredBy: [
      "design-reference/library/airform techniques.json grade-step-on-held-plate (mono 3f, negative 2f, cream duotone + fringe 2f, enter on 1 negative frame; measured F71-F79)",
      "design-reference/library/abdulah t03-light-leak-flash-cut, t06-inset-box-wipe (duotone flash), t10-glitch-exit 21.13-21.33 s (dot screen 1, plate 1, dot screen 2, sine wave with RGB split 2, cut: F634-F640)",
      "design-reference/library/gojiberry polarity-slice-glitch, flash-frame-subject-swap 8.2-13.83 s (subject darkened on black 4 frames F492-F495, cyan x-ray matte 4 frames F644-F647, steps)",
      "design-reference/library/nowakdesign polarity-strobe-title 0-0.87 s (navy, black, white 3 frames each, title at F11, inverted to white with tinted type F16-F22, RGB split F24-F25), ground-blink (3-frame navy ground, halftone foreground)",
      "design-reference/library/paper-style parts-converge-flash 23.5-24.3 s (the swap under a white bleach: near white 1 frame F717, back over 2)",
    ],
    importPath: "src/motion/library/effects/GradeStepFlash",
    usage:
      "import { GradeStepFlash, GradeLayer } from \"src/motion/library/effects/GradeStepFlash\"; <GradeStepFlash exitAt={cut}>{plateA}</GradeStepFlash>, then in <Sequence from={cut}> <GradeStepFlash enterAt={0}>{plateB}</GradeStepFlash>; slice={{ at: 0, frames: 11, bands: 9, offset: 0.2, flipFrames: 1, hold: 2, chaos: 0, seed }} for a sliced entrance. Steps: { grade: mono|negative|polarity|duotone|halftone|ground|bleach|wave|darken|matte|colour, frames, fringe, ground?, ink?, content?, src?, matteSrc? } (colour: ground and ink, content false for a flat flash; matte: src of a white-on-black subject picture, or matteSrc of the plate subject's alpha cut-out at the plate's size); presets in flash-plan.ts. A slice renders the plate once per band: keep sound outside.",
    cues: (props) => gradeStepFlashPreviewCues(props as Parameters<typeof gradeStepFlashPreviewCues>[0]),
  }),
  defineItem({
    id: "halftone-image",
    category: "effects",
    title: "Halftone image",
    description:
      "Re-renders a photo or clip (or any children) as a two-colour halftone dot screen, each dot's area following the picture's darkness: ink dots on a paper ground, a dot size that can settle from coarse to fine, an optional slow screen crawl and push-in, a dot and ground colour cycle on a frame cadence (`inks`, every 5 frames at the fastest), and a dissolve back to the photo on a cue. For a portrait, crowd or object treated as print; distinct from texture-overlay, which lays a screen over the picture instead of rebuilding it.",
    tags: ["halftone", "dots", "print", "duotone", "screen", "portrait", "treatment", "editorial", "resolve", "photo"],
    component: HalftoneImage,
    schema: halftoneImageSchema,
    defaultProps: halftoneImageDefaults,
    durationInFrames: HALFTONE_IMAGE_FRAMES,
    formats: ["landscape", "vertical", "square"],
    inspiredBy: [
      "design-reference/library/context-dev t01-stepped-push-into-crowd (blue halftone portrait grid), t04-halftone-resolves-to-photo (6-frame sine.inOut dissolve)",
      "design-reference/library/abdulah t10-glitch-exit (dot-screen grade), t13-dot-screen-treatment 25.73-26.73 s (dot colour yellow, magenta, grey at F772, F782, F792: every 10 frames, steps(1); `inks`, `inkEvery`)",
      "design-reference/library/nowakdesign ground-blink (foreground re-rendered as halftone dots)",
    ],
    importPath: "src/motion/library/effects/HalftoneImage",
    usage:
      'import { HalftoneImage, Halftone } from "src/motion/library/effects/HalftoneImage"; <HalftoneImage {...halftoneImageDefaults} src="projects/<id>/assets/portrait.jpg" resolveAt={-1} />, or <Halftone dotSize={12} angle={45} push={0} ink ground dotsOn="dark" gain={1.15} resolveAt={-1} resolveFrames={6}>{anyLayer}</Halftone>. dotsOn="light" for a lit subject on a dark ground. Colour cycle: {...halftoneImageDefaults, ...halftoneInkCyclePreset} (abdulah: yellow, magenta, grey on black every 10 frames).',
    cues: (props) => halftoneImageCues(props as Parameters<typeof halftoneImageCues>[0]),
  }),
  defineItem({
    id: "ripple-drain",
    category: "effects",
    title: "Ripple drain",
    description:
      "A colour flood that covers the frame drains as concentric rings leaving one point, two tints alternating between them, and the next scene appears inside the last ring: a flood that ends on a new scene without a wipe. Wrap the next scene in `<RippleDrain drainAt flood tints originX originY rings staggerFrames ringFrames floodContent>`; put the origin on the element that caused the flood.",
    tags: ["flood", "ripple", "rings", "drain", "carry", "reveal", "colour", "scene change", "onetake"],
    component: RippleDrainPreview,
    schema: rippleDrainSchema,
    defaultProps: {
      drainAt: 30,
      flood: "#2F4BFF",
      tints: ["#9DB0FF", "#5A72FF"],
      originX: 0.5,
      originY: 0.62,
      rings: 3,
      staggerFrames: 5,
      ringFrames: 36,
      word: "Flood",
    },
    durationInFrames: RIPPLE_DRAIN_FRAMES,
    formats: ["landscape", "vertical", "square"],
    inspiredBy: [
      "onetake lib/motion.js ripple and the ebb-15s case (feitangyuan/onetake, PolyForm Noncommercial 1.0.0; idea only)",
    ],
    importPath: "src/motion/library/effects/RippleDrain",
    usage: 'import { RippleDrain, rippleDrainCues, rippleDrainDone } from "src/motion/library/effects/RippleDrain"',
    cues: (props) => rippleDrainCues(props as Parameters<typeof rippleDrainCues>[0]),
  }),
  defineItem({
    id: "film-damage",
    category: "effects",
    title: "Projected film damage",
    description:
      "Ages any shot into an old projected print: gate weave, exposure flicker, scratches that live a few frames, dust and a hair in the gate, edges burning brown, silver or sepia tone and coarse grain. For an archive, a flashback or a silent-film world; wrap the shot, not the whole film.",
    tags: [
      "film",
      "archive",
      "silent film",
      "vintage",
      "scratches",
      "dust",
      "gate weave",
      "flicker",
      "sepia",
      "flashback",
      "lemo-opuscar",
    ],
    component: FilmDamagePreview,
    schema: filmDamageSchema,
    defaultProps: filmDamageDefaults,
    durationInFrames: 90,
    formats: ["landscape", "vertical", "square"],
    inspiredBy: [
      "lemo-opuscar styles/silent-film/demo/engine/film.js FilmPost and damage() (LemoLab, MIT; parameters and formulas ported to DOM/SVG)",
    ],
    importPath: "src/motion/library/effects/FilmDamage",
    usage:
      'import { FilmDamage } from "src/motion/library/effects/FilmDamage"; <FilmDamage strength={0.6} sepia={0.15}>{shot}</FilmDamage>. monochrome={0} keeps colour; crank above 1 for hand-cranked flicker. Keep <Audio> outside.',
    sparing:
      "Fake age is a stock filter. Justified only when the film's world is an archive, a flashback or silent cinema, and then for the shots that belong to that world, never as texture on a modern product film.",
    cues: () => [],
  }),
  defineItem({
    id: "crt-tape",
    category: "effects",
    title: "CRT and videotape",
    description:
      "Plays any shot off videotape on a CRT: chroma smeared with red shifted right, scanlines and an RGB grille, phosphor glow, darker corners and signal noise, with an optional power-on (a dot stretches into a line and opens) and tracking tears on given frames. For found footage, a recording inside the story or an 80s world.",
    tags: [
      "crt",
      "vhs",
      "videotape",
      "scanlines",
      "retro",
      "80s",
      "found footage",
      "tracking",
      "power on",
      "glitch",
      "lemo-opuscar",
    ],
    component: CrtTapePreview,
    schema: crtTapeSchema,
    defaultProps: crtTapeDefaults,
    durationInFrames: 105,
    formats: ["landscape", "vertical", "square"],
    inspiredBy: [
      "lemo-opuscar core/post/crt.js makePost (LemoLab, MIT; WebGL passes rebuilt as SVG filters and overlays)",
    ],
    importPath: "src/motion/library/effects/CrtTape",
    usage:
      'import { CrtTape, crtTapeCues } from "src/motion/library/effects/CrtTape"; <CrtTape powerOn={18} tearAt={[cutFrame]}>{shot}</CrtTape>. scan={0} grille={0} leaves only bleed and glow. glow renders the children twice: keep <Audio> outside.',
    sparing:
      "Retro screen texture reads as a stock overlay. Justified when the shot is a screen or a tape inside the story (an archive clip, a found recording, an 80s world), with the tears placed on cuts or hits, never as decoration on a modern UI.",
    cues: (props) => crtTapeCues(props as Parameters<typeof crtTapeCues>[0]),
  }),
  defineItem({
    id: "impact-split",
    category: "effects",
    title: "Impact split",
    description:
      "A subject (the accent dot) hops onto a headline and lands: the glyphs are pushed apart from the hit, bounce by their distance from it and rejoin while the dot squashes and stays on top. Contact as the event, for a hook or a wordmark that the film's subject arrives on. `<ImpactSplit text hitFrame hopFrames hitAt />`; the math (`impactSplit`, `hop`, `impact`) is in effects/contact-math for your own lander.",
    tags: ["impact", "contact", "landing", "split", "bounce", "squash", "headline", "wordmark", "caused", "onetake"],
    component: ImpactSplit,
    schema: impactSplitSchema,
    defaultProps: {
      text: "Knock on",
      hitFrame: 34,
      hopFrames: 18,
      ground: "#F3F2EE",
      ink: "#121212",
      accent: "#FF5A2C",
      widthShare: 0.7,
      hitAt: 0.52,
      fontWeight: 700,
    },
    durationInFrames: IMPACT_SPLIT_FRAMES,
    formats: ["landscape", "vertical", "square"],
    inspiredBy: [
      "onetake lib/motion.js impactSplit, hop, impact and the Pocket Weather Club case (feitangyuan/onetake, PolyForm Noncommercial 1.0.0; idea only)",
    ],
    importPath: "src/motion/library/effects/ImpactSplit",
    cues: (props) => impactSplitCues(props as Parameters<typeof impactSplitCues>[0]),
  }),
  defineItem({
    id: "gather-seal",
    category: "effects",
    title: "Gather into a seal",
    description:
      "A cast of items scattered over the frame travels on fanned, staggered arcs into a ring while a disc grows and turns beneath them, then the name rises under the seal: many things become one mark. The carry into an end card or lockup, instead of cutting to a logo. `<GatherSeal cast colours word gatherFrom gatherFrames />`; `gather` and `seal` are in effects/contact-math.",
    tags: ["gather", "lockup", "end card", "logo", "seal", "carry", "cast", "many to one", "onetake"],
    component: GatherSeal,
    schema: gatherSealSchema,
    defaultProps: {
      cast: ["Aa", "42", "{ }", "UI", "%", "+"],
      colours: ["#FF5A2C", "#2F4BFF", "#121212", "#1FA36B"],
      word: "Onebox",
      gatherFrom: 14,
      gatherFrames: 26,
      staggerFrames: 3,
      ground: "#F3F2EE",
      ink: "#121212",
      disc: "#E6E3DA",
      seed: 7,
    },
    durationInFrames: GATHER_SEAL_FRAMES,
    formats: ["landscape", "vertical", "square"],
    inspiredBy: [
      "onetake lib/motion.js gather and seal, Pocket Weather Club 10.05–11.5 s (feitangyuan/onetake, PolyForm Noncommercial 1.0.0; idea only)",
    ],
    importPath: "src/motion/library/effects/GatherSeal",
    cues: (props) => gatherSealCues(props as Parameters<typeof gatherSealCues>[0]),
  }),
  defineItem({
    id: "paper-collage-assemble",
    category: "effects",
    title: "Paper-collage assembly",
    description:
      "Editorial stop-motion paper collage: a flat paper colour field opens empty, then 3–6 cut-outs (halftone-printed photos and cardstock shapes, each with a cream keyline and a paper shadow) slide in, drop, unfold or unroll one by one on twos and snap into place, the shadow tightening as each is pressed down; the last frame holds the finished picture. A piece with `limb` (pivot, swing, period, step) is a puppet limb that swings about its pivot on twos or threes once landed (`paperCollageLimbPreset`). One visual metaphor for one spoken line, as B-roll under a voiceover. Pieces take your own rmbg cut-outs via `src`.",
    tags: [
      "collage",
      "paper",
      "cut-out",
      "halftone",
      "stop-motion",
      "b-roll",
      "metaphor",
      "editorial",
      "assemble",
      "cardstock",
      "keyline",
      "gbro",
    ],
    component: PaperCollage,
    schema: paperCollageSchema,
    defaultProps: paperCollageDefaults,
    durationInFrames: PAPER_COLLAGE_FRAMES,
    formats: ["vertical"],
    inspiredBy: [
      "gbro-collage-broll SKILL.md style signature and assembly order (pyang5166/gbro-collage-broll, Apache-2.0; prompt-only, look rebuilt as layers)",
      "design-reference/library/paper-style sticker-cutouts (one-limb puppet motion), stepped-object-motion 37.2-37.45 s (changes only on F1117, F1119, F1122, F1125, F1127: twos and threes)",
    ],
    importPath: "src/motion/library/effects/PaperCollage",
    usage:
      'import { PaperCollage, Halftone, KeylineFilter, collageLanding } from "src/motion/library/effects/PaperCollage"; craft notes in .agents/skills/motion-library/references/paper-collage.md',
    cues: (props) => paperCollageCues(props as Parameters<typeof paperCollageCues>[0]),
  }),
  defineItem({
    id: "dot-field",
    category: "effects",
    title: "Things become dots",
    description:
      "Each word of a line, or each card of a grid, fades as a flat disc pops in its place, left to right every few frames or in a ring widening from the centre (`stagger` radial, power1.in); then the discs hold, converge to a point (power2.in), merge into one blob, or flatten into a band that streams off the frame while a line of type appears in its wake. For many things reduced to one signal: tools, sources, people becoming data.",
    tags: [
      "dots",
      "particles",
      "grid",
      "words to dots",
      "radial",
      "converge",
      "stream",
      "merge",
      "abstraction",
      "data",
      "reveal",
      "transition",
    ],
    component: DotField,
    schema: dotFieldSchema,
    defaultProps: dotFieldDefaults,
    durationInFrames: DOT_FIELD_FRAMES,
    formats: ["landscape", "vertical", "square"],
    inspiredBy: [
      "design-reference/library/context-dev t11-cards-ripple-to-dots 14.13-14.90 s (cards to cobalt discs of three or four sizes on a ring from the grid centre over 23 frames, power1.in), t12-particles-write-the-line 15.0-16.93 s (converge to a point at frame right in 11 frames, power2.in, then a band streams right and off while the line types in its wake at x 0.14, 4.7% of height)",
      "design-reference/library/ace t05-dots-to-character-morph 0.05-0.3 s and 2.45-3.4 s (each word fades as a dot pops at its centre every 2-3 frames; dots converge accelerating and merge into one blob)",
    ],
    importPath: "src/motion/library/effects/DotField",
    usage:
      'import { DotField, dotFieldDefaults, dotFieldWordsPreset } from "src/motion/library/effects/DotField"; <DotField {...dotFieldDefaults} line="..." /> (grid to band), or {...dotFieldDefaults, ...dotFieldWordsPreset, text} for words to dots merging into one.',
    cues: (props) => dotFieldCues(props as Parameters<typeof dotFieldCues>[0]),
  }),
  defineItem({
    id: "scatter-field",
    category: "effects",
    title: "Scatter around a line",
    description:
      'A held line with things scattered around it: words, pictures or cards cut on at seeded, non-overlapping spots that keep clear of the line, each on its own frame or one every few frames, with no motion but a slow push-in on the page; or (`mode: "corners"`) four cards fly in to the corners in about 6 frames, brake without overshoot and drift slowly outward. For a sentence assembling as a constellation, a crowd of users gathering round a claim, or proof surrounding a line. Words stay inside the safe zone; pictures may sit past the edges.',
    tags: [
      "scatter",
      "constellation",
      "pop",
      "portraits",
      "crowd",
      "around a line",
      "corners",
      "cards",
      "drift",
      "proof",
      "social proof",
      "seeded",
    ],
    component: ScatterField,
    schema: scatterFieldSchema,
    defaultProps: scatterFieldDefaults,
    durationInFrames: SCATTER_FIELD_FRAMES,
    formats: ["landscape", "vertical", "square"],
    inspiredBy: [
      "design-reference/library/abdulah t08-scattered-words 19.40-20.33 s and 36.53-42.80 s (each word cut on at its own spot, no motion, no fade, staying until the shot ends), t19-portrait-pop-field 59.57-61.87 s (portraits 0.03-0.06 of width pop on exactly every 4 frames around the held line and off the edges, about 18; the page creeps in about 4% over 2 s, linear)",
      "design-reference/library/foren portrait-cards-drift 2.9-4.4 s and 15.9-16.63 s (four cards about 0.10-0.13 of width fly in to the corners in about 6 frames, power3.out, then drift slowly outward)",
    ],
    importPath: "src/motion/library/effects/ScatterField",
    usage:
      'import { ScatterField, scatterFieldDefaults, scatterFieldCornersPreset } from "src/motion/library/effects/ScatterField"; <ScatterField {...scatterFieldDefaults} line="..." items={[{ src: "projects/<id>/assets/p1.jpg", colour }, { text: "word", colour, at: 12 }]} />, or {...scatterFieldDefaults, ...scatterFieldCornersPreset, items}. Real people need licensed photos or the user\'s own.',
    cues: (props) => scatterFieldCues(props as Parameters<typeof scatterFieldCues>[0]),
  }),
  defineItem({
    id: "symbol-disc",
    category: "effects",
    title: "Symbol disc",
    description:
      'A disc carrying a symbol (a currency, an icon glyph): it rides in on a thick trail, settles in 5 frames (power3.out) and swaps glyph and fill on cue frames with no other motion while it drifts; or (`mode: "spin"`) it enters oversized at the frame edge, spins about its vertical axis past edge-on with a visible rim, a moving sheen and a speed smear, and lands face-on on its spot in 20 frames (power2.out), ready to carry into a card slot with `shared-element-carry`. For a value that changes form (currencies, plans, states) or a coin-like object arriving.',
    tags: ["disc", "coin", "symbol", "currency", "icon", "swap", "spin", "trail", "glyph", "badge", "token"],
    component: SymbolDisc,
    schema: symbolDiscSchema,
    defaultProps: symbolDiscDefaults,
    durationInFrames: SYMBOL_DISC_FRAMES,
    formats: ["landscape", "vertical", "square"],
    inspiredBy: [
      "design-reference/library/foren mirrored-symbol-trail 12.43-14.70 s (a pastel disc about 0.18 of frame height on a thick yellow trail of its width, settling in 5 frames, power3.out, then drifting; symbol and fill swap after 17 frames, and after 16 on the mirrored shot)",
      "design-reference/library/polymarket object-into-slot 6.5-7.2 s (a disc enters oversized at the right edge under motion blur, spins about its vertical axis past edge-on, decelerates and lands on a card's icon slot in about 20 frames, power2.out)",
    ],
    importPath: "src/motion/library/effects/SymbolDisc",
    usage:
      'import { SymbolDisc, symbolDiscDefaults, symbolDiscSpinPreset } from "src/motion/library/effects/SymbolDisc"; <SymbolDisc {...symbolDiscDefaults} symbols={[{ glyph, fill, ink }]} swaps={[cueA, cueB]} />, or {...symbolDiscDefaults, ...symbolDiscSpinPreset} landing at x, y; hand the landed disc to shared-element-carry for the slot.',
    cues: (props) => symbolDiscCues(props as Parameters<typeof symbolDiscCues>[0]),
  }),
  defineItem({
    id: "subject-occlusion",
    category: "effects",
    title: "Title behind the subject",
    description:
      "Text behind the subject: a big fitted title rises into the picture's depth, passing behind a person or product while the plate's subject stays in front, cut out by its matte frame by frame (a still or a clip; the subject layer is the same plate masked, so nothing seams). The matte comes from `pnpm matte` (free, local); with no plate the block draws its own bust so it previews alone. For a hook or chapter title over a portrait or hero product shot where the words should feel inside the scene, not pasted on.",
    tags: [
      "text behind subject",
      "depth",
      "occlusion",
      "matte",
      "cut-out",
      "title",
      "portrait",
      "hook",
      "person",
      "product",
      "layering",
    ],
    component: SubjectOcclusion,
    schema: subjectOcclusionSchema,
    defaultProps: subjectOcclusionDefaults,
    durationInFrames: SUBJECT_OCCLUSION_FRAMES,
    formats: ["vertical", "square", "landscape"],
    importPath: "src/motion/library/effects/SubjectOcclusion",
    usage:
      'pnpm matte --input public/projects/<id>/assets/shot.mp4 --out public/projects/<id>/matte/shot, then <SubjectOcclusion {...subjectOcclusionDefaults} plate="projects/<id>/assets/shot.mp4" matte="projects/<id>/matte/shot/cutout/frame-%05d.png" matteStart={receipt.input.startFrame} matteFrames={receipt.input.frames} sourceFps={receipt.input.fps} text="Title" />; a still: plate the image, matte its single <stem>.png. y about 0.3 puts the title behind a head.',
    cues: (props) => subjectOcclusionCues(props as Parameters<typeof subjectOcclusionCues>[0]),
  }),
  defineItem({
    id: "audio-pulse-demo",
    category: "effects",
    title: "Audio-reactive pulse (curves demo)",
    description:
      "Shows motion following precomputed music curves from `pnpm audio:curves`: a mesh drifting faster with the bass and a word pulsing at most 3% on the kick, with meters for kick, low, energy and beat phase (synthetic 120 BPM fixture, no audio file). In a film, wrap the scene in `<AudioCurvesProvider src>` and set `react` on type-hero-word, kinetic-headline-build, mesh-gradient or ui-camera-read; only where the music is the subject, never as constant pumping.",
    tags: [
      "audio reactive",
      "music sync",
      "kick",
      "bass",
      "energy",
      "beat phase",
      "pulse",
      "curves",
      "visualiser",
      "drop",
    ],
    component: AudioPulseDemo,
    schema: audioPulseDemoSchema,
    defaultProps: audioPulseDemoDefaults,
    durationInFrames: AUDIO_PULSE_DEMO_FRAMES,
    formats: ["landscape", "vertical", "square"],
    importPath: "src/motion/library/effects/AudioPulseDemo",
    usage:
      'import { AudioCurvesProvider, useAudioCurve, AudioReactive, pulse } from "src/motion/sync"; <AudioCurvesProvider src="projects/<id>/pipeline/curves.json">{film}</AudioCurvesProvider> at the film root: blocks inside <Sequence from> read the film\'s frame without an offset; offsetFrames overrides it',
    cues: (props) => audioPulseDemoCues(props as Parameters<typeof audioPulseDemoCues>[0]),
  }),
];

/** This category's blocks and the Reel FX blocks of its category (src/motion/library/reel/). */
export const items: LibraryItem[] = [...own, ...reelItemsIn("effects")];
