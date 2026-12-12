import { z } from "zod";

type RGB = [number, number, number];

const sample = z.number().min(0).max(1);
const rgb = z.tuple([sample, sample, sample]);
const hex = z.string().regex(/^#[\da-f]{6}$/i);
export const calibrationSchema = z.object({ source: rgb, reference: rgb, amount: sample.optional() });
export const gradeSchema = z.object({
  exposure: z.number().min(-2).max(2).optional(),
  contrast: z.number().min(0.55).max(1.6).optional(),
  saturation: z.number().min(0).max(2).optional(),
  warmth: z.number().min(-1).max(1).optional(),
  toe: z.number().min(-0.12).max(0.12).optional(),
  shoulder: z.number().min(0).max(0.45).optional(),
  strength: sample.optional(),
  calibration: calibrationSchema.optional(),
  lut: z.array(rgb).min(2).max(4096).optional(),
});

export const halationSchema = z.object({
  strength: sample,
  threshold: z.number().min(0.45).max(0.99).optional(),
  /** Blur radius as a fraction of the short edge, constant across formats. */
  radius: z.number().min(0.001).max(0.06).optional(),
  colour: hex.optional(),
});

export type ColourGradeSettings = z.infer<typeof gradeSchema>;
export type HalationSettings = z.infer<typeof halationSchema>;

export type CubeLut = {
  dimension: 1 | 3;
  size: number;
  domainMin: RGB;
  domainMax: RGB;
  /** Red varies fastest in a 3D cube, followed by green and blue. */
  entries: RGB[];
};

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
const luma: RGB = [0.2126, 0.7152, 0.0722];
const channels = [0, 1, 2] as const;

export const parseCubeLut = (text: string): CubeLut => {
  if (text.length > 24_000_000) throw new Error(".cube file exceeds 24 MB");
  let dimension: CubeLut["dimension"] | undefined;
  let size = 0;
  let domainMin: RGB = [0, 0, 0];
  let domainMax: RGB = [1, 1, 1];
  const entries: RGB[] = [];
  const triplet = (parts: string[], line: number): RGB => {
    const values = parts.map(Number);
    if (values.length !== 3 || values.some((value) => !Number.isFinite(value))) {
      throw new Error(`Invalid .cube row on line ${line}`);
    }
    return values as RGB;
  };
  for (const [index, textLine] of text.split(/\r?\n/).entries()) {
    const clean = textLine.replace(/#.*$/, "").trim();
    if (!clean) continue;
    const [token, ...rest] = clean.split(/\s+/);
    const line = index + 1;
    if (token === "TITLE") continue;
    if (token === "DOMAIN_MIN" || token === "DOMAIN_MAX") {
      const domain = triplet(rest, line);
      if (token === "DOMAIN_MIN") domainMin = domain;
      else domainMax = domain;
      continue;
    }
    if (token === "LUT_1D_SIZE" || token === "LUT_3D_SIZE") {
      if (dimension || rest.length !== 1) throw new Error(`Invalid or combined .cube size on line ${line}`);
      dimension = token === "LUT_1D_SIZE" ? 1 : 3;
      size = Number(rest[0]);
      if (!Number.isInteger(size) || size < 2 || size > (dimension === 1 ? 4096 : 65)) {
        throw new Error(`Unsupported .cube size on line ${line}`);
      }
      continue;
    }
    if (!dimension || entries.length >= size ** dimension) throw new Error(`Unexpected .cube data on line ${line}`);
    entries.push(triplet([token ?? "", ...rest], line));
  }
  if (!dimension || entries.length !== size ** dimension)
    throw new Error(".cube data row count does not match its size");
  if (channels.some((channel) => domainMax[channel] <= domainMin[channel]))
    throw new Error("Invalid .cube input domain");
  return { dimension, size, domainMin, domainMax, entries };
};

/** Evaluate one LUT sample, preserving values outside the display range until the caller encodes them. */
export const sampleCubeLut = (lut: CubeLut, input: RGB): RGB => {
  const last = lut.size - 1;
  const position = channels.map(
    (channel) =>
      clamp((input[channel] - lut.domainMin[channel]) / (lut.domainMax[channel] - lut.domainMin[channel])) * last,
  ) as RGB;
  const low = position.map(Math.floor) as RGB;
  const high = low.map((value) => Math.min(last, value + 1)) as RGB;
  const [red, green, blue] = channels.map((channel) => position[channel] - low[channel]) as RGB;
  const at = (r: number, g: number, b: number) => lut.entries[(b * lut.size + g) * lut.size + r]!;
  const interpolate = (channel: number, b: number) =>
    mix(
      mix(at(low[0], low[1], b)[channel]!, at(high[0], low[1], b)[channel]!, red),
      mix(at(low[0], high[1], b)[channel]!, at(high[0], high[1], b)[channel]!, red),
      green,
    );
  return channels.map((channel) =>
    lut.dimension === 1
      ? mix(lut.entries[low[channel]]![channel], lut.entries[high[channel]]![channel], position[channel] - low[channel])
      : mix(interpolate(channel, low[2]), interpolate(channel, high[2]), blue),
  ) as RGB;
};

/** Build a normalised 1D table for the DOM filter, including a .cube file's input domain. */
export const cubeToGradeTable = (lut: CubeLut, size = Math.min(lut.size, 1024)): RGB[] => {
  if (!Number.isInteger(size) || size < 2 || size > 4096) throw new Error("Grade table size must be 2–4096");
  if (lut.dimension !== 1) throw new Error("A 3D cube requires an image or render pipeline");
  return Array.from({ length: size }, (_, index) => {
    const input = index / (size - 1);
    return sampleCubeLut(lut, [input, input, input]).map((value) => clamp(value)) as RGB;
  });
};

const sampleTable = (table: RGB[], value: number, channel: number) => {
  const position = clamp(value) * (table.length - 1);
  const low = Math.floor(position);
  return mix(table[low]![channel]!, table[Math.min(table.length - 1, low + 1)]![channel]!, position - low);
};

/** Match an identified neutral patch between shots using bounded channel gains. */
export const calibrationGains = ({ source, reference, amount = 1 }: z.infer<typeof calibrationSchema>): RGB =>
  channels.map((channel) =>
    source[channel] < 0.04 ? 1 : mix(1, clamp(reference[channel] / source[channel], 0.65, 1.55), amount),
  ) as RGB;

export const gradePlan = (settings: ColourGradeSettings, samples = 128) => {
  const {
    exposure = 0,
    contrast = 1,
    saturation = 1,
    warmth = 0,
    toe = 0,
    shoulder = 0,
    strength = 1,
    calibration,
    lut,
  } = settings;
  const gains = calibration ? calibrationGains(calibration) : [1, 1, 1];
  const exposureGain = 2 ** (exposure * strength);
  // Let the tone curve handle exposure so that values above display white reach the shoulder before clipping.
  const warm = [1 + 0.12 * warmth * strength, 1, 1 - 0.17 * warmth * strength];
  const sat = mix(1, saturation, strength);
  const matrix = channels
    .map((channel) => {
      const gain = warm[channel]! * mix(1, gains[channel]!, strength);
      return [...luma.map((weight, index) => gain * (weight * (1 - sat) + (index === channel ? sat : 0))), 0, 0];
    })
    .flat()
    .concat([0, 0, 0, 1, 0])
    .join(" ");
  const table = channels.map((channel) =>
    Array.from({ length: samples }, (_, index) => {
      const input = index / (samples - 1);
      const contrasted = ((input - 0.45) * mix(1, contrast, strength) + 0.45) * exposureGain;
      const raised = Math.max(0, contrasted + toe * strength * (1 - input) ** 2);
      const knee = 1 - shoulder * strength;
      const compressed =
        raised <= knee || knee >= 1 ? raised : knee + (1 - knee) * (1 - Math.exp(-(raised - knee) / (1 - knee)));
      const output = lut ? mix(compressed, sampleTable(lut, compressed, channel), strength) : compressed;
      return clamp(output).toFixed(5);
    }).join(" "),
  );
  return { matrix, table };
};
