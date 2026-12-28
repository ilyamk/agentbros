import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { z } from "zod";
import { Label, SYSTEM_FONT, TrafficLights, abs, mix, type Box } from "./macos/kit";
import { MAC_LOCALES, textOf, type MacLocale } from "./macos/locale";
import { Bookmark, CheckMark, Icon, KindGlyph, ReadTick, type TgIcon } from "./telegram/icons";
import { BubbleTail, ChatIcon, SentTicks } from "./telegram/chat-icons";
import { CHAT, composerOf, paneItems, textWidth, type Pane, type PaneItem, type TgPlaced } from "./telegram/chat";
import {
  PROGRESS_ABOUT_LINES,
  TELEGRAM_VERSION,
  TG_LABELS,
  fill,
  limitText,
  membersText,
  totalSizeText,
} from "./telegram/labels";
import {
  ADVANCED_ROWS,
  EXPORT_OPTIONS,
  FORMATS,
  MENU,
  MENU_ITEMS,
  menuTarget,
  type MenuItem,
  SETTINGS_ITEMS,
  SET,
  T,
  TICK_PRESETS,
  activeView,
  advancedBottom,
  canStart,
  exportRows,
  exportViewH,
  isForced,
  layerX,
  onlyMyOf,
  overallOf,
  panelOrigin,
  progressBarY,
  resolveTelegram,
  sizeFraction,
  type ExportOption,
  type ExportRow,
  type ExportTicks,
  type TelegramInput,
  type TelegramState,
} from "./telegram/model";

/**
 * TelegramLite: a pixel-faithful replica of Telegram Lite 7.4.7 for macOS (the Mac App Store build of Telegram
 * Desktop) in its night theme, rebuilt from window captures dated 2026-12-19 (window 1005 x 726 pt) and the
 * owner's 2x captures of the export dialog and its progress dated 2026-12-08.
 *
 * - The main window: title bar, chat list (search, demo chats with initials avatars, previews, times, unread
 *   badges) and "Select a chat to start messaging".
 * - Settings (Telegram Lite ▸ Preferences…): the layer with the demo account, its sections and interface scale;
 *   Advanced with every section down to "Export Telegram data", scrollable.
 * - Export Your Data: every section, each tick and radio as data (`ticks`, `preset: "live" | "okko"`), the
 *   "Only my messages" sub-ticks (forced and greyed for public groups and channels), the size limit slider and
 *   the format radios, scrollable; then Exporting your data (Chats n / N, the chat's messages, Stop) and the
 *   finished state (Data export completed, totals, Show my data). The finished state follows Telegram Desktop's
 *   source (export_view_progress.cpp, export_view_content.cpp, read 2026-12-19); no screenshot of it exists.
 * - An open chat (`view: "chat"`, `chat`, or a click on a row): the selected row, the header with "last seen", date
 *   pills, bubbles with times and ticks, and the composer, where text is typed, wraps, and stays unsent until a `send`.
 *   Rebuilt from window captures dated 2026-12-25; telegram/chat.ts lists what those captures did not show and was
 *   drawn from memory of Telegram Desktop's public styles (the incoming bubble, the blue send icon and others).
 * - `locale`: "en" or "ru": Telegram's own strings (telegram/labels.ts names each one's key).
 * - Motion is a frame-pure `script` (30 fps): openSettings, open (advanced), back, closeSettings, scroll,
 *   openExport, toggle, format, sizeLimit, cancelExport, startExport, progress, finish, closeExport, hover,
 *   press; in chats open (chat), type, send, message. `telegramLiteLayout(props, frame)` returns boxes with
 *   locale-independent names.
 * - Demo data only: avatars are initials on Telegram's gradients, no photos.
 */

const AVATAR_COLORS = ["red", "orange", "violet", "green", "cyan", "blue", "pink"] as const;
/** Telegram Desktop's userpic gradients (top, bottom). */
const GRADIENT: Record<(typeof AVATAR_COLORS)[number], [string, string]> = {
  red: ["#FF845E", "#D45246"],
  orange: ["#FEBB5B", "#F68136"],
  violet: ["#B694F9", "#6C61DF"],
  green: ["#9AD164", "#46BA43"],
  cyan: ["#53EDD6", "#28C9B7"],
  blue: ["#5BCBE3", "#359AD4"],
  pink: ["#FF8AAC", "#D95574"],
};

const messageSchema = z.object({
  from: z.enum(["me", "them"]),
  text: z.string(),
  time: z.string().default(""),
  date: z.string().optional().describe("First message of a day: the pill above it ('December 3', '3 декабря')"),
  read: z
    .boolean()
    .optional()
    .describe("Outgoing: two ticks when read, one when sent (default: read if answered, else the chat's `read`)"),
  sender: z.string().optional().describe("Group chats: who wrote it"),
  service: z.boolean().optional().describe("A service line in a pill ('… created the group'), not a bubble"),
});

const SEEN = {
  online: TG_LABELS.online,
  recently: TG_LABELS.lastSeenRecently,
  week: TG_LABELS.lastSeenWeek,
  month: TG_LABELS.lastSeenMonth,
} as const;

const chatSchema = z.object({
  id: z.string().describe("Locale-independent id: layout target chat.<id>"),
  name: z.string(),
  kind: z.enum(["user", "group", "channel", "bot", "saved"]).default("user"),
  preview: z.string().default(""),
  sender: z.string().optional().describe("Group sender shown before the preview, in the accent colour"),
  time: z.string().default(""),
  unread: z.number().int().min(0).default(0),
  muted: z.boolean().default(false).describe("Muted chats have a grey unread badge"),
  read: z.boolean().default(false).describe("Outgoing last message: a read tick before the time"),
  service: z.boolean().default(false).describe("Service preview in the accent colour ('You joined this channel')"),
  color: z.enum(AVATAR_COLORS).default("blue"),
  messages: z
    .array(messageSchema)
    .optional()
    .describe("The thread, oldest first; the row's last line, sender and ticks come from it unless `preview` is set"),
  seen: z
    .string()
    .optional()
    .describe("Header line: online, recently (default), week, month, or ready text such as 'last seen at 10:42'"),
  members: z.number().int().min(1).optional().describe("Group header: '3 members'"),
  listed: z
    .boolean()
    .optional()
    .describe("false: no row in the chat list, as for a person never written to and opened from a group"),
});

/** Demo chats only: invented names, no photos. */
const DEMO_CHATS: z.input<typeof chatSchema>[] = [
  {
    id: "design",
    name: "Design Team",
    kind: "group",
    sender: "Jordan",
    preview: "Final mockups are in the shared folder",
    time: "16:03",
    unread: 12,
    color: "violet",
  },
  {
    id: "updates",
    name: "Product Updates",
    kind: "channel",
    preview: "Release notes for version 2.4 are live",
    time: "16:03",
    unread: 3,
    color: "blue",
  },
  {
    id: "assistant",
    name: "Northwind Assistant",
    kind: "bot",
    preview: "Your weekly report is ready to download",
    time: "Thu",
    unread: 2,
    muted: true,
    color: "cyan",
  },
  {
    id: "jordan",
    name: "Jordan Lee",
    preview: "Sounds good, see you at three!",
    time: "12/4/26",
    read: true,
    color: "orange",
  },
  { id: "saved", name: "Saved Messages", kind: "saved", color: "blue" },
  {
    id: "studio",
    name: "Studio News",
    kind: "channel",
    preview: "You joined this channel",
    service: true,
    time: "12/3/26",
    color: "red",
  },
  { id: "taylor", name: "Taylor Kim", preview: "Thanks for the photos from Saturday", time: "12/3/26", color: "green" },
  { id: "sam", name: "Sam Rivera", preview: "Let's catch up next week", time: "12/3/26", read: true, color: "pink" },
  {
    id: "books",
    name: "Riverside Books",
    kind: "channel",
    preview: "New arrivals this week",
    time: "12/2/26",
    color: "orange",
  },
  { id: "casey", name: "Casey Brooks", preview: "The tickets are booked", time: "12/1/26", color: "blue" },
];

const at = z.number().min(0).describe("Frame (30 fps) at which the event happens");
const duration = z.number().min(1).optional().describe("Transition length in frames");

const optionIds = [...EXPORT_OPTIONS, "onlyMy.privateGroups", "onlyMy.privateChannels"] as [string, ...string[]];

const eitherText = z
  .union([z.string(), z.object({ en: z.string(), ru: z.string() })])
  .describe("Text, or { en, ru }: the replica takes its locale's");

const scrollTo = z
  .union([z.number().min(0), z.string().min(1)])
  .describe("Points, 'end', or a row id brought to the top (export: chats, media, other, format or an option id)");

