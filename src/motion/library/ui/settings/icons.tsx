import React from "react";

/**
 * Icons of the `macos-settings` replica, drawn as vector shapes after the 2026-12-19 references (macOS 26
 * dark): sidebar glyphs on a near-black rounded tile, the dark-mode app icons of the account page
 * (Mail, Contacts, Calendars, Notes), account-type icons and demo app icons. Brand marks (Google, iCloud,
 * WhatsApp, Telegram) are simplified drawings used nominatively, not the companies' artwork files.
 */

const BLUE = "#3B8EF5";
const GREY = "#A9A9AD";

const Svg: React.FC<{ size: number; children: React.ReactNode; view?: number }> = ({ size, children, view = 20 }) => (
  <svg width={size} height={size} viewBox={`0 0 ${view} ${view}`} style={{ display: "block" }}>
    {children}
  </svg>
);

const glyphs: Record<string, (c: string) => React.ReactNode> = {
  wifi: (c) => (
    <g fill="none" stroke={c} strokeWidth={1.9} strokeLinecap="round">
      <path d="M3.6 8.2 A9 9 0 0 1 16.4 8.2" />
      <path d="M6 10.8 A5.6 5.6 0 0 1 14 10.8" />
      <circle cx="10" cy="13.6" r="1.3" fill={c} stroke="none" />
    </g>
  ),
  bluetooth: (c) => (
    <path
      d="M7 6.6 L13 12.2 L10 15 V5 L13 7.8 L7 13.4"
      fill="none"
      stroke={c}
      strokeWidth={1.4}
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  ),
  network: (c) => (
    <g fill="none" stroke={c} strokeWidth={1.3}>
      <circle cx="10" cy="10" r="6.2" />
      <ellipse cx="10" cy="10" rx="2.6" ry="6.2" />
      <path d="M3.8 10 H16.2 M5 6.6 H15 M5 13.4 H15" />
    </g>
  ),
  vpn: (c) => (
    <g fill="none" stroke={c} strokeWidth={1.2}>
      <circle cx="10" cy="8" r="4.8" />
      <ellipse cx="10" cy="8" rx="2" ry="4.8" />
      <path d="M5.2 8 H14.8 M10 12.8 V15.4 M5.6 15.6 H14.4" />
    </g>
  ),
  battery: () => (
    <g>
      <rect x="2.6" y="7" width="13.2" height="6" rx="2" fill="#4CD964" />
      <rect x="16.2" y="8.8" width="1.4" height="2.4" rx="0.6" fill="#4CD964" />
    </g>
  ),
  general: (c) => (
    <g fill="none" stroke={c} strokeWidth={1.5}>
      <circle cx="10" cy="10" r="6" />
      <circle cx="10" cy="10" r="1.6" />
      <path d="M10 8.4 V4.2 M8.6 10.8 L5 13 M11.4 10.8 L15 13" />
    </g>
  ),
  accessibility: (c) => (
    <g fill="none" stroke={c} strokeWidth={1.3} strokeLinecap="round">
      <circle cx="10" cy="10" r="6.4" />
      <circle cx="10" cy="6.9" r="0.9" fill={c} stroke="none" />
      <path d="M6.8 8.6 L10 9.2 L13.2 8.6 M10 9.2 V11.6 L8.4 14.2 M10 11.6 L11.6 14.2" />
    </g>
  ),
  appearance: () => (
    <g>
      <circle cx="10" cy="10" r="6.4" fill="none" stroke="#F2F2F2" strokeWidth={1.3} />
      <path d="M10 3.6 A6.4 6.4 0 0 0 10 16.4 Z" fill="#F2F2F2" />
    </g>
  ),
  dock: (c) => (
    <g fill="none" stroke={c} strokeWidth={1.4}>
      <rect x="3.6" y="5" width="12.8" height="10" rx="2" />
      <rect x="5.6" y="11.2" width="8.8" height="1.8" rx="0.6" fill={c} stroke="none" />
    </g>
  ),
  displays: (c) => (
    <g stroke={c} strokeWidth={1.3} strokeLinecap="round">
      <circle cx="10" cy="10" r="3.4" fill={c} />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <path
          key={a}
          d={`M ${10 + 5.2 * Math.cos((a * Math.PI) / 180)} ${10 + 5.2 * Math.sin((a * Math.PI) / 180)} L ${
            10 + 6.6 * Math.cos((a * Math.PI) / 180)
          } ${10 + 6.6 * Math.sin((a * Math.PI) / 180)}`}
        />
      ))}
    </g>
  ),
  menubar: (c) => (
    <g fill="none" stroke={c} strokeWidth={1.4}>
      <rect x="3.6" y="5" width="12.8" height="10" rx="2" />
      <path d="M3.8 8 H16.2" />
    </g>
  ),
  spotlight: (c) => (
    <g fill="none" stroke={c} strokeWidth={1.6} strokeLinecap="round">
      <circle cx="9" cy="9" r="4.2" />
      <path d="M12.2 12.2 L15.6 15.6" />
    </g>
  ),
  wallpaper: () => (
    <g>
      <circle cx="10" cy="10" r="6.4" fill="#3FA2F7" />
      <path d="M3.8 11.4 Q7 8.4 10 11 T16.2 10.4 A6.4 6.4 0 0 1 3.8 11.4 Z" fill="#7BE07B" />
    </g>
  ),
  notifications: () => (
    <g>
      <rect x="4" y="4" width="12" height="12" rx="3" fill="none" stroke="#FF4D4D" strokeWidth={1.4} />
      <circle cx="14.4" cy="5.6" r="2.4" fill="#FF4D4D" />
    </g>
  ),
  sound: () => (
    <g fill="#FF4D6D">
      <path d="M4 8 H6.6 L10 5 V15 L6.6 12 H4 Z" />
      <path d="M12 7.6 A3.4 3.4 0 0 1 12 12.4" fill="none" stroke="#FF4D6D" strokeWidth={1.3} strokeLinecap="round" />
    </g>
  ),
  focus: () => <path d="M12.8 4.4 A6 6 0 1 0 15.6 12.8 A5 5 0 0 1 12.8 4.4 Z" fill="#8E7CF8" />,
  screentime: () => (
    <path
      d="M6 4.4 H14 M6 15.6 H14 M7 4.6 Q7 8.6 10 10 Q13 8.6 13 4.6 M7 15.4 Q7 11.4 10 10 Q13 11.4 13 15.4"
      fill="none"
      stroke="#8E7CF8"
      strokeWidth={1.4}
      strokeLinecap="round"
    />
  ),
  lock: (c) => (
    <g>
      <rect x="5" y="9" width="10" height="7.4" rx="1.6" fill={c} />
      <path d="M7 9 V7 A3 3 0 0 1 13 7 V9" fill="none" stroke={c} strokeWidth={1.5} />
    </g>
  ),
  privacy: () => (
    <path
      d="M7 16 C5.4 14.6 4.4 12.6 4.4 11 V8.6 A0.9 0.9 0 0 1 6.2 8.6 V10.4 V5.2 A0.9 0.9 0 0 1 8 5.2 V9.6 V4.2 A0.9 0.9 0 0 1 9.8 4.2 V9.6 V4.8 A0.9 0.9 0 0 1 11.6 4.8 V10 V6.4 A0.9 0.9 0 0 1 13.4 6.4 V11.8 C13.4 14 12.4 15.4 11.2 16 Z"
      fill="#3B8EF5"
    />
  ),
  users: (c) => (
    <g fill={c}>
      <circle cx="8" cy="7.4" r="2.4" />
      <path d="M3.6 15.4 C3.8 12.4 5.6 11 8 11 C10.4 11 12.2 12.4 12.4 15.4 Z" />
      <circle cx="13.4" cy="8" r="1.9" opacity={0.75} />
      <path d="M13 11.2 C15 11.2 16.4 12.4 16.6 14.6 H13.4" opacity={0.75} />
    </g>
  ),
  internet: (c) => (
    <text x="10" y="14.4" textAnchor="middle" fontSize="13" fontWeight="600" fill={c} fontFamily="-apple-system">
      @
    </text>
  ),
  gamecenter: () => (
    <g>
      <circle cx="8" cy="8" r="3.2" fill="#FF5A8A" />
      <circle cx="12.6" cy="8.6" r="2.6" fill="#B66BFF" />
      <circle cx="9.4" cy="12.8" r="2.8" fill="#3FC4FF" />
      <circle cx="13" cy="12.6" r="2" fill="#FFC94D" />
    </g>
  ),
  wallet: () => (
    <g>
      <rect x="3.6" y="5" width="12.8" height="10" rx="2" fill="#2A2A2C" stroke="#CFCFD3" strokeWidth={1.1} />
      <path d="M3.8 8 H16.2" stroke="#F5A623" strokeWidth={1.4} />
      <path d="M3.8 10 H16.2" stroke="#4CD964" strokeWidth={1.4} />
    </g>
  ),
  keyboard: (c) => (
    <g fill="none" stroke={c} strokeWidth={1.2}>
      <rect x="3" y="6" width="14" height="8.4" rx="1.6" />
      <path d="M5.6 8.6 H6.6 M8.4 8.6 H9.4 M11.2 8.6 H12.2 M14 8.6 H14.6 M6.6 11.6 H13.4" strokeLinecap="round" />
    </g>
  ),
  mouse: (c) => (
    <g fill="none" stroke={c} strokeWidth={1.3}>
      <rect x="6.4" y="3.6" width="7.2" height="12.8" rx="3.6" />
      <path d="M10 5.6 V8" strokeLinecap="round" />
    </g>
  ),
  trackpad: (c) => <rect x="3.6" y="5" width="12.8" height="10" rx="1.6" fill="none" stroke={c} strokeWidth={1.3} />,
  printers: (c) => (
    <g fill="none" stroke={c} strokeWidth={1.2}>
      <rect x="3.6" y="8" width="12.8" height="5.6" rx="1.2" />
      <path d="M6.4 8 V4.6 H13.6 V8 M6.4 12 V15.4 H13.6 V12" />
    </g>
  ),
};

