import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";

const position = z.number().min(0.04).max(0.96);
const action = z.object({
  x: position,
  y: position,
  at: z.number().int().nonnegative(),
  work: z.number().int().positive(),
  kind: z.enum(["read", "link", "run", "check", "write"]),
  text: z.string().trim().min(1).max(46),
  outcome: z.enum(["ok", "error", "unknown"]).optional(),
});
const actor = z.object({
  name: z.string().trim().min(1).max(18),
  colour: z.string().regex(/^#[\da-f]{6}$/i),
  actions: z
    .array(action)
    .min(1)
    .max(12)
    .refine(
      (actions) => actions.every((step, i) => i === 0 || step.at > actions[i - 1]!.at + actions[i - 1]!.work),
      "Actions must be in time order with travel time between stops.",
    ),
});
export const parallelWorkSchema = z.object({
  actors: z.array(actor).min(1).max(5),
  backdrop: z.enum(["transparent", "preview"]),
});
type Props = z.infer<typeof parallelWorkSchema>;
type Actor = z.infer<typeof actor>;

export const parallelWorkCues = ({ actors }: Props) => [
  {
    frame: Math.min(...actors.map(({ actions }) => actions[0]!.at)),
    kind: "reveal" as const,
    sfx: "none" as const,
    weight: "support" as const,
    label: "work begins",
  },
];

export function parallelWorkPose(actor: Actor, frame: number) {
  const firstFuture = actor.actions.findIndex((step) => step.at > frame);
  const index = (firstFuture === -1 ? actor.actions.length : firstFuture) - 1;
  if (index < 0) return null;
  const step = actor.actions[index]!;
  const next = actor.actions[index + 1];
  const age = frame - step.at;
  if (!next && age > step.work) return null;
  const travel = next ? Math.max(0, (age - step.work) / (next.at - step.at - step.work)) : 0;
  const ease = travel * travel * (3 - 2 * travel);
  return {
    x: step.x + ((next?.x ?? step.x) - step.x) * ease,
    y: step.y + ((next?.y ?? step.y) - step.y) * ease - 0.034 * Math.sin(Math.PI * ease),
    work: Math.min(1, age / step.work),
    working: age <= step.work,
    step,
  };
}

export const parallelWorkDefaults: Props = {
  backdrop: "preview",
  actors: [
    {
      name: "Reader",
      colour: "#EFECE1",
      actions: [
        { x: 0.15, y: 0.37, at: 2, work: 34, kind: "read", text: "Source brief" },
        { x: 0.39, y: 0.5, at: 60, work: 40, kind: "link", text: "Brief → shot plan" },
        { x: 0.15, y: 0.58, at: 116, work: 45, kind: "check", text: "Inputs traced" },
      ],
    },
    {
      name: "Builder",
      colour: "#C1A9FC",
      actions: [
        { x: 0.4, y: 0.4, at: 7, work: 33, kind: "run", text: "Prepare layout" },
        { x: 0.68, y: 0.46, at: 61, work: 40, kind: "write", text: "Layout revision 2" },
        { x: 0.4, y: 0.64, at: 114, work: 47, kind: "check", text: "Preview ready" },
      ],
    },
    {
      name: "Reviewer",
      colour: "#9BE2CF",
      actions: [
        { x: 0.71, y: 0.34, at: 12, work: 31, kind: "read", text: "Compare against brief" },
        { x: 0.74, y: 0.66, at: 60, work: 41, kind: "check", text: "Check text and timing" },
        { x: 0.71, y: 0.55, at: 118, work: 43, kind: "write", text: "Review recorded" },
      ],
    },
  ],
};

export function ParallelWork({ actors, backdrop }: Props) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const scale = Math.min(width / 1920, height / 1080);
  const font = 24 * scale;
  return (
    <AbsoluteFill style={{ fontFamily: "monospace", pointerEvents: "none", overflow: "hidden" }}>
      {backdrop === "preview" && (
        <AbsoluteFill style={{ background: "#101114", color: "#d4d3cd", padding: "9% 6%" }}>
          <div style={{ fontSize: font, letterSpacing: "0.16em", marginBottom: font }}>PRODUCTION TRACE</div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: font,
              position: "absolute",
              inset: "23% 6% 23%",
            }}
          >
            {["Source records", "Scene build", "Review"].map((title) => (
              <div
                key={title}
                style={{ background: "#181a20", border: "1px solid #42454e", padding: font, fontSize: font * 1.13 }}
              >
                {title}
                {[84, 62, 76, 48, 68, 53].map((length) => (
                  <div
                    key={length}
                    style={{ width: length + "%", height: 2 * scale, marginTop: font * 2, background: "#454955" }}
                  />
                ))}
              </div>
            ))}
          </div>
        </AbsoluteFill>
      )}
      {actors.map((actor, i) => {
        const pose = parallelWorkPose(actor, frame);
        if (!pose) return null;
        const { step, work, x, y, working } = pose;
        const typing = step.kind === "run" || step.kind === "write";
        const glyphs = Array.from(step.text);
        const text = typing ? glyphs.slice(0, Math.ceil(glyphs.length * work)).join("") : step.text;
        const right = x <= 0.63;
        const side = right ? { left: font } : { right: font };
        return (
          <div key={i} style={{ position: "absolute", left: x * width, top: y * height, color: actor.colour }}>
            {working &&
              (step.kind === "read" ? (
                <div
                  style={{
                    position: "absolute",
                    top: -font * 0.38,
                    ...side,
                    background: actor.colour + "39",
                    width: font * (1 + 6 * work),
                    height: font * 0.6,
                  }}
                />
              ) : (
                <div
                  style={{
                    position: "absolute",
                    top: -font * 1.4,
                    ...side,
                    maxWidth: width * 0.24,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    padding: "0.18em 0.35em",
                    background: "#101214",
                    borderBottom: "1px solid",
                    fontSize: font * 0.75,
                    whiteSpace: "nowrap",
                  }}
                >
                  {step.kind === "check" && work > 0.65
                    ? { ok: "✓ ", error: "× ", unknown: "? " }[step.outcome ?? "ok"]
                    : step.kind === "link"
                      ? "↳ "
                      : ""}
                  {text}
                </div>
              ))}
            <svg
              width={font * 1.25}
              height={font * 1.25}
              viewBox="0 0 24 24"
              style={{ position: "absolute", left: -font * 0.23, top: -font * 0.13 }}
            >
              <path
                d="M5 2.5v17.2l4.6-4.4 2.9 6.6 3-1.3-2.9-6.5h6.3z"
                fill={actor.colour}
                stroke="#111216"
                strokeWidth={1.4}
                strokeLinejoin="round"
              />
            </svg>
            <div
              style={{
                position: "absolute",
                top: font * 0.92,
                ...side,
                padding: "0.12em 0.35em",
                background: actor.colour,
                color: "#14151a",
                fontSize: font * 0.82,
                fontWeight: 700,
                whiteSpace: "nowrap",
              }}
            >
              {actor.name}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
}