export const telegramLiteEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("openMenu"), at, duration }).describe("Click the ☰ button: the main menu slides in"),
  z.object({ type: z.literal("closeMenu"), at, duration }).describe("Close the main menu (a click outside it)"),
  z
    .object({ type: z.literal("openSettings"), at, duration })
    .describe("Settings in the main menu, or Telegram Lite ▸ Preferences…: the Settings layer"),
  z
    .object({
      type: z.literal("open"),
      at,
      duration,
      page: z.literal("advanced").optional(),
      chat: z.string().optional(),
    })
    .describe("Open Advanced (page), or a chat by its id (chat): its unread badge clears, a draft left behind stays"),
  z
    .object({
      type: z.literal("type"),
      at,
      duration,
      text: eitherText,
      framesPerChar: z.number().positive().optional(),
    })
    .describe("Type `text` into the open chat's composer (1.6 frames a character unless told); it is not sent"),
  z
    .object({ type: z.literal("send"), at, duration, time: z.string().optional() })
    .describe("Send the typed text: an outgoing bubble with one tick"),
  z
    .object({
      type: z.literal("message"),
      at,
      duration,
      text: eitherText,
      time: z.string().optional(),
      chat: z.string().optional(),
      sender: eitherText.optional(),
    })
    .describe("A message arrives in `chat` (default: the open one); a closed chat gets an unread badge"),
  z.object({ type: z.literal("back"), at, duration }).describe("Back from Advanced to Settings"),
  z.object({ type: z.literal("closeSettings"), at, duration }).describe("Close the Settings layer"),
  z
    .object({ type: z.literal("scroll"), at, duration, to: scrollTo })
    .describe("Scroll the open page (Advanced, or the export dialog) to `to`: points, 'end', or a row id at the top"),
  z
    .object({ type: z.literal("openExport"), at, duration })
    .describe("Click 'Export Telegram data': Settings closes and the export window opens"),
  z
    .object({ type: z.literal("toggle"), at, duration, option: z.enum(optionIds) })
    .describe("Click a tick: an option id or onlyMy.<privateGroups|privateChannels>"),
  z.object({ type: z.literal("format"), at, duration, value: z.enum(FORMATS) }).describe("Pick a format radio"),
  z.object({ type: z.literal("sizeLimit"), at, duration, mb: z.number().min(1) }).describe("Set the size limit"),
  z.object({ type: z.literal("cancelExport"), at, duration }).describe("Cancel: the export window closes"),
  z.object({ type: z.literal("startExport"), at, duration }).describe("Export: the window shows the progress"),
  z
    .object({
      type: z.literal("progress"),
      at,
      duration,
      chat: z.number().int().min(1).optional(),
      chats: z.number().int().min(1).optional(),
      name: z.string().optional(),
      messages: z.number().int().min(0).optional(),
      total: z.number().int().min(0).optional(),
      overall: z.number().min(0).max(1).optional(),
    })
    .describe("Update the progress rows (bars ease to the new values)"),
  z
    .object({
      type: z.literal("finish"),
      at,
      duration,
      files: z.number().int().min(0).optional(),
      sizeMb: z.number().min(0).optional(),
    })
    .describe("The export completes: totals and Show my data"),
  z.object({ type: z.literal("closeExport"), at, duration }).describe("Close the export window (its ×)"),
  z
    .object({ type: z.literal("hover"), at, duration, target: z.string().nullable() })
    .describe("Hover highlight on a layout target; null clears"),
  z.object({ type: z.literal("press"), at, duration, target: z.string() }).describe("Momentary pressed state"),
]);

const ticksSchema = z
  .object({
    checked: z.partialRecord(z.enum(EXPORT_OPTIONS), z.boolean()).optional(),
    onlyMy: z.object({ privateGroups: z.boolean().optional(), privateChannels: z.boolean().optional() }).optional(),
    sizeLimitMb: z.number().min(1).optional(),
    format: z.enum(FORMATS).optional(),
  })
  .describe(
    "Ticks laid over the preset: checked.<option>, onlyMy.<privateGroups|privateChannels>, sizeLimitMb, format",
  );

export const telegramLiteSchema = z.object({
  width: z.number().min(760).default(T.windowW).describe("Window width in points (reference: 1005)"),
  height: z.number().min(600).default(T.windowH).describe("Window height in points (reference: 726)"),
  scale: z.number().positive().default(1).describe("Uniform scale of the whole window"),
  shadow: z.boolean().default(true).describe("Draw the window shadows"),
  active: z.boolean().default(true).describe("Key window: coloured traffic lights"),
  locale: z.enum(MAC_LOCALES).default("en").describe("Interface language: en or ru (Telegram's own strings)"),
  account: z
    .object({
      name: z.string(),
      phone: z.string(),
      username: z.string(),
      color: z.enum(AVATAR_COLORS).default("violet"),
    })
    .default({ name: "Alex Morgan", phone: "+1 555 010 0199", username: "@demo_alex", color: "violet" })
    .describe("The signed-in demo account (Settings header, search field avatar, window title)"),
  chats: z
    .array(chatSchema)
    .default(() => DEMO_CHATS.map((c) => chatSchema.parse(c)))
    .describe("Chat list, top first (demo data)"),
  view: z
    .enum(["chats", "menu", "settings", "advanced", "export", "progress", "done", "chat"])
    .default("chats")
    .describe(
      "Start state: the chat list, the main menu, Settings, Advanced, the export dialog, its progress, the finished export or an open chat",
    ),
  chat: z.string().optional().describe("The chat open at frame 0 (view chat: the first one unless set)"),
  now: z.string().optional().describe("Time on messages the script sends or receives, and on drafts (11:00)"),
  preset: z
    .enum(["live", "okko"])
    .default("live")
    .describe(
      "Export ticks: Telegram's defaults (live) or what an OKKO lesson needs (okko: all chats, full history, JSON)",
    ),
  ticks: ticksSchema.default({}),
  advancedScroll: scrollTo
    .default("end")
    .describe("Advanced's scroll at frame 0 (points, or the end with 'Export Telegram data')"),
  exportScroll: scrollTo
    .default(0)
    .describe("The export dialog's scroll at frame 0 (points, or the end with the format radios)"),
  progress: z
    .object({
      chat: z.number().int().min(1),
      chats: z.number().int().min(1),
      name: z.string(),
      messages: z.number().int().min(0),
      total: z.number().int().min(0),
      overall: z.number().min(0).max(1).optional(),
    })
    .default({ chat: 1, chats: 11, name: "Design Team", messages: 700, total: 23357, overall: 0.33 })
    .describe("The progress rows: Chats chat / chats, the chat's name and messages / total"),
  done: z
    .object({ files: z.number().int().min(0), sizeMb: z.number().min(0) })
    .default({ files: 4, sizeMb: 61.4 })
    .describe("The finished export's totals"),
  hover: z.string().optional().describe("Initial hover target"),
  script: z.array(telegramLiteEventSchema).default([]).describe("Timed events (30 fps), applied in order of `at`"),
});

export type TelegramLiteProps = z.input<typeof telegramLiteSchema>;
export const telegramLiteDefaults: z.output<typeof telegramLiteSchema> = telegramLiteSchema.parse({});
type Parsed = z.output<typeof telegramLiteSchema>;

const ticksOf = (p: Parsed): ExportTicks => {
  const base = TICK_PRESETS[p.preset];
  return {
    checked: { ...base.checked, ...(p.ticks.checked ?? {}) } as ExportTicks["checked"],
    onlyMy: {
      privateGroups: p.ticks.onlyMy?.privateGroups ?? base.onlyMy.privateGroups,
      privateChannels: p.ticks.onlyMy?.privateChannels ?? base.onlyMy.privateChannels,
    },
    sizeLimitMb: p.ticks.sizeLimitMb ?? base.sizeLimitMb,
    format: p.ticks.format ?? base.format,
  };
};

const nowOf = (p: Parsed) => p.now ?? "11:00";

const toInput = (p: Parsed): TelegramInput => ({
  width: p.width,
  height: p.height,
  view: p.view,
  locale: p.locale,
  ticks: ticksOf(p),
  advancedScroll: p.advancedScroll,
  exportScroll: p.exportScroll,
  progress: p.progress,
  done: p.done,
  chats: p.chats,
  chat: p.chat ?? (p.view === "chat" ? p.chats.find((c) => c.kind !== "channel")?.id : undefined),
  now: nowOf(p),
  script: p.script as TelegramInput["script"],
  hover: p.hover,
});

/** Night theme colours, sampled from the references. */
const C = {
  menuHover: "#252E3B",
  menuLine: "#121920",
  title: "#212935",
  titleText: "#6C767F",
  bg: "#19212A",
  chatArea: "#0E1621",
  divider: "#0C121A",
  search: "#262F3C",
  searchText: "#6F7882",
  text: "#F5F5F5",
  bold: "#EBEBEB",
  sub: "#748397",
  preview: "#8291A2",
  time: "#8996A6",
  accent: "#5E87BC",
  link: "#7BB0ED",
  linkSoft: "#83B7F0",
  badge: "#5E87BC",
  badgeMuted: "#3E4A57",
  border: "#536174",
  track: "#394553",
  band: "#252F3B",
  toggleOff: "#6E7884",
  icon: "#DDE2E8",
  close: "#757E86",
  attention: "#D94949",
  pill: "#1C2631",
  scrollTrack: "#313840",
  scrollThumb: "#74797E",
};

