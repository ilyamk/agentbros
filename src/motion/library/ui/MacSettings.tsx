import React from "react";
import { useCurrentFrame } from "remotion";
import { z } from "zod";
import {
  Chevron,
  HelpButton,
  Label,
  PushButton,
  Switch,
  TrafficLights,
  WindowFrame,
  abs,
  mix,
  type Box,
} from "./macos/kit";
import { MAC_LOCALES, textOf, type MacLocale } from "./macos/locale";
import { DATACLASSES, SETTINGS_LABELS, SIDEBAR_PANES } from "./settings/labels";
import { AccountIcon, AppIcon, DataclassIcon, SidebarIcon, type AppIconKind } from "./settings/icons";
import {
  S,
  accountRows,
  paneBoxes,
  paneTitle,
  privacyHeader,
  resolveSettings,
  sidebarOf,
  sidebarRows,
  sidebarScroll,
  switchAmount,
  type SettingsInput,
  type SettingsState,
} from "./settings/model";

/**
 * MacSettings: a pixel-faithful replica of macOS 26 System Settings (dark), rebuilt at 1:1 from 1x window
 * captures dated 2026-12-19 (window 740 x 522 pt).
 *
 * - Panes: Internet Accounts (account list, Add Account…), an account page (Mail, Contacts, Calendars,
 *   Notes switches, Details…, Delete Account…), Privacy & Security › Full Disk Access (app switches, + −)
 *   and Privacy & Security › Calendars (app row with Full Access and Options…). Other sidebar panes show
 *   their title over an empty pane.
 * - `locale`: "en" or "ru"; every label is macOS's own localisation (settings/labels.ts names each
 *   string's .loctable and key). Demo data only (Alex Morgan, example.com).
 * - Motion is a frame-pure `script` (30 fps): navigate, open an account, back, toggle a switch, add an
 *   account row, hover, press. `macSettingsLayout(props, frame)` returns the boxes of named targets
 *   with locale-independent names (sidebar.<pane>, account.<id>, switch.<dataclass>, fda.<app>,
 *   calendars.<app>, addAccount, back…), from the same geometry that draws the window.
 * - Not modelled: search results in the sidebar, the iCloud page, sheets (Add Account's provider list
 *   lives in the `apple-mail` replica), scrolling of long panes.
 */

const accountSchema = z.object({
  id: z.string().describe("Locale-independent id: layout target account.<id>, open event's `account`"),
  kind: z.enum(["icloud", "google", "exchange", "yahoo", "aol", "other"]).describe("Account type (its icon)"),
  name: z.string().describe("Row title, e.g. 'Alex Morgan' or 'Work'"),
  email: z
    .string()
    .optional()
    .describe(
      "Address (optional, a lesson's demo data): the account page's subtitle and title; the name stands in without one",
    ),
  services: z
    .array(z.enum(DATACLASSES))
    .default(["mail", "contacts", "calendars", "notes"])
    .describe("Enabled dataclasses (the row's summary and the account page's switches)"),
});

const appIcons = ["okko", "whatsapp", "telegram", "terminal", "claude", "codex", "dropbox", "generic"] as const;
const privacyAppSchema = z.object({
  id: z.string().describe("Locale-independent id: layout target fda.<id> / calendars.<id>"),
  name: z.string(),
  icon: z.enum(appIcons).default("generic"),
  on: z.boolean().default(false),
  access: z.enum(["full", "add"]).optional().describe("Calendars: 'Full Access' subtitle"),
});

const at = z.number().min(0).describe("Frame (30 fps) at which the event happens");
const duration = z.number().min(1).optional().describe("Transition length in frames");

