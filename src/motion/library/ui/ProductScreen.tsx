import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { z } from "zod";
import { CURSOR_MOTION, type CursorMotion } from "../screen/cursor-path";
import { HumanCursor } from "../screen/HumanCursor";
import { DESKTOP_DISPLAYS, desktopLayout, MacDesktop } from "../screen/MacDesktop";
import { gradient, gradientSchema, GROUND, SCREEN, ScreenContent, screenSchema } from "../screen/ScreenContent";
import { ChromeBar, screenPlacement, StageBackground, StageFrame } from "../screen/StageFrame";
import type { Cue } from "../types";

/** A product's screen in a frame or on a Mac desktop, and a pointer that moves over it like a hand. */

const eventSchema = z.object({
  frame: z.number().int().min(0),
  action: z.enum(["hover", "click"]),
  x: z.number(),
  y: z.number(),
  /** The target's box in the screen's pixels: a small target takes the hand longer. */
  box: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  cursor: z.enum(["default", "pointer", "text"]).optional(),
});

/* ui-human-cursor */

export const humanCursorSchema = z.object({
  screen: screenSchema,
  /** Where the pointer must be and when, in the screen's pixels. */
  events: z.array(eventSchema).min(1),
  look: z.enum(["arrow", "outline", "bold", "dot", "touch", "circle", "ring"]),
  motion: z.enum(Object.keys(CURSOR_MOTION) as [CursorMotion, ...CursorMotion[]]),
  size: z.number().min(8).max(120),
  seed: z.number().int(),
  /** "screen" draws the screen under the pointer; "none" leaves the pointer alone over the film's own layer. */
  backdrop: z.enum(["screen", "none"]),
});
export type HumanCursorBlockProps = z.infer<typeof humanCursorSchema>;

export const humanCursorDefaults: HumanCursorBlockProps = {
  screen: { src: null, width: 1920, height: 1080 },
  events: [
    { frame: 40, action: "click", x: 1180, y: 420, box: [700, 380, 520, 80], cursor: "pointer" },
    { frame: 78, action: "hover", x: 820, y: 700, box: [700, 660, 520, 80] },
    { frame: 112, action: "click", x: 1190, y: 780, box: [1150, 750, 80, 60], cursor: "pointer" },
  ],
  look: "arrow",
  motion: "smooth",
  size: 44,
  seed: 1,
  backdrop: "screen",
};

/** Scales the screen to cover the frame, so events keep the screen's own pixels at any output size. */
export const HumanCursorBlock: React.FC<HumanCursorBlockProps> = ({
  screen,
  events,
  look,
  motion,
  size,
  seed,
  backdrop,
}) => {
  const { width, height, fps } = useVideoConfig();
  const scale = Math.max(width / screen.width, height / screen.height);
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          left: (width - screen.width * scale) / 2,
          top: (height - screen.height * scale) / 2,
          width: screen.width,
          height: screen.height,
          transformOrigin: "0 0",
          transform: `scale(${scale})`,
        }}
      >
        {backdrop === "screen" ? <ScreenContent screen={screen} /> : null}
        <HumanCursor
          events={events}
          fps={fps}
          viewport={[screen.width, screen.height]}
          look={look}
          motion={motion}
          size={size}
          seed={seed}
        />
      </div>
    </AbsoluteFill>
  );
};

export const humanCursorCues = (p: HumanCursorBlockProps): Cue[] =>
  p.events
    .filter((e) => e.action === "click")
    .map((e) => ({ frame: e.frame, kind: "click", sfx: "click", weight: "support", label: "pointer click" }));

/* ui-stage-frame */

export const stageFrameSchema = z.object({
  screen: screenSchema,
  /** Generic and unbranded; a named platform's chrome is a replica (docs/real-ui.md). */
  frame: z.enum(["none", "browser", "window", "phone", "tablet", "laptop"]),
  tone: z.enum(["light", "dark"]),
  /** Address or title text in the frame's bar. */
  label: z.string(),
  ground: gradientSchema,
  /** Margin around the frame, as a share of the shorter side. */
  padding: z.number().min(0).max(0.4),
  radius: z.number().min(0).max(80),
  shadow: z.number().min(0).max(1),
});
export type StageFrameBlockProps = z.infer<typeof stageFrameSchema>;

