import { combineCameras, shownOnOutput, type CombinedCamera } from "../../motion/fx-camera";
import type { CameraState, LibraryOverlay } from "../../motion/library/types";
import type { DroppedCue, SoundEvent } from "../audio/cue-sounds";
import type { FxPlan } from "../../types/fx-plan";
import type { TimelineIR } from "../../types/timeline";
import { captionSafeZone, type CaptionUiZone } from "../captions/readability";
import { numeric } from "../timeline-ir/rational";
import type { FxCompileResult } from "./compile";
import { CUT_ZOOM_DEPTH } from "./cut-transitions";
import { timelineFps } from "./words";

export const FX_FINDING_CODES = [
  "FX_ORPHANED_WORD",
  "FX_EXCLUDED",
  "FX_DENSITY",
  "FX_OVERLAP_MAJOR",
  "FX_OVER_FACE",
  "FX_IN_UI_ZONE",
  "FX_IN_AD_ZONE",
  "FX_ZOOM_OVER_2X",
  "FX_NO_MATTE",
  "FX_HOOK_LATE",
  "FX_CTA_SHORT",
  "FX_CAPTION_COLLISION",
  "FX_DEAD_VISUAL",
  "FX_SFX_REPEAT",
  "FX_SFX_OFF_PEAK",
  "FX_SFX_DROPPED",
  "FX_SFX_UNCHECKED",
  "FX_CARD_OVERLAP",
  "FX_FAKE_UI",
  "FX_UNSOURCED_NUMBER",
  "FX_TRADEMARK",
] as const;
export type FxFindingCode = (typeof FX_FINDING_CODES)[number];

/** `error` blocks `fx:apply`; `warn` needs the editor's agreement or reason in fx-plan.md. */
export type FxFinding = {
  code: FxFindingCode;
  severity: "error" | "warn";
  effectId?: string;
  frame?: number;
  message: string;
  fix: string;
};

/** A box in shares of the 1080×1920 output frame. */
export type Box = { x: number; y: number; w: number; h: number };
/** The speaker's face on the output frame (after crop, punch and camera), as shares of width and height. */
export type FaceBox = { cx: number; cy: number; w: number; h: number };

export type FxCheckContext = {
  overlayOf: (block: string) => LibraryOverlay | undefined;
  /** Face on the output frame, when a subject track exists. */
  faceAt?: (frame: number) => FaceBox | undefined;
  /** Whether a matted window covers the output span [start, end). */
  matteCovers?: (start: number, end: number) => boolean;
  /** Peak zoom of a camera overlay with these props. */
  cameraPeak?: (block: string, props: Record<string, unknown>) => number;
  /** The box a block occupies with these props, when its size or place follows them (`overlayBox` on the item). */
  boxOf?: (block: string, props: Record<string, unknown>) => Box | undefined;
  /**
   * A camera block's state on a frame relative to its start (`cameraAt` with parsed props). With it the face checks
   * see the face where the plan's camera moves put it (a zoom, a card, a split), not where the edit left it.
   */
  cameraOf?: (block: string, props: Record<string, unknown>, frame: number, seed: string) => CameraState | undefined;
  /** Interface the reel plays under: organic or a paid placement. */
  zone?: CaptionUiZone;
  /** The captions' band on the output frame; a front card that meets it must make the captions yield. */
  captionBand?: Box;
  /** The sound events `fx:apply` would place, for the repeat and peak checks. */
  soundEvents?: readonly Pick<SoundEvent, "file" | "cueFrame" | "startFrame" | "durationInFrames" | "blockId">[];
  /** Cues the sound plan dropped (budget, spacing), so a lost impact is reported, not silent. */
  droppedCues?: readonly Pick<DroppedCue, "blockId" | "cueFrame" | "reason">[];
  /** Why the sound plan could not be built, when it could not: the sound checks then did not run. */
  soundUnchecked?: string;
  /** Output frame of a transcript word, for the brand check. */
  wordFrame?: (word: string) => number | undefined;
  /** Today's date (YYYY-MM-DD), for the age of a replica's reference screenshot. */
  today?: string;
};

