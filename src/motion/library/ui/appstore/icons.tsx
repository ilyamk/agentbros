import React from "react";

/**
 * Glyphs of the `app-store` replica, vector strokes after the 2026-12-19 reference (macOS 26 dark): the sidebar's
 * tab symbols in the accent blue, back, share, search, the developer badge, rating stars and the app icon. No Apple
 * artwork is copied; the app icon is a flat paper plane on a blue tile, drawn for the Telegram Lite page.
 */

export type TabGlyph = "discover" | "arcade" | "create" | "work" | "play" | "develop" | "categories" | "updates";

const BLUE = "#3B8DF6";

const S: React.FC<{ size: number; children: React.ReactNode }> = ({ size, children }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" style={{ display: "block" }}>
    {children}
  </svg>
);

const stroke = {
  fill: "none",
  stroke: BLUE,
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

export const SidebarTab: React.FC<{ name: TabGlyph; size?: number }> = ({ name, size = 20 }) => (
  <S size={size}>
    {name === "discover" ? (
      <path
        d="M10 2.2 L12.3 7.1 L17.6 7.7 L13.6 11.3 L14.7 16.6 L10 13.9 L5.3 16.6 L6.4 11.3 L2.4 7.7 L7.7 7.1 Z"
        {...stroke}
      />
    ) : null}
    {name === "arcade" ? (
      <g {...stroke}>
        <path d="M2.5 13.2 L10 9.8 L17.5 13.2 L10 16.8 Z" />
        <path d="M10 12.6 V6.4" />
        <circle cx="10" cy="4.8" r="2" fill={BLUE} />
      </g>
    ) : null}
    {name === "create" ? (
      <g {...stroke}>
        <path d="M16.8 2.8 L8.6 11 M7.4 12.4 C5 12.4 4.6 14.6 3.2 16.8 C6.2 17 8.8 15.8 8.8 13.6 Z" />
        <path d="M9.4 10.2 L10.4 11.2" />
      </g>
    ) : null}
    {name === "work" ? <path d="M17.6 2.6 L2.6 9 L8.8 11.2 L11 17.4 Z M8.8 11.2 L17.6 2.6" {...stroke} /> : null}
    {name === "play" ? (
      <g {...stroke}>
        <path d="M11.6 2.8 C15.6 2.8 17.2 4.4 17.2 8.4 L10.8 14.2 L5.8 9.2 Z" />
        <path d="M6.6 12.2 L3 13.4 L5.6 10.2 M7.8 13.4 L6.6 17 L9.8 14.4" />
        <circle cx="12.6" cy="7.4" r="1.5" />
      </g>
    ) : null}
    {name === "develop" ? (
      <g {...stroke}>
        <path d="M4.2 17.2 L11.2 10.2 M9.6 8.6 L12.6 5.6 C14.2 4 16.2 3.6 17.4 4 L15.6 5.8 L16.8 7 L18 5.8 C18.2 7.4 17.4 9 15.8 10 L12.6 11.2" />
      </g>
    ) : null}
    {name === "categories" ? (
      <g {...stroke}>
        <rect x="2.8" y="2.8" width="5.8" height="5.8" rx="1.4" />
        <rect x="11.4" y="2.8" width="5.8" height="5.8" rx="1.4" />
        <rect x="2.8" y="11.4" width="5.8" height="5.8" rx="1.4" />
        <rect x="11.4" y="11.4" width="5.8" height="5.8" rx="1.4" />
      </g>
    ) : null}
    {name === "updates" ? (
      <g {...stroke}>
        <path d="M6.4 3.4 H5 C3.9 3.4 3 4.3 3 5.4 V15.4 C3 16.5 3.9 17.4 5 17.4 H15 C16.1 17.4 17 16.5 17 15.4 V5.4 C17 4.3 16.1 3.4 15 3.4 H13.6" />
        <path d="M10 2.4 V11.6 M6.8 8.6 L10 11.8 L13.2 8.6" />
      </g>
    ) : null}
  </S>
);

export const BackGlyph: React.FC<{ size?: number; color?: string }> = ({ size = 16, color = "#E8E8EA" }) => (
  <S size={size}>
    <path
      d="M12.6 3.4 L6 10 L12.6 16.6"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </S>
);

export const ShareGlyph: React.FC<{ size?: number; color?: string }> = ({ size = 18, color = "#E8E8EA" }) => (
  <S size={size}>
    <g fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 7.4 H5.6 C4.7 7.4 4 8.1 4 9 V16 C4 16.9 4.7 17.6 5.6 17.6 H14.4 C15.3 17.6 16 16.9 16 16 V9 C16 8.1 15.3 7.4 14.4 7.4 H13" />
      <path d="M10 12 V1.8 M7 4.6 L10 1.6 L13 4.6" />
    </g>
  </S>
);

export const SearchGlyph: React.FC<{ size?: number; color?: string }> = ({ size = 15, color = "#A2A2A6" }) => (
  <S size={size}>
    <circle cx="8.4" cy="8.4" r="5.6" fill="none" stroke={color} strokeWidth={1.8} />
    <path d="M12.6 12.6 L17 17" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </S>
);

export const DeveloperGlyph: React.FC<{ size?: number; color?: string }> = ({ size = 22, color = "#8A8A8E" }) => (
  <S size={size}>
    <g fill="none" stroke={color} strokeWidth={1.4}>
      <rect x="2.6" y="2.6" width="14.8" height="14.8" rx="1.6" />
    </g>
    <circle cx="10" cy="8.2" r="2.7" fill={color} />
    <path d="M4.8 16.6 C5.6 13.4 7.6 12 10 12 C12.4 12 14.4 13.4 15.2 16.6 Z" fill={color} />
  </S>
);

const STAR = "M10 1.6 L12.5 6.9 L18.2 7.5 L13.9 11.4 L15.1 17.1 L10 14.2 L4.9 17.1 L6.1 11.4 L1.8 7.5 L7.5 6.9 Z";

/** Five stars, `value` of five filled (fractions fill the star partway), as the ratings badge draws them. */
export const Stars: React.FC<{ value: number; size?: number; gap?: number; color?: string }> = ({
  value,
  size = 10,
  gap = 3,
  color = "#8A8A8E",
}) => (
  <div style={{ display: "flex", gap }}>
    {[0, 1, 2, 3, 4].map((i) => {
      const fill = Math.max(0, Math.min(1, value - i));
      const id = `star-${i}-${Math.round(fill * 100)}`;
      return (
        <svg key={i} width={size} height={size} viewBox="0 0 20 20" style={{ display: "block" }}>
          <defs>
            <clipPath id={id}>
              <rect x="0" y="0" width={20 * fill} height="20" />
            </clipPath>
          </defs>
          <path d={STAR} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
          <path d={STAR} fill={color} clipPath={`url(#${id})`} />
        </svg>
      );
    })}
  </div>
);

/** The app icon: a rounded tile with a sky-blue gradient and a white paper plane (the Telegram Lite page). */
export const PlaneIcon: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" style={{ display: "block" }}>
    <defs>
      <linearGradient id="as-plane-bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#5DB2EE" />
        <stop offset="1" stopColor="#3A8BDD" />
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="100" height="100" rx="22.5" fill="url(#as-plane-bg)" />
    <rect x="0.5" y="0.5" width="99" height="99" rx="22" fill="none" stroke="rgba(255,255,255,0.25)" />
    <path
      d="M20.5 48.2 L74.6 27.4 C77.1 26.4 79.3 27.9 78.5 31.6 L69.4 74.6 C68.7 77.6 66.9 78.4 64.4 76.9 L50.6 66.7 L43.9 73.1 C43.2 73.9 42.5 74.5 41.1 74.5 L42.1 60.4 L67.7 37.3 C68.8 36.3 67.5 35.8 66 36.8 L34.4 56.7 L20.8 52.4 C17.9 51.5 17.8 49.3 20.5 48.2 Z"
      fill="#FFFFFF"
    />
  </svg>
);
