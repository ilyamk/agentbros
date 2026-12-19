/**
 * The app replicas a walkthrough can record (`source.adapter: "replica"`): how each is sized and laid out at the
 * window's own origin, and what a click on one of its targets does. Boxes are CSS pixels from the window's top-left.
 * The ids, menu bar names and Dock names are in registry.ts (plain data the schema reads); every id there needs an
 * adapter here.
 */
import type React from "react";
import { MacFinder, macFinderLayout } from "../../../motion/library/ui/MacFinder";
import { CodexApp, codexAppLayout } from "../../../motion/library/ui/CodexApp";
import { ClaudeCodeApp, claudeCodeAppLayout } from "../../../motion/library/ui/ClaudeCodeApp";
import { MacSettings, macSettingsLayout } from "../../../motion/library/ui/MacSettings";
import { AppleMail, appleMailLayout } from "../../../motion/library/ui/AppleMail";
import { TelegramLite, telegramLiteLayout } from "../../../motion/library/ui/TelegramLite";

import type { ReplicaApp } from "./registry";

export { REPLICA_APPS, type ReplicaApp } from "./registry";

type Box = [number, number, number, number];
type Props = Record<string, unknown>;
type Event = { type: string; at: number } & Record<string, unknown>;

export type ReplicaAdapter = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  component: React.ComponentType<any>;
  /** Props the host always sets: the window at the origin, no shadow (the desktop draws the window's own). */
  fixed: (props: Props) => Props;
  size: (props: Props) => [number, number];
  layout: (props: Props, frame: number) => Record<string, Box>;
  click: (target: string, at: number) => Event | null;
  cursor: (target: string) => string;
  /** The page behind the window's rounded corners. */
  background: string;
};

const num = (value: unknown, fallback: number) => (typeof value === "number" ? value : fallback);
const after = (target: string, prefix: string) => (target.startsWith(prefix) ? target.slice(prefix.length) : null);
const POINTER = "pointer";

/** Adds `<prefix>last`, the last of the numbered boxes `<prefix>0…n` (the newest message), when the app has none. */
const withLast = (boxes: Record<string, Box>, prefix: string) => {
  if (boxes[`${prefix}last`]) return boxes;
  const last = Object.keys(boxes)
    .filter((k) => k.startsWith(prefix) && /^\d+$/.test(k.slice(prefix.length)))
    .sort((a, b) => Number(a.slice(prefix.length)) - Number(b.slice(prefix.length)))
    .pop();
  return last ? { ...boxes, [`${prefix}last`]: boxes[last] } : boxes;
};

export const replicaApps: Record<ReplicaApp, ReplicaAdapter> = {
  finder: {
    component: MacFinder,
    fixed: (p) => ({ ...p, shadow: false, scale: 1 }),
    size: (p) => [num(p.width, 920), num(p.height, 436)],
    layout: (p, frame) => macFinderLayout(p, frame),
    click: (target, at) => {
      const label = after(target, "sidebar.");
      if (label) return { type: "sidebar", at, label };
      const row = /^row\.(\d+)\.(.+)$/.exec(target);
      if (row) return { type: "select", at, column: Number(row[1]), name: row[2] };
      if (target === "back" || target === "forward") return { type: target, at };
      const view = after(target, "view.");
      if (view) return { type: "view", at, mode: view };
      return { type: "press", at, target };
    },
    cursor: (target) => (/^(sidebar|row|back|forward|view)\b/.test(target) ? "default" : POINTER),
    background: "#1e1e1e",
  },
  codex: {
    component: CodexApp,
    fixed: (p) => ({ ...p, shadow: false, scale: 1, x: 0, y: 0 }),
    size: (p) => [num(p.width, 1315), num(p.height, 830)],
    layout: (p, frame) => {
      const [width, height] = replicaApps.codex.size(p);
      return codexAppLayout(p, frame, { width, height });
    },
    click: (target, at) => {
      if (target === "send") return { type: "send", at };
      if (target === "newChat") return { type: "select", at, target: "newChat" };
      const row = after(target, "sidebar.");
      if (row) return { type: "select", at, target: row };
      return { type: "press", at, target };
    },
    cursor: (target) => (target === "composer" || target === "composerInput" ? "text" : POINTER),
    background: "#181818",
  },
  "claude-code": {
    component: ClaudeCodeApp,
    fixed: (p) => ({ ...p, shadow: false }),
    size: (p) => [num(p.width, 1166), num(p.height, 786)],
    layout: (p, frame) => withLast(claudeCodeAppLayout(p, frame), "message."),
    click: (target, at) => (target === "send" ? { type: "send", at } : null),
    cursor: (target) => (target === "composer" ? "text" : POINTER),
    background: "#1f1e1d",
  },
  "macos-settings": {
    component: MacSettings,
    fixed: (p) => ({ ...p, shadow: false, scale: 1 }),
    size: (p) => [num(p.width, 740), num(p.height, 522)],
    layout: (p, frame) => macSettingsLayout(p, frame),
    click: (target, at) => {
      const pane = after(target, "sidebar.");
      if (pane) return { type: "navigate", at, pane };
      if (/^account\.[^.]+$/.test(target)) return { type: "open", at, account: target.slice("account.".length) };
      if (target === "back") return { type: "back", at };
      if (/^(switch|fda|calendars)\./.test(target)) return { type: "toggle", at, target };
      return { type: "press", at, target };
    },
    cursor: () => "default",
    background: "#1e1e1e",
  },
  "apple-mail": {
    component: AppleMail,
    fixed: (p) => ({ ...p, shadow: false, scale: 1 }),
    size: (p) => [num(p.width, 1022), num(p.height, 617)],
    layout: (p, frame) => appleMailLayout(p, frame),
    click: (target, at) => {
      const provider = after(target, "provider.");
      if (provider) return { type: "choose", at, provider };
      if (target === "sheet.chooseList") return { type: "showProviders", at };
      if (target === "alert.openBrowser" || target === "alert.cancel") return { type: "closeAlert", at };
      if (target === "sheet.cancel") return { type: "close", at };
      const message = after(target, "message.");
      if (message && /^\d+$/.test(message)) return { type: "select", at, message: Number(message) };
      return { type: "press", at, target };
    },
    cursor: (target) => (target === "sheet.email" ? "text" : "default"),
    background: "#1e1e1e",
  },
  "telegram-lite": {
    component: TelegramLite,
    fixed: (p) => ({ ...p, shadow: false, scale: 1 }),
    size: (p) => [num(p.width, 1005), num(p.height, 726)],
    layout: (p, frame) => telegramLiteLayout(p, frame),
    click: (target, at) => {
      if (target === "menu") return { type: "openMenu", at };
      if (target === "menu.outside") return { type: "closeMenu", at };
      if (target === "menu.settings") return { type: "openSettings", at };
      if (target === "settings.advanced") return { type: "open", at, page: "advanced" };
      if (target === "advanced.back") return { type: "back", at };
      if (target === "settings.close" || target === "advanced.close") return { type: "closeSettings", at };
      if (target === "advanced.exportData") return { type: "openExport", at };
      const format = after(target, "export.format.");
      if (format) return { type: "format", at, value: format };
      if (target === "export.cancel") return { type: "cancelExport", at };
      if (target === "export.start") return { type: "startExport", at };
      if (/^(export|progress|done)\.close$/.test(target)) return { type: "closeExport", at };
      const option = after(target, "export.");
      if (option && option !== "sizeLimit") return { type: "toggle", at, option };
      return { type: "press", at, target };
    },
    cursor: () => "default",
    background: "#0e1621",
  },
};
