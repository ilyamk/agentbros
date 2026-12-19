import React from "react";
import { CloudGlyph } from "../settings/icons";

/**
 * Glyphs of the `apple-mail` replica after the 2026-12-19 references (macOS 26 dark): sidebar mailbox
 * icons, toolbar symbols and the Add Account sheet's provider marks. The provider marks are drawn
 * nominatively as styled text (Microsoft Exchange, Google, yahoo!, Aol.) plus a simple-icons cloud (CC0)
 * for iCloud, not the companies' artwork files.
 */

const stroke = (c: string, w = 1.4) => ({
  fill: "none",
  stroke: c,
  strokeWidth: w,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});

export const MailboxGlyph: React.FC<{ kind: string; color: string; size?: number }> = ({ kind, color, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 22 22" style={{ display: "block" }}>
    {kind === "inbox" ? (
      <g {...stroke(color)}>
        <path d="M3.5 12 L5.6 5.4 A1.6 1.6 0 0 1 7.1 4.4 H14.9 A1.6 1.6 0 0 1 16.4 5.4 L18.5 12 V16.4 A1.6 1.6 0 0 1 16.9 18 H5.1 A1.6 1.6 0 0 1 3.5 16.4 Z" />
        <path d="M3.5 12 H7.6 A3.4 3.4 0 0 0 14.4 12 H18.5" />
        <path d="M7.4 7.6 H14.6 M6.8 9.8 H15.2" />
      </g>
    ) : kind === "flag" ? (
      <g {...stroke(color)}>
        <path d="M5 19 V3.6" />
        <path d="M5 4 C8 2.6 10.6 6.2 17 4.2 V12.4 C10.6 14.4 8 10.8 5 12.2" />
      </g>
    ) : kind === "drafts" ? (
      <g {...stroke(color)}>
        <path d="M5.5 3.5 H12.4 L16.5 7.6 V18.5 H5.5 Z" />
        <path d="M12.2 3.6 V7.8 H16.4" />
      </g>
    ) : (
      <g {...stroke(color)}>
        <path d="M3.2 10.4 L18.6 3.6 L12.4 18.8 L10.2 12 Z" />
        <path d="M10.2 12 L18.6 3.6" />
      </g>
    )}
  </svg>
);

/** Toolbar symbols (22 pt box). */
export const ToolGlyph: React.FC<{ name: string; color: string; size?: number }> = ({ name, color, size = 22 }) => {
  const g: Record<string, React.ReactNode> = {
    sidebar: (
      <g {...stroke(color, 1.3)}>
        <rect x="3" y="4.5" width="16" height="13" rx="2.4" />
        <path d="M9 4.6 V17.4 M4.8 7.6 H7.2 M4.8 9.8 H7.2" />
      </g>
    ),
    filter: (
      <g {...stroke(color, 1.4)}>
        <path d="M4 6.6 H18 M6.4 11 H15.6 M8.8 15.4 H13.2" />
      </g>
    ),
    more: (
      <g fill={color}>
        <circle cx="5.5" cy="11" r="1.4" />
        <circle cx="11" cy="11" r="1.4" />
        <circle cx="16.5" cy="11" r="1.4" />
      </g>
    ),
    compose: (
      <g {...stroke(color, 1.4)}>
        <path d="M16 11.6 V17 A1.4 1.4 0 0 1 14.6 18.4 H5.4 A1.4 1.4 0 0 1 4 17 V7.6 A1.4 1.4 0 0 1 5.4 6.2 H10.6" />
        <path d="M9.4 12.8 L10 10.4 L16.8 3.6 L18.6 5.4 L11.8 12.2 Z" />
      </g>
    ),
    reply: (
      <g {...stroke(color, 1.4)}>
        <path d="M9 6 L3.8 11 L9 16" />
        <path d="M4.2 11 H12.6 C16 11 18 13.2 18 17" />
      </g>
    ),
    replyAll: (
      <g {...stroke(color, 1.4)}>
        <path d="M8.6 6 L3.4 11 L8.6 16 M12.4 6 L7.2 11 L12.4 16" />
        <path d="M7.6 11 H14.2 C17 11 18.8 13 18.8 16.6" />
      </g>
    ),
    forward: (
      <g {...stroke(color, 1.4)}>
        <path d="M13 6 L18.2 11 L13 16" />
        <path d="M17.8 11 H9.4 C6 11 4 13.2 4 17" />
      </g>
    ),
    archive: (
      <g {...stroke(color, 1.4)}>
        <rect x="3.4" y="4.6" width="15.2" height="4" rx="1" />
        <path d="M4.6 8.6 V16.6 A1.4 1.4 0 0 0 6 18 H16 A1.4 1.4 0 0 0 17.4 16.6 V8.6 M9 11.6 H13" />
      </g>
    ),
    trash: (
      <g {...stroke(color, 1.4)}>
        <path d="M3.8 6 H18.2 M8.6 6 V4.2 H13.4 V6 M5.6 6 L6.6 18.2 H15.4 L16.4 6 M9.2 9.4 V15 M12.8 9.4 V15" />
      </g>
    ),
    junk: (
      <g {...stroke(color, 1.4)}>
        <rect x="3.4" y="4.6" width="15.2" height="4" rx="1" />
        <path d="M4.6 8.6 V16.6 A1.4 1.4 0 0 0 6 18 H16 A1.4 1.4 0 0 0 17.4 16.6 V8.6 M9 11.4 L13 15.4 M13 11.4 L9 15.4" />
      </g>
    ),
    folder: (
      <g {...stroke(color, 1.4)}>
        <path d="M3 7 A1.6 1.6 0 0 1 4.6 5.4 H8.6 L10.4 7.2 H17.4 A1.6 1.6 0 0 1 19 8.8 V16 A1.6 1.6 0 0 1 17.4 17.6 H4.6 A1.6 1.6 0 0 1 3 16 Z" />
        <path d="M3 9.4 H19" />
      </g>
    ),
    flag: <path d="M5 19 V4 C8.4 2.4 11 6.4 17.4 4.2 V12.6 C11 14.8 8.4 10.8 5 12.4 Z" fill={color} />,
    chevron: <path d="M7.2 9.2 L11 13 L14.8 9.2" {...stroke(color, 1.5)} />,
    search: (
      <g {...stroke(color, 1.6)}>
        <circle cx="9.6" cy="9.6" r="5.4" />
        <path d="M13.6 13.6 L18 18" />
      </g>
    ),
  };
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" style={{ display: "block" }}>
      {g[name]}
    </svg>
  );
};