export const macSettingsEventSchema = z.discriminatedUnion("type", [
  z
    .object({ type: z.literal("navigate"), at, duration, pane: z.string() })
    .describe("Go to a pane: a sidebar id (internet-accounts, privacy…), full-disk-access, calendars or account:<id>"),
  z.object({ type: z.literal("open"), at, duration, account: z.string() }).describe("Open an account's page"),
  z.object({ type: z.literal("back"), at, duration }).describe("Press the back button"),
  z
    .object({ type: z.literal("toggle"), at, duration, target: z.string(), on: z.boolean().optional() })
    .describe("Flip a switch: switch.<dataclass> on an account page, fda.<app>, calendars.<app>"),
  z
    .object({ type: z.literal("addAccount"), at, duration, account: accountSchema })
    .describe("Append an account row to Internet Accounts (it grows in)"),
  z
    .object({ type: z.literal("hover"), at, duration, target: z.string().nullable() })
    .describe("Hover highlight on a layout target; null clears"),
  z.object({ type: z.literal("press"), at, duration, target: z.string() }).describe("Momentary pressed button"),
]);

const ALL: z.output<typeof accountSchema>["services"] = ["mail", "contacts", "calendars", "notes"];
export const defaultSettingsAccounts: z.output<typeof accountSchema>[] = [
  { id: "icloud", kind: "icloud", name: "iCloud", services: ALL },
  { id: "alex", kind: "google", name: "Alex Morgan", services: ALL },
  { id: "work", kind: "google", name: "Work", services: ALL },
];

export const macSettingsSchema = z.object({
  width: z.number().min(600).default(S.windowW).describe("Window width in points (reference: 740)"),
  height: z.number().min(400).default(S.windowH).describe("Window height in points (reference: 522)"),
  scale: z.number().positive().default(1).describe("Uniform scale of the whole window"),
  shadow: z.boolean().default(true).describe("Draw the macOS window shadow"),
  active: z.boolean().default(true).describe("Key window: coloured traffic lights (false: grey)"),
  locale: z.enum(MAC_LOCALES).default("en").describe("Interface language: en or ru (macOS's own strings)"),
  user: z
    .object({ name: z.string(), initials: z.string(), color: z.string() })
    .default({ name: "Alex Morgan", initials: "AM", color: "#7A8CA8" })
    .describe("Apple Account at the top of the sidebar (a drawn monogram avatar)"),
  pane: z
    .string()
    .default("internet-accounts")
    .describe("Open pane: internet-accounts, account:<id>, full-disk-access, calendars or another sidebar id"),
  accounts: z.array(accountSchema).default(defaultSettingsAccounts).describe("Internet Accounts rows, top to bottom"),
  fullDiskAccess: z
    .array(privacyAppSchema)
    .default([
      { id: "claude", name: "Claude", icon: "claude", on: true },
      { id: "codex", name: "Codex", icon: "codex", on: false },
      { id: "dropbox", name: "Dropbox", icon: "dropbox", on: false },
      { id: "okko", name: "OKKO", icon: "okko", on: false },
      { id: "telegram", name: "Telegram Lite", icon: "telegram", on: false },
      { id: "terminal", name: "Terminal", icon: "terminal", on: false },
      { id: "whatsapp", name: "WhatsApp", icon: "whatsapp", on: false },
    ])
    .describe("Full Disk Access apps (alphabetical, as macOS lists them)"),
  calendarApps: z
    .array(privacyAppSchema)
    .default([{ id: "okko", name: "OKKO", icon: "okko", on: true, access: "full" }])
    .describe("Privacy & Security › Calendars apps"),
  sidebarScroll: z
    .union([z.number().min(0), z.literal("reveal")])
    .default(0)
    .describe(
      "Sidebar scroll in points; 'reveal' scrolls the selected pane into view (System Settings keeps 0 when a pane is chosen from a link)",
    ),
  hover: z.string().optional().describe("Initial hover target"),
  script: z.array(macSettingsEventSchema).default([]).describe("Timed events (30 fps), applied in order of `at`"),
});

export type MacSettingsProps = z.input<typeof macSettingsSchema>;
export const macSettingsDefaults: z.output<typeof macSettingsSchema> = macSettingsSchema.parse({});

type Parsed = z.output<typeof macSettingsSchema>;

const toInput = (p: Parsed): SettingsInput => ({
  width: p.width,
  height: p.height,
  locale: p.locale,
  pane: p.pane,
  accounts: p.accounts,
  fullDiskAccess: p.fullDiskAccess,
  calendarApps: p.calendarApps,
  script: p.script as SettingsInput["script"],
  hover: p.hover,
});

