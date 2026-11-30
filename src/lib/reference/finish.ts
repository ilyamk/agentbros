import { decodeFrames, type VideoInfo } from "../vision/media";
import {
  ReferenceFinishSchema,
  type FinishChroma,
  type FinishFlicker,
  type FinishNoise,
  type FinishRecipe,
  type FinishTone,
  type ReferenceFinish,
  type ReferenceMotion,
  type ReferenceShots,
} from "../../types/reference";

// The finish layer: what a picture's surface does to perception (grade, grain or print texture, colour fringes,
// crispness, vignette, cadence), measured with ffmpeg frames only so a render is measured the same way.

export type Frame = { width: number; height: number; data: Buffer | Uint8Array };

const round = (value: number, digits = 2) => Number(value.toFixed(digits));
const TONE_WIDTH = 320;
const SHARP_WIDTH = 640;
/** Noise and fringes need source pixels: a downscale averages grain away. Wider sources are read at this width. */
const NOISE_MAX_WIDTH = 1280;
const BLOCK = 16;
const MAX_SHIFT = 4;
const TONE_HZ = 2;
const MAX_PAIRS = 48;

const median = (values: number[]) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};
const spread = (values: number[]) => {
  if (values.length < 2) return 0;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
};

function luma(frame: Frame): Float32Array {
  const out = new Float32Array(frame.width * frame.height);
  for (let index = 0; index < out.length; index++) {
    const offset = index * 3;
    out[index] = 0.2126 * frame.data[offset]! + 0.7152 * frame.data[offset + 1]! + 0.0722 * frame.data[offset + 2]!;
  }
  return out;
}

function channel(frame: Frame, which: 0 | 1 | 2): Float32Array {
  const out = new Float32Array(frame.width * frame.height);
  for (let index = 0; index < out.length; index++) out[index] = frame.data[index * 3 + which]!;
  return out;
}

/** Box blur of radius r through an integral image. */
function boxBlur(values: Float32Array, width: number, height: number, radius: number): Float32Array {
  const integral = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += values[y * width + x]!;
      integral[(y + 1) * (width + 1) + x + 1] = integral[y * (width + 1) + x + 1]! + row;
    }
  }
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width, x + radius + 1);
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(height, y + radius + 1);
      const sum =
        integral[y1 * (width + 1) + x1]! -
        integral[y0 * (width + 1) + x1]! -
        integral[y1 * (width + 1) + x0]! +
        integral[y0 * (width + 1) + x0]!;
      out[y * width + x] = sum / ((x1 - x0) * (y1 - y0));
    }
  return out;
}

