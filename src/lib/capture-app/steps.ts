import { z } from "zod";
import { boxPointSchema, captureTargetSchema, type BoxPoint, type CaptureTarget } from "./target";

const when = {
  /** Frame the step starts on. Give this or `time`. */
  at: z.number().int().min(0).optional(),
  /** Seconds the step starts at; converted to the nearest frame. */
  time: z.number().min(0).optional(),
};

/** An element by CSS `selector` (the original form) or by `target` (tour, testId, role + name, css); never both. */
const locator = {
  selector: z.string().min(1).optional(),
  target: captureTargetSchema.optional(),
};
/** Where inside the element the pointer goes, as fractions of its box; the centre by default. */
const pointed = { ...locator, point: boxPointSchema.optional() };

export const captureStepSchema = z
  .discriminatedUnion("action", [
    z.object({ ...when, action: z.literal("navigate"), url: z.string().min(1) }),
    z.object({ ...when, action: z.literal("click"), ...pointed }),
    z.object({ ...when, action: z.literal("hover"), ...pointed }),
    z.object({
      ...when,
      action: z.literal("type"),
      text: z.string().min(1),
      ...locator,
      framesPerChar: z.number().int().min(1).default(2),
    }),
    z.object({ ...when, action: z.literal("key"), key: z.string().min(1) }),
    z.object({
      ...when,
      action: z.literal("scroll"),
      dy: z.number(),
      ...locator,
      durationFrames: z.number().int().min(1).default(20),
    }),
    /** Press on the element, pull to another (`to`) or by CSS pixels (`by`), release. */
    z.object({
      ...when,
      action: z.literal("drag"),
      ...pointed,
      to: captureTargetSchema.optional(),
      toPoint: boxPointSchema.optional(),
      by: z.tuple([z.number(), z.number()]).optional(),
      durationFrames: z.number().int().min(2).default(30),
    }),
    /** Select the element's text with the pointer, first character to last. */
    z.object({
      ...when,
      action: z.literal("select"),
      ...locator,
      durationFrames: z.number().int().min(2).default(30),
    }),
    /** Move the pointer along the lines of the element's text, without pressing. */
    z.object({
      ...when,
      action: z.literal("follow"),
      ...locator,
      durationFrames: z.number().int().min(2).default(60),
    }),
    z.object({ ...when, action: z.literal("wait") }),
    /**
     * Puts the product into a named state through its bridge, `window.__tour.state(name, data)` (an error
     * toast, an open dialog, a loading list): the product renders it itself, so it looks and moves like the real thing.
     */
    z.object({
      ...when,
      action: z.literal("state"),
      name: z.string().min(1),
      data: z.unknown().optional(),
    }),
  ])
  .refine((step) => (step.at === undefined) !== (step.time === undefined), {
    message: "Each step needs exactly one of `at` (frame) or `time` (seconds)",
  })
  .refine((step) => !("selector" in step && step.selector !== undefined && "target" in step && step.target), {
    message: "A step takes `selector` or `target`, not both",
  })
  .refine(
    (step) =>
      !["click", "hover", "drag", "select", "follow"].includes(step.action) ||
      ("selector" in step && step.selector) ||
      ("target" in step && step.target),
    { message: "click, hover, drag, select and follow need `selector` or `target`" },
  )
  .refine((step) => step.action !== "drag" || Boolean(step.to) !== Boolean(step.by), {
    message: "drag needs exactly one of `to` (an element) or `by` (CSS pixels)",
  });

/**
 * A network answer served instead of the real one, matched by URL substring (and method): seeded lists, a failing
 * save, an empty state. Served on the page's own requests, so the product reacts to it as it would live.
 */
export const captureMockSchema = z
  .object({
    url: z.string().min(1),
    method: z.string().min(1).optional(),
    status: z.number().int().min(100).max(599).default(200),
    json: z.unknown().optional(),
    body: z.string().optional(),
    headers: z.record(z.string(), z.string()).optional(),
    /** Serve it only from this frame on (an error that appears after a click); omitted: from the start. */
    fromFrame: z.number().int().min(0).optional(),
  })
  .strict();
export type CaptureMock = z.infer<typeof captureMockSchema>;

