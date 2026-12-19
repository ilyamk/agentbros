/**
 * A macOS desktop on a device's display, so a product shows in a window as it would on a real Mac: wallpaper, the
 * menu bar (Apple menu, the app's bold name and menus, a few status items and the clock) and the Dock, with the
 * product in an app or browser window at its own size. Built from a dated reference of macOS 27.2 (December 2026):
 * a transparent menu bar of white type over the wallpaper, a floating glass Dock, large window corners. It shows
 * generic status items only; Dock icons are whatever the render extracted from the installed apps (never tracked).
 *
 * Geometry is in display points; `scale` turns points into layer pixels. Pure: nothing animates here; the region
 * camera moves the whole desktop.
 */
import React from "react";
import { Img, staticFile } from "remotion";

export type DesktopDisplay = { width: number; height: number };

/** Display sizes in points: a 16-inch laptop's default scaling, and a 27-inch monitor at 1440p. */
export const DESKTOP_DISPLAYS: Record<"laptop" | "monitor", DesktopDisplay> = {
  laptop: { width: 1728, height: 1117 },
  monitor: { width: 2560, height: 1440 },
};

export const MENU_BAR = 33;
const DOCK_THICK = 46;
const DOCK_ICON = 30;
const DOCK_STEP = 35;
const DOCK_GAP = 8;

/** The Dock's box on the display, in points. */
export const dockBox = (side: "left" | "bottom", display: DesktopDisplay, count: number) => {
  const length = count * DOCK_STEP + (DOCK_THICK - DOCK_ICON);
  return side === "left"
    ? { left: DOCK_GAP, top: MENU_BAR + (display.height - MENU_BAR - length) / 2, width: DOCK_THICK, height: length }
    : {
        left: (display.width - length) / 2,
        top: display.height - DOCK_GAP - DOCK_THICK,
        width: length,
        height: DOCK_THICK,
      };
};

/** The box of the Dock's icon at `index`, in display points (x, y, width, height). */
export const dockIconBox = (
  side: "left" | "bottom",
  display: DesktopDisplay,
  count: number,
  index: number,
): [number, number, number, number] => {
  const box = dockBox(side, display, count);
  const pad = (DOCK_THICK - DOCK_ICON) / 2;
  const at = pad + index * DOCK_STEP;
  return side === "left"
    ? [box.left + pad, box.top + at, DOCK_ICON, DOCK_ICON]
    : [box.left + at, box.top + pad, DOCK_ICON, DOCK_ICON];
};

export type DesktopWindow = {
  /** `none`: the product draws its own window chrome; the desktop adds only the corners and the shadow. */
  kind: "app" | "browser" | "none";
  /** The product's own size in points (the capture viewport) and the title bar above it. */
  content: { width: number; height: number };
  bar: number;
};

export type DesktopLayout = {
  /** The window's frame (title bar included) and the content rectangle, in points. */
  frame: { x: number; y: number; width: number; height: number };
  content: { x: number; y: number; width: number; height: number };
  /** Points of the display per point of the product: below 1 when the window had to shrink to fit. */
  fit: number;
};

/**
 * Places the product's window: centred in the space the menu bar and Dock leave, at its own size, shrunk only when it
 * does not fit (with a margin, as a person leaves one).
 */
export const desktopLayout = (
  display: DesktopDisplay,
  window: DesktopWindow,
  dock: "left" | "bottom" | "hidden",
): DesktopLayout => {
  const left = dock === "left" ? DOCK_GAP + DOCK_THICK : 0;
  const bottom = dock === "bottom" ? DOCK_GAP + DOCK_THICK : 0;
  const room = { width: display.width - left - 48, height: display.height - MENU_BAR - bottom - 40 };
  const fit = Math.min(1, room.width / window.content.width, room.height / (window.content.height + window.bar));
  const width = window.content.width * fit;
  const height = window.content.height * fit + window.bar;
  const x = left + (display.width - left - width) / 2;
  const y = MENU_BAR + (display.height - MENU_BAR - bottom - height) / 2;
  return {
    frame: { x, y, width, height },
    content: { x, y: y + window.bar, width, height: window.content.height * fit },
    fit,
  };
};

const ink = "rgba(255,255,255,0.96)";
const textShadow = "0 0.5px 1.5px rgba(0,0,0,0.35)";