/** Tone of one frame (decode at about 320 px wide); `sharpFrame` (about 640 px) gives the crispness. */
export function frameTone(frame: Frame, sharpFrame: Frame = frame): FinishTone {
  const y = luma(frame);
  const histogram = new Array<number>(256).fill(0);
  let saturation = 0;
  let lit = 0;
  for (let index = 0; index < y.length; index++) {
    histogram[Math.min(255, Math.max(0, Math.round(y[index]!)))]!++;
    const offset = index * 3;
    const r = frame.data[offset]!;
    const g = frame.data[offset + 1]!;
    const b = frame.data[offset + 2]!;
    const high = Math.max(r, g, b);
    if (high > 20) {
      saturation += (high - Math.min(r, g, b)) / high;
      lit++;
    }
  }
  const percentile = (share: number) => {
    let cumulative = 0;
    for (let value = 0; value < 256; value++) {
      cumulative += histogram[value]!;
      if (cumulative >= share * y.length) return value;
    }
    return 255;
  };
  const p = [0.01, 0.05, 0.5, 0.95, 0.99].map(percentile) as [number, number, number, number, number];
  const crushed = histogram.slice(0, 7).reduce((sum, value) => sum + value, 0) / y.length;
  const clipped = histogram.slice(249).reduce((sum, value) => sum + value, 0) / y.length;
  const region = (x0: number, x1: number, y0: number, y1: number) => {
    let sum = 0;
    let count = 0;
    for (let row = Math.floor(y0 * frame.height); row < Math.ceil(y1 * frame.height); row++)
      for (let column = Math.floor(x0 * frame.width); column < Math.ceil(x1 * frame.width); column++) {
        sum += y[row * frame.width + column]!;
        count++;
      }
    return count ? sum / count : 0;
  };
  const corners =
    (region(0, 0.125, 0, 0.125) +
      region(0.875, 1, 0, 0.125) +
      region(0, 0.125, 0.875, 1) +
      region(0.875, 1, 0.875, 1)) /
    4;
  const centre = region(0.375, 0.625, 0.375, 0.625);
  const sharpLuma = luma(sharpFrame);
  let laplacian = 0;
  for (let row = 1; row < sharpFrame.height - 1; row++)
    for (let column = 1; column < sharpFrame.width - 1; column++) {
      const at = row * sharpFrame.width + column;
      laplacian += Math.abs(
        4 * sharpLuma[at]! -
          sharpLuma[at - 1]! -
          sharpLuma[at + 1]! -
          sharpLuma[at - sharpFrame.width]! -
          sharpLuma[at + sharpFrame.width]!,
      );
    }
  const interior = Math.max(1, (sharpFrame.width - 2) * (sharpFrame.height - 2));
  const contrast = p[3] - p[1];
  return {
    lumaPercentiles: p,
    contrast,
    crushedShare: round(crushed, 4),
    clippedShare: round(clipped, 4),
    saturation: round(lit ? saturation / lit : 0, 3),
    cornerToCentre: round(centre > 1 ? corners / centre : 1, 3),
    sharpness: round(laplacian / interior / Math.max(contrast, 8), 4),
  };
}

/** The median of several frames' tone, value by value. */
export function medianTone(tones: FinishTone[]): FinishTone | undefined {
  if (!tones.length) return undefined;
  const pick = (read: (tone: FinishTone) => number) => median(tones.map(read));
  return {
    lumaPercentiles: [0, 1, 2, 3, 4].map((index) =>
      pick((tone) => tone.lumaPercentiles[index]!),
    ) as FinishTone["lumaPercentiles"],
    contrast: pick((tone) => tone.contrast),
    crushedShare: round(
      pick((tone) => tone.crushedShare),
      4,
    ),
    clippedShare: round(
      pick((tone) => tone.clippedShare),
      4,
    ),
    saturation: round(
      pick((tone) => tone.saturation),
      3,
    ),
    cornerToCentre: round(
      pick((tone) => tone.cornerToCentre),
      3,
    ),
    sharpness: round(
      pick((tone) => tone.sharpness),
      4,
    ),
  };
}

/**
 * Noise of a pair of neighbouring frames in flat, unclipped, still 16 px blocks: the standard deviation of the
 * texture a 5 px blur removes (spatial), and of its change to the next frame over sqrt 2 (temporal).
 */
export function pairNoise(first: Frame, second: Frame): FinishNoise | undefined {
  const { width, height } = first;
  if (second.width !== width || second.height !== height) return undefined;
  const a = luma(first);
  const b = luma(second);
  const blurA = boxBlur(a, width, height, 2);
  const blurB = boxBlur(b, width, height, 2);
  const blocks: { structure: number; spatial: number; temporal: number }[] = [];
  for (let by = 1; by + BLOCK < height - 1; by += BLOCK)
    for (let bx = 1; bx + BLOCK < width - 1; bx += BLOCK) {
      let structure = 0;
      let motion = 0;
      let mean = 0;
      let residualSum = 0;
      let residualSquares = 0;
      let changeSum = 0;
      let changeSquares = 0;
      const count = BLOCK * BLOCK;
      for (let y = by; y < by + BLOCK; y++)
        for (let x = bx; x < bx + BLOCK; x++) {
          const at = y * width + x;
          structure += Math.abs(blurA[at + 1]! - blurA[at - 1]!) + Math.abs(blurA[at + width]! - blurA[at - width]!);
          motion += Math.abs(blurA[at]! - blurB[at]!);
          mean += a[at]!;
          const residual = a[at]! - blurA[at]!;
          const change = residual - (b[at]! - blurB[at]!);
          residualSum += residual;
          residualSquares += residual * residual;
          changeSum += change;
          changeSquares += change * change;
        }
      mean /= count;
      if (mean < 20 || mean > 235 || motion / count > 1.5) continue;
      const sd = (sum: number, squares: number) => Math.sqrt(Math.max(0, squares / count - (sum / count) ** 2));
      blocks.push({
        structure: structure / count,
        spatial: sd(residualSum, residualSquares),
        temporal: sd(changeSum, changeSquares) / Math.SQRT2,
      });
    }
  if (blocks.length < 8) return undefined;
  const flat = [...blocks]
    .sort((x, y) => x.structure - y.structure)
    .slice(0, Math.max(8, Math.floor(blocks.length / 4)));
  const spatial = round(median(flat.map((block) => block.spatial)));
  const temporal = round(median(flat.map((block) => block.temporal)));
  return { spatial, temporal, kind: noiseKind(spatial, temporal), flatBlocks: flat.length };
}

