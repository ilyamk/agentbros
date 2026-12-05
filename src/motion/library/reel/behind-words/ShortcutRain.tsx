import React from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { primaryFont } from "../../../../lib/fonts";
import { intentCurves, progress } from "../../../timing";
import type { Cue } from "../../types";
import { anchorShape, centredBox, centreY, envelopeShape, exitProgress, SAFE_WIDTH_SHARE } from "./shared";

/**
 * Keyboard-shortcut keycaps rain down behind the speaker and settle in two rows on a shelf at the shoulders: each
 * combo (⌘ C, ⌘ V…) falls from above the frame on its own seeded frame, lane and spin, lands with one small bounce and
 * rests at a slight tilt. For a list of tips or a product demo of shortcuts; the caps by the head hide behind it.
 */
export const shortcutRainSchema = z.object({
  /** One combo per entry, keys separated by spaces. */
  combos: z.array(z.string().min(1).max(16)).min(1).max(12).default(["⌘ C", "⌘ V", "⌘ Z", "⌘ K", "⇧ ⌘ P", "⌥ ⌘ I"]),
  /** Keycap side in px at 1080 wide. */
  cap: z.number().min(50).max(200).default(122),
  tone: z.enum(["light", "dark"]).default("light"),
  /** Share of the frame width the shelf spans. */
  widthShare: z.number().min(0.4).max(SAFE_WIDTH_SHARE).default(SAFE_WIDTH_SHARE),
  /** Frames one cap takes to fall, and frames between two combos starting (jittered by the seed). */
  fallFrames: z.number().int().min(4).max(30).default(11),
  step: z.number().int().min(1).max(12).default(4),
  seed: z.string().default("shortcuts"),
  ...anchorShape({ anchorX: 540, anchorY: 860 }),
  ...envelopeShape({ inFrames: 2, holdFrames: 40, exitFrames: 6 }),
  /** Paints behind the caps in previews; an overlay sets "transparent" so the footage shows. */
  ground: z.string().default("#58616f"),
});
export type ShortcutRainProps = z.infer<typeof shortcutRainSchema>;
export const shortcutRainDefaults = shortcutRainSchema.parse({});

const BOUNCE = 7;
const rowsOf = (n: number) => (n > 3 ? 2 : 1);
const shelfHeight = (p: ShortcutRainProps) => rowsOf(p.combos.length) * p.cap * 1.25;

/**
 * Where each combo rests (centre, px at 1080 wide, on the 1080×1920 frame), its resting tilt, the spin it falls with,
 * and the frame it lands. Lanes are shuffled by the seed so the order of the fall does not read left to right.
 */
export const shortcutRainPlan = (p: ShortcutRainProps) => {
  const n = p.combos.length;
  const rows = rowsOf(n);
  const perRow = Math.ceil(n / rows);
  const shelfW = p.widthShare * 1080;
  const shelfH = shelfHeight(p);
  const cy = centreY(p.anchorY, p.align, shelfH);
  const lanes = Array.from({ length: n }, (_, i) => i).sort(
    (a, b) => random(`${p.seed}-lane-${a}`) - random(`${p.seed}-lane-${b}`) || a - b,
  );
  return p.combos.map((combo, i) => {
    const lane = lanes[i]!;
    const row = lane % rows;
    const col = Math.floor(lane / rows);
    // Back row higher and offset by half a lane, so the two rows stack like a pile, not a grid.
    const x = p.anchorX - shelfW / 2 + ((col + 0.5 + (row ? 0.4 : 0)) * shelfW) / (perRow + (rows > 1 ? 0.4 : 0));
    const y = cy + shelfH / 2 - p.cap * 0.6 - row * p.cap * 1.05 + (random(`${p.seed}-y-${i}`) - 0.5) * p.cap * 0.15;
    const jitter = Math.round(random(`${p.seed}-t-${i}`) * (p.step - 1));
    return {
      combo,
      keys: combo.split(/\s+/).filter(Boolean),
      x,
      y,
      tilt: (random(`${p.seed}-tilt-${i}`) * 2 - 1) * 9,
      spin: (random(`${p.seed}-spin-${i}`) * 2 - 1) * 40,
      start: p.inFrames + i * p.step + jitter,
      land: p.inFrames + i * p.step + jitter + p.fallFrames,
    };
  });
};