const C = {
  window: "#222222",
  sidebar: "#262829",
  sidebarEdge: "#313334",
  card: "#292929",
  separator: "#323232",
  text: "#E6E6E6",
  title: "#EDEDED",
  secondary: "#9A9A9A",
  summary: "#A6A6A6",
  sidebarText: "#E8E8E8",
  select: "#3F4042",
  search: "#4E5051",
  footer: "#2E2E30",
};

// ---------- layout ----------

/**
 * Boxes `[x, y, w, h]` in CSS pixels from the window's top-left at `frame`. Names: window, close,
 * minimize, zoom, search, appleAccount, family, back, forward, title, sidebar.<pane id>, and the open
 * pane's controls: account.<id>, addAccount, help (Internet Accounts); details, row.<dataclass>,
 * switch.<dataclass>, deleteAccount (account page); row.<app>, fda.<app>, fda.add, fda.remove (Full Disk
 * Access); row.<app>, calendars.<app>, options.<app> (Calendars).
 */
export const macSettingsLayout = (props: MacSettingsProps = {}, frame = 0): Record<string, Box> => {
  const p = macSettingsSchema.parse(props);
  const s = resolveSettings(toInput(p), frame);
  const k = p.scale;
  const out: Record<string, Box> = {};
  const put = (name: string, b: Box) => {
    out[name] = [b[0] * k, b[1] * k, b[2] * k, b[3] * k];
  };
  put("window", [0, 0, p.width, p.height]);
  ["close", "minimize", "zoom"].forEach((n, i) => put(n, [19 + 23 * i, 19, 14, 14]));
  put("search", S.search);
  put("back", [S.nav[0], S.nav[1], 36, S.nav[3]]);
  put("forward", [S.nav[0] + 36, S.nav[1], 36, S.nav[3]]);
  put("title", [S.titleX, 14, 300, 24]);
  const scroll = p.sidebarScroll === "reveal" ? sidebarScroll(s.pane, p.height) : p.sidebarScroll;
  const clip = (name: string, b: Box) => {
    const top = Math.max(b[1], S.sidebarClipTop);
    const bottom = Math.min(b[1] + b[3], p.height);
    if (bottom - top > 4) put(name, [b[0], top, b[2], bottom - top]);
  };
  clip("appleAccount", [S.pane.pill.x, 100 - scroll, S.pane.pill.w, 38]);
  clip("family", [S.pane.pill.x, S.familyCy - 14 - scroll, S.pane.pill.w, 28]);
  for (const row of sidebarRows())
    clip(`sidebar.${row.id}`, [S.pane.pill.x, row.cy - S.pane.pill.h / 2 - scroll, S.pane.pill.w, S.pane.pill.h]);
  for (const [name, b] of Object.entries(paneBoxes(s.pane, s, p.locale, p.width))) {
    const bottom = Math.min(b[1] + b[3], p.height);
    if (bottom - b[1] > 4) put(name, [b[0], b[1], b[2], bottom - b[1]]);
  }
  return out;
};

// ---------- drawing ----------

const Avatar: React.FC<{ initials: string; color: string; cx: number; cy: number; d: number }> = ({
  initials,
  color,
  cx,
  cy,
  d,
}) => (
  <div
    style={{
      ...abs(cx - d / 2, cy - d / 2, d, d),
      borderRadius: "50%",
      background: `linear-gradient(180deg, ${color} 0%, #4E5A6E 100%)`,
      boxShadow: "0 0 0 1px rgba(255,255,255,0.08)",
    }}
  >
    <Label x={d / 2} cy={d / 2} size={d * 0.4} weight={600} anchor="center" color="#FFFFFF">
      {initials}
    </Label>
  </div>
);