export function noiseKind(spatial: number, temporal: number): FinishNoise["kind"] {
  if (spatial < 1 && temporal < 1) return "clean";
  if (temporal >= 0.6 * spatial && temporal >= 1) return "animated grain";
  if (spatial >= 1.5 && temporal < 0.4 * spatial) return "static texture";
  return "mixed";
}

/** Best integer shift, refined by a parabola, of `moving` against `fixed` along x or y by gradient correlation. */
function bestShift(fixed: Float32Array, moving: Float32Array, width: number, height: number, axis: "x" | "y") {
  const step = axis === "x" ? 1 : width;
  const gradient = (values: Float32Array, at: number) => values[at + step]! - values[at - step]!;
  const scores: number[] = [];
  let energy = 0;
  for (let shift = -MAX_SHIFT; shift <= MAX_SHIFT; shift++) {
    let score = 0;
    for (let y = MAX_SHIFT + 1; y < height - MAX_SHIFT - 1; y += 2)
      for (let x = MAX_SHIFT + 1; x < width - MAX_SHIFT - 1; x += 2) {
        const at = y * width + x;
        const g = gradient(fixed, at);
        score += g * gradient(moving, at + shift * step);
        if (shift === 0) energy += g * g;
      }
    scores.push(score);
  }
  // Start at no shift, so an axis without edges (all scores equal) reads 0, not the search's edge.
  let best = MAX_SHIFT;
  for (let index = 0; index < scores.length; index++) if (scores[index]! > scores[best]! * 1.0001 + 1e-6) best = index;
  let offset = best - MAX_SHIFT;
  if (best > 0 && best < scores.length - 1) {
    const [left, centre, right] = [scores[best - 1]!, scores[best]!, scores[best + 1]!];
    const denominator = left - 2 * centre + right;
    if (denominator < 0) offset += (0.5 * (left - right)) / denominator;
  }
  const samples = Math.max(1, ((width - 2 * MAX_SHIFT) * (height - 2 * MAX_SHIFT)) / 4);
  return { offset, energy: energy / samples };
}

/** Red and blue offsets against green in the decoded frame's pixels; `scale` converts them to source pixels. */
export function frameChroma(frame: Frame, scale = 1) {
  const green = channel(frame, 1);
  const red = channel(frame, 0);
  const blue = channel(frame, 2);
  const rx = bestShift(green, red, frame.width, frame.height, "x");
  const ry = bestShift(green, red, frame.width, frame.height, "y");
  const bx = bestShift(green, blue, frame.width, frame.height, "x");
  const by = bestShift(green, blue, frame.width, frame.height, "y");
  return {
    red: { x: round(rx.offset * scale), y: round(ry.offset * scale) },
    blue: { x: round(bx.offset * scale), y: round(by.offset * scale) },
    edgeStrength: round((rx.energy + ry.energy) / 2, 1),
  };
}

