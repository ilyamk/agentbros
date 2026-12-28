/**
 * Pure state and geometry of the `telegram-lite` replica (Telegram Lite 7.4.7 for macOS, night theme), measured on
 * window captures dated 2026-12-19 and the owner's 2x captures of the export dialog and its progress (2026-12-08):
 * window 1005 x 726 pt. Drawing (TelegramLite.tsx) and `telegramLiteLayout` both read `resolveTelegram` and the
 * row tables here, so the boxes a cursor aims at are the boxes drawn. Text never decides a position: help text is
 * stored as the lines Telegram wraps it to (labels.ts), so node and the browser agree.
 */
import type { Box } from "../macos/kit";
import type { MacLocale } from "../macos/locale";
import { resolveChats, type ChatsState, type TgChatEvent, type TgChatInput } from "./chat";
import { ABOUT_LINES, SIZE_VALUE_COUNT, sizeIndexOf } from "./labels";

export const T = {
  windowW: 1005,
  windowH: 726,
  titleH: 32,
  listW: 310,
  list: { menuCx: 23, menuCy: 59, search: [52, 42, 247, 34] as Box, avatarCx: 280, top: 86, rowH: 62 },
  /** The Settings layer (Telegram's info layer): centred, 390 pt wide, 62 pt from the top. */
  layer: { w: 390, top: 62, headerH: 56, advancedBottom: 698 },
  /** The export window (exportPanelSize 364 x 480), centred on the main window. */
  panel: { w: 364, h: 480, titleCy: 29.5, viewTop: 62, viewBottom: 425 },
  topBarH: 36,
} as const;

export const layerX = (width: number) => Math.round(((width - T.layer.w) / 2) * 2) / 2;
export const panelOrigin = (width: number, height: number) => ({
  x: Math.round(((width - T.panel.w) / 2) * 2) / 2,
  y: Math.round(((height - T.panel.h) / 2) * 2) / 2,
});

// ---------- export options ----------

export const CHAT_TYPES = [
  "personal",
  "bots",
  "privateGroups",
  "privateChannels",
  "publicGroups",
  "publicChannels",
] as const;
export const SUB_TYPES = ["privateGroups", "privateChannels", "publicGroups", "publicChannels"] as const;
export const MEDIA_TYPES = ["photos", "videos", "voice", "videoMessages", "stickers", "gifs", "files"] as const;
export const EXPORT_OPTIONS = [
  "info",
  "contacts",
  "stories",
  "music",
  ...CHAT_TYPES,
  ...MEDIA_TYPES,
  "sessions",
  "other",
] as const;
export const FORMATS = ["html", "json", "both"] as const;

export type ExportOption = (typeof EXPORT_OPTIONS)[number];
export type SubType = (typeof SUB_TYPES)[number];
export type ExportFormat = (typeof FORMATS)[number];

export type ExportTicks = {
  checked: Record<ExportOption, boolean>;
  /** "Only my messages" under private groups and channels (public ones are always on and greyed). */
  onlyMy: Record<"privateGroups" | "privateChannels", boolean>;
  sizeLimitMb: number;
  format: ExportFormat;
};

const all = (on: readonly ExportOption[]) =>
  Object.fromEntries(EXPORT_OPTIONS.map((o) => [o, on.includes(o)])) as Record<ExportOption, boolean>;

/** Telegram's own defaults (export_settings.h; seen live in 7.4.7 on 2026-12-19). */
export const LIVE_TICKS: ExportTicks = {
  checked: all(["info", "contacts", "stories", "music", "personal", "privateGroups", "photos"]),
  onlyMy: { privateGroups: true, privateChannels: true },
  sizeLimitMb: 8,
  format: "html",
};

/** What an OKKO lesson ticks (the owner's settings of 2026-12-08): every chat type, full history, JSON. */
export const OKKO_TICKS: ExportTicks = {
  checked: all([
    "info",
    "contacts",
    "personal",
    "privateGroups",
    "privateChannels",
    "publicGroups",
    "publicChannels",
    "other",
  ]),
  onlyMy: { privateGroups: false, privateChannels: false },
  sizeLimitMb: 8,
  format: "json",
};

export const TICK_PRESETS = { live: LIVE_TICKS, okko: OKKO_TICKS } as const;

