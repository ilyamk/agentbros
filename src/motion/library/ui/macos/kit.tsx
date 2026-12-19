import React from "react";

/**
 * Shared drawing kit of the macOS 26 (Tahoe, dark) replicas `macos-settings` and `apple-mail`: the system
 * font, the window frame, traffic lights, switches, push buttons, the help button and a frame-pure
 * eased ramp. Every size is in points (CSS pixels at scale 1), measured on 1x window captures dated
 * 2026-12-19 (out/qa/okko-lessons/refs/macos-2026-12-19/, git-ignored).
 */

export type Box = [number, number, number, number];

export const SYSTEM_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro", system-ui, sans-serif';

/** Window corner radius of a captured macOS 26 window (both references: 16 pt). */
export const WINDOW_RADIUS = 16;

export const abs = (x: number, y: number, w: number, h: number): React.CSSProperties => ({
  position: "absolute",
  left: x,
  top: y,
  width: w,
  height: h,
});

/** Eased progress (0..1) of a change that starts at `at` and lasts `duration` frames (cubic in-out). */
export const ramp = (frame: number, at: number, duration: number) => {
  if (frame <= at) return 0;
  const t = Math.min(1, (frame - at) / Math.max(1, duration));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** One line of text, vertically centred on `cy`, anchored left, right or centre at `x`. */
export const Label: React.FC<{
  x: number;
  cy: number;
  size: number;
  weight?: number;
  color: string;
  children: React.ReactNode;
  anchor?: "left" | "right" | "center";
  maxWidth?: number;
  letterSpacing?: number;
  family?: string;
  style?: React.CSSProperties;
}> = ({ x, cy, size, weight = 400, color, children, anchor = "left", maxWidth, letterSpacing, family, style }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: cy,
      transform: `translate(${anchor === "left" ? 0 : anchor === "right" ? -100 : -50}%, -50%)`,
      fontFamily: family ?? SYSTEM_FONT,
      fontSize: size,
      fontWeight: weight,
      color,
      whiteSpace: "pre",
      lineHeight: 1.2,
      letterSpacing,
      maxWidth,
      overflow: maxWidth ? "hidden" : undefined,
      textOverflow: maxWidth ? "ellipsis" : undefined,
      WebkitFontSmoothing: "antialiased",
      ...style,
    }}
  >
    {children}
  </div>
);

/** A wrapping paragraph whose first line box starts at `top`. */
export const Paragraph: React.FC<{
  x: number;
  top: number;
  width: number;
  size: number;
  lineHeight: number;
  color: string;
  weight?: number;
  align?: "left" | "center";
  children: React.ReactNode;
}> = ({ x, top, width, size, lineHeight, color, weight = 400, align = "left", children }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top,
      width,
      fontFamily: SYSTEM_FONT,
      fontSize: size,
      fontWeight: weight,
      lineHeight: `${lineHeight}px`,
      color,
      textAlign: align,
      WebkitFontSmoothing: "antialiased",
    }}
  >
    {children}
  </div>
);

const LIGHTS = ["#FF5F57", "#FEBC2E", "#28C840"];

/** Close, minimise, zoom at (26, 26), (49, 26), (72, 26); grey when the window is inactive or behind a sheet. */
export const TrafficLights: React.FC<{ active: boolean; cy?: number; cx?: readonly number[] }> = ({
  active,
  cy = 26,
  cx = [26, 49, 72],
}) => (
  <>
    {cx.map((x, i) => (
      <div
        key={x}
        style={{
          ...abs(x - 7, cy - 7, 14, 14),
          borderRadius: "50%",
          background: active ? LIGHTS[i] : "#48494B",
          boxShadow: active ? "inset 0 0 0 0.5px rgba(0,0,0,0.25)" : "inset 0 0 0 0.5px rgba(255,255,255,0.06)",
        }}
      />
    ))}
  </>
);

/**
 * The macOS 26 switch (36 x 17 pt track, a 23 x 15 pt pill knob): blue #3C78F6 when on, #3B3B3B when off.
 * `t` is the on-amount (0 off, 1 on) so a toggle animates the knob and the colour.
 */
export const Switch: React.FC<{ x: number; cy: number; t: number; dimmed?: boolean }> = ({ x, cy, t, dimmed }) => {
  const w = 36;
  const h = 17;
  const knobW = 23;
  const knobH = 15;
  const off = [59, 59, 59];
  const on = [60, 120, 246];
  const c = off.map((o, i) => Math.round(mix(o, on[i]!, t)));
  return (
    <div style={{ ...abs(x, cy - h / 2, w, h), opacity: dimmed ? 0.5 : 1 }}>
      <div
        style={{
          ...abs(0, 0, w, h),
          borderRadius: h / 2,
          background: `rgb(${c.join(",")})`,
          boxShadow: "inset 0 0.5px 1px rgba(0,0,0,0.25)",
        }}
      />
      <div
        style={{
          ...abs(1 + mix(0, w - knobW - 2, t), (h - knobH) / 2, knobW, knobH),
          borderRadius: knobH / 2,
          background: "#FFFFFF",
          boxShadow: "0 0.5px 1.5px rgba(0,0,0,0.35)",
        }}
      />
    </div>
  );
};