export const stageFrameDefaults: StageFrameBlockProps = {
  screen: SCREEN,
  frame: "browser",
  tone: "light",
  label: "app.example.com",
  ground: GROUND,
  padding: 0.12,
  radius: 12,
  shadow: 0.35,
};

export const StageFrameBlock: React.FC<StageFrameBlockProps> = (p) => {
  const { width, height } = useVideoConfig();
  const viewport: [number, number] = [p.screen.width, p.screen.height];
  return (
    <AbsoluteFill>
      <StageBackground background={gradient(p.ground)} />
      <StageFrame
        look={{
          frame: { kind: p.frame, tone: p.tone },
          radius: p.radius,
          inset: { width: 0, color: "transparent" },
          shadow: { opacity: p.shadow, angle: 90, distance: 0.03, softness: 0.08 },
        }}
        placement={screenPlacement({ width, height }, viewport, { padding: p.padding, frame: p.frame })}
        viewport={viewport}
        label={p.label}
      >
        <ScreenContent screen={p.screen} />
      </StageFrame>
    </AbsoluteFill>
  );
};

/* ui-mac-desktop */

export const macDesktopSchema = z.object({
  screen: screenSchema,
  /** A monitor fills a 16:9 frame; a laptop's taller display is centred, so its menu bar and Dock may be cut off. */
  display: z.enum(["laptop", "monitor"]),
  window: z.enum(["app", "browser"]),
  tone: z.enum(["light", "dark"]),
  appName: z.string().min(1),
  title: z.string(),
  menus: z.array(z.string()).max(9),
  clock: z.string(),
  dock: z.enum(["left", "bottom", "hidden"]),
  /** Dock apps; `icon` is a public/ path, null draws the app's first letter. */
  apps: z
    .array(z.object({ name: z.string().min(1), icon: z.string().min(1).nullable(), running: z.boolean().optional() }))
    .max(24),
  /** A public/ path to a wallpaper; null draws a blue field. */
  wallpaper: z.string().min(1).nullable(),
});
export type MacDesktopBlockProps = z.infer<typeof macDesktopSchema>;

export const macDesktopDefaults: MacDesktopBlockProps = {
  screen: { src: null, width: 1840, height: 1035 },
  display: "monitor",
  window: "app",
  tone: "light",
  appName: "Example",
  title: "Settings",
  menus: ["File", "Edit", "View", "Window", "Help"],
  clock: "Tue 15 Dec 10:30",
  dock: "bottom",
  apps: ["Mail", "Calendar", "Notes", "Example", "Terminal"].map((name) => ({
    name,
    icon: null,
    running: name === "Example",
  })),
  wallpaper: null,
};

/** The whole display, scaled to cover the frame. */
export const MacDesktopBlock: React.FC<MacDesktopBlockProps> = (p) => {
  const { width, height } = useVideoConfig();
  const display = DESKTOP_DISPLAYS[p.display];
  const scale = Math.max(width / display.width, height / display.height);
  const bar = p.window === "browser" ? 46 : 36;
  const window = { kind: p.window, content: p.screen, bar };
  const layout = desktopLayout(display, window, p.dock);
  return (
    <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "#0a1428" }}>
      <div
        style={{
          position: "absolute",
          left: (width - display.width * scale) / 2,
          top: (height - display.height * scale) / 2,
        }}
      >
        <MacDesktop
          display={display}
          scale={scale}
          layout={layout}
          window={{ ...window, title: p.title, tone: p.tone }}
          browserBar={<ChromeBar kind="browser" tone={p.tone} label={p.title} height={bar} />}
          appName={p.appName}
          menus={p.menus}
          clock={p.clock}
          dock={p.dock}
          apps={p.apps}
          wallpaper={p.wallpaper}
        >
          <div style={{ transformOrigin: "0 0", transform: `scale(${layout.fit * scale})` }}>
            <ScreenContent screen={p.screen} />
          </div>
        </MacDesktop>
      </div>
    </AbsoluteFill>
  );
};
