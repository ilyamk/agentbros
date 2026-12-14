import React, { useMemo } from "react";
import { computeSeeds, seeds } from "../optical/seeds";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { defineItem, type Cue, type LibraryItem } from "../../types";
import { ShotCanvas } from "../reel-studies/ReelStudy";
import { studyInput, imageAt } from "../reel-studies/plan";
import { cutDraw, cutProfiles } from "./cut";
import { typeDraw, typeProfiles, loadLiveTypeFont } from "./type-draw";
import { drawLens, lensProfiles } from "./lens";
import type { LensMode } from "./lens-math";

export const liveProfiles = { ...typeProfiles, ...lensProfiles, ...cutProfiles };
export type LiveMode = keyof typeof liveProfiles;
export const liveModes = Object.keys(liveProfiles) as LiveMode[];
const point = z.object({ x: z.number().min(0.01).max(0.99), y: z.number().min(0.01).max(0.99) });
const keyframe = point.extend({ frame: z.number().int().nonnegative() });
const moving = (s: string) => imageAt(s, 0) !== imageAt(s, 1);
export const liveSchema = studyInput
  .omit({ guide: true, images: true, value: true })
  .extend({
    mode: z.enum(liveModes as [LiveMode, ...LiveMode[]]),
    depth: studyInput.shape.clean,
    track: z.array(keyframe).max(900).default([]),
    nextFocus: point.extend({ scale: z.number().min(1).max(4).default(1) }).optional(),
    strength: z.number().min(0).max(1).default(1),
    backend: z.enum(["auto", "canvas"]).default("auto"),
  })
  .superRefine((p, ctx) => {
    const issue = (key: string, message: string) => ctx.addIssue({ code: "custom", path: [key], message });
    if (p.track.some((key, i) => key.frame >= p.lengthFrames || (i > 0 && key.frame <= p.track[i - 1]!.frame)))
      issue("track", "Use ascending shot-local frames inside the shot.");
    if (!p.plate) {
      if (p.matte || p.next || p.clean || p.depth)
        issue("plate", "Provide the current picture sequence alongside the auxiliary plates.");
      return;
    }
    if (p.depth && (p.mode !== "depth-fog" || !moving(p.depth)))
      issue("depth", "Use a synchronised greyscale distance sequence with depth fog.");
    if (!moving(p.plate) || p.sourceFrames < 2) issue("plate", "Use a moving frame sequence such as take/%05d.jpg.");
    if ((liveProfiles[p.mode].matte || p.matte) && !moving(p.matte))
      issue("matte", "Provide a synchronised RGBA sequence with subject coverage in alpha.");
    if (p.mode in cutProfiles && !moving(p.next))
      issue("next", "Provide a second frame sequence on the same source clock.");
    if ((p.mode === "disintegration" || p.mode === "depth-travel") && !p.clean)
      issue("clean", "Provide a clean background aligned with the outgoing shot.");
  });
export type LiveProps = z.infer<typeof liveSchema>;
export function liveDefaults(mode: LiveMode) {
  const profile = liveProfiles[mode];
  return liveSchema.parse({
    mode,
    word: profile.word,
    lines: "lines" in profile ? [...profile.lines] : undefined,
    accent: "#EFAD66",
    paper: "#F3EDD9",
    ink: "#172220",
  });
}
export function focusAt(track: LiveProps["track"], frame: number) {
  if (!track.length) return {};
  const i = track.findIndex((k) => k.frame >= frame);
  const b = i < 0 ? track.at(-1)! : track[i]!;
  const a = i <= 0 ? b : track[i - 1]!;
  const t = a === b ? 0 : (frame - a.frame) / (b.frame - a.frame);
  return { focusX: a.x + (b.x - a.x) * t, focusY: a.y + (b.y - a.y) * t };
}
export function checkCoverage(p: LiveProps, fps: number) {
  const needed = 1 + Math.floor(((p.lengthFrames - 1) * p.sourceFps) / fps);
  if (p.plate && p.sourceFrames < needed)
    throw new Error(
      `Live shot requires ${needed} source frames at ${p.sourceFps} fps, received ${p.sourceFrames}. Shorten the shot or extend the source.`,
    );
}
const direct = { ...cutDraw, ...typeDraw };
export const LiveShot: React.FC<LiveProps> = (props) => {
  const p = liveSchema.parse(props);
  const { fps } = useVideoConfig(),
    frame = useCurrentFrame();
  checkCoverage(p, fps);
  const mode = p.mode;
  const buffers = useMemo(() => {
    let bank: Promise<Uint32Array> | undefined;
    const count = 235 * 94; // Maximum number of 2 px samples in a 470 × 188 glyph tile.
    const cpu = () => seeds(p.seed, count);
    return {
      data: undefined as Uint32Array | undefined,
      async prepare() {
        bank ??= p.backend === "auto" ? computeSeeds(p.seed, count).catch(cpu) : Promise.resolve(cpu());
        this.data = await bank;
      },
    };
  }, [p.seed, p.backend]);
  const history = mode === "motion-trails" ? [-2, -4, -6, -8] : [];
  return (
    <ShotCanvas
      p={{ ...p, ...focusAt(p.track, frame), images: [], guide: "", value: 0 }}
      title={liveProfiles[mode].title}
      offsets={history}
      depth={p.depth}
      prepare={
        mode === "variable-type" ? loadLiveTypeFont : mode === "particle-type" ? () => buffers.prepare() : undefined
      }
      draw={(stage) => {
        if (mode in lensProfiles) return drawLens(stage, mode as LensMode, p.strength, p.backend);
        const render = direct[mode as keyof typeof direct];
        render(Object.assign(stage, { nextFocus: p.nextFocus, particleSeeds: buffers.data }));
      }}
    />
  );
};
export function liveCues(p: LiveProps): Cue[] {
  const cut = p.mode in cutProfiles;
  const type = p.mode in typeProfiles;
  return [
    {
      frame: Math.round((p.lengthFrames - 1) * (cut ? 0.5 : type ? 0.32 : 0.48)),
      kind: cut ? "cut" : type ? "type" : "peak",
      weight: "hero",
      sfx: cut ? "whoosh" : "none",
      label: liveProfiles[p.mode].title,
    },
  ];
}
export const liveItems: LibraryItem[] = liveModes.map((mode) => {
  const profile = liveProfiles[mode],
    defaults = liveDefaults(mode),
    cut = mode in cutProfiles;
  const extra =
    (profile.matte ? ' matte="alpha/%05d.png"' : "") +
    (cut ? ' next="destination/%05d.jpg"' : "") +
    (mode === "disintegration" || mode === "depth-travel" ? ' clean="room.jpg"' : "");
  return defineItem({
    id: "live-" + mode,
    category: "effects",
    title: profile.title,
    description: profile.description,
    tags: [
      "live",
      "footage",
      "vertical",
      cut ? "transition" : mode in typeProfiles ? "typography" : "vfx",
      ...mode.split("-"),
    ],
    component: LiveShot,
    schema: liveSchema,
    defaultProps: defaults,
    durationInFrames: defaults.lengthFrames,
    durationForProps: (p) => p.lengthFrames,
    formats: ["vertical"],
    cues: liveCues,
    importPath: "src/motion/library/effects/live/LiveShot",
    usage: `<LiveShot {...liveDefaults("${mode}")} plate="take/%05d.jpg"${extra} />. Use synchronised sequences. See docs/live-motion.md.`,
    inspiredBy: ["Original Agent Bros. footage processing and motion studies."],
  });
});
