/**
 * Pure state and geometry of an open chat in the `telegram-lite` replica: threads, unread counts, drafts, the order of
 * the chat list, bubbles, date pills and the composer. TelegramLite.tsx draws from these and `telegramLiteLayout`
 * returns them as targets.
 *
 * Measured on window captures dated 2026-12-25 (Telegram Lite for macOS, night theme, window 1011 x 729 pt, and two 2x
 * crops): the header, its icons, the date pill, the outgoing bubble (its fill, padding, 430 pt limit, tail, time and
 * single tick), the selected row, the window title and the empty composer.
 *
 * NOT in those captures, drawn from memory of Telegram Desktop's public styles (chat.style, dialogs.style and the night
 * theme) and still to be checked against a screenshot: the incoming bubble, the gaps and corners of grouped bubbles,
 * sender names and avatars in groups, the double tick, the "Draft:" row, how the composer grows with wrapped text, and
 * the blue send icon that replaces the microphone once something is typed.
 */
import type { Box } from "../macos/kit";
import type { MacLocale } from "../macos/locale";
import { face, measure } from "../macos/text";

export const CHAT = {
  /** From the title bar's bottom. */
  headerH: 54,
  composerH: 46,
  size: 14.5,
  lineH: 17,
  timeSize: 13,
  /** Letter spacing the whole window inherits (TelegramLite's TRACKING). */
  tracking: -0.8,
  bubble: { side: 16.5, padX: 11, padY: 8, maxW: 430, radius: 16, small: 6, gap: 8, sameGap: 3, bottom: 10, meta: 12 },
  /** Incoming bubbles in a group stand right of the sender's avatar. */
  groupInset: 40,
  tick: { single: 12, double: 16, gap: 5 },
  pill: { h: 24, padX: 12, size: 14, lineH: 17 },
  field: { left: 51, right: 92, maxLines: 11 },
} as const;

/** One text for both languages, or one per language: a script shared by a Russian and an English take. */
export type TgText = string | { en: string; ru: string };
const textIn = (t: TgText, locale: MacLocale) => (typeof t === "string" ? t : t[locale]);

export type TgMessage = {
  from: "me" | "them";
  text: string;
  time: string;
  /** Starts a new day: the pill's text above the message ("December 3"). */
  date?: string;
  read?: boolean;
  sender?: string;
  /** A service line ("… created the group"), centred in a pill. */
  service?: boolean;
};
export type TgPlaced = TgMessage & { at: number };

export type TgChatInput = {
  id: string;
  kind: "user" | "group" | "channel" | "bot" | "saved";
  unread: number;
  read: boolean;
  messages?: TgMessage[];
};

export type TgChatEvent =
  | { type: "type"; at: number; text: TgText; duration?: number; framesPerChar?: number }
  | { type: "send"; at: number; time?: string }
  | { type: "message"; at: number; text: TgText; time?: string; chat?: string; sender?: TgText };

export type ChatsState = {
  /** The open chat's id. */
  chat?: string;
  messages: Record<string, TgPlaced[]>;
  unread: Record<string, number>;
  /** Unsent text per chat: it stays with its chat when another one opens. */
  drafts: Record<string, string>;
  /** Indices into the chats, top row first: a new message or a draft left behind brings its chat to the top. */
  order: number[];
  /** Characters are being typed right now (the caret does not blink). */
  typing: boolean;
};

type AnyEvent = { type: string; at: number };

/** Default typing speed in frames a character, the whatsapp-mac replica's. */
export const FRAMES_PER_CHAR = 1.6;

