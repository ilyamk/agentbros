import { z } from "zod";
import type { RecipeIdSchema, RecipeRequestSchema } from "../../types/recipes";
import type { ProjectConfig } from "../../types/video";
import { CliErrorObject } from "../cli";

type RecipeId = z.infer<typeof RecipeIdSchema>;
type Request = z.infer<typeof RecipeRequestSchema>;
type Beat = Request["beats"][number];
type Media = Request["media"][number];

const variation = (
  shortSec: number,
  longSec: number,
  weights: readonly [number, number, number, number, number],
  fadeAfter: readonly number[] = [],
) => ({ shortSec, longSec, weights, fadeAfter });

export const RECIPE_EDITIONS = {
  "social-hook": variation(20, 45, [2, 3, 5, 4, 2]),
  "ad-direct": variation(10, 20, [2, 3, 5, 4, 3]),
  "product-demo": variation(15, 30, [2, 3, 7, 4, 2]),
  "educational-explainer": variation(30, 90, [2, 4, 6, 6, 3]),
  "youtube-chapter": variation(6, 12, [2, 3, 4, 4, 2]),
  "documentary-story": variation(30, 60, [2, 4, 7, 5, 3], [0]),
  "music-motion": variation(16, 32, [2, 4, 3, 5, 2]),
} satisfies Record<RecipeId, ReturnType<typeof variation>>;

