/**
 * Pure state and geometry of the `apple-mail` replica (Mail, macOS 26, dark), measured on 1x window
 * captures dated 2026-12-19 (window 1022 x 617 pt). Drawing (AppleMail.tsx) and `appleMailLayout` both
 * read `resolveMail`, so the boxes a cursor aims at are the boxes drawn.
 */
import type { Box } from "../macos/kit";
import { textOf, type MacLocale } from "../macos/locale";
import { face, wrapLines } from "../macos/text";
import { MAIL_LABELS, PROVIDERS, type Provider } from "./labels";

export const M = {
  windowW: 1022,
  windowH: 617,
  sidebarW: 208, // edge line at x = 207
  listX: 208,
  listW: 400, // detail pane from x = 608
  sidebar: {
    headerX: 18,
    favoritesCy: 61,
    firstCy: 87,
    pitch: 32,
    pill: { x: 10, w: 188, h: 31, r: 8 },
    chevronCx: 19,
    iconCx: 38,
    textX: 56,
    countRight: 188,
    smartGap: 38, // from the last favourite's centre to the Smart Mailboxes header
  },
  toggle: { cx: 182, cy: 26, d: 36 },
  list: { titleX: 228, titleCy: 18, subCy: 34, top: 65, rowH: 80, dotCx: 232, textX: 246, right: 588 },
  toolbar: {
    cy: 26.5,
    h: 35,
    filter: [461, 72],
    compose: [552, 35],
    reply: [596, 114],
    archive: [720, 111],
    move: [840, 48],
    flag: [897, 71],
    search: [978, 35],
  },
  // the Add Account sheet: centred, 470 pt wide
  sheet: {
    w: 470,
    emailTop: 100,
    emailH: 416,
    listTop: 53,
    listH: 523,
    footerH: 65,
    padX: 21,
    listScroll: 39,
    providerRowH: 51,
  },
  alert: [381, 207, 259, 203] as Box,
} as const;

export type MailMailbox = { id: string; count: number };
export type MailAccount = { id: string; name: string; count: number };
export type MailMessage = {
  sender: string;
  account: string;
  time: string;
  subject: string;
  preview: string;
  unread?: boolean;
};

export type MailEvent =
  | { type: "openSheet"; at: number; duration?: number }
  | { type: "type"; at: number; text: string; duration?: number }
  | { type: "showProviders"; at: number; duration?: number }
  | { type: "scroll"; at: number; to: number; duration?: number }
  | { type: "choose"; at: number; provider: Provider; duration?: number }
  | { type: "alert"; at: number; provider?: "google"; duration?: number }
  | { type: "closeAlert"; at: number; duration?: number }
  | { type: "close"; at: number; duration?: number }
  | { type: "select"; at: number; message: number; duration?: number }
  | { type: "hover"; at: number; target: string | null; duration?: number }
  | { type: "press"; at: number; target: string; duration?: number };

export type MailInput = {
  width: number;
  height: number;
  sheet: "none" | "email" | "providers" | "alert";
  email: string;
  scroll?: number;
  selected?: number;
  script: MailEvent[];
  hover?: string;
};

export type MailState = {
  /** Sheet visibility 0..1 (it fades and drops in from the title bar). */
  sheetT: number;
  /** Provider list expansion 0..1 (the sheet grows and the content scrolls). */
  listT: number;
  scroll: number;
  alertT: number;
  email: string;
  caret: boolean;
  chosen?: Provider;
  chosenT: number;
  selected?: number;
  hover?: string;
  pressed?: string;
  pressT: number;
};

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/** A value that eases from its old to its new level over [at, at + d]. */
type Ramp = { from: number; to: number; at: number; d: number };
const valueAt = (r: Ramp, frame: number) => r.from + (r.to - r.from) * ease(clamp01((frame - r.at) / Math.max(1, r.d)));