/** The hit: the last combo has landed and finished its bounce. */
export const shortcutRainHit = (p: ShortcutRainProps): number =>
  Math.max(...shortcutRainPlan(p).map((combo) => combo.land)) + BOUNCE;
export const shortcutRainFrames = (p: ShortcutRainProps): number => shortcutRainHit(p) + p.holdFrames + p.exitFrames;

/** Per combo: its fall offset in px above its rest (gravity, then one small bounce), its rotation, whether it shows. */
export const shortcutRainState = (
  frame: number,
  p: ShortcutRainProps,
): { combos: { dy: number; rotate: number; shown: boolean }[]; opacity: number } => {
  const combos = shortcutRainPlan(p).map((combo) => {
    const fall = progress(frame, combo.start, p.fallFrames, "quadIn");
    const after = frame - combo.land;
    // One bounce of a tenth of a cap, settled within BOUNCE frames.
    const bounce = after > 0 && after < BOUNCE ? Math.sin((after / BOUNCE) * Math.PI) * p.cap * 0.12 : 0;
    const settle = progress(frame, combo.land, BOUNCE, intentCurves.settle);
    const drop = combo.y + p.cap * 1.5;
    return {
      dy: (fall - 1) * drop - bounce,
      rotate: combo.tilt + combo.spin * (1 - fall) + (fall >= 1 ? (combo.spin > 0 ? 4 : -4) * (1 - settle) : 0),
      shown: frame >= combo.start,
    };
  });
  const out = exitProgress(frame, shortcutRainHit(p), p.holdFrames, p.exitFrames);
  return { combos, opacity: 1 - out };
};

export const shortcutRainCues = (p: ShortcutRainProps): Cue[] => {
  const plan = shortcutRainPlan(p);
  return [
    { frame: plan[0]!.land, kind: "land", weight: "support", sfx: "click", label: "first keycap lands" },
    { frame: shortcutRainHit(p), kind: "stop", weight: "hero", sfx: "tick", label: "the pile settles" },
  ];
};

export const shortcutRainBox = (p: ShortcutRainProps) => {
  const h = shelfHeight(p);
  return centredBox(p.anchorX, centreY(p.anchorY, p.align, h), p.widthShare * 1080, h);
};

const Keycap: React.FC<{ label: string; cap: number; tone: "light" | "dark" }> = ({ label, cap, tone }) => {
  const light = tone === "light";
  const wide = [...label].length > 1;
  return (
    <div
      style={{
        minWidth: cap,
        height: cap,
        padding: wide ? `0 ${cap * 0.18}px` : 0,
        boxSizing: "border-box",
        borderRadius: cap * 0.2,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: light ? "#f3f2ee" : "#2a2b2f",
        color: light ? "#26272b" : "#f1f1ef",
        boxShadow: light
          ? `inset 0 ${-cap * 0.07}px 0 #cfcdc6, inset 0 ${cap * 0.02}px 0 #ffffff, 0 ${cap * 0.08}px ${cap * 0.18}px rgba(0,0,0,0.3)`
          : `inset 0 ${-cap * 0.07}px 0 #141416, inset 0 ${cap * 0.02}px 0 #45464c, 0 ${cap * 0.08}px ${cap * 0.18}px rgba(0,0,0,0.35)`,
        fontFamily: `${primaryFont}, system-ui, sans-serif`,
        fontWeight: 600,
        fontSize: cap * (wide ? 0.34 : 0.48),
        lineHeight: 1,
        paddingBottom: cap * 0.05,
      }}
    >
      {label}
    </div>
  );
};

export const ShortcutRain: React.FC<ShortcutRainProps> = (p) => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const unit = width / 1080;
  const plan = shortcutRainPlan(p);
  const s = shortcutRainState(frame, p);
  const cap = p.cap * unit;
  return (
    <AbsoluteFill style={{ backgroundColor: p.ground }}>
      <AbsoluteFill style={{ opacity: s.opacity }}>
        {plan.map((combo, i) => {
          const pose = s.combos[i]!;
          if (!pose.shown) return null;
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: combo.x * unit,
                top: (combo.y + pose.dy) * unit,
                transform: `translate(-50%, -50%) rotate(${pose.rotate}deg)`,
                display: "flex",
                gap: cap * 0.1,
              }}
            >
              {combo.keys.map((key, k) => (
                <Keycap key={k} label={key} cap={cap} tone={p.tone} />
              ))}
            </div>
          );
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
