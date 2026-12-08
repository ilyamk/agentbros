import { z } from "zod";

const Unit = z.number().finite().min(0).max(1);
const Frame = z.number().int().nonnegative();

/**
 * One matted window of the picture asset: `alpha/frame-%05d.png` files numbered by the asset's own (30 fps master)
 * frame, so frame `n` of the mask is source frame `n` of every recut clip that plays the asset. `pattern` is
 * public-relative (for `staticFile`); `receiptSha256` pins the window's `matte.json`.
 */
export const SubjectMatteWindowSchema = z
  .object({
    startFrame: Frame,
    endFrame: z.number().int().positive(),
    pattern: z
      .string()
      .regex(/^projects\/[A-Za-z0-9][A-Za-z0-9_-]*\/pipeline\/subject\/matte\/w\d+-\d+\/alpha\/frame-%05d\.png$/),
    receiptSha256: z.string().regex(/^[a-f0-9]{64}$/),
    /** Mean alpha change over stable edge pixels after temporal smoothing (0..255), from the matte receipt. */
    flickerStableEdge: z.number().nonnegative().nullable(),
  })
  .strict()
  .refine((window) => window.endFrame > window.startFrame, { message: "endFrame must follow startFrame" });

/**
 * `pipeline/subject-track.json`: the speaker's face on every frame of the picture asset a recut plays (the 30 fps
 * normalised master), smoothed without lag, plus the matted windows behind-subject effects need. Coordinates are
 * normalised to the asset's frame: `cx`, `w` by width, `cy` by height; `conf` 0 marks frames with no usable face.
 */
export const SubjectTrackSchema = z
  .object({
    version: z.literal(1),
    projectId: z.string().min(1),
    assetId: z.string().regex(/^sha256:[a-f0-9]{64}$/),
    assetSha256: z.string().regex(/^[a-f0-9]{64}$/),
    fps: z.literal(30),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    frameCount: z.number().int().positive(),
    engine: z.enum(["vision", "yunet"]),
    sampleFps: z.number().positive().max(30),
    tauSec: z.number().nonnegative().max(2),
    face: z
      .object({
        startFrame: Frame,
        cx: z.array(Unit),
        cy: z.array(Unit),
        w: z.array(Unit),
        conf: z.array(Unit),
      })
      .strict()
      .refine(
        (face) => [face.cy, face.w, face.conf].every((values) => values.length === face.cx.length),
        "face arrays must have one value per frame",
      ),
    /** End-exclusive source shots the smoothing restarts at. */
    shots: z.array(z.object({ startFrame: Frame, endFrame: z.number().int().positive() }).strict()),
    mattes: z.array(SubjectMatteWindowSchema),
  })
  .strict();

export type SubjectTrack = z.infer<typeof SubjectTrackSchema>;
export type SubjectMatteWindow = z.infer<typeof SubjectMatteWindowSchema>;
