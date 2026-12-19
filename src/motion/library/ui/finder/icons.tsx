import React from "react";

/**
 * Inline SVG icons of the `MacFinder` replica, drawn from the 2x references (2026-12-14):
 * file-type icons at row size, SF-Symbol-like sidebar and toolbar glyphs, and the large
 * preview document. No bitmaps, so nothing from Apple is copied into the repository.
 */

type P = { size?: number; color?: string; style?: React.CSSProperties };

// ---------- file icons (row size: 14 x 16 pt box) ----------

const useId = (base: string) => `${base}${React.useId().replace(/:/g, "")}`;

export const FolderIcon: React.FC<{ w?: number; style?: React.CSSProperties }> = ({ w = 14, style }) => {
  const id = useId("fdr");
  const h = (w * 11.5) / 14;
  return (
    <svg width={w} height={h} viewBox="0 0 28 23" style={style}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#94D2F3" />
          <stop offset="0.55" stopColor="#77BEE9" />
          <stop offset="1" stopColor="#5DA3CF" />
        </linearGradient>
      </defs>
      {/* back panel with tab */}
      <path
        d="M1.2 3.2 Q1.2 0.6 3.6 0.6 L9.6 0.6 Q10.8 0.6 11.6 1.5 L12.6 2.6 L25 2.6 Q27 2.6 27 4.6 L27 8 L1.2 8 Z"
        fill="#6FB4E2"
        stroke="#1D1D1E"
        strokeWidth="0.8"
      />
      {/* front panel */}
      <rect x="0.6" y="4" width="26.8" height="18.4" rx="2.2" fill={`url(#${id})`} stroke="#1D1D1E" strokeWidth="0.8" />
      <rect x="1.2" y="4.5" width="25.6" height="1.1" rx="0.5" fill="#FFFFFF" opacity="0.95" />
    </svg>
  );
};

const Page: React.FC<{
  fill?: string;
  fold?: string;
  children?: React.ReactNode;
  stroke?: string;
}> = ({ fill = "#F7F7F7", fold = "#E2E2E2", stroke = "rgba(0,0,0,0.25)", children }) => (
  <svg width={12} height={15.5} viewBox="0 0 24 31">
    <path d="M1 1.5 L15.5 1.5 L23 9 L23 29.5 L1 29.5 Z" fill={fill} stroke={stroke} strokeWidth="0.6" />
    <path d="M15.5 1.5 L15.5 9 L23 9 Z" fill={fold} />
    {children}
  </svg>
);

export type Thumb = "image" | "light" | "dark" | "phone" | "wide" | "wide-light" | "ring";

/** Tiny screenshot thumbnail of an image file (14 x 11 pt), drawn, not sampled. */
export const ThumbIcon: React.FC<{ thumb?: string }> = ({ thumb = "image" }) => {
  if (thumb === "phone") {
    return (
      <svg width={14} height={16} viewBox="0 0 28 32">
        <rect x="9" y="1" width="10" height="30" rx="2.2" fill="#0D0D0E" stroke="#8A8A8C" strokeWidth="1.2" />
        <rect x="11" y="6" width="6" height="2" fill="#3A3A3C" />
        <rect x="11" y="11" width="6" height="3" fill="#545458" />
        <rect x="11" y="17" width="6" height="2" fill="#3A3A3C" />
      </svg>
    );
  }
  if (thumb === "ring") {
    return (
      <svg width={14} height={14} viewBox="0 0 28 28">
        <rect x="1" y="1" width="26" height="26" rx="5" fill="#0A0A0A" stroke="#3A3A3C" strokeWidth="1.5" />
        <circle cx="14" cy="14" r="8.5" fill="none" stroke="#5FB6E6" strokeWidth="4" />
        <circle cx="14" cy="14" r="5.6" fill="none" stroke="#F0A23A" strokeWidth="2" />
      </svg>
    );
  }
  const light = thumb === "light" || thumb === "wide-light" || thumb === "image";
  const wide = thumb === "wide" || thumb === "wide-light";
  const h = wide ? 9 : 12;
  const y = (16 - h) / 2;
  return (
    <svg width={14} height={16} viewBox="0 0 28 32">
      <rect
        x="0.8"
        y={y * 2}
        width="26.4"
        height={h * 2}
        rx="1.6"
        fill={light ? "#F1F2F4" : "#111214"}
        stroke="#9A9A9C"
        strokeWidth="1"
      />
      {light ? (
        <>
          <rect x="4" y={y * 2 + 4} width="9" height="2" rx="1" fill="#2C66D8" />
          <rect x="4" y={y * 2 + 8} width="14" height="1.6" fill="#C9CBD0" />
          <rect x="15" y={y * 2 + h - 2} width="8" height="5" rx="1" fill="#D6D9DE" />
        </>
      ) : (
        <>
          <rect x="3" y={y * 2 + 3} width="22" height="2" fill="#3A3B3F" />
          <rect x="3" y={y * 2 + 7} width="13" height="2" fill="#5A5B60" />
          <rect x="18" y={y * 2 + 7} width="7" height={h * 2 - 10} fill="#2A2B2F" />
        </>
      )}
    </svg>
  );
};