/** Media options show only while a chat type or profile music is ticked (export_view_settings.cpp). */
export const mediaShown = (t: ExportTicks) => CHAT_TYPES.some((c) => t.checked[c]) || t.checked.music;
/** Export is offered only when something is ticked. */
export const canStart = (t: ExportTicks) =>
  EXPORT_OPTIONS.some((o) => !MEDIA_TYPES.includes(o as never) && t.checked[o]);
export const isForced = (s: SubType) => s === "publicGroups" || s === "publicChannels";
export const onlyMyOf = (t: ExportTicks, s: SubType) =>
  isForced(s) ? true : t.onlyMy[s as "privateGroups" | "privateChannels"];

/** Slider position 0..1 of a size limit (pseudo-discrete, 100 values). */
export const sizeFraction = (mb: number) => sizeIndexOf(mb) / (SIZE_VALUE_COUNT - 1);

/** One drawn line of the export dialog's scrolling content; `y` and `h` from the content's top. */
export type ExportRow =
  | { kind: "option"; id: ExportOption; y: number; h: number }
  | { kind: "sub"; id: SubType; y: number; h: number }
  | { kind: "about"; id: keyof typeof ABOUT_LINES; y: number; h: number; lines: string[] }
  | { kind: "header"; id: "chats" | "media" | "other" | "format"; y: number; h: number }
  | { kind: "slider"; y: number; h: number }
  | { kind: "radio"; id: ExportFormat; y: number; h: number };

export const ROW = 38; // checkbox 22 + padding 8 / 8
export const SUB_ROW = 38; // padding 4 + 22 + 12
export const HEADER = 49; // padding 20 + 20 + 9
export const ABOUT_LINE = 17;
export const ABOUT_PAD = 16;
export const SLIDER = 31; // padding 8 + 15 + 8

export const exportRows = (t: ExportTicks, locale: MacLocale): { rows: ExportRow[]; height: number } => {
  const rows: ExportRow[] = [];
  let y = 0;
  type NoY<R> = R extends ExportRow ? Omit<R, "y"> : never;
  const push = (r: NoY<ExportRow>) => {
    rows.push({ ...r, y } as ExportRow);
    y += r.h;
  };
  const withAbout = (id: keyof typeof ABOUT_LINES) => {
    push({ kind: "option", id, h: ROW });
    const lines = ABOUT_LINES[id][locale];
    push({ kind: "about", id, h: lines.length * ABOUT_LINE + ABOUT_PAD, lines });
  };
  (["info", "contacts", "stories", "music"] as const).forEach(withAbout);
  push({ kind: "header", id: "chats", h: HEADER });
  for (const c of CHAT_TYPES) {
    push({ kind: "option", id: c, h: ROW });
    if ((SUB_TYPES as readonly string[]).includes(c) && t.checked[c])
      push({ kind: "sub", id: c as SubType, h: SUB_ROW });
  }
  if (mediaShown(t)) {
    push({ kind: "header", id: "media", h: HEADER });
    for (const m of MEDIA_TYPES) push({ kind: "option", id: m, h: ROW });
    push({ kind: "slider", h: SLIDER });
  }
  push({ kind: "header", id: "other", h: HEADER });
  withAbout("sessions");
  withAbout("other");
  push({ kind: "header", id: "format", h: HEADER });
  for (const f of FORMATS) push({ kind: "radio", id: f, h: ROW });
  return { rows, height: y };
};

export const exportViewH = T.panel.viewBottom - T.panel.viewTop;
export const exportMaxScroll = (t: ExportTicks, locale: MacLocale) =>
  Math.max(0, exportRows(t, locale).height - exportViewH);

// ---------- Settings and Advanced ----------

export const SETTINGS_ITEMS = [
  "myAccount",
  "notifications",
  "privacy",
  "chatSettings",
  "folders",
  "advanced",
  "devices",
  "battery",
  "language",
] as const;
export type SettingsItem = (typeof SETTINGS_ITEMS)[number];

/** Settings: rows' centres in layer coordinates (from the top of the layer). */
/**
 * The main menu drawer (reference 14 of 2026-12-08, at 2x), with the accounts list folded: the header, My Profile,
 * then the actions; the footer sits at the window's bottom.
 */