/** Colours of an open chat, sampled from the 2026-12-25 captures; `*` are Telegram's night theme from memory. */
const K = {
  selected: "#345076",
  selectedText: "#F9FCFF",
  header: "#19222B",
  headerLine: "#111820",
  name: "#F5F5F5",
  status: "#7F8C9D",
  icon: "#737C86",
  out: "#345076",
  outText: "#EFF5FD",
  outMeta: "#8CADD3",
  tick: "#7FC1FA",
  pill: "#1F2B37",
  placeholder: "#59636D",
  caret: "#E6EAEE",
  in: "#1B2633", // *
  inMeta: "#6D7F8F", // *
  send: "#5E9EDB", // *
  draft: "#E0605F", // *
};

/**
 * Telegram draws the system font about 10% narrower than a browser does at the same cap height (every measured
 * line: 0.89–0.91), so every glyph is tracked in by 0.8 pt (0.6 pt in the larger titles) to keep line lengths and
 * wraps. Set once on the window and inherited.
 */
const TRACKING = -0.8;

/** Type sizes (points) fitted to the references' cap heights and line widths. */
const F = {
  windowTitle: 13,
  chatName: 15,
  chatText: 14.5,
  time: 13.5,
  search: 15,
  panelTitle: 18.5,
  option: 15.5,
  about: 14,
  header: 16.5,
  button: 15.5,
  progress: 15.5,
  progressAbout: 15.5,
  bigButton: 16.5,
  layerTitle: 17,
  item: 15,
  section: 15,
};

// ---------- layout ----------

const inView = (top: number, h: number, viewTop: number, viewBottom: number): [number, number] | null => {
  const t = Math.max(top, viewTop);
  const e = Math.min(top + h, viewBottom);
  return e - t > 6 ? [t, e - t] : null;
};

/** Export buttons: the text's right edges and widths per locale (defaultBoxButton: 16 pt either side). */
const BUTTONS = {
  en: { start: [296, 42], cancel: [213.5, 43.5] },
  ru: { start: [225, 113], cancel: [132.5, 53.5] },
} as const;

/**
 * Boxes `[x, y, w, h]` in CSS pixels from the window's top-left at `frame`. Chat list: close, minimize, zoom,
 * menu, search, chat.<id>. Settings: settings.<search|more|close>, settings.<myAccount|notifications|privacy|
 * chatSettings|folders|advanced|devices|battery|language|scale|faq>. Advanced: advanced.back, advanced.close,
 * advanced.<row> (exportData, experimental, connectionType…; rows in view only). Export dialog: export, export.close,
 * export.cancel, export.start, export.<option>, export.onlyMy.<privateGroups|privateChannels> (the public ones are
 * forced and disabled), export.format.<html|json|both>, export.sizeLimit (rows in view only). Progress: progress,
 * progress.close, progress.stop. Done: done, done.close, done.show. While a layer or the export window is up
 * only its boxes are returned. With a chat open also header, header.<search|call|info|menu>, message.<i> (its index in
 * the thread, in view only), message.last, attach, composer (the text field, growing with its lines), composer.emoji
 * and send (the microphone until something is typed).
 */
export const telegramLiteLayout = (props: TelegramLiteProps = {}, frame = 0): Record<string, Box> => {
  const p = telegramLiteSchema.parse(props);
  const s = resolveTelegram(toInput(p), frame);
  const k = p.scale;
  const out: Record<string, Box> = {};
  const put = (name: string, b: Box) => {
    out[name] = [b[0] * k, b[1] * k, b[2] * k, b[3] * k];
  };
  put("window", [0, 0, p.width, p.height]);
  const view = activeView(s);
  if (view === "export" || view === "progress" || view === "done") {
    const o = panelOrigin(p.width, p.height);
    const P = (x: number, y: number, w: number, h: number): Box => [o.x + x, o.y + y, w, h];
    put(view === "export" ? "export" : view, P(0, 0, T.panel.w, T.panel.h));
    put(`${view}.close`, P(T.panel.w - 42, T.panel.titleCy - 16, 32, 32));
    if (view === "export") {
      const b = BUTTONS[p.locale];
      if (canStart(s.ticks)) put("export.start", P(b.start[0] - 16, 434, b.start[1] + 32, 36));
      put("export.cancel", P(b.cancel[0] - 16, 434, b.cancel[1] + 32, 36));
      for (const [name, box] of Object.entries(exportBoxes(s, p.locale)))
        put(name, [o.x + box[0], o.y + box[1], box[2], box[3]]);
    } else if (view === "progress") put("progress.stop", P(82, 406, 200, 44));
    else put("done.show", P(82, 406, 200, 44));
    return out;
  }
  if (view === "menu") {
    put("menu.outside", [MENU.w, T.titleH, p.width - MENU.w, p.height - T.titleH]);
    put("menu.myProfile", [0, MENU.profileCy - 20, MENU.w, 40]);
    MENU_ITEMS.forEach((id, i) => put(menuTarget(id), [0, MENU.firstCy + i * MENU.pitch - 20, MENU.w, 40]));
    return out;
  }
  if (view === "settings" || view === "advanced") {
    const lx = layerX(p.width);
    const L = (x: number, y: number, w: number, h: number): Box => [lx + x, T.layer.top + y, w, h];
    if (view === "settings") {
      put("settings", L(0, 0, T.layer.w, p.height - T.layer.top));
      put("settings.search", L(SET.icons.search - 18, SET.titleCy - 18, 36, 36));
      put("settings.more", L(SET.icons.more - 18, SET.titleCy - 18, 36, 36));
      put("settings.close", L(SET.icons.close - 18, SET.titleCy - 18, 36, 36));
      SETTINGS_ITEMS.forEach((id, i) => put(`settings.${id}`, L(0, SET.firstCy + i * SET.pitch - 20, T.layer.w, 40)));
      put("settings.scale", L(0, SET.scaleCy - 20, T.layer.w, 40));
      put("settings.faq", L(0, SET.faqCy - 20, T.layer.w, 40));
    } else {
      const bottom = advancedBottom(p.height, s.advancedScroll);
      put("advanced", L(0, 0, T.layer.w, bottom - T.layer.top));
      put("advanced.back", L(6, SET.titleCy - 18, 36, 36));
      put("advanced.close", L(SET.icons.close - 18, SET.titleCy - 18, 36, 36));
      const top = T.layer.headerH;
      for (const r of ADVANCED_ROWS) {
        if (r.kind === "band" || r.kind === "header") continue;
        const y = top + r.cy - s.advancedScroll - 20;
        const vis = inView(y, 40, top, bottom - T.layer.top);
        if (vis) put(`advanced.${r.id}`, L(0, vis[0], T.layer.w, vis[1]));
      }
    }
    return out;
  }
  ["close", "minimize", "zoom"].forEach((n, i) => put(n, [TL_CX[i]! - 7, TL_CY - 7, 14, 14]));
  put("menu", [T.list.menuCx - 16, T.list.menuCy - 16, 32, 32]);
  put("search", T.list.search);
  listedChats(p, s).forEach((c, i) => {
    const y = T.list.top + i * T.list.rowH;
    const h = Math.min(T.list.rowH, p.height - y);
    if (h > 6) put(`chat.${c.id}`, [0, y, T.listW, h]);
  });
  const open = openChat(p, s);
  if (open) {
    const { pane, composer, thread, items } = open;
    put("header", [pane.x, T.titleH, pane.w, CHAT.headerH]);
    for (const [name, fromRight] of headerIcons(open.chat))
      put(`header.${name}`, [p.width - fromRight - 17, HEADER_ICON_CY - 17, 34, 34]);
    for (const item of items) {
      if (item.kind !== "bubble") continue;
      const [x, y, w, h] = item.box;
      const vis = inView(y, h, pane.headerBottom, pane.composerTop);
      if (!vis) continue;
      put(`message.${item.index}`, [x, vis[0], w, vis[1]]);
      if (item.index === thread.length - 1) put("message.last", [x, vis[0], w, vis[1]]);
    }
    put("attach", [pane.x + 24 - 17, p.height - CHAT.composerH / 2 - 17, 34, 34]);
    put("composer", composer.field);
    put("composer.emoji", [p.width - 68 - 17, p.height - CHAT.composerH / 2 - 17, 34, 34]);
    put("send", composer.send);
  }
  return out;
};

/** The chat list's rows, top first: every listed chat, moved up by drafts and new messages. */
const listedChats = (p: Parsed, s: TelegramState) =>
  s.chats.order.map((i) => p.chats[i]!).filter((c) => c.listed !== false);

/** The header's icons and their distance from the window's right edge (Saved Messages and groups have no call). */
const headerIcons = (chat: Parsed["chats"][number]) =>
  (
    [
      ["search", chat.kind === "user" ? 139 : 99],
      ["call", 98],
      ["info", 59],
      ["menu", 24],
    ] as const
  ).filter(([name]) => name !== "call" || chat.kind === "user");
const HEADER_ICON_CY = 59;

/** Everything the open chat's pane draws, or undefined with no chat open. */
const openChat = (p: Parsed, s: TelegramState) => {
  const chat = p.chats.find((c) => c.id === s.chats.chat);
  if (!chat) return undefined;
  const x = T.listW + 1;
  const draft = s.chats.drafts[chat.id] ?? "";
  const composer = composerOf(draft, x, p.width, p.height);
  const pane: Pane = {
    x,
    w: p.width - x,
    headerBottom: T.titleH + CHAT.headerH,
    composerTop: p.height - composer.h,
    bottom: p.height,
  };
  const thread = s.chats.messages[chat.id] ?? [];
  return { chat, draft, composer, pane, thread, items: paneItems(thread, chat.kind === "group", pane) };
};

