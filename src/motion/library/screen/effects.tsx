import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { regionTransform, type RegionKeyframe } from "../../camera-math";
import { curves } from "../../timing";
import type { HumanCursorProps } from "./HumanCursor";
import { lensFit, lensMapUrl, lensRimUrl } from "./lens-map";
import { boxAt, type TrackRun } from "./screen-camera";

/**
 * Effects over a screen recording, each a pure function of the frame:
 * click rings, a highlight that dims all but the focus, a soft vignette that deepens with the zoom, velocity blur while
 * the camera moves, key caps, and a glass loupe.
 */

type Stage = { width: number; height: number };

/** Output-space camera transform on a frame. */
export const cameraAt = (frame: number, keys: readonly RegionKeyframe[], stage: Stage) =>
  regionTransform(frame, keys, stage);

// ─── Click effects (screen layer, CSS pixels) ─────────────────────────────────

export type ClickLook = "press" | "ripple" | "circle" | "shockwave" | "none";

export const ClickEffects: React.FC<{
  events: HumanCursorProps["events"];
  look: ClickLook;
  color: string;
  /** Ring size in CSS pixels. */
  size?: number;
  /** Added to the current frame (when rendered inside a shifted Sequence). */
  offset?: number;
}> = ({ events, look, color, size = 26, offset = 0 }) => {
  const frame = useCurrentFrame() + offset;
  const k = useVideoConfig().fps / 30;
  if (look === "none" || look === "press") return null;
  const clicks = events.filter((e) => e.action === "click" && e.x !== undefined);
  const live = clicks.filter((c) => frame >= c.frame && frame < c.frame + 24 * k);
  if (!live.length) return null;
  return (
    <>
      {live.map((c) => {
        const t = (frame - c.frame) / (18 * k);
        const rings = look === "shockwave" ? [0, 0.22] : [0];
        return rings.map((delay) => {
          const p = Math.min(1, Math.max(0, (t - delay) / (1 - delay)));
          if (p <= 0 || p >= 1) return null;
          const grow = curves.expoOut(p);
          const radius = size * (look === "circle" ? 0.25 + 0.75 * grow : 0.2 + 1.3 * grow);
          const alpha = (1 - p) * (look === "circle" ? 0.55 : 0.9);
          return (
            <div
              key={`${c.frame}-${delay}`}
              style={{
                position: "absolute",
                left: c.x! - radius,
                top: c.y! - radius,
                width: radius * 2,
                height: radius * 2,
                borderRadius: "50%",
                opacity: alpha,
                pointerEvents: "none",
                ...(look === "circle"
                  ? { background: color }
                  : { boxShadow: `0 0 0 ${Math.max(1, 3.2 * (1 - p))}px ${color}, 0 0 ${size * 0.4}px ${color}` }),
              }}
            />
          );
        });
      })}
    </>
  );
};

// ─── Highlight (screen layer) ─────────────────────────────────────────────────

export const Highlight: React.FC<{
  windows: { from: number; to: number; focus: string }[];
  tracks: Record<string, readonly TrackRun[]> | undefined;
  /** Darkness of everything else, 0 to 1. */
  dim?: number;
  offset?: number;
}> = ({ windows, tracks, dim = 0.45, offset = 0 }) => {
  const frame = useCurrentFrame() + offset;
  const k = useVideoConfig().fps / 30;
  const win = windows.find((w) => frame >= w.from && frame < w.to);
  if (!win) return null;
  const box = boxAt(tracks?.[win.focus], frame);
  if (!box) return null;
  const fade = Math.min(1, (frame - win.from) / (9 * k), (win.to - frame) / (9 * k));
  const pad = 8;
  return (
    <div
      style={{
        position: "absolute",
        left: box[0] - pad,
        top: box[1] - pad,
        width: box[2] + 2 * pad,
        height: box[3] + 2 * pad,
        borderRadius: 10,
        boxShadow: `0 0 0 4000px rgba(6,6,14,${dim * curves.drift(Math.max(0, fade))})`,
        pointerEvents: "none",
      }}
    />
  );
};