const glyphColour: Record<string, string> = {
  general: GREY,
  dock: "#E6E6E6",
  menubar: GREY,
  spotlight: GREY,
  lock: GREY,
  users: GREY,
  keyboard: GREY,
  mouse: GREY,
  trackpad: GREY,
  printers: GREY,
};

/** A sidebar icon: the glyph on the near-black 20 pt tile (radius 5) with a soft drop shadow. */
export const SidebarIcon: React.FC<{ icon: string; size?: number }> = ({ icon, size = 20 }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: size / 4,
      background: "linear-gradient(180deg, #1C1C1D 0%, #151516 100%)",
      boxShadow: "0 1px 2px rgba(0,0,0,0.45), inset 0 0.5px 0 rgba(255,255,255,0.06)",
    }}
  >
    <Svg size={size}>{(glyphs[icon] ?? glyphs.general)!(glyphColour[icon] ?? BLUE)}</Svg>
  </div>
);

/** The modern four-colour Google "G", drawn as arcs (not the company's artwork file). */
export const GoogleG: React.FC<{ size: number }> = ({ size }) => {
  const r = 7;
  const w = 3.2;
  const arc = (a0: number, a1: number) => {
    const p = (a: number) => [10 + r * Math.cos((a * Math.PI) / 180), 10 + r * Math.sin((a * Math.PI) / 180)];
    const [x0, y0] = p(a0);
    const [x1, y1] = p(a1);
    return `M ${x0} ${y0} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
  };
  return (
    <Svg size={size}>
      <g fill="none" strokeWidth={w}>
        <path d={arc(-140, -40)} stroke="#EA4335" />
        <path d={arc(140, 220)} stroke="#FBBC05" />
        <path d={arc(40, 140)} stroke="#34A853" />
        <path d={arc(0, 40)} stroke="#4285F4" />
      </g>
      <rect x="10" y={10 - w / 2} width={r + w / 2} height={w} fill="#4285F4" />
    </Svg>
  );
};

/** The iCloud cloud (simple-icons path, CC0) in Apple's blue gradient. */
export const CloudGlyph: React.FC<{ size: number; id: string }> = ({ size, id }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: "block" }}>
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#6CC3FF" />
        <stop offset="1" stopColor="#2F8CF0" />
      </linearGradient>
    </defs>
    <path
      d="M13.762 4.29a6.51 6.51 0 0 0-5.669 3.332 3.571 3.571 0 0 0-1.558-.36 3.571 3.571 0 0 0-3.516 3A4.918 4.918 0 0 0 0 14.796a4.918 4.918 0 0 0 4.92 4.914 4.93 4.93 0 0 0 .617-.045h14.42c2.305-.272 4.041-2.258 4.043-4.589v-.009a4.594 4.594 0 0 0-3.727-4.508 6.51 6.51 0 0 0-6.511-6.27z"
      fill={`url(#${id})`}
    />
  </svg>
);

/** An app icon tile (dark mode): rounded square with a soft shadow. */
const Tile: React.FC<{ size: number; bg: string; children?: React.ReactNode; radius?: number }> = ({
  size,
  bg,
  children,
  radius,
}) => (
  <div
    style={{
      position: "relative",
      width: size,
      height: size,
      borderRadius: radius ?? size * 0.24,
      background: bg,
      overflow: "hidden",
      boxShadow: "0 1px 2px rgba(0,0,0,0.5)",
    }}
  >
    {children}
  </div>
);

export type AccountKind = "icloud" | "google" | "exchange" | "yahoo" | "aol" | "other";

/** An account row's icon (26 pt in the list, 26 pt on the account page). */
export const AccountIcon: React.FC<{ kind: AccountKind; size?: number; id: string }> = ({ kind, size = 26, id }) => {
  if (kind === "google")
    return (
      <Tile size={size} bg="#FFFFFF">
        <div style={{ position: "absolute", left: size * 0.16, top: size * 0.16 }}>
          <GoogleG size={size * 0.68} />
        </div>
      </Tile>
    );
  if (kind === "icloud")
    return (
      <Tile size={size} bg="linear-gradient(180deg, #1E1E20, #121213)">
        <div style={{ position: "absolute", left: size * 0.12, top: size * 0.1 }}>
          <CloudGlyph size={size * 0.76} id={id} />
        </div>
      </Tile>
    );
  const letter = kind === "exchange" ? "E" : kind === "yahoo" ? "y!" : kind === "aol" ? "Aol" : "@";
  const bg = kind === "exchange" ? "#1E6FD9" : kind === "yahoo" ? "#6001D2" : kind === "aol" ? "#1A1A1A" : "#3B8EF5";
  return (
    <Tile size={size} bg={bg}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#FFF",
          fontFamily: "-apple-system",
          fontWeight: 800,
          fontSize: size * (letter.length > 1 ? 0.36 : 0.5),
        }}
      >
        {letter}
      </div>
    </Tile>
  );
};