const TL_CX = [12, 35, 58] as const;
const TL_CY = 16;

/** The export dialog's targets in panel coordinates (rows in view). */
const exportBoxes = (s: TelegramState, locale: MacLocale): Record<string, Box> => {
  const out: Record<string, Box> = {};
  const { rows } = exportRows(s.ticks, locale);
  const top = T.panel.viewTop - s.exportScroll;
  for (const r of rows) {
    const y = top + r.y;
    const name =
      r.kind === "option"
        ? `export.${r.id}`
        : r.kind === "sub"
          ? isForced(r.id)
            ? null // greyed and disabled: a click does nothing
            : `export.onlyMy.${r.id}`
          : r.kind === "radio"
            ? `export.format.${r.id}`
            : r.kind === "slider"
              ? "export.sizeLimit"
              : null;
    if (!name) continue;
    const pad = r.kind === "sub" ? 4 : 8;
    const x = r.kind === "sub" ? 56 : 22;
    const vis = inView(y + pad - 4, 30, T.panel.viewTop, T.panel.viewBottom);
    if (vis) out[name] = [x - 4, vis[0], r.kind === "slider" ? 328 : T.panel.w - x - 18, vis[1]];
  }
  return out;
};

// ---------- drawing ----------

const Avatar: React.FC<{
  cx: number;
  cy: number;
  d: number;
  name: string;
  color: keyof typeof GRADIENT;
  saved?: boolean;
}> = ({ cx, cy, d, name, color, saved }) => {
  const [a, b] = GRADIENT[color];
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <div
      style={{ ...abs(cx - d / 2, cy - d / 2, d, d), borderRadius: "50%", background: `linear-gradient(${a}, ${b})` }}
    >
      {saved ? (
        <Bookmark cx={d / 2} cy={d / 2} size={d * 0.52} />
      ) : (
        <Label x={d / 2} cy={d / 2} size={d * 0.36} weight={600} anchor="center" color="#FFFFFF">
          {initials}
        </Label>
      )}
    </div>
  );
};

const chatName = (c: Parsed["chats"][number], locale: MacLocale) =>
  c.kind === "saved" ? textOf(TG_LABELS.savedMessages, locale) : c.name;

/** A row's last line when the chat has a thread or a draft (undefined: the row draws its own `preview` and `time`). */
const rowOf = (p: Parsed, s: TelegramState, c: Parsed["chats"][number]) => {
  const thread: TgPlaced[] = s.chats.messages[c.id] ?? [];
  const last = thread[thread.length - 1];
  const draft = s.chats.chat === c.id ? "" : (s.chats.drafts[c.id] ?? "");
  if (draft)
    return {
      lead: `${textOf(TG_LABELS.draft, p.locale)}: `,
      draft: true,
      service: false,
      text: draft,
      time: nowOf(p),
      tick: undefined,
    };
  if (!last || (last.at < 0 && c.preview)) return undefined;
  const mine = last.from === "me" && !last.service;
  const who = c.kind !== "group" || last.service ? undefined : mine ? textOf(TG_LABELS.you, p.locale) : last.sender;
  return {
    lead: who ? `${who}: ` : "",
    draft: false,
    service: last.service,
    text: last.text,
    time: last.at < 0 && c.time ? c.time : last.time,
    tick: mine && c.kind !== "saved" ? (last.read ? "read" : "sent") : undefined,
  };
};