const FamilyGlyph: React.FC<{ x: number; cy: number }> = ({ x, cy }) => (
  <>
    {[0, 1].map((i) => (
      <div
        key={i}
        style={{
          ...abs(x + i * 15, cy - 9.5, 19, 19),
          borderRadius: "50%",
          background: i === 0 ? "linear-gradient(180deg,#9AA6B8,#5D6879)" : "linear-gradient(180deg,#C9C9CC,#8D8D92)",
          boxShadow: "0 0 0 1.2px #262829",
        }}
      />
    ))}
  </>
);

const Sidebar: React.FC<{ p: Parsed; s: SettingsState }> = ({ p, s }) => {
  const scroll = p.sidebarScroll === "reveal" ? sidebarScroll(s.pane, p.height) : p.sidebarScroll;
  const selected = sidebarOf(s.pane);
  return (
    <>
      <div style={{ ...abs(0, 0, S.sidebarW - 1, p.height), background: C.sidebar }} />
      <div style={{ ...abs(S.sidebarW - 1, 0, 1, p.height), background: C.sidebarEdge }} />
      <div style={{ ...abs(0, S.sidebarClipTop - 4, S.sidebarW - 1, p.height), overflow: "hidden" }}>
        <div style={{ position: "absolute", left: 0, top: -(S.sidebarClipTop - 4) - scroll }}>
          <Avatar initials={p.user.initials} color={p.user.color} {...S.avatar} />
          <Label x={S.nameX} cy={113} size={13} weight={600} color={C.sidebarText}>
            {p.user.name}
          </Label>
          <Label x={S.nameX} cy={130} size={11} color={C.secondary}>
            {textOf(SETTINGS_LABELS.appleAccount, p.locale)}
          </Label>
          <FamilyGlyph x={18} cy={S.familyCy} />
          <Label x={58} cy={S.familyCy} size={13} weight={500} color={C.sidebarText}>
            {textOf(SETTINGS_LABELS.family, p.locale)}
          </Label>
          {sidebarRows().map((row, idx) => {
            const pane = SIDEBAR_PANES.flat()[idx]!;
            const sel = row.id === selected;
            const hov = s.hover === `sidebar.${row.id}`;
            return (
              <React.Fragment key={row.id}>
                {sel || hov ? (
                  <div
                    style={{
                      ...abs(S.pane.pill.x, row.cy - S.pane.pill.h / 2, S.pane.pill.w, S.pane.pill.h),
                      borderRadius: S.pane.pill.r,
                      background: sel ? C.select : "rgba(255,255,255,0.06)",
                    }}
                  />
                ) : null}
                <div style={{ position: "absolute", left: S.pane.iconCx - 10, top: row.cy - 10 }}>
                  <SidebarIcon icon={pane.icon} />
                </div>
                <Label
                  x={S.pane.textX}
                  cy={row.cy}
                  size={13}
                  weight={sel ? 600 : 500}
                  color={C.sidebarText}
                  maxWidth={170}
                >
                  {textOf(pane.label, p.locale)}
                </Label>
              </React.Fragment>
            );
          })}
        </div>
      </div>
      {/* search field (fixed above the scrolling list) */}
      <div
        style={{
          ...abs(...S.search),
          borderRadius: S.search[3] / 2,
          background: "linear-gradient(180deg, #575959 0%, #4E5051 100%)",
          boxShadow: "inset 0 0.5px 0 rgba(255,255,255,0.18), 0 0 0 0.5px rgba(0,0,0,0.3)",
        }}
      >
        <svg width={16} height={16} viewBox="0 0 16 16" style={{ position: "absolute", left: 7, top: 6 }}>
          <circle cx="6.6" cy="6.6" r="4.6" fill="none" stroke="#C4C4C4" strokeWidth={1.4} />
          <path d="M10 10 L13.6 13.6" stroke="#C4C4C4" strokeWidth={1.5} strokeLinecap="round" />
        </svg>
        <Label x={28} cy={14} size={13} color="#B4B4B4">
          {textOf(SETTINGS_LABELS.search, p.locale)}
        </Label>
      </div>
    </>
  );
};

