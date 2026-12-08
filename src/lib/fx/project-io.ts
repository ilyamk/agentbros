import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Cue, LibraryItem } from "../../motion/library/types";
import { FxPlanSchema, fxPlanHash, type FxPlan } from "../../types/fx-plan";
import { SubjectTrackSchema, type SubjectTrack } from "../../types/subject-track";
import type { TimelineIR } from "../../types/timeline";
import { librarySounds, readSfxMeasureIndex, SFX_INDEX_FILE, SHARED_SFX_DIR } from "../audio/sfx-index";
import { readSynthPack, SHARED_SYNTH_PACK } from "../audio/sfx-pack";
import type { LibrarySound, PackSound } from "../audio/cue-sounds";
import { loadOverlayRegistry } from "../library/load";
import { compileTimelineIR } from "../timeline-ir/compiler";
import { numeric } from "../timeline-ir/rational";
import { TimelineEditStore } from "../timeline-ir/store";
import { assertProjectAudioEdits } from "../audio/edit-validation";
import { assertProjectCopyEdits } from "../review-ui/copy-validation";
import { FACE_GEOMETRY } from "../subject/track";
import { compileFxPlan, FX_OUTPUT, type AnchorResolver, type FxBlockInfo, type FxCompileResult } from "./compile";
import type { FxCheckContext } from "./check";
import { FRAME_ANCHORS, projectSourcePoint, resolveAnchor } from "./project";
import { timelineFps } from "./words";

export const FX_PLAN_FILE = "pipeline/fx-plan.json";
export const FX_CHECK_FILE = "pipeline/fx-check.json";
export const FX_APPLY_FILE = "pipeline/fx-apply.json";
export const SUBJECT_TRACK_FILE = "pipeline/subject-track.json";

export const projectDir = (id: string, root = process.cwd()) => path.resolve(root, "public", "projects", id);

/** Parsed props of a block for these overrides: its schema with defaults, so cues and durations see real values. */
const propsOf = (item: LibraryItem, props: Record<string, unknown>) =>
  item.schema.parse({ ...item.defaultProps, ...props }) as Record<string, unknown>;

/** Block lookups for the compiler, sound and checks, from the overlay registry with each plan's real props. */
export async function fxBlocks() {
  const registry = await loadOverlayRegistry();
  const byId = new Map(registry.map((item) => [item.id, item]));
  const block = (id: string): FxBlockInfo | undefined => {
    const item = byId.get(id);
    if (!item) return undefined;
    return {
      cues: (props) => item.cues?.(propsOf(item, props)) ?? [],
      durationFor: (props) => item.durationForProps?.(propsOf(item, props)) ?? item.durationInFrames,
      ...(item.overlay ? { overlay: item.overlay } : {}),
    };
  };
  const cuesFor = (id: string, props: Record<string, unknown>): Cue[] => block(id)?.cues(props) ?? [];
  const cameraPeak = (id: string, props: Record<string, unknown>) => {
    const item = byId.get(id);
    if (!item?.cameraAt) return 1;
    const parsed = propsOf(item, props);
    const duration = item.durationForProps?.(parsed) ?? item.durationInFrames;
    let peak = 1;
    for (let frame = 0; frame < duration; frame += 1)
      peak = Math.max(peak, item.cameraAt(frame, parsed, { fps: 30, durationInFrames: duration, seed: id }).scale);
    return peak;
  };
  const boxOf = (id: string, props: Record<string, unknown>) => {
    const item = byId.get(id);
    return item?.overlayBox ? item.overlayBox(propsOf(item, props)) : undefined;
  };
  const cameraOf = (id: string, props: Record<string, unknown>, frame: number, seed: string) => {
    const item = byId.get(id);
    if (!item?.cameraAt) return undefined;
    const parsed = propsOf(item, props);
    const duration = item.durationForProps?.(parsed) ?? item.durationInFrames;
    return item.cameraAt(frame, parsed, { fps: 30, durationInFrames: duration, seed });
  };
  return { block, cuesFor, cameraPeak, cameraOf, boxOf, overlayOf: (id: string) => byId.get(id)?.overlay };
}

export type FxProject = {
  id: string;
  dir: string;
  plan: FxPlan;
  planHash: string;
  store: TimelineEditStore;
  revision: number;
  timeline: TimelineIR;
  hasSubjectTrack: boolean;
};