export const RecipeBindingSchema = z
  .object({
    beat: z.string(),
    slot: z.string(),
    source: z.string().optional(),
    placeholder: z.string().optional(),
    evidence: z.object({ label: z.string(), limitation: z.string().optional() }).optional(),
    sourceSha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .strict();
export type RecipeBinding = z.infer<typeof RecipeBindingSchema>;

const invalid = (message: string): never => {
  throw new CliErrorObject({ code: "VALIDATION", message });
};

const overlap = 12;

/** Exact allocation on the output clock. Explicit shot lengths and reading holds reserve their space first. */
export function editorialPlan(request: Request, beatIds: readonly string[], fps: number) {
  const settings = request.editorial!;
  if (settings.art?.sound === "silent" && settings.soundtrack) invalid("A silent treatment cannot mount music.");
  const edition = RECIPE_EDITIONS[request.recipeId];
  const byId = new Map(request.beats.map((beat) => [beat.id, beat]));
  const timing = new Map<string, { duration: number; transition: "cut" | "fade"; readingHold?: number }>();
  const bindings: RecipeBinding[] = [];
  const mediaBySlot = new Map<string, Media>();
  for (const media of request.media) {
    if (!media.slot) invalid("Label every editorial media asset with a slot.");
    if (mediaBySlot.has(media.slot!)) invalid(`Duplicate media slot: ${media.slot}.`);
    mediaBySlot.set(media.slot!, media);
  }
  const mediaFor = (beat: Beat | undefined): Media | undefined =>
    beat?.mediaSlot ? mediaBySlot.get(beat.mediaSlot) : undefined;
  const findings: string[] = [];
  const chosen = settings.edition === "short" ? edition.shortSec : edition.longSec;
  const music = request.recipeId === "music-motion";
  if (!music && settings.tempo) invalid("A tempo grid applies to the music-motion recipe.");
  const score = music ? (settings.tempo ?? { bpm: 120, beatsPerBar: 4 }) : undefined;
  const bars = score ? (settings.edition === "short" ? 8 : 16) : undefined;
  const beatTotal = bars && score ? bars * score.beatsPerBar : undefined;
  const beatFrame = (beat: number) => Math.round((beat * fps * 60) / (score?.bpm ?? 120));
  const gridLength = beatTotal === undefined ? undefined : beatFrame(beatTotal);
  const target =
    request.durationSec === undefined ? (gridLength ?? chosen * fps) : Math.round(request.durationSec * fps);
  if (gridLength !== undefined && target !== gridLength)
    invalid(`For ${bars} bars at ${score?.bpm} BPM, omit durationSec or set it to ${gridLength / fps}.`);

  const transitions = beatIds.map((id, index) =>
    index === beatIds.length - 1 || settings.quiet
      ? "cut"
      : (byId.get(id)?.transition ?? (edition.fadeAfter.includes(index) ? "fade" : "cut")),
  );
  const slots = beatIds.map((id, index) => {
    const b = byId.get(id);
    const media = mediaFor(b);
    if (b?.selfContained && b.mediaSlot) invalid(`Beat ${id} cannot use a media slot and be self-contained.`);
    if (b?.evidence && !media) invalid(`Beat ${id} needs a bound media slot to lock its evidence.`);
    if (b?.evidence && media && /^https?:\/\//iu.test(media.source))
      invalid(`Import a local copy before locking proof for ${id}.`);
    if (b?.mediaSlot)
      bindings.push({
        beat: id,
        slot: b.mediaSlot,
        ...(media ? { source: media.source } : {}),
        ...(b.evidence ? { evidence: b.evidence } : {}),
      });
    if (media?.allowedFormats && request.formats.some((format) => !media.allowedFormats!.includes(format)))
      invalid(`Media slot ${media.slot} must be cleared for all requested formats.`);
    if (b?.mediaSlot && !media)
      findings.push(`Supply media for ${id} in slot ${b.mediaSlot}. The draft uses its template or a placeholder.`);
    const transition = transitions[index]!;
    const incoming = transitions[index - 1] === "fade" ? overlap : 0;
    const outgoing = transition === "fade" ? overlap : 0;
    const readingHold = b?.readingHoldSec === undefined ? undefined : Math.ceil(b.readingHoldSec * fps);
    const duration = b?.durationSec !== undefined ? Math.round(b.durationSec * fps) : undefined;
    const minimum = Math.max(1, readingHold ?? 1) + incoming + outgoing;
    if (duration !== undefined && duration < minimum)
      invalid(`Extend beat ${id} to preserve its reading hold and transition overlaps.`);
    return { id, transition, readingHold, duration, minimum, weight: edition.weights[index]! };
  });
  const fullLength = target + slots.filter((s) => s.transition === "fade").length * overlap;
  const free = slots.filter((s) => s.duration === undefined);
  const spare = fullLength - slots.reduce((total, slot) => total + (slot.duration ?? slot.minimum), 0);
  if (spare < 0 || (!free.length && spare !== 0))
    invalid("Editorial shot lengths and reading holds must fit the requested duration.");
  const weights = free.reduce((total, s) => total + s.weight, 0);
  const snapScore =
    beatTotal !== undefined &&
    free.length === slots.length &&
    slots.every((slot) => slot.transition === "cut" && slot.readingHold === undefined);
  let total = 0;
  let placed = 0;
  for (const slot of slots) {
    let duration = slot.duration;
    if (duration === undefined) {
      total += slot.weight;
      if (snapScore) {
        const next = beatFrame(Math.round((beatTotal * total) / weights));
        duration = next - placed;
        placed = next;
      } else {
        const next = Math.round((spare * total) / weights);
        duration = slot.minimum + next - placed;
        placed = next;
      }
    }
    timing.set(slot.id, { duration, transition: slot.transition, readingHold: slot.readingHold });
  }

  return {
    settings,
    mediaFor,
    timing,
    durationInFrames: target,
    bindings,
    findings,
    ...(score && beatTotal !== undefined
      ? {
          beatGrid: Array.from({ length: beatTotal + 1 }, (_, beat) => ({
            frame: beatFrame(beat),
            beat,
            downbeat: beat % score.beatsPerBar === 0,
          })),
        }
      : {}),
  };
}

/** Propose a local replacement against a saved project without rewriting authors' timing or template settings. */
export function rebindRecipeSlot(
  project: ProjectConfig,
  bindings: readonly RecipeBinding[],
  slot: string,
  media: Pick<Media, "kind" | "source" | "allowedFormats">,
): ProjectConfig {
  const selected = bindings.filter((entry) => entry.slot === slot);
  if (!selected.length) invalid(`Unknown editorial media slot: ${slot}.`);
  if (selected.some((entry) => entry.evidence))
    invalid(`Slot ${slot} supplies locked evidence. Start a new evidence revision.`);
  if (media.allowedFormats && project.formats.some((format) => !media.allowedFormats!.includes(format)))
    invalid(`Replacement for ${slot} must be cleared for all project formats.`);
  const replacements = new Map(selected.map((entry) => [entry.beat, entry]));
  const existing = new Map(project.scenes.map((scene) => [scene.id, scene]));
  for (const { beat, source, placeholder } of selected) {
    const current = existing.get(beat);
    if (!current) invalid(`Bound beat ${beat} is missing.`);
    if (media.kind === "video" && current?.template && "imageUrl" in current.template.props)
      invalid(`Beat ${beat} uses an image-only template.`);
    if (current?.imageUrl !== (source ?? placeholder))
      invalid(`Beat ${beat} has an independently edited source. Reconcile the slot before replacing it.`);
  }
  return {
    ...project,
    scenes: project.scenes.map((scene) =>
      replacements.has(scene.id)
        ? { ...scene, imageUrl: media.source, visualType: media.kind === "video" ? "video" : "photo" }
        : scene,
    ),
  };
}

export const RecipeReplacementSchema = z
  .object({
    projectId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/),
    slot: z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/),
    media: z
      .object({
        source: z.string().min(1),
        kind: z.enum(["image", "video"]),
        allowedFormats: z
          .array(z.enum(["vertical", "square", "landscape"]))
          .min(1)
          .max(3)
          .optional(),
      })
      .strict(),
  })
  .strict();