/** Majors a 10 s window holds at each intensity before it reads as noise. */
export const MAJORS_PER_10S: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 3, 5: 4 };
export const HOOK_SEC = 3;
export const CTA_MIN_SEC = 2;
export const MAX_ZOOM = 2;
/** Frames an effect may touch the face before it counts (an entrance crossing it). */
export const FACE_GRACE_FRAMES = 3;
/** Where captions sit on a vertical reel when the project gives no band: the lower middle, above the interface. */
export const CAPTION_BAND: Box = { x: 0.06, y: 0.6, w: 0.88, h: 0.2 };
/** Longest stretch with no new effect and no cut, by intensity (none at 1–2: a lecture may rest). */
export const DEAD_VISUAL_SEC: Record<number, number | undefined> = { 3: 6, 4: 4, 5: 2.5 };
/** A replica's reference screenshot older than this is no longer fresh. */
export const REFERENCE_MAX_DAYS = 180;
/** Blocks that draw a brand's mark: only a spoken brand, never in a paid placement without rights. */
export const TRADEMARK_BLOCKS = new Set(["acc-logo-link"]);
/** Seconds around an effect within which its brand must be spoken. */
export const BRAND_SPOKEN_SEC = 2;

const boxesMeet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

const FRAME = { width: 1080, height: 1920 };

/** The open middle of a ring box: the box less a band of 18% of its shorter side in output pixels. */
export function ringHole(box: Box): Box {
  const band = 0.18 * Math.min(box.w * FRAME.width, box.h * FRAME.height);
  const bx = band / FRAME.width;
  const by = band / FRAME.height;
  return { x: box.x + bx, y: box.y + by, w: Math.max(0, box.w - 2 * bx), h: Math.max(0, box.h - 2 * by) };
}

/** Whether the face's ellipse lies wholly inside a box. */
const faceInside = (box: Box, face: FaceBox) =>
  face.cx - face.w / 2 >= box.x &&
  face.cx + face.w / 2 <= box.x + box.w &&
  face.cy - face.h / 2 >= box.y &&
  face.cy + face.h / 2 <= box.y + box.h;

/** Whether a block's box covers the face: a ring only by its band, so a face framed by it is not covered. */
export function coversFace(box: Box, face: FaceBox, kind: LibraryOverlay["boxKind"] = "solid"): boolean {
  if (!boxMeetsFace(box, face)) return false;
  return kind !== "ring" || !faceInside(ringHole(box), face);
}

/** The face moved by a combined camera; undefined when the camera puts it off screen (out of the card). */
export function faceThroughCamera(face: FaceBox, camera: CombinedCamera): FaceBox | undefined {
  const shown = shownOnOutput(camera, { x: face.cx, y: face.cy });
  if (!shown.visible) return undefined;
  return { cx: shown.x, cy: shown.y, w: face.w * shown.scale, h: face.h * shown.scale };
}

/** Whether a box meets the face's ellipse: the nearest point of the box falls inside it. */
export function boxMeetsFace(box: Box, face: FaceBox): boolean {
  const rx = face.w / 2;
  const ry = face.h / 2;
  const nx = Math.min(Math.max(face.cx, box.x), box.x + box.w);
  const ny = Math.min(Math.max(face.cy, box.y), box.y + box.h);
  return ((nx - face.cx) / rx) ** 2 + ((ny - face.cy) / ry) ** 2 <= 1;
}

/** The box an overlay occupies: its block's default box, moved to an anchor position in its props when given. */
function overlayBox(meta: LibraryOverlay | undefined, props: Record<string, unknown>): Box | undefined {
  if (!meta?.box) return undefined;
  const x = meta.anchorProps ? props[meta.anchorProps.x] : undefined;
  const y = meta.anchorProps ? props[meta.anchorProps.y] : undefined;
  if (typeof x === "number" && typeof y === "number")
    return { ...meta.box, x: x / FRAME.width - meta.box.w / 2, y: y / FRAME.height - meta.box.h / 2 };
  return meta.box;
}

