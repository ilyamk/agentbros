import React, { useMemo } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { z } from "zod";
import { mixHex } from "../../../text-modes";
import { splitGraphemes } from "../../../text-split";
import type { Cue } from "../../types";
import { FACE_NAMES, faceStyle } from "../faces";
import { useTextWidths } from "../fit";
import { Stage, resolveInk, useSafeArea } from "../Stage";
import {
  GHOST_FADE,
  caretIndexAt,
  caretOnAt,
  caretSlot,
  chipPulse,
  fitWrap,
  ghostCharState,
  ghostCues,
  ghostPlan,
  wordRanges,
  type GhostPlan,
} from "./ghost-complete-plan";

export const ghostCompleteSchema = z.object({
  /** The line in order: each part is typed, then its suggestion shows and is accepted. Empty `ghost` types only. */
  segments: z
    .array(z.object({ typed: z.string(), ghost: z.string() }))
    .min(1)
    .max(6),
  face: z.enum(FACE_NAMES),
  /** Ink of typed and accepted text; "auto" picks paper-white or near-black for the ground. */
  color: z.string(),
  /** Grey of a suggestion before it is accepted. */
  ghostColor: z.string(),
  /** Caret colour. */
  caretColor: z.string(),
  /** Label of the accept chip beside the caret; "" hides it. */
  acceptLabel: z.string(),
  /** "editor" sets the text in a soft rounded panel; "none" is bare type. */
  frame: z.enum(["editor", "none"]),
  panelColor: z.string(),
  /** Frame of the first keystroke. */
  startFrame: z.number().int().nonnegative(),
  /** Mean frames a character. */
  framesPerChar: z.number().min(0.5).max(6),
  /** Frames the finished line holds (at least 20). */
  holdFrames: z.number().int().min(20).max(240),
  /** Largest type size as a share of the frame's shorter side. */
  size: z.number().min(0.03).max(0.15),
  /** A CSS colour or "transparent" for use over footage. */
  ground: z.string(),
  grain: z.number().min(0).max(0.2),
});

export type GhostCompleteProps = z.infer<typeof ghostCompleteSchema>;

const nbsp = (text: string) => text.replace(/ /g, " ");
const MAX_LINES = 3;
const LEAD_IN = 6;

const planOf = (p: GhostCompleteProps): GhostPlan =>
  ghostPlan(
    p.segments.map((s) => ({ typed: splitGraphemes(s.typed), ghost: splitGraphemes(s.ghost) })),
    p,
  );

/**
 * A line is written with inline suggestions: after each typed part a grey completion appears at once, holds, and is
 * accepted, inking in left to right while the caret jumps to its end beside a small "Tab" chip. For AI writing tools,
 * autocomplete and "it finishes your sentence" moments.
 */