/** Marker inks are translucent so words read through them; a line has nothing under it and needs its full colour. */
const opaque = (colour: string) =>
  colour.replace(/^rgba\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,[^)]*\)$/, "rgb($1, $2, $3)");

/**
 * Highlighter marks over tracked boxes, in the screen layer (CSS pixels): a `marker` stroke sweeps on left to right
 * over 10 frames and multiplies into the page like ink, an `underline` draws under the words, a `box` rings them.
 * Each fades out over its last 8 frames.
 */
export const Marks: React.FC<{
  marks: readonly { from: number; to: number; focus: string; colour: string; style: "marker" | "underline" | "box" }[];
  tracks: Record<string, readonly TrackRun[]> | undefined;
  /** The product's theme: ink multiplies into a light page and lies over a dark one, where multiplying is invisible. */
  ground?: "light" | "dark";
  offset?: number;
}> = ({ marks, tracks, ground = "light", offset = 0 }) => {
  const frame = useCurrentFrame() + offset;
  const k = useVideoConfig().fps / 30;
  return (
    <>
      {marks.map((mark, i) => {
        if (frame < mark.from || frame >= mark.to) return null;
        const box = boxAt(tracks?.[mark.focus], frame);
        if (!box) return null;
        const sweep = curves.expoOut(Math.min(1, (frame - mark.from) / (10 * k)));
        const fade = Math.min(1, (mark.to - frame) / (8 * k));
        const [x, y, w, h] = box;
        const common: React.CSSProperties = { position: "absolute", pointerEvents: "none", opacity: fade };
        if (mark.style === "box")
          return (
            <div
              key={i}
              style={{
                ...common,
                left: x - 6,
                top: y - 4,
                width: w + 12,
                height: h + 8,
                borderRadius: 8,
                border: `2.5px solid ${opaque(mark.colour)}`,
                clipPath: `inset(0 ${(1 - sweep) * 100}% 0 0)`,
              }}
            />
          );
        if (mark.style === "underline")
          return (
            <div
              key={i}
              style={{
                ...common,
                left: x - 1,
                top: y + h - 1,
                width: (w + 2) * sweep,
                height: Math.max(3, h * 0.14),
                borderRadius: 3,
                background: opaque(mark.colour),
              }}
            />
          );
        // A highlighter stroke: a little taller than the x-height, slightly ragged ends, ink multiplied into the page.
        return (
          <div
            key={i}
            style={{
              ...common,
              left: x - 3,
              top: y + h * 0.08,
              width: (w + 6) * sweep,
              height: h * 0.9,
              borderRadius: "3px 6px 4px 7px",
              background: mark.colour,
              ...(ground === "light" ? { mixBlendMode: "multiply" as const } : { opacity: fade * 0.62 }),
            }}
          />
        );
      })}
    </>
  );
};

// ─── Zoom vignette and camera blur (output layer) ─────────────────────────────

/** Vignette strength on a frame: grows with the camera's zoom, 0 at the whole screen, `amount` at `full` zoom. */
export const vignetteAt = (scale: number, amount: number, full: number) =>
  amount * Math.min(1, Math.max(0, (scale - 1) / Math.max(0.0001, full - 1)));

