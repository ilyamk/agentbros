import type { Cue, LibraryOverlay } from "../../motion/library/types";
import { CUT_PRESENTATIONS, invalidCutProps, isCutPresentation } from "./cut-transitions";
import type { FxPlan, FxEffect } from "../../types/fx-plan";
import type { EditCommand, OverlayAnchor, TimelineIR, TimelineOverlay } from "../../types/timeline";
import { compileTimelineIR } from "../timeline-ir/compiler";
import { compare, fraction, numeric } from "../timeline-ir/rational";
import { renderBoundary } from "../timeline-ir/render";
import { explainOrphan, timelineFps, wordClockFromTimeline, type ClockWord, type OrphanReason } from "./words";

/** What the compiler needs of a library block, for the props the plan passes (the catalogue's cues use defaults). */
export type FxBlockInfo = {
  cues: (props: Record<string, unknown>) => Cue[];
  durationFor: (props: Record<string, unknown>) => number;
  overlay?: LibraryOverlay;
};

/**
 * An anchor's position in output pixels over an effect's output frames [startFrame, endFrame) (the subject track's
 * median there), or undefined when no frame of the window shows the face. `scale` is the face's width and `headRise`
 * the height from the face's centre up to the skull top (the face engine's head model), both in px.
 */
export type AnchorResolver = (
  anchor: OverlayAnchor,
  window: { startFrame: number; endFrame: number },
) => { x: number; y: number; scale?: number; headRise?: number } | undefined;

/** The output frame anchors resolve in: the vertical master. */
export const FX_OUTPUT = { width: 1080, height: 1920 } as const;

export type FxCompileContext = {
  block: (id: string) => FxBlockInfo | undefined;
  planHash: string;
  /** `recording-edit.json` mapping and transcript ids, to explain words missing from the timeline. */
  orphans?: Parameters<typeof explainOrphan>[1];
  resolveAnchor?: AnchorResolver;
};

export type FxExclusion = { id: string; reason: string; orphan?: { word: string; why: OrphanReason } };
export type FxWarning = { id: string; message: string };

export type FxCompileResult = {
  overlays: TimelineOverlay[];
  transitions: {
    trackId: string;
    clipId: string;
    block: string;
    durationFrames: number;
    props?: Record<string, unknown>;
  }[];
  /** The edit commands `fx:apply` sends, overlays first, then transitions. */
  commands: EditCommand[];
  excluded: FxExclusion[];
  warnings: FxWarning[];
};

/** Text that reads with a word appears this many frames before it, so the eye meets it as the ear does. */
export const TEXT_LEAD_FRAMES = 2;
/** Longest effect: longer holds belong to the picture, not an overlay. */
export const MAX_EFFECT_SEC = 15;
/** Overlay ids the compiler owns; `fx:apply` replaces exactly these. */
export const FX_OVERLAY_PREFIX = "fx-";

/** The block's hero cue: the one sound the moment is about, else its first hit or land, else frame 0. */
export function heroCueFrame(cues: readonly Cue[]): number {
  return (
    cues.find((cue) => cue.weight === "hero")?.frame ??
    cues.find((cue) => cue.kind === "hit" || cue.kind === "land")?.frame ??
    0
  );
}

const msToFrames = (ms: number, fps: number) => Math.round((ms * fps) / 1000);

class Orphan extends Error {
  constructor(readonly word: string) {
    super(`word ${word} is not on the timeline`);
  }
}

/**
 * Compiles an approved fx plan against one timeline revision into overlays and cut transitions, every time from the
 * timeline's own word clock. An effect whose word is gone is excluded and reported, never moved. Pure: the block
 * registry, plan hash and anchor resolver come in through `context`.
 */