/** The chats at `frame`. Channels do not open: their pane (a Mute button instead of a composer) is not drawn. */
export const resolveChats = (
  input: { chats: TgChatInput[]; chat?: string; now: string; locale: MacLocale; script: AnyEvent[] },
  frame: number,
): ChatsState => {
  const messages: Record<string, TgPlaced[]> = {};
  const unread: Record<string, number> = {};
  const drafts: Record<string, string> = {};
  for (const c of input.chats) {
    const thread = c.messages ?? [];
    const lastIn = thread.map((m) => m.from).lastIndexOf("them");
    // An outgoing message was read once an answer followed it; after the last answer the chat's `read` says.
    messages[c.id] = thread.map((m, i) => ({ ...m, read: m.read ?? (i < lastIn || c.read), at: -1e6 }));
    unread[c.id] = c.unread;
  }
  const opens = (id: string | undefined) => input.chats.some((c) => c.id === id && c.kind !== "channel");
  let order = input.chats.map((_, i) => i);
  const toTop = (id: string) => {
    const i = input.chats.findIndex((c) => c.id === id);
    order = [i, ...order.filter((o) => o !== i)];
  };
  let chat = opens(input.chat) ? input.chat : undefined;
  if (chat) unread[chat] = 0;
  let typing = false;
  for (const raw of [...input.script].sort((a, b) => a.at - b.at)) {
    if (raw.at > frame) break;
    const e = raw as TgChatEvent | { type: "open"; at: number; chat?: string };
    switch (e.type) {
      case "open":
        if (e.chat === undefined || e.chat === chat || !opens(e.chat)) break;
        if (chat && drafts[chat]) toTop(chat);
        chat = e.chat;
        unread[chat] = 0;
        typing = false;
        break;
      case "type": {
        if (!chat) break;
        const chars = Array.from(textIn(e.text, input.locale));
        const d = Math.max(1, e.duration ?? chars.length * (e.framesPerChar ?? FRAMES_PER_CHAR));
        // Typing stops where the next chat event cuts in, so a draft keeps only what was typed by then.
        const until = nextCut(input.script, e.at, frame, (to) => to !== chat && opens(to));
        const t = Math.min(1, (until - e.at) / d);
        drafts[chat] = chars.slice(0, Math.round(chars.length * t)).join("");
        typing = t < 1;
        break;
      }
      case "send": {
        const text = chat ? (drafts[chat] ?? "").trim() : "";
        if (!chat || !text) break;
        messages[chat]!.push({ from: "me", text, time: e.time ?? input.now, read: false, at: e.at });
        drafts[chat] = "";
        typing = false;
        toTop(chat);
        break;
      }
      case "message": {
        const to = e.chat ?? chat;
        if (!to || !messages[to]) break;
        // An answer means what you wrote before it was read.
        messages[to] = messages[to].map((m) => (m.from === "me" ? { ...m, read: true } : m));
        messages[to].push({
          from: "them",
          text: textIn(e.text, input.locale),
          time: e.time ?? input.now,
          at: e.at,
          ...(e.sender ? { sender: textIn(e.sender, input.locale) } : {}),
        });
        if (to !== chat) unread[to] = (unread[to] ?? 0) + 1;
        toTop(to);
        break;
      }
    }
  }
  return { chat, messages, unread, drafts, order, typing };
};

/** The frame typing that started at `at` has run to: `frame`, or the send, chat change or new typing before it. */
const nextCut = (script: AnyEvent[], at: number, frame: number, leaves: (chat: string | undefined) => boolean) =>
  script.reduce(
    (cut, e) =>
      e.at > at &&
      e.at < cut &&
      (e.type === "send" || e.type === "type" || (e.type === "open" && leaves((e as { chat?: string }).chat)))
        ? e.at
        : cut,
    frame,
  );

// ---------- text ----------

/** A line's drawn width: the system font's advance with the window's letter spacing. */
export const textWidth = (text: string, size: number, weight = 400) =>
  Math.max(0, measure(text, face(size, weight)) + CHAT.tracking * Array.from(text).length);

/** Greedy wrap at spaces; a word wider than the line (a long link) breaks inside. */
export const wrapText = (text: string, size: number, width: number, weight = 400): string[] =>
  text.split("\n").flatMap((paragraph) => {
    const lines: string[] = [];
    let line = "";
    paragraph.split(" ").forEach((word, i) => {
      const next = i === 0 ? word : `${line} ${word}`;
      if (textWidth(next.trimEnd(), size, weight) <= width) {
        line = next;
        return;
      }
      if (i > 0) lines.push(line);
      line = "";
      for (const ch of Array.from(word)) {
        if (line && textWidth(line + ch, size, weight) > width) {
          lines.push(line);
          line = "";
        }
        line += ch;
      }
    });
    return [...lines, line];
  });

// ---------- the pane ----------

export type Pane = { x: number; w: number; headerBottom: number; composerTop: number; bottom: number };

export type Composer = { lines: string[]; h: number; field: Box; send: Box };

