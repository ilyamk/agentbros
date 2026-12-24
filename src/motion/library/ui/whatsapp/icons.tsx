import React from "react";
import { random } from "remotion";
import { siWhatsapp } from "simple-icons";
import { abs } from "../macos/kit";

/** Line icons of the `whatsapp-mac` replica, drawn for this library on a 24 pt grid after the dated reference. */

export type WaIcon =
  | "chats"
  | "updates"
  | "communities"
  | "calls"
  | "starred"
  | "search"
  | "plus"
  | "video"
  | "emoji"
  | "mic"
  | "send"
  | "lock"
  | "group";

const P: Record<WaIcon, React.ReactNode> = {
  chats: (
    <>
      <path d="M9.4 5C5.4 5 2.4 7.6 2.4 11c0 1.6.7 3 1.8 4.1L3.5 18l3.3-1c.8.3 1.7.4 2.6.4 4 0 7-2.8 7-6.3S13.4 5 9.4 5z" />
      <path d="M15.2 5.3c3.7.2 6.4 2.7 6.4 5.9 0 1.5-.6 2.9-1.7 3.9l.7 2.8-3.1-1c-1 .3-2.3.4-3.5.200" />
    </>
  ),
  updates: (
    <>
      <circle cx="12" cy="12" r="5" />
      <path d="M9.2 3.5a9 9 0 0 1 5.6 0M18 5.3a9 9 0 0 1 2.8 4.6M20.9 13.6a9 9 0 0 1-2.5 4.8M15.3 20.4a9 9 0 0 1-11.6-5M3 11.5A9 9 0 0 1 6 5.3" />
    </>
  ),
  communities: (
    <>
      <circle cx="12" cy="8.5" r="3" />
      <path d="M6.8 18.5v-1.2c0-2.2 2.3-3.6 5.2-3.6s5.2 1.4 5.2 3.6v1.2z" />
      <circle cx="5" cy="9.8" r="2" />
      <circle cx="19" cy="9.8" r="2" />
      <path d="M4.6 17.5H1.2v-.9c0-1.6 1.5-2.7 3.7-2.7M19.4 17.5h3.4v-.9c0-1.6-1.5-2.7-3.7-2.7" />
    </>
  ),
  calls: (
    <path d="M7.3 3.8l2.6 4.5-1.7 2c1 2.2 2.9 4.2 5.3 5.5l2.2-1.7 4.5 2.7c-.4 2.2-2 3.6-4.2 3.5C9.9 19.9 4.2 14 3.9 7.8c0-2.1 1.3-3.7 3.4-4z" />
  ),
  starred: <path d="M12 3.4l2.7 5.7 6.2.8-4.6 4.3 1.2 6.2L12 17.3l-5.5 3.1 1.2-6.2-4.6-4.3 6.2-.8z" />,
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.3 15.3l5.2 5.2" />
    </>
  ),
  plus: <path d="M12 3.5v17M3.5 12h17" />,
  video: (
    <>
      <rect x="1.8" y="5.5" width="14.4" height="13" rx="3" />
      <path d="M16.2 10.8l4.6-3.4c.6-.4 1.2-.1 1.2.6v8c0 .7-.6 1-1.2.6l-4.6-3.4" />
    </>
  ),
  emoji: (
    <>
      <circle cx="12" cy="12" r="9.2" />
      <path d="M7.5 14h9a4.5 4.5 0 0 1-9 0z" />
      <path d="M9 9.3v.5M15 9.3v.5" strokeWidth={2.6} />
    </>
  ),
  mic: (
    <>
      <rect x="8.8" y="2.8" width="6.4" height="11.4" rx="3.2" fill="currentColor" />
      <path d="M5.6 11.3c0 3.6 2.8 6 6.4 6s6.4-2.4 6.4-6M12 17.3v3.8" />
    </>
  ),
  send: <path d="M4 4.5l17 7.5-17 7.5 2.2-7.5zM6.2 12H14" fill="currentColor" stroke="none" />,
  lock: (
    <>
      <rect x="4.5" y="10" width="15" height="11" rx="2.5" fill="currentColor" stroke="none" />
      <path d="M8 10V7.5a4 4 0 0 1 8 0V10" strokeWidth={2.4} />
    </>
  ),
  group: (
    <g fill="currentColor" stroke="none">
      <circle cx="12" cy="8.8" r="3.2" />
      <path d="M6 18.3c0-3.3 2.5-5 6-5s6 1.7 6 5z" />
      <circle cx="4.8" cy="10.2" r="2.2" />
      <circle cx="19.2" cy="10.2" r="2.2" />
      <path d="M.8 17.2c0-2.5 1.5-3.7 4-3.7.4 0 .8 0 1.1.1-1.2 1-1.8 2.2-1.9 3.6zM23.2 17.2c0-2.5-1.5-3.7-4-3.7-.4 0-.8 0-1.1.1 1.2 1 1.8 2.2 1.9 3.6z" />
    </g>
  ),
};