/** The fringe of a frame pair: their mean offsets and how much they move between the two. */
export function pairChroma(first: Frame, second: Frame, scale = 1): FinishChroma | undefined {
  const a = frameChroma(first, scale);
  const b = frameChroma(second, scale);
  if (a.edgeStrength < 4) return undefined;
  const mean = (x: number, y: number) => round((x + y) / 2);
  const red = { x: mean(a.red.x, b.red.x), y: mean(a.red.y, b.red.y) };
  const blue = { x: mean(a.blue.x, b.blue.x), y: mean(a.blue.y, b.blue.y) };
  const jitter =
    (Math.abs(a.red.x - b.red.x) +
      Math.abs(a.red.y - b.red.y) +
      Math.abs(a.blue.x - b.blue.x) +
      Math.abs(a.blue.y - b.blue.y)) /
    4;
  return {
    red,
    blue,
    offsetPx: round(Math.max(Math.abs(red.x), Math.abs(red.y), Math.abs(blue.x), Math.abs(blue.y))),
    jitterPx: round(jitter),
    edgeStrength: round((a.edgeStrength + b.edgeStrength) / 2, 1),
  };
}

/** Mean luma and red-green, blue-green balance of a small frame. */
function frameBalance(frame: Frame) {
  let r = 0;
  let g = 0;
  let b = 0;
  const pixels = frame.width * frame.height;
  for (let index = 0; index < pixels; index++) {
    r += frame.data[index * 3]!;
    g += frame.data[index * 3 + 1]!;
    b += frame.data[index * 3 + 2]!;
  }
  r /= pixels;
  g /= pixels;
  b /= pixels;
  return { luma: 0.2126 * r + 0.7152 * g + 0.0722 * b, rg: r - g, bg: b - g };
}

/**
 * Flicker over consecutive frames of one shot: how far exposure and colour balance jump between neighbour frames
 * that differ (held frames are skipped), and how often a jump reverses the last. A drifting grade scores low here.
 */
export function framesFlicker(frames: Frame[]): FinishFlicker | undefined {
  const balances = frames.map(frameBalance);
  const steps: { luma: number; colour: number; sign: number }[] = [];
  for (let index = 1; index < balances.length; index++) {
    const [a, b] = [balances[index - 1]!, balances[index]!];
    const luma = b.luma - a.luma;
    const colour = Math.abs(b.rg - a.rg) + Math.abs(b.bg - a.bg);
    if (Math.abs(luma) < 0.05 && colour < 0.05) continue;
    steps.push({ luma: Math.abs(luma), colour, sign: Math.sign(luma || b.rg - a.rg) });
  }
  if (steps.length < 2) return undefined;
  let reversals = 0;
  for (let index = 1; index < steps.length; index++) if (steps[index]!.sign === -steps[index - 1]!.sign) reversals++;
  const mean = (read: (step: (typeof steps)[number]) => number) =>
    steps.reduce((sum, step) => sum + read(step), 0) / steps.length;
  return {
    luma: round(mean((step) => step.luma)),
    colour: round(mean((step) => step.colour)),
    alternating: round(reversals / (steps.length - 1)),
    steps: steps.length,
  };
}

/** A shot flickers when exposure or balance jumps by 3 code values or more between neighbour frames on average. */
export const FLICKER_FLOOR = 3;
const flickers = (flicker: FinishFlicker) => flicker.luma >= FLICKER_FLOOR || flicker.colour >= FLICKER_FLOOR;

function medianChroma(values: FinishChroma[]): FinishChroma | undefined {
  if (!values.length) return undefined;
  const pick = (read: (chroma: FinishChroma) => number) => round(median(values.map(read)));
  return {
    red: { x: pick((c) => c.red.x), y: pick((c) => c.red.y) },
    blue: { x: pick((c) => c.blue.x), y: pick((c) => c.blue.y) },
    offsetPx: pick((c) => c.offsetPx),
    jitterPx: pick((c) => c.jitterPx),
    edgeStrength: pick((c) => c.edgeStrength),
  };
}