/** The Mail app's envelope icon (dark mode), for the Other Mail Account row. */
export const MailAppIcon: React.FC<{ size?: number }> = ({ size = 24 }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: size * 0.24,
      background: "linear-gradient(180deg,#141416,#0D0D0F)",
      boxShadow: "0 1px 2px rgba(0,0,0,0.5)",
      position: "relative",
    }}
  >
    <svg width={size} height={size} viewBox="0 0 20 20" style={{ position: "absolute" }}>
      <rect x="2.2" y="5" width="15.6" height="10.6" rx="1.4" fill="#2F7BF0" />
      <path d="M2.6 5.6 L10 11 L17.4 5.6" fill="none" stroke="#9CC4FF" strokeWidth={0.9} />
    </svg>
  </div>
);

const SF = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro", system-ui, sans-serif';
const GOOGLE_FONT = '"Product Sans", "Google Sans", -apple-system, "SF Pro Display", system-ui, sans-serif';

/** A provider's mark in the list, laid out from its left edge `x` and row centre `cy`. */
export const ProviderMark: React.FC<{ provider: string; x: number; cy: number; label: string }> = ({
  provider,
  x,
  cy,
  label,
}) => {
  const at = (dx: number, node: React.ReactNode, style: React.CSSProperties = {}) => (
    <div
      style={{
        position: "absolute",
        left: x + dx,
        top: cy,
        transform: "translateY(-50%)",
        whiteSpace: "pre",
        lineHeight: 1,
        WebkitFontSmoothing: "antialiased",
        ...style,
      }}
    >
      {node}
    </div>
  );
  switch (provider) {
    case "icloud":
      return (
        <>
          {at(0, <CloudGlyph size={36} id="mail-provider-icloud" />)}
          {at(40, "iCloud", { fontFamily: SF, fontSize: 28, fontWeight: 500, color: "#F4F4F4", letterSpacing: -0.4 })}
        </>
      );
    case "exchange":
      return at(-1, "Microsoft Exchange", {
        fontFamily: '"Segoe UI", -apple-system, system-ui, sans-serif',
        fontSize: 19,
        fontWeight: 400,
        color: "#3D86DE",
      });
    case "google":
      return at(
        0,
        ["#4285F4", "#EA4335", "#FBBC05", "#4285F4", "#34A853", "#EA4335"].map((c, i) => (
          <span key={i} style={{ color: c }}>
            {"Google"[i]}
          </span>
        )),
        { fontFamily: GOOGLE_FONT, fontSize: 29, fontWeight: 500, letterSpacing: -0.6, top: cy + 1 },
      );
    case "yahoo":
      return at(1, "yahoo!", {
        fontFamily: SF,
        fontSize: 31,
        fontWeight: 900,
        fontStyle: "normal",
        color: "#F4F4F4",
        letterSpacing: -1.2,
      });
    case "aol":
      return at(0, "Aol.", { fontFamily: SF, fontSize: 38, fontWeight: 800, color: "#F4F4F4", letterSpacing: -1 });
    default:
      return (
        <>
          {at(5, <MailAppIcon size={24} />)}
          {at(40, label, { fontFamily: SF, fontSize: 13, color: "#E6E6E6" })}
        </>
      );
  }
};