export const Glyph: React.FC<{
  name: WaIcon;
  cx: number;
  cy: number;
  size: number;
  color: string;
  weight?: number;
}> = ({ name, cx, cy, size, color, weight = 1.5 }) => (
  <svg
    viewBox="0 0 24 24"
    style={{ ...abs(cx - size / 2, cy - size / 2, size, size), color, overflow: "visible" }}
    fill="none"
    stroke="currentColor"
    strokeWidth={weight}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {P[name]}
  </svg>
);

export const Dots: React.FC<{ cx: number; cy: number; color: string; gap?: number; r?: number }> = ({
  cx,
  cy,
  color,
  gap = 6,
  r = 1.7,
}) => (
  <>
    {[-1, 0, 1].map((i) => (
      <div key={i} style={{ ...abs(cx + i * gap - r, cy - r, 2 * r, 2 * r), borderRadius: "50%", background: color }} />
    ))}
  </>
);

/** Sent (two grey ticks) or read (two blue ticks), 16 x 10 pt, its left edge at `x`. */
export const Ticks: React.FC<{ x: number; cy: number; read: boolean }> = ({ x, cy, read }) => (
  <svg
    viewBox="0 0 16 10"
    style={{ ...abs(x, cy - 5, 16, 10), overflow: "visible" }}
    fill="none"
    stroke={read ? "#5EAEEF" : "#8E9490"}
    strokeWidth={1.45}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M1 5.6l3 3.2L10.6 1.2M7.2 7.9l.9.9L14.8 1.2" />
  </svg>
);

/** The empty pane's mark: WhatsApp's logo (Simple Icons, CC0). */
export const EmptyMark: React.FC<{ cx: number; cy: number; size: number; color: string }> = ({
  cx,
  cy,
  size,
  color,
}) => (
  <svg viewBox="0 0 24 24" style={abs(cx - size / 2, cy - size / 2, size, size)}>
    <path d={siWhatsapp.path} fill={color} />
  </svg>
);

/** Doodles of the chat wallpaper: this library's own line drawings, in the reference's density and tone. */
const DOODLES: string[] = [
  "M2 18h20M4 18l6-10 4 6 2-3 5 7M16 5a2 2 0 1 0 .1 0",
  "M4 20V11l8-6 8 6v9zM10 20v-6h4v6",
  "M12 21s-8-5-8-11a4.4 4.4 0 0 1 8-2.5A4.4 4.4 0 0 1 20 10c0 6-8 11-8 11z",
  "M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M8.5 9.5v.6M15.5 9.5v.6M8 14.5c2 2.6 6 2.6 8 0",
  "M5 6h14v14H5zM5 10h14M9 3.5V7M15 3.5V7M8.5 14h2M13.5 14h2",
  "M5 8h11v7a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h2a2.5 2.5 0 0 1 0 5h-2M8 5V3M12 5V3",
  "M3 20L21 4l-5 17-4-7zM12 14l9-10",
  "M12 3l2.6 6 6.4.600-4.8 4.3L17.6 20 12 16.7 6.4 20l1.4-6.1L3 9.6 9.4 9z",
  "M6 21V9l6-5 6 5v12M9 13h6M9 17h6",
  "M7 20c-3-4-3-9 0-12 2 2 3 1 5-3 2 4 3 5 5 3 3 3 3 8 0 12z",
  "M3 7h18v11H3zM3 7l9 7 9-7",
  "M4 15c0-6 4-10 8-10s8 4 8 10zM4 15h16M9 15v3M15 15v3",
  "M8 4h8v12H8zM10 19h4M8 13h8",
  "M12 4v16M4 12h16M6.5 6.5l11 11M17.5 6.5l-11 11",
];

/** The wallpaper behind the messages: a seeded scatter, the same on every frame. */
export const Wallpaper: React.FC<{ width: number; height: number; color: string }> = React.memo(
  ({ width, height, color }) => {
    const step = 37;
    const cells: React.ReactNode[] = [];
    for (let r = 0; r * step < height + step; r++)
      for (let c = 0; c * step < width + step; c++) {
        const s = `wa-${r}-${c}`;
        const x = c * step + (r % 2 ? step / 2 : 0) + (random(`${s}-x`) - 0.5) * 8 - 10;
        const y = r * step + (random(`${s}-y`) - 0.5) * 8 - 8;
        const scale = 1.3 + random(`${s}-z`) * 0.4;
        cells.push(
          <g key={s} transform={`translate(${x} ${y}) rotate(${(random(`${s}-a`) - 0.5) * 44} 14 14) scale(${scale})`}>
            <path d={DOODLES[Math.floor(random(`${s}-d`) * DOODLES.length)]} strokeWidth={1.15 / scale} />
          </g>,
          <circle key={`${s}-o`} cx={x + 36} cy={y + 6 + random(`${s}-o`) * 26} r={2.2} />,
        );
      }
    return (
      <svg
        width={width}
        height={height}
        style={{ position: "absolute", left: 0, top: 0 }}
        fill="none"
        stroke={color}
        strokeWidth={1.1}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {cells}
      </svg>
    );
  },
);
Wallpaper.displayName = "Wallpaper";