export const GhostComplete: React.FC<GhostCompleteProps> = (p) => {
  const frame = useCurrentFrame();
  const safe = useSafeArea();
  // Display tracking is too tight for a sentence: the grotesk opens up to reading spacing.
  const display = faceStyle(p.face);
  const set = p.face === "grotesk" ? { ...display, letterSpacing: "-0.022em" } : display;
  const upper = set.textTransform === "uppercase";
  const plan = useMemo(() => planOf(p), [p]);
  const glyphs = plan.chars.map((c) => (upper ? c.glyph.toUpperCase() : c.glyph));
  const words = wordRanges(glyphs);
  const run = (text: string) => ({
    text: nbsp(text),
    fontFamily: set.fontFamily,
    fontWeight: set.fontWeight,
    letterSpacing: set.letterSpacing,
    ...(set.fontVariationSettings ? { additionalStyles: { fontVariationSettings: set.fontVariationSettings } } : {}),
  });
  const runs = [
    run("x x"),
    run("xx"),
    run(p.acceptLabel || "x"),
    ...words.map((w) => run(glyphs.slice(w.from, w.to).join(""))),
  ];
  const measured = useTextWidths(runs, 100);
  const ink = resolveInk(p.color, p.ground);
  if (measured === null)
    return (
      <Stage background={p.ground} grain={p.grain}>
        {null}
      </Stage>
    );

  const space100 = (measured[0] ?? 0) - (measured[1] ?? 0);
  const chip100 = p.acceptLabel ? (measured[2] ?? 0) * 0.5 + 60 : 0;
  const editor = p.frame === "editor";
  const cap = Math.min(safe.width + safe.side * 2, safe.height + safe.top + safe.bottom) * p.size;
  const padFor = (size: number) => (editor ? size * 0.9 : 0);
  // The panel's padding and the chip's room both scale with the size, so fit once at the cap and once at the answer.
  let fit = fitWrap(
    words,
    measured.slice(3),
    space100,
    safe.width - padFor(cap) * 2 - (chip100 * cap) / 100,
    cap,
    MAX_LINES,
  );
  fit = fitWrap(
    words,
    measured.slice(3),
    space100,
    safe.width - padFor(fit.size) * 2 - (chip100 * fit.size) / 100,
    cap,
    MAX_LINES,
  );
  const { size, lines } = fit;
  const pad = padFor(size);
  const lineH = size * 1.22;
  const caretAt = caretIndexAt(plan, frame);
  const caret = caretSlot(lines, caretAt);
  const caretShown = caretOnAt(plan, frame, LEAD_IN);
  const panelIn = interpolate(frame, [plan.firstKey - LEAD_IN - 6, plan.firstKey - LEAD_IN], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const chipFor = (segment: number) => {
    const s = plan.segments[segment]!;
    if (!p.acceptLabel || s.ghostAt === null || s.acceptAt === null) return null;
    const show = interpolate(
      frame,
      [s.ghostAt, s.ghostAt + GHOST_FADE, s.acceptAt + 6, s.acceptAt + 11],
      [0, 1, 1, 0],
      {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      },
    );
    if (show <= 0.001) return null;
    const pulse = chipPulse(frame, s.acceptAt);
    const pressed = frame >= s.acceptAt;
    return (
      <span
        style={{
          position: "absolute",
          left: size * 0.22,
          top: lineH / 2,
          transform: `translateY(-50%) scale(${1 + 0.04 * pulse})`,
          transformOrigin: "0% 50%",
          opacity: show,
          fontFamily: set.fontFamily,
          fontWeight: 600,
          fontSize: size * 0.46,
          letterSpacing: "0.01em",
          lineHeight: 1,
          whiteSpace: "nowrap",
          padding: `${size * 0.1}px ${size * 0.16}px`,
          borderRadius: size * 0.12,
          color: pressed ? ink : p.ghostColor,
          background: pressed ? mixHex(p.panelColor, ink, 0.16) : mixHex(p.panelColor, p.ghostColor, 0.14),
          boxShadow: `inset 0 0 0 ${Math.max(1, size * 0.018)}px ${mixHex(p.panelColor, p.ghostColor, pressed ? 0.6 : 0.4)}`,
          textTransform: "none",
        }}
      >
        {p.acceptLabel}
      </span>
    );
  };

  const caretEl = (
    <span
      key="caret"
      style={{ position: "relative", display: "inline-block", width: 0, height: lineH, verticalAlign: "top" }}
    >
      <span
        style={{
          position: "absolute",
          left: -size * 0.03,
          top: lineH * 0.12,
          width: Math.max(2, size * 0.065),
          height: lineH * 0.76,
          borderRadius: size * 0.03,
          background: p.caretColor,
          opacity: caretShown ? 1 : 0,
        }}
      />
    </span>
  );
  // Last suggested character of each segment, where its chip anchors.
  const chipAnchors = new Map<number, number>();
  plan.chars.forEach((c, i) => {
    if (c.ghostAt !== null && c.glyph.trim() !== "") chipAnchors.set(c.segment, i);
  });
  const anchorAt = new Map([...chipAnchors].map(([segment, i]) => [i, segment]));

  const textBlockH = lines.length * lineH;
  return (
    <Stage background={p.ground} grain={p.grain}>
      <AbsoluteFill>
        <div
          style={{
            position: "absolute",
            left: safe.side,
            width: safe.width,
            top: safe.top + safe.height / 2 - textBlockH / 2 - pad,
            padding: pad,
            // The width includes the padding (the fit subtracts it); do not rely on a global reset.
            boxSizing: "border-box",
            borderRadius: editor ? size * 0.45 : 0,
            background: editor ? p.panelColor : undefined,
            boxShadow: editor
              ? `inset 0 0 0 ${Math.max(1, size * 0.016)}px ${mixHex(p.panelColor, "#FFFFFF", 0.07)}, 0 ${size * 0.4}px ${size * 1.2}px rgba(0,0,0,0.28)`
              : undefined,
            opacity: editor ? panelIn : 1,
            transform: editor ? `translateY(${(1 - panelIn) * size * 0.2}px)` : undefined,
          }}
        >
          {lines.map((line, l) => {
            const parts: React.ReactNode[] = [];
            for (let i = line.from; i <= line.to; i++) {
              if (l === caret.line && i - line.from === caret.column) parts.push(caretEl);
              if (i === line.to) break;
              const char = plan.chars[i]!;
              const state = ghostCharState(char, frame);
              const colour = char.typedAt !== null ? ink : mixHex(p.ghostColor, ink, state.ink);
              parts.push(
                <span key={i} style={{ color: colour, opacity: state.visible ? state.opacity : 0 }}>
                  {glyphs[i] === " " ? " " : glyphs[i]}
                </span>,
              );
              const segment = anchorAt.get(i);
              if (segment !== undefined) {
                const chip = chipFor(segment);
                if (chip)
                  parts.push(
                    <span
                      key={`chip-${segment}`}
                      style={{
                        position: "relative",
                        display: "inline-block",
                        width: 0,
                        height: lineH,
                        verticalAlign: "top",
                      }}
                    >
                      {chip}
                    </span>,
                  );
              }
            }
            return (
              <div
                key={l}
                style={{
                  fontFamily: set.fontFamily,
                  fontWeight: set.fontWeight,
                  fontVariationSettings: set.fontVariationSettings,
                  letterSpacing: set.letterSpacing,
                  fontSize: size,
                  lineHeight: `${lineH}px`,
                  height: lineH,
                  whiteSpace: "pre",
                }}
              >
                {parts}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </Stage>
  );
};

export const ghostCompleteDefaults: GhostCompleteProps = {
  segments: [
    { typed: "Write a launch post that ", ghost: "sounds like us," },
    { typed: " not ", ghost: "like a press release." },
  ],
  face: "grotesk",
  color: "#ECEDEF",
  ghostColor: "#5C6370",
  caretColor: "#7AA2FF",
  acceptLabel: "Tab",
  frame: "editor",
  panelColor: "#16181D",
  startFrame: 10,
  framesPerChar: 1.3,
  holdFrames: 36,
  size: 0.085,
  ground: "#0B0C0F",
  grain: 0.03,
};

export const ghostCompleteDuration = (p: GhostCompleteProps): number => planOf(p).end + p.holdFrames;

export const ghostCompleteCues = (p: GhostCompleteProps): Cue[] => ghostCues(planOf(p));