/** Dataclass icons of the account page (20 pt), dark-mode versions of Mail, Contacts, Calendars, Notes. */
export const DataclassIcon: React.FC<{ kind: string; size?: number }> = ({ kind, size = 20 }) => {
  if (kind === "mail")
    return (
      <Tile size={size} bg="linear-gradient(180deg, #141416, #0E0E10)">
        <svg width={size} height={size} viewBox="0 0 20 20" style={{ position: "absolute" }}>
          <rect x="2.6" y="5" width="14.8" height="10.4" rx="1.6" fill="#2F7BF0" />
          <path d="M3 5.6 L10 10.8 L17 5.6" fill="none" stroke="#9CC4FF" strokeWidth={0.9} />
        </svg>
      </Tile>
    );
  if (kind === "contacts")
    return (
      <Tile size={size} bg="linear-gradient(180deg, #222224, #161618)">
        <svg width={size} height={size} viewBox="0 0 20 20" style={{ position: "absolute" }}>
          <circle cx="8.8" cy="10" r="6.4" fill="#6B6B70" />
          <circle cx="8.8" cy="8.4" r="2.2" fill="#D9D9DD" />
          <path d="M4.8 14.4 C5.6 12 7 11.2 8.8 11.2 C10.6 11.2 12 12 12.8 14.4 Z" fill="#D9D9DD" />
          <rect x="17" y="2.6" width="1.6" height="4.6" fill="#3B8EF5" />
          <rect x="17" y="7.2" width="1.6" height="4.6" fill="#F5A623" />
          <rect x="17" y="11.8" width="1.6" height="4.8" fill="#4CD964" />
        </svg>
      </Tile>
    );
  if (kind === "calendars")
    return (
      <Tile size={size} bg="#121214">
        <svg width={size} height={size} viewBox="0 0 20 20" style={{ position: "absolute" }}>
          <rect x="0" y="0" width="20" height="5.6" fill="#F25A5A" />
          {[8.6, 11.4, 14.2].map((y) =>
            [4, 7, 10, 13, 16].map((x) => (
              <rect key={`${x}-${y}`} x={x - 0.9} y={y - 0.5} width={1.8} height={1} fill="#6E6E72" />
            )),
          )}
          <rect x="9.1" y="10.9" width="1.8" height="1" fill="#F25A5A" />
        </svg>
      </Tile>
    );
  return (
    <Tile size={size} bg="#151517">
      <svg width={size} height={size} viewBox="0 0 20 20" style={{ position: "absolute" }}>
        <rect x="0" y="0" width="20" height="5.4" fill="#F7CB45" />
        <path d="M3 10 H17 M3 13.4 H17" stroke="#3A3A3E" strokeWidth={1} />
      </svg>
    </Tile>
  );
};

