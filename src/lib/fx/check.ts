import type { LibraryOverlay } from "../../motion/library/types";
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
  /** Interface the reel plays under: organic or a paid placement. */
  zone?: CaptionUiZone;
};

/** Majors a 10 s window holds at each intensity before it reads as noise. */
export const MAJORS_PER_10S: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 3, 5: 4 };
export const HOOK_SEC = 3;
export const CTA_MIN_SEC = 2;
export const MAX_ZOOM = 2;
/** Frames an effect may touch the face before it counts (an entrance crossing it). */
export const FACE_GRACE_FRAMES = 3;

const FRAME = { width: 1080, height: 1920 };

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

  for (const item of placed) {
    const { effect, meta } = item;
    const box = context.boxOf?.(item.overlay.block, item.overlay.props) ?? overlayBox(meta, item.overlay.props);
    const front = effect.layer === "above-captions" || effect.layer === "below-captions";
    if (front && box && context.faceAt) {
      let touched = 0;
      for (let frame = item.start; frame < item.end; frame += 1) {
        const face = context.faceAt(frame);
        if (face && boxMeetsFace(box, face)) touched += 1;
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
    if (box && front && effect.anchor?.kind !== "frame") {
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

  return findings.sort((a, b) => (a.frame ?? -1) - (b.frame ?? -1) || a.code.localeCompare(b.code));
}
