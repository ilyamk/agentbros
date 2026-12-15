import React from "react";

/** Inline SVG glyphs drawn after the Codex desktop app's icons (2026-12-14 references), on a 20×20 grid. */
export type CodexIconName =
  | "compose"
  | "agent"
  | "review"
  | "plugins"
  | "more"
  | "search"
  | "folder"
  | "folderOpen"
  | "link"
  | "filter"
  | "sidebar"
  | "chevronLeft"
  | "chevronRight"
  | "chevronDown"
  | "share"
  | "list"
  | "panelRight"
  | "copy"
  | "thumbs"
  | "speaker"
  | "ellipsis"
  | "plus"
  | "mic"
  | "voice"
  | "stop"
  | "arrowUp"
  | "laptop"
  | "image"
  | "integration"
  | "terminal"
  | "edit"
  | "chat"
  | "usage";

const paths: Record<CodexIconName, React.ReactNode> = {
  compose: (
    <>
      <path d="M9.5 3.5H5.5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-4" />
      <path d="M14.6 3.2a1.6 1.6 0 0 1 2.2 2.2L10.6 11.6 8 12.2l.6-2.6z" />
    </>
  ),
  agent: (
    <>
      <path d="M10 3.2c1.3 0 2 .8 2.7 1.2 1 .1 2 .5 2.4 1.5.5.9.2 1.8.6 2.6.6.9.9 1.6.6 2.6-.3 1-1.1 1.4-1.4 2.2-.2 1-.7 1.9-1.7 2.3-1 .4-1.8 0-2.6.3-.8.4-1.5 1.1-2.6.9-1-.2-1.4-1-2.2-1.4-.9-.3-1.9-.4-2.4-1.3-.6-.9-.2-1.8-.5-2.7-.4-.8-1.1-1.4-.9-2.5.2-1 1-1.4 1.4-2.2.2-.9.4-1.9 1.4-2.4.9-.5 1.8 0 2.7-.3.8-.3 1.4-.9 2.5-.8z" />
      <path d="M6.8 10c.6-1 1.8-1 2.4 0M10.8 10c.6-1 1.8-1 2.4 0" />
    </>
  ),
  review: (
    <>
      <circle cx="5.5" cy="4.5" r="1.6" />
      <circle cx="5.5" cy="15.5" r="1.6" />
      <circle cx="14.5" cy="15.5" r="1.6" />
      <path d="M5.5 6.1v7.8M14.5 13.9V8.5a2.5 2.5 0 0 0-2.5-2.5H9.5M11.3 4l-2 2 2 2" />
    </>
  ),
  plugins: (
    <>
      <path d="M16.6 13.2A7 7 0 1 0 10 17h1.2" />
      <path d="M8.2 8.4l3.4 3.4M9.6 7l1-1M13 10.4l1-1M8.9 7.7l2.5-.2 1.1 1.1-.2 2.5-1 1-3.4-3.4zM7.6 12.4l1.3-1.3" />
    </>
  ),
  more: (
    <>
      <circle cx="6.3" cy="6.3" r="2.3" />
      <circle cx="13.7" cy="6.3" r="2.3" />
      <circle cx="6.3" cy="13.7" r="2.3" />
      <circle cx="13.7" cy="13.7" r="2.3" />
    </>
  ),
  search: (
    <>
      <circle cx="9" cy="9" r="5.6" />
      <path d="M13.2 13.2l3.6 3.6" />
    </>
  ),
  folder: (
    <path d="M2.8 6.2a1.8 1.8 0 0 1 1.8-1.8h3.1l1.8 1.8h5.9a1.8 1.8 0 0 1 1.8 1.8v6.2a1.8 1.8 0 0 1-1.8 1.8H4.6a1.8 1.8 0 0 1-1.8-1.8zM2.8 8.6h14.4" />
  ),
  folderOpen: (
    <path d="M2.8 13.8V6.2a1.8 1.8 0 0 1 1.8-1.8h3.1l1.8 1.8h5.1a1.8 1.8 0 0 1 1.8 1.8v.8M4.4 16h10.2a1.6 1.6 0 0 0 1.5-1l1.4-3.6a1.2 1.2 0 0 0-1.1-1.6H6.1a1.6 1.6 0 0 0-1.5 1L2.8 15.2" />
  ),
  link: (
    <>
      <path d="M8.6 11.4a3 3 0 0 0 4.2 0l2.3-2.3a3 3 0 0 0-4.2-4.2l-.9.9" />
      <path d="M11.4 8.6a3 3 0 0 0-4.2 0L4.9 10.9a3 3 0 0 0 4.2 4.2l.9-.9" />
    </>
  ),
  filter: <path d="M3.5 5.5h13M5.8 10h8.4M8.2 14.5h3.6" />,
  sidebar: (
    <>
      <rect x="2.8" y="4" width="14.4" height="12" rx="3" />
      <path d="M8 4v12" />
    </>
  ),
  chevronLeft: <path d="M12 4.5L6.5 10l5.5 5.5" />,
  chevronRight: <path d="M8 4.5l5.5 5.5L8 15.5" />,
  chevronDown: <path d="M5.5 8l4.5 4.5L14.5 8" />,
  share: (
    <path d="M10 12.2V3.4M6.6 6.6L10 3.2l3.4 3.4M5.4 10H4.6v4.4a2.2 2.2 0 0 0 2.2 2.2h6.4a2.2 2.2 0 0 0 2.2-2.2V10h-.8" />
  ),
  list: (
    <>
      <circle cx="5.4" cy="6.2" r="1.9" />
      <circle cx="5.4" cy="13.8" r="1.9" />
      <path d="M10 6.2h6.4M10 13.8h6.4" />
    </>
  ),
  panelRight: (
    <>
      <rect x="2.8" y="4" width="14.4" height="12" rx="3" />
      <path d="M13.6 7.2v5.6" />
    </>
  ),
  copy: (
    <>
      <rect x="2.8" y="6.6" width="10.6" height="10.6" rx="2.6" />
      <path d="M6.6 6.6V5.4a2.6 2.6 0 0 1 2.6-2.6h5.4a2.6 2.6 0 0 1 2.6 2.6v5.4a2.6 2.6 0 0 1-2.6 2.6h-1.2" />
    </>
  ),
  thumbs: (
    <>
      <path d="M3 8.2h2v4.6H3zM5 12.4l1.8.4h3.6a1.2 1.2 0 0 0 1.2-1.3l-.3-2.2a1.2 1.2 0 0 0-1.2-1h-2l.4-2.2c.1-.9-.4-1.6-1.2-1.6L5 8.4" />
      <path d="M17 11h-2V7h2zM15 7.4l-1.6-.4H11M13 11.5l-1 2.6c-.3.8-.9 1.4-1.7 1.4l.3-2.2" />
    </>
  ),
  speaker: (
    <>
      <path d="M3.6 8v4h2.6l4 3.4V4.6l-4 3.4z" />
      <path d="M13 7.6a3.4 3.4 0 0 1 0 4.8M15.4 5.6a6.2 6.2 0 0 1 0 8.8" />
    </>
  ),
  ellipsis: (
    <>
      <circle cx="4.6" cy="10" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="10" cy="10" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="15.4" cy="10" r="1.25" fill="currentColor" stroke="none" />
    </>
  ),
  plus: <path d="M10 3.6v12.8M3.6 10h12.8" />,
  mic: (
    <>
      <rect x="7.4" y="2.8" width="5.2" height="9" rx="2.6" />
      <path d="M4.8 9.6a5.2 5.2 0 0 0 10.4 0M10 14.8v2.6" />
    </>
  ),
  voice: <path d="M4.5 8.6v2.8M7.2 6.4v7.2M10 4v12M12.8 6.4v7.2M15.5 8.6v2.8" />,
  stop: <rect x="6" y="6" width="8" height="8" rx="1.2" fill="currentColor" stroke="none" />,
  arrowUp: <path d="M10 15.5V4.5M5.5 9L10 4.5 14.5 9" />,
  laptop: (
    <path d="M4.4 5.2a1.4 1.4 0 0 1 1.4-1.4h8.4a1.4 1.4 0 0 1 1.4 1.4v7.4H4.4zM2.4 12.6h15.2v1.2a1.6 1.6 0 0 1-1.6 1.6H4a1.6 1.6 0 0 1-1.6-1.6z" />
  ),
  image: (
    <>
      <rect x="3.2" y="3.2" width="13.6" height="13.6" rx="3" />
      <circle cx="12.4" cy="8" r="1.6" />
      <path d="M3.4 14l3.6-3.6 6.6 6.4" />
    </>
  ),
  integration: (
    <>
      <path d="M8 8H6.2a2.2 2.2 0 1 1 1.8-1.8zM12 8h1.8A2.2 2.2 0 1 0 12 6.2zM8 12H6.2A2.2 2.2 0 1 0 8 13.8zM12 12h1.8a2.2 2.2 0 1 1-1.8 1.8z" />
      <path d="M8 8v4M12 8v4M8 8h4M8 12h4" strokeOpacity={0} />
    </>
  ),
  terminal: (
    <>
      <rect x="2.8" y="3.8" width="14.4" height="12.4" rx="2.6" />
      <path d="M6.2 8l2.4 2-2.4 2M10.6 12.4h3.2" />
    </>
  ),
  edit: <path d="M13.4 3.6a1.8 1.8 0 0 1 2.6 2.6L7.4 14.8 4 15.6l.8-3.4z" />,
  chat: (
    <>
      <path d="M8.4 12.6H6.2l-2.8 2.2v-2.4A3.4 3.4 0 0 1 2.6 10V6.6a3.4 3.4 0 0 1 3.4-3.4h4.4a3.4 3.4 0 0 1 3.4 3.4" />
      <path d="M11.4 8.4h2.4a3.4 3.4 0 0 1 3.4 3.4v1.4a3.2 3.2 0 0 1-.9 2.3l.9 2.1-2.8-1.4h-3a3.4 3.4 0 0 1-3.4-3.4v-1a3.4 3.4 0 0 1 3.4-3.4z" />
    </>
  ),
  usage: (
    <>
      <circle cx="10" cy="10" r="8.2" strokeDasharray="44 8" />
      <path d="M10 6.4L13.6 10 10 13.6 6.4 10z" fill="currentColor" stroke="none" />
    </>
  ),
};