export const MENU = {
  w: 273,
  avatar: { cx: 47, cy: 75, d: 48 },
  nameX: 25,
  nameCy: 124.5,
  statusCy: 143,
  chevronCx: 243,
  chevronCy: 134,
  headerBottom: 164.5,
  profileCy: 191.5,
  divider: 218.5,
  firstCy: 245,
  pitch: 40,
  iconCx: 32,
  textX: 60,
  footerFromBottom: 44,
  versionFromBottom: 23,
};
export const MENU_ITEMS = [
  "newGroup",
  "newChannel",
  "menuContacts",
  "calls",
  "savedMessages",
  "menuSettings",
  "nightMode",
] as const;
export type MenuItem = (typeof MENU_ITEMS)[number];
/** A menu row's target name: menu.settings, menu.contacts, menu.newGroup… */
export const menuTarget = (id: MenuItem | "myProfile") =>
  `menu.${id.replace(/^menu([A-Z])/, (_, c: string) => c.toLowerCase())}`;

export const SET = {
  titleX: 25,
  titleCy: 27,
  icons: { search: 281, more: 325, close: 366 },
  avatar: { x: 24, cy: 98, d: 72 },
  nameX: 114,
  nameCy: 77,
  phoneCy: 100,
  userCy: 121,
  qrCx: 362,
  qrCy: 101,
  band1: 148,
  firstCy: 183,
  pitch: 40,
  iconCx: 34,
  labelX: 62,
  valueRight: 370,
  band2: 528,
  scaleCy: 561.5,
  sliderCy: 597,
  band3: 617,
  faqCy: 648.5,
  bandH: 8,
} as const;

export type AdvancedRow =
  | { kind: "header"; id: string; cy: number }
  | { kind: "button"; id: string; cy: number; icon?: string; value?: string }
  | { kind: "toggle"; id: string; cy: number; icon?: string; on: boolean; split?: boolean }
  | { kind: "check"; id: string; cy: number; on: boolean }
  | { kind: "band"; y: number };

/** Advanced, scrolled to the top: centres in content coordinates (from the bottom of the layer's header). */
export const ADVANCED_ROWS: AdvancedRow[] = [
  { kind: "header", id: "dataStorage", cy: 22 },
  { kind: "button", id: "connectionType", cy: 58, icon: "connection", value: "connectionAuto" },
  { kind: "button", id: "downloadPath", cy: 98, icon: "folder", value: "downloadPathDefault" },
  { kind: "button", id: "manageStorage", cy: 138, icon: "storage" },
  { kind: "button", id: "downloads", cy: 178, icon: "download" },
  { kind: "toggle", id: "askPath", cy: 218, on: false },
  { kind: "band", y: 250 },
  { kind: "header", id: "autoDownload", cy: 279 },
  { kind: "toggle", id: "inPrivate", cy: 315, icon: "person", on: true, split: true },
  { kind: "toggle", id: "inGroups", cy: 355, icon: "people", on: true, split: true },
  { kind: "toggle", id: "inChannels", cy: 395, icon: "megaphone", on: true, split: true },
  { kind: "band", y: 427 },
  { kind: "header", id: "titleBar", cy: 458 },
  { kind: "check", id: "showChatName", cy: 495, on: true },
  { kind: "check", id: "showAccount", cy: 537, on: true },
  { kind: "check", id: "totalUnread", cy: 579, on: true },
  { kind: "band", y: 611 },
  { kind: "header", id: "systemIntegration", cy: 637 },
  { kind: "check", id: "trayIcon", cy: 674, on: true },
  { kind: "check", id: "warnQuit", cy: 716, on: true },
  { kind: "check", id: "textReplace", cy: 758, on: true },
  { kind: "check", id: "restoreWindows", cy: 800, on: false },
  { kind: "band", y: 828 },
  { kind: "header", id: "performance", cy: 857 },
  { kind: "button", id: "battery", cy: 895 },
  { kind: "toggle", id: "hwaccel", cy: 932, on: true },
  { kind: "band", y: 965 },
  { kind: "header", id: "spellchecker", cy: 987 },
  { kind: "toggle", id: "systemSpell", cy: 1024, on: true },
  { kind: "band", y: 1055 },
  { kind: "button", id: "exportData", cy: 1088, icon: "export" },
  { kind: "button", id: "experimental", cy: 1127, icon: "experimental" },
];
export const ADVANCED_HEIGHT = 1155;
/**
 * The whole layer scrolls under its pinned header: at the top it runs off the window's bottom edge (reference 02),
 * and the end of its content brings up its rounded bottom 28 pt above the window's edge (reference 03).
 */
