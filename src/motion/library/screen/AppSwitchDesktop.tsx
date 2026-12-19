/**
 * A Mac desktop with several apps (a multi-app walkthrough chapter): the wallpaper, every app window opened so far
 * (each playing its own capture, frozen on its last frame once its segment is over), the menu bar of the app in front
 * and the Dock with running dots. Drawn in desktop points; the caller scales it onto the stage and draws the pointer,
 * click rings and marks over it in the same points (`children`). Every value is a function of the frame
 * (app-switch.ts).
 */
import { Video } from "@remotion/media";
import React from "react";
import { Freeze, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { windowsAt, runningDock, dockIndex, type AppSegment, type AppWindow } from "./app-switch";
import { Dock, MenuBar, TitleBar, WALLPAPER, dockIconBox, type DesktopDisplay, type DockApp } from "./MacDesktop";
import { ChromeBar } from "./StageFrame";

export const AppSwitchDesktop: React.FC<{
  display: DesktopDisplay;
  segments: readonly AppSegment[];
  windows: readonly AppWindow[];
  tone: "light" | "dark";
  clock: string;
  dock: "left" | "bottom" | "hidden";
  apps: readonly DockApp[];
  wallpaper: string | null;
  /** Frames this layer runs ahead of its sequence (a loupe's copy of the desktop). */
  offset?: number;
  children?: React.ReactNode;
}> = ({ display, segments, windows, tone, clock, dock, apps, wallpaper, offset = 0, children }) => {
  const frame = useCurrentFrame() + offset;
  const { fps } = useVideoConfig();
  const states = windowsAt(frame, segments, fps);
  const front = segments[states.find((s) => s.active)?.index ?? 0]!;
  const dockApps = runningDock(apps, segments, frame);
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: display.width,
        height: display.height,
        overflow: "hidden",
        background: WALLPAPER,
      }}
    >
      {wallpaper ? (
        <Img
          src={staticFile(wallpaper)}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : null}
      {states.map((state) => {
        const segment = segments[state.index]!;
        const w = windows[state.index]!;
        const { frame: box, content, fit, bar } = w;
        // A window opened from the Dock zooms out of its icon; one raised without a click grows from its centre.
        const icon = dock === "hidden" ? -1 : dockIndex(dockApps, segment.dock || segment.appName);
        const origin =
          segment.enter === "dock" && icon >= 0 && dock !== "hidden"
            ? (() => {
                const [ix, iy, iw, ih] = dockIconBox(dock, display, dockApps.length, icon);
                return `${ix + iw / 2 - box.x}px ${iy + ih / 2 - box.y}px`;
              })()
            : "50% 50%";
        const from = segment.enter === "dock" && icon >= 0 ? 0.18 : 0.94;
        const scale = from + (1 - from) * state.open;
        const deep = state.active ? 1 : 0.55;
        return (
          <div
            key={segment.id}
            style={{
              position: "absolute",
              left: box.x,
              top: box.y,
              width: box.width,
              height: box.height,
              borderRadius: 14,
              overflow: "hidden",
              opacity: Math.min(1, state.open * 1.6),
              transform: `scale(${scale})`,
              transformOrigin: origin,
              boxShadow: `0 0 0 0.5px rgba(0,0,0,0.28), 0 1px 0 0.5px rgba(255,255,255,0.12) inset, 0 ${28 * deep}px ${70 * deep}px rgba(0,0,0,${0.42 * deep}), 0 ${8 * deep}px ${22 * deep}px rgba(0,0,0,0.22)`,
              background: tone === "dark" ? "#1c1d21" : "#ffffff",
            }}
          >
            {segment.window === "app" ? (
              <TitleBar width={box.width} height={bar} title={segment.appName} tone={tone} />
            ) : segment.window === "browser" ? (
              <div style={{ width: box.width, height: bar }}>
                <ChromeBar kind="browser" tone={tone} label={segment.address} height={bar} />
              </div>
            ) : null}
            <div
              style={{
                position: "absolute",
                left: content.x - box.x,
                top: content.y - box.y,
                width: content.width,
                height: content.height,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  width: segment.viewport[0],
                  height: segment.viewport[1],
                  transformOrigin: "0 0",
                  transform: `scale(${fit})`,
                }}
              >
                <Freeze frame={state.local}>
                  <Video
                    src={staticFile(segment.capture)}
                    muted
                    style={{ width: segment.viewport[0], height: segment.viewport[1] }}
                  />
                </Freeze>
              </div>
            </div>
          </div>
        );
      })}
      <MenuBar width={display.width} appName={front.appName} menus={front.menus} clock={clock} />
      {dock === "hidden" ? null : <Dock side={dock} display={display} apps={dockApps} />}
      {children}
    </div>
  );
};
