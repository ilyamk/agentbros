export const lensProfiles = {
  "optical-distortion": {
    title: "Lens breathing",
    description: "Move through barrel and pincushion curvature while the focus anchor stays registered.",
    word: "OPTICS",
    matte: false,
  },
  "chromatic-dispersion": {
    title: "Prismatic dispersion",
    description: "Separate wavelengths through a travelling lens axis, preserving a clean central image.",
    word: "PRISM",
    matte: false,
  },
  "light-wrap": {
    title: "Light wrap",
    description: "Gather the room’s light along the soft edge of the current subject matte.",
    word: "EDGE LIGHT",
    matte: true,
  },
  "volumetric-light": {
    title: "Volumetric light",
    description: "Scatter bright source detail towards a moving lamp position with a grounded fall-off.",
    word: "SCATTER",
    matte: false,
  },
  "heat-distortion": {
    title: "Heat refraction",
    description: "Bend the live image through rising thermals with short, soft eddies and local displacement.",
    word: "HEAT",
    matte: false,
  },
  "depth-fog": {
    title: "Depth fog",
    description: "Send a moving veil through the room, behind the masked foreground.",
    word: "ATMOSPHERE",
    matte: true,
  },
  "motion-trails": {
    title: "Motion trails",
    description: "Expose four earlier subject frames behind the current pose, with smooth exposure fall-off.",
    word: "ECHO",
    matte: true,
    history: true,
  },
  disintegration: {
    title: "Directional disintegration",
    description: "Erode a moving subject into coloured grains as wind reveals the clean room plate.",
    word: "EROSION",
    matte: true,
  },
  "holographic-material": {
    title: "Holographic material",
    description: "Sweep a moving interference coat across the picture, retaining its texture and highlights.",
    word: "INTERFERENCE",
    matte: false,
  },
  "film-emulation": {
    title: "Film emulation",
    description:
      "Separate the stock’s toe and shoulder, scatter warm halation and animate fine exposure-dependent grain.",
    word: "HALATION",
    matte: false,
  },
} as const;

export type LensMode = keyof typeof lensProfiles;

export const lensModes = Object.keys(lensProfiles) as LensMode[];

function bounded(n: number) {
  return Math.min(1, Math.max(0, n));
}

export function easeLens(t: number) {
  const n = bounded(t);
  return n * n * (3 - 2 * n);
}

export function lensAmount(mode: LensMode, time: number, strength = 1) {
  const t = bounded(time);
  const gain = bounded(strength);
  if (mode === "disintegration") return gain * easeLens((t - 0.1) / 0.78);
  if (mode === "film-emulation" || mode === "light-wrap") return gain;
  return gain * easeLens(t / 0.25) * easeLens((1 - t) / 0.19);
}

export function lensPose(mode: LensMode, time: number, frame: number, seed: number, strength = 1) {
  const t = bounded(time);
  return {
    t,
    frame,
    seed: seed % 2048,
    amount: lensAmount(mode, t, strength),
    signed: Math.cos(t * Math.PI * 2),
    lightX: 0.14 + 0.66 * t,
    lightY: 0.155 + 0.12 * Math.sin(t * Math.PI),
  };
}

export type LensPose = ReturnType<typeof lensPose>;
