import React from "react";

/**
 * Glyphs of the `macos-contacts` replica, drawn as SF-Symbol-like vector strokes after the 2026-12-19 references
 * (macOS 26 dark): the sidebar toggle, add, search, the card's message, call, video and mail actions, and the save
 * sheet's pop-up chevrons. No Apple artwork is copied.
 */

type G = { color?: string; size?: number };

const Svg: React.FC<{ size: number; children: React.ReactNode }> = ({ size, children }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" style={{ display: "block" }}>
    {children}
  </svg>
);

export const SidebarGlyph: React.FC<G> = ({ color = "#DADADA", size = 20 }) => (
  <Svg size={size}>
    <g fill="none" stroke={color} strokeWidth={1.4}>
      <rect x="2.2" y="3.8" width="15.6" height="12.4" rx="2.6" />
      <path d="M7.4 3.8 V16.2" />
    </g>
    <path d="M3.9 6.6 H5.7 M3.9 8.6 H5.7 M3.9 10.6 H5.7" stroke={color} strokeWidth={1.1} strokeLinecap="round" />
  </Svg>
);

export const PlusGlyph: React.FC<G> = ({ color = "#E6E6E6", size = 20 }) => (
  <Svg size={size}>
    <path d="M10 3.5 V16.5 M3.5 10 H16.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);

export const SearchGlyph: React.FC<G> = ({ color = "#A8A8AA", size = 16 }) => (
  <Svg size={size}>
    <circle cx="8.6" cy="8.6" r="5.6" fill="none" stroke={color} strokeWidth={1.7} />
    <path d="M12.8 12.8 L17 17" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
  </Svg>
);

export type CardAction = "message" | "call" | "video" | "mail";

export const ActionGlyph: React.FC<G & { name: CardAction }> = ({ name, color = "#C9C3E0", size = 18 }) => (
  <Svg size={size}>
    {name === "message" ? (
      <path
        d="M10 3.6 C14.4 3.6 17.4 6.2 17.4 9.4 C17.4 12.6 14.4 15.2 10 15.2 C9.1 15.2 8.3 15.1 7.6 14.9 L4.2 16.6 L5 13.6 C3.4 12.5 2.6 11 2.6 9.4 C2.6 6.2 5.6 3.6 10 3.6 Z"
        fill={color}
      />
    ) : null}
    {name === "call" ? (
      <path
        d="M5.6 3 C6.2 3 6.6 3.3 6.9 3.9 L8 6.3 C8.2 6.9 8.1 7.4 7.6 7.8 L6.7 8.6 C7.5 10.3 9.7 12.5 11.4 13.3 L12.2 12.4 C12.6 11.9 13.1 11.8 13.7 12 L16.1 13.1 C16.7 13.4 17 13.8 17 14.4 C17 15.9 15.6 17 14.2 17 C8.2 17 3 11.8 3 5.8 C3 4.4 4.1 3 5.6 3 Z"
        fill={color}
      />
    ) : null}
    {name === "video" ? (
      <g fill={color}>
        <rect x="2" y="5.2" width="11" height="9.6" rx="2.2" />
        <path d="M14 8.6 L18 6.2 V13.8 L14 11.4 Z" />
      </g>
    ) : null}
    {name === "mail" ? (
      <g>
        <rect x="2.4" y="4.8" width="15.2" height="10.6" rx="1.8" fill={color} />
        <path d="M3 5.6 L10 11 L17 5.6" fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth={1.1} />
      </g>
    ) : null}
  </Svg>
);

/** The pop-up button's stacked up/down chevrons. */
export const UpDown: React.FC<G> = ({ color = "#D6D6D6", size = 12 }) => (
  <svg width={size} height={size * 1.4} viewBox="0 0 10 14" style={{ display: "block" }}>
    <path
      d="M2.2 5 L5 2.2 L7.8 5 M2.2 9 L5 11.8 L7.8 9"
      fill="none"
      stroke={color}
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
