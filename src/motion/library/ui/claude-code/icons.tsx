import React from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronRight as Chev,
  CodeXml,
  CornerDownLeft,
  Ellipsis,
  Folder,
  GitBranch,
  LaptopMinimal,
  List,
  Mic,
  Plug,
  Plus,
  Search,
  Share,
} from "lucide-react";

/** Inline SVG glyphs drawn to match the reference (lucide where the shape agrees). */
type P = { size?: number; color?: string; stroke?: number; style?: React.CSSProperties };

const svg = (size: number, children: React.ReactNode, style?: React.CSSProperties) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ display: "block", ...style }}>
    {children}
  </svg>
);

export const IconNew = ({ size = 17, color = "currentColor", stroke = 1.6 }: P) => (
  <Plus size={size} color={color} strokeWidth={stroke * (24 / size)} absoluteStrokeWidth={false} />
);
export const IconSearch = ({ size = 17, color = "currentColor", stroke = 1.6 }: P) => (
  <Search size={size} color={color} strokeWidth={stroke * (24 / size)} />
);
export const IconProjects = ({ size = 17, color = "currentColor", stroke = 1.6 }: P) =>
  svg(
    size,
    <g stroke={color} strokeWidth={stroke * (24 / size)} strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 3h8" />
      <path d="M5.5 6.5h13" />
      <rect x="3.5" y="10" width="17" height="11" rx="3" />
    </g>,
  );
export const IconArtifacts = ({ size = 17, color = "currentColor", stroke = 1.6 }: P) =>
  svg(
    size,
    <g stroke={color} strokeWidth={stroke * (24 / size)} strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 3.6 15.6 2.8a2.4 2.4 0 0 1 2.8 2l1.9 10.4a2.4 2.4 0 0 1-1.9 2.8L16 18.5" />
      <rect x="3.5" y="6" width="12" height="15.5" rx="2.6" />
    </g>,
  );
export const IconPlugins = ({ size = 17, color = "currentColor", stroke = 1.6 }: P) => (
  <Plug size={size} color={color} strokeWidth={stroke * (24 / size)} style={{ transform: "rotate(45deg)" }} />
);
export const IconMore = ({ size = 17, color = "currentColor", stroke = 1.6 }: P) => (
  <Ellipsis size={size} color={color} strokeWidth={stroke * 1.3 * (24 / size)} />
);
export const IconCode = ({ size = 17, color = "currentColor", stroke = 1.6 }: P) => (
  <CodeXml size={size} color={color} strokeWidth={stroke * (24 / size)} />
);
export const IconChatSearch = ({ size = 18, color = "currentColor", stroke = 1.6 }: P) =>
  svg(
    size,
    <g stroke={color} strokeWidth={stroke * (24 / size)} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12.5 19.4A8.5 8.5 0 1 1 20.4 11" />
      <path d="M5.2 16.6 3.5 21l4.2-1.6" />
      <circle cx="17.3" cy="17.3" r="3.4" />
      <path d="m19.8 19.8 1.7 1.7" />
    </g>,
  );
export const IconSidebar = ({ size = 18, color = "currentColor", stroke = 1.6 }: P) =>
  svg(
    size,
    <g stroke={color} strokeWidth={stroke * (24 / size)} strokeLinecap="round">
      <rect x="2.5" y="4" width="19" height="16" rx="3" />
      <path d="M7 9v6" />
    </g>,
  );
export const IconPanelRight = ({ size = 18, color = "currentColor", stroke = 1.7 }: P) =>
  svg(
    size,
    <g stroke={color} strokeWidth={stroke * (24 / size)} strokeLinecap="round">
      <rect x="2.5" y="3.5" width="19" height="17" rx="3.5" />
      <path d="M16 8v8" strokeWidth={3.2} />
    </g>,
  );