/** The composer grows a line at a time with the wrapped draft; past `maxLines` it keeps the end in view. */
export const composerOf = (draft: string, paneX: number, width: number, height: number): Composer => {
  const f = CHAT.field;
  const w = width - paneX - f.left - f.right;
  const all = draft ? wrapText(draft, CHAT.size, w) : [""];
  const lines = all.slice(-f.maxLines);
  const h = CHAT.composerH + (lines.length - 1) * CHAT.lineH;
  return {
    lines,
    h,
    field: [paneX + f.left - 4, height - h, w + 8, h],
    send: [width - 24.5 - 18, height - CHAT.composerH / 2 - 18, 36, 36],
  };
};

export type PaneItem =
  | { kind: "pill"; key: string; box: Box; lines: string[]; at: number }
  | {
      kind: "bubble";
      key: string;
      index: number;
      box: Box;
      lines: string[];
      message: TgPlaced;
      /** The last bubble of a run by the same person: it has the tail (and in a group the avatar). */
      tail: boolean;
      /** The first of a run: in a group it carries the sender's name. */
      first: boolean;
      name?: string;
      /** The sender's place among the thread's senders: a colour that does not depend on the language. */
      senderIndex: number;
    };

const metaWidth = (m: TgMessage) =>
  textWidth(m.time, CHAT.timeSize) +
  (m.from === "me" ? CHAT.tick.gap + (m.read ? CHAT.tick.double : CHAT.tick.single) : 0);

/** Bubbles and pills from the composer up, as a chat opens at its newest message; what the header hides is left out. */
export const paneItems = (thread: TgPlaced[], group: boolean, pane: Pane): PaneItem[] => {
  const b = CHAT.bubble;
  const inX = pane.x + b.side + (group ? CHAT.groupInset : 0);
  const right = pane.x + pane.w - b.side;
  const max = Math.min(b.maxW, right - inX - 40);
  const senders = [...new Set(thread.map((m) => m.sender ?? ""))];
  const out: PaneItem[] = [];
  let bottom = pane.composerTop - b.bottom;
  const pill = (key: string, text: string, at: number) => {
    const lines = wrapText(text, CHAT.pill.size, pane.w - 120, 600);
    const w = Math.max(...lines.map((l) => textWidth(l, CHAT.pill.size, 600))) + 2 * CHAT.pill.padX;
    const h = CHAT.pill.h + (lines.length - 1) * CHAT.pill.lineH;
    out.unshift({ kind: "pill", key, box: [pane.x + (pane.w - w) / 2, bottom - h, w, h], lines, at });
    bottom -= h + b.gap;
  };
  const sameRun = (a: TgPlaced | undefined, m: TgPlaced | undefined) =>
    Boolean(a && m && !a.service && !m.service && !m.date && a.from === m.from && a.sender === m.sender);
  for (let i = thread.length - 1; i >= 0 && bottom > pane.headerBottom; i--) {
    const m = thread[i]!;
    if (m.service) {
      pill(`service-${i}`, m.text, m.at);
    } else {
      const first = !sameRun(thread[i - 1], m);
      const tail = !sameRun(m, thread[i + 1]);
      const name = group && m.from === "them" && first ? m.sender : undefined;
      const lines = wrapText(m.text, CHAT.size, max - 2 * b.padX);
      const widths = lines.map((l) => textWidth(l, CHAT.size));
      const meta = metaWidth(m);
      const inline = widths[widths.length - 1]! + b.meta + meta <= max - 2 * b.padX;
      const inner = Math.max(
        ...widths,
        inline ? widths[widths.length - 1]! + b.meta + meta : meta,
        name ? textWidth(name, CHAT.size, 600) : 0,
      );
      const w = Math.ceil(inner + 2 * b.padX);
      const h = (lines.length + (inline ? 0 : 1) + (name ? 1 : 0)) * CHAT.lineH + 2 * b.padY;
      out.unshift({
        kind: "bubble",
        key: `message-${i}`,
        index: i,
        box: [m.from === "me" ? right - w : inX, bottom - h, w, h],
        lines,
        message: m,
        tail,
        first,
        name,
        senderIndex: senders.indexOf(m.sender ?? ""),
      });
      bottom -= h + (first ? b.gap : b.sameGap);
    }
    if (m.date) pill(`date-${i}`, m.date, m.at);
  }
  return out;
};