export const FileIcon: React.FC<{ kind: string; thumb?: string }> = ({ kind, thumb }) => {
  switch (kind) {
    case "folder":
      return <FolderIcon />;
    case "png":
      return <ThumbIcon thumb={thumb} />;
    case "md":
      return (
        <Page fill="#FFFFFF">
          <path d="M9.4 15 L14.6 15 L14.6 19.5 L18 19.5 L12 25.5 L6 19.5 L9.4 19.5 Z" fill="#5B89AF" />
        </Page>
      );
    case "xcodeproj":
      return (
        <svg width={12} height={15.5} viewBox="0 0 24 31">
          <defs>
            <linearGradient id="xcp" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#4AA6F2" />
              <stop offset="1" stopColor="#2F6BE8" />
            </linearGradient>
          </defs>
          <path d="M1 1.5 L15.5 1.5 L23 9 L23 29.5 L1 29.5 Z" fill="url(#xcp)" />
          <path d="M15.5 1.5 L15.5 9 L23 9 Z" fill="#EAF2FC" />
          <path d="M5 25 L14.5 15.5" stroke="#1B1B1F" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M12 12 L19 12.5 L18.5 15 L14 14.5 Z" fill="#1B1B1F" />
        </svg>
      );
    case "plist":
      return (
        <Page>
          <rect x="6" y="13" width="12" height="11" fill="none" stroke="#8D8D8F" strokeWidth="1.3" />
          <path d="M6 16.7 H18 M6 20.4 H18 M10 13 V24" stroke="#8D8D8F" strokeWidth="1.1" />
        </Page>
      );
    case "yml":
      return (
        <Page fill="#FFFFFF">
          <path d="M11 11 L14 11 L12.9 22 L11.4 22 Z" fill="#8E62B8" />
          <circle cx="12.1" cy="25.3" r="1.5" fill="#8E62B8" />
        </Page>
      );
    case "swift":
      return (
        <Page>
          <path
            d="M7 15 C10 18 13 20 15.5 20.5 C13.5 18.5 12 16.5 10.5 14 C13 16 15.5 17.6 17.5 18.2 C16.6 16 15 14 13.5 12.5 C17 14.5 19.2 17.5 18.6 21 C19.6 22.3 19.4 23.6 19 24 C18.2 22.9 17 22.8 16 23.3 C13.5 24.6 9.5 23.4 6 20.2 C8.2 21 10.5 21.3 12.3 20.7 C10.2 19.3 8.4 17.3 7 15 Z"
            fill="#F05138"
          />
        </Page>
      );
    case "entitlements":
      return (
        <svg width={15} height={15.5} viewBox="0 0 30 31">
          <rect x="1" y="2.5" width="28" height="26" fill="#F0EDE4" stroke="#6E6D69" strokeWidth="1" />
          <rect
            x="3.5"
            y="5"
            width="23"
            height="21"
            fill="none"
            stroke="#7D7B74"
            strokeWidth="1.8"
            strokeDasharray="1.2 0.8"
          />
          <path d="M8 9.5 H22 M7 14 H23 M7 17 H23 M9 20 H21" stroke="#9A988F" strokeWidth="0.9" />
          <circle cx="15" cy="24" r="3" fill="#C7AE73" stroke="#9D8550" strokeWidth="0.6" />
        </svg>
      );
    case "resolved":
      return (
        <Page>
          <path
            d="M10 14.5 Q10 12 12.5 12 Q15 12 15 14.5 Q15 16 13 17.2 L12.5 19.5"
            fill="none"
            stroke="#C8C8C8"
            strokeWidth="1.4"
          />
          <circle cx="12.5" cy="22" r="0.9" fill="#C8C8C8" />
        </Page>
      );
    case "dmg":
      // a disk image: the grey drive with its white label stripe
      return (
        <svg width={15} height={15.5} viewBox="0 0 30 31">
          <rect x="1.5" y="6" width="27" height="19" rx="3" fill="#D9D9DB" stroke="#6F6F72" strokeWidth="0.8" />
          <rect x="1.5" y="6" width="27" height="7" rx="3" fill="#F4F4F5" />
          <rect x="5" y="18.5" width="9" height="2.4" rx="1.2" fill="#8A8A8D" />
          <circle cx="24" cy="19.7" r="1.4" fill="#5BC236" />
        </svg>
      );
    case "zip":
      return (
        <Page>
          <path d="M11 2 V24" stroke="#9A9A9C" strokeWidth="2.4" strokeDasharray="1.6 1.6" />
          <rect x="9" y="22" width="4.4" height="5" rx="1" fill="#8A8A8C" />
        </Page>
      );
    case "json":
      return (
        <Page fill="#FFFFFF">
          <text x="12" y="23" textAnchor="middle" fontFamily="Menlo, monospace" fontSize="10" fill="#7C7C80">
            {"{}"}
          </text>
        </Page>
      );
    case "html":
      return (
        <Page fill="#FFFFFF">
          <path d="M9 14 L5.5 18 L9 22 M15 14 L18.5 18 L15 22" fill="none" stroke="#3D7BE0" strokeWidth="1.6" />
        </Page>
      );
    case "vcf":
      // a contact card
      return (
        <svg width={15} height={15.5} viewBox="0 0 30 31">
          <rect x="1.5" y="5" width="27" height="21" rx="2.5" fill="#E9E5DC" stroke="#8C877C" strokeWidth="0.8" />
          <circle cx="10" cy="13" r="3.4" fill="#8E8A82" />
          <path d="M4.5 22 Q10 15.5 15.5 22 Z" fill="#8E8A82" />
          <path d="M18 12 H25 M18 16 H25 M18 20 H23" stroke="#A8A398" strokeWidth="1.3" />
        </svg>
      );
    case "app":
      // a generic app icon (rounded square); the real app's icon is not drawn
      return (
        <svg width={16} height={16} viewBox="0 0 32 32">
          <defs>
            <linearGradient id="appg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#5E6470" />
              <stop offset="1" stopColor="#2E323A" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="28" height="28" rx="7" fill="url(#appg)" />
          <circle cx="16" cy="16" r="6.5" fill="none" stroke="#F2F2F4" strokeWidth="2.6" />
        </svg>
      );
    default:
      return <Page />;
  }
};