const ChatList: React.FC<{ p: Parsed; s: TelegramState }> = ({ p, s }) => {
  const l = T.list;
  const [sx, sy, sw, sh] = l.search;
  return (
    <div style={{ ...abs(0, T.titleH, T.listW, p.height - T.titleH), background: C.bg, overflow: "hidden" }}>
      <div style={{ ...abs(0, -T.titleH, T.listW, p.height) }}>
        <Icon name="menu" cx={l.menuCx} cy={l.menuCy} color="#6E7883" size={22} stroke={1.7} />
        <div style={{ ...abs(l.menuCx + 6, l.menuCy - 9, 6, 6), borderRadius: 3, background: "#5E9EDB" }} />
        <div style={{ ...abs(sx, sy, sw, sh), borderRadius: sh / 2, background: C.search }} />
        <Label x={sx + 18} cy={sy + sh / 2} size={F.search} color={C.searchText}>
          {textOf(TG_LABELS.search, p.locale)}
        </Label>
        <div
          style={{
            ...abs(l.avatarCx - 14.5, l.menuCy - 14.5, 29, 29),
            borderRadius: "50%",
            background: "linear-gradient(135deg, #3BC4A0, #4B8FE0)",
          }}
        />
        <div style={{ ...abs(l.avatarCx - 13, l.menuCy - 13, 26, 26), borderRadius: "50%", background: C.search }} />
        <Avatar cx={l.avatarCx} cy={l.menuCy} d={22} name={p.account.name} color={p.account.color} />
        {listedChats(p, s).map((c, i) => {
          const top = l.top + i * l.rowH;
          const nameY = top + 19;
          const textY = top + 43;
          const marked = c.kind === "group" || c.kind === "channel" || c.kind === "bot";
          const nameX = marked ? 84 : 66;
          const row = rowOf(p, s, c);
          const time = row ? row.time : c.time;
          const timeW = row ? textWidth(time, F.time) : c.time ? c.time.length * 7.2 : 0;
          const selected = s.chats.chat === c.id;
          const unread = s.chats.unread[c.id] ?? 0;
          const service = row ? row.service : c.service;
          const lead = row ? row.lead : c.sender ? `${c.sender}: ` : "";
          const ticked = row ? row.tick : c.read;
          return (
            <React.Fragment key={c.id}>
              {selected ? <div style={{ ...abs(0, top, T.listW, l.rowH), background: K.selected }} /> : null}
              <Avatar cx={32} cy={top + 31} d={46} name={c.name} color={c.color} saved={c.kind === "saved"} />
              {marked ? <KindGlyph kind={c.kind as "group"} x={65} cy={nameY} color={C.text} /> : null}
              <Label
                x={nameX}
                cy={nameY}
                size={F.chatName}
                weight={600}
                color={C.text}
                maxWidth={300 - nameX - timeW - (ticked ? 22 : 8)}
              >
                {chatName(c, p.locale)}
              </Label>
              {row?.tick ? (
                <SentTicks
                  right={300 - timeW - 4}
                  cy={nameY}
                  color={selected ? K.selectedText : C.link}
                  read={row.tick === "read"}
                />
              ) : !row && c.read ? (
                <ReadTick x={300 - timeW - 19} cy={nameY} color={selected ? K.selectedText : C.link} />
              ) : null}
              <Label x={300} cy={nameY} size={F.time} anchor="right" color={selected ? K.selectedText : C.time}>
                {time}
              </Label>
              {row || c.preview || c.service ? (
                <Label
                  x={66}
                  cy={textY}
                  size={F.chatText}
                  color={selected ? K.selectedText : service ? C.linkSoft : C.preview}
                  maxWidth={300 - 66 - (unread ? 30 : 0)}
                >
                  {lead ? (
                    <span style={{ color: row?.draft ? K.draft : selected ? K.selectedText : C.linkSoft }}>{lead}</span>
                  ) : null}
                  {row ? row.text.replace(/\n/g, " ") : c.service ? textOf(TG_LABELS.youJoined, p.locale) : c.preview}
                </Label>
              ) : null}
              {unread ? (
                <div
                  style={{
                    ...abs(
                      300 - Math.max(20, 9 + String(unread).length * 8),
                      textY - 10,
                      Math.max(20, 9 + String(unread).length * 8),
                      20,
                    ),
                    borderRadius: 10,
                    background: c.muted ? C.badgeMuted : C.badge,
                  }}
                >
                  <Label
                    x={Math.max(20, 9 + String(unread).length * 8) / 2}
                    cy={10}
                    size={13}
                    weight={600}
                    anchor="center"
                    color="#FFFFFF"
                  >
                    {String(unread)}
                  </Label>
                </div>
              ) : null}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

/** The line under the name: last seen, a group's members; none for Saved Messages. */
const statusOf = (c: Parsed["chats"][number], locale: MacLocale) => {
  if (c.kind === "saved") return "";
  if (c.kind === "bot") return textOf(TG_LABELS.bot, locale);
  if (c.kind === "group") return membersText(c.members ?? 3, locale);
  const seen = c.seen ?? "recently";
  return seen in SEEN ? textOf(SEEN[seen as keyof typeof SEEN], locale) : seen;
};

const PaneItemView: React.FC<{ item: PaneItem; group: boolean; frame: number }> = ({ item, group, frame }) => {
  const [x, y, w, h] = item.box;
  const at = item.kind === "pill" ? item.at : item.message.at;
  // A message of the thread is simply there; one the script sends or receives rises into place.
  const t = at < 0 ? 1 : Math.min(1, Math.max(0, (frame - at) / 6));
  const wrap: React.CSSProperties = { ...abs(x, y + (1 - t) * (1 - t) * 12, w, h), opacity: t };
  if (item.kind === "pill")
    return (
      <div style={{ ...wrap, borderRadius: 12, background: K.pill }}>
        {item.lines.map((line, i) => (
          <Label
            key={i}
            x={w / 2}
            cy={CHAT.pill.h / 2 + i * CHAT.pill.lineH}
            size={CHAT.pill.size}
            weight={600}
            anchor="center"
            color="#FFFFFF"
          >
            {line}
          </Label>
        ))}
      </div>
    );
  const b = CHAT.bubble;
  const m = item.message;
  const me = m.from === "me";
  const fill = me ? K.out : K.in;
  // Corners at the sender's side: small between bubbles of one run, square under the tail.
  const top = item.first ? b.radius : b.small;
  const near = item.tail ? 0 : b.small;
  const color = AVATAR_COLORS[item.senderIndex % AVATAR_COLORS.length]!;
  const nameH = item.name ? CHAT.lineH : 0;
  const metaCy = h - 10.8;
  const timeRight = w - 11.5 - (me ? CHAT.tick.gap + (m.read ? CHAT.tick.double : CHAT.tick.single) : 0);
  return (
    <div style={wrap}>
      {group && !me && item.tail && m.sender ? (
        <Avatar cx={-b.side / 2 - 15} cy={h - 16.5} d={33} name={m.sender} color={color} />
      ) : null}
      {item.tail ? <BubbleTail side={me ? "right" : "left"} x={me ? w : 0} bottom={h} color={fill} /> : null}
      <div
        style={{
          ...abs(0, 0, w, h),
          borderRadius: (me ? [b.radius, top, near, b.radius] : [top, b.radius, b.radius, near])
            .map((r) => `${r}px`)
            .join(" "),
          background: fill,
        }}
      />
      {item.name ? (
        <Label x={b.padX} cy={b.padY + CHAT.lineH / 2} size={CHAT.size} weight={600} color={GRADIENT[color][0]}>
          {item.name}
        </Label>
      ) : null}
      {item.lines.map((line, i) => (
        <Label
          key={i}
          x={b.padX}
          cy={b.padY + nameH + (i + 0.5) * CHAT.lineH}
          size={CHAT.size}
          color={me ? K.outText : C.text}
        >
          {line}
        </Label>
      ))}
      <Label x={timeRight} cy={metaCy} size={CHAT.timeSize} anchor="right" color={me ? K.outMeta : K.inMeta}>
        {m.time}
      </Label>
      {me ? <SentTicks right={w - 11.5} cy={metaCy - 0.5} color={K.tick} read={Boolean(m.read)} /> : null}
    </div>
  );
};

/** An open chat: its thread, the header over it and the composer, whose text stays unsent until a `send` event. */
const ChatPane: React.FC<{
  p: Parsed;
  open: NonNullable<ReturnType<typeof openChat>>;
  s: TelegramState;
  frame: number;
}> = ({ p, open, s, frame }) => {
  const { fps } = useVideoConfig();
  const { chat, draft, composer, pane, items } = open;
  const status = statusOf(chat, p.locale);
  const iconColor = (target: string) => (s.hover === target || s.pressed === target ? "#A5AEB8" : K.icon);
  const textX = pane.x + CHAT.field.left;
  const lineCy = (i: number) => pane.composerTop + CHAT.composerH / 2 + i * CHAT.lineH;
  const lastLine = composer.lines.length - 1;
  // The field has the focus: the caret blinks about once a second, and is steady while characters appear.
  const caret = s.chats.typing || Math.floor(frame / (fps * 0.53)) % 2 === 0;
  const barCy = p.height - CHAT.composerH / 2;
  return (
    <>
      {items.map((item) => (
        <PaneItemView key={item.key} item={item} group={chat.kind === "group"} frame={frame} />
      ))}
      <div style={{ ...abs(pane.x, T.titleH, pane.w, CHAT.headerH), background: K.header }}>
        <div style={{ ...abs(0, CHAT.headerH - 1, pane.w, 1), background: K.headerLine }} />
      </div>
      <Label
        x={pane.x + 16}
        cy={status ? 49 : 59.5}
        size={F.chatName}
        weight={600}
        color={K.name}
        maxWidth={pane.w - 180}
      >
        {chatName(chat, p.locale)}
      </Label>
      {status ? (
        <Label x={pane.x + 16} cy={70} size={F.chatText} color={chat.seen === "online" ? C.link : K.status}>
          {status}
        </Label>
      ) : null}
      {headerIcons(chat).map(([name, fromRight]) => (
        <ChatIcon
          key={name}
          name={name === "menu" ? "more" : name}
          cx={p.width - fromRight}
          cy={HEADER_ICON_CY}
          color={iconColor(`header.${name}`)}
          size={name === "info" ? 25 : 24}
        />
      ))}
      <div style={{ ...abs(pane.x, pane.composerTop, pane.w, composer.h), background: K.header }} />
      <ChatIcon name="attach" cx={pane.x + 24} cy={barCy} color={iconColor("attach")} size={26} />
      {draft ? (
        composer.lines.map((line, i) => (
          <Label key={i} x={textX} cy={lineCy(i)} size={CHAT.size} color={C.text}>
            {line}
          </Label>
        ))
      ) : (
        <Label x={textX + 1} cy={lineCy(0)} size={CHAT.size} color={K.placeholder}>
          {textOf(TG_LABELS.writeMessage, p.locale)}
        </Label>
      )}
      {caret ? (
        <div
          style={{
            ...abs(textX + textWidth(composer.lines[lastLine]!, CHAT.size), lineCy(lastLine) - 8, 1, 16),
            background: K.caret,
          }}
        />
      ) : null}
      <ChatIcon name="emoji" cx={p.width - 68} cy={barCy} color={iconColor("composer.emoji")} size={26} />
      <ChatIcon
        name={draft ? "send" : "mic"}
        cx={p.width - 24.5}
        cy={barCy}
        color={draft ? (s.pressed === "send" ? "#4C86BD" : K.send) : iconColor("send")}
        size={draft ? 26 : 25}
      />
    </>
  );
};

const Checkbox: React.FC<{ x: number; y: number; on: number; disabled?: boolean }> = ({ x, y, on, disabled }) => (
  <div style={{ ...abs(x, y, 22, 22), opacity: disabled ? 0.55 : 1 }}>
    <div
      style={{
        ...abs(0, 0, 22, 22),
        borderRadius: 4,
        boxSizing: "border-box",
        border: on > 0.5 ? "none" : `2px solid ${C.border}`,
        background: on > 0 ? `rgba(94,135,188,${on})` : "transparent",
      }}
    />
    {on > 0 ? <CheckMark size={22} color="#FFFFFF" t={on} /> : null}
  </div>
);

const Radio: React.FC<{ x: number; cy: number; on: number }> = ({ x, cy, on }) => (
  <div style={{ ...abs(x, cy - 10, 20, 20) }}>
    <div
      style={{
        ...abs(0, 0, 20, 20),
        borderRadius: "50%",
        boxSizing: "border-box",
        border: `2px solid ${on > 0.5 ? C.accent : C.border}`,
      }}
    />
    {on > 0 ? (
      <div style={{ ...abs(10 - 5 * on, 10 - 5 * on, 10 * on, 10 * on), borderRadius: "50%", background: C.accent }} />
    ) : null}
  </div>
);

const Toggle: React.FC<{ right: number; cy: number; on: boolean }> = ({ right, cy, on }) => (
  <div style={{ ...abs(right - 34, cy - 9, 34, 18) }}>
    <div
      style={{
        ...abs(1, 2, 32, 14),
        borderRadius: 7,
        background: on ? C.accent : C.toggleOff,
      }}
    />
    <div
      style={{
        ...abs(on ? 16 : 0, 0, 18, 18),
        borderRadius: 9,
        boxSizing: "border-box",
        background: C.bg,
        border: `2px solid ${on ? C.accent : C.toggleOff}`,
      }}
    />
  </div>
);

const ScrollBar: React.FC<{ x: number; top: number; h: number; content: number; scroll: number }> = ({
  x,
  top,
  h,
  content,
  scroll,
}) => {
  if (content <= h + 1) return null;
  const thumb = Math.max(30, (h / content) * h);
  const y = top + (scroll / (content - h)) * (h - thumb);
  return (
    <>
      <div style={{ ...abs(x, top, 4, h), borderRadius: 2, background: C.scrollTrack }} />
      <div style={{ ...abs(x, y, 4, thumb), borderRadius: 2, background: C.scrollThumb }} />
    </>
  );
};

const OPTION_LABEL: Record<ExportOption, keyof typeof TG_LABELS> = {
  info: "info",
  contacts: "contacts",
  stories: "stories",
  music: "music",
  personal: "personal",
  bots: "bots",
  privateGroups: "privateGroups",
  privateChannels: "privateChannels",
  publicGroups: "publicGroups",
  publicChannels: "publicChannels",
  photos: "photos",
  videos: "videos",
  voice: "voice",
  videoMessages: "videoMessages",
  stickers: "stickers",
  gifs: "gifs",
  files: "files",
  sessions: "sessions",
  other: "other",
};
const HEADER_LABEL = {
  chats: "chatsHeader",
  media: "mediaHeader",
  other: "otherHeader",
  format: "formatHeader",
} as const;

const PanelWindow: React.FC<{ p: Parsed; s: TelegramState; children: React.ReactNode }> = ({ p, s, children }) => {
  const o = panelOrigin(p.width, p.height);
  return (
    <div
      style={{
        ...abs(o.x, o.y, T.panel.w, T.panel.h),
        opacity: s.panelT,
        transform: `scale(${0.96 + 0.04 * s.panelT})`,
        borderRadius: 10,
        background: C.bg,
        overflow: "hidden",
        boxShadow: p.shadow
          ? "0 0 0 0.5px rgba(0,0,0,0.85), 0 18px 44px rgba(0,0,0,0.5), 0 3px 10px rgba(0,0,0,0.35)"
          : "0 0 0 0.5px rgba(0,0,0,0.85)",
      }}
    >
      {children}
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: 10,
          boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.07)",
        }}
      />
    </div>
  );
};

const PanelTitle: React.FC<{ text: string; hover?: boolean }> = ({ text, hover }) => (
  <>
    <Label
      x={22.5}
      cy={T.panel.titleCy}
      size={F.panelTitle}
      weight={600}
      color={C.bold}
      style={{ letterSpacing: -0.6 }}
    >
      {text}
    </Label>
    {hover ? (
      <div
        style={{
          ...abs(T.panel.w - 42, T.panel.titleCy - 16, 32, 32),
          borderRadius: 16,
          background: "rgba(255,255,255,0.06)",
        }}
      />
    ) : null}
    <Icon name="close" cx={T.panel.w - 26} cy={T.panel.titleCy} color={C.close} size={20} stroke={1.6} />
  </>
);

const ExportPage: React.FC<{ p: Parsed; s: TelegramState }> = ({ p, s }) => {
  const loc = p.locale;
  const { rows, height } = exportRows(s.ticks, loc);
  const view = exportViewH;
  const t = s.ticks;
  const anim = (id: string, on: boolean) => (s.toggled === id ? (on ? s.toggledT : 1 - s.toggledT) : on ? 1 : 0);
  const b = BUTTONS[loc];
  const fileRow = rows.find((r) => r.kind === "option" && r.id === "files");
  const row = (r: ExportRow) => {
    const y = r.y;
    switch (r.kind) {
      case "option": {
        const on = t.checked[r.id];
        return (
          <React.Fragment key={`o${r.id}`}>
            <Checkbox x={22} y={y + 8} on={anim(r.id, on)} />
            <Label x={56} cy={y + 19} size={F.option} color={C.text}>
              {textOf(TG_LABELS[OPTION_LABEL[r.id]], loc)}
            </Label>
          </React.Fragment>
        );
      }
      case "sub": {
        const forced = isForced(r.id);
        const on = onlyMyOf(t, r.id);
        return (
          <React.Fragment key={`s${r.id}`}>
            <Checkbox x={56} y={y + 4} on={forced ? 1 : anim(`onlyMy.${r.id}`, on)} disabled={forced} />
            <Label x={90} cy={y + 15} size={F.option} color={forced ? "#878B90" : C.text}>
              {textOf(TG_LABELS.onlyMy, loc)}
            </Label>
          </React.Fragment>
        );
      }
      case "about":
        return (
          <React.Fragment key={`a${r.id}`}>
            {r.lines.map((line, i) => (
              <Label key={i} x={22} cy={y + 8.5 + i * 17} size={F.about} color={C.sub}>
                {line}
              </Label>
            ))}
          </React.Fragment>
        );
      case "header":
        return (
          <Label key={`h${r.id}`} x={22} cy={y + 30} size={F.header} weight={600} color={C.bold}>
            {textOf(TG_LABELS[HEADER_LABEL[r.id]], loc)}
          </Label>
        );
      case "slider": {
        const f = sizeFraction(t.sizeLimitMb);
        const cx = 22 + 7.5 + f * (320 - 15);
        const cy = y + 15.5;
        return (
          <React.Fragment key="slider">
            <div style={{ ...abs(22, cy - 1.25, 320, 2.5), borderRadius: 1.25, background: C.track }} />
            <div style={{ ...abs(22, cy - 1.25, cx - 22, 2.5), borderRadius: 1.25, background: C.accent }} />
            <div style={{ ...abs(cx - 7.5, cy - 7.5, 15, 15), borderRadius: "50%", background: C.accent }} />
            {fileRow ? (
              <Label x={342} cy={fileRow.y + 19} size={F.about + 0.5} anchor="right" color={C.text}>
                {fill(textOf(TG_LABELS.sizeLimit, loc), "size", limitText(t.sizeLimitMb, loc))}
              </Label>
            ) : null}
          </React.Fragment>
        );
      }
      case "radio":
        return (
          <React.Fragment key={`r${r.id}`}>
            <Radio x={22.5} cy={y + 19} on={anim(`format.${r.id}`, t.format === r.id)} />
            <Label x={56} cy={y + 19} size={F.option} color={C.text}>
              {textOf(TG_LABELS[r.id], loc)}
            </Label>
          </React.Fragment>
        );
    }
  };
  return (
    <>
      <PanelTitle text={textOf(TG_LABELS.exportTitle, loc)} hover={s.hover === "export.close"} />
      <div style={{ ...abs(0, T.panel.viewTop, T.panel.w, view), overflow: "hidden" }}>
        <div style={{ position: "absolute", left: 0, top: -s.exportScroll, width: T.panel.w, height }}>
          {rows.map(row)}
        </div>
      </div>
      {s.exportScroll > 0.5 ? (
        <div style={{ ...abs(0, T.panel.viewTop - 1, T.panel.w, 1), background: "#121920" }} />
      ) : null}
      <div style={{ ...abs(0, T.panel.viewBottom, T.panel.w, 1), background: "#121920" }} />
      <ScrollBar x={355} top={68} h={352} content={height} scroll={s.exportScroll} />
      <Label x={b.cancel[0] + b.cancel[1]} cy={452} size={F.button} weight={600} anchor="right" color={C.link}>
        {textOf(TG_LABELS.cancel, loc)}
      </Label>
      {canStart(t) ? (
        <Label x={b.start[0] + b.start[1]} cy={452} size={F.button} weight={600} anchor="right" color={C.link}>
          {textOf(TG_LABELS.start, loc)}
        </Label>
      ) : null}
    </>
  );
};

const ProgressRow: React.FC<{ i: number; label: string; info: string; value: number; empty?: boolean }> = ({
  i,
  label,
  info,
  value,
  empty,
}) => {
  const bar = progressBarY(i);
  return (
    <>
      {empty ? null : (
        <>
          <Label x={22} cy={bar - 16.5} size={F.progress} weight={600} color={C.bold} maxWidth={320 - info.length * 9}>
            {label}
          </Label>
          <Label x={342} cy={bar - 16.5} size={F.progress} anchor="right" color={C.sub}>
            {info}
          </Label>
        </>
      )}
      <div style={{ ...abs(22, bar, 320, 3), background: empty ? "#121920" : C.track }} />
      {empty ? null : (
        <div style={{ ...abs(22, bar, 320 * Math.max(0, Math.min(1, value)), 3), background: C.accent }} />
      )}
    </>
  );
};

const ProgressPage: React.FC<{ p: Parsed; s: TelegramState }> = ({ p, s }) => {
  const loc = p.locale;
  const pr = s.progress;
  const prev = s.prevProgress;
  const lerp = (a: number, b: number) => mix(a, b, s.progressT);
  const overall = lerp(overallOf(prev), overallOf(pr));
  const chatValue = lerp(prev.total ? prev.messages / prev.total : 0, pr.total ? pr.messages / pr.total : 0);
  const done = s.panel === "done";
  const aboutLines = done ? [textOf(TG_LABELS.aboutDone, loc)] : PROGRESS_ABOUT_LINES[loc];
  return (
    <>
      <PanelTitle
        text={textOf(done ? TG_LABELS.exportTitle : TG_LABELS.progressTitle, loc)}
        hover={s.hover === `${s.panel}.close`}
      />
      {done ? (
        <>
          <ProgressRow i={0} label={textOf(TG_LABELS.finished, loc)} info="" value={1} />
          <ProgressRow
            i={1}
            label={fill(textOf(TG_LABELS.totalFiles, loc), "amount", String(s.done.files))}
            info=""
            value={1}
          />
          <ProgressRow
            i={2}
            label={fill(textOf(TG_LABELS.totalSize, loc), "size", totalSizeText(s.done.sizeMb, loc))}
            info=""
            value={1}
          />
        </>
      ) : (
        <>
          <ProgressRow
            i={0}
            label={textOf(TG_LABELS.stateChats, loc)}
            info={`${pr.chat} / ${pr.chats}`}
            value={overall}
          />
          <ProgressRow i={1} label={pr.name} info={`${pr.messages} / ${pr.total}`} value={chatValue} />
          <ProgressRow i={2} label="" info="" value={0} empty />
        </>
      )}
      {aboutLines.map((line, i) => (
        <Label key={i} x={22} cy={279 + i * 22} size={F.progressAbout} color={C.sub}>
          {line}
        </Label>
      ))}
      {done ? (
        <div style={{ ...abs(82, 406, 200, 44), borderRadius: 22, background: C.accent }}>
          {s.pressed === "done.show" ? (
            <div
              style={{ ...abs(0, 0, 200, 44), borderRadius: 22, background: `rgba(255,255,255,${0.12 * s.pressT})` }}
            />
          ) : null}
          <Label x={100} cy={22} size={F.bigButton} weight={600} anchor="center" color="#FFFFFF">
            {textOf(TG_LABELS.showData, loc)}
          </Label>
        </div>
      ) : (
        <>
          {s.hover === "progress.stop" || s.pressed === "progress.stop" ? (
            <div style={{ ...abs(82, 406, 200, 44), borderRadius: 6, background: "rgba(217,73,73,0.08)" }} />
          ) : null}
          <Label x={182} cy={428.5} size={F.bigButton} weight={600} anchor="center" color={C.attention}>
            {textOf(TG_LABELS.stop, loc)}
          </Label>
        </>
      )}
    </>
  );
};

const SETTINGS_ICON: Record<(typeof SETTINGS_ITEMS)[number], TgIcon> = {
  myAccount: "account",
  notifications: "bell",
  privacy: "lock",
  chatSettings: "chat",
  folders: "folder",
  advanced: "advanced",
  devices: "speaker",
  battery: "battery",
  language: "translate",
};

const MENU_ICON: Record<(typeof MENU_ITEMS)[number], TgIcon> = {
  newGroup: "people",
  newChannel: "megaphone",
  menuContacts: "contact",
  calls: "phone",
  savedMessages: "saved",
  menuSettings: "gear",
  nightMode: "moon",
};

/** The main menu drawer (☰): account header, My Profile, actions, Night Mode, the version footer. */
const MainMenu: React.FC<{ p: Parsed; s: TelegramState }> = ({ p, s }) => {
  const loc = p.locale;
  const x = -MENU.w * (1 - s.menuT);
  const h = p.height - T.titleH;
  const top = (cy: number) => cy - T.titleH;
  const hover = (id: MenuItem | "myProfile", cy: number) =>
    s.hover === menuTarget(id) ? (
      <div style={{ ...abs(0, top(cy) - 20, MENU.w, 40), background: C.menuHover }} />
    ) : null;
  return (
    <div style={{ ...abs(x, T.titleH, MENU.w, h), background: C.bg, overflow: "hidden" }}>
      <Avatar
        cx={MENU.avatar.cx}
        cy={top(MENU.avatar.cy)}
        d={MENU.avatar.d}
        name={p.account.name}
        color={p.account.color}
      />
      <Label x={MENU.nameX} cy={top(MENU.nameCy)} size={14.5} weight={600} color={C.text}>
        {p.account.name}
      </Label>
      <Label x={MENU.nameX} cy={top(MENU.statusCy)} size={14.5} color={C.link}>
        {textOf(TG_LABELS.setStatus, loc)}
      </Label>
      <Icon name="chevron" cx={MENU.chevronCx} cy={top(MENU.chevronCy)} color={C.close} size={20} />
      <div style={{ ...abs(0, top(MENU.headerBottom), MENU.w, 1), background: C.menuLine }} />
      {hover("myProfile", MENU.profileCy)}
      <Icon name="account" cx={MENU.iconCx} cy={top(MENU.profileCy)} color={C.icon} />
      <Label x={MENU.textX} cy={top(MENU.profileCy)} size={14.5} weight={600} color={C.text}>
        {textOf(TG_LABELS.myProfile, loc)}
      </Label>
      <div style={{ ...abs(0, top(MENU.divider), MENU.w, 1), background: C.menuLine }} />
      {MENU_ITEMS.map((id, i) => {
        const cy = MENU.firstCy + i * MENU.pitch;
        return (
          <React.Fragment key={id}>
            {hover(id, cy)}
            <Icon name={MENU_ICON[id]} cx={MENU.iconCx} cy={top(cy)} color={C.icon} />
            <Label x={MENU.textX} cy={top(cy)} size={14.5} weight={600} color={C.text}>
              {textOf(TG_LABELS[id], loc)}
            </Label>
            {id === "nightMode" ? <Toggle right={MENU.w - 20} cy={top(cy)} on /> : null}
          </React.Fragment>
        );
      })}
      <Label x={MENU.nameX} cy={h - MENU.footerFromBottom} size={14.5} weight={600} color={C.sub}>
        Telegram Desktop
      </Label>
      <Label x={MENU.nameX} cy={h - MENU.versionFromBottom} size={14.5} color={C.sub}>
        {`${fill(textOf(TG_LABELS.version, loc), "version", TELEGRAM_VERSION)} \u2013 ${textOf(TG_LABELS.about, loc)}`}
      </Label>
    </div>
  );
};

const SettingsPage: React.FC<{ p: Parsed; s: TelegramState }> = ({ p, s }) => {
  const loc = p.locale;
  const band = (y: number) => <div style={{ ...abs(0, y, T.layer.w, SET.bandH), background: C.band }} />;
  const hover = (id: string, cy: number) =>
    s.hover === `settings.${id}` ? (
      <div style={{ ...abs(0, cy - 20, T.layer.w, 40), background: "rgba(255,255,255,0.04)" }} />
    ) : null;
  return (
    <>
      <Label x={SET.titleX} cy={SET.titleCy} size={F.layerTitle} weight={600} color={C.text}>
        {textOf(TG_LABELS.settings, loc)}
      </Label>
      <Icon name="search" cx={SET.icons.search} cy={SET.titleCy} color={C.close} size={22} />
      <Icon name="more" cx={SET.icons.more} cy={SET.titleCy} color="#E6E9EC" size={22} stroke={2.2} />
      <Icon name="close" cx={SET.icons.close} cy={SET.titleCy} color={C.close} size={20} />
      <Avatar
        cx={SET.avatar.x + SET.avatar.d / 2}
        cy={SET.avatar.cy}
        d={SET.avatar.d}
        name={p.account.name}
        color={p.account.color}
      />
      <Label x={SET.nameX} cy={SET.nameCy} size={16} weight={600} color={C.text}>
        {p.account.name}
      </Label>
      <Label x={SET.nameX} cy={SET.phoneCy} size={14.5} color={C.text}>
        {p.account.phone}
      </Label>
      <Label x={SET.nameX} cy={SET.userCy} size={14.5} color={C.sub}>
        {p.account.username}
      </Label>
      <Icon name="qr" cx={SET.qrCx} cy={SET.qrCy} color="#8093B3" size={20} stroke={1.7} />
      {band(SET.band1)}
      {SETTINGS_ITEMS.map((id, i) => {
        const cy = SET.firstCy + i * SET.pitch;
        return (
          <React.Fragment key={id}>
            {hover(id, cy)}
            <Icon name={SETTINGS_ICON[id]} cx={SET.iconCx} cy={cy} color={C.icon} />
            <Label x={SET.labelX} cy={cy} size={F.item} color={C.text}>
              {textOf(TG_LABELS[id], loc)}
            </Label>
            {id === "language" ? (
              <Label x={SET.valueRight} cy={cy} size={F.item} anchor="right" color="#8DAACC">
                {textOf(TG_LABELS.languageName, loc)}
              </Label>
            ) : null}
          </React.Fragment>
        );
      })}
      {band(SET.band2)}
      <Icon name="eye" cx={SET.iconCx} cy={SET.scaleCy} color={C.icon} />
      <Label x={SET.labelX} cy={SET.scaleCy} size={F.item} color={C.text}>
        {textOf(TG_LABELS.defaultScale, loc)}
      </Label>
      <Toggle right={SET.valueRight} cy={SET.scaleCy} on={false} />
      <div style={{ ...abs(SET.labelX, SET.sliderCy - 1.25, 266, 2.5), borderRadius: 1.25, background: C.track }} />
      <div style={{ ...abs(SET.labelX, SET.sliderCy - 1.25, 92, 2.5), borderRadius: 1.25, background: C.accent }} />
      <div
        style={{ ...abs(SET.labelX + 92 - 7.5, SET.sliderCy - 7.5, 15, 15), borderRadius: "50%", background: C.accent }}
      />
      <Label x={SET.valueRight} cy={SET.sliderCy} size={F.item - 0.5} anchor="right" color="#93ADC6">
        100%
      </Label>
      {band(SET.band3)}
      <Icon name="help" cx={SET.iconCx} cy={SET.faqCy} color={C.icon} />
      <Label x={SET.labelX} cy={SET.faqCy} size={F.item} color={C.text}>
        {textOf(TG_LABELS.faq, loc)}
      </Label>
      <Icon name="keyboard" cx={SET.valueRight - 13} cy={SET.faqCy} color={C.icon} size={24} />
    </>
  );
};

const ADVANCED_ICON: Record<string, TgIcon> = {
  connection: "connection",
  folder: "folder",
  storage: "storage",
  download: "download",
  person: "person",
  people: "people",
  megaphone: "megaphone",
  export: "export",
  experimental: "experimental",
};

const AdvancedPage: React.FC<{ p: Parsed; s: TelegramState }> = ({ p, s }) => {
  const loc = p.locale;
  const top = T.layer.headerH;
  const viewH = advancedBottom(p.height, s.advancedScroll) - T.layer.top - top;
  const label = (id: string) => textOf(TG_LABELS[id as keyof typeof TG_LABELS] ?? TG_LABELS.advanced, loc);
  return (
    <>
      <Icon name="back" cx={24} cy={SET.titleCy} color={C.close} size={22} />
      <Label x={58.5} cy={SET.titleCy} size={F.layerTitle} weight={600} color={C.text}>
        {textOf(TG_LABELS.advanced, loc)}
      </Label>
      <Icon name="close" cx={SET.icons.close - 5} cy={SET.titleCy} color={C.close} size={20} />
      {s.advancedScroll > 0.5 ? <div style={{ ...abs(0, top - 1, T.layer.w, 1), background: "#121920" }} /> : null}
      <div style={{ ...abs(0, top, T.layer.w, viewH), overflow: "hidden" }}>
        <div style={{ position: "absolute", left: 0, top: -s.advancedScroll, width: T.layer.w, height: 1200 }}>
          {ADVANCED_ROWS.map((r, i) => {
            if (r.kind === "band")
              return <div key={i} style={{ ...abs(0, r.y, T.layer.w, SET.bandH), background: C.band }} />;
            if (r.kind === "header")
              return (
                <Label key={i} x={21} cy={r.cy} size={F.section} weight={600} color="#71A9E8">
                  {label(r.id)}
                </Label>
              );
            const hot = s.hover === `advanced.${r.id}` || s.pressed === `advanced.${r.id}`;
            const icon = "icon" in r && r.icon ? ADVANCED_ICON[r.icon] : undefined;
            const x = r.kind === "check" ? 58 : icon ? 58.5 : 21;
            return (
              <React.Fragment key={i}>
                {hot ? (
                  <div style={{ ...abs(0, r.cy - 20, T.layer.w, 40), background: "rgba(255,255,255,0.05)" }} />
                ) : null}
                {icon ? <Icon name={icon} cx={30.5} cy={r.cy} color={C.icon} /> : null}
                {r.kind === "check" ? <Checkbox x={20} y={r.cy - 11} on={r.on ? 1 : 0} /> : null}
                <Label x={x} cy={r.cy} size={F.item} color={C.text}>
                  {label(r.id)}
                </Label>
                {r.kind === "button" && r.value ? (
                  <Label x={365} cy={r.cy} size={F.item} anchor="right" color={C.link}>
                    {label(r.value)}
                  </Label>
                ) : null}
                {r.kind === "toggle" ? (
                  <>
                    {r.split ? <div style={{ ...abs(318, r.cy - 10, 1, 20), background: "#2B3540" }} /> : null}
                    <Toggle right={367} cy={r.cy} on={r.on} />
                  </>
                ) : null}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </>
  );
};

const SettingsLayer: React.FC<{ p: Parsed; s: TelegramState }> = ({ p, s }) => {
  const lx = layerX(p.width);
  const advH = advancedBottom(p.height, s.advancedScroll) - T.layer.top;
  const fullH = p.height - T.layer.top;
  const h = mix(fullH, advH, s.advancedT);
  const slide = 40;
  return (
    <div
      style={{
        ...abs(lx, T.layer.top, T.layer.w, h),
        opacity: s.layerT,
        borderRadius: s.advancedT > 0.5 && T.layer.top + advH < p.height - 1 ? 10 : "10px 10px 0 0",
        background: C.bg,
        overflow: "hidden",
      }}
    >
      {s.advancedT < 1 ? (
        <div style={{ ...abs(-slide * s.advancedT, 0, T.layer.w, fullH), opacity: 1 - s.advancedT }}>
          <SettingsPage p={p} s={s} />
        </div>
      ) : null}
      {s.advancedT > 0 ? (
        <div style={{ ...abs(slide * (1 - s.advancedT), 0, T.layer.w, advH), opacity: s.advancedT }}>
          <AdvancedPage p={p} s={s} />
        </div>
      ) : null}
    </div>
  );
};

const unreadTotal = (p: Parsed, s: TelegramState) =>
  p.chats.reduce((n, c) => n + (c.muted ? 0 : (s.chats.unread[c.id] ?? 0)), 0);

/** "Alex Morgan (17)", and with a chat open "Jordan Lee @ Alex Morgan (17)", the count only while there is one. */
const windowTitle = (p: Parsed, s: TelegramState) => {
  const unread = unreadTotal(p, s);
  const chat = p.chats.find((c) => c.id === s.chats.chat);
  return chat
    ? `${chatName(chat, p.locale)} @ ${p.account.name}${unread ? ` (${unread})` : ""}`
    : `${p.account.name} (${unread})`;
};

export const TelegramLite: React.FC<TelegramLiteProps> = (raw) => {
  const frame = useCurrentFrame();
  const p = telegramLiteSchema.parse(raw);
  const s = resolveTelegram(toInput(p), frame);
  const loc = p.locale;
  const open = openChat(p, s);
  const showTopBar = s.panelT > 0 && s.panel === "progress";
  const topBar = showTopBar ? T.topBarH : 0;
  const chatsX = T.listW + 1;
  const pr = s.progress;
  return (
    <div style={{ position: "relative", width: p.width * p.scale, height: p.height * p.scale }}>
      <div
        style={{
          ...abs(0, 0, p.width, p.height),
          transform: `scale(${p.scale})`,
          transformOrigin: "0 0",
          fontFamily: SYSTEM_FONT,
          letterSpacing: TRACKING,
          // Qt draws macOS text a shade heavier than headless Chrome's greyscale antialiasing.
          WebkitTextStroke: "0.2px currentColor",
        }}
      >
        <div
          style={{
            ...abs(0, 0, p.width, p.height),
            borderRadius: 10,
            overflow: "hidden",
            background: C.chatArea,
            boxShadow: p.shadow
              ? "0 0 0 0.5px rgba(0,0,0,0.9), 0 22px 48px rgba(0,0,0,0.5), 0 4px 14px rgba(0,0,0,0.34)"
              : "0 0 0 0.5px rgba(0,0,0,0.9)",
          }}
        >
          {/* the chat area: "Select a chat", or the export's top bar while it runs */}
          {showTopBar ? (
            <div style={{ ...abs(chatsX, T.titleH, p.width - chatsX, T.topBarH), background: C.bg }}>
              <Label x={16} cy={17.5} size={14.5} color={C.text}>
                <span style={{ fontWeight: 600 }}>{`${textOf(TG_LABELS.progressTitle, loc)} \u2013 `}</span>
                {textOf(TG_LABELS.stateChats, loc)}
                <span style={{ color: C.sub }}>{` ${pr.chat} / ${pr.chats}`}</span>
              </Label>
              <div style={{ ...abs(0, T.topBarH - 2, (p.width - chatsX) * overallOf(pr), 2), background: C.accent }} />
            </div>
          ) : null}
          {open ? null : (
            <Label
              x={(chatsX + p.width) / 2}
              cy={(T.titleH + p.height + topBar) / 2 - 18}
              size={14}
              weight={600}
              anchor="center"
              color="#FFFFFF"
              style={{ background: C.pill, borderRadius: 12, padding: "3px 11px" }}
            >
              {textOf(TG_LABELS.selectChat, loc)}
            </Label>
          )}
          <div style={{ ...abs(T.listW, T.titleH, 1, p.height - T.titleH), background: C.divider }} />
          {open ? <ChatPane p={p} open={open} s={s} frame={frame} /> : null}
          <ChatList p={p} s={s} />
          {/* title bar */}
          <div style={{ ...abs(0, 0, p.width, T.titleH), background: C.title }} />
          <Label x={74} cy={TL_CY} size={F.windowTitle} weight={600} color={C.titleText}>
            {windowTitle(p, s)}
          </Label>
          <TrafficLights active={p.active} cy={TL_CY} cx={TL_CX} />
          {Math.max(s.layerT, s.menuT) > 0 ? (
            <div
              style={{
                position: "absolute",
                inset: 0,
                top: T.titleH,
                background: `rgba(0,0,0,${0.5 * Math.max(s.layerT, s.menuT)})`,
              }}
            />
          ) : null}
          {s.menuT > 0 ? <MainMenu p={p} s={s} /> : null}
          {s.layerT > 0 ? <SettingsLayer p={p} s={s} /> : null}
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: 10,
              boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08)",
              pointerEvents: "none",
            }}
          />
        </div>
        {s.panelT > 0 ? (
          <PanelWindow p={p} s={s}>
            <div
              style={{
                position: "absolute",
                inset: 0,
                opacity: s.pageT < 1 && s.panel !== "export" ? 0.4 + 0.6 * s.pageT : 1,
              }}
            >
              {s.panel === "export" ? <ExportPage p={p} s={s} /> : <ProgressPage p={p} s={s} />}
            </div>
          </PanelWindow>
        ) : null}
      </div>
    </div>
  );
};