/**
 * Checks a compiled fx plan before it is applied: words still on the timeline, density and overlap of majors, nothing
 * in front of the face, inside the platform's interface, zoom, mattes behind the subject, the hook and the CTA.
 */
export function checkFx(
  plan: FxPlan,
  timeline: TimelineIR,
  compiled: FxCompileResult,
  context: FxCheckContext,
): FxFinding[] {
  const fps = timelineFps(timeline);

  const findings: FxFinding[] = [];
  const effects = new Map(plan.effects.map((effect) => [effect.id, effect]));
  const placed = compiled.overlays.map((overlay) => {
    const effect = effects.get(overlay.fx!.effectId)!;
    return {
      overlay,
      effect,
      start: Math.round(numeric(overlay.start)),
      end: Math.round(numeric(overlay.end)),
      meta: context.overlayOf(overlay.block),
    };
  });

  for (const item of compiled.excluded)
    findings.push(
      item.orphan
        ? {
            code: "FX_ORPHANED_WORD",
            severity: "error",
            effectId: item.id,
            message: `${item.reason} (${item.orphan.why})`,
            fix: "Anchor the effect to a word that survived the edit, or drop it",
          }
        : {
            code: "FX_EXCLUDED",
            severity: "error",
            effectId: item.id,
            message: item.reason,
            fix: "Fix the block id or the cut it names",
          },
    );

  const majors = placed.filter((item) => item.effect.class === "major").sort((a, b) => a.start - b.start);
  for (let index = 1; index < majors.length; index += 1) {
    const [before, after] = [majors[index - 1]!, majors[index]!];
    if (after.start < before.end)
      findings.push({
        code: "FX_OVERLAP_MAJOR",
        severity: "error",
        effectId: after.effect.id,
        frame: after.start,
        message: `${after.effect.id} starts while major ${before.effect.id} is on screen`,
        fix: `End ${before.effect.id} before ${after.effect.id}, or make one an accent`,
      });
  }
  const limit = MAJORS_PER_10S[plan.intensity] ?? 2;
  const window = 10 * fps;
  for (const first of majors) {
    const inside = majors.filter((item) => item.start >= first.start && item.start < first.start + window);
    if (inside.length > limit) {
      findings.push({
        code: "FX_DENSITY",
        severity: "warn",
        effectId: inside[limit]!.effect.id,
        frame: first.start,
        message: `${inside.length} majors in 10 s from frame ${first.start}; intensity ${plan.intensity} holds ${limit}`,
        fix: "Drop the weakest beat's effect or lower it to an accent",
      });
      break;
    }
  }

  // The plan's camera moves on an output frame, so the face is checked where they put it.
  const cameras = context.cameraOf ? placed.filter((item) => item.effect.layer === "camera") : [];
  const cameraOn = (frame: number): CombinedCamera | undefined => {
    const states: CameraState[] = [];
    for (const item of cameras) {
      if (frame < item.start || frame >= item.end) continue;
      const state = context.cameraOf!(item.overlay.block, item.overlay.props, frame - item.start, item.overlay.id);
      if (state) states.push(state);
    }
    return states.length ? combineCameras(states) : undefined;
  };
  const shownFace = (frame: number): FaceBox | undefined => {
    const face = context.faceAt?.(frame);
    if (!face) return undefined;
    const camera = cameraOn(frame);
    return camera ? faceThroughCamera(face, camera) : face;
  };

  for (const item of placed) {
    const { effect, meta } = item;
    const box = context.boxOf?.(item.overlay.block, item.overlay.props) ?? overlayBox(meta, item.overlay.props);
    const front = effect.layer === "above-captions" || effect.layer === "below-captions";
    if (front && box && context.faceAt && meta?.boxKind !== "picture") {
      let touched = 0;
      for (let frame = item.start; frame < item.end; frame += 1) {
        const face = shownFace(frame);
        if (face && coversFace(box, face, meta?.boxKind)) touched += 1;
      }
      if (touched > FACE_GRACE_FRAMES)
        findings.push({
          code: "FX_OVER_FACE",
          severity: "error",
          effectId: effect.id,
          frame: item.start,
          message: `${effect.id} covers the face on ${touched} frames`,
          fix: "Anchor it beside the face (shoulder-left/right, above-head) or put it behind the subject",
        });
    }
    if (box && front && effect.anchor?.kind !== "frame" && meta?.boxKind !== "picture") {
      const zone = captionSafeZone("vertical", context.zone ?? "organic");
      const px = {
        left: box.x * FRAME.width,
        right: (box.x + box.w) * FRAME.width,
        top: box.y * FRAME.height,
        bottom: (box.y + box.h) * FRAME.height,
      };
      if (px.left < zone.left || px.right > zone.right || px.top < zone.top || px.bottom > zone.bottom) {
        const ad = (context.zone ?? "organic") !== "organic";
        findings.push({
          code: ad ? "FX_IN_AD_ZONE" : "FX_IN_UI_ZONE",
          severity: ad ? "error" : "warn",
          effectId: effect.id,
          frame: item.start,
          message: `${effect.id} reaches into the ${ad ? "ad" : "platform"} interface`,
          fix: "Move the anchor inward or shrink the block",
        });
      }
    }
    // Behind the subject a word may bleed off the sides, but its top under the platform's bar (or past the frame's
    // edge) is lost: a head-top anchor too high for the footage puts it there.
    if (box && effect.layer === "behind-subject" && meta?.boxKind !== "picture" && box.h < 0.9) {
      const zone = captionSafeZone("vertical", context.zone ?? "organic");
      const top = box.y * FRAME.height;
      if (top < zone.top)
        findings.push({
          code: "FX_IN_UI_ZONE",
          severity: "warn",
          effectId: effect.id,
          frame: item.start,
          message: `${effect.id}'s top is at y ${Math.round(top)}${top < 0 ? ", past the frame's edge" : ", under the platform's top bar"} (safe from ${zone.top})`,
          fix: "Move it down (anchor dy) or make it smaller; check the stills for the real head top",
        });
    }
    if (effect.layer === "behind-subject" && !(context.matteCovers?.(item.start, item.end) ?? false))
      findings.push({
        code: "FX_NO_MATTE",
        severity: "error",
        effectId: effect.id,
        frame: item.start,
        message: `${effect.id} is behind the subject on frames ${item.start}–${item.end} with no matte`,
        fix: "Run pnpm subject:track --project <id> --windows-from fx-plan",
      });
  }

  // Two front cards on the same pixels at once read as one muddle: the later should wait or move.
  const fronts = placed
    .filter(
      (item) =>
        (item.effect.layer === "above-captions" || item.effect.layer === "below-captions") &&
        item.meta?.boxKind !== "picture",
    )
    .map((item) => ({
      item,
      box: context.boxOf?.(item.overlay.block, item.overlay.props) ?? overlayBox(item.meta, item.overlay.props),
    }))
    .filter((entry): entry is { item: (typeof placed)[number]; box: Box } => entry.box !== undefined)
    .sort((a, b) => a.item.start - b.item.start);
  for (let index = 0; index < fronts.length; index += 1)
    for (let other = index + 1; other < fronts.length; other += 1) {
      const [a, b] = [fronts[index]!, fronts[other]!];
      const shared = Math.min(a.item.end, b.item.end) - b.item.start;
      if (shared > 0 && boxesMeet(a.box, b.box))
        findings.push({
          code: "FX_CARD_OVERLAP",
          severity: "warn",
          effectId: b.item.effect.id,
          frame: b.item.start,
          message: `${b.item.effect.id} lands on ${a.item.effect.id} for ${shared} frame${shared === 1 ? "" : "s"}`,
          fix: `Start ${b.item.effect.id} after ${a.item.effect.id} ends, or place them apart`,
        });
    }

  if (context.cameraPeak) {
    const cameras = placed.filter((item) => item.effect.layer === "camera");
    // The recut's punch-in (payload.transform.scale) is already on the picture the camera moves.
    const visual = timeline.tracks.filter((track) => track.kind === "visual");
    const clipScaleAt = (frame: number) => {
      for (const track of visual)
        for (const clip of track.clips) {
          const start = numeric(clip.start);
          const length = numeric(clip.source.end) - numeric(clip.source.start);
          if (frame >= start && frame < start + length) {
            const scale = (clip.payload?.transform as { scale?: unknown } | undefined)?.scale;
            return typeof scale === "number" && scale > 0 ? scale : 1;
          }
        }
      return 1;
    };
    for (const item of cameras) {
      const together = cameras.filter((other) => other.start < item.end && other.end > item.start);
      let punch = 1;
      for (let frame = item.start; frame < item.end; frame += 1) punch = Math.max(punch, clipScaleAt(frame));
      const zoom = together.reduce(
        (product, other) => product * context.cameraPeak!(other.overlay.block, other.overlay.props),
        punch,
      );
      if (zoom > MAX_ZOOM + 1e-9) {
        findings.push({
          code: "FX_ZOOM_OVER_2X",
          severity: "error",
          effectId: item.effect.id,
          frame: item.start,
          message: `camera zoom reaches ${zoom.toFixed(2)}× around ${item.effect.id}${punch > 1 ? ` (with the clip's ${punch}× punch-in)` : ""}`,
          fix: "Lower the punch scale or separate the camera moves",
        });
        break;
      }
    }
  }

  const hookFrames = HOOK_SEC * fps;
  if (plan.effects.length && !placed.some((item) => item.start < hookFrames && item.effect.class !== "finish"))
    findings.push({
      code: "FX_HOOK_LATE",
      severity: "warn",
      frame: 0,
      message: `nothing lands in the first ${HOOK_SEC} s`,
      fix: "Put the hook text and one major on the first charged word",
    });
  const ctaBeats = new Set(plan.beats.filter((beat) => beat.kind === "cta").map((beat) => beat.id));
  for (const item of placed)
    if (item.effect.beat && ctaBeats.has(item.effect.beat) && item.end - item.start < CTA_MIN_SEC * fps)
      findings.push({
        code: "FX_CTA_SHORT",
        severity: "warn",
        effectId: item.effect.id,
        frame: item.start,
        message: `CTA ${item.effect.id} shows ${((item.end - item.start) / fps).toFixed(1)} s`,
        fix: `Hold it ${CTA_MIN_SEC} s or more (until the last word plus padMs)`,
      });
  // A zoom-through dives into the picture: its depth is a zoom too (a film's default of 7 tears footage apart).
  for (const transition of plan.transitions) {
    if (transition.block !== "zoom-through") continue;
    const depth = typeof transition.props?.depth === "number" ? transition.props.depth : CUT_ZOOM_DEPTH;
    if (depth > MAX_ZOOM + 1e-9)
      findings.push({
        code: "FX_ZOOM_OVER_2X",
        severity: "error",
        ...(transition.id ? { effectId: transition.id } : {}),
        message: `zoom-through after ${transition.afterClip} dives ${depth}× into the picture`,
        fix: `Set props.depth to ${CUT_ZOOM_DEPTH} (at most ${MAX_ZOOM})`,
      });
  }

  // Captions: a front card that meets the caption band and does not make the captions give way reads on top of them.
  const band = context.captionBand ?? CAPTION_BAND;
  for (const item of placed) {
    const front = item.effect.layer === "above-captions" || item.effect.layer === "below-captions";
    if (!front || item.effect.yieldCaptions || item.overlay.yieldCaptions || item.meta?.yieldCaptions) continue;
    const box = context.boxOf?.(item.overlay.block, item.overlay.props) ?? overlayBox(item.meta, item.overlay.props);
    if (box && boxesMeet(box, band))
      findings.push({
        code: "FX_CAPTION_COLLISION",
        severity: "warn",
        effectId: item.effect.id,
        frame: item.start,
        message: `${item.effect.id} meets the captions' band and the captions stay`,
        fix: 'Set yieldCaptions: "hide" on the effect, or move it above the band',
      });
  }

  // Dead visual: the longest stretch with no new effect start and no cut, against the level's limit.
  const deadLimit = DEAD_VISUAL_SEC[plan.intensity];
  const pictureClips = timeline.tracks.some((track) => track.kind === "visual" && track.clips.length);
  if (deadLimit !== undefined && plan.effects.length && pictureClips) {
    const visual = timeline.tracks.filter((track) => track.kind === "visual");
    const ends = visual.flatMap((track) =>
      track.clips.map((clip) => numeric(clip.start) + numeric(clip.source.end) - numeric(clip.source.start)),
    );
    const duration = Math.round(Math.max(0, ...ends));
    const marks = [
      0,
      ...placed.map((item) => item.start),
      ...ends.slice(0, -1).map((end) => Math.round(end)),
      duration,
    ].sort((a, b) => a - b);
    // Every stretch, not only the longest: the longest may be covered by a slow push while a shorter one is bare.
    for (let index = 1; index < marks.length; index += 1) {
      const from = marks[index - 1]!;
      const length = marks[index]! - from;
      if (length <= deadLimit * fps) continue;
      // Something still on screen (a long card, a slow push) keeps the picture alive.
      if (placed.some((item) => item.start <= from && item.end >= from + length)) continue;
      findings.push({
        code: "FX_DEAD_VISUAL",
        severity: "warn",
        frame: from,
        message: `${(length / fps).toFixed(2)} s with nothing new on screen from frame ${from}; intensity ${plan.intensity} allows ${deadLimit} s`,
        fix: "Add a camera move or an accent on a beat in that stretch, or a cut transition",
      });
    }
  }

  // Sound: never the same file twice in a row from level 3, and every sound peaks on its picture event.
  const sounds = [...(context.soundEvents ?? [])].sort((a, b) => a.startFrame - b.startFrame);
  if (plan.intensity >= 3)
    for (let index = 1; index < sounds.length; index += 1)
      if (sounds[index]!.file === sounds[index - 1]!.file)
        findings.push({
          code: "FX_SFX_REPEAT",
          severity: "warn",
          frame: sounds[index]!.cueFrame,
          message: `${sounds[index]!.file} plays twice in a row (${sounds[index - 1]!.blockId}, ${sounds[index]!.blockId})`,
          fix: "Set another sfx kind on one of them, or let the second be silent",
        });
  for (const sound of sounds)
    if (sound.startFrame > sound.cueFrame + 1 || sound.cueFrame - sound.startFrame > sound.durationInFrames)
      findings.push({
        code: "FX_SFX_OFF_PEAK",
        severity: "warn",
        frame: sound.cueFrame,
        message: `${sound.file} for ${sound.blockId} does not peak on its event (starts ${sound.startFrame}, event ${sound.cueFrame})`,
        fix: "Choose a sound whose attack fits the cue, or move the effect",
      });

  for (const cue of context.droppedCues ?? [])
    findings.push({
      code: "FX_SFX_DROPPED",
      severity: "warn",
      frame: cue.cueFrame,
      message: `${cue.blockId} loses its sound at frame ${cue.cueFrame}: ${cue.reason}`,
      fix: "Space the effects, mark one cue silent on purpose (sfx: none), or accept it in fx-plan.md",
    });
  if (context.soundUnchecked)
    findings.push({
      code: "FX_SFX_UNCHECKED",
      severity: "warn",
      message: `the sound plan could not be built, so repeats, peaks and dropped cues were not checked: ${context.soundUnchecked}`,
      fix: "Fix the cause, then run fx:check again",
    });

  // Interfaces of other products: a replica needs a dated reference screenshot, a capture needs its file.
  for (const item of placed) {
    const ui = item.meta?.ui;
    if (!ui) continue;
    const source = item.effect.source;
    const ok =
      ui === "dated-replica"
        ? source?.kind === "dated-replica"
        : source?.kind === "capture" || source?.kind === "dated-replica";
    if (!ok)
      findings.push({
        code: "FX_FAKE_UI",
        severity: "error",
        effectId: item.effect.id,
        frame: item.start,
        message: `${item.effect.id} draws an interface (${item.overlay.block}) with no ${ui === "dated-replica" ? "dated reference screenshot" : "capture"}`,
        fix: 'Give source {kind: "dated-replica", referencePath, referenceDate} from a fresh screenshot, or a real capture',
      });
    else if (
      source?.kind === "dated-replica" &&
      context.today &&
      daysBetween(source.referenceDate, context.today) > REFERENCE_MAX_DAYS
    )
      findings.push({
        code: "FX_FAKE_UI",
        severity: "warn",
        effectId: item.effect.id,
        frame: item.start,
        message: `${item.effect.id}'s reference screenshot is from ${source.referenceDate}, older than ${REFERENCE_MAX_DAYS} days`,
        fix: "Take a fresh dated screenshot of the interface and rebuild against it",
      });
  }

  // Numbers carry a source: an effect on a number beat, or a data block, without one.
  const numberBeats = new Set(plan.beats.filter((beat) => beat.kind === "number").map((beat) => beat.id));
  for (const item of placed) {
    const onNumber = item.effect.beat !== undefined && numberBeats.has(item.effect.beat);
    const data = item.meta?.family === "data" && item.effect.layer !== "camera";
    if ((onNumber && item.effect.layer !== "camera") || data)
      if (!item.effect.source)
        findings.push({
          code: "FX_UNSOURCED_NUMBER",
          severity: onNumber ? "error" : "warn",
          effectId: item.effect.id,
          frame: item.start,
          message: `${item.effect.id} shows ${onNumber ? "a number" : "data"} with no source`,
          fix: 'Add source {kind: "spoken", words} for a figure the speaker says, or {kind: "url", url, checkedAsOf}',
        });
  }

  // Brands: only when spoken near the effect, never in a paid placement.
  for (const item of placed) {
    if (!TRADEMARK_BLOCKS.has(item.overlay.block)) continue;
    const source = item.effect.source;
    if (plan.placement === "ad" || (context.zone && context.zone !== "organic")) {
      findings.push({
        code: "FX_TRADEMARK",
        severity: "error",
        effectId: item.effect.id,
        frame: item.start,
        message: `${item.effect.id} shows a brand's mark in a paid placement`,
        fix: "Drop the mark from the ad, or attach the brand owner's written permission and lift it with the user",
      });
      continue;
    }
    const spokenAt = source?.kind === "spoken" ? context.wordFrame?.(source.words[0]) : undefined;
    if (source?.kind !== "spoken")
      findings.push({
        code: "FX_TRADEMARK",
        severity: "error",
        effectId: item.effect.id,
        frame: item.start,
        message: `${item.effect.id} shows a brand nobody says`,
        fix: 'Show a brand only where it is spoken: source {kind: "spoken", words: [first, last]}',
      });
    else if (spokenAt !== undefined && Math.abs(spokenAt - item.start) > BRAND_SPOKEN_SEC * fps)
      findings.push({
        code: "FX_TRADEMARK",
        severity: "warn",
        effectId: item.effect.id,
        frame: item.start,
        message: `${item.effect.id} shows the brand ${(Math.abs(spokenAt - item.start) / fps).toFixed(1)} s from where it is said`,
        fix: "Anchor the effect on the brand's word",
      });
  }

  return findings.sort((a, b) => (a.frame ?? -1) - (b.frame ?? -1) || a.code.localeCompare(b.code));
}
