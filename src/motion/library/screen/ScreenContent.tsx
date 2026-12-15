import { Video } from "@remotion/media";
import React from "react";
import { AbsoluteFill, Freeze, Img, staticFile, useVideoConfig } from "remotion";
import { z } from "zod";
import { SettingsList, type SettingsListProps } from "../ui/SettingsList";
import type { StageBackgroundSpec } from "./StageFrame";

/**
 * What the screen blocks share (`ui/ProductScreen.tsx`, `three/DeviceScreenStage.tsx`): the product's screen and the
 * ground behind it. In a film `src` is a real capture or recording of the product (docs/real-ui.md); with no `src` a
 * stand-in settings screen shows, for previews only.
 */

export const screenSchema = z.object({
  /** A public/ path to an image or a video of the real screen; null draws the preview stand-in. */
  src: z.string().min(1).nullable(),
  /** The screen's own size in CSS pixels. */
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});
export type Screen = z.infer<typeof screenSchema>;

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

export const ScreenContent: React.FC<{ screen: Screen }> = ({ screen }) => {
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

export const gradientSchema = z.object({
  colors: z.array(z.string().min(1)).min(2).max(6),
  angle: z.number().min(0).max(360),
});
export const gradient = (ground: z.infer<typeof gradientSchema>): StageBackgroundSpec => ({
  kind: "gradient",
  ...ground,
  shape: "linear",
  blur: 0,
});
export const GROUND = { colors: ["#dfe7f5", "#b9c8e6", "#8fa6d6"], angle: 135 };
export const SCREEN: Screen = { src: null, width: 1280, height: 720 };
