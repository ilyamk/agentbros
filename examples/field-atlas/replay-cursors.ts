import { z } from "zod";
import { parallelWorkSchema } from "../../src/motion/library/ui/ParallelWork";
import { type Replay } from "../../src/lib/console/replay";

const anchor = z.tuple([z.number().min(0.04).max(0.96), z.number().min(0.04).max(0.96)]);
export const replayLayoutSchema = z.strictObject({
  actors: z
    .array(
      z.strictObject({
        id: z.string().min(1),
        name: z.string().min(1).max(18),
        colour: z.string().regex(/^#[\da-f]{6}$/i),
      }),
    )
    .min(1)
    .max(5)
    .refine((actors) => new Set(actors.map((actor) => actor.id)).size === actors.length),
  targets: z.record(z.string(), anchor),
  fps: z.number().int().min(1).max(60).default(30),
  holdFrames: z.number().int().min(1).max(60).default(12),
});
export type ReplayLayout = z.input<typeof replayLayoutSchema>;

export function replayCursors(replay: Replay, request: ReplayLayout) {
  const layout = replayLayoutSchema.parse(request);
  const origin = Date.parse(replay.events[0]!.at);
  const evidence: Array<{ actor: string; target: string; frame: number; journalEvent: string }> = [];
  const actors = layout.actors
    .map(({ id, name, colour }) => {
      const events = replay.events.filter((event) => event.actor === id && Object.hasOwn(layout.targets, event.target));
      const frames = events.map((event) => Math.round(((Date.parse(event.at) - origin) * layout.fps) / 1000));
      const actions = events.map((event, i) => {
        const frame = frames[i]!;
        const next = frames[i + 1];
        const work = next === undefined ? layout.holdFrames : Math.min(layout.holdFrames, next - frame - 1);
        if (work < 1)
          throw new Error(
            "Selected events overlap within a cursor lane. Use a narrower selection or higher frame rate.",
          );
        evidence.push({ actor: id, target: event.target, frame, journalEvent: event.id });
        const [x, y] = layout.targets[event.target]!;
        const outcome =
          event.action === "check"
            ? event.state === "succeeded"
              ? ("ok" as const)
              : event.state === "failed"
                ? ("error" as const)
                : ("unknown" as const)
            : undefined;
        return {
          x,
          y,
          at: frame,
          work,
          kind: event.action,
          outcome,
          text: `${event.target} · ${event.state}`.slice(0, 46),
        };
      });
      return { name, colour, actions };
    })
    .filter((actor) => actor.actions.length > 0);
  const props = parallelWorkSchema.parse({ actors, backdrop: "transparent" });
  return {
    fps: layout.fps,
    origin: replay.events[0]!.at,
    props,
    evidence,
    durationInFrames: Math.max(
      ...props.actors.flatMap((actor) => actor.actions.map((action) => action.at + action.work + 1)),
    ),
  };
}
