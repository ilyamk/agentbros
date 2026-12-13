import { clamp, smooth } from "../reel-studies/plan";

export const typeProfiles = {
  "variable-type": {
    title: "Variable typography",
    description: "Time the weight, width and lean of a variable face to a voiced stress.",
    word: "SIGNAL",
    lines: ["The shape of a voice", "Stress and release", "Speech typography"],
    matte: false,
  },
  "liquid-type": {
    title: "Liquid typography",
    description: "Send a travelling shear through the title, then settle into a clean reading hold.",
    word: "CURRENT",
    lines: ["Surface motion", "A study in shear", "Fluid typography"],
    matte: false,
  },
  "dimensional-type": {
    title: "Dimensional typography",
    description: "Turn a lit, extruded title across the source image, with directional highlights on its faces.",
    word: "CAST",
    lines: ["Raised lettering", "Directional light", "Dimensional typography"],
    matte: false,
  },
  "glass-type": {
    title: "Refractive typography",
    description: "Bend pixels from the current source frame through the letter shapes, with a moving rim reflection.",
    word: "REFRACT",
    lines: ["Optical lettering", "Live refraction", "Glass typography"],
    matte: false,
  },
  "type-morph": {
    title: "Contour typography morph",
    description: "Interpolate signed distance fields between two readable word shapes and preserve the reading holds.",
    word: "FORM",
    lines: ["FLOW", "Change of state", "Contour typography"],
    matte: false,
  },
  "depth-type": {
    title: "Occluded typography",
    description: "Set type behind the moving foreground with a tracked alpha matte, and move it clear to read.",
    word: "DISTANCE",
    lines: ["Space between planes", "Foreground and type", "Depth typography"],
    matte: true,
  },
  "particle-type": {
    title: "Particle typography",
    description: "Assemble thousands of ink fragments into a title and leave time to read it before the release.",
    word: "GATHER",
    lines: ["Fragments in register", "A study in assembly", "Particle typography"],
    matte: false,
  },
  "elastic-type": {
    title: "Elastic typography",
    description: "Give a staggered rise a damped follow-through, then settle the entire measured word into place.",
    word: "REBOUND",
    lines: ["Tension and release", "Follow-through", "Elastic typography"],
    matte: false,
  },
  "cinematic-title": {
    title: "Cinematic title",
    description: "Reveal a film title and supporting lines in reading order across a soft graded band.",
    word: "Last Light",
    lines: ["An editorial film", "Light, space and motion", "A film by Agent Bros."],
    matte: false,
  },
  "tracked-callout": {
    title: "Tracked callout",
    description: "Lead a compact editorial label from a moving point supplied by the shot track.",
    word: "FIDUCIAL",
    lines: ["Tracked point", "Location in source", "Motion annotation"],
    matte: false,
  },
} as const;

export type TypeMode = keyof typeof typeProfiles;

export function variablePose(t: number, voice: number) {
  const stress = smooth(t, 0.13, 0.39) * (1 - smooth(t, 0.42, 0.8));
  const pressure = clamp(stress * 0.78 + clamp(voice) * 0.22);
  return { weight: 470 + 420 * pressure, width: 0.83 + 0.29 * pressure, lean: -0.13 * pressure };
}

export function elasticPose(elapsed: number) {
  const t = clamp(elapsed);
  const wave = (1 - t) ** 3 * Math.cos(t * 14);
  return { rise: 1 - wave, squeeze: 1 - wave * 0.17, opacity: smooth(t, 0, 0.24) };
}

export function calloutPosition(x: number, y: number, width: number, height: number) {
  const side = smooth(x / width, 0.26, 0.74);
  const labelWidth = width * 0.37;
  const left = width * 0.56 - side * (width * 0.49);
  const top = height * (0.67 - 0.34 * smooth(y / height, 0.37, 0.72));
  return { left, top, labelWidth, nearEdge: x < left + labelWidth / 2 ? left : left + labelWidth };
}

const SQRT_2 = Math.SQRT2;

/** Chamfer distance measured in mask pixels. Two sweeps cover both directions. */
function distanceTo(mask: Uint8ClampedArray, width: number, height: number, inside: boolean) {
  const result = new Float32Array(mask.length);
  const far = width + height;
  for (let i = 0; i < mask.length; i++) result[i] = mask[i]! >= 128 === inside ? 0 : far;
  for (const direction of [1, -1]) {
    for (let row = 0; row < height; row++) {
      const y = direction > 0 ? row : height - 1 - row;
      for (let col = 0; col < width; col++) {
        const x = direction > 0 ? col : width - 1 - col;
        const i = y * width + x;
        const horizontal = x - direction;
        let best = result[i]!;
        if (horizontal >= 0 && horizontal < width) best = Math.min(best, result[y * width + horizontal]! + 1);
        if (row > 0) {
          const line = (y - direction) * width;
          best = Math.min(best, result[line + x]! + 1);
          if (x > 0) best = Math.min(best, result[line + x - 1]! + SQRT_2);
          if (x + 1 < width) best = Math.min(best, result[line + x + 1]! + SQRT_2);
        }
        result[i] = best;
      }
    }
  }
  return result;
}

export function signedTypeDistance(mask: Uint8ClampedArray, width: number, height: number) {
  const inside = distanceTo(mask, width, height, true);
  const outside = distanceTo(mask, width, height, false);
  return inside.map((distance, index) => outside[index]! - distance);
}
