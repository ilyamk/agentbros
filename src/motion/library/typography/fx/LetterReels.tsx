import React, { useMemo } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { z } from "zod";
import { Smear } from "../../../kinetic-type";
import { mixHex } from "../../../text-modes";
import { splitGraphemes } from "../../../text-split";
import type { Cue } from "../../types";
import { FACE_NAMES, faceRun, faceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { ARRIVE, Stage, resolveInk, useSafeArea } from "../Stage";
import {
  REEL_CHARSETS,
  reelCell,
  reelCharset,
  reelCues,
  reelLength,
  reelLockFrames,
  reelPosition,
  reelSpeed,
} from "./letter-reels-plan";

export const letterReelsSchema = z.object({
  text: z.string().min(1).max(24),
  /** What the strips pass through: letters follow the text's script and case (Cyrillic for a Russian word). */
  charset: z.enum(REEL_CHARSETS),
  face: z.enum(FACE_NAMES),
  /** Ink of locked letters; "auto" picks paper-white or near-black for the ground. */
  color: z.string(),
  /** Dimmer ink of spinning letters. */
  spinColor: z.string(),
  /** Draw each slot as a dark rounded cell with a thin highlight, like a counter; false is bare type. */
  window: z.boolean(),
  windowColor: z.string(),
  /** Frame the reels start spinning. */
  startFrame: z.number().int().nonnegative(),
  /** Frames from the start to the first lock. */
  firstLock: z.number().int().min(4).max(90),
  /** Frames between two locks, left to right. */
  lockStagger: z.number().int().min(1).max(12),
  /** Frames a locked letter takes to overshoot and come back. */
  settleFrames: z.number().int().min(1).max(12),
  /** Overshoot past the lock, in em. */
  overshoot: z.number().min(0).max(0.4),
  seed: z.string(),
  /** Line width as a share of the safe width. */
  width: z.number().min(0.3).max(1),
  /** Frames the locked line holds at the end (at least 20). */
  holdFrames: z.number().int().min(20).max(240),
  /** A CSS colour or "transparent" for use over footage. */
  ground: z.string(),
  grain: z.number().min(0).max(0.2),
});

export type LetterReelsProps = z.infer<typeof letterReelsSchema>;

const nbsp = (text: string) => text.replace(/ /g, " ");
/** Strip pitch, in em. */
const PITCH = 1.16;

/**
 * Each letter is a reel of glyphs spinning fast enough to blur, and the reels lock left to right onto the word with a
 * small overshoot, like a counter or a departures board. For a reveal that should feel won: a name, a launch, a result.
 */
export const LetterReels: React.FC<LetterReelsProps> = (p) => {
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  const set = faceStyle(p.face);
  const text = set.textTransform === "uppercase" ? p.text.toUpperCase() : p.text;
  const glyphs = useMemo(() => splitGraphemes(text), [text]);
  const runs = glyphs.map((_, i) => ({ ...faceRun(p.face, ""), text: nbsp(glyphs.slice(0, i + 1).join("")) }));
  const measured = useTextWidths(runs, 100);
  const locks = reelLockFrames(glyphs, p);
  const ink = resolveInk(p.color, p.ground);
  if (measured === null)
    return (
      <Stage background={p.ground} grain={p.grain}>
        {null}
      </Stage>
    );

  const spacingEm = Number.parseFloat(set.letterSpacing) || 0;
  const xs100 = [0, ...measured.slice(0, -1)];
  const adv100 = glyphs.map((_, i) => (measured[i] ?? 0) - (xs100[i] ?? 0));
  const cell100 = Math.max(...adv100, 40) + 16;
  const gap100 = 8;
  const total100 = p.window
    ? glyphs.length * cell100 + (glyphs.length - 1) * gap100
    : (measured.at(-1) ?? 0) - spacingEm * 100;
  const size = Math.min(
    safe.vertical ? safe.height * 0.16 : safe.height * 0.3,
    (safe.width * p.width * 100) / Math.max(total100, 1),
  );
  const k = size / 100;
  const pitch = size * PITCH;
  const slotX = (i: number) => (p.window ? i * (cell100 + gap100) * k : (xs100[i] ?? 0) * k);
  const slotW = (i: number) => (p.window ? cell100 * k : (adv100[i] ?? 0) * k);
  const lineW = total100 * k;
  const appear = interpolate(frame, [p.startFrame, p.startFrame + 3], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const winH = size * 1.34;
  const overshootCells = p.overshoot / PITCH;

  return (
    <Stage background={p.ground} grain={p.grain}>
      <AbsoluteFill>
        <div
          style={{
            position: "absolute",
            left: `calc(50% - ${lineW / 2}px)`,
            top: safe.top + safe.height / 2,
            width: lineW,
            fontFamily: set.fontFamily,
            fontWeight: set.fontWeight,
            fontVariationSettings: set.fontVariationSettings,
            fontSize: size,
            lineHeight: `${pitch}px`,
            whiteSpace: "pre",
          }}
        >
          {glyphs.map((glyph, i) => {
            const lock = locks[i];
            const x = slotX(i);
            const w = slotW(i);
            const box = p.window ? (
              <div
                style={{
                  position: "absolute",
                  left: x,
                  top: -winH / 2,
                  width: w,
                  height: winH,
                  borderRadius: size * 0.14,
                  background: `linear-gradient(180deg, ${mixHex(p.windowColor, "#000000", 0.35)} 0%, ${p.windowColor} 22%, ${p.windowColor} 78%, ${mixHex(p.windowColor, "#000000", 0.35)} 100%)`,
                  boxShadow: `inset 0 ${Math.max(1, size * 0.012)}px 0 rgba(255,255,255,0.10), inset 0 0 0 ${Math.max(1, size * 0.008)}px rgba(255,255,255,0.05)`,
                  opacity: ARRIVE(appear),
                  transform: `scale(${0.94 + 0.06 * ARRIVE(appear)})`,
                }}
              />
            ) : null;
            if (lock === null || lock === undefined) return <React.Fragment key={i}>{box}</React.Fragment>;
            const length = reelLength(p.startFrame, lock);
            const settled = frame >= lock + p.settleFrames;
            const charset = reelCharset(p.charset, glyph);
            const pos = reelPosition(frame, p.startFrame, lock, p.settleFrames, overshootCells);
            const speed = reelSpeed(frame, p.startFrame, lock, p.settleFrames, overshootCells) * pitch;
            const locked = interpolate(frame, [lock - 1, lock + 2], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            });
            const colour =
              /^#[0-9a-f]{6}$/i.test(ink) && /^#[0-9a-f]{6}$/i.test(p.spinColor)
                ? mixHex(p.spinColor, ink, locked)
                : locked > 0.5
                  ? ink
                  : p.spinColor;
            const pad = size * 0.35;
            const clipH = p.window ? winH : pitch * 1.5;
            const base = Math.floor(pos);
            const cells = settled ? [length] : [base - 1, base, base + 1, base + 2];
            const strip = (
              <div style={{ position: "relative", width: w + pad * 2, height: clipH }}>
                {cells.map((cell) => (
                  <div
                    key={cell}
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      top: clipH / 2 - pitch / 2 + (settled ? 0 : (cell - pos) * pitch),
                      height: pitch,
                      textAlign: "center",
                      color: cell === length ? colour : p.spinColor,
                    }}
                  >
                    {reelCell(cell, { target: glyph, length, charset, seed: `${p.seed}-${i}` })}
                  </div>
                ))}
              </div>
            );
            return (
              <React.Fragment key={i}>
                {box}
                <div
                  style={{
                    position: "absolute",
                    left: x - pad,
                    top: -clipH / 2,
                    width: w + pad * 2,
                    height: clipH,
                    opacity: appear,
                    overflow: settled ? "visible" : "hidden",
                    clipPath: settled || !p.window ? undefined : `inset(0 ${pad}px round ${size * 0.14}px)`,
                    maskImage:
                      settled || p.window
                        ? undefined
                        : "linear-gradient(180deg, transparent 0%, #000 26%, #000 74%, transparent 100%)",
                  }}
                >
                  {speed > 0.6 ? (
                    <Smear
                      vy={speed}
                      rows={false}
                      seed={i + 1}
                      options={{ shutter: 0.55, stretchPer100: 0, chromaPer100: 0, maxBlur: size * 0.2 }}
                      style={{ display: "block" }}
                    >
                      {strip}
                    </Smear>
                  ) : (
                    strip
                  )}
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

export const letterReelsDefaults: LetterReelsProps = {
  text: "SHIPPED",
  charset: "letters",
  face: "condensed",
  color: "#F7F4EC",
  spinColor: "#6E7380",
  window: true,
  windowColor: "#1D2027",
  startFrame: 6,
  firstLock: 18,
  lockStagger: 3,
  settleFrames: 5,
  overshoot: 0.12,
  seed: "reels",
  width: 0.92,
  holdFrames: 36,
  ground: "#0B0C0F",
  grain: 0.04,
};

export const letterReelsLocks = (p: LetterReelsProps): (number | null)[] => {
  const set = faceStyle(p.face);
  return reelLockFrames(splitGraphemes(set.textTransform === "uppercase" ? p.text.toUpperCase() : p.text), p);
};

export const letterReelsDuration = (p: LetterReelsProps): number => {
  const last = Math.max(p.startFrame + p.firstLock, ...letterReelsLocks(p).filter((f): f is number => f !== null));
  return Math.ceil(last) + p.settleFrames + p.holdFrames;
};

export const letterReelsCues = (p: LetterReelsProps): Cue[] => reelCues(letterReelsLocks(p));
