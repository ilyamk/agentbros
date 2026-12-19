/**
 * Pure state and geometry of the `macos-contacts` replica (Contacts, macOS 26, dark), measured on 1x window captures
 * dated 2026-12-19 (window 931 x 438 pt). Drawing (MacContacts.tsx) and `macContactsLayout` both read these, so the
 * boxes a cursor aims at are the boxes drawn.
 */
import type { Box } from "../macos/kit";
import { textOf, type MacLocale } from "../macos/locale";
import { MENU, menuRows, menuWidth, type MenuItem } from "../macos/menu";
import { face, measure } from "../macos/text";
import { CONTACTS_LABELS as T } from "./labels";

export const K = {
  windowW: 931,
  windowH: 438,
  sidebarW: 223, // edge line at x = 222
  listW: 242, // card pane from x = 465
  sidebar: {
    pill: { x: 10, w: 203, h: 30, r: 8 },
    allCy: 67,
    firstHeaderCy: 104,
    itemGap: 26, // header centre to its item's centre
    groupPitch: 63, // header to the next header
    textX: 16,
  },
  toggle: { cx: 197, cy: 26, d: 36 },
  add: { cx: 438, cy: 26, d: 36 },
  search: [232, 54, 224, 35] as Box,
  list: {
    top: 89, // under the search field: the sticky section header's top
    headerH: 16,
    rowH: 52,
    avatarCx: 257,
    avatarD: 36,
    textX: 283,
    pillX: 233,
    pillW: 221,
    sepRight: 448,
  },
  card: {
    avatarCy: 120,
    avatarD: 114,
    nameCy: 202,
    actionsCy: 246,
    actionD: 39,
    actionPitch: 48,
    boxX: 54, // from the pane's left
    boxW: 359,
    firstBoxTop: 284,
    fieldH: 50,
    boxGap: 7,
    edit: [412, 9, 48, 34] as Box, // from the pane's left
  },
  sheet: { top: 128, padX: 38, fieldW: 232, gap: 7, h: 180 },
} as const;

export type ContactField = { label: "mobile" | "work" | "home" | "email"; value: string };
export type Contact = {
  id: string;
  first: string;
  last: string;
  company?: string;
  tint?: string;
  fields: ContactField[];
  note?: string;
};
export type ContactsAccount = { id: string; name?: string; kind: "icloud" | "mac" | "other" };

export type ContactsMenu = "none" | "file" | "export";
export type FileMenuId =
  | "newCard"
  | "newList"
  | "newListFromSelection"
  | "newSmartList"
  | "newSmartListFromSearch"
  | "close"
  | "save"
  | "import"
  | "exportPdf"
  | "export"
  | "print";

export type ContactsEvent =
  | { type: "select"; at: number; contact: string; duration?: number }
  | { type: "selectAll"; at: number; duration?: number }
  | { type: "group"; at: number; group: string; duration?: number }
  | { type: "openMenu"; at: number; duration?: number }
  | { type: "highlight"; at: number; item: string | null; duration?: number }
  | { type: "closeMenu"; at: number; duration?: number }
  | { type: "exportVcard"; at: number; duration?: number }
  | { type: "closeSheet"; at: number; duration?: number }
  | { type: "scroll"; at: number; to: number; duration?: number }
  | { type: "hover"; at: number; target: string | null; duration?: number }
  | { type: "press"; at: number; target: string; duration?: number };

export type ContactsInput = {
  selected: string | "all" | null;
  group: string;
  menu: ContactsMenu;
  highlight?: string;
  sheet: boolean;
  scroll: number;
  hover?: string;
  script: ContactsEvent[];
};

export type ContactsState = {
  selected: string | "all" | null;
  /** 0..1: how far ⌘A's highlight has run down the list. */
  allT: number;
  group: string;
  menuT: number;
  menu: ContactsMenu;
  highlight?: string;
  sheetT: number;
  scroll: number;
  hover?: string;
  pressed?: string;
  pressT: number;
};

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
type Ramp = { from: number; to: number; at: number; d: number };
const valueAt = (r: Ramp, frame: number) => r.from + (r.to - r.from) * ease(clamp01((frame - r.at) / Math.max(1, r.d)));
const still = (v: number): Ramp => ({ from: v, to: v, at: 0, d: 1 });