export const LAYER_BOTTOM_MARGIN = T.windowH - T.layer.advancedBottom;
export const advancedContentTop = T.layer.top + T.layer.headerH;
export const advancedMaxScroll = (height: number = T.windowH) =>
  Math.max(0, ADVANCED_HEIGHT - (height - LAYER_BOTTOM_MARGIN - advancedContentTop));
/** The layer's bottom edge in window coordinates at a scroll (clipped by the window). */
export const advancedBottom = (height: number, scroll: number) =>
  Math.min(height, advancedContentTop + ADVANCED_HEIGHT - scroll);

// ---------- the progress panel ----------

/** Progress rows: the bar's top in panel coordinates (rows 10 + 30 + 10, skip 10). */
export const progressBarY = (i: number) => T.panel.viewTop + 37 + i * 60;

// ---------- state ----------

/**
 * A scroll position: points, "end", or a row id brought to the top of the view (an export header `chats`, `media`,
 * `other`, `format` or option id; an Advanced row id). A row id lands on the same row in every locale, where
 * Russian help text wraps to more lines.
 */
export type ScrollTo = number | string;

/** The export dialog's scroll that puts a row at the top of its view (8 pt above it), or undefined. */
export const exportRowScroll = (t: ExportTicks, locale: MacLocale, id: string) => {
  const row = exportRows(t, locale).rows.find(
    (r) => "id" in r && r.id === id && r.kind !== "sub" && r.kind !== "about",
  );
  return row ? Math.max(0, row.y - 8) : undefined;
};
/** Advanced's scroll that puts a row at the top of its view, or undefined. */
export const advancedRowScroll = (id: string) => {
  const row = ADVANCED_ROWS.find((r) => "id" in r && r.id === id);
  return row && "cy" in row ? Math.max(0, row.cy - 22) : undefined;
};

export type TelegramView = "chats" | "menu" | "settings" | "advanced" | "export" | "progress" | "done" | "chat";

export type TelegramEvent =
  | { type: "openMenu"; at: number; duration?: number }
  | { type: "closeMenu"; at: number; duration?: number }
  | { type: "openSettings"; at: number; duration?: number }
  | { type: "open"; at: number; page?: "advanced"; chat?: string; duration?: number }
  | TgChatEvent
  | { type: "back"; at: number; duration?: number }
  | { type: "closeSettings"; at: number; duration?: number }
  | { type: "scroll"; at: number; to: ScrollTo; duration?: number }
  | { type: "openExport"; at: number; duration?: number }
  | { type: "toggle"; at: number; option: string; duration?: number }
  | { type: "format"; at: number; value: ExportFormat; duration?: number }
  | { type: "sizeLimit"; at: number; mb: number; duration?: number }
  | { type: "cancelExport"; at: number; duration?: number }
  | { type: "startExport"; at: number; duration?: number }
  | {
      type: "progress";
      at: number;
      chat?: number;
      chats?: number;
      name?: string;
      messages?: number;
      total?: number;
      overall?: number;
      duration?: number;
    }
  | { type: "finish"; at: number; files?: number; sizeMb?: number; duration?: number }
  | { type: "closeExport"; at: number; duration?: number }
  | { type: "hover"; at: number; target: string | null; duration?: number }
  | { type: "press"; at: number; target: string; duration?: number };

export type ProgressData = {
  chat: number;
  chats: number;
  name: string;
  messages: number;
  total: number;
  /** The "Chats" bar (Telegram weighs every export step); default: chats done plus this chat's share. */
  overall?: number;
};

export const overallOf = (p: ProgressData) =>
  p.overall ?? Math.min(1, (Math.max(0, p.chat - 1) + (p.total > 0 ? p.messages / p.total : 0)) / Math.max(1, p.chats));
export type DoneData = { files: number; sizeMb: number };