/** A project's timeline journal, with the same project validators as `timeline:edit` on every entry. */
export function readTimelineJournal(id: string, root = process.cwd()) {
  const dir = projectDir(id, root);
  const journal = path.join(dir, "pipeline", "timeline-edit.json");
  if (!existsSync(journal)) throw new Error(`No timeline journal for ${id}; fx needs a recut or timeline project`);
  const store = new TimelineEditStore(journal, (timeline, command) => {
    assertProjectAudioEdits(timeline, command, id, root);
    assertProjectCopyEdits(timeline, command, id);
  });
  const doc = store.read();
  return { dir, store, revision: doc.revision, timeline: doc.timeline };
}

/** Reads a project's fx plan and timeline journal. */
export function readFxProject(id: string, root = process.cwd(), options: { planFile?: boolean } = {}): FxProject {
  const dir = projectDir(id, root);
  const planFile = path.join(dir, FX_PLAN_FILE);
  const withPlan = options.planFile !== false;
  if (withPlan && !existsSync(planFile)) throw new Error(`No ${FX_PLAN_FILE}; run pnpm fx:plan --project ${id} first`);
  // Without the plan file (a caller that brings its own plan) an empty plan stands in until it is replaced.
  const plan = withPlan
    ? FxPlanSchema.parse(JSON.parse(readFileSync(planFile, "utf8")))
    : FxPlanSchema.parse({
        version: 1,
        timelineRevision: 0,
        transcriptHash: `sha256:${"0".repeat(64)}`,
        intensity: 3,
        subject: "present",
        effects: [],
      });
  const { store, revision, timeline } = readTimelineJournal(id, root);
  return {
    id,
    dir,
    plan,
    planHash: fxPlanHash(plan),
    store,
    revision,
    timeline,
    hasSubjectTrack: existsSync(path.join(dir, SUBJECT_TRACK_FILE)),
  };
}

/** Whether the timeline sits at a revision `fx:apply` wrote from this plan's base revision (a legitimate re-apply). */
export function appliedFromBase(project: FxProject): boolean {
  const file = path.join(project.dir, FX_APPLY_FILE);
  if (!existsSync(file)) return false;
  const record = JSON.parse(readFileSync(file, "utf8")) as { baseRevision?: number; appliedRevision?: number };
  return record.appliedRevision === project.revision && record.baseRevision === project.plan.timelineRevision;
}

/** `recording-edit.json`'s word mapping, to explain words missing from the timeline. */
export function orphanContext(dir: string) {
  const file = path.join(dir, "pipeline", "recording-edit.json");
  if (!existsSync(file)) return {};
  const raw = JSON.parse(readFileSync(file, "utf8")) as { mapping?: { words?: { id: string }[] }[] };
  return raw.mapping ? { mapping: raw.mapping } : {};
}

/**
 * Whether matted windows cover an output span: every output frame maps through its visual clip to a source frame of
 * the subject track's asset that lies inside a window.
 */
export function matteCoverage(dir: string, timeline: TimelineIR): FxCheckContext["matteCovers"] {
  const file = path.join(dir, SUBJECT_TRACK_FILE);
  if (!existsSync(file)) return () => false;
  const track = SubjectTrackSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  const snapshot = compileTimelineIR(timeline);
  const clips = snapshot.tracks
    .filter((item) => item.kind === "visual")
    .flatMap((item) => item.clips)
    .filter((clip) => clip.assetId === track.assetId || clip.assetId.endsWith(track.assetSha256));
  return (start, end) => {
    for (let frame = start; frame < end; frame += 1) {
      const clip = clips.find((item) => numeric(item.start) <= frame && frame < numeric(item.end));
      if (!clip) return false;
      const source = Math.floor(numeric(clip.source.start) + (frame - numeric(clip.start)) * numeric(clip.rate));
      if (!track.mattes.some((window) => window.startFrame <= source && source < window.endFrame)) return false;
    }
    return true;
  };
}

/** The project's subject track, or null without one. */
export function readSubjectTrack(dir: string): SubjectTrack | null {
  const file = path.join(dir, SUBJECT_TRACK_FILE);
  return existsSync(file) ? SubjectTrackSchema.parse(JSON.parse(readFileSync(file, "utf8"))) : null;
}

