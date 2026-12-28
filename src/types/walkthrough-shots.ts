import { z } from "zod";

/**
 * The framing of a short vertical film (`style.vertical.layout: "short"`): which part of the capture the phone's card
 * shows, phrase by phrase. File: public/projects/<id>/walkthrough/<chapter>/shots.json, one for every locale: beats,
 * clicks and events are looked up in each locale's own timeline and capture (src/lib/walkthrough/shots.ts).
 */
export const walkthroughShotCropSchema = z
  .object({
    /** The beat the move belongs to; alone, it starts a moment (0.2 s) before the beat. */
    beat: z.string().min(1),
    /** The crop's left, top and width in the capture's CSS pixels; its height follows from the card. */
    x: z.number().min(0),
    y: z.number().min(0),
    w: z.number().positive(),
    /** Start on the beat's click with this index (from 0). */
    click: z.number().int().min(0).optional(),
    /** Start on the beat's recorded event with this index (from 0; every event but typed characters counts). */
    event: z.number().int().min(0).optional(),
    /** Start at this share of the beat: 0 its first frame, 0.5 its middle. */
    part: z.number().min(0).max(1).optional(),
    /** Seconds the move starts before its click or event; negative starts it after. */
    lead: z.number().min(-5).max(5).optional(),
    /** Seconds the move takes (0.75 when left out). */
    sec: z.number().min(0.05).max(5).optional(),
  })
  .strict()
  .refine((shot) => [shot.click, shot.event, shot.part].filter((v) => v !== undefined).length <= 1, {
    message: "give at most one of click, event or part",
  })
  .refine((shot) => shot.lead === undefined || shot.click !== undefined || shot.event !== undefined, {
    message: "lead needs a click or an event",
  });
export type WalkthroughShotCrop = z.infer<typeof walkthroughShotCropSchema>;

export const walkthroughShotsSchema = z
  .object({
    version: z.literal(1),
    /** Set to true by whoever has looked at the framing; walkthrough:render refuses a short without it. */
    approved: z.boolean(),
    shots: z.array(walkthroughShotCropSchema).min(1),
  })
  .strict();
export type WalkthroughShots = z.infer<typeof walkthroughShotsSchema>;
