/**
 * The series bible of a micro-drama season (RFC 0006 §5): `public/projects/<id>/pipeline/series-bible.json`,
 * rendered to `series-bible.md` by `series:bible --action render`. Characters, locations and props pin an entity
 * card revision; story state and continuity frames are appended once per delivered episode by
 * `series:bible --action update-state`, with the user's words.
 */
import { z } from "zod";
import { VoiceRefSchema } from "./elevenlabs";
import { PlaybookPlatformSchema } from "./playbook";

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, "letters, digits, hyphens or underscores");
const text = z.string().trim().min(1);
const episode = z.number().int().positive();
const sha256 = z.string().regex(/^[a-f0-9]{64}$/, "64 lowercase hex characters");
/** Project-relative path, never absolute and never climbing out. */
const projectPath = z
  .string()
  .min(1)
  .refine((value) => !value.startsWith("/") && !/^[A-Za-z]:[\\/]/.test(value), "must be project-relative")
  .refine((value) => !value.split(/[\\/]/).includes(".."), "must not contain ..");

export const SeriesCharacterSchema = z
  .object({
    id,
    name: text.optional(),
    /** Entity card id (kind `character`) and the revision every episode of the season uses. */
    entityCardId: id,
    pinnedRevision: z.number().int().positive(),
    voiceRef: VoiceRefSchema.optional(),
    speakingStyle: text.optional(),
    secret: text.optional(),
  })
  .strict();

/** A location (entity kind `location`) or a prop (entity kind `object`). */
export const SeriesEntityPinSchema = z
  .object({ id, name: text.optional(), entityCardId: id, pinnedRevision: z.number().int().positive() })
  .strict();

export const SeriesArcRowSchema = z
  .object({
    episode,
    title: text,
    turn: text,
    cliffhanger: text,
    opensLoops: z.array(id),
    closesLoops: z.array(id),
  })
  .strict();

export const SeriesApprovalSchema = z
  .object({
    /** The user's own words, verbatim. */
    answer: text,
    at: z.string().datetime(),
    channel: z.enum(["cli", "console"]),
  })
  .strict();

/** A fact of the story world with the episodes it holds for (a wound, a lost prop, an exposed secret). */
export const SeriesFactSchema = z
  .object({
    id,
    statement: text,
    validFromEpisode: episode,
    /** Absent: still true. Ending a fact needs a visible cause (`endedBy`). */
    validToEpisode: episode.optional(),
    endedBy: text.optional(),
  })
  .strict()
  .refine((fact) => fact.validToEpisode === undefined || fact.validToEpisode >= fact.validFromEpisode, {
    message: "validToEpisode must not precede validFromEpisode",
  })
  .refine((fact) => fact.validToEpisode === undefined || fact.endedBy !== undefined, {
    message: "a fact that ends needs endedBy: the visible cause",
  });

/** Concrete carry-over into the next episode: things, people, places and deadlines, never mood words. */
export const SeriesHandoffSchema = z
  .object({
    summary: text,
    objects: z.array(text),
    /** Character ids. */
    people: z.array(id),
    /** Location ids. */
    places: z.array(id),
    deadlines: z.array(text),
  })
  .strict()
  .refine(
    (handoff) => handoff.objects.length + handoff.people.length + handoff.places.length + handoff.deadlines.length > 0,
    "a handoff names at least one object, person, place or deadline",
  );

export const SeriesLoopStateSchema = z
  .object({
    id,
    openedInEpisode: episode,
    closedInEpisode: episode.optional(),
    /** Required when a loop closed earlier is open again. */
    reopenReason: text.optional(),
  })
  .strict()
  .refine((loop) => loop.closedInEpisode === undefined || loop.closedInEpisode >= loop.openedInEpisode, {
    message: "closedInEpisode must not precede openedInEpisode",
  });

export const SeriesVisualChangeSchema = z
  .object({
    id,
    /** A character, location or prop id of this bible. */
    entityId: id,
    description: text,
    /** Set when the change is undone on screen (stitches out, mural painted over): the visible cause. */
    endedBy: text.optional(),
  })
  .strict();

/**
 * The state after one delivered episode. `facts`, `openLoops`, `props` and `visualChanges` record what this episode
 * established or changed; the latest entry per id wins. `knowledge` and `audienceKnows` add who learned which fact.
 */
export const SeriesStoryStateSchema = z
  .object({
    episode,
    handoff: SeriesHandoffSchema,
    facts: z.array(SeriesFactSchema),
    /** Which character learned which fact by the end of this episode. */
    knowledge: z.array(z.object({ characterId: id, factId: id, note: text.optional() }).strict()),
    /** Facts the audience learned by the end of this episode: the audience may know what characters do not. */
    audienceKnows: z.array(id),
    openLoops: z.array(SeriesLoopStateSchema),
    props: z.array(z.object({ id, where: text }).strict()),
    visualChanges: z.array(SeriesVisualChangeSchema),
    deliveredAt: z.string().datetime(),
    approvedBy: SeriesApprovalSchema,
  })
  .strict();

