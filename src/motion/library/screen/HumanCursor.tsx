import React from "react";
import { useCurrentFrame } from "remotion";
import {
  CURSOR_MOTION,
  cursorPath,
  type CursorMotion,
  type CursorPathOptions,
  type CursorShape,
  type PointerEvent,
} from "./cursor-path";

/** How the pointer is drawn. Generic shapes, not any platform's cursor artwork. */
export type CursorLook = "arrow" | "outline" | "bold" | "dot" | "touch" | "circle" | "ring";

/** Round looks: drawn about their centre, no arrow tip, no tilt. */
const ROUND: readonly CursorLook[] = ["dot", "touch", "circle", "ring"];

/** Hotspot of each shape in its 24-unit box, so the drawn tip sits on the recorded point. */
const HOTSPOT: Record<CursorShape | "round", [number, number]> = {
  arrow: [3, 2],
  pointer: [9.5, 2.5],
  text: [12, 12],
  round: [12, 12],
};

const ARROW = "M3 2 L3 19.2 L7.6 15 L10.5 21.8 L13.6 20.5 L10.7 13.8 L17 13.5 Z";
const HAND =
  "M9.5 2.5c-1 0-1.8.8-1.8 1.8v8.6l-1.2-1.3c-.8-.8-2-.9-2.8-.2-.8.7-.8 1.9-.1 2.7l4.6 5.6c.9 1.1 2.2 1.8 3.7 1.8h3.6c2.6 0 4.7-2.1 4.7-4.7v-4.7c0-1-.8-1.8-1.8-1.8-.4 0-.7.1-1 .3-.2-.8-.9-1.4-1.8-1.4-.5 0-.9.2-1.2.5-.3-.7-1-1.2-1.8-1.2-.3 0-.6.1-.9.2V4.3c0-1-.8-1.8-1.8-1.8z";
const BEAM = "M9 4h2.2c.5 0 .8.2.8.6.1-.4.4-.6.8-.6H15M9 20h2.2c.5 0 .8-.2.8-.6.1.4.4.6.8.6H15M12 4.6v14.8";

const Shape: React.FC<{ shape: CursorShape; look: CursorLook; press: number; over: boolean }> = ({
  shape,
  look,
  press,
  over: hovering,
}) => {
  // circle: a soft disc that swells over something clickable and, on a press, tightens and darkens like a fingertip.
  if (look === "circle") {
    const over = hovering ? 1 : 0;
    const r = 8.5 + 1.8 * over - 2.6 * press;
    return (
      <circle
        cx="12"
        cy="12"
        r={r}
        fill={`rgba(24,24,30,${0.32 + 0.1 * over + 0.4 * press})`}
        stroke="rgba(255,255,255,0.95)"
        strokeWidth={1.4}
      />
    );
  }
  // ring: a hollow ring whose middle fills in on a press, and widens over something clickable.
  if (look === "ring") {
    const over = hovering ? 1 : 0;
    const r = 8 + 1.6 * over - 1.5 * press;
    return (
      <>
        <circle cx="12" cy="12" r={r} fill="none" stroke="rgba(15,15,20,0.55)" strokeWidth={3.6} />
        <circle cx="12" cy="12" r={r} fill="none" stroke="#FFFFFF" strokeWidth={2} />
        <circle cx="12" cy="12" r={Math.max(0.01, (r - 2.5) * press)} fill="rgba(255,255,255,0.92)" />
      </>
    );
  }
  if (look === "dot" || look === "touch")
    return look === "dot" ? (
      <circle cx="12" cy="12" r="7" fill="rgba(20,20,24,0.72)" stroke="rgba(255,255,255,0.95)" strokeWidth="1.6" />
    ) : (
      <circle cx="12" cy="12" r="9.5" fill="rgba(255,255,255,0.42)" stroke="rgba(255,255,255,0.9)" strokeWidth="1.2" />
    );
  const dark = look === "outline";
  const fill = dark ? "#111111" : "#FFFFFF";
  const stroke = dark ? "#FFFFFF" : "#111111";
  const width = look === "bold" ? 1.8 : look === "outline" ? 1.6 : 1.15;
  if (shape === "pointer")
    return <path d={HAND} fill={fill} stroke={stroke} strokeWidth={width} strokeLinejoin="round" />;
  if (shape === "text")
    return (
      <path
        d={BEAM}
        fill="none"
        stroke="#111111"
        strokeWidth="1.6"
        strokeLinecap="round"
        style={{ filter: "drop-shadow(0 0 1px #fff) drop-shadow(0 0 1px #fff)" }}
      />
    );
  return <path d={ARROW} fill={fill} stroke={stroke} strokeWidth={width} strokeLinejoin="round" />;
};