const StatusIcon: React.FC<{ kind: "wifi" | "battery" | "search" | "control"; size: number }> = ({ kind, size }) => {
  const stroke = { fill: "none", stroke: ink, strokeWidth: 1.6, strokeLinecap: "round" as const };
  return (
    <svg
      width={size * (kind === "battery" ? 1.6 : 1)}
      height={size}
      viewBox={kind === "battery" ? "0 0 26 16" : "0 0 16 16"}
    >
      {kind === "wifi" ? (
        <>
          <path d="M1.5 6.2a9.5 9.5 0 0 1 13 0" {...stroke} />
          <path d="M4 8.9a6 6 0 0 1 8 0" {...stroke} />
          <path d="M6.4 11.5a2.6 2.6 0 0 1 3.2 0" {...stroke} />
          <circle cx="8" cy="13.6" r="1" fill={ink} />
        </>
      ) : kind === "battery" ? (
        <>
          <rect
            x="1"
            y="3"
            width="21"
            height="10"
            rx="3"
            fill="none"
            stroke={ink}
            strokeOpacity="0.55"
            strokeWidth="1.2"
          />
          <rect x="2.8" y="4.8" width="14" height="6.4" rx="1.6" fill={ink} />
          <path d="M23.6 6.4v3.2" stroke={ink} strokeOpacity="0.55" strokeWidth="1.6" strokeLinecap="round" />
        </>
      ) : kind === "search" ? (
        <>
          <circle cx="6.8" cy="6.8" r="4.6" {...stroke} />
          <path d="M10.3 10.3 14.2 14.2" {...stroke} />
        </>
      ) : (
        <>
          <rect x="1.2" y="2.4" width="13.6" height="5" rx="2.5" {...stroke} strokeWidth={1.3} />
          <circle cx="12.3" cy="4.9" r="1.4" fill={ink} />
          <rect x="1.2" y="8.8" width="13.6" height="5" rx="2.5" {...stroke} strokeWidth={1.3} />
          <circle cx="3.7" cy="11.3" r="1.4" fill={ink} />
        </>
      )}
    </svg>
  );
};

export const MenuBar: React.FC<{ width: number; appName: string; menus: string[]; clock: string }> = ({
  width,
  appName,
  menus,
  clock,
}) => (
  <div
    style={{
      position: "absolute",
      left: 0,
      top: 0,
      width,
      height: MENU_BAR,
      display: "flex",
      alignItems: "center",
      padding: "0 18px 0 22px",
      boxSizing: "border-box",
      fontFamily: '-apple-system, "SF Pro Text", "Helvetica Neue", sans-serif',
      fontSize: 13.5,
      color: ink,
      textShadow,
      background: "linear-gradient(rgba(0,0,0,0.16), rgba(0,0,0,0))",
    }}
  >
    <span style={{ fontSize: 16, marginRight: 22, lineHeight: 1 }}>{""}</span>
    <span style={{ fontWeight: 700, marginRight: 22 }}>{appName}</span>
    {menus.map((menu) => (
      <span key={menu} style={{ marginRight: 21 }}>
        {menu}
      </span>
    ))}
    <span style={{ flex: 1 }} />
    <span style={{ display: "flex", alignItems: "center", gap: 19 }}>
      <StatusIcon kind="battery" size={13} />
      <StatusIcon kind="wifi" size={15} />
      <StatusIcon kind="search" size={14} />
      <StatusIcon kind="control" size={15} />
      <span style={{ marginLeft: 2, fontVariantNumeric: "tabular-nums" }}>{clock}</span>
    </span>
  </div>
);

export type DockApp = { name: string; icon: string | null; running?: boolean };

