import React from "react";

/**
 * Glyphs of an open chat in the `telegram-lite` replica, redrawn from the window captures dated 2026-12-25 (simplified
 * drawings, not Telegram's icon files). `send` and the double tick are not in those captures: they follow Telegram
 * Desktop's look from memory. The captured composer also had a flame with "1m": that account's auto-delete setting,
 * left out here.
 */
export type ChatIconName = "search" | "call" | "info" | "more" | "attach" | "emoji" | "mic" | "send";

/** Drawn in a 24 pt box, stroked at 1.5 pt unless filled. */
const GLYPH: Record<ChatIconName, React.ReactNode> = {
  search: (
    <>
      <circle cx="10.4" cy="10.4" r="5.9" />
      <path d="M14.8 14.8l5 5" />
    </>
  ),
  call: (
    <path
      d="M6.1 4.2l2-.5c.6-.1 1.1.1 1.3.7l1 2.6c.2.5.1 1-.3 1.4L8.6 9.7c1.2 2.4 3.1 4.4 5.6 5.7l1.4-1.5c.4-.4.9-.5 1.4-.3l2.6 1.1c.5.2.8.7.7 1.3l-.5 2c-.2.9-1 1.6-1.9 1.6C10.4 19.6 4.4 13.6 4.4 6.1c0-.9.7-1.7 1.7-1.9z"
      fill="currentColor"
      stroke="none"
    />
  ),
  info: (
    <>
      <rect x="3.7" y="4.7" width="16.6" height="14.6" rx="2.6" />
      <path d="M14.5 4.7v14.6" />
    </>
  ),
  more: (
    <g fill="currentColor" stroke="none">
      <circle cx="12" cy="5.7" r="1.9" />
      <circle cx="12" cy="12" r="1.9" />
      <circle cx="12" cy="18.3" r="1.9" />
    </g>
  ),
  attach: (
    <path d="M19.3 11.2l-7.5 7.5a4.7 4.7 0 0 1-6.7-6.7l7.8-7.8a3.2 3.2 0 0 1 4.5 4.5l-7.5 7.5a1.6 1.6 0 0 1-2.3-2.3l6.7-6.7" />
  ),
  emoji: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M7.4 14.3c1 1.9 2.6 2.9 4.6 2.9s3.6-1 4.6-2.9" />
      <g fill="currentColor" stroke="none">
        <circle cx="8.7" cy="9.5" r="1.35" />
        <circle cx="15.3" cy="9.5" r="1.35" />
      </g>
    </>
  ),
  mic: (
    <>
      <rect x="8.3" y="1.5" width="7.4" height="12.8" rx="3.7" />
      <path d="M4.5 11.2a7.5 7.5 0 0 0 15 0M12 18.7v3.5" />
    </>
  ),
  send: (
    <path
      d="M3.2 4.3c-.3-.9.6-1.7 1.5-1.3l16.2 8.1c.8.4.8 1.4 0 1.8L4.7 21c-.9.4-1.8-.4-1.5-1.3l2.1-6 8.2-1.3c.4-.1.4-.7 0-.8l-8.2-1.3z"
      fill="currentColor"
      stroke="none"
    />
  ),
};

export const ChatIcon: React.FC<{ name: ChatIconName; cx: number; cy: number; color: string; size?: number }> = ({
  name,
  cx,
  cy,
  color,
  size = 22,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    style={{ position: "absolute", left: cx - size / 2, top: cy - size / 2, overflow: "visible", color }}
    fill="none"
    stroke="currentColor"
    strokeWidth={(1.5 * 24) / size}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {GLYPH[name]}
  </svg>
);

/** Sent (one check, 12 x 9 pt as captured) or read (two checks, 16 pt), its right edge at `right`. */
export const SentTicks: React.FC<{ right: number; cy: number; color: string; read: boolean }> = ({
  right,
  cy,
  color,
  read,
}) => {
  const w = read ? 16 : 12;
  return (
    <svg
      width={w}
      height={10}
      viewBox={`0 0 ${w} 10`}
      style={{ position: "absolute", left: right - w, top: cy - 5 }}
      fill="none"
      stroke={color}
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M0.8 5.3L4 8.7L11.2 1" />
      {read ? <path d="M7.3 8L8 8.7L15.2 1" /> : null}
    </svg>
  );
};

/** The corner a bubble grows at its sender's side, 6 pt out along the bubble's bottom edge. */
export const BubbleTail: React.FC<{ side: "left" | "right"; x: number; bottom: number; color: string }> = ({
  side,
  x,
  bottom,
  color,
}) => (
  <svg
    width={14}
    height={16}
    viewBox="0 0 14 16"
    style={{ position: "absolute", left: side === "right" ? x - 8 : x - 6, top: bottom - 16 }}
  >
    <path
      d="M0 0H8C8 8 9.5 13 13.6 15.3C14.2 15.7 13.9 16 13.3 16H0Z"
      fill={color}
      transform={side === "left" ? "translate(14 0) scale(-1 1)" : undefined}
    />
  </svg>
);