const Card: React.FC<{ box: Box; children?: React.ReactNode }> = ({ box, children }) => (
  <div
    style={{
      ...abs(...box),
      borderRadius: S.content.radius,
      background: C.card,
      boxShadow: "inset 0 0 0 0.5px rgba(255,255,255,0.03)",
      overflow: "hidden",
    }}
  >
    {children}
  </div>
);

const Separator: React.FC<{ x: number; y: number; w: number }> = ({ x, y, w }) => (
  <div style={{ ...abs(x, y - 0.5, w, 1), background: C.separator }} />
);

const InternetAccounts: React.FC<{ p: Parsed; s: SettingsState }> = ({ p, s }) => {
  const rows = accountRows(s, p.locale);
  const boxes = paneBoxes("internet-accounts", s, p.locale, p.width);
  const top = S.content.top;
  const bottom = rows.length ? rows.at(-1)!.top + rows.at(-1)!.h : top;
  return (
    <>
      {rows.length ? <Card box={[S.content.x, top, S.content.w, bottom - top]} /> : null}
      {rows.map((r, i) => {
        const hov = s.hover === `account.${r.account.id}`;
        const lx = (x: number) => x - S.content.x;
        return (
          <div
            key={r.account.id}
            style={{ ...abs(S.content.x, r.top, S.content.w, r.h), overflow: "hidden", opacity: r.grow }}
          >
            {hov ? <div style={{ ...abs(0, 0, S.content.w, r.h), background: "rgba(255,255,255,0.04)" }} /> : null}
            <div style={{ position: "absolute", left: lx(S.row.iconX), top: 12.5 }}>
              <AccountIcon kind={r.account.kind} id={`settings-cloud-${r.account.id}`} />
            </div>
            <Label x={lx(S.row.textX)} cy={18.5} size={13} color={C.text}>
              {r.account.name}
            </Label>
            {r.lines.map((line, j) => (
              <Label key={j} x={lx(S.row.textX)} cy={35.5 + j * S.row.line} size={11} color={C.secondary}>
                {line}
              </Label>
            ))}
            <Chevron
              cx={lx(S.row.chevronX)}
              cy={(S.row.base + S.row.line * r.lines.length) / 2}
              dir="right"
              size={9}
              weight={1.6}
              color="#6E6E6E"
            />
            {i > 0 ? <Separator x={10} y={0.5} w={S.content.w - 20} /> : null}
          </div>
        );
      })}
      <PushButton
        box={boxes.addAccount!}
        label={textOf(SETTINGS_LABELS.addAccount, p.locale)}
        hover={s.hover === "addAccount"}
        pressed={s.pressed === "addAccount" ? s.pressT : 0}
      />
      <HelpButton cx={boxes.help![0] + 12} cy={boxes.help![1] + 12} />
    </>
  );
};

const AccountPage: React.FC<{ p: Parsed; s: SettingsState; pane: string }> = ({ p, s, pane }) => {
  const id = pane.slice(8);
  const account = s.accounts.find((a) => a.id === id);
  if (!account) return null;
  const boxes = paneBoxes(pane, s, p.locale, p.width);
  const top = S.content.top;
  const listTop = top + 51 + S.content.gap;
  return (
    <>
      <Card box={[S.content.x, top, S.content.w, 51]} />
      <div style={{ position: "absolute", left: S.row.iconX, top: top + 12.5 }}>
        <AccountIcon kind={account.kind} id={`settings-page-cloud-${id}`} />
      </div>
      <Label x={S.row.textX} cy={top + 18} size={13} color={C.text}>
        {account.name}
      </Label>
      {account.email ? (
        <Label x={S.row.textX} cy={top + 35} size={11} color={C.secondary}>
          {account.email}
        </Label>
      ) : null}
      <PushButton box={boxes.details!} label={textOf(SETTINGS_LABELS.details, p.locale)} />
      <Card box={[S.content.x, listTop, S.content.w, DATACLASSES.length * S.toggleRowH]} />
      {DATACLASSES.map((dc, i) => {
        const cy = listTop + (i + 0.5) * S.toggleRowH;
        return (
          <React.Fragment key={dc}>
            {i > 0 ? <Separator x={S.content.x + 10} y={listTop + i * S.toggleRowH} w={S.content.w - 20} /> : null}
            <div style={{ position: "absolute", left: S.content.x + 10, top: cy - 10 }}>
              <DataclassIcon kind={dc} />
            </div>
            <Label x={S.content.x + 40} cy={cy} size={13} color={C.text}>
              {textOf(SETTINGS_LABELS[dc], p.locale)}
            </Label>
            <Switch x={S.switchX} cy={cy} t={switchAmount(s, `account.${id}.${dc}`)} />
          </React.Fragment>
        );
      })}
      <PushButton box={boxes.deleteAccount!} label={textOf(SETTINGS_LABELS.deleteAccount, p.locale)} />
      <HelpButton cx={boxes.help![0] + 12} cy={boxes.help![1] + 12} />
    </>
  );
};

