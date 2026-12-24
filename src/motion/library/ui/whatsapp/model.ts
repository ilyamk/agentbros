/**
 * Pure state and geometry of the `whatsapp-mac` replica (WhatsApp for Mac 26.49.75, dark), measured on window captures
 * dated 2026-12-24 (window 1200 x 800 pt). Drawing (WhatsAppMac.tsx) and `whatsAppMacLayout` read these.
 */
import type { Box } from "../macos/kit";
import { face, measure, wrapLines } from "../macos/text";

export const W = {
  windowW: 1200,
  windowH: 800,
  sidebarW: 220,
  listW: 375,
  /** The chat pane's left edge: sidebar, list and the 1 pt divider. */
  paneX: 596,
  nav: { x: 10, w: 200, h: 32, iconCx: 32, textX: 50, countX: 204 },
  search: [236, 56, 343, 36] as Box,
  rows: { top: 110, h: 69, communityH: 76, x: 236, w: 343, avatarCx: 268, avatar: 48, textX: 302, right: 571 },
  header: { h: 56, avatarCx: 631, avatar: 36, nameX: 657 },
  composer: { h: 64, fieldX: 638, fieldH: 44, micD: 32 },
  bubble: { inX: 613, right: 1184, padX: 9, padY: 6, lineH: 16, size: 13, maxW: 362, gap: 10, sameGap: 3 },
} as const;

export const NAV = [
  { id: "chats", cy: 57 },
  { id: "updates", cy: 89 },
  { id: "communities", cy: 121 },
  { id: "calls", cy: 153 },
  { id: "starred", cy: 227 },
] as const;
export type NavId = (typeof NAV)[number]["id"];

export type WaMessage = { from: "me" | "them"; text: string; time: string; read?: boolean; sender?: string };
export type WaChat = {
  id: string;
  name: string;
  kind: "user" | "group" | "community";
  preview: string;
  time: string;
  unread: number;
  sent: "none" | "sent" | "read";
  color: string;
  messages: WaMessage[];
};

export type WhatsAppEvent =
  | { type: "open"; at: number; chat: string }
  | { type: "type"; at: number; text: string; duration?: number }
  | { type: "send"; at: number; time?: string }
  | { type: "receive"; at: number; text: string; time?: string; chat?: string }
  | { type: "read"; at: number }
  | { type: "hover"; at: number; target: string | null }
  | { type: "press"; at: number; target: string };

export type PlacedMessage = WaMessage & { at: number };
export type WhatsAppState = {
  chat?: string;
  draft: string;
  messages: Record<string, PlacedMessage[]>;
  unread: Record<string, number>;
  hover?: string;
  pressed?: string;
  pressT: number;
};

/** The window's state at `frame`: which chat is open, its draft and every message so far. */
export const resolveWhatsApp = (
  input: { chats: WaChat[]; chat?: string; now: string; hover?: string; script: WhatsAppEvent[] },
  frame: number,
): WhatsAppState => {
  const messages: Record<string, PlacedMessage[]> = {};
  const unread: Record<string, number> = {};
  for (const c of input.chats) {
    messages[c.id] = c.messages.map((m) => ({ ...m, at: -1e6 }));
    unread[c.id] = c.unread;
  }
  let chat = input.chat;
  if (chat) unread[chat] = 0;
  let draft = "";
  let hover = input.hover;
  let pressed: string | undefined;
  let pressAt = -1e9;
  for (const e of [...input.script].sort((a, b) => a.at - b.at)) {
    if (e.at > frame) break;
    switch (e.type) {
      case "open":
        if (messages[e.chat]) {
          chat = e.chat;
          unread[e.chat] = 0;
          draft = "";
        }
        break;
      case "type": {
        const chars = Array.from(e.text);
        const t = Math.min(1, (frame - e.at) / Math.max(1, e.duration ?? chars.length * 1.6));
        draft = chars.slice(0, Math.round(chars.length * t)).join("");
        break;
      }
      case "send":
        if (chat && draft) {
          messages[chat]!.push({ from: "me", text: draft, time: e.time ?? input.now, read: false, at: e.at });
          draft = "";
        }
        break;
      case "receive": {
        const to = e.chat ?? chat;
        if (to && messages[to]) {
          messages[to]!.push({ from: "them", text: e.text, time: e.time ?? input.now, at: e.at });
          if (to !== chat) unread[to] = (unread[to] ?? 0) + 1;
        }
        break;
      }
      case "read":
        if (chat) messages[chat] = messages[chat]!.map((m) => (m.from === "me" ? { ...m, read: true } : m));
        break;
      case "hover":
        hover = e.target ?? undefined;
        break;
      case "press":
        pressed = e.target;
        pressAt = e.at;
        break;
    }
  }
  return {
    chat,
    draft,
    messages,
    unread,
    hover,
    pressed,
    pressT: pressed ? Math.max(0, 1 - Math.abs(frame - pressAt - 2) / 5) : 0,
  };
};

export const rowBoxes = (chats: WaChat[]): Box[] => {
  let y: number = W.rows.top;
  return chats.map((c) => {
    const h = c.kind === "community" ? W.rows.communityH : W.rows.h;
    const box: Box = [W.rows.x, y, W.rows.w, h];
    y += h;
    return box;
  });
};

export type Bubble = { box: Box; lines: string[]; message: PlacedMessage; index: number; tail: boolean };

/** Width of the time and, on an outgoing message, its ticks. */
const metaW = (m: WaMessage) => measure(m.time, face(11)) + (m.from === "me" ? 20 : 0);

/** Bubbles from the bottom up, as the chat opens at its newest message; those above the header are left out. */
export const bubbleBoxes = (messages: PlacedMessage[], width: number, height: number): Bubble[] => {
  const b = W.bubble;
  const right = width - (W.windowW - b.right);
  const max = Math.min(b.maxW, right - b.inX - 60);
  const f = face(b.size);
  let bottom = height - W.composer.h - 8;
  const out: Bubble[] = [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!;
    const lines = m.text.split("\n").flatMap((p) => (p ? wrapLines(p, f, max - 2 * b.padX) : [""]));
    const widths = lines.map((l) => measure(l, f));
    const last = widths[widths.length - 1] ?? 0;
    const meta = metaW(m) + 12;
    const inline = last + meta <= max - 2 * b.padX;
    const inner = Math.max(...widths, inline ? last + meta : meta, m.sender ? measure(m.sender, face(b.size, 600)) : 0);
    const w = Math.ceil(inner + 2 * b.padX);
    const h = (lines.length + (inline ? 0 : 1) + (m.sender ? 1 : 0)) * b.lineH + 2 * b.padY - 1;
    const next = messages[i + 1];
    const tail = !next || next.from !== m.from;
    if (next) bottom -= tail ? b.gap : b.sameGap;
    const y = bottom - h;
    if (y + h < W.header.h) break;
    out.unshift({ box: [m.from === "me" ? right - w : b.inX, y, w, h], lines, message: m, index: i, tail });
    bottom = y;
  }
  return out;
};