export type TelegramInput = {
  width: number;
  height: number;
  view: TelegramView;
  locale: MacLocale;
  ticks: ExportTicks;
  advancedScroll: ScrollTo;
  exportScroll: ScrollTo;
  progress: ProgressData;
  done: DoneData;
  /** The chat list, the chat open at frame 0 and the time on messages the script sends or receives. */
  chats: TgChatInput[];
  chat?: string;
  now: string;
  script: TelegramEvent[];
  hover?: string;
};

export type TelegramState = {
  /** The open chat, every thread, the drafts and the order of the chat list. */
  chats: ChatsState;
  /** The main menu drawer 0..1 (slides in from the left over the dimmed window). */
  menuT: number;
  /** Settings layer visibility 0..1 (fades in over the dimmed window). */
  layerT: number;
  /** 0 = the Settings page, 1 = Advanced (it slides in from the right). */
  advancedT: number;
  advancedScroll: number;
  /** The export window's visibility 0..1. */
  panelT: number;
  /** Which page the export window shows. */
  panel: "export" | "progress" | "done";
  /** Cross-fade from the previous panel page 0..1. */
  pageT: number;
  ticks: ExportTicks;
  /** The last toggled option and its animation 0..1 (the check fills). */
  toggled?: string;
  toggledT: number;
  exportScroll: number;
  progress: ProgressData;
  /** Bar fill eases to the new values (Telegram animates 200 ms). */
  progressT: number;
  prevProgress: ProgressData;
  done: DoneData;
  hover?: string;
  pressed?: string;
  pressT: number;
};

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
type Ramp = { from: number; to: number; at: number; d: number };
const valueAt = (r: Ramp, frame: number) => r.from + (r.to - r.from) * ease(clamp01((frame - r.at) / Math.max(1, r.d)));
const still = (v: number): Ramp => ({ from: v, to: v, at: 0, d: 1 });

const cloneTicks = (t: ExportTicks): ExportTicks => ({
  checked: { ...t.checked },
  onlyMy: { ...t.onlyMy },
  sizeLimitMb: t.sizeLimitMb,
  format: t.format,
});

/** Applies a click on a tick: `<option>` or `onlyMy.<privateGroups|privateChannels>` (public ones are greyed). */
export const toggleTick = (t: ExportTicks, option: string): ExportTicks => {
  const next = cloneTicks(t);
  const sub = option.startsWith("onlyMy.") ? option.slice("onlyMy.".length) : null;
  if (sub === "privateGroups" || sub === "privateChannels") next.onlyMy[sub] = !next.onlyMy[sub];
  else if ((EXPORT_OPTIONS as readonly string[]).includes(option))
    next.checked[option as ExportOption] = !next.checked[option as ExportOption];
  return next;
};

