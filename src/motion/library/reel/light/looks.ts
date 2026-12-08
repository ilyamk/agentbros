import { intentCurves, progress } from "../../../timing";

/**
 * Reel FX family D (light and grade): skin-safe grades as CSS filter chains. A look is an ordered list of filter
 * functions; `lookFilter(look, t)` moves every function from its identity toward the look's value, so easing a grade in
 * and out is one number. CSS filters have no white balance: hue-rotate turns skin green (positive) or magenta
 * (negative), so the looks keep |hue-rotate| tiny, sepia low and saturation moderate, and `applyLook` (the same maths
 * Chrome runs on the picture) lets tests prove a skin tone keeps its hue and never clips to white.
 */

export const LOOKS = ["moody", "bw", "warm", "cool", "pop"] as const;
export type Look = (typeof LOOKS)[number];

type FilterFn = "brightness" | "contrast" | "saturate" | "sepia" | "grayscale" | "hue-rotate";
type Step = readonly [FilterFn, number];

const IDENTITY: Record<FilterFn, number> = {
  brightness: 1,
  contrast: 1,
  saturate: 1,
  sepia: 0,
  grayscale: 0,
  "hue-rotate": 0,
};

/** Each look's filter chain at full strength, in the order Chrome applies it. */
export const LOOK_STEPS: Record<Look, readonly Step[]> = {
  // Low key: clearly darker, much flatter colour and harder contrast, a touch of warmth so skin stays alive in the
  // shadow. Strong on purpose: on a phone a gentle grade on a high-key shot passes unnoticed (about 30% darker on
  // light walls); harder contrast would clip fair skin toward yellow. `fx-mood-grade-vignette` closes the edges.
  moody: [
    ["saturate", 0.55],
    ["sepia", 0.06],
    ["contrast", 1.26],
    ["brightness", 0.64],
  ],
  // Silver print: no colour, a little punch.
  bw: [
    ["grayscale", 1],
    ["contrast", 1.14],
    ["brightness", 0.98],
  ],
  // Golden hour: sepia warms the whole frame, saturation brings skin back.
  warm: [
    ["sepia", 0.2],
    ["saturate", 1.12],
    ["contrast", 1.04],
  ],
  // Cool from restraint: warm tones lose saturation and a hair of hue toward blue, so skin reads paler, never green.
  cool: [
    ["saturate", 0.74],
    ["hue-rotate", -4],
    ["contrast", 1.06],
    ["brightness", 1.02],
  ],
  // Social pop: saturation and contrast, brightness left alone so faces never blow out.
  pop: [
    ["saturate", 1.28],
    ["contrast", 1.08],
  ],
};

const fmt = (fn: FilterFn, value: number) =>
  fn === "hue-rotate" ? `hue-rotate(${value.toFixed(2)}deg)` : `${fn}(${value.toFixed(4)})`;

/** The look's CSS filter at strength `t` (0 none, 1 full); "" at 0 so the camera layer skips the filter. */
export const lookFilter = (look: Look, t: number): string => {
  const k = Math.max(0, Math.min(1, t));
  if (k === 0) return "";
  return LOOK_STEPS[look].map(([fn, value]) => fmt(fn, IDENTITY[fn] + (value - IDENTITY[fn]) * k)).join(" ");
};

/**
 * An envelope that rises over `inFrames` (glide), holds and falls over `outFrames` (glide): the strength of a grade or
 * a light. 0 before frame 0 and from the last frame on, so the block's own end leaves the picture untouched.
 */
export const envelope = (frame: number, inFrames: number, holdFrames: number, outFrames: number): number => {
  if (frame < 0) return 0;
  if (frame < inFrames) return progress(frame, 0, inFrames, intentCurves.glide);
  const outAt = inFrames + holdFrames;
  if (frame < outAt) return 1;
  if (outFrames === 0) return frame < outAt + 1 ? 1 : 0;
  return 1 - progress(frame, outAt, outFrames, intentCurves.glide);
};

// --- The filter maths (Filter Effects 1, sRGB, clamped after every step), for tests and skin checks. ---

type Rgb = [number, number, number];
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const matrix = (m: readonly number[], [r, g, b]: Rgb): Rgb => [
  clamp01(m[0]! * r + m[1]! * g + m[2]! * b),
  clamp01(m[3]! * r + m[4]! * g + m[5]! * b),
  clamp01(m[6]! * r + m[7]! * g + m[8]! * b),
];

const saturateMatrix = (s: number) => [
  0.213 + 0.787 * s,
  0.715 - 0.715 * s,
  0.072 - 0.072 * s,
  0.213 - 0.213 * s,
  0.715 + 0.285 * s,
  0.072 - 0.072 * s,
  0.213 - 0.213 * s,
  0.715 - 0.715 * s,
  0.072 + 0.928 * s,
];

const applyStep = (rgb: Rgb, fn: FilterFn, v: number): Rgb => {
  switch (fn) {
    case "brightness":
      return rgb.map((c) => clamp01(c * v)) as Rgb;
    case "contrast":
      return rgb.map((c) => clamp01((c - 0.5) * v + 0.5)) as Rgb;
    case "saturate":
      return matrix(saturateMatrix(v), rgb);
    case "grayscale":
      return matrix(saturateMatrix(1 - Math.min(1, v)), rgb);
    case "sepia": {
      const a = 1 - Math.min(1, v);
      return matrix(
        [
          0.393 + 0.607 * a,
          0.769 - 0.769 * a,
          0.189 - 0.189 * a,
          0.349 - 0.349 * a,
          0.686 + 0.314 * a,
          0.168 - 0.168 * a,
          0.272 - 0.272 * a,
          0.534 - 0.534 * a,
          0.131 + 0.869 * a,
        ],
        rgb,
      );
    }
    case "hue-rotate": {
      const rad = (v * Math.PI) / 180;
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      return matrix(
        [
          0.213 + c * 0.787 - s * 0.213,
          0.715 - c * 0.715 - s * 0.715,
          0.072 - c * 0.072 + s * 0.928,
          0.213 - c * 0.213 + s * 0.143,
          0.715 + c * 0.285 + s * 0.14,
          0.072 - c * 0.072 - s * 0.283,
          0.213 - c * 0.213 - s * 0.787,
          0.715 - c * 0.715 + s * 0.715,
          0.072 + c * 0.928 + s * 0.072,
        ],
        rgb,
      );
    }
  }
};

/** A colour (0..1 channels) through the look at strength `t`, as the browser computes the filter chain. */
export const applyLook = (look: Look, rgb: Rgb, t = 1): Rgb => {
  const k = Math.max(0, Math.min(1, t));
  return LOOK_STEPS[look].reduce<Rgb>(
    (acc, [fn, value]) => applyStep(acc, fn, IDENTITY[fn] + (value - IDENTITY[fn]) * k),
    rgb,
  );
};

/** Hue in degrees (0..360) and saturation (0..1, HSV) of a colour. */
export const hueSat = ([r, g, b]: Rgb): { hue: number; sat: number } => {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d < 1e-6) return { hue: 0, sat: 0 };
  let hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hue *= 60;
  if (hue < 0) hue += 360;
  return { hue, sat: d / max };
};

/** Skin tones from fair to deep, lit and shaded (0..1 sRGB), for the skin-safety checks. */
export const SKIN_SAMPLES: readonly Rgb[] = [
  [0.96, 0.84, 0.76],
  [0.91, 0.74, 0.64],
  [0.83, 0.62, 0.5],
  [0.68, 0.47, 0.36],
  [0.5, 0.33, 0.25],
  [0.33, 0.21, 0.16],
];