/**
 * Resolves plan anchors on this timeline: face points from the subject track, projected through crop, punch and
 * reframe to the vertical master, the median over each effect's frames. Without a track only `frame` and
 * `lower-third` resolve. Camera moves are left out: camera and behind-subject layers move with the picture anyway.
 */
export function anchorResolver(dir: string, timeline: TimelineIR): AnchorResolver {
  const track = readSubjectTrack(dir);
  const snapshot = compileTimelineIR(timeline);
  const out = { ...FX_OUTPUT, fps: timelineFps(timeline) };
  return (anchor, window) => {
    if (anchor.kind === "frame" || anchor.kind === "lower-third") {
      const point = FRAME_ANCHORS[anchor.kind];
      return { x: point.x * out.width, y: point.y * out.height };
    }
    if (!track) return undefined;
    const point = resolveAnchor(snapshot, track, window, anchor, out);
    if (!point) return undefined;
    // The face's width rides along as the anchor's scale, for blocks sized to the face (`anchorProps.scale`), and the
    // rise from the face's centre to the skull top, for blocks that place things around the head (`headRise`).
    if (!point.faceWidthPx) return { x: point.x, y: point.y };
    const face = resolveAnchor(snapshot, track, window, { kind: "face" }, out);
    const top = resolveAnchor(snapshot, track, window, { kind: "head-top" }, out);
    const headRise = face && top ? Math.round(face.y - top.y) : undefined;
    return {
      x: point.x,
      y: point.y,
      scale: Math.round(point.faceWidthPx),
      ...(headRise !== undefined && headRise > 0 ? { headRise } : {}),
    };
  };
}

/** The speaker's face on each output frame of the vertical master, as shares of the frame, for `FX_OVER_FACE`. */
export function faceOnOutput(dir: string, timeline: TimelineIR): FxCheckContext["faceAt"] {
  const track = readSubjectTrack(dir);
  if (!track) return undefined;
  const snapshot = compileTimelineIR(timeline);
  const out = { ...FX_OUTPUT, fps: timelineFps(timeline) };
  return (frame) => {
    const point = projectSourcePoint(snapshot, track, frame, out);
    if (!point || point.conf < 0.5) return undefined;
    return {
      cx: point.x / out.width,
      cy: point.y / out.height,
      w: point.faceWidthPx / out.width,
      h: (point.faceWidthPx * FACE_GEOMETRY.aspect) / out.height,
    };
  };
}

/** How much of the timeline shows the face, and how wide it is, for `fx-context.md`. */
export function subjectSummary(dir: string, timeline: TimelineIR, durationFrames: number) {
  const faceAt = faceOnOutput(dir, timeline);
  if (!faceAt) return null;
  const widths: number[] = [];
  for (let frame = 0; frame < durationFrames; frame += 1) {
    const face = faceAt(frame);
    if (face) widths.push(face.w);
  }
  widths.sort((a, b) => a - b);
  return {
    faceShare: durationFrames ? widths.length / durationFrames : 0,
    faceWidth: widths.length ? widths[widths.length >> 1]! : null,
  };
}

/** The synth pack and measured library for fx sound. */
export function soundSources(root = process.cwd()): { pack: PackSound[]; library: LibrarySound[]; packBase: string } {
  const packDir = path.resolve(root, SHARED_SYNTH_PACK);
  const pack = readSynthPack(packDir);
  if (!pack) throw new Error(`No synth SFX pack at ${SHARED_SYNTH_PACK}; run pnpm sfx:synth`);
  const publicDir = path.resolve(root, "public");
  const index = readSfxMeasureIndex(path.resolve(root, SHARED_SFX_DIR, SFX_INDEX_FILE));
  return {
    pack: pack.entries,
    packBase: path.relative(publicDir, packDir).split(path.sep).join("/"),
    library: index ? librarySounds(index, (file) => existsSync(path.join(publicDir, file))) : [],
  };
}

/** Compiles a project's plan with the real registry. */
export async function compileProjectFx(project: FxProject): Promise<FxCompileResult> {
  const blocks = await fxBlocks();
  return compileFxPlan(project.plan, project.timeline, {
    block: blocks.block,
    planHash: project.planHash,
    orphans: orphanContext(project.dir),
    resolveAnchor: anchorResolver(project.dir, project.timeline),
  });
}
