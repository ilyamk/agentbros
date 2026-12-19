/**
 * Pure state and geometry of the `macos-settings` replica (System Settings, macOS 26, dark), measured on
 * 1x window captures dated 2026-12-19 (window 740 x 522 pt). Drawing (MacSettings.tsx) and
 * `macSettingsLayout` both read `resolveSettings`, so the boxes a cursor aims at are the boxes drawn.
 */
import { listOf, textOf, type MacLocale } from "../macos/locale";
import { face, wrapLines } from "../macos/text";
import { measure } from "../finder/text";
import { DATACLASSES, ICLOUD_SERVICES, SETTINGS_LABELS, SIDEBAR_PANES, type Dataclass } from "./labels";
import type { Box } from "../macos/kit";

export const S = {
  windowW: 740,
  windowH: 522,
  sidebarW: 232, // the 1 pt edge line sits at x = 231
  search: [10, 61, 212, 28] as Box,
  sidebarClipTop: 96,
  avatar: { cx: 35, cy: 119, d: 38 },
  nameX: 62,
  familyCy: 160,
  pane: { firstCy: 204.5, pitch: 32, groupGap: 13, iconCx: 28, textX: 46, pill: { x: 10, w: 212, h: 28, r: 8 } },
  nav: [241, 8, 72, 36] as Box,
  titleX: 325,
  titleCy: 26,
  content: { x: 252, w: 468, top: 64, radius: 12, gap: 12 },
  row: { iconX: 263, textX: 300, base: 39, line: 14, summaryW: 392, chevronX: 706 },
  toggleRowH: 42.5,
  privacyRowH: 40,
  switchX: 674,
  buttonH: 24,
  font: { body: 13, small: 11, title: 15, summary: 13 },
} as const;

export type SettingsAccount = {
  id: string;
  kind: "icloud" | "google" | "exchange" | "yahoo" | "aol" | "other";
  name: string;
  email?: string;
  services: Dataclass[];
};
export type PrivacyApp = { id: string; name: string; icon: string; on: boolean; access?: "full" | "add" };

export type SettingsInput = {
  width: number;
  height: number;
  locale: MacLocale;
  pane: string;
  accounts: SettingsAccount[];
  fullDiskAccess: PrivacyApp[];
  calendarApps: PrivacyApp[];
  script: SettingsEvent[];
  hover?: string;
};

export type SettingsEvent =
  | { type: "navigate"; at: number; pane: string; duration?: number }
  | { type: "open"; at: number; account: string; duration?: number }
  | { type: "back"; at: number; duration?: number }
  | { type: "toggle"; at: number; target: string; on?: boolean; duration?: number }
  | { type: "addAccount"; at: number; account: SettingsAccount; duration?: number }
  | { type: "hover"; at: number; target: string | null; duration?: number }
  | { type: "press"; at: number; target: string; duration?: number };

/** A pane id: a sidebar id, `account:<id>`, `full-disk-access` or `calendars` (Privacy & Security subpanes). */
export const sidebarOf = (pane: string) =>
  pane.startsWith("account:")
    ? "internet-accounts"
    : pane === "full-disk-access" || pane === "calendars"
      ? "privacy"
      : pane;

type Snapshot = {
  pane: string;
  history: string[];
  accounts: SettingsAccount[];
  fda: PrivacyApp[];
  cal: PrivacyApp[];
};

export type SettingsState = Snapshot & {
  /** Previous pane during a pane change and its progress (0..1). */
  prevPane?: string;
  paneT: number;
  /** Switches mid-toggle: target -> on-amount 0..1. */
  switchT: Record<string, number>;
  /** A newly added account row's growth (0..1) by id. */
  grow: Record<string, number>;
  hover?: string;
  pressed?: string;
  pressT: number;
};

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const progress = (frame: number, at: number, d: number) =>
  ease(Math.max(0, Math.min(1, (frame - at) / Math.max(1, d))));

/** The switch's layout name for a toggle `target` on the pane it was clicked on. */
const switchKey = (pane: string, target: string) => {
  const dc = /^switch\.(.+)$/.exec(target)?.[1];
  if (dc && pane.startsWith("account:")) return `account.${pane.slice(8)}.${dc}`;
  return target;
};