export const Dock: React.FC<{ side: "left" | "bottom"; display: DesktopDisplay; apps: DockApp[] }> = ({
  side,
  display,
  apps,
}) => {
  const vertical = side === "left";
  const box = dockBox(side, display, apps.length);
  const pad = (DOCK_THICK - DOCK_ICON) / 2;
  return (
    <div
      style={{
        position: "absolute",
        ...box,
        borderRadius: 16,
        background: "linear-gradient(135deg, rgba(255,255,255,0.26), rgba(255,255,255,0.12))",
        backdropFilter: "blur(24px) saturate(1.6)",
        boxShadow: "inset 0 0 0 0.75px rgba(255,255,255,0.42), 0 8px 30px rgba(0,0,0,0.28)",
      }}
    >
      {apps.map((app, i) => {
        const at = pad + i * DOCK_STEP;
        const left = vertical ? pad : at;
        const top = vertical ? at : pad;
        return (
          <React.Fragment key={`${app.name}-${i}`}>
            {app.icon ? (
              <Img
                src={staticFile(app.icon)}
                style={{ position: "absolute", left, top, width: DOCK_ICON, height: DOCK_ICON }}
              />
            ) : (
              <div
                style={{
                  position: "absolute",
                  left,
                  top,
                  width: DOCK_ICON,
                  height: DOCK_ICON,
                  borderRadius: DOCK_ICON * 0.24,
                  background: "linear-gradient(160deg, #f4f5f8, #c9ccd4)",
                  color: "#3a3d46",
                  fontFamily: "-apple-system, sans-serif",
                  fontSize: 14,
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {app.name.slice(0, 1)}
              </div>
            )}
            {app.running ? (
              <div
                style={{
                  position: "absolute",
                  left: vertical ? 2.5 : left + DOCK_ICON / 2 - 1.5,
                  top: vertical ? top + DOCK_ICON / 2 - 1.5 : DOCK_THICK - 4.5,
                  width: 3,
                  height: 3,
                  borderRadius: 2,
                  background: "rgba(255,255,255,0.85)",
                }}
              />
            ) : null}
          </React.Fragment>
        );
      })}
    </div>
  );
};

export const TitleBar: React.FC<{ width: number; height: number; title: string; tone: "light" | "dark" }> = ({
  width,
  height,
  title,
  tone,
}) => {
  const dark = tone === "dark";
  const lights = ["#ff5f57", "#febc2e", "#28c840"];
  const d = 12;
  return (
    <div
      style={{
        position: "relative",
        width,
        height,
        background: dark ? "#2a2b30" : "#f3f3f5",
        borderBottom: `0.5px solid ${dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.09)"}`,
        boxSizing: "border-box",
        fontFamily: '-apple-system, "SF Pro Text", sans-serif',
      }}
    >
      {lights.map((color, i) => (
        <div
          key={color}
          style={{
            position: "absolute",
            left: 16 + i * (d + 8),
            top: (height - d) / 2,
            width: d,
            height: d,
            borderRadius: d,
            background: color,
            boxShadow: "inset 0 0 0 0.5px rgba(0,0,0,0.18)",
          }}
        />
      ))}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 13,
          fontWeight: 600,
          color: dark ? "rgba(255,255,255,0.82)" : "rgba(0,0,0,0.78)",
        }}
      >
        {title}
      </div>
    </div>
  );
};

/** The wallpaper fallback when the style names no image: a deep blue field with a cool light. */
export const WALLPAPER = "radial-gradient(120% 90% at 78% 18%, #a9c3e6 0%, #4f77ad 28%, #1d3561 58%, #0a1428 100%)";

export const MacDesktop: React.FC<{
  display: DesktopDisplay;
  /** Layer pixels per point. */
  scale: number;
  layout: DesktopLayout;
  window: DesktopWindow & { title: string; tone: "light" | "dark"; bar: number };
  /** The browser window's bar, drawn by the caller's ChromeBar; the app window's title bar is drawn here. */
  browserBar?: React.ReactNode;
  appName: string;
  menus: string[];
  clock: string;
  dock: "left" | "bottom" | "hidden";
  apps: DockApp[];
  wallpaper: string | null;
  /** The product, laid out in layer pixels inside the content rectangle. */
  children: React.ReactNode;
}> = ({ display, scale, layout, window, browserBar, appName, menus, clock, dock, apps, wallpaper, children }) => {
  const { frame, content } = layout;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: display.width,
        height: display.height,
        transformOrigin: "0 0",
        transform: `scale(${scale})`,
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
      <div
        style={{
          position: "absolute",
          left: frame.x,
          top: frame.y,
          width: frame.width,
          height: frame.height,
          borderRadius: 14,
          overflow: "hidden",
          boxShadow:
            "0 0 0 0.5px rgba(0,0,0,0.28), 0 1px 0 0.5px rgba(255,255,255,0.12) inset, 0 28px 70px rgba(0,0,0,0.42), 0 8px 22px rgba(0,0,0,0.22)",
          background: window.tone === "dark" ? "#1c1d21" : "#ffffff",
        }}
      >
        {window.kind === "none" ? null : window.kind === "app" ? (
          <TitleBar width={frame.width} height={window.bar} title={window.title} tone={window.tone} />
        ) : (
          <div style={{ width: frame.width, height: window.bar }}>{browserBar}</div>
        )}
      </div>
      {/* The product sits outside the scaled points: the caller draws it in layer pixels at the content rectangle. */}
      <MenuBar width={display.width} appName={appName} menus={menus} clock={clock} />
      {dock === "hidden" ? null : <Dock side={dock} display={display} apps={apps} />}
      <div
        style={{
          position: "absolute",
          left: content.x,
          top: content.y,
          width: content.width,
          height: content.height,
          overflow: "hidden",
          borderRadius: window.kind === "none" ? 14 : 0,
          borderBottomLeftRadius: 14,
          borderBottomRightRadius: 14,
        }}
      >
        <div
          style={{ position: "absolute", left: 0, top: 0, transformOrigin: "0 0", transform: `scale(${1 / scale})` }}
        >
          {children}
        </div>
      </div>
    </div>
  );
};
