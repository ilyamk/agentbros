/**
 * The surface of a display and of the picture: the subpixel grid that appears as the camera gets close (the "retina"
 * look), fine seeded grain, and a glass reflection band. Every value is a function of the frame and the camera.
 */
import React from "react";

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * How visible the subpixel grid is when one physical pixel of the capture covers `pixel` output pixels: none below
 * about 2.2 (it would only moiré), full by 5.
 */
export const retinaOpacity = (pixel: number, amount: number) => amount * smoothstep(2.2, 5, pixel);

/**
 * Vertical R, G and B stripes with a dark gap, one cell per physical pixel. `pitch` is the cell in this layer's
 * pixels and `origin` a point on the pixel grid, so the cells sit on the capture's pixels as it moves.
 */
export const RetinaMask: React.FC<{
  pitch: number;
  origin: [number, number];
  opacity: number;
  style?: React.CSSProperties;
}> = ({ pitch, origin, opacity, style }) => {
  if (opacity <= 0.002 || pitch < 1.5) return null;
  const third = pitch / 3;
  const ox = ((origin[0] % pitch) + pitch) % pitch;
  const oy = ((origin[1] % pitch) + pitch) % pitch;
  const gap = Math.max(0.6, pitch * 0.12);
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        opacity,
        mixBlendMode: "multiply",
        backgroundImage: [
          `linear-gradient(to bottom, rgba(0,0,0,0.55) 0, rgba(0,0,0,0.55) ${gap}px, transparent ${gap}px)`,
          `linear-gradient(to right, #ff8a8a 0, #ff8a8a ${third}px, #8aff9a ${third}px, #8aff9a ${2 * third}px, #8aa6ff ${2 * third}px, #8aa6ff ${pitch}px)`,
        ].join(","),
        backgroundSize: `${pitch}px ${pitch}px`,
        backgroundPosition: `${ox}px ${oy}px`,
        ...style,
      }}
    />
  );
};

/** Fine monochrome noise, a new pattern every frame from the frame itself (deterministic). */
export const Grain: React.FC<{
  id: string;
  frame: number;
  amount: number;
  width: number;
  height: number;
  /** Noise cells per pixel: about 0.8 reads as film, higher as a screen's fine texture. */
  frequency?: number;
  style?: React.CSSProperties;
}> = ({ id, frame, amount, width, height, frequency = 0.8, style }) => {
  if (amount <= 0) return null;
  return (
    <svg
      width={width}
      height={height}
      style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", mixBlendMode: "overlay", ...style }}
    >
      <filter id={id} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency={frequency} numOctaves={2} seed={(frame * 7919) % 9973} />
        <feColorMatrix type="saturate" values="0" />
        <feComponentTransfer>
          <feFuncA type="linear" slope={0} intercept={Math.min(1, amount * 1.6)} />
        </feComponentTransfer>
      </filter>
      <rect width="100%" height="100%" filter={`url(#${id})`} />
    </svg>
  );
};

/**
 * A soft diagonal reflection on the glass. `shift` (about -1..1) moves it: pass where the camera sits to the side of
 * the screen, so the reflection slides as the view turns.
 */
export const Glare: React.FC<{ amount: number; shift: number; style?: React.CSSProperties }> = ({
  amount,
  shift,
  style,
}) => {
  if (amount <= 0) return null;
  const at = 50 + shift * 60;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        mixBlendMode: "screen",
        background: [
          `linear-gradient(112deg, transparent ${at - 26}%, rgba(255,255,255,${0.16 * amount}) ${at - 8}%, rgba(255,255,255,${0.05 * amount}) ${at}%, transparent ${at + 14}%)`,
          `linear-gradient(180deg, rgba(255,255,255,${0.07 * amount}) 0%, transparent 38%)`,
        ].join(","),
        ...style,
      }}
    />
  );
};