// ---------- sidebar glyphs (18 pt box, stroke) ----------

export const SidebarIcon: React.FC<{ icon: string } & P> = ({ icon, size = 19, color = "#1892FF" }) => {
  const s = { fill: "none", stroke: color, strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const body = (() => {
    switch (icon) {
      case "downloads":
        return (
          <>
            <circle cx="10" cy="10" r="8.2" {...s} />
            <path d="M10 5.3 V14.3 M6.4 10.8 L10 14.4 L13.6 10.8" {...s} />
          </>
        );
      case "applications":
        return (
          <>
            <path d="M12.2 2.2 L5.2 15.4 M7.8 2.2 L14.8 15.4 M2.2 11.4 H17.8" {...s} />
            <path d="M3.6 16.6 L4.6 15" {...s} />
            <path d="M16.4 16.6 L15.4 15" {...s} />
          </>
        );
      case "desktop":
        return (
          <>
            <rect x="1.5" y="3.5" width="17" height="13" rx="2.2" {...s} />
            <path d="M1.5 7 H18.5" {...s} />
            <rect x="4.2" y="11.4" width="11.6" height="2.4" rx="0.6" fill={color} />
          </>
        );
      case "documents":
        return (
          <path
            d="M5 2 H11 L15.5 6.5 V16.5 Q15.5 18 14 18 H6 Q4.5 18 4.5 16.5 V3.5 Q4.5 2 6 2 Z M11 2 V6.5 H15.5"
            {...s}
          />
        );
      case "dropbox":
        return (
          <g fill={color}>
            <path d="M6 2.5 L10 5 L6 7.5 L2 5 Z" />
            <path d="M14 2.5 L18 5 L14 7.5 L10 5 Z" />
            <path d="M6 7.5 L10 10 L6 12.5 L2 10 Z" />
            <path d="M14 7.5 L18 10 L14 12.5 L10 10 Z" />
            <path d="M10 13 L14 15.4 L10 17.8 L6 15.4 Z" />
          </g>
        );
      case "icloud":
        return (
          <path
            d="M5.6 16 Q2 16 2 12.7 Q2 9.8 5 9.4 Q5.4 5.2 9.6 5.2 Q12.6 5.2 13.9 8 Q18.3 7.9 18.4 12 Q18.4 16 14.6 16 Z"
            {...s}
          />
        );
      case "home":
        return (
          <>
            <path d="M1.8 10 L10 2.4 L18.2 10 M4 8 V17.6 H16 V8 M14.6 3.4 V6.6" {...s} />
            <rect x="8" y="11.4" width="4" height="6.2" fill={color} />
          </>
        );
      case "drive":
        return (
          <>
            <path d="M2 12 L4.5 5 Q5 3.8 6.2 3.8 H13.8 Q15 3.8 15.5 5 L18 12" {...s} />
            <rect x="2" y="11" width="16" height="5.6" rx="2.4" {...s} />
            <path d="M9 13.8 H14.8" stroke={color} strokeWidth="1.6" strokeDasharray="0.7 0.6" />
          </>
        );
      case "airdrop":
        return (
          <>
            <path d="M5.2 15 A6.8 6.8 0 1 1 14.8 15" {...s} />
            <path d="M7.4 12.6 A3.6 3.6 0 1 1 12.6 12.6" {...s} />
          </>
        );
      case "recents":
        return (
          <>
            <circle cx="10" cy="10" r="8.2" {...s} />
            <path d="M10 5 V10 L13.4 12" {...s} />
          </>
        );
      case "trash":
        return <path d="M3 5 H17 M7.5 5 V3 H12.5 V5 M4.8 5 L5.8 17.5 H14.2 L15.2 5" {...s} />;
      case "network":
        return (
          <>
            <circle cx="10" cy="10" r="8" {...s} />
            <path d="M2 10 H18 M10 2 Q5 10 10 18 Q15 10 10 2" {...s} />
          </>
        );
      default:
        return (
          <path
            d="M2.2 5 Q2.2 3 4.2 3 H7.6 L9.4 4.8 H15.8 Q17.8 4.8 17.8 6.8 V15 Q17.8 17 15.8 17 H4.2 Q2.2 17 2.2 15 Z M2.2 7.6 H17.8"
            {...s}
          />
        );
    }
  })();
  return (
    <svg width={size} height={size} viewBox="0 0 20 20">
      {body}
    </svg>
  );
};

// ---------- small glyphs ----------

export const CloudDownload: React.FC<P> = ({ size = 17, color = "#9B9B9C" }) => (
  <svg width={size} height={size} viewBox="0 0 20 20">
    <path
      d="M6.2 14.4 Q2.2 14.4 2.2 11 Q2.2 8.2 5 7.7 Q5.6 3.6 9.6 3.6 Q12.8 3.6 14 6.6 Q18 6.6 18 10.6 Q18 14.4 14.2 14.4"
      fill="none"
      stroke={color}
      strokeWidth="1.25"
      strokeLinecap="round"
    />
    <path
      d="M10.1 9.4 V18 M7.6 15.5 L10.1 18 L12.6 15.5"
      fill="none"
      stroke={color}
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const SidebarCloud: React.FC<P> = ({ size = 18, color = "#868689" }) => (
  <svg width={size} height={size} viewBox="0 0 20 20">
    <path
      d="M5.8 15 Q2 15 2 11.8 Q2 9 4.8 8.6 Q5.3 4.6 9.4 4.6 Q12.5 4.6 13.7 7.4 Q18 7.3 18 11.3 Q18 15 14.4 15 Z"
      fill="none"
      stroke={color}
      strokeWidth="1.3"
    />
  </svg>
);

export const Chevron: React.FC<P & { dir?: "left" | "right" | "down"; weight?: number }> = ({
  size = 10,
  color = "#9B9B9C",
  dir = "right",
  weight = 1.4,
}) => {
  const d =
    dir === "right" ? "M3.5 1.5 L7 5 L3.5 8.5" : dir === "left" ? "M6.5 1.5 L3 5 L6.5 8.5" : "M1.5 3.5 L5 7 L8.5 3.5";
  return (
    <svg width={size} height={size} viewBox="0 0 10 10">
      <path d={d} fill="none" stroke={color} strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const ToolbarGlyph: React.FC<{ name: string; color?: string; size?: number }> = ({
  name,
  color = "#E8E8E8",
  size = 20,
}) => {
  const s = {
    fill: "none",
    stroke: color,
    strokeWidth: 1.75,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  const body = (() => {
    switch (name) {
      case "icons":
        return (
          <>
            <rect x="3" y="3" width="6" height="6" rx="1.6" {...s} />
            <rect x="11" y="3" width="6" height="6" rx="1.6" {...s} />
            <rect x="3" y="11" width="6" height="6" rx="1.6" {...s} />
            <rect x="11" y="11" width="6" height="6" rx="1.6" {...s} />
          </>
        );
      case "list":
        return (
          <>
            {[4.5, 10, 15.5].map((y) => (
              <React.Fragment key={y}>
                <circle cx="3.4" cy={y} r="1" fill={color} />
                <path d={`M7 ${y} H17.6`} {...s} />
              </React.Fragment>
            ))}
          </>
        );
      case "columns":
        return (
          <>
            <rect x="1.8" y="3.4" width="16.4" height="13.2" rx="2.6" {...s} />
            <path d="M7.4 3.4 V16.6 M12.6 3.4 V16.6" {...s} />
          </>
        );
      case "gallery":
        return (
          <>
            <rect x="1.8" y="2.6" width="16.4" height="10.6" rx="2" {...s} />
            {[2.4, 5.6, 8.8, 12, 15.2].map((x) => (
              <rect key={x} x={x} y="15.4" width="2.4" height="2.4" fill={color} />
            ))}
          </>
        );
      case "group":
        return (
          <>
            <path d="M1.5 1 H18.5 M1.5 10 H18.5" {...s} strokeWidth={1.4} />
            {[2, 8, 14].map((x) => (
              <React.Fragment key={x}>
                <rect x={x} y="3.3" width="4.4" height="4.4" rx="0.8" {...s} strokeWidth={1.3} />
                <rect x={x} y="12.6" width="4.4" height="4.4" rx="0.8" {...s} strokeWidth={1.3} />
              </React.Fragment>
            ))}
          </>
        );
      case "share":
        return (
          <>
            <path d="M10 1.6 V12 M6.4 5 L10 1.4 L13.6 5" {...s} />
            <path
              d="M7.2 7.6 H5.6 Q4 7.6 4 9.2 V16.6 Q4 18.2 5.6 18.2 H14.4 Q16 18.2 16 16.6 V9.2 Q16 7.6 14.4 7.6 H12.8"
              {...s}
            />
          </>
        );
      case "tag":
        return (
          <>
            <path
              d="M10.6 2.2 H16.2 Q17.8 2.2 17.8 3.8 V9.4 L9.4 17.8 Q8.4 18.8 7.4 17.8 L2.2 12.6 Q1.2 11.6 2.2 10.6 Z"
              {...s}
            />
            <circle cx="14.2" cy="5.8" r="1.2" {...s} strokeWidth={1.3} />
          </>
        );
      case "more":
        return (
          <>
            {[4, 10, 16].map((x) => (
              <circle key={x} cx={x} cy="10" r="1.45" fill={color} />
            ))}
          </>
        );
      case "search":
        return (
          <>
            <circle cx="8.4" cy="8.4" r="6" {...s} strokeWidth={1.8} />
            <path d="M12.8 12.8 L17.8 17.8" {...s} strokeWidth={1.9} />
          </>
        );
      case "rotate":
        return (
          <>
            <rect x="3.5" y="7" width="9.5" height="10.5" rx="1.2" {...s} strokeWidth={1.2} />
            <path d="M10 4 Q14.5 3.6 15.6 7.6 M15.6 7.6 L17 5.6 M15.6 7.6 L13.6 6.6" {...s} strokeWidth={1.2} />
          </>
        );
      case "markup":
        return (
          <>
            <circle cx="10" cy="10" r="8" {...s} strokeWidth={1.2} />
            <path d="M7 14.6 L10 5.2 L13 14.6 M8.1 11.4 H11.9" {...s} strokeWidth={1.2} />
          </>
        );
      case "moreCircle":
        return (
          <>
            <circle cx="10" cy="10" r="8" {...s} strokeWidth={1.2} />
            {[6.4, 10, 13.6].map((x) => (
              <circle key={x} cx={x} cy="10" r="1.05" fill={color} />
            ))}
          </>
        );
      default:
        return null;
    }
  })();
  return (
    <svg width={size} height={size} viewBox="0 0 20 20">
      {body}
    </svg>
  );
};

/** The large preview-pane document: page, folded corner, image glyph and the type label. */
export const BigDocument: React.FC<{ label: string; w?: number; font: string; kind?: string }> = ({
  label,
  w = 128,
  font,
  kind,
}) => {
  const id = useId("doc");
  const h = (w * 171) / 128;
  return (
    <svg width={w} height={h} viewBox="0 0 128 171">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F5F5F5" />
          <stop offset="1" stopColor="#EDEDED" />
        </linearGradient>
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DCDCDC" />
        </linearGradient>
      </defs>
      <path
        d="M4 0.5 H83 L127.5 45 V166 Q127.5 170.5 123 170.5 H5 Q0.5 170.5 0.5 166 V4 Q0.5 0.5 4 0.5 Z"
        fill={`url(#${id})`}
      />
      <path d="M83 0.5 V38 Q83 45 90 45 H127.5 Z" fill={`url(#${id}f)`} />
      {kind === "png" || kind === "image" || !kind ? (
        <>
          <rect x="31.5" y="61.5" width="65" height="49" rx="6" fill="none" stroke="#B8B8B8" strokeWidth="6" />
          <circle cx="51" cy="78" r="6.6" fill="#B8B8B8" />
          <path d="M34 108 L55 87 L66 98 L78 86 L94 104 L94 108 Z" fill="#B8B8B8" />
        </>
      ) : null}
      <text x="64" y="156.5" textAnchor="middle" fontFamily={font} fontSize="23.5" fill="#B4B4B4" fontWeight={400}>
        {label}
      </text>
    </svg>
  );
};