/** A rounded push button ("Add Account…", "Details…", "Options…", "Cancel"): 24 pt tall, 7 pt radius. */
export const PushButton: React.FC<{
  box: Box;
  label: string;
  size?: number;
  hover?: boolean;
  pressed?: number;
  disabled?: boolean;
  tone?: "grey" | "dark" | "blue" | "alert";
  radius?: number;
}> = ({ box, label, size = 13, hover, pressed = 0, disabled, tone = "grey", radius }) => {
  const base = tone === "blue" ? "#2F6FE4" : tone === "dark" ? "#3A3A3C" : tone === "alert" ? "#262626" : "#3A3A3A";
  return (
    <div
      style={{
        ...abs(...box),
        borderRadius: radius ?? 7,
        background: disabled ? "rgba(255,255,255,0.045)" : base,
        boxShadow: disabled ? "none" : "inset 0 0.5px 0 rgba(255,255,255,0.10)",
      }}
    >
      {hover || pressed ? (
        <div
          style={{
            ...abs(0, 0, box[2], box[3]),
            borderRadius: radius ?? 7,
            background: `rgba(255,255,255,${(hover ? 0.06 : 0) + 0.12 * pressed})`,
          }}
        />
      ) : null}
      <Label
        x={box[2] / 2}
        cy={box[3] / 2}
        size={size}
        anchor="center"
        color={disabled ? "rgba(255,255,255,0.25)" : "#E6E6E6"}
      >
        {label}
      </Label>
    </div>
  );
};

/** The round "?" help button (24 pt). */
export const HelpButton: React.FC<{ cx: number; cy: number; d?: number }> = ({ cx, cy, d = 24 }) => (
  <div
    style={{
      ...abs(cx - d / 2, cy - d / 2, d, d),
      borderRadius: "50%",
      background: "#3A3A3A",
      boxShadow: "inset 0 0.5px 0 rgba(255,255,255,0.10)",
    }}
  >
    <Label x={d / 2} cy={d / 2} size={15} weight={500} anchor="center" color="#D0D0D0">
      ?
    </Label>
  </div>
);

/** A thin chevron (› ‹ ⌄) drawn as two strokes. */
export const Chevron: React.FC<{
  cx: number;
  cy: number;
  dir: "left" | "right" | "down";
  size: number;
  color: string;
  weight?: number;
}> = ({ cx, cy, dir, size, color, weight = 1.5 }) => {
  const h = size / 2;
  const q = size / 4;
  const d =
    dir === "right"
      ? `M ${-q} ${-h} L ${q} 0 L ${-q} ${h}`
      : dir === "left"
        ? `M ${q} ${-h} L ${-q} 0 L ${q} ${h}`
        : `M ${-h} ${-q} L 0 ${q} L ${h} ${-q}`;
  return (
    <svg
      width={size + 4}
      height={size + 4}
      viewBox={`${-(size + 4) / 2} ${-(size + 4) / 2} ${size + 4} ${size + 4}`}
      style={{ position: "absolute", left: cx - (size + 4) / 2, top: cy - (size + 4) / 2 }}
    >
      <path d={d} fill="none" stroke={color} strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

/** The window's outer frame: rounded clip, hairline rim and an optional shadow, scaled uniformly. */
export const WindowFrame: React.FC<{
  width: number;
  height: number;
  scale: number;
  shadow: boolean;
  background: string;
  children: React.ReactNode;
}> = ({ width, height, scale, shadow, background, children }) => (
  <div style={{ position: "relative", width: width * scale, height: height * scale }}>
    <div
      style={{
        ...abs(0, 0, width, height),
        transform: `scale(${scale})`,
        transformOrigin: "0 0",
        borderRadius: WINDOW_RADIUS,
        boxShadow: shadow
          ? "0 0 0 0.5px rgba(0,0,0,0.9), 0 22px 48px rgba(0,0,0,0.5), 0 4px 14px rgba(0,0,0,0.34)"
          : "0 0 0 0.5px rgba(0,0,0,0.9)",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: WINDOW_RADIUS,
          overflow: "hidden",
          background,
          fontFamily: SYSTEM_FONT,
        }}
      >
        {children}
      </div>
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: WINDOW_RADIUS,
          boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.10)",
          pointerEvents: "none",
        }}
      />
    </div>
  </div>
);
