import { z } from "zod";
import type { Cue } from "../../types";

export const profiles = {
  orbit: {
    title: "Orbit",
    description: "Orbit four thumbnail prints around the subject, with the rear arc occluded.",
    word: "FIELD",
    source: "A01",
  },
  "couch-wall": {
    title: "Couch wall",
    description: "Pin staggered photo notes to a wall behind the seated subject.",
    word: "NOTES",
    source: "A02",
  },
  "ui-world": {
    title: "UI world",
    description: "Drop source frames into an editing panel while the presenter keeps the lower half.",
    word: "CLIPS",
    source: "A03",
  },
  "frame-break": {
    title: "Frame break",
    description: "Pull back into a social card while the cut-out stays above its upper edge.",
    word: "OUTSIDE",
    source: "A04",
  },
  "digital-zoom": {
    title: "Digital zoom",
    description: "Push into the anchor on the stressed word and settle into a tight crop.",
    word: "CLOSER",
    source: "A05",
  },
  "phone-mockup": {
    title: "Phone mockup",
    description: "Bring a tilted handset beside the presenter and open its action sheet.",
    word: "REVIEW",
    source: "A06",
  },
  checklist: {
    title: "Checklist",
    description: "Resolve a frosted task list one row at a time as the shot opens up.",
    word: "CHECK",
    source: "A07",
  },
  "headline-wall": {
    title: "Headline wall",
    description: "Build overlapping news clippings on two sides of a portrait.",
    word: "STORY",
    source: "A08",
  },
  "zoom-through": {
    title: "Zoom-through cut",
    description: "Accelerate through the frame with shutter trails and resolve on the second shot.",
    word: "THROUGH",
    source: "A09",
  },
  "chart-grow": {
    title: "Chart grow",
    description: "Trace a measured series behind the subject and follow its current point with a flare.",
    word: "SIGNAL",
    source: "A10",
  },
  "pull-back": {
    title: "Pull-back reveal",
    description: "Shrink the shot into a working editor with a progress rail and inspector.",
    word: "ASSEMBLY",
    source: "A11",
  },
  "green-screen": {
    title: "Green screen",
    description: "Replace the setting with a full-screen task board while keeping the speaker in front.",
    word: "TODAY",
    source: "A12",
  },
  "paper-cut": {
    title: "Paper cut",
    description: "Mount a white-edged cut-out on crayon paper and stamp mixed-stock letters.",
    word: "100%",
    source: "A13",
  },
  "doodle-boil": {
    title: "Doodle boil",
    description: "Redraw the subject contour and clapperboard on stepped hand-drawn exposures.",
    word: "TAKE",
    source: "A14",
  },
  vertigo: {
    title: "Vertigo",
    description: "Counter-zoom the background as the foreground presses towards the viewer.",
    word: "SHIFT",
    source: "A15",
  },
  "cover-story": {
    title: "Cover story",
    description: "Raise a high-contrast serif masthead from behind a portrait.",
    word: "EDIT",
    source: "A16",
  },
  "glass-type": {
    title: "Glass type",
    description: "Refract the background through a travelling bevelled word behind the subject.",
    word: "GLASS",
    source: "A17",
  },
  "live-cursor": {
    title: "Live cursor",
    description: "Drag a measurement frame over the subject with a spring-loaded pointer.",
    word: "SELECT",
    source: "B01",
  },
  "clone-row": {
    title: "Clone row",
    description: "Fan two pairs of time-offset silhouettes out from the lead subject.",
    word: "ECHO",
    source: "B02",
  },
  "day-dial": {
    title: "Day dial",
    description: "Unroll an analogue date wheel and rotate a contrasting day sector.",
    word: "FRI",
    source: "B03",
  },
  "predict-keys": {
    title: "Predict keys",
    description: "Build a prediction bar and light the pressed keys as a word is typed.",
    word: "EDIT",
    source: "B04",
  },
  "orbit-ring": {
    title: "Orbit ring",
    description: "Pass individual serif letters around the shoulders in a depth-sorted ellipse.",
    word: "ORBIT RING",
    source: "B05",
  },
  "code-body": {
    title: "Code body",
    description: "Sample subject luminance into variable-weight glyphs within its moving silhouette.",
    word: "CODE",
    source: "B06",
  },
  "post-wall": {
    title: "Post wall",
    description: "Populate a dense contact wall, scaling from one row into a complete archive.",
    word: "POSTS",
    source: "B07",
  },
  "letter-dive": {
    title: "Letter dive",
    description: "Fly through the counter of a letter, revealing a second image through the type.",
    word: "dive.",
    source: "B08",
  },
  "comment-drop": {
    title: "Comment drop",
    description: "Type a draft reply, submit it and settle it into the comment stack.",
    word: "EDIT",
    source: "B+",
  },
  "layer-explode": {
    title: "Layer explode",
    description: "Separate the background, subject, title and waveform into tilted depth planes.",
    word: "LAYERS",
    source: "B09",
  },
  "sketch-words": {
    title: "Sketch words",
    description: "Build the outline of a serif word and fill its contours with irregular hatching.",
    word: "words",
    source: "B10",
  },
  "blade-slice": {
    title: "Blade slice",
    description: "Shear the picture along a diagonal seam, briefly expose the cut and align the halves.",
    word: "CUT",
    source: "B11",
  },
  "head-stack": {
    title: "Head stack",
    description: "Land small paper labels above the head, then scatter them outwards.",
    word: "STACK",
    source: "B12",
  },
  "rack-focus": {
    title: "Rack focus",
    description: "Transfer sharpness between the subject and the background without changing scale.",
    word: "FOCUS",
    source: "B13",
  },
  banknote: {
    title: "Banknote",
    description: "Print a portrait in oval guilloché, then roll an edition number into register.",
    word: "EDITION",
    source: "B14",
  },
  "voice-note": {
    title: "Voice note",
    description: "Draw an audio message with a playback head and unfolding transcript.",
    word: "LISTEN",
    source: "B15",
  },
  "impact-frame": {
    title: "Impact frame",
    description: "Track the inked contour against radial speed lines, then return to the untreated picture.",
    word: "IMPACT",
    source: "B16",
  },
  "dolly-zoom": {
    title: "Dolly zoom",
    description: "Drive the room in while the face retains its size, then return to the source.",
    word: "DEPTH",
    source: "B17",
  },
  "press-front": {
    title: "Press front",
    description: "Assemble a newspaper front page around an engraved moving portrait.",
    word: "THE EDIT",
    source: "B18",
  },
  "paper-tear": {
    title: "Paper tear",
    description: "Open a fibrous split down the printed page and curl both halves off the picture.",
    word: "THE EDIT",
    source: "B19",
  },
  "blow-away": {
    title: "Blow away",
    description: "Erode the subject along a travelling edge and advect sampled fragments into the clean plate.",
    word: "DUST",
    source: "B20",
  },
} as const;
export type Study = keyof typeof profiles;
export const modes = Object.keys(profiles) as Study[];
/** Observed starts on a 30 fps presentation clock. End points exclude the unrelated social end slate. */
export const referenceStarts = {
  A: [0, 21, 47, 75, 102, 133, 162, 188, 218, 256, 282, 319, 349, 374, 410, 441, 472, 488],
  B: [0, 38, 72, 101, 137, 171, 201, 231, 261, 383, 419, 454, 485, 516, 551, 583, 609, 633, 645, 678, 722, 780],
} as const;
export function referenceWindow(mode: Study) {
  const series = profiles[mode].source[0] as keyof typeof referenceStarts;
  const markers = referenceStarts[series];
  const i = modes.filter((key) => profiles[key].source.startsWith(series)).indexOf(mode);
  return { series, from: markers[i]!, until: markers[i + 1]! };
}