export function compileFxPlan(plan: FxPlan, timeline: TimelineIR, context: FxCompileContext): FxCompileResult {
  const snapshot = compileTimelineIR(timeline);
  const fps = timelineFps(timeline);
  const total = snapshot.durationInFrames;
  const clock = wordClockFromTimeline(timeline);
  const excluded: FxExclusion[] = [];
  const warnings: FxWarning[] = [];
  const overlays: TimelineOverlay[] = [];
  const word = (id: string): ClockWord => {
    const found = clock.get(id);
    if (!found) throw new Orphan(id);
    return found;
  };

  for (const effect of plan.effects) {
    const info = context.block(effect.block);
    if (!info) {
      excluded.push({ id: effect.id, reason: `unknown overlay block ${effect.block}` });
      continue;
    }
    try {
      overlays.push(compileEffect(effect, info));
    } catch (error) {
      if (!(error instanceof Orphan)) throw error;
      excluded.push({
        id: effect.id,
        reason: error.message,
        orphan: { word: error.word, why: explainOrphan(error.word, context.orphans ?? {}) },
      });
    }
  }

  function compileEffect(effect: FxEffect, info: FxBlockInfo): TimelineOverlay {
    const at = word(effect.at.word);
    if (at.clipped)
      warnings.push({ id: effect.id, message: `word ${at.id} is cut by a clip edge; its onset is the edge` });
    const atFrame = at.start + msToFrames(effect.at.offsetMs ?? 0, fps);
    const lead = effect.layer === "camera" ? 0 : TEXT_LEAD_FRAMES;
    const hero = effect.align === "hero-cue" ? heroCueFrame(info.cues(effect.props)) : lead;
    let start = Math.round(atFrame - hero);
    if (start < 0) {
      warnings.push({ id: effect.id, message: `starts ${-start} frames before the timeline; clamped to 0` });
      start = 0;
    }
    let end: number;
    if (effect.until) {
      const until = word(effect.until.word);
      end = Math.round(until.end + msToFrames(effect.until.padMs ?? 0, fps));
    } else if (effect.durationMs !== undefined) end = start + msToFrames(effect.durationMs, fps);
    else end = start + info.durationFor(effect.props);
    const max = MAX_EFFECT_SEC * fps;
    if (end - start > max) {
      warnings.push({ id: effect.id, message: `longer than ${MAX_EFFECT_SEC} s; cut to ${MAX_EFFECT_SEC} s` });
      end = start + max;
    }
    if (end > total) end = total;
    if (end <= start) throw new Error(`Effect ${effect.id}: ends before it starts (${start}..${end})`);

    const props: Record<string, unknown> = { ...effect.props };
    if (effect.ticks?.length) {
      // The block names the prop its per-item frames go to; one that takes none never receives a stray key.
      const tickProp = info.overlay?.ticks;
      if (!tickProp)
        warnings.push({ id: effect.id, message: `${effect.block} takes no ticks; the plan's ticks are ignored` });
      else
        props[tickProp] = effect.ticks.map((tick) => {
          const frame = word(tick.word).start + msToFrames(tick.offsetMs ?? 0, fps) - start;
          if (frame < 0 || frame >= end - start)
            warnings.push({ id: effect.id, message: `tick on ${tick.word} falls outside the effect` });
          return Math.max(0, Math.round(frame));
        });
    }
    const anchorProps = info.overlay?.anchorProps;
    if (effect.anchor && anchorProps && context.resolveAnchor) {
      const point = context.resolveAnchor(effect.anchor, { startFrame: start, endFrame: end });
      if (point) {
        const share = anchorProps.unit === "share";
        const clamp = (value: number) => Math.min(1, Math.max(0, value));
        props[anchorProps.x] = share ? Number(clamp(point.x / FX_OUTPUT.width).toFixed(4)) : Math.round(point.x);
        props[anchorProps.y] = share ? Number(clamp(point.y / FX_OUTPUT.height).toFixed(4)) : Math.round(point.y);
        if (anchorProps.scale && point.scale !== undefined) props[anchorProps.scale] = point.scale;
        if (anchorProps.headRise && point.headRise !== undefined) props[anchorProps.headRise] = point.headRise;
      } else
        warnings.push({
          id: effect.id,
          message: `anchor ${effect.anchor.kind} found no face over frames ${start}..${end}; the block keeps its own position`,
        });
    }
    const yieldCaptions = effect.yieldCaptions ?? info.overlay?.yieldCaptions;
    return {
      id: `${FX_OVERLAY_PREFIX}${effect.id}`,
      block: effect.block,
      props,
      start: fraction(start),
      end: fraction(end),
      layer: effect.layer,
      ...(effect.anchor ? { anchor: effect.anchor } : {}),
      ...(yieldCaptions ? { yieldCaptions } : {}),
      fx: { planHash: context.planHash, effectId: effect.id },
    };
  }

  const transitions: FxCompileResult["transitions"] = [];
  for (const [index, transition] of plan.transitions.entries()) {
    const id = transition.id ?? `t${index + 1}`;
    const track = snapshot.tracks.find(
      (candidate) => candidate.kind === "visual" && candidate.clips.some((clip) => clip.id === transition.afterClip),
    );
    if (!track) {
      excluded.push({ id, reason: `no visual clip ${transition.afterClip}` });
      continue;
    }
    if (!isCutPresentation(transition.block)) {
      excluded.push({
        id,
        reason: `${transition.block} is not a cut transition the timeline draws (${Object.keys(CUT_PRESENTATIONS).join(", ")})`,
      });
      continue;
    }
    const at = track.clips.findIndex((clip) => clip.id === transition.afterClip);
    const clip = track.clips[at]!;
    const next = track.clips[at + 1];
    if (!next || compare(next.start, clip.end) !== 0) {
      excluded.push({ id, reason: `clip ${clip.id} has no clip joined after it` });
      continue;
    }
    if (clip.transition.kind === "presentation" && clip.transition.source === "editor") {
      excluded.push({ id, reason: `clip ${clip.id} has a transition chosen in Studio` });
      continue;
    }
    if (transitions.some((placed) => placed.trackId === track.id && placed.clipId === clip.id)) {
      excluded.push({ id, reason: `more than one transition on the cut after ${clip.id}` });
      continue;
    }
    const limits = CUT_PRESENTATIONS[transition.block];
    const durationFrames = Math.min(
      Math.round((limits.maxFrames * fps) / 30),
      Math.max(Math.round((limits.minFrames * fps) / 30), Math.round(msToFrames(transition.durationMs, fps))),
    );
    if (durationFrames >= Math.min(numeric(clip.duration), numeric(next.duration))) {
      excluded.push({ id, reason: `${durationFrames} frames do not fit both clips around the cut after ${clip.id}` });
      continue;
    }
    const props = { ...transition.props };
    const invalid = invalidCutProps(transition.block, props);
    if (invalid.length) {
      excluded.push({ id, reason: `unsupported ${transition.block} properties: ${invalid.join(", ")}` });
      continue;
    }
    // A match cut meets the two shots on the speaker's face: the outgoing face before the cut, the incoming after it.
    if (transition.block === "match-cut" && context.resolveAnchor) {
      const cut = renderBoundary(clip.end, snapshot.timebase, fps);
      const share = (point: { x: number; y: number }) => ({
        x: Number(Math.min(1, Math.max(0, point.x / FX_OUTPUT.width)).toFixed(4)),
        y: Number(Math.min(1, Math.max(0, point.y / FX_OUTPUT.height)).toFixed(4)),
      });
      const before = context.resolveAnchor({ kind: "face" }, { startFrame: Math.max(0, cut - 6), endFrame: cut });
      const after = context.resolveAnchor({ kind: "face" }, { startFrame: cut, endFrame: cut + 6 });
      if (before && props.originX === undefined && props.originY === undefined) {
        const point = share(before);
        props.originX = point.x;
        props.originY = point.y;
      }
      if (after && props.toX === undefined && props.toY === undefined) {
        const point = share(after);
        props.toX = point.x;
        props.toY = point.y;
      }
    }
    transitions.push({
      trackId: track.id,
      clipId: clip.id,
      block: transition.block,
      durationFrames,
      ...(Object.keys(props).length ? { props } : {}),
    });
  }

  const commands: EditCommand[] = [
    ...overlays.map((overlay): EditCommand => ({ type: "add-overlay", overlay })),
    ...transitions.map((transition): EditCommand => ({
      type: "transition",
      trackId: transition.trackId,
      clipId: transition.clipId,
      transition: {
        kind: "presentation",
        block: transition.block,
        duration: fraction(transition.durationFrames),
        ...(transition.props ? { props: transition.props } : {}),
      },
    })),
  ];
  return { overlays, transitions, commands, excluded, warnings };
}