export const resolveContacts = (input: ContactsInput, frame: number): ContactsState => {
  const events = [...input.script].sort((a, b) => a.at - b.at);
  let selected = input.selected;
  let all = still(selected === "all" ? 1 : 0);
  let group = input.group;
  let menu: ContactsMenu = input.menu;
  let menuR = still(menu === "none" ? 0 : 1);
  let highlight = input.highlight ?? (menu === "export" ? "export" : undefined);
  let sheet = still(input.sheet ? 1 : 0);
  let scroll = still(input.scroll);
  let hover = input.hover;
  let pressed: string | undefined;
  let pressAt = -1e9;
  const set = (r: Ramp, to: number, at: number, d: number): Ramp => ({ from: valueAt(r, at), to, at, d });
  for (const e of events) {
    if (e.at > frame) break;
    switch (e.type) {
      case "select":
        selected = e.contact;
        all = still(0);
        break;
      case "selectAll":
        selected = "all";
        all = { from: 0, to: 1, at: e.at, d: e.duration ?? 14 };
        break;
      case "group":
        group = e.group;
        break;
      case "openMenu":
        menu = "file";
        highlight = undefined;
        menuR = set(menuR, 1, e.at, e.duration ?? 3);
        break;
      case "highlight":
        highlight = e.item ?? undefined;
        if (menu !== "none")
          menu = e.item === "export" || e.item === "vcard" || e.item === "archive" ? "export" : "file";
        break;
      case "closeMenu":
        menuR = set(menuR, 0, e.at, e.duration ?? 4);
        break;
      case "exportVcard":
        menuR = set(menuR, 0, e.at, 2);
        sheet = set(sheet, 1, e.at + 2, e.duration ?? 9);
        break;
      case "closeSheet":
        sheet = set(sheet, 0, e.at, e.duration ?? 7);
        break;
      case "scroll":
        scroll = set(scroll, e.to, e.at, e.duration ?? 14);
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
  const menuT = valueAt(menuR, frame);
  return {
    selected,
    allT: valueAt(all, frame),
    group,
    menuT,
    menu: menuT > 0 ? menu : "none",
    highlight,
    sheetT: valueAt(sheet, frame),
    scroll: Math.max(0, valueAt(scroll, frame)),
    hover,
    pressed,
    pressT: pressed ? Math.max(0, 1 - Math.abs(frame - pressAt - 2) / 5) : 0,
  };
};

// ---------- the list ----------

export const displayName = (c: Pick<Contact, "first" | "last" | "company">) =>
  [c.first, c.last].filter(Boolean).join(" ") || c.company || "";
export const initialsOf = (c: Pick<Contact, "first" | "last" | "company">) =>
  ((c.first[0] ?? "") + (c.last[0] ?? "")).toUpperCase() || (c.company?.[0] ?? "").toUpperCase();
const sortKey = (c: Contact) => (c.last || c.first || c.company || "").toLocaleLowerCase("en");

/** Contacts sorted by last name, under a letter header each, as rows with their top in list-content coordinates. */
export const listRows = (contacts: Contact[]) => {
  const sorted = [...contacts].sort((a, b) => sortKey(a).localeCompare(sortKey(b), "en"));
  const headers: { letter: string; y: number }[] = [];
  const rows: { contact: Contact; y: number }[] = [];
  let y = 0;
  let letter = "";
  for (const c of sorted) {
    const l = (sortKey(c)[0] ?? "#").toUpperCase();
    if (l !== letter) {
      letter = l;
      headers.push({ letter, y });
      y += K.list.headerH;
    }
    rows.push({ contact: c, y });
    y += K.list.rowH;
  }
  return { rows, headers, height: y };
};

/** The window's y of a list-content y at a scroll offset. */
export const listY = (y: number, scroll: number) => K.list.top + y - scroll;

// ---------- the sidebar ----------

export const sidebarRows = (accounts: ContactsAccount[], locale: MacLocale) => {
  const s = K.sidebar;
  const groups = accounts.map((a, i) => {
    const headerCy = s.firstHeaderCy + i * s.groupPitch;
    const title = a.kind === "mac" ? textOf(T.onMyMac, locale) : a.kind === "icloud" ? "iCloud" : (a.name ?? a.id);
    const item =
      a.kind === "mac" ? textOf(T.allOnMyMac, locale) : textOf(T.allFormat, locale).replace("%@", a.name ?? title);
    return { id: a.id, title, item, headerCy, itemCy: headerCy + s.itemGap };
  });
  const directoriesCy = s.firstHeaderCy + accounts.length * s.groupPitch;
  return { groups, directoriesCy };
};

// ---------- the File menu ----------

/** The File menu as Contacts 15 (macOS 26) shows it, top to bottom. */
export const fileMenu = (locale: MacLocale): MenuItem[] => [
  { id: "newCard", label: textOf(T.newCard, locale), shortcut: "⌘N" },
  { id: "newList", label: textOf(T.newList, locale), shortcut: "⇧⌘N" },
  { id: "newListFromSelection", label: textOf(T.newListFromSelection, locale) },
  { id: "newSmartList", label: textOf(T.newSmartList, locale), shortcut: "⌥⌘N" },
  { id: "newSmartListFromSearch", label: textOf(T.newSmartListFromSearch, locale), disabled: true },
  { separator: true },
  { id: "close", label: textOf(T.close, locale), shortcut: "⌘W" },
  { id: "save", label: textOf(T.save, locale), shortcut: "⌘S", disabled: true },
  { separator: true },
  { id: "import", label: textOf(T.import, locale), shortcut: "⌘O" },
  { id: "exportPdf", label: textOf(T.exportPdf, locale) },
  { id: "export", label: textOf(T.export, locale), submenu: true },
  { separator: true },
  { id: "print", label: textOf(T.print, locale), shortcut: "⌘P", icon: "print" },
];

export const exportMenu = (locale: MacLocale): MenuItem[] => [
  { id: "vcard", label: textOf(T.exportVcard, locale) },
  { id: "archive", label: textOf(T.archive, locale) },
];

/** The menu panels in window coordinates, the File menu's top-left at `origin` (the File title's left, under the bar). */
export const menuGeometry = (locale: MacLocale, origin: readonly [number, number]) => {
  const file = fileMenu(locale);
  const w = Math.max(menuWidth(file), locale === "en" ? 337 : 0);
  const { rows, height } = menuRows(file, w);
  const sub = exportMenu(locale);
  const subW = Math.max(menuWidth(sub), locale === "en" ? 147 : 0);
  const subRows = menuRows(sub, subW);
  const exportRow = rows.export!;
  const subX = origin[0] + w - 4.6;
  const subY = origin[1] + exportRow[1] - MENU.pad;
  const out: Record<string, Box> = { "menu.file": [origin[0], origin[1], w, height] };
  for (const [id, b] of Object.entries(rows)) out[`menu.file.${id}`] = [origin[0] + b[0], origin[1] + b[1], b[2], b[3]];
  out["menu.export"] = [subX, subY, subW, subRows.height];
  for (const [id, b] of Object.entries(subRows.rows)) out[`menu.export.${id}`] = [subX + b[0], subY + b[1], b[2], b[3]];
  return { file, sub, w, subW, out, subX, subY };
};

// ---------- the vCard save sheet ----------

export const sheetGeometry = (locale: MacLocale, width: number) => {
  const s = K.sheet;
  const labelW = Math.max(
    ...[T.saveAs, T.tags, T.where].map((l) => Math.ceil(measure(textOf(l, locale), face(13)))),
    locale === "en" ? 53 : 0,
  );
  const w = s.padX + labelW + s.gap + s.fieldW + s.padX;
  const x = Math.round((width - w) / 2);
  const fieldX = x + s.padX + labelW + s.gap;
  const buttonW = Math.max(
    81,
    ...[T.cancel, T.saveButton].map((l) => Math.ceil(measure(textOf(l, locale), face(13)) + 30)),
  );
  const right = x + w - 18;
  return {
    sheet: [x, s.top, w, s.h] as Box,
    labelRight: fieldX - s.gap,
    name: [fieldX, 147, s.fieldW, 26] as Box,
    tags: [fieldX, 183, s.fieldW, 27] as Box,
    where: [fieldX, 220, s.fieldW - 32, 26] as Box,
    disclosure: [fieldX + s.fieldW - 26, 220, 26, 26] as Box,
    cancel: [right - 2 * buttonW - 6, 265, buttonW, 26] as Box,
    save: [right - buttonW, 265, buttonW, 26] as Box,
  };
};