export const ZoomVignette: React.FC<{
  keys: readonly RegionKeyframe[];
  stage: Stage;
  amount: number;
  full: number;
  color: string;
}> = ({ keys, stage, amount, full, color }) => {
  const frame = useCurrentFrame();
  if (amount <= 0) return null;
  const strength = vignetteAt(cameraAt(frame, keys, stage).scale, amount, full);
  if (strength <= 0.002) return null;
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(ellipse 75% 70% at 50% 50%, transparent 52%, ${color} 130%)`,
        opacity: strength * 1.6,
        pointerEvents: "none",
      }}
    />
  );
};

/** Blur in output pixels (x, y) from the camera's velocity on a frame. */
export const cameraBlurAt = (frame: number, keys: readonly RegionKeyframe[], stage: Stage, amount: number) => {
  if (amount <= 0) return { x: 0, y: 0 };
  const a = cameraAt(frame - 1, keys, stage);
  const b = cameraAt(frame, keys, stage);
  // Where the middle of the picture travels, plus a radial share from the zoom's speed.
  const cx = stage.width / 2;
  const cy = stage.height / 2;
  const ax = (cx - a.x) / a.scale;
  const ay = (cy - a.y) / a.scale;
  const vx = b.x + ax * b.scale - cx;
  const vy = b.y + ay * b.scale - cy;
  // A zoom is radial: an even blur over the whole frame softens every word on screen, so the zoom's share stays
  // small and the blur follows the travel. Measured on a 2x capture: 6 px read as a soft, doubled frame for 0.3 s.
  const zoom = Math.abs(Math.log(b.scale / a.scale)) * stage.width * 0.01;
  // Subtle: a few pixels at the fastest moment of a move, never a smear (at most 3 px at amount 1).
  const cap = 3 * amount;
  const soft = (v: number) => cap * (1 - Math.exp(-(amount * v) / cap));
  return { x: soft(Math.abs(vx) * 0.1 + zoom), y: soft(Math.abs(vy) * 0.1 + zoom) };
};

export const CameraBlur: React.FC<{
  keys: readonly RegionKeyframe[];
  stage: Stage;
  amount: number;
  children: React.ReactNode;
}> = ({ keys, stage, amount, children }) => {
  const frame = useCurrentFrame();
  const blur = cameraBlurAt(frame, keys, stage, amount);
  const on = blur.x > 0.35 || blur.y > 0.35;
  return (
    <AbsoluteFill style={on ? { filter: "url(#screen-camera-blur)" } : undefined}>
      {on ? (
        <svg width="0" height="0" style={{ position: "absolute" }}>
          {/* sRGB, the space the page itself blends in. */}
          <filter id="screen-camera-blur" x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
            <feGaussianBlur stdDeviation={`${blur.x.toFixed(2)} ${blur.y.toFixed(2)}`} edgeMode="duplicate" />
          </filter>
        </svg>
      ) : null}
      {children}
    </AbsoluteFill>
  );
};

// ─── Key caps (output layer) ──────────────────────────────────────────────────

const KEY_LABEL: Record<string, string> = {
  Escape: "esc",
  Enter: "↵",
  Tab: "⇥",
  Backspace: "⌫",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Space: "space",
  Meta: "⌘",
  Control: "⌃",
  Alt: "⌥",
  Shift: "⇧",
};

/** Caps for a key name such as "Escape" or "Meta+K". */
export const keyCaps = (key: string) => key.split("+").map((part) => KEY_LABEL[part] ?? part.toUpperCase());

export const KeyCaps: React.FC<{ presses: { frame: number; key: string }[]; height: number; fontFamily: string }> = ({
  presses,
  height,
  fontFamily,
}) => {
  const frame = useCurrentFrame();
  const k = useVideoConfig().fps / 30;
  const live = [...presses].reverse().find((p) => frame >= p.frame && frame < p.frame + 30 * k);
  if (!live) return null;
  const t = (frame - live.frame) / k;
  const pop = interpolate(t, [0, 5, 24, 30], [0.86, 1, 1, 0.94], { extrapolateRight: "clamp" });
  const opacity = interpolate(t, [0, 4, 24, 30], [0, 1, 1, 0], { extrapolateRight: "clamp" });
  const cap = height * 0.052;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: height * 0.16,
        display: "flex",
        justifyContent: "center",
        gap: cap * 0.18,
        opacity,
        transform: `scale(${pop})`,
      }}
    >
      {keyCaps(live.key).map((label, i) => (
        <div
          key={i}
          style={{
            minWidth: cap,
            height: cap,
            padding: `0 ${cap * 0.28}px`,
            borderRadius: cap * 0.22,
            background: "rgba(24,24,30,0.82)",
            boxShadow: `inset 0 -${cap * 0.06}px 0 rgba(255,255,255,0.08), 0 ${cap * 0.08}px ${cap * 0.25}px rgba(0,0,0,0.35)`,
            color: "#fff",
            fontFamily,
            fontWeight: 600,
            fontSize: cap * 0.46,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {label}
        </div>
      ))}
    </div>
  );
};

// ─── Loupe (output layer) ─────────────────────────────────────────────────────

export type LoupeLook = {
  /** lens: a thin optical rim; liquid: a thicker rim that bends, splits and diffuses more, and stretches as it glides. */
  look?: "lens" | "liquid";
  radius: number;
  zoom: number;
  refraction: number;
  dispersion: number;
  dim: number;
  rim: string;
};

/**
 * The colours of the rim: how far each bends against the middle (-1 to 1) and its share of red, green and blue. Five
 * steps read as a continuous spectrum; each channel adds up to 1, so flat glass keeps the exact colours.
 */
const LENS_SPECTRUM = [
  [1, 0.45, 0, 0],
  [0.5, 0.4, 0.25, 0],
  [0, 0.15, 0.5, 0.15],
  [-0.5, 0, 0.25, 0.4],
  [-1, 0, 0, 0.45],
] as const;

/** Share of the radius that stays flat, per look. */
const LENS_FLAT = { lens: 0.86, liquid: 0.79 } as const;

/**
 * A large round glass over an object of the screen while the rest stays in view. Its flat middle holds the whole object
 * magnified (`lensFit`), pointer included; only the rim bends, splits the colours and diffuses. It opens at no
 * magnification and closes the same way, so nothing jumps. `screen` renders the screen layer a second time; `toOutput`
 * maps a CSS-pixel point of the capture to the output on this frame.
 */
export const Loupe: React.FC<{
  id: string;
  from: number;
  to: number;
  /** The object, in CSS pixels, on a local frame. */
  boxAt: (frame: number) => readonly [number, number, number, number];
  /** A CSS-pixel point the lens follows instead of the object's middle (`glide`). */
  at?: (frame: number) => [number, number];
  look: LoupeLook;
  /** Output pixels per CSS pixel of the capture on this frame. */
  scaleAt: (frame: number) => number;
  toOutput: (frame: number, point: [number, number]) => [number, number];
  viewport: [number, number];
  output: Stage;
  screen: React.ReactNode;
}> = ({ id, from, to, boxAt: objectAt, at, look, scaleAt, toOutput, viewport, output, screen }) => {
  const frame = useCurrentFrame();
  const k = useVideoConfig().fps / 30;
  if (frame < from || frame >= to) return null;
  const opening = curves.expoOut(Math.min(1, (frame - from) / (14 * k)));
  const closing = curves.drift(Math.min(1, (to - frame) / (11 * k)));
  const grow = Math.min(opening, closing);
  const liquid = look.look === "liquid";
  const flat = LENS_FLAT[liquid ? "liquid" : "lens"];
  const middle = (f: number): [number, number] => {
    if (at) return at(f);
    const b = objectAt(f);
    return [b[0] + b[2] / 2, b[1] + b[3] / 2];
  };
  // Sized for the framing the beat settles on, so the glass does not breathe while the camera arrives.
  const fit = lensFit(objectAt(frame), scaleAt(to - 1), look, flat, output);
  // Opens a little smaller, closes a little larger, as a lens lifted off the screen.
  const D = fit.diameter * (closing < 1 ? 1 + 0.12 * (1 - closing) : 0.84 + 0.16 * opening);
  const R = D / 2;
  const band = R * (1 - flat);
  const here = middle(frame);
  const [ox, oy] = toOutput(frame, here);
  // Gliding liquid glass stretches along its travel and narrows across it, like a drop pulled over the screen.
  const [px, py] = toOutput(frame, middle(frame - 1));
  const stretch = liquid && at ? 1 + Math.min(0.08, (Math.hypot(ox - px, oy - py) / D) * 0.9) : 1;
  const heading = (Math.atan2(oy - py, ox - px) * 180) / Math.PI;
  // From the screen's own scale to the magnified one, whatever the camera does behind the glass.
  const s = scaleAt(frame) * (1 - grow) + scaleAt(to - 1) * fit.zoom * grow;
  // The object sits in the middle; near an edge of the screen the view stops there and the glass shifts with it, so
  // the object stays where the eye left it.
  const within = (v: number, low: number, high: number) =>
    low > high ? (low + high) / 2 : Math.min(Math.max(v, low), high);
  const centre = [
    within(here[0], (R * flat) / s, viewport[0] - (R * flat) / s),
    within(here[1], (R * flat) / s, viewport[1] - (R * flat) / s),
  ] as const;
  const lx = ox - (here[0] - centre[0]) * s;
  const ly = oy - (here[1] - centre[1]) * s;
  const bend = look.refraction * band * (liquid ? 3 : 2.2) * Math.min(1, grow * 3);
  const split = look.dispersion * 0.4;
  const line = Math.max(1, R * 0.0035);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {look.dim > 0 ? (
        <AbsoluteFill
          style={{
            background: `rgba(4,4,12,${look.dim * grow})`,
          }}
        />
      ) : null}
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <filter
          id={id}
          x="0"
          y="0"
          width={D}
          height={D}
          filterUnits="userSpaceOnUse"
          primitiveUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feImage
            href={lensMapUrl(fit.diameter, flat)}
            x="0"
            y="0"
            width={D}
            height={D}
            preserveAspectRatio="none"
            result="map"
          />
          {LENS_SPECTRUM.map(([at, r, g, b], i) => (
            <React.Fragment key={at}>
              <feDisplacementMap
                in="SourceGraphic"
                in2="map"
                scale={bend * (1 + split * at)}
                xChannelSelector="R"
                yChannelSelector="G"
                result={`bent${i}`}
              />
              <feColorMatrix
                in={`bent${i}`}
                type="matrix"
                values={`${r} 0 0 0 0  0 ${g} 0 0 0  0 0 ${b} 0 0  0 0 0 1 0`}
                result={`tint${i}`}
              />
              {i ? (
                <feComposite
                  in={i === 1 ? "tint0" : `sum${i - 1}`}
                  in2={`tint${i}`}
                  operator="arithmetic"
                  k1={0}
                  k2={1}
                  k3={1}
                  k4={0}
                  result={i === LENS_SPECTRUM.length - 1 ? "glass" : `sum${i}`}
                />
              ) : null}
            </React.Fragment>
          ))}
          {/* Diffusion: the rim alone scatters the light. */}
          <feImage href={lensRimUrl(flat)} x="0" y="0" width={D} height={D} preserveAspectRatio="none" result="rim" />
          <feGaussianBlur in="glass" stdDeviation={band * (liquid ? 0.05 : 0.02)} result="soft" />
          <feComposite in="soft" in2="rim" operator="in" result="haze" />
          <feMerge>
            <feMergeNode in="glass" />
            <feMergeNode in="haze" />
          </feMerge>
        </filter>
      </svg>
      <div
        style={{
          position: "absolute",
          left: lx - R,
          top: ly - R,
          width: D,
          height: D,
          borderRadius: "50%",
          overflow: "hidden",
          // At grow 0 the glass matches the screen under it, so it can appear and go almost at once, with no ghost.
          opacity: Math.min(1, grow * 25),
          ...(stretch > 1.001
            ? { transform: `rotate(${heading}deg) scale(${stretch}, ${1 / stretch}) rotate(${-heading}deg)` }
            : {}),
          boxShadow: `0 ${R * 0.03}px ${R * 0.14}px rgba(0,0,10,0.4)`,
        }}
      >
        <div
          style={{ position: "absolute", inset: 0, overflow: "hidden", filter: `url(#${id})`, background: "#0a0a0d" }}
        >
          <div
            style={{
              position: "absolute",
              left: R - centre[0] * s,
              top: R - centre[1] * s,
              width: viewport[0],
              height: viewport[1],
              transform: `scale(${s})`,
              transformOrigin: "0 0",
            }}
          >
            {screen}
          </div>
        </div>
        {/* The glass body: a soft sheen inside the rim, then one thin lit edge. Nothing over the object. */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background: `radial-gradient(circle closest-side, transparent ${flat * 100 + 6}%, rgba(255,255,255,0.05) 95%, rgba(255,255,255,0.14) 100%)`,
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            padding: line,
            background: `conic-gradient(from 45deg, ${look.rim}, rgba(255,255,255,0.12) 22%, rgba(255,255,255,0.22) 34%, ${look.rim} 50%, rgba(255,255,255,0.12) 72%, rgba(255,255,255,0.22) 84%, ${look.rim})`,
            WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
            WebkitMaskComposite: "xor",
            maskComposite: "exclude",
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