export function sequenceWindow(mode: Study, fps: number) {
  const { from, until } = referenceWindow(mode);
  const start = Math.round((from * fps) / 30);
  return { start, lengthFrames: Math.round((until * fps) / 30) - start };
}

const path = z
  .string()
  .max(400)
  .regex(/^(?!.*(?:^|\/)\.\.(?:\/|$))(?!\/)[^:\\?#]*$/);
const noMask = new Set<Study>([
  "digital-zoom",
  "phone-mockup",
  "zoom-through",
  "pull-back",
  "live-cursor",
  "predict-keys",
  "letter-dive",
  "blade-slice",
]);
export const needsMask = (mode: Study) => !noMask.has(mode);
export const studyInput = z.object({
  mode: z.enum(modes as [Study, ...Study[]]),
  word: z.string().trim().min(1).max(24),
  guide: z.string().trim().max(38).default(""),
  lines: z
    .array(z.string().trim().min(1).max(42))
    .min(3)
    .max(8)
    .default(["Select the take", "Shape the story", "Check the cut"]),
  accent: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .default("#E2F96D"),
  paper: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .default("#F3EDDE"),
  ink: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .default("#142420"),
  plate: path.default(""),
  matte: path.default(""),
  clean: path.default(""),
  next: path.default(""),
  images: z.array(path.min(1)).max(24).default([]),
  sourceStart: z.number().int().min(0).default(0),
  sourceFps: z.number().min(1).max(240).default(30),
  sourceFrames: z.number().int().min(1).max(1000000).default(90),
  lengthFrames: z.number().int().min(2).max(900).default(72),
  focusX: z.number().min(0.05).max(0.95).default(0.5),
  focusY: z.number().min(0.08).max(0.84).default(0.3),
  value: z.number().int().min(0).max(99999999).default(128),
  samples: z
    .array(z.number().min(0).max(1))
    .min(4)
    .max(256)
    .default([0.18, 0.43, 0.32, 0.49, 0.28, 0.57, 0.78, 0.68, 0.86, 0.93]),
  seed: z.number().int().min(0).max(999999).default(17),
});
export const studySchema = studyInput
  .refine((p) => !p.matte || Boolean(p.plate), {
    path: ["plate"],
    message: "Supply the matching plate with an alpha matte.",
  })
  .refine((p) => !p.plate || !needsMask(p.mode) || Boolean(p.matte), {
    path: ["matte"],
    message: "This treatment needs a matching alpha matte for the supplied plate.",
  });
export type StudyProps = z.infer<typeof studySchema>;
export const studyDefaults = (mode: Study) => studySchema.parse({ mode, word: profiles[mode].word });
export const clamp = (v: number) => Math.max(0, Math.min(1, v));
export const range = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const smooth = (t: number, a: number, b: number) => {
  const x = range(t, a, b);
  return x * x * (3 - 2 * x);
};
export const imageAt = (pattern: string, frame: number) =>
  pattern.replace(/%0?([1-9]?)d/, (_, digits: string) => String(frame).padStart(Number(digits), "0"));
export const sourceFrame = (
  p: Pick<StudyProps, "sourceStart" | "sourceFrames" | "sourceFps">,
  f: number,
  fps: number,
) => p.sourceStart + Math.min(p.sourceFrames - 1, Math.max(0, Math.floor((f * p.sourceFps) / fps)));
export function studyCues(p: StudyProps): Cue[] {
  const cut = ["zoom-through", "blade-slice", "paper-tear", "letter-dive", "impact-frame"].includes(p.mode);
  const press = ["predict-keys", "live-cursor", "checklist", "comment-drop"].includes(p.mode);
  const at = p.mode === "impact-frame" ? 0.35 : cut ? 0.5 : press ? 0.62 : 0.48;
  return [
    {
      frame: Math.round((p.lengthFrames - 1) * at),
      kind: cut ? "cut" : press ? "click" : "land",
      sfx: press ? "click" : p.mode === "impact-frame" ? "impact" : cut ? "whoosh" : "none",
      weight: "hero",
      label: profiles[p.mode].title,
    },
  ];
}