const PrivacyPane: React.FC<{ p: Parsed; s: SettingsState; kind: "fda" | "calendars" }> = ({ p, s, kind }) => {
  const label = kind === "fda" ? SETTINGS_LABELS.fdaSummary : SETTINGS_LABELS.calendarsSummary;
  const head = privacyHeader(label, p.locale);
  const apps = kind === "fda" ? s.fda : s.cal;
  const rowH = kind === "fda" ? S.privacyRowH : 56;
  const footer = kind === "fda" ? 26 : 0;
  const bottom = head.listTop + apps.length * rowH + footer;
  const boxes = paneBoxes(kind === "fda" ? "full-disk-access" : "calendars", s, p.locale, p.width);
  return (
    <>
      <Card box={[S.content.x, S.content.top, S.content.w, bottom - S.content.top]} />
      {head.lines.map((line, i) => (
        <Label key={i} x={S.content.x + 10} cy={head.textTop + 8 + i * 16} size={S.font.summary} color={C.summary}>
          {line}
        </Label>
      ))}
      <Separator x={S.content.x + 10} y={head.sepY} w={S.content.w - 20} />
      {apps.map((app, i) => {
        const top = head.listTop + i * rowH;
        const key = `${kind}.${app.id}`;
        const iconCy = kind === "fda" ? top + rowH / 2 : top + 26.5;
        return (
          <React.Fragment key={app.id}>
            {i > 0 ? <Separator x={S.content.x + 10} y={top} w={S.content.w - 20} /> : null}
            <div style={{ position: "absolute", left: S.content.x + 10, top: iconCy - 10 }}>
              <AppIcon kind={app.icon as AppIconKind} />
            </div>
            <Label x={S.content.x + 40} cy={kind === "fda" ? top + rowH / 2 : top + 21.5} size={13} color={C.text}>
              {app.name}
            </Label>
            {kind === "calendars" ? (
              <>
                <Label x={S.content.x + 40} cy={top + 38.5} size={11} color={C.secondary}>
                  {textOf(SETTINGS_LABELS.fullAccess, p.locale)}
                </Label>
                <PushButton box={boxes[`options.${app.id}`]!} label={textOf(SETTINGS_LABELS.options, p.locale)} />
                <Switch x={boxes[key]![0]} cy={boxes[key]![1] + 8.5} t={switchAmount(s, key)} />
              </>
            ) : (
              <Switch x={S.switchX} cy={top + rowH / 2} t={switchAmount(s, key)} />
            )}
          </React.Fragment>
        );
      })}
      {kind === "fda" ? (
        <div style={{ ...abs(S.content.x, bottom - footer, S.content.w, footer), background: C.footer }}>
          <div style={{ ...abs(0, 0, S.content.w, 1), background: "#363636" }} />
          <Label x={12} cy={13} size={16} weight={300} anchor="center" color="#B8B8B8">
            +
          </Label>
          <div style={{ ...abs(24.5, 6, 1, 14), background: "#444" }} />
          <Label x={37} cy={12.5} size={16} weight={300} anchor="center" color="#6A6A6A">
            −
          </Label>
        </div>
      ) : null}
    </>
  );
};

