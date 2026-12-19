import React from "react";

/**
 * Line icons of the `telegram-lite` replica, redrawn from the 2026-12-19 references in a 24 pt box with a
 * 1.6 pt stroke (Telegram Desktop's settings icons are 24 px outline glyphs). Simplified drawings, not
 * Telegram's icon files.
 */

export type TgIcon =
  | "account"
  | "bell"
  | "lock"
  | "chat"
  | "folder"
  | "advanced"
  | "speaker"
  | "battery"
  | "translate"
  | "eye"
  | "help"
  | "keyboard"
  | "search"
  | "more"
  | "close"
  | "back"
  | "qr"
  | "connection"
  | "storage"
  | "download"
  | "person"
  | "people"
  | "megaphone"
  | "export"
  | "experimental"
  | "menu"
  | "phone"
  | "saved"
  | "gear"
  | "moon"
  | "chevron"
  | "contact";

const P: Record<TgIcon, React.ReactNode> = {
  account: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="10" r="3.2" />
      <path d="M6.2 18.4c1.3-2.3 3.4-3.4 5.8-3.4s4.5 1.1 5.8 3.4" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z" />
      <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
    </>
  ),
  lock: (
    <>
      <rect x="5.5" y="10.5" width="13" height="10" rx="2.2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
      <path d="M12 14.6v2" />
    </>
  ),
  chat: (
    <path d="M12 4c4.7 0 8.5 3.3 8.5 7.5S16.7 19 12 19c-1.2 0-2.3-.2-3.3-.6L4.5 20l1.2-3.6C4.3 15 3.5 13.3 3.5 11.5 3.5 7.3 7.3 4 12 4z" />
  ),
  folder: (
    <path d="M3.8 7.2c0-1 .8-1.8 1.8-1.8h3.9l2 2.2h6.9c1 0 1.8.8 1.8 1.8v8.2c0 1-.8 1.8-1.8 1.8H5.6c-1 0-1.8-.8-1.8-1.8z" />
  ),
  advanced: (
    <>
      <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
  speaker: (
    <>
      <path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z" />
      <path d="M15.5 9a4 4 0 0 1 0 6M17.8 6.6a7.4 7.4 0 0 1 0 10.8" />
    </>
  ),
  battery: (
    <>
      <rect x="3.5" y="7.5" width="15" height="9" rx="2.2" />
      <path d="M20.5 10.5v3" />
      <path d="M11.8 9.2l-2.4 3.2h3.2l-2.4 3.2" />
    </>
  ),
  translate: (
    <>
      <path d="M3.5 6h8M7.5 4v2M5 6c.6 2.6 2.6 4.8 5.2 5.8M10 6c-.6 2.6-2.6 4.8-5.6 5.8" />
      <path d="M12 20l3.6-8.5h.8L20 20M13.2 17.2h6" />
    </>
  ),
  eye: (
    <>
      <path d="M2.8 12c2-3.8 5.3-6 9.2-6s7.2 2.2 9.2 6c-2 3.8-5.3 6-9.2 6s-7.2-2.2-9.2-6z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6" />
      <circle cx="12" cy="16.8" r="0.4" />
    </>
  ),
  keyboard: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2.4" />
      <path d="M6.5 9.5h.1M9.5 9.5h.1M12 9.5h.1M14.5 9.5h.1M17.5 9.5h.1M6.5 12h.1M9.5 12h.1M12 12h.1M14.5 12h.1M17.5 12h.1M8 14.8h8" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5 5" />
    </>
  ),
  more: (
    <>
      <circle cx="12" cy="5.5" r="1.1" />
      <circle cx="12" cy="12" r="1.1" />
      <circle cx="12" cy="18.5" r="1.1" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  back: <path d="M19 12H5.5M11 6l-6 6 6 6" />,
  qr: (
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="2" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="2" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="2" />
      <path d="M14 14l2 2M18 14l-2 2M16 16l-2 2M16 16l2 2M19.5 19.5h.1" />
    </>
  ),
  connection: <path d="M8 19V5M4.5 8.5L8 5l3.5 3.5M16 5v14M12.5 15.5L16 19l3.5-3.5" />,
  storage: (
    <>
      <ellipse cx="12" cy="6.5" rx="7.5" ry="2.8" />
      <path d="M4.5 6.5v5c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-5M4.5 11.5v5c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-5" />
    </>
  ),
  download: <path d="M12 4.5v11M7 11l5 5 5-5M5 20h14" />,
  person: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="10" r="3" />
      <path d="M6.6 18.2c1.2-2 3.1-3 5.4-3s4.2 1 5.4 3" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="9" r="3.2" />
      <path d="M3.5 18.5c.6-2.8 2.7-4.4 5.5-4.4s4.9 1.6 5.5 4.4" />
      <path d="M15.2 6.2a3 3 0 0 1 0 5.6M17 14.4c1.9.5 3.1 1.9 3.5 4.1" />
    </>
  ),
  megaphone: (
    <>
      <path d="M4.5 9.5v5h3l8 4.5v-14l-8 4.5z" />
      <path d="M7.5 14.5l1.2 4.5h2.4l-1-4" />
      <path d="M18.5 10a2.5 2.5 0 0 1 0 4" />
    </>
  ),
  export: <path d="M4 6.5h12M4 11h12M4 15.5h7M17.5 11.5v8M14.7 16.8l2.8 2.8 2.8-2.8" />,
  experimental: (
    <>
      <path d="M9.5 4h5M10.2 4v5.4L5.3 18c-.6 1.1.2 2.3 1.4 2.3h10.6c1.2 0 2-1.2 1.4-2.3l-4.9-8.6V4" />
      <path d="M7.6 14h8.8" />
    </>
  ),
  menu: <path d="M4 6.5h16M4 12h16M4 17.5h16" />,
  phone: (
    <path d="M7.2 3.8l2.4 3.6-1.6 2.2c.9 2.1 2.5 3.7 4.6 4.6l2.2-1.6 3.6 2.4-.9 3c-.3.9-1.1 1.4-2 1.3C9.4 18.6 5.4 14.6 4.7 8.5c-.1-.9.4-1.7 1.3-2z" />
  ),
  saved: <path d="M6.5 4h11v16.5L12 16.6l-5.5 3.9z" />,
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5l1.6.3.5 2.1 1.6.9 2-.7 1.2 1.2-.7 2 .9 1.6 2.1.5.3 1.6-.3 1.6-2.1.5-.9 1.6.7 2-1.2 1.2-2-.7-1.6.9-.5 2.1-1.6.3-1.6-.3-.5-2.1-1.6-.9-2 .7-1.2-1.2.7-2-.9-1.6-2.1-.5L3.5 12l.3-1.6 2.1-.5.9-1.6-.7-2 1.2-1.2 2 .7 1.6-.9.5-2.1z" />
    </>
  ),
  moon: <path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z" />,
  chevron: <path d="M7 10l5 5 5-5" />,
  contact: (
    <>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5 20c.4-3.6 3.2-5.6 7-5.6s6.6 2 7 5.6z" />
    </>
  ),
};