export const resolveSettings = (input: SettingsInput, frame: number): SettingsState => {
  const events = [...input.script].sort((a, b) => a.at - b.at);
  const snap: Snapshot = {
    pane: input.pane,
    history: [],
    accounts: input.accounts.map((a) => ({ ...a, services: [...a.services] })),
    fda: input.fullDiskAccess.map((a) => ({ ...a })),
    cal: input.calendarApps.map((a) => ({ ...a })),
  };
  let prevPane: string | undefined;
  let paneAt = -1e9;
  let paneD = 1;
  const switchT: Record<string, number> = {};
  const grow: Record<string, number> = {};
  let hover = input.hover;
  let pressed: string | undefined;
  let pressAt = -1e9;
  const go = (pane: string, at: number, d: number, push = true) => {
    if (pane === snap.pane) return;
    prevPane = snap.pane;
    if (push) snap.history.push(snap.pane);
    snap.pane = pane;
    paneAt = at;
    paneD = d;
  };
  for (const e of events) {
    if (e.at > frame) break;
    const d = e.duration ?? 8;
    switch (e.type) {
      case "navigate":
        go(e.pane, e.at, d);
        break;
      case "open":
        go(`account:${e.account}`, e.at, d);
        break;
      case "back": {
        const prev = snap.history.pop();
        if (prev) go(prev, e.at, d, false);
        break;
      }
      case "toggle": {
        const key = switchKey(snap.pane, e.target);
        const current = switchOn(snap, key);
        if (current === undefined) break;
        const next = e.on ?? !current;
        setSwitch(snap, key, next);
        const t = progress(frame, e.at, e.duration ?? 6);
        switchT[key] = next ? t : 1 - t;
        break;
      }
      case "addAccount":
        if (!snap.accounts.some((a) => a.id === e.account.id)) {
          snap.accounts.push({ ...e.account, services: [...e.account.services] });
          grow[e.account.id] = progress(frame, e.at, e.duration ?? 10);
        }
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
  const paneT = prevPane ? progress(frame, paneAt, paneD) : 1;
  const pressT = pressed ? Math.max(0, 1 - Math.abs(frame - pressAt - 2) / 5) : 0;
  return { ...snap, prevPane: paneT < 1 ? prevPane : undefined, paneT, switchT, grow, hover, pressed, pressT };
};

const switchOn = (s: Snapshot, key: string): boolean | undefined => {
  const acc = /^account\.(.+)\.(mail|contacts|calendars|notes)$/.exec(key);
  if (acc) {
    const a = s.accounts.find((x) => x.id === acc[1]);
    return a ? a.services.includes(acc[2] as Dataclass) : undefined;
  }
  const fda = /^fda\.(.+)$/.exec(key);
  if (fda) return s.fda.find((x) => x.id === fda[1])?.on;
  const cal = /^calendars\.(.+)$/.exec(key);
  if (cal) return s.cal.find((x) => x.id === cal[1])?.on;
  return undefined;
};

const setSwitch = (s: Snapshot, key: string, on: boolean) => {
  const acc = /^account\.(.+)\.(mail|contacts|calendars|notes)$/.exec(key);
  if (acc) {
    const a = s.accounts.find((x) => x.id === acc[1]);
    if (!a) return;
    const dc = acc[2] as Dataclass;
    a.services = on
      ? DATACLASSES.filter((d) => d === dc || a.services.includes(d))
      : a.services.filter((d) => d !== dc);
    return;
  }
  const fda = /^fda\.(.+)$/.exec(key);
  if (fda) {
    const app = s.fda.find((x) => x.id === fda[1]);
    if (app) app.on = on;
    return;
  }
  const cal = /^calendars\.(.+)$/.exec(key);
  if (cal) {
    const app = s.cal.find((x) => x.id === cal[1]);
    if (app) app.on = on;
  }
};

/** On-amount (0..1) of a switch by its full key. */
export const switchAmount = (state: SettingsState, key: string) =>
  key in state.switchT ? state.switchT[key]! : switchOn(state, key) ? 1 : 0;

// ---------- text ----------

export const accountSummary = (a: SettingsAccount, locale: MacLocale) => {
  if (a.kind === "icloud")
    return listOf(
      ICLOUD_SERVICES.map((k) => textOf(SETTINGS_LABELS[k], locale)),
      locale,
    );
  return listOf(
    DATACLASSES.filter((d) => a.services.includes(d)).map((d) => textOf(SETTINGS_LABELS[d], locale)),
    locale,
  );
};

export const paneTitle = (pane: string, state: Pick<Snapshot, "accounts">, locale: MacLocale) => {
  if (pane.startsWith("account:")) {
    const a = state.accounts.find((x) => x.id === pane.slice(8));
    return a ? (a.email ?? a.name) : "";
  }
  if (pane === "full-disk-access") return textOf(SETTINGS_LABELS.fullDiskAccess, locale);
  if (pane === "calendars") return textOf(SETTINGS_LABELS.calendarsPane, locale);
  for (const group of SIDEBAR_PANES) for (const p of group) if (p.id === pane) return textOf(p.label, locale);
  return "";
};

/** Width of a push button for its label (12 pt padding each side, 13 pt text). */
export const buttonWidth = (label: string) => Math.round(measure(label, face(S.font.body)) + 24);

// ---------- geometry ----------

export type SidebarRow = { id: string; cy: number; group: number };

export const sidebarRows = (): SidebarRow[] => {
  const rows: SidebarRow[] = [];
  let i = 0;
  SIDEBAR_PANES.forEach((group, g) =>
    group.forEach((p) => {
      rows.push({ id: p.id, cy: S.pane.firstCy + S.pane.pitch * i + S.pane.groupGap * g, group: g });
      i += 1;
    }),
  );
  return rows;
};

/** Sidebar scroll that keeps the selected pane in view (macOS scrolls it to the middle when it is off screen). */
export const sidebarScroll = (pane: string, height: number) => {
  const sel = sidebarOf(pane);
  const row = sidebarRows().find((r) => r.id === sel);
  if (!row) return 0;
  const last = sidebarRows().at(-1)!.cy + 24;
  if (row.cy + 22 <= height) return 0;
  const target = row.cy - (S.sidebarClipTop + height) / 2;
  return Math.max(0, Math.min(target, last - height));
};

export type AccountRowGeom = { account: SettingsAccount; top: number; h: number; lines: string[]; grow: number };

export const accountRows = (state: SettingsState, locale: MacLocale): AccountRowGeom[] => {
  let top = S.content.top;
  return state.accounts.map((account) => {
    const lines = wrapLines(accountSummary(account, locale), face(S.font.small), S.row.summaryW);
    const full = S.row.base + S.row.line * lines.length;
    const g = state.grow[account.id] ?? 1;
    const row = { account, top, h: full * g, lines, grow: g };
    top += row.h;
    return row;
  });
};

export type PaneGeometry = { boxes: Record<string, Box> };

/** Boxes of a pane's controls (window coordinates, before any pane transition offset). */
export const paneBoxes = (
  pane: string,
  state: SettingsState,
  locale: MacLocale,
  width: number,
): Record<string, Box> => {
  const out: Record<string, Box> = {};
  const right = S.content.x + S.content.w;
  if (pane === "internet-accounts") {
    const rows = accountRows(state, locale);
    for (const r of rows) if (r.h > 4) out[`account.${r.account.id}`] = [S.content.x, r.top, S.content.w, r.h];
    const bottom = rows.length ? rows.at(-1)!.top + rows.at(-1)!.h : S.content.top;
    const label = textOf(SETTINGS_LABELS.addAccount, locale);
    const w = buttonWidth(label);
    out.addAccount = [right - 34 - w, bottom + 20, w, S.buttonH];
    out.help = [right - 25, bottom + 20, 24, 24];
  } else if (pane.startsWith("account:")) {
    const label = textOf(SETTINGS_LABELS.details, locale);
    const w = buttonWidth(label);
    out.details = [right - 10 - w, S.content.top + 6, w, S.buttonH];
    const top = S.content.top + 51 + S.content.gap;
    DATACLASSES.forEach((dc, i) => {
      out[`row.${dc}`] = [S.content.x, top + i * S.toggleRowH, S.content.w, S.toggleRowH];
      out[`switch.${dc}`] = [S.switchX, top + (i + 0.5) * S.toggleRowH - 8.5, 36, 17];
    });
    const bottom = top + DATACLASSES.length * S.toggleRowH;
    const del = textOf(SETTINGS_LABELS.deleteAccount, locale);
    out.deleteAccount = [S.content.x, bottom + 20, buttonWidth(del), S.buttonH];
    out.help = [right - 25, bottom + 20, 24, 24];
  } else if (pane === "full-disk-access") {
    const { listTop } = privacyHeader(SETTINGS_LABELS.fdaSummary, locale);
    state.fda.forEach((app, i) => {
      const top = listTop + i * S.privacyRowH;
      out[`row.${app.id}`] = [S.content.x, top, S.content.w, S.privacyRowH];
      out[`fda.${app.id}`] = [S.switchX, top + S.privacyRowH / 2 - 8.5, 36, 17];
    });
    const barTop = listTop + state.fda.length * S.privacyRowH;
    out["fda.add"] = [S.content.x + 2, barTop, 22, 24];
    out["fda.remove"] = [S.content.x + 26, barTop, 22, 24];
  } else if (pane === "calendars") {
    const { listTop } = privacyHeader(SETTINGS_LABELS.calendarsSummary, locale);
    const opt = textOf(SETTINGS_LABELS.options, locale);
    const w = buttonWidth(opt);
    state.cal.forEach((app, i) => {
      const top = listTop + i * 56;
      out[`row.${app.id}`] = [S.content.x, top, S.content.w, 56];
      out[`options.${app.id}`] = [right - 10 - w, top + 10.5, w, S.buttonH];
      out[`calendars.${app.id}`] = [right - 10 - w - 8 - 36, top + 16.5, 36, 17];
    });
  }
  void width;
  return out;
};

/** The summary paragraph at the top of a privacy pane's card and where its list starts. */
export const privacyHeader = (label: { en: string; ru: string }, locale: MacLocale) => {
  const lines = wrapLines(label[locale], face(S.font.summary), S.content.w - 20);
  const textTop = S.content.top + 10;
  const sepY = textTop + lines.length * 16 + 10.5;
  return { lines, textTop, sepY, listTop: sepY + 1 };
};