const Pane: React.FC<{ p: Parsed; s: SettingsState; pane: string }> = ({ p, s, pane }) => {
  if (pane === "internet-accounts") return <InternetAccounts p={p} s={s} />;
  if (pane.startsWith("account:")) return <AccountPage p={p} s={s} pane={pane} />;
  if (pane === "full-disk-access") return <PrivacyPane p={p} s={s} kind="fda" />;
  if (pane === "calendars") return <PrivacyPane p={p} s={s} kind="calendars" />;
  return null;
};

const Toolbar: React.FC<{ p: Parsed; s: SettingsState; title: string; titleOpacity: number }> = ({
  p,
  s,
  title,
  titleOpacity,
}) => {
  const [x, y, w, h] = S.nav;
  const canBack = s.history.length > 0;
  const hl = (name: string, bx: number) =>
    s.hover === name || s.pressed === name ? (
      <div
        style={{
          ...abs(bx + 3, y + 3, 30, h - 6),
          borderRadius: 15,
          background: `rgba(255,255,255,${(s.hover === name ? 0.08 : 0) + (s.pressed === name ? 0.14 * s.pressT : 0)})`,
        }}
      />
    ) : null;
  return (
    <>
      <div
        style={{
          ...abs(x, y, w, h),
          borderRadius: h / 2,
          background: "linear-gradient(180deg, #3E3E3E 0%, #383838 100%)",
          boxShadow:
            "0 0 0 0.5px rgba(0,0,0,0.6), inset 0 0.5px 0 rgba(255,255,255,0.22), inset 0 -0.5px 0 rgba(255,255,255,0.10)",
        }}
      />
      {hl("back", x)}
      {hl("forward", x + 36)}
      <Chevron cx={x + 17.5} cy={y + h / 2} dir="left" size={15} weight={1.6} color={canBack ? "#EDEDED" : "#7C7C7C"} />
      <div style={{ ...abs(x + 36, y + 9, 1, h - 18), background: "#5E5E5E" }} />
      <Chevron cx={x + 54.5} cy={y + h / 2} dir="right" size={15} weight={1.6} color="#7C7C7C" />
      <div style={{ opacity: titleOpacity }}>
        <Label x={S.titleX} cy={S.titleCy} size={S.font.title} weight={600} color={C.title}>
          {title}
        </Label>
      </div>
      {void p}
    </>
  );
};

export const MacSettings: React.FC<MacSettingsProps> = (raw) => {
  const frame = useCurrentFrame();
  const p = macSettingsSchema.parse(raw);
  const s = resolveSettings(toInput(p), frame);
  const contentW = p.width - S.sidebarW;
  const t = s.paneT;
  const title = paneTitle(s.pane, s, p.locale);
  const prevTitle = s.prevPane ? paneTitle(s.prevPane, s, p.locale) : "";
  return (
    <WindowFrame width={p.width} height={p.height} scale={p.scale} shadow={p.shadow} background={C.window}>
      <div style={{ ...abs(S.sidebarW, 0, contentW, p.height), overflow: "hidden" }}>
        <div style={{ position: "absolute", left: -S.sidebarW, top: 0, width: p.width, height: p.height }}>
          {s.prevPane ? (
            <div style={{ position: "absolute", inset: 0, opacity: 1 - t }}>
              <Pane p={p} s={s} pane={s.prevPane} />
            </div>
          ) : null}
          <div style={{ position: "absolute", inset: 0, opacity: s.prevPane ? t : 1 }}>
            <Pane p={p} s={s} pane={s.pane} />
          </div>
        </div>
      </div>
      <Sidebar p={p} s={s} />
      <TrafficLights active={p.active} />
      <Toolbar p={p} s={s} title={title} titleOpacity={1} />
      {s.prevPane && t < 1 ? (
        <div style={{ position: "absolute", inset: 0, opacity: mix(1, 0, t), pointerEvents: "none" }}>
          <div style={{ ...abs(S.titleX - 2, 12, 380, 28), background: C.window }} />
          <Label x={S.titleX} cy={S.titleCy} size={S.font.title} weight={600} color={C.title}>
            {prevTitle}
          </Label>
        </div>
      ) : null}
    </WindowFrame>
  );
};
