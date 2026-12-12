import { z } from "zod";

const unit = z.number().min(0).max(1);
const share = z.number().min(0.0001).max(1);
const tangent = z.number().min(-12).max(12);

const pointSchema = z.object({ x: unit, y: unit }).strict();
const velocitySchema = z.object({ x: tangent, y: tangent }).strict();

export const carryAnchorSchema = z
  .object({
    subjectId: z.string().trim().min(1).max(128),
    sourceFrame: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    rect: z.object({ x: unit, y: unit, width: share, height: share }).strict(),
    pivot: pointSchema.optional(),
    velocity: velocitySchema.optional(),
    rotation: z.number().min(-180).max(180).optional(),
    depth: z.enum(["front", "behind-matte"]).optional(),
    matte: z.string().min(1).max(128).optional(),
    tracking: z.object({ confidence: unit, manual: z.boolean().optional() }).strict().optional(),
  })
  .strict()
  .superRefine((anchor, ctx) => {
    const { x, y, width, height } = anchor.rect;
    if (x + width > 1 + 1e-6 || y + height > 1 + 1e-6) {
      ctx.addIssue({ code: "custom", path: ["rect"], message: "The subject rectangle must fit the framed shot." });
    }
    if (anchor.depth === "behind-matte" && !anchor.matte) {
      ctx.addIssue({ code: "custom", path: ["matte"], message: "A behind-matte depth requires a matte reference." });
    }
  });

export const carryTrackSchema = z
  .object({
    intent: z.enum(["match", "continue", "stop", "break"]),
    durationFrames: z.number().int().min(1).max(600),
    format: z.enum(["landscape", "vertical", "square"]).optional(),
    from: carryAnchorSchema,
    to: carryAnchorSchema,
    fallback: z.enum(["cut", "hold", "manual"]),
  })
  .strict()
  .superRefine((track, ctx) => {
    if (track.intent !== "break" && track.from.subjectId !== track.to.subjectId) {
      ctx.addIssue({
        code: "custom",
        path: ["to", "subjectId"],
        message: "A continuous subject must retain its identity.",
      });
    }
    if (track.intent === "continue" && (!track.from.velocity || !track.to.velocity)) {
      ctx.addIssue({
        code: "custom",
        path: ["intent"],
        message: "Continued motion requires measured incoming and outgoing tangents.",
      });
    }
  });

export type CarryTrack = z.infer<typeof carryTrackSchema>;
export type CarryAnchor = z.infer<typeof carryAnchorSchema>;
export type CarryVelocity = z.infer<typeof velocitySchema>;