export const Icon: React.FC<{
  name: TgIcon;
  cx: number;
  cy: number;
  color: string;
  size?: number;
  stroke?: number;
}> = ({ name, cx, cy, color, size = 24, stroke = 1.6 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    style={{ position: "absolute", left: cx - size / 2, top: cy - size / 2, overflow: "visible" }}
    fill="none"
    stroke={color}
    strokeWidth={(stroke * 24) / size}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {P[name]}
  </svg>
);

/** The white check mark inside a ticked box (Telegram's default_checkbox_check). */
export const CheckMark: React.FC<{ size: number; color: string; t?: number }> = ({ size, color, t = 1 }) => (
  <svg width={size} height={size} viewBox="0 0 22 22" style={{ position: "absolute", left: 0, top: 0 }}>
    <path
      d="M6.3 11.4l3.1 3.1 6.4-6.6"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      pathLength={1}
      strokeDasharray={1}
      strokeDashoffset={1 - t}
    />
  </svg>
);

/** Small glyphs before a chat's name: group, channel, bot. */
export const KindGlyph: React.FC<{ kind: "group" | "channel" | "bot"; x: number; cy: number; color: string }> = ({
  kind,
  x,
  cy,
  color,
}) => (
  <svg width={16} height={16} viewBox="0 0 16 16" style={{ position: "absolute", left: x, top: cy - 8 }}>
    {kind === "group" ? (
      <g fill={color}>
        <circle cx="5.6" cy="5.4" r="2.4" />
        <path d="M1.2 12.6c.3-2.4 2.1-3.7 4.4-3.7s4.1 1.3 4.4 3.7z" />
        <circle cx="11" cy="5.8" r="2" />
        <path d="M10.8 8.9c2 .1 3.6 1.3 3.9 3.7h-3.6c-.1-1.5-.6-2.7-1.5-3.5z" />
      </g>
    ) : kind === "channel" ? (
      <g fill={color}>
        <path d="M2 6.2h2.6l6.4-3.6v10.8L4.6 9.8H2z" />
        <path d="M4.4 10l1 3.4h1.9l-.9-3.2z" />
        <rect x="12.2" y="6.4" width="1.6" height="3.2" rx="0.8" />
      </g>
    ) : (
      <g fill={color}>
        <rect x="2.5" y="4.5" width="11" height="8.5" rx="3" />
        <rect x="7.3" y="1.6" width="1.4" height="3" rx="0.7" />
        <circle cx="5.9" cy="8.6" r="1.1" fill="#19212A" />
        <circle cx="10.1" cy="8.6" r="1.1" fill="#19212A" />
      </g>
    )}
  </svg>
);

/** The Saved Messages bookmark. */
export const Bookmark: React.FC<{ cx: number; cy: number; size: number }> = ({ cx, cy, size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    style={{ position: "absolute", left: cx - size / 2, top: cy - size / 2 }}
  >
    <path
      d="M7 4.5h10a1 1 0 0 1 1 1v14.2l-6-4.2-6 4.2V5.5a1 1 0 0 1 1-1z"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth={2}
      strokeLinejoin="round"
    />
  </svg>
);

/** The double/single read tick after an outgoing message. */
export const ReadTick: React.FC<{ x: number; cy: number; color: string }> = ({ x, cy, color }) => (
  <svg width={16} height={12} viewBox="0 0 16 12" style={{ position: "absolute", left: x, top: cy - 6 }}>
    <path
      d="M2 6.4l3.4 3.4L13.6 1.6"
      fill="none"
      stroke={color}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