function medianNoise(values: FinishNoise[]): FinishNoise | undefined {
  if (!values.length) return undefined;
  const spatial = round(median(values.map((noise) => noise.spatial)));
  const temporal = round(median(values.map((noise) => noise.temporal)));
  return {
    spatial,
    temporal,
    kind: noiseKind(spatial, temporal),
    flatBlocks: values.reduce((sum, noise) => sum + noise.flatBlocks, 0),
  };
}

const evenSize = (width: number, height: number, target: number) => {
  const scaled = Math.min(target, width);
  const w = Math.max(2, Math.round(scaled / 2) * 2);
  return { width: w, height: Math.max(2, Math.round((height * w) / width / 2) * 2) };
};

/**
 * Library terms for a measured finish. Rules of thumb, not a calibration: the render is measured the same way by
 * ref:compare, and the numbers, not these props, are the target.
 */
export function finishRecipes(film: ReferenceFinish["film"], sourceWidth: number): FinishRecipe[] {
  const recipes: FinishRecipe[] = [];
  const { tone, noise, chroma, cadence, perShotSpread } = film;
  const at1080 = 1920 / sourceWidth;
  const share = (kind: string) => film.noiseKinds[kind] ?? 0;
  if (noise && (share("animated grain") + share("mixed") >= 0.25 || noise.kind === "animated grain"))
    recipes.push({
      use: "film-finish",
      props: { grain: round(Math.min(0.5, noise.temporal / 40), 3) },
      why: `Live grain on ${round((share("animated grain") + share("mixed")) * 100, 0)}% of shots: ${noise.temporal} luma SD from frame to frame in flat patches.`,
      estimate: true,
    });
  if (share("static texture") >= 0.1)
    recipes.push({
      use: "texture-overlay",
      props: { strength: round(Math.min(1, (film.staticTextureSpatial ?? 0) / 20), 3) },
      why: `A texture that does not move on ${round(share("static texture") * 100, 0)}% of shots (median ${film.staticTextureSpatial ?? 0} SD in place, almost none from frame to frame): print or paper on those grounds, not grain over the film.`,
      estimate: true,
    });
  if (chroma && chroma.offsetPx >= 0.5)
    recipes.push({
      use: "film-finish",
      props: { aberration: round(Math.min(12, chroma.offsetPx * at1080), 2) },
      why: `A steady colour fringe of ${chroma.offsetPx} px at the source's width.`,
      estimate: true,
    });
  if (chroma && chroma.jitterPx >= 0.3)
    recipes.push({
      use: "missing:chroma-jitter, a red/blue offset that changes every frame (seeded), not on hits only",
      props: { jitterPx: round(chroma.jitterPx * at1080, 2) },
      why: `The fringe moves ${chroma.jitterPx} px between neighbour frames; chroma-edge flares on hits and FilmFinish's aberration is fixed.`,
      estimate: true,
    });
  if (film.flicker && film.flickerShare >= 0.15)
    recipes.push({
      use:
        film.flicker.colour >= film.flicker.luma
          ? "missing:colour-flicker, a seeded per-frame jump of colour balance and exposure on footage, alternating"
          : "film-damage",
      props: {
        lumaStep: film.flicker.luma,
        colourStep: film.flicker.colour,
        alternating: film.flicker.alternating,
        shotShare: film.flickerShare,
      },
      why: `${round(film.flickerShare * 100, 0)}% of shots flicker: exposure jumps ${film.flicker.luma} and colour balance ${film.flicker.colour} code values between neighbour frames, reversing ${round(film.flicker.alternating * 100, 0)}% of the time. Read as film emulation, not as a cut.`,
      estimate: true,
    });
  if (tone.cornerToCentre < 0.85)
    recipes.push({
      use: "film-finish",
      props: { vignette: round(Math.min(1, (1 - tone.cornerToCentre) * 1.2), 2) },
      why: `Corners read ${round(tone.cornerToCentre * 100, 0)}% of the centre's luma across the film.`,
      estimate: true,
    });
  if (tone.crushedShare >= 0.05 || tone.clippedShare >= 0.03 || tone.contrast >= 200 || perShotSpread.medianLuma >= 25)
    recipes.push({
      use: "missing:plate-grade, a per-plate curve (black point, white point, contrast, saturation) on footage",
      props: {
        blackPoint: tone.lumaPercentiles[0],
        whitePoint: tone.lumaPercentiles[4],
        contrast: tone.contrast,
        saturation: tone.saturation,
        crushedShare: tone.crushedShare,
        shotSpreadLuma: perShotSpread.medianLuma,
      },
      why: `A pushed grade: ${round(tone.crushedShare * 100, 1)}% crushed, ${round(tone.clippedShare * 100, 1)}% clipped, contrast ${tone.contrast}, and shots differ by ${perShotSpread.medianLuma} in median luma. Grade each plate to these numbers.`,
      estimate: false,
    });
  if (cadence?.heldShare !== undefined && cadence.heldShare >= 0.15)
    recipes.push({
      use: "missing:plate-cadence, footage and type stepped on twos for part of each move",
      props: { heldShare: cadence.heldShare, label: cadence.label ?? "" },
      why: `${round(cadence.heldShare * 100, 0)}% of moving frames repeat the one before: limited animation, not smooth video.`,
      estimate: false,
    });
  return recipes;
}