export const resolveTelegram = (input: TelegramInput, frame: number): TelegramState => {
  const events = [...input.script].sort((a, b) => a.at - b.at);
  const v = input.view;
  let menu = still(v === "menu" ? 1 : 0);
  let layer = still(v === "settings" || v === "advanced" ? 1 : 0);
  let adv = still(v === "advanced" ? 1 : 0);
  const advEnd = advancedMaxScroll(input.height);
  const scrollOf = (s: ScrollTo, max: number, row: (id: string) => number | undefined) =>
    Math.min(max, typeof s === "number" ? s : s === "end" ? max : (row(s) ?? 0));
  const advRow = advancedRowScroll;
  const expRow = (id: string) => exportRowScroll(ticks, input.locale, id);
  let advScroll = still(scrollOf(input.advancedScroll, advEnd, advRow));
  let panel = still(v === "export" || v === "progress" || v === "done" ? 1 : 0);
  let page: TelegramState["panel"] = v === "progress" ? "progress" : v === "done" ? "done" : "export";
  let pageAt = -1e9;
  let ticks = cloneTicks(input.ticks);
  let toggled: string | undefined;
  let toggledAt = -1e9;
  let expScroll = still(scrollOf(input.exportScroll, exportMaxScroll(ticks, input.locale), expRow));
  let progress = { ...input.progress };
  let prevProgress = { ...input.progress };
  let progressAt = -1e9;
  let done = { ...input.done };
  let hover = input.hover;
  let pressed: string | undefined;
  let pressAt = -1e9;
  const set = (r: Ramp, to: number, at: number, d: number): Ramp => ({ from: valueAt(r, at), to, at, d });
  for (const e of events) {
    if (e.at > frame) break;
    switch (e.type) {
      case "openMenu":
        menu = set(menu, 1, e.at, e.duration ?? 7);
        break;
      case "closeMenu":
        menu = set(menu, 0, e.at, e.duration ?? 6);
        break;
      case "openSettings":
        menu = set(menu, 0, e.at, 6);
        layer = set(layer, 1, e.at, e.duration ?? 8);
        adv = set(adv, 0, e.at, 1);
        break;
      case "open":
        if (e.page !== "advanced") break; // a chat: resolveChats
        adv = set(adv, 1, e.at, e.duration ?? 9);
        advScroll = set(advScroll, 0, e.at, 1);
        break;
      case "back":
        adv = set(adv, 0, e.at, e.duration ?? 9);
        break;
      case "closeSettings":
        layer = set(layer, 0, e.at, e.duration ?? 7);
        break;
      case "scroll":
        if (valueAt(panel, e.at) > 0.5) {
          const max = exportMaxScroll(ticks, input.locale);
          expScroll = set(expScroll, scrollOf(e.to, max, expRow), e.at, e.duration ?? 14);
        } else advScroll = set(advScroll, scrollOf(e.to, advEnd, advRow), e.at, e.duration ?? 14);
        break;
      case "openExport":
        layer = set(layer, 0, e.at, 5);
        panel = set(panel, 1, e.at, e.duration ?? 8);
        page = "export";
        expScroll = set(expScroll, 0, e.at, 1);
        break;
      case "toggle":
        ticks = toggleTick(ticks, e.option);
        toggled = e.option;
        toggledAt = e.at;
        break;
      case "format":
        ticks = { ...cloneTicks(ticks), format: e.value };
        toggled = `format.${e.value}`;
        toggledAt = e.at;
        break;
      case "sizeLimit":
        ticks = { ...cloneTicks(ticks), sizeLimitMb: e.mb };
        break;
      case "cancelExport":
      case "closeExport":
        panel = set(panel, 0, e.at, e.duration ?? 6);
        break;
      case "startExport":
        page = "progress";
        pageAt = e.at;
        progress = { ...progress, chat: 1, messages: 0 };
        prevProgress = { ...progress };
        progressAt = e.at;
        break;
      case "progress":
        prevProgress = { ...progress };
        progress = {
          chat: e.chat ?? progress.chat,
          chats: e.chats ?? progress.chats,
          name: e.name ?? progress.name,
          messages: e.messages ?? progress.messages,
          total: e.total ?? progress.total,
          overall: e.overall,
        };
        progressAt = e.at;
        break;
      case "finish":
        page = "done";
        pageAt = e.at;
        done = { files: e.files ?? done.files, sizeMb: e.sizeMb ?? done.sizeMb };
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
  const expMax = exportMaxScroll(ticks, input.locale);
  return {
    chats: resolveChats(input, frame),
    menuT: valueAt(menu, frame),
    layerT: valueAt(layer, frame),
    advancedT: valueAt(adv, frame),
    advancedScroll: Math.max(0, Math.min(advEnd, valueAt(advScroll, frame))),
    panelT: valueAt(panel, frame),
    panel: page,
    pageT: clamp01((frame - pageAt) / 6),
    ticks,
    toggled,
    toggledT: clamp01((frame - toggledAt) / 5),
    exportScroll: Math.max(0, Math.min(expMax, valueAt(expScroll, frame))),
    progress,
    prevProgress,
    progressT: ease(clamp01((frame - progressAt) / 6)),
    done,
    hover,
    pressed,
    pressT: pressed ? Math.max(0, 1 - Math.abs(frame - pressAt - 2) / 5) : 0,
  };
};

/** The window's visible view at a frame (what takes clicks). */
export const activeView = (s: TelegramState): TelegramView => {
  if (s.panelT > 0.5) return s.panel;
  if (s.layerT > 0.5) return s.advancedT > 0.5 ? "advanced" : "settings";
  if (s.menuT > 0.5) return "menu";
  return s.chats.chat ? "chat" : "chats";
};