const continuityFrame = {
  episode,
  /** A character, location or prop id of this bible. */
  entityId: id,
  assetSha256: sha256,
  /** The still, relative to the project folder. */
  path: projectPath,
  /** What drifted after this still (a migrated wardrobe item, a face change), for the next episode's pack. */
  driftNote: text.optional(),
};

/** A still from a delivered episode for the next episode's references; only from before the first drift point. */
export const SeriesContinuityFrameSchema = z.object({ ...continuityFrame, beforeDriftPoint: z.literal(true) }).strict();

export const SeriesBibleSchema = z
  .object({
    version: z.literal(1),
    logline: text,
    seasonQuestion: text,
    trope: text,
    tone: text,
    platforms: z.array(PlaybookPlatformSchema).min(1),
    episodeLengthSec: z.number().positive().max(600),
    episodeCount: z.number().int().positive().max(500),
    characters: z.array(SeriesCharacterSchema).min(1),
    locations: z.array(SeriesEntityPinSchema),
    props: z.array(SeriesEntityPinSchema),
    arc: z.array(SeriesArcRowSchema),
    storyState: z.array(SeriesStoryStateSchema),
    continuityFrames: z.array(SeriesContinuityFrameSchema),
  })
  .strict();

/** `update-state --input`: one delivered episode's story state and its continuity frames; the CLI adds the approval. */
export const SeriesStateUpdateSchema = z
  .object({
    episode,
    handoff: SeriesHandoffSchema,
    facts: z.array(SeriesFactSchema),
    knowledge: SeriesStoryStateSchema.shape.knowledge,
    audienceKnows: z.array(id),
    openLoops: z.array(SeriesLoopStateSchema),
    props: SeriesStoryStateSchema.shape.props,
    visualChanges: z.array(SeriesVisualChangeSchema),
    /** Defaults to the time of the update. */
    deliveredAt: z.string().datetime().optional(),
    /** `beforeDriftPoint` is checked by update-state, which refuses any frame not marked true. */
    continuityFrames: z.array(
      z.object({ ...continuityFrame, episode: episode.optional(), beforeDriftPoint: z.boolean() }).strict(),
    ),
  })
  .strict();

/**
 * `check --input`: a draft episode outline for the pre-episode continuity gate. It declares the facts, loops,
 * knowledge, props and visual changes it uses or changes; the gate reads only this and the bible.
 */
export const SeriesEpisodeDraftSchema = z
  .object({
    episode: episode.optional(),
    /** Facts the episode relies on. */
    usesFacts: z.array(id).default([]),
    /** Facts this episode establishes. */
    newFacts: z.array(SeriesFactSchema).default([]),
    /** Facts this episode ends on screen. */
    endsFacts: z.array(z.object({ id, because: text }).strict()).default([]),
    /** Facts revealed in this episode, to the audience and/or named characters. */
    reveals: z
      .array(
        z
          .object({ factId: id, audience: z.boolean().default(false), characters: z.array(id).default([]) })
          .strict()
          .refine(
            (reveal) => reveal.audience || reveal.characters.length > 0,
            "a reveal names the audience or a character",
          ),
      )
      .default([]),
    /** A character acting on knowledge: each fact must be known to them by then. */
    actions: z
      .array(z.object({ characterId: id, actsOn: z.array(id).min(1), note: text.optional() }).strict())
      .default([]),
    /** Where props are in this episode; a move from the last known place needs `because`. */
    props: z.array(z.object({ id, where: text, because: text.optional() }).strict()).default([]),
    /** Whether a recorded visual change shows; undoing or restoring one needs `because`. */
    visualChanges: z.array(z.object({ id, present: z.boolean(), because: text.optional() }).strict()).default([]),
    loops: z
      .object({
        opens: z.array(id).default([]),
        closes: z.array(id).default([]),
        reopens: z.array(z.object({ id, reason: text }).strict()).default([]),
      })
      .strict()
      .default({ opens: [], closes: [], reopens: [] }),
  })
  .strict();

export type SeriesBible = z.infer<typeof SeriesBibleSchema>;
export type SeriesStateUpdate = z.infer<typeof SeriesStateUpdateSchema>;
export type SeriesStoryState = z.infer<typeof SeriesStoryStateSchema>;
export type SeriesContinuityFrame = z.infer<typeof SeriesContinuityFrameSchema>;
export type SeriesEpisodeDraft = z.infer<typeof SeriesEpisodeDraftSchema>;
export type SeriesFact = z.infer<typeof SeriesFactSchema>;