export const FINISH_NOT_MEASURED = [
  "bloom and halation around highlights",
  "light leaks and flashes (see grade-step-flash in edit.json)",
  "speed ramps and sped-up plates",
  "the typeface",
];

/** Measures a film's finish per shot and as a whole. Shots of 0.2 s or less give tone only. */
export function measureFinish(request: {
  referenceId: string;
  media: string;
  info: VideoInfo;
  shots: ReferenceShots["shots"];
  motion?: ReferenceMotion;
}): ReferenceFinish {
  const { media, info } = request;
  const toneSize = evenSize(info.width, info.height, TONE_WIDTH);
  const sharpSize = evenSize(info.width, info.height, SHARP_WIDTH);
  const noiseSize = evenSize(info.width, info.height, NOISE_MAX_WIDTH);
  const scale = info.width / noiseSize.width;
  const step = Math.max(1, Math.round(info.fps / TONE_HZ));
  const tones: { timeSec: number; tone: FinishTone }[] = [];
  const batch = 400;
  for (let startFrame = 0; startFrame < info.frameCount; startFrame += batch * step) {
    const small = decodeFrames(media, info, { startFrame, count: batch, step, ...toneSize });
    const sharp = decodeFrames(media, info, { startFrame, count: batch, step, ...sharpSize });
    small.forEach((frame, index) => {
      const crisp = sharp[index];
      tones.push({ timeSec: (startFrame + index * step) / info.fps, tone: frameTone(frame, crisp ?? frame) });
    });
    if (small.length < batch) break;
  }
  const spans = request.shots.length
    ? request.shots
    : [{ id: "film", startSec: 0, endSec: info.durationSec } as ReferenceShots["shots"][number]];
  const pairShots = spans
    .filter((shot) => shot.endSec - shot.startSec > 0.2)
    .sort((a, b) => b.endSec - b.startSec - (a.endSec - a.startSec))
    .slice(0, MAX_PAIRS);
  const pairs = new Map<string, { noise?: FinishNoise; chroma?: FinishChroma }>();
  for (const shot of pairShots) {
    const middle = Math.round(((shot.startSec + shot.endSec) / 2) * info.fps);
    const frames = decodeFrames(media, info, { startFrame: middle, count: 2, ...noiseSize });
    if (frames.length < 2) continue;
    pairs.set(shot.id, { noise: pairNoise(frames[0]!, frames[1]!), chroma: pairChroma(frames[0]!, frames[1]!, scale) });
  }
  const flickerSize = evenSize(info.width, info.height, 64);
  const flickerByShot = new Map<string, FinishFlicker>();
  for (const shot of spans) {
    const first = Math.ceil(shot.startSec * info.fps) + 2;
    const last = Math.floor(shot.endSec * info.fps) - 2;
    const count = Math.min(12, last - first + 1);
    if (count < 4) continue;
    const start = first + Math.floor((last - first + 1 - count) / 2);
    const flicker = framesFlicker(decodeFrames(media, info, { startFrame: start, count, ...flickerSize }));
    if (flicker) flickerByShot.set(shot.id, flicker);
  }
  const shots = spans.map((shot) => {
    const inside = tones
      .filter((row) => row.timeSec >= shot.startSec && row.timeSec < shot.endSec)
      .map((row) => row.tone);
    const pair = pairs.get(shot.id);
    return {
      shotId: shot.id,
      ...(inside.length ? { tone: medianTone(inside)! } : {}),
      ...(pair?.noise ? { noise: pair.noise } : {}),
      ...(pair?.chroma ? { chroma: pair.chroma } : {}),
      ...(flickerByShot.get(shot.id) ? { flicker: flickerByShot.get(shot.id)! } : {}),
    };
  });
  const noises = shots.flatMap((shot) => (shot.noise ? [shot.noise] : []));
  const noiseKinds = Object.fromEntries(
    (["clean", "animated grain", "static texture", "mixed"] as const)
      .map((kind) => [
        kind,
        noises.length ? round(noises.filter((noise) => noise.kind === kind).length / noises.length, 3) : 0,
      ])
      .filter(([, value]) => (value as number) > 0),
  );
  const textured = noises.filter((noise) => noise.kind === "static texture");
  const flickerRows = [...flickerByShot.values()];
  const flickering = flickerRows.filter(flickers);
  const toned = shots.filter((shot) => shot.tone).map((shot) => shot.tone!);
  const film: ReferenceFinish["film"] = {
    tone: medianTone(tones.map((row) => row.tone)) ?? medianTone(toned)!,
    ...(medianNoise(shots.flatMap((shot) => (shot.noise ? [shot.noise] : [])))
      ? { noise: medianNoise(shots.flatMap((shot) => (shot.noise ? [shot.noise] : [])))! }
      : {}),
    noiseKinds,
    ...(textured.length ? { staticTextureSpatial: round(median(textured.map((noise) => noise.spatial))) } : {}),
    ...(flickering.length
      ? {
          flicker: {
            luma: round(median(flickering.map((row) => row.luma))),
            colour: round(median(flickering.map((row) => row.colour))),
            alternating: round(median(flickering.map((row) => row.alternating))),
            steps: flickering.reduce((sum, row) => sum + row.steps, 0),
          },
        }
      : {}),
    flickerShare: flickerRows.length ? round(flickering.length / flickerRows.length, 3) : 0,
    ...(medianChroma(shots.flatMap((shot) => (shot.chroma ? [shot.chroma] : [])))
      ? { chroma: medianChroma(shots.flatMap((shot) => (shot.chroma ? [shot.chroma] : [])))! }
      : {}),
    ...(request.motion?.cadence ? { cadence: request.motion.cadence } : {}),
    perShotSpread: {
      medianLuma: round(spread(toned.map((tone) => tone.lumaPercentiles[2]))),
      saturation: round(spread(toned.map((tone) => tone.saturation)), 3),
      contrast: round(spread(toned.map((tone) => tone.contrast))),
    },
  };
  return ReferenceFinishSchema.parse({
    schemaVersion: 1,
    referenceId: request.referenceId,
    status: { available: true, engine: "ffmpeg-frames" },
    method: `ffmpeg frames: tone at ${TONE_HZ} Hz (${toneSize.width} px, crispness at ${sharpSize.width} px); noise and fringe on one neighbour pair per shot at ${noiseSize.width} px; flicker on up to 12 consecutive frames per shot at ${flickerSize.width} px`,
    decodedWidth: noiseSize.width,
    sourceWidth: info.width,
    film,
    shots,
    recipes: finishRecipes(film, info.width),
    notMeasured: FINISH_NOT_MEASURED,
  });
}

