import { z } from "zod";
import { shake } from "../../camera-math";
import { track } from "../../timing";
import { hermite } from "../transitions/continuity-math";

const wholeFrame = z.number().int().min(0).max(900);
const curve = z.enum(["linear", "drift", "inOut", "expoOut", "expoIn"]).optional();
const keys = (min: number, max: number) =>
  z
    .array(z.object({ at: wholeFrame, value: z.number().min(min).max(max), curve }).strict())
    .min(1)
    .max(12)
    .refine(
      (rows) => rows.every((row, i) => i === 0 || row.at > rows[i - 1]!.at),
      "Keyframes must be strictly ascending.",
    );

const vector = z
  .object({
    x: z.number().min(-1.5).max(1.5),
    y: z.number().min(-1.5).max(1.5),
    dolly: z.number().min(-1).max(0.7),
  })
  .strict();

export const opticalPlanSchema = z
  .object({
    path: z.array(vector).min(2).max(8),
    travel: keys(0, 1),
    targetX: keys(-0.4, 0.4).optional(),
    targetY: keys(-0.4, 0.4).optional(),
    focal: keys(0.9, 3).optional(),
    focus: keys(-0.45, 0.65).optional(),
    aperture: keys(0, 0.035).optional(),
    nearestDepth: z.number().min(-0.65).max(0).optional(),
    roll: keys(-9, 9).optional(),
    hand: z.number().min(0).max(1).optional(),
    seed: z.string().min(1).max(64).optional(),
  })
  .strict();

export type OpticalPlan = z.infer<typeof opticalPlanSchema>;

function pathValue(path: OpticalPlan["path"], progress: number, key: keyof OpticalPlan["path"][number]) {
  const sample = progress * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(sample));
  const a = path[i]![key];
  const b = path[i + 1]![key];
  // A uniform Catmull–Rom path with stationary ends and continuous internal tangents.
  const outgoing = i ? (b - path[i - 1]![key]) / 2 : 0;
  const incoming = i + 2 < path.length ? (path[i + 2]![key] - a) / 2 : 0;
  return hermite(a, b, outgoing, incoming, 1, sample - i).value;
}

export function opticalPose(frame: number, shortSide: number, plan: OpticalPlan) {
  const travel = track(frame, plan.travel);
  const keyed = (rows: OpticalPlan["focus"], fallback = 0) => (rows ? track(frame, rows) : fallback);
  const hand = plan.hand
    ? shake(frame, {
        seed: plan.seed ?? "optical-track",
        amplitude: shortSide * 0.009 * plan.hand,
        rollAmplitude: 0.39 * plan.hand,
      })
    : { x: 0, y: 0, roll: 0 };
  const focal = keyed(plan.focal, 1.6);
  const closest = focal + (plan.nearestDepth ?? -0.28) - 0.16;
  return {
    pose: {
      x: (pathValue(plan.path, travel, "x") + keyed(plan.targetX)) * shortSide + hand.x,
      y: (pathValue(plan.path, travel, "y") + keyed(plan.targetY)) * shortSide + hand.y,
      dolly: Math.min(closest, pathValue(plan.path, travel, "dolly")) * shortSide,
      roll: keyed(plan.roll) + hand.roll,
      focus: keyed(plan.focus) * shortSide,
    },
    lens: {
      focal: focal * shortSide,
      aperture: keyed(plan.aperture),
    },
  };
}

export const OPTICAL_TAKES = [
  "precision",
  "luxury",
  "energetic",
  "handheld",
  "macro",
  "orbit",
  "fly-through",
  "documentary",
] as const;
export type OpticalTake = (typeof OPTICAL_TAKES)[number];

const key = (at: number, value: number, curve?: "expoIn" | "expoOut" | "drift" | "inOut") => ({ at, value, curve });

const PLANS = {
  precision: {
    path: [
      { x: -0.17, y: 0.025, dolly: 0.02 },
      { x: 0.06, y: 0, dolly: 0.18 },
      { x: 0.12, y: 0, dolly: 0.18 },
    ],
    travel: [key(0, 0), key(71, 1, "drift")],
    focus: [key(0, 0.2), key(42, 0.2), key(61, -0.21, "drift")],
    aperture: [key(0, 0.018)],
  },
  luxury: {
    path: [
      { x: -0.17, y: 0.06, dolly: -0.05 },
      { x: -0.05, y: -0.035, dolly: 0.11 },
      { x: 0.1, y: -0.04, dolly: 0.25 },
    ],
    travel: [key(0, 0), key(115, 1, "drift")],
    focus: [key(0, -0.18), key(85, -0.27, "drift")],
    aperture: [key(0, 0.026)],
    focal: [key(0, 2.2), key(108, 1.8, "drift")],
  },
  energetic: {
    path: [
      { x: -0.27, y: -0.08, dolly: -0.16 },
      { x: 0.08, y: 0.06, dolly: 0.3 },
      { x: 0.02, y: 0.02, dolly: 0.21 },
    ],
    travel: [key(0, 0), key(21, 0), key(53, 1, "expoOut")],
    focus: [key(0, -0.25)],
    aperture: [key(0, 0.01)],
    roll: [key(0, -1.5), key(53, 0, "expoOut")],
  },
  handheld: {
    path: [
      { x: -0.14, y: 0.028, dolly: 0.01 },
      { x: 0.035, y: -0.05, dolly: 0.12 },
    ],
    travel: [key(0, 0), key(109, 1, "drift")],
    hand: 0.82,
    focus: [key(0, 0.1), key(76, -0.21, "drift")],
    aperture: [key(0, 0.016)],
  },
  macro: {
    path: [
      { x: 0.09, y: 0.08, dolly: 0.43 },
      { x: -0.05, y: 0.035, dolly: 0.36 },
      { x: -0.08, y: 0, dolly: 0.21 },
    ],
    travel: [key(0, 0), key(106, 1, "drift")],
    focus: [key(0, 0.18), key(32, 0.15), key(65, -0.22, "drift")],
    focal: [key(0, 1.5), key(98, 2, "drift")],
    aperture: [key(0, 0.031)],
  },
  orbit: {
    path: [
      { x: -0.27, y: 0.045, dolly: -0.075 },
      { x: 0.01, y: -0.08, dolly: 0.31 },
      { x: 0.24, y: 0.045, dolly: 0.015 },
    ],
    travel: [key(0, 0), key(110, 1, "drift")],
    focus: [key(0, -0.25)],
    aperture: [key(0, 0.02)],
    roll: [key(0, -1), key(110, 1.2, "drift")],
  },
  "fly-through": {
    path: [
      { x: -0.3, y: -0.065, dolly: -0.35 },
      { x: -0.04, y: 0.02, dolly: 0.02 },
      { x: 0.12, y: 0.07, dolly: 0.4 },
    ],
    travel: [key(0, 0), key(83, 1, "inOut")],
    focal: [key(0, 1.45), key(88, 1.05, "drift")],
    focus: [key(0, -0.34), key(71, 0.22, "drift")],
    aperture: [key(0, 0.018)],
  },
  documentary: {
    path: [
      { x: -0.073, y: 0.03, dolly: 0 },
      { x: 0.08, y: -0.03, dolly: 0.07 },
    ],
    travel: [key(0, 0), key(119, 1, "drift")],
    targetX: [key(0, 0), key(50, -0.028, "drift")],
    hand: 0.24,
    focus: [key(0, -0.18)],
    aperture: [key(0, 0.01)],
  },
} satisfies Record<OpticalTake, OpticalPlan>;

export const opticalTake = (name: OpticalTake): OpticalPlan => PLANS[name];