export const CodexIcon: React.FC<{
  name: CodexIconName | string;
  size?: number;
  color?: string;
  strokeWidth?: number;
  style?: React.CSSProperties;
}> = ({ name, size = 16, color = "currentColor", strokeWidth = 1.5, style }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ display: "block", color, ...style }}
  >
    {paths[name as CodexIconName] ?? paths.chat}
  </svg>
);

/** The Codex mark: a soft cloud around a `>_` prompt. */
export const CodexLogo: React.FC<{ size?: number; color?: string }> = ({ size = 48, color = "#5a5a5a" }) => (
  <svg
    width={size}
    height={size}
    viewBox="2.5 3 43 43"
    fill="none"
    stroke={color}
    strokeWidth={3}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ display: "block" }}
  >
    <path d="M24 5.5c3.4 0 5.6 1.9 7 3.6 2.6-.3 5.6.6 7.2 3.2 1.4 2.3 1.2 4.6.6 6.4 2 1.6 3.6 3.9 3.2 6.9-.4 2.9-2.4 4.6-4.4 5.5.2 2.4-.6 5.2-3.2 6.9-2.4 1.6-5 1.4-6.9.7-1.5 2-3.8 3.6-6.9 3.6-3.1 0-5.4-1.7-6.7-3.7-2.1.7-4.9.8-7.2-.8-2.4-1.7-3-4.4-2.9-6.8-2.1-1-4-2.9-4.2-5.8-.2-3 1.5-5.2 3.4-6.6-.6-1.9-.6-4.4.9-6.5 1.7-2.4 4.5-3.2 7-2.9 1.4-1.8 3.7-3.7 7-3.7z" />
    <path d="M16.6 19.4l4.4 4.6-4.4 4.6M25.6 29.6h6.6" />
  </svg>
);
