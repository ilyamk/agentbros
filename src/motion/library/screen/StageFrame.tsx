import { Video } from "@remotion/media";
import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { items as backgroundItems } from "../backgrounds";

/**
 * The stage of a screen recording: a background, a generic device or window frame and the
 * product's screen in it with rounded corners, an inset line and a shadow. Frames are unbranded on purpose: a named
 * platform's chrome (Safari, a macOS window, an iPhone model) is a replica that needs a dated reference screenshot
 * (docs/real-ui.md) and is not drawn here.
 */

export type FrameKind = "none" | "browser" | "window" | "phone" | "tablet" | "laptop" | "monitor";

/** Chrome around the screen, as fractions of the screen's width. */
export const CHROME: Record<FrameKind, { top: number; side: number; bottom: number; base: number }> = {
  none: { top: 0, side: 0, bottom: 0, base: 0 },
  browser: { top: 0.036, side: 0, bottom: 0, base: 0 },
  window: { top: 0.028, side: 0, bottom: 0, base: 0 },
  phone: { top: 0.045, side: 0.045, bottom: 0.045, base: 0 },
  tablet: { top: 0.04, side: 0.04, bottom: 0.04, base: 0 },
  laptop: { top: 0.032, side: 0.026, bottom: 0.05, base: 0.045 },
  monitor: { top: 0, side: 0, bottom: 0, base: 0 },
};

export type StagePlacement = {
  /** The screen's top-left on the stage, its size and its scale (stage px per CSS px). */
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  /** The frame's outer box around the screen. */
  outer: { x: number; y: number; width: number; height: number };
  frame: FrameKind;
};

/**
 * Where the captured screen sits on a stage of this size: inside its frame, the frame centred with a margin of
 * `padding` × 0.8 × the stage's shorter side on every side (0.1: about 86 px at 1080p).
 */
export const screenPlacement = (
  stage: { width: number; height: number },
  viewport: [number, number],
  options: { padding: number; frame?: FrameKind } = { padding: 0.1 },
): StagePlacement => {
  const frame = options.frame ?? "none";
  const chrome = CHROME[frame];
  const margin = options.padding * 0.8 * Math.min(stage.width, stage.height);
  const room = { width: stage.width - 2 * margin, height: stage.height - 2 * margin };
  // Outer size per screen-width unit.
  const ow = 1 + 2 * chrome.side + (frame === "laptop" ? 0.24 : 0);
  const oh = viewport[1] / viewport[0] + chrome.top + chrome.bottom + chrome.base;
  const unit = Math.max(1, Math.min(room.width / ow, room.height / oh));
  const width = unit;
  const height = (unit * viewport[1]) / viewport[0];
  const outer = {
    width: ow * unit,
    height: oh * unit,
    x: (stage.width - ow * unit) / 2,
    y: (stage.height - oh * unit) / 2,
  };
  return {
    x: (stage.width - width) / 2,
    y: outer.y + chrome.top * unit,
    width,
    height,
    scale: width / viewport[0],
    outer,
    frame,
  };
};

export type StageBackgroundSpec =
  | { kind: "block"; id: string; props: Record<string, unknown>; blur: number }
  | { kind: "color"; color: string }
  | { kind: "gradient"; colors: string[]; angle: number; shape: "linear" | "radial"; blur: number }
  | { kind: "image"; src: string; blur: number; dim: number }
  | { kind: "video"; src: string; blur: number; dim: number };

/** The first colour of a background, for the fill behind it. */
export const backgroundBase = (bg: StageBackgroundSpec): string => {
  if (bg.kind === "color") return bg.color;
  if (bg.kind === "gradient") return bg.colors[0]!;
  if (bg.kind === "block") {
    const p = bg.props;
    const guess = p.base ?? p.ground ?? p.paper ?? p.sky ?? (Array.isArray(p.ramp) ? p.ramp[0] : undefined);
    return typeof guess === "string" ? guess : "#101014";
  }
  return "#000000";
};