export type FinishFinding = { severity: "major" | "minor"; text: string };
type FinishRow = { name: string; reference: number; render: number; tolerance: number; unit: string; fix: string };

/**
 * A render's finish against the reference's, number by number, measured by the same code. Tolerances are where a
 * difference starts to read; twice the tolerance is major. No score and no verdict.
 */
export function compareFinish(
  reference: Pick<ReferenceFinish, "film" | "sourceWidth">,
  render: Pick<ReferenceFinish, "film" | "sourceWidth">,
): { rows: (FinishRow & { difference: number })[]; findings: FinishFinding[] } {
  const a = reference.film;
  const b = render.film;
  const kind = (film: ReferenceFinish["film"], name: string) => film.noiseKinds[name] ?? 0;
  const at1080 = (film: Pick<ReferenceFinish, "film" | "sourceWidth">) =>
    (film.film.chroma?.offsetPx ?? 0) * (1920 / film.sourceWidth);
  const rows: FinishRow[] = [
    {
      name: "contrast (luma p95-p5)",
      reference: a.tone.contrast,
      render: b.tone.contrast,
      tolerance: 25,
      unit: "",
      fix: "grade the plates' black and white points",
    },
    {
      name: "crushed share",
      reference: a.tone.crushedShare,
      render: b.tone.crushedShare,
      tolerance: 0.03,
      unit: "",
      fix: "lower or raise the black point",
    },
    {
      name: "clipped share",
      reference: a.tone.clippedShare,
      render: b.tone.clippedShare,
      tolerance: 0.03,
      unit: "",
      fix: "lower or raise the white point",
    },
    {
      name: "saturation",
      reference: a.tone.saturation,
      render: b.tone.saturation,
      tolerance: 0.06,
      unit: "",
      fix: "change the plates' saturation",
    },
    {
      name: "corner to centre luma",
      reference: a.tone.cornerToCentre,
      render: b.tone.cornerToCentre,
      tolerance: 0.08,
      unit: "",
      fix: "change FilmFinish vignette",
    },
    {
      name: "spread of shots' median luma",
      reference: a.perShotSpread.medianLuma,
      render: b.perShotSpread.medianLuma,
      tolerance: 15,
      unit: "",
      fix: "push each plate's exposure further apart or closer, as the reference does",
    },
    {
      name: "live grain (temporal SD)",
      reference: a.noise?.temporal ?? 0,
      render: b.noise?.temporal ?? 0,
      tolerance: 1,
      unit: "",
      fix: "change FilmFinish grain",
    },
    {
      name: "share of shots with a static texture",
      reference: kind(a, "static texture"),
      render: kind(b, "static texture"),
      tolerance: 0.15,
      unit: "",
      fix: "put texture-overlay (paper, print) on the grounds the reference textures",
    },
    {
      name: "share of shots that flicker",
      reference: a.flickerShare,
      render: b.flickerShare,
      tolerance: 0.1,
      unit: "",
      fix: "add or remove per-frame exposure and colour flicker on footage",
    },
    {
      name: "colour fringe at 1080p",
      reference: at1080(reference),
      render: at1080(render),
      tolerance: 0.5,
      unit: " px",
      fix: "change FilmFinish aberration",
    },
  ];
  const sharpRatio = a.tone.sharpness > 0 ? b.tone.sharpness / a.tone.sharpness : 1;
  const findings: FinishFinding[] = [];
  const out = rows.map((row) => ({ ...row, difference: round(row.render - row.reference, 3) }));
  for (const row of out) {
    const off = Math.abs(row.difference);
    if (off <= row.tolerance) continue;
    findings.push({
      severity: off > 2 * row.tolerance ? "major" : "minor",
      text: `Finish, ${row.name}: the render reads ${row.render}${row.unit}, the reference ${row.reference}${row.unit}. ${row.fix[0]!.toUpperCase()}${row.fix.slice(1)}.`,
    });
  }
  if (sharpRatio < 0.7 || sharpRatio > 1.4)
    findings.push({
      severity: sharpRatio < 0.5 || sharpRatio > 2 ? "major" : "minor",
      text: `Finish, crispness: the render's edges are ${round(sharpRatio, 2)}x the reference's. ${sharpRatio > 1 ? "Soften the plates or the type (blur, a softer scale)" : "Sharpen, or use sharper sources"}.`,
    });
  return { rows: out, findings };
}