export const resolveMail = (input: MailInput, frame: number): MailState => {
  const events = [...input.script].sort((a, b) => a.at - b.at);
  const start = input.sheet;
  const ramp = (v: number): Ramp => ({ from: v, to: v, at: 0, d: 1 });
  let sheet = ramp(start === "none" ? 0 : 1);
  let list = ramp(start === "providers" || start === "alert" ? 1 : 0);
  let alert = ramp(start === "alert" ? 1 : 0);
  let scroll = ramp(input.scroll ?? (start === "providers" || start === "alert" ? M.sheet.listScroll : 0));
  let email = input.email;
  let typing: { text: string; at: number; d: number; base: string } | undefined;
  let chosen: Provider | undefined = start === "alert" ? "google" : undefined;
  let chosenAt = -1e9;
  let selected = input.selected;
  let hover = input.hover;
  let pressed: string | undefined;
  let pressAt = -1e9;
  const set = (r: Ramp, to: number, at: number, d: number): Ramp => ({ from: valueAt(r, at), to, at, d });
  for (const e of events) {
    if (e.at > frame) break;
    switch (e.type) {
      case "openSheet":
        sheet = set(sheet, 1, e.at, e.duration ?? 9);
        list = set(list, 0, e.at, 1);
        scroll = set(scroll, 0, e.at, 1);
        alert = set(alert, 0, e.at, 1);
        chosen = undefined;
        break;
      case "type":
        typing = { text: e.text, at: e.at, d: e.duration ?? Math.max(1, e.text.length * 2), base: email };
        email = email + e.text;
        break;
      case "showProviders":
        list = set(list, 1, e.at, e.duration ?? 12);
        scroll = set(scroll, M.sheet.listScroll, e.at, e.duration ?? 12);
        break;
      case "scroll":
        scroll = set(scroll, e.to, e.at, e.duration ?? 14);
        break;
      case "choose":
        chosen = e.provider;
        chosenAt = e.at;
        if (e.provider === "google") alert = set(alert, 1, e.at + 6, e.duration ?? 8);
        break;
      case "alert":
        chosen = "google";
        alert = set(alert, 1, e.at, e.duration ?? 8);
        break;
      case "closeAlert":
        alert = set(alert, 0, e.at, e.duration ?? 6);
        chosen = undefined;
        break;
      case "close":
        alert = set(alert, 0, e.at, 4);
        sheet = set(sheet, 0, e.at, e.duration ?? 8);
        break;
      case "select":
        selected = e.message;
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
  let shown = email;
  if (typing && frame < typing.at + typing.d) {
    const n = Math.floor(((frame - typing.at) / typing.d) * typing.text.length);
    shown = typing.base + typing.text.slice(0, Math.max(0, n));
  }
  const maxScroll = contentHeight() - visibleHeight(1);
  return {
    sheetT: valueAt(sheet, frame),
    listT: valueAt(list, frame),
    scroll: Math.max(0, Math.min(maxScroll, valueAt(scroll, frame))),
    alertT: valueAt(alert, frame),
    email: shown,
    caret: Math.floor(frame / 15) % 2 === 0,
    chosen,
    chosenT: chosen ? clamp01((frame - chosenAt) / 3) : 0,
    selected,
    hover,
    pressed,
    pressT: pressed ? Math.max(0, 1 - Math.abs(frame - pressAt - 2) / 5) : 0,
  };
};

// ---------- sheet geometry (content coordinates: from the sheet's top, before scrolling) ----------

export const SC = {
  titleCy: 33,
  enterCy: 56,
  field: [21, 75, 428, 37] as Box,
  continueBtn: [372, 124, 77, 23] as Box,
  hintTop: 128,
  orCy: 166,
  chooseCy: 190,
  listTop: 209,
} as const;

export const contentHeight = () => SC.listTop + PROVIDERS.length * M.sheet.providerRowH + 21;
export const visibleHeight = (listT: number) => sheetFrame(listT).h - M.sheet.footerH;

/** The sheet's frame in window coordinates for a list expansion amount. */
export const sheetFrame = (listT: number) => {
  const top = M.sheet.emailTop + (M.sheet.listTop - M.sheet.emailTop) * listT;
  const h = M.sheet.emailH + (M.sheet.listH - M.sheet.emailH) * listT;
  return { x: (M.windowW - M.sheet.w) / 2, top, w: M.sheet.w, h };
};

/** The sheet's controls in window coordinates (clipped to its scroll area by the caller). */
export const sheetBoxes = (state: MailState, width: number): Record<string, Box> => {
  const f = sheetFrame(state.listT);
  const x0 = f.x + (width - M.windowW) / 2;
  const y = (c: number) => f.top + c - state.scroll;
  const out: Record<string, Box> = {};
  out.sheet = [x0, f.top, f.w, f.h];
  out["sheet.email"] = [x0 + SC.field[0], y(SC.field[1]), SC.field[2], SC.field[3]];
  out["sheet.continue"] = [x0 + SC.continueBtn[0], y(SC.continueBtn[1]), SC.continueBtn[2], SC.continueBtn[3]];
  if (state.listT < 0.5) out["sheet.chooseList"] = [x0 + 44, y(SC.hintTop + 14), 100, 14];
  if (state.listT > 0.5)
    PROVIDERS.forEach((p, i) => {
      out[`provider.${p}`] = [x0 + 20, y(SC.listTop + i * M.sheet.providerRowH), 430, M.sheet.providerRowH];
    });
  const footTop = f.top + f.h - M.sheet.footerH;
  out["sheet.help"] = [x0 + 20, footTop + 21, 24, 24];
  out["sheet.cancel"] = [x0 + f.w - 21 - 65, footTop + 21, 65, 24];
  return out;
};

/**
 * The Google alert's text lines and height: it grows with its wrapped text around the reference's centre
 * (en: 3 + 2 lines, 259 x 203 at y 207).
 */
export const alertLayout = (locale: MacLocale) => {
  const w = M.alert[2];
  const textW = w - 44;
  const title = wrapLines(textOf(MAIL_LABELS.googleTitle, locale), face(13, 700), textW);
  const body = wrapLines(textOf(MAIL_LABELS.googleBody, locale), face(13, 400), textW);
  const titleTop = 19;
  const bodyTop = titleTop + title.length * 16 + 10;
  const openTop = bodyTop + body.length * 16 + 16;
  const cancelTop = openTop + 34;
  const h = cancelTop + 28 + 16;
  const cy = M.alert[1] + M.alert[3] / 2;
  return { title, body, titleTop, bodyTop, openTop, cancelTop, w, h, top: Math.round(cy - h / 2) };
};

export const alertBoxes = (width: number, locale: MacLocale = "en"): Record<string, Box> => {
  const a = alertLayout(locale);
  const x = M.alert[0] + (width - M.windowW) / 2;
  return {
    alert: [x, a.top, a.w, a.h],
    "alert.openBrowser": [x + 16, a.top + a.openTop, a.w - 32, 28],
    "alert.cancel": [x + 16, a.top + a.cancelTop, a.w - 32, 28],
  };
};

/** Sidebar rows: the four favourites, then the accounts under Smart Mailboxes. */
export const sidebarLayout = (mailboxes: number, accounts: number) => {
  const s = M.sidebar;
  const fav = Array.from({ length: mailboxes }, (_, i) => s.firstCy + i * s.pitch);
  const smartCy = (fav.at(-1) ?? s.favoritesCy) + s.smartGap;
  const acc = Array.from({ length: accounts }, (_, i) => smartCy + s.pitch * (i + 1));
  return { fav, smartCy, acc };
};
