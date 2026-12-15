import { Video } from "@remotion/media";
import React from "react";
import { AbsoluteFill, Freeze, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import type { Cue } from "../types";
import { SettingsList, type SettingsListProps } from "../ui/SettingsList";
import { CURSOR_MOTION, type CursorMotion } from "./cursor-path";
import { DeviceScene, ProjectedScreen } from "./Device3D";
import { DEVICE_MOTIONS, deviceSpec, screenQuad, shotState } from "./device-shot";
import { HumanCursor } from "./HumanCursor";
import { DESKTOP_DISPLAYS, desktopLayout, MacDesktop } from "./MacDesktop";
import { ChromeBar, screenPlacement, StageBackground, StageFrame, type StageBackgroundSpec } from "./StageFrame";

/**
 * Library blocks over the screen primitives of this folder: a product's screen in a frame, on a Mac desktop or on a
 * modelled device, and a pointer that moves like a hand. In a film `src` is a real capture or recording of the product
 * (docs/real-ui.md); with no `src` a stand-in settings screen shows, for previews only.
 */

const screenSchema = z.object({
  /** A public/ path to an image or a video of the real screen; null draws the preview stand-in. */
  src: z.string().min(1).nullable(),
  /** The screen's own size in CSS pixels. */
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});
type Screen = z.infer<typeof screenSchema>;

const STAND_IN: SettingsListProps = {
  tone: "light",
  accent: "#2F80ED",
  title: "Settings",
  sections: [
    {
      header: "Account",
      rows: [
        { icon: "users", title: "Profile", control: "chevron" },
        { icon: "lock", title: "Privacy", control: "chevron" },
        { icon: "bell", title: "Notifications", control: "toggle", on: true },
      ],
    },
    {
      header: "General",
      rows: [
        { icon: "home", title: "Language", value: "English", control: "chevron" },
        { icon: "calendar", title: "Week starts on", value: "Monday", control: "chevron" },
        { icon: "shield", title: "Two-step sign-in", control: "toggle", on: false },
      ],
    },
  ],
  start: 0,
  step: 0,
  flips: [],
};

const isVideo = (src: string) => /\.(mp4|webm|mov)$/i.test(src);

/** The stand-in lays itself out for the whole composition, so it is fitted to the screen from that size. */
const StandIn: React.FC<{ screen: Screen }> = ({ screen }) => {
  const { width, height } = useVideoConfig();
  const scale = Math.min(screen.width / width, screen.height / height);
  return (
    <AbsoluteFill style={{ backgroundColor: "#eef1f3" }}>
      <div
        style={{
          position: "absolute",
          left: (screen.width - width * scale) / 2,
          top: (screen.height - height * scale) / 2,
          width,
          height,
          transformOrigin: "0 0",
          transform: `scale(${scale})`,
        }}
      >
        <Freeze frame={90}>
          <SettingsList {...STAND_IN} />
        </Freeze>
      </div>
    </AbsoluteFill>
  );
};

const ScreenContent: React.FC<{ screen: Screen }> = ({ screen }) => {
  const fill: React.CSSProperties = { width: "100%", height: "100%", objectFit: "cover" };
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: screen.width, height: screen.height }}>
      {screen.src === null ? (
        <StandIn screen={screen} />
      ) : isVideo(screen.src) ? (
        <Video src={staticFile(screen.src)} muted style={fill} />
      ) : (
        <Img src={staticFile(screen.src)} style={fill} />
      )}
    </div>
  );
};

const gradientSchema = z.object({
  colors: z.array(z.string().min(1)).min(2).max(6),
  angle: z.number().min(0).max(360),
});
const gradient = (ground: z.infer<typeof gradientSchema>): StageBackgroundSpec => ({
  kind: "gradient",
  ...ground,
  shape: "linear",
  blur: 0,
});
const GROUND = { colors: ["#dfe7f5", "#b9c8e6", "#8fa6d6"], angle: 135 };
const SCREEN: Screen = { src: null, width: 1280, height: 720 };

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

/* device-screen-stage */

export const deviceScreenSchema = z.object({
  screen: screenSchema,
  device: z.enum(["phone", "tablet", "laptop", "monitor", "window"]),
  finish: z.enum(["silver", "graphite", "midnight", "white", "sand"]),
  ground: gradientSchema,
  motion: z.enum(DEVICE_MOTIONS),
  yaw: z.number().min(-60).max(60),
  pitch: z.number().min(-30).max(45),
  fov: z.number().min(10).max(70),
  fill: z.number().min(0.3).max(1.2),
  introSec: z.number().min(0.3).max(6),
  intensity: z.number().min(0).max(2),
  /** The screen's light on the scene around it. */
  glow: z.number().min(0).max(1),
});
export type DeviceScreenProps = z.infer<typeof deviceScreenSchema>;

export const deviceScreenDefaults: DeviceScreenProps = {
  screen: SCREEN,
  device: "laptop",
  finish: "silver",
  ground: GROUND,
  motion: "orbit",
  yaw: -18,
  pitch: 12,
  fov: 28,
  fill: 0.74,
  introSec: 1.6,
  intensity: 1,
  glow: 0.2,
};

export const DeviceScreenBlock: React.FC<DeviceScreenProps> = (p) => {
  const frame = useCurrentFrame();
  const { width, height, fps, durationInFrames } = useVideoConfig();
  const spec = deviceSpec(p.device, p.screen.height / p.screen.width);
  const { motion, yaw, pitch, fov, fill, introSec, intensity } = p;
  const state = shotState(frame, {
    fps,
    durationInFrames,
    shot: { motion, yaw, pitch, fov, fill, introSec, intensity, roll: 0, follow: 0 },
    spec,
    aspect: width / height,
  });
  return (
    <AbsoluteFill>
      <StageBackground background={gradient(p.ground)} />
      <DeviceScene
        spec={spec}
        state={state}
        finish={p.finish}
        tone="light"
        glow={p.glow}
        width={width}
        height={height}
      />
      <ProjectedScreen
        quad={screenQuad(state, spec, { width, height })}
        width={p.screen.width}
        height={p.screen.height}
        radius={(spec.screen.radius / spec.screen.w) * p.screen.width}
      >
        <ScreenContent screen={p.screen} />
      </ProjectedScreen>
    </AbsoluteFill>
  );
};