export const captureScriptSchema = z.object({
  steps: z.array(captureStepSchema),
  mocks: z.array(captureMockSchema).optional(),
  /** Scenario data the page reads as `window.__tourData` before its own scripts run. */
  data: z.unknown().optional(),
  /** Named elements whose boxes are recorded on every frame (capture.json `tracks`), for a camera that follows layout. */
  track: z.record(z.string().min(1), captureTargetSchema).optional(),
});

export type CaptureStep = z.infer<typeof captureStepSchema>;
export type CaptureScript = z.infer<typeof captureScriptSchema>;

/** One thing to do on one frame, before that frame's time advances. */
export type FrameAction =
  | { kind: "navigate"; url: string }
  | { kind: "click"; target: CaptureTarget; point?: BoxPoint }
  | { kind: "hover"; target: CaptureTarget; point?: BoxPoint }
  | {
      kind: "drag";
      target: CaptureTarget;
      point?: BoxPoint;
      to?: CaptureTarget;
      toPoint?: BoxPoint;
      by?: [number, number];
      frames: number;
    }
  | { kind: "select" | "follow"; target: CaptureTarget; frames: number }
  /** The pointer's share (0 to 1) of the drag, selection or reading under way; at 1 the button is released. */
  | { kind: "travel"; t: number }
  | { kind: "focus"; target: CaptureTarget }
  | { kind: "char"; text: string }
  | { kind: "key"; key: string }
  | { kind: "scroll"; dy: number; target?: CaptureTarget }
  | { kind: "state"; name: string; data?: unknown };

const toTarget = (step: { selector?: string; target?: CaptureTarget }): CaptureTarget | undefined =>
  step.target ?? (step.selector ? { css: step.selector } : undefined);

export const stepFrame = (step: CaptureStep, fps: number) => step.at ?? Math.round((step.time ?? 0) * fps);

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Expands the steps into per-frame actions: typing becomes one character per `framesPerChar`, scrolling an eased series of deltas. */
export const planFrames = (steps: CaptureStep[], fps: number, frames: number): Map<number, FrameAction[]> => {
  const plan = new Map<number, FrameAction[]>();
  const add = (frame: number, action: FrameAction) => {
    if (frame >= frames) return;
    plan.set(frame, [...(plan.get(frame) ?? []), action]);
  };
  for (const step of steps) {
    const start = stepFrame(step, fps);
    switch (step.action) {
      case "navigate":
        add(start, { kind: "navigate", url: step.url });
        break;
      case "click":
      case "hover":
        add(start, { kind: step.action, target: toTarget(step)!, ...(step.point ? { point: step.point } : {}) });
        break;
      case "drag":
      case "select":
      case "follow": {
        const frames = step.durationFrames;
        const target = toTarget(step)!;
        add(
          start,
          step.action === "drag"
            ? {
                kind: "drag",
                target,
                frames,
                ...(step.point ? { point: step.point } : {}),
                ...(step.to ? { to: step.to } : {}),
                ...(step.toPoint ? { toPoint: step.toPoint } : {}),
                ...(step.by ? { by: step.by } : {}),
              }
            : { kind: step.action, target, frames },
        );
        for (let i = 1; i <= frames; i++) add(start + i, { kind: "travel", t: i / frames });
        break;
      }
      case "key":
        add(start, { kind: "key", key: step.key });
        break;
      case "type": {
        const target = toTarget(step);
        if (target) add(start, { kind: "focus", target });
        [...step.text].forEach((char, i) => add(start + i * step.framesPerChar, { kind: "char", text: char }));
        break;
      }
      case "scroll": {
        const target = toTarget(step);
        let done = 0;
        for (let i = 1; i <= step.durationFrames; i++) {
          const to = Math.round(step.dy * easeInOut(i / step.durationFrames));
          if (to !== done) add(start + i - 1, { kind: "scroll", dy: to - done, ...(target ? { target } : {}) });
          done = to;
        }
        break;
      }
      case "state":
        add(start, { kind: "state", name: step.name, ...(step.data === undefined ? {} : { data: step.data }) });
        break;
      case "wait":
        break;
    }
  }
  return plan;
};