export type AppIconKind = "okko" | "whatsapp" | "telegram" | "terminal" | "claude" | "codex" | "dropbox" | "generic";

/** Demo app icons of the privacy lists (20 pt). */
export const AppIcon: React.FC<{ kind: AppIconKind; size?: number }> = ({ kind, size = 20 }) => {
  switch (kind) {
    case "okko":
      return (
        <Tile size={size} bg="linear-gradient(180deg, #232325, #111112)">
          <svg width={size} height={size} viewBox="0 0 20 20" style={{ position: "absolute" }}>
            <path d="M3 10 Q10 3.6 17 10 Q10 16.4 3 10 Z" fill="#F2F2F2" />
            <circle cx="10.4" cy="10" r="3" fill="#151516" />
            <circle cx="11.6" cy="8.8" r="1" fill="#F2F2F2" />
          </svg>
        </Tile>
      );
    case "whatsapp":
      return (
        <Tile size={size} bg="linear-gradient(180deg, #5EE874, #22B83F)">
          <svg width={size} height={size} viewBox="0 0 20 20" style={{ position: "absolute" }}>
            <path
              d="M10 3.6 A6.4 6.4 0 0 0 4.6 13.4 L3.8 16.2 L6.7 15.4 A6.4 6.4 0 1 0 10 3.6 Z"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={1.3}
            />
            <path
              d="M7.8 7.4 C7.6 8.8 9.4 11.6 11.8 12.4 L12.8 11.6 L11.6 10.8 L11 11.2 C10 10.8 9.2 10 8.8 9 L9.2 8.4 L8.6 7.2 Z"
              fill="#FFFFFF"
            />
          </svg>
        </Tile>
      );
    case "telegram":
      return (
        <Tile size={size} bg="linear-gradient(180deg, #3BB2EE, #1E92D6)" radius={size / 2}>
          <svg width={size} height={size} viewBox="0 0 20 20" style={{ position: "absolute" }}>
            <path d="M4.4 9.8 L14.8 5.6 L13 14.6 L9.8 12.2 L8.2 13.8 L8.4 11.2 L13 7.2 L7.4 10.6 Z" fill="#FFFFFF" />
          </svg>
        </Tile>
      );
    case "terminal":
      return (
        <Tile size={size} bg="linear-gradient(180deg, #3A3A3C, #1C1C1E)">
          <svg width={size} height={size} viewBox="0 0 20 20" style={{ position: "absolute" }}>
            <path d="M5 7 L8 10 L5 13 M9.4 13.2 H14" fill="none" stroke="#E8E8E8" strokeWidth={1.3} />
          </svg>
        </Tile>
      );
    case "claude":
      return (
        <Tile size={size} bg="#D97757">
          <svg width={size} height={size} viewBox="0 0 20 20" style={{ position: "absolute" }}>
            {[0, 30, 60, 90, 120, 150].map((a) => (
              <rect
                key={a}
                x="9.3"
                y="4"
                width="1.4"
                height="12"
                rx="0.7"
                fill="#FFF4EE"
                transform={`rotate(${a} 10 10)`}
              />
            ))}
          </svg>
        </Tile>
      );
    case "codex":
      return (
        <Tile size={size} bg="linear-gradient(180deg, #F2F2F2, #D6D6D6)">
          <svg width={size} height={size} viewBox="0 0 20 20" style={{ position: "absolute" }}>
            <circle cx="10" cy="10" r="5" fill="none" stroke="#111" strokeWidth={1.4} />
            <path d="M8 9 L9.6 10.4 L8 11.8 M10.6 12 H12.4" fill="none" stroke="#111" strokeWidth={1.1} />
          </svg>
        </Tile>
      );
    case "dropbox":
      return (
        <Tile size={size} bg="#101011">
          <svg width={size} height={size} viewBox="0 0 20 20" style={{ position: "absolute" }}>
            <path
              d="M7 5 L10 7 L7 9 L4 7 Z M13 5 L16 7 L13 9 L10 7 Z M7 9 L10 11 L7 13 L4 11 Z M13 9 L16 11 L13 13 L10 11 Z M7 13.6 L10 11.6 L13 13.6 L10 15.4 Z"
              fill="#FFFFFF"
            />
          </svg>
        </Tile>
      );
    default:
      return (
        <div
          style={{
            width: size,
            height: size,
            borderRadius: 3,
            background: "linear-gradient(180deg, #F4F4F4, #DADADA)",
            boxShadow: "0 1px 2px rgba(0,0,0,0.5)",
          }}
        />
      );
  }
};