/** A stage background: a motion-library background block, a colour, a gradient, or a project image or video. */
export const StageBackground: React.FC<{ background: StageBackgroundSpec }> = ({ background: bg }) => {
  const blur = "blur" in bg ? bg.blur : 0;
  const soft = blur > 0 ? { filter: `blur(${blur}px)`, transform: "scale(1.08)" } : {};
  let layer: React.ReactNode;
  if (bg.kind === "color") layer = <AbsoluteFill style={{ backgroundColor: bg.color }} />;
  else if (bg.kind === "gradient")
    layer = (
      <AbsoluteFill
        style={{
          backgroundImage:
            bg.shape === "radial"
              ? `radial-gradient(circle at 50% 45%, ${bg.colors.join(", ")})`
              : `linear-gradient(${bg.angle}deg, ${bg.colors.join(", ")})`,
        }}
      />
    );
  else if (bg.kind === "image")
    layer = <Img src={staticFile(bg.src)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />;
  else if (bg.kind === "video")
    layer = <Video src={staticFile(bg.src)} muted loop style={{ width: "100%", height: "100%", objectFit: "cover" }} />;
  else {
    const item = backgroundItems.find((i) => i.id === bg.id);
    if (!item)
      throw new Error(
        `Background block "${bg.id}" is not in the motion library's backgrounds (${backgroundItems
          .map((i) => i.id)
          .join(", ")})`,
      );
    const Block = item.component as React.FC<Record<string, unknown>>;
    layer = <Block {...(item.schema.parse({ ...item.defaultProps, ...bg.props }) as Record<string, unknown>)} />;
  }
  return (
    <AbsoluteFill style={{ backgroundColor: backgroundBase(bg) }}>
      <AbsoluteFill style={soft}>{layer}</AbsoluteFill>
      {"dim" in bg && bg.dim > 0 ? <AbsoluteFill style={{ backgroundColor: `rgba(0,0,0,${bg.dim})` }} /> : null}
    </AbsoluteFill>
  );
};

export type StageLook = {
  frame: { kind: FrameKind; tone: "light" | "dark"; label?: string };
  radius: number;
  inset: { width: number; color: string };
  shadow: { opacity: number; angle: number; distance: number; softness: number };
};

export const ChromeBar: React.FC<{
  kind: "browser" | "window";
  tone: "light" | "dark";
  label: string;
  height: number;
}> = ({ kind, tone, label, height }) => {
  const dark = tone === "dark";
  const ink = dark ? "rgba(255,255,255,0.62)" : "rgba(20,20,28,0.55)";
  const bar = dark ? "#26272c" : "#f2f2f4";
  const font = height * 0.36;
  const glyph = height * 0.34;
  return (
    <div
      style={{
        height,
        background: bar,
        borderBottom: `1px solid ${dark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.08)"}`,
        display: "flex",
        alignItems: "center",
        padding: `0 ${height * 0.45}px`,
        gap: height * 0.35,
        fontFamily: "Inter, system-ui, sans-serif",
      }}
    >
      {kind === "browser" ? (
        <>
          <svg width={glyph * 2.6} height={glyph} viewBox="0 0 26 10" style={{ flex: "none" }}>
            <path
              d="M5 1 L1 5 L5 9 M15 1 L19 5 L15 9"
              fill="none"
              stroke={ink}
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div
            style={{
              flex: 1,
              height: height * 0.62,
              borderRadius: height * 0.18,
              background: dark ? "rgba(255,255,255,0.08)" : "#ffffff",
              boxShadow: dark ? "none" : "0 0 0 1px rgba(0,0,0,0.06)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: height * 0.15,
              color: ink,
              fontSize: font,
              margin: `0 ${height * 1.2}px`,
            }}
          >
            <svg width={font * 0.7} height={font * 0.85} viewBox="0 0 10 12">
              <rect x="1" y="5" width="8" height="6.4" rx="1.4" fill={ink} />
              <path d="M3 5V3.6a2 2 0 0 1 4 0V5" fill="none" stroke={ink} strokeWidth="1.3" />
            </svg>
            <span>{label}</span>
          </div>
          <div style={{ width: glyph * 2.6 }} />
        </>
      ) : (
        <div style={{ flex: 1, textAlign: "center", color: ink, fontSize: font, fontWeight: 600 }}>{label}</div>
      )}
    </div>
  );
};

export type StageFrameProps = {
  look: StageLook;
  placement: StagePlacement;
  viewport: [number, number];
  /** Address or title text for the frame's bar. */
  label: string;
  /** The screen layer, in the capture's CSS pixels: the capture video, then the cursor and overlays over it. */
  children: React.ReactNode;
};

/** The frame and the screen in it, on the stage (the background is drawn separately, under it). */
export const StageFrame: React.FC<StageFrameProps> = ({ look, placement, viewport, label, children }) => {
  const { outer, frame } = placement;
  const chrome = CHROME[frame];
  const unit = placement.width;
  const device = frame === "phone" || frame === "tablet" || frame === "laptop";
  const screenRadius =
    frame === "phone"
      ? Math.max(look.radius * placement.scale, unit * 0.09)
      : frame === "tablet"
        ? unit * 0.035
        : look.radius * placement.scale;
  const outerRadius =
    frame === "phone"
      ? screenRadius + unit * chrome.side
      : frame === "tablet"
        ? screenRadius + unit * chrome.side
        : frame === "laptop"
          ? unit * 0.03
          : screenRadius;
  const rad = (look.shadow.angle * Math.PI) / 180;
  const dist = look.shadow.distance * outer.height;
  const shadow = `${Math.cos(rad) * dist}px ${Math.sin(rad) * dist}px ${look.shadow.softness * outer.height}px rgba(8,6,20,${look.shadow.opacity})`;
  const bodyHeight = outer.height - chrome.base * unit;
  const screen = (
    <div
      style={{
        position: "absolute",
        left: placement.x - outer.x,
        top: placement.y - outer.y,
        width: placement.width,
        height: placement.height,
        borderRadius:
          frame === "browser" || frame === "window" ? `0 0 ${screenRadius}px ${screenRadius}px` : screenRadius,
        overflow: "hidden",
        background: "#000",
      }}
    >
      <div
        style={{
          position: "relative",
          width: viewport[0],
          height: viewport[1],
          transform: `scale(${placement.scale})`,
          transformOrigin: "0 0",
        }}
      >
        {children}
      </div>
      {look.inset.width > 0 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "inherit",
            boxShadow: `inset 0 0 0 ${look.inset.width * placement.scale}px ${look.inset.color}`,
            pointerEvents: "none",
          }}
        />
      ) : null}
    </div>
  );
  return (
    <div style={{ position: "absolute", left: outer.x, top: outer.y, width: outer.width, height: outer.height }}>
      {frame === "laptop" ? (
        // The base: a slab a little wider than the lid, with a notch for the hinge.
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: bodyHeight - unit * 0.004,
            height: chrome.base * unit,
            borderRadius: `${unit * 0.004}px ${unit * 0.004}px ${unit * 0.03}px ${unit * 0.03}px`,
            background:
              look.frame.tone === "dark" ? "linear-gradient(#3a3b40, #1d1e22)" : "linear-gradient(#e4e5e9, #b9bbc2)",
            boxShadow: shadow,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: "42%",
              right: "42%",
              top: 0,
              height: chrome.base * unit * 0.32,
              borderRadius: `0 0 ${unit * 0.01}px ${unit * 0.01}px`,
              background: look.frame.tone === "dark" ? "#16171a" : "#a7a9b0",
            }}
          />
        </div>
      ) : null}
      <div
        style={{
          position: "absolute",
          left: frame === "laptop" ? (outer.width - placement.width * (1 + 2 * chrome.side)) / 2 : 0,
          top: 0,
          width: frame === "laptop" ? placement.width * (1 + 2 * chrome.side) : outer.width,
          height: bodyHeight,
          borderRadius: frame === "browser" || frame === "window" ? screenRadius : outerRadius,
          overflow: "hidden",
          background: device ? (look.frame.tone === "dark" ? "#0c0c0e" : "#17171a") : "transparent",
          boxShadow: `${frame === "laptop" ? "" : `${shadow}, `}0 0 0 1px rgba(255,255,255,${device ? 0.1 : 0.16})`,
        }}
      >
        {frame === "browser" || frame === "window" ? (
          <ChromeBar kind={frame} tone={look.frame.tone} label={look.frame.label ?? label} height={chrome.top * unit} />
        ) : null}
        {frame === "phone" ? (
          // A neutral front camera, not any model's cut-out.
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: chrome.top * unit * 0.32,
              width: unit * 0.022,
              height: unit * 0.022,
              marginLeft: -unit * 0.011,
              borderRadius: "50%",
              background: "#26272d",
            }}
          />
        ) : null}
      </div>
      <div style={{ position: "absolute", inset: 0 }}>{screen}</div>
    </div>
  );
};