export type HumanCursorProps = Omit<CursorPathOptions, "fitts" | "travel" | "arc" | "corrections" | "tremor"> & {
  /** A capture's events (capture.json `events`): hovers and clicks are waypoints, characters hide the pointer. */
  events: readonly PointerEvent[];
  /** Drawn size in the parent's units (the capture's CSS pixels when placed inside the screen layer). */
  size?: number;
  look?: CursorLook;
  motion?: CursorMotion;
  /** Keep the arrow over links and fields. */
  alwaysArrow?: boolean;
  /** Fade out after this many seconds at rest. */
  hideIdleSec?: number | null;
  /** Lean a few degrees into the direction of travel. */
  tilt?: boolean;
  /** How much the pointer shrinks on a press, 0 to 0.3. */
  press?: number;
  /** Added to the current frame (when rendered inside a shifted Sequence, as in a loupe). */
  offset?: number;
};

/** The path for these props (shared by the cursor and its click effects, so both agree). */
export const pathFor = (
  props: Pick<HumanCursorProps, "events" | "motion" | "fps" | "viewport" | "seed" | "start" | "idle">,
) => {
  const motion = CURSOR_MOTION[props.motion ?? "smooth"];
  return cursorPath(props.events, {
    fps: props.fps,
    viewport: props.viewport,
    seed: props.seed,
    start: props.start,
    fitts: motion.fitts,
    travel: motion.travel,
    arc: motion.arc,
    corrections: motion.corrections,
    tremor: motion.tremor,
    idle: props.idle ?? motion.idle,
  });
};

/**
 * A pointer that moves like a hand on a mouse, driven by a capture's own pointer events. Place it inside the screen
 * layer (CSS-pixel coordinates) inside the camera, so zooms carry and scale it like a real pointer.
 */
export const HumanCursor: React.FC<HumanCursorProps> = ({
  events,
  size = 24,
  look = "arrow",
  motion = "smooth",
  alwaysArrow = false,
  hideIdleSec = null,
  tilt = true,
  press: pressDepth = 0.12,
  offset = 0,
  ...options
}) => {
  const frame = useCurrentFrame() + offset;
  // A handful of events: building the path each frame is cheap and keeps the component a plain function of its props.
  const path = pathFor({ events, motion, ...options });
  const state = path.at(frame);
  if (!state.visible) return null;

  let opacity = 1;
  if (hideIdleSec) {
    const fade = 8 * (options.fps / 30);
    const last = [...path.moves].reverse().find((m) => m.end <= frame);
    const next = path.moves.find((m) => m.start > frame);
    const moving = path.moves.some((m) => frame >= m.start && frame < m.end);
    if (!moving) {
      const restFrom = last ? last.end : 0;
      const hideAt = restFrom + hideIdleSec * options.fps;
      const out = Math.min(1, Math.max(0, (frame - hideAt) / fade));
      const back = next ? Math.min(1, Math.max(0, (next.start - frame) / fade)) : 1;
      opacity = 1 - out * back;
    }
  }
  if (opacity <= 0.001) return null;

  const round = ROUND.includes(look);
  const shape: CursorShape = alwaysArrow ? "arrow" : state.shape;
  const unit = size / 24;
  const [hx, hy] = HOTSPOT[round ? "round" : shape];
  let angle = 0;
  if (tilt && !round && shape === "arrow") {
    const before = path.at(frame - 1);
    const k = options.fps / 30;
    const vx = (state.x - before.x) * k;
    const speed = Math.hypot(vx, (state.y - before.y) * k);
    // Lean into horizontal travel, up to 9°, only while really moving.
    angle = Math.max(-9, Math.min(9, vx * 0.35)) * Math.min(1, speed / 6);
  }
  // circle and ring show the press in their own drawing; the others shrink a little.
  const drawsPress = look === "circle" || look === "ring";
  const touchPress = drawsPress ? 1 : round ? 1 - state.press * 0.25 : 1 - state.press * pressDepth;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      style={{
        position: "absolute",
        left: state.x - hx * unit,
        top: state.y - hy * unit,
        overflow: "visible",
        opacity,
        transformOrigin: `${hx * unit}px ${hy * unit}px`,
        transform: `rotate(${angle}deg) scale(${touchPress})`,
        filter: round ? "drop-shadow(0 1px 3px rgba(0,0,0,0.35))" : "drop-shadow(0 1.5px 2.5px rgba(0,0,0,0.4))",
        pointerEvents: "none",
      }}
    >
      <Shape shape={shape} over={state.shape === "pointer"} look={look} press={state.press} />
    </svg>
  );
};