export const IconBack = ({ size = 18, color = "currentColor", stroke = 1.7 }: P) => (
  <ChevronLeft size={size} color={color} strokeWidth={stroke * (24 / size)} />
);
export const IconForward = ({ size = 18, color = "currentColor", stroke = 1.7 }: P) => (
  <ChevronRight size={size} color={color} strokeWidth={stroke * (24 / size)} />
);
export const IconChevronDown = ({ size = 12, color = "currentColor", stroke = 1.5 }: P) => (
  <ChevronDown size={size} color={color} strokeWidth={stroke * (24 / size)} />
);
export const IconChevronRight = ({ size = 12, color = "currentColor", stroke = 1.5 }: P) => (
  <Chev size={size} color={color} strokeWidth={stroke * (24 / size)} />
);
/** Footer branch chip: the standard git-branch glyph. */
export const IconBranch = ({ size = 15, color = "currentColor", stroke = 1.5 }: P) => (
  <GitBranch size={size} color={color} strokeWidth={stroke * (24 / size)} />
);
/** Sidebar session glyph: a stem from a top-left node curving into a bottom-right node. */
export const IconSessionBranch = ({ size = 15, color = "currentColor", stroke = 1.5 }: P) =>
  svg(
    size,
    <g stroke={color} strokeWidth={stroke * (24 / size)} strokeLinecap="round" fill="none">
      <circle cx="6" cy="5" r="2.6" />
      <circle cx="18" cy="18" r="2.6" />
      <path d="M6 7.6V11c0 4 3 7 7 7h2.4" />
    </g>,
  );
export const IconFolder = ({ size = 16, color = "currentColor", stroke = 1.4 }: P) => (
  <Folder size={size} color={color} strokeWidth={stroke * (24 / size)} />
);
export const IconLaptop = ({ size = 16, color = "currentColor", stroke = 1.4 }: P) => (
  <LaptopMinimal size={size} color={color} strokeWidth={stroke * (24 / size)} />
);
export const IconShare = ({ size = 18, color = "currentColor", stroke = 1.6 }: P) => (
  <Share size={size} color={color} strokeWidth={stroke * (24 / size)} />
);
export const IconList = ({ size = 18, color = "currentColor", stroke = 1.6 }: P) => (
  <List size={size} color={color} strokeWidth={stroke * (24 / size)} />
);
export const IconMic = ({ size = 18, color = "currentColor", stroke = 1.5 }: P) => (
  <Mic size={size} color={color} strokeWidth={stroke * (24 / size)} />
);
export const IconReturn = ({ size = 18, color = "currentColor", stroke = 1.8 }: P) => (
  <CornerDownLeft size={size} color={color} strokeWidth={stroke * (24 / size)} />
);
export const IconPlus = ({ size = 17, color = "currentColor", stroke = 1.5 }: P) => (
  <Plus size={size} color={color} strokeWidth={stroke * (24 / size)} />
);

/** Grey filled circle with a dark tick: a completed task. */
export const CheckCircle = ({
  size = 15,
  color = "#9c9c9c",
  tick = "#191919",
  pop = 1,
}: {
  size?: number;
  color?: string;
  tick?: string;
  pop?: number;
}) => (
  <svg width={size} height={size} viewBox="0 0 16 16" style={{ display: "block", transform: `scale(${pop})` }}>
    <circle cx="8" cy="8" r="7.5" fill={color} />
    <path
      d="M4.6 8.3 7 10.6l4.4-5"
      fill="none"
      stroke={tick}
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** Empty ring: a pending task. */
export const PendingCircle = ({ size = 15, color = "#ebebeb" }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" style={{ display: "block" }}>
    <circle cx="8" cy="8" r="6.6" fill="none" stroke={color} strokeWidth="1.5" />
  </svg>
);

/** A ring with a turning arc; `angle` in degrees comes from the frame. */
export const Spinner = ({
  size = 15,
  color = "#ebebeb",
  track = "rgba(255,255,255,0.18)",
  angle = 0,
  width = 1.5,
  arc = 0.3,
}: {
  size?: number;
  color?: string;
  track?: string;
  angle?: number;
  width?: number;
  arc?: number;
}) => {
  const r = 8 - width / 2 - 0.6;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" style={{ display: "block" }}>
      <circle cx="8" cy="8" r={r} fill="none" stroke={track} strokeWidth={width} />
      <circle
        cx="8"
        cy="8"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        strokeDasharray={`${c * arc} ${c}`}
        transform={`rotate(${angle - 90} 8 8)`}
      />
    </svg>
  );
};
