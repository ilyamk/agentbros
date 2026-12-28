import React from "react";
import { Img, staticFile, useCurrentFrame } from "remotion";
import { z } from "zod";
import { SYSTEM_FONT, TrafficLights, WindowFrame, abs, type Box } from "./macos/kit";
import {
  AgentMark,
  BrowserIcon,
  GoogleG,
  Line,
  OkkoMark,
  OkkoTile,
  ORBIT,
  Shield,
  SiteControls,
  SiteIcon,
  type LineName,
} from "./okkobrowser/icons";
import { IMPORT_ITEMS, OKKO_BROWSER_LABELS, OKKO_BROWSER_LOCALES, type OkkoBrowserLocale } from "./okkobrowser/labels";
import {
  G,
  GROUP_COLORS,
  IMPORT_STEP,
  chromeBoxes,
  fillSlot,
  fullWindow,
  hostOf,
  importItems,
  importStage,
  isBuiltIn,
  modeBox,
  pageAt,
  pageBox,
  popupBox,
  profileBoxes,
  resolveBrowser,
  stripBoxes,
  toolbarX,
  words,
  type AgentState,
  type BrowserGroup,
  type BrowserInput,
  type BrowserState,
  type GroupColor,
  type ImportSource,
} from "./okkobrowser/model";

/**
 * OkkoBrowser: a replica of the OKKO Browser 1.3.0 window on macOS (dark), rebuilt from captures dated 2026-12-27 and
 * the product's own colours, sizes, glyphs and strings, in English and Russian.
 *
 * - The strip with vertical tabs, agent tab groups and the profile row, the toolbar, uBlock Origin Lite's counter and popup.
 * - The page area shows `pages[<page>].html`, any static page written as data, with `css` scoped to it (`@scope`, so
 *   `:scope` is the page's root). It is part of the same document: `data-tour` targets in it resolve like the window's.
 * - Built-in pages: `newtab` (the real new tab) and the first run's import step: `import`, `import.<source id>` (a
 *   browser is chosen), `import.run` (the move, then its report) and `import.done` (the report). The first run is a
 *   window of its own, without strip and toolbar.
 * - `script` events (30 fps): `page`, `tab`, `scroll`, `fill`, `ublock`, and the window's own clicks (`newTab`, `close`,
 *   `group`, `back`, `forward`, `hover`, `press`). `okkoBrowserLayout(props, frame)` returns the window's targets only:
 *   a box over the page would take the clicks its links need.
 */

const wordsSchema = z.union([z.string(), z.object({ ru: z.string(), en: z.string() })]);

/** Pages are static and offline: what a page may not contain, and why the replica refuses it. */
const FORBIDDEN: readonly [RegExp, string][] = [
  [/<(?:script|img|video|audio|iframe|link|style|object|embed)\b/i, "a script, media, frame or style element"],
  [/\son[a-z]+\s*=/i, "an inline event handler"],
  [/\b(?:src|href)\s*=\s*["']?\s*(?:https?:|\/\/)/i, "an outside URL"],
  [/\burl\((?!\s*#)/i, "a loaded URL"],
  [/<(?:animate(?:Transform|Motion)?|set|marquee)\b/i, "an element that animates on its own clock"],
  [/\sstyle\s*=[^>]*\b(?:animation|transition)(?:-[a-z-]+)?\s*:/i, "a CSS animation or transition"],
];
const htmlSchema = wordsSchema.superRefine((value, ctx) => {
  for (const html of typeof value === "string" ? [value] : [value.ru, value.en])
    for (const [pattern, what] of FORBIDDEN)
      if (pattern.test(html)) ctx.addIssue({ code: "custom", message: `Page HTML contains ${what}` });
});
const cssSchema = z
  .string()
  .refine((css) => !/@keyframes|@import|url\(|<\/|\b(?:animation|transition)(?:-[a-z]+)?\s*:/i.test(css), {
    message: "Page CSS may not animate, import, or load a URL",
  });

const shotSrc = z
  .string()
  .regex(/^(?!.*\.\.)(?:projects|shared)\/[\w./-]+\.(?:jpg|png|webp)$/, "A public/-relative jpg, png or webp path");
/** A picture of a real page, taken at the page area's width; the page's HTML lies over it (targets, masks). */
const shotSchema = z.object({
  src: z.union([shotSrc, z.object({ ru: shotSrc, en: shotSrc })]).describe("public/-relative path of the picture"),
  width: z.number().positive().describe("Width of the picture in page pixels"),
  height: z.number().positive().describe("Height of the picture in page pixels"),
});

const at = z.number().min(0).describe("Frame (30 fps) at which the event happens");

export const okkoBrowserEventSchema = z.discriminatedUnion("type", [
  z
    .object({ type: z.literal("page"), at, page: z.string() })
    .describe("Show a page state (in its own tab). The same address keeps scroll and typed text"),
  z.object({ type: z.literal("tab"), at, tab: z.string() }).describe('Select a tab; "agent" is the first grouped one'),
  z
    .object({ type: z.literal("scroll"), at, to: z.number().min(0), frames: z.number().min(1).optional() })
    .describe("Scroll the page to `to` page pixels (default 24 frames)"),
  z
    .object({ type: z.literal("fill"), at, slot: z.string(), text: wordsSchema })
    .describe("Type into the element with this data-slot, 2 frames a character; it replaces the element's content"),
  z
    .object({
      type: z.literal("ublock"),
      at,
      open: z.boolean().optional(),
      mode: z.number().int().min(0).max(3).optional(),
    })
    .describe("Open or close the uBlock popup (toggle without `open`); `mode` 0 turns filtering off on this site"),
  z.object({ type: z.literal("newTab"), at }).describe("Open a new tab"),
  z.object({ type: z.literal("close"), at, tab: z.string() }).describe("Close a tab"),
  z.object({ type: z.literal("group"), at, group: z.string() }).describe("Collapse or expand a tab group"),
  z.object({ type: z.literal("back"), at }),
  z.object({ type: z.literal("forward"), at }),
  z.object({ type: z.literal("hover"), at, target: z.string().nullable() }).describe("Hover a window target"),
  z.object({ type: z.literal("press"), at, target: z.string() }).describe("Momentary pressed button"),
]);

const count = z.number().int().min(0);

/** Invented browsers for the import step. */
const DEMO_SOURCES: ImportSource[] = [
  {
    id: "work",
    name: { ru: "Google Chrome - Работа", en: "Google Chrome - Work" },
    icon: "chrome",
    counts: { history: 1840, bookmarks: 26, passwords: 14, openTabs: 6 },
  },
  {
    id: "personal",
    name: { ru: "Google Chrome - Личный", en: "Google Chrome - Personal" },
    icon: "chrome",
    counts: { history: 920, bookmarks: 11, passwords: 8 },
  },
];

const DEMO_CSS = `
.bar{display:flex;align-items:center;gap:28px;height:72px;padding:0 56px;border-bottom:1px solid #dfe5e6;font-size:16px;color:#48605f}
.brand{margin-right:auto;font-size:21px;font-weight:700;color:#12393b}
.wrap{max-width:820px;margin:0 auto;padding:64px 32px}
h1{margin:0 0 16px;font-size:46px;line-height:1.1;letter-spacing:-0.02em;color:#12393b}
.lead{margin:0 0 36px;font-size:19px;line-height:1.5;color:#48605f}
.row{display:flex;justify-content:space-between;padding:18px 0;border-top:1px solid #dfe5e6;font-size:18px}
.row b{font-weight:600;color:#12393b}
`;
const demoPage = (t: { nav: string[]; title: string; lead: string; rows: string[][] }) =>
  `<header class="bar"><span class="brand">Harborlane</span>${t.nav.map((n) => `<span>${n}</span>`).join("")}</header>` +
  `<main class="wrap"><h1>${t.title}</h1><p class="lead">${t.lead}</p><section data-tour="page.hours">` +
  `${t.rows.map(([day, hours]) => `<div class="row"><b>${day}</b><span>${hours}</span></div>`).join("")}</section></main>`;

export const okkoBrowserSchema = z
  .object({
    width: z.number().min(900).default(1440).describe("Window width in points (the captures: 1600)"),
    height: z.number().min(560).default(900).describe("Window height in points (the captures: 976)"),
    scale: z.number().positive().default(1),
    shadow: z.boolean().default(true).describe("Draw the macOS window shadow"),
    active: z
      .union([z.string(), z.boolean()])
      .default(true)
      .describe("The tab selected at frame 0, by id; false: the window is not in front (grey traffic lights)"),
    locale: z.enum(OKKO_BROWSER_LOCALES).default("en").describe("Interface and page language"),
    tabs: z
      .array(
        z.object({
          id: z.string(),
          title: wordsSchema,
          group: z.string().optional(),
          icon: z.string().max(2).optional().describe("The favicon's letter; none: the globe"),
          iconColor: z.string().optional(),
        }),
      )
      .default([
        { id: "own", title: "OKKO Browser" },
        { id: "t1", title: { ru: "Часы работы", en: "Opening hours" }, group: "g1", icon: "H", iconColor: "#1f6f72" },
      ]),
    groups: z
      .array(
        z.object({
          id: z.string(),
          title: wordsSchema,
          color: z.enum(GROUP_COLORS).default("green"),
          agent: z
            .enum(["claude", "codex", "none"])
            .optional()
            .describe('The agent whose logo stands in the header; default: read from a title such as "claude/…"'),
          state: z.enum(["working", "waiting", "idle"]).default("working").describe("What that agent does"),
        }),
      )
      .default([{ id: "g1", title: "claude/opening-hours", color: "green", state: "working" }]),
    profiles: z
      .array(
        z.object({
          name: wordsSchema,
          color: z.string().default("#48494a"),
          state: z.enum(["working", "waiting", "idle"]).default("idle"),
          waiting: count.optional().describe("Tasks that wait for the person; it takes the dot's place"),
        }),
      )
      .max(5)
      .default([])
      .describe('Profiles at the foot of the strip; with fewer than two the product shows "+" alone'),
    profile: z.number().int().min(0).default(0).describe("Index of the profile this window shows"),
    start: z
      .string()
      .optional()
      .describe("First page state; default: the active tab's first page, else the first of `pages`"),
    css: cssSchema.default(DEMO_CSS).describe("Styles of every page, scoped to the page area"),
    pages: z
      .record(
        z.string(),
        z.object({
          tab: z.string().optional().describe("The tab this page belongs to; default: the one it opens in"),
          address: wordsSchema.default(""),
          background: z.string().default("#ffffff"),
          html: htmlSchema.optional().describe("Static HTML; leave out only to place a built-in page in a tab"),
          shot: shotSchema.optional().describe("A picture of a real page, drawn under the page's HTML"),
          blocked: count.optional().describe("uBlock's counter on this page"),
        }),
      )
      .default({
        main: {
          tab: "t1",
          address: "harborlane.example/hours",
          background: "#ffffff",
          html: {
            ru: demoPage({
              nav: ["Мастерская", "Занятия", "Адрес"],
              title: "Часы работы",
              lead: "Мастерская открыта пять дней в неделю. На занятия записывайтесь заранее.",
              rows: [
                ["Вторник – пятница", "10:00–19:00"],
                ["Суббота", "11:00–17:00"],
                ["Воскресенье и понедельник", "закрыто"],
              ],
            }),
            en: demoPage({
              nav: ["Workshop", "Classes", "Address"],
              title: "Opening hours",
              lead: "The workshop is open five days a week. Please book classes ahead.",
              rows: [
                ["Tuesday to Friday", "10:00–19:00"],
                ["Saturday", "11:00–17:00"],
                ["Sunday and Monday", "closed"],
              ],
            }),
          },
        },
      }),
    blocked: count.default(3).describe("uBlock's counter on pages that set none"),
    agents: count.optional().describe("Agents at work, on the OKKO icon; default: the number of tab groups"),
    bookmarks: z
      .array(
        z.object({
          title: wordsSchema,
          icon: z.string().max(2).optional(),
          iconColor: z.string().optional(),
          go: z.string().optional().describe("Page state a click opens"),
        }),
      )
      .max(8)
      .default([])
      .describe("Sites listed on the new tab (the product lists the most visited ones by domain)"),
    importSources: z
      .array(
        z.object({
          id: z.string(),
          name: wordsSchema.describe('As the product names it: "Google Chrome - Work" when a browser has two profiles'),
          icon: z.enum(["chrome", "globe"]).default("chrome"),
          counts: z
            .partialRecord(z.enum(IMPORT_ITEMS), count)
            .describe("What moves, with the report's numbers; it also makes the promise under the tiles"),
        }),
      )
      .default(DEMO_SOURCES),
    script: z.array(okkoBrowserEventSchema).default([]).describe("Timed events (30 fps)"),
  })
  .superRefine((p, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    const tabs = new Set(p.tabs.map((t) => t.id));
    const groups = new Set(p.groups.map((g) => g.id));
    if (tabs.size !== p.tabs.length) issue("Two tabs share an id");
    for (const t of p.tabs) if (t.group && !groups.has(t.group)) issue(`Tab "${t.id}" names no group "${t.group}"`);
    for (const [id, page] of Object.entries(p.pages)) {
      if (page.html === undefined && !isBuiltIn(id)) issue(`Page "${id}" has no html`);
      if (page.tab && !tabs.has(page.tab)) issue(`Page "${id}" names no tab "${page.tab}"`);
    }
  });

export type OkkoBrowserProps = z.input<typeof okkoBrowserSchema>;
export const okkoBrowserDefaults: z.output<typeof okkoBrowserSchema> = okkoBrowserSchema.parse({});
type Parsed = z.output<typeof okkoBrowserSchema>;

const inputOf = (p: Parsed): BrowserInput => ({ ...p, active: typeof p.active === "string" ? p.active : undefined });

/**
 * Boxes `[x, y, w, h]` in CSS pixels from the window's top-left of the window's targets at `frame`: sidebar.toggle,
 * group.<id>, tab.<id>, tab.agent, tab.<id>.close (the active tab), newTab, profile.<n>, profile.add, back, forward, reload, address, ublock,
 * extensions, menu and, while the popup is open, ublock.popup and ublock.mode.<0..3>. Later boxes lie on top. Page
 * targets are elements with `data-tour`; the first run has no window targets.
 */
export const okkoBrowserLayout = (props: OkkoBrowserProps = {}, frame = 0): Record<string, Box> => {
  const p = okkoBrowserSchema.parse(props);
  const input = inputOf(p);
  const boxes = chromeBoxes(input, resolveBrowser(input, frame));
  return Object.fromEntries(
    Object.entries(boxes).map(([name, box]) => [name, box.map((v) => v * p.scale) as Box] as const),
  );
};

/** The product's dark colours. `strip` is the captured colour: the product's glass frame comes out darker than its token. */
const C = {
  strip: "#3a3a3b",
  stripFront: "#404142",
  toolbar: "#262627",
  tab: "#5f6060",
  tabHover: "#545556",
  wash: "rgba(255,255,255,0.08)",
  strong: "#ffffff",
  text: "#ededee",
  secondary: "#c9c9ca",
  muted: "#a8a8a9",
  faint: "#9a9a9b",
  title: "#dededf",
  icon: "#dcdcdc",
  iconBehind: "#8e8e90",
  iconOff: "#6a6a6c",
  surface: "#2e2e2f",
  raised: "#353536",
  border: "#3d3d3e",
  borderStrong: "#4d4d4e",
  pressed: "rgba(255,255,255,0.11)",
};

/** Green is measured; the others follow its lightness and stand for Chromium's dark tab-group palette. */
const GROUP: Record<GroupColor, string> = {
  grey: "#c9cacc",
  blue: "#a8c7fa",
  red: "#f9b0ab",
  yellow: "#f3d66c",
  green: "#a0e991",
  pink: "#fbb3da",
  purple: "#d9bafd",
  cyan: "#94e0ee",
  orange: "#fbc08b",
};

const fade = "linear-gradient(to right, #000 calc(100% - 18px), transparent)";

/** One line, vertically centred on `cy`, that fades out where it does not fit, as Chromium's labels do. */
const Text: React.FC<{
  x: number;
  cy: number;
  w: number;
  size?: number;
  weight?: number;
  color: string;
  align?: "left" | "center";
  children: React.ReactNode;
}> = ({ x, cy, w, size = 12, weight = 400, color, align = "left", children }) => (
  <div
    style={{
      ...abs(x, cy - 12, w, 24),
      overflow: "hidden",
      whiteSpace: "pre",
      fontSize: size,
      fontWeight: weight,
      lineHeight: "24px",
      textAlign: align,
      color,
      maskImage: align === "left" ? fade : undefined,
      WebkitMaskImage: align === "left" ? fade : undefined,
    }}
  >
    {children}
  </div>
);

const At: React.FC<{ cx: number; cy: number; size: number; children: React.ReactNode }> = ({
  cx,
  cy,
  size,
  children,
}) => <div style={abs(cx - size / 2, cy - size / 2, size, size)}>{children}</div>;

const Badge: React.FC<{ cx: number; text: string; color: string }> = ({ cx, text, color }) => (
  <div
    style={{
      ...abs(cx, G.barCy, 12, 13),
      width: undefined,
      minWidth: 12,
      padding: "0 2.5px",
      borderRadius: 4,
      background: color,
      color: "#fff",
      fontSize: 9.5,
      fontWeight: 600,
      lineHeight: "13px",
      textAlign: "center",
    }}
  >
    {text}
  </div>
);

/** Marks of what an agent does, on a group and on a profile, dark. */
const WORKING = "#5fd583";
const WAITING = "#f2c94c";

const agentOf = (group: BrowserGroup) => {
  const title = typeof group.title === "string" ? group.title : group.title.en;
  const agent = group.agent ?? /^(claude|codex)\//.exec(title)?.[1];
  return agent === "claude" || agent === "codex" ? agent : undefined;
};

/** The agent's logo on an 18 pt plate in the header of its group. */
const AgentPlate: React.FC<{ group: BrowserGroup; x: number; cy: number }> = ({ group, x, cy }) => {
  const state: AgentState = group.state ?? "working";
  const agent = agentOf(group)!;
  return (
    <div
      style={{
        ...abs(x, cy - 9, 18, 18),
        boxSizing: "border-box",
        borderRadius: 9,
        background: C.surface,
        boxShadow: `inset 0 0 0 1px ${C.borderStrong}`,
      }}
    >
      <div style={{ ...abs(3, 3, 12, 12), opacity: state === "idle" ? 0.7 : 1 }}>
        <AgentMark name={agent} size={12} />
      </div>
      {state === "working" ? (
        <div style={{ ...abs(11, 11, 9, 9), borderRadius: 4.5, background: C.surface }}>
          <div style={{ ...abs(1.5, 1.5, 6, 6), borderRadius: 3, background: WORKING }} />
        </div>
      ) : null}
      {state === "waiting" ? (
        <div style={{ ...abs(9, -3, 12, 12), borderRadius: 6, background: C.surface }}>
          <div style={{ ...abs(1.5, 1.5, 9, 9), borderRadius: 4.5, background: WAITING }} />
          <div style={{ ...abs(5.25, 3, 1.5, 3.5), borderRadius: 0.5, background: "#0a0a0a" }} />
          <div style={{ ...abs(5.15, 7.4, 1.7, 1.7), borderRadius: 1, background: "#0a0a0a" }} />
        </div>
      ) : null}
    </div>
  );
};

/** The profile row: round 20 pt avatars, the current one in a pill with its name, "+" at the far end. */
const Profiles: React.FC<{ p: Parsed; input: BrowserInput; lit: (name: string) => boolean }> = ({ p, input, lit }) => {
  const row = profileBoxes(input);
  return (
    <>
      {row.profiles.map((box, i) => {
        const item = p.profiles[i]!;
        const name = words(item.name, p.locale);
        const current = i === p.profile;
        const waiting = item.waiting ?? 0;
        const mark = waiting
          ? "radial-gradient(circle at 18.5px 1.5px, transparent 6.5px, #000 7px)"
          : item.state === "working"
            ? "radial-gradient(circle at 18px 18px, transparent 4.8px, #000 5.2px)"
            : undefined;
        return (
          <div
            key={i}
            style={{
              ...abs(...box),
              boxSizing: "border-box",
              borderRadius: 14,
              background: current ? C.tab : lit(`profile.${i}`) ? C.tabHover : undefined,
              boxShadow: current ? "inset 0 0 0 1px #707171" : undefined,
            }}
          >
            <div
              style={{
                ...abs(4, 4, 20, 20),
                borderRadius: 10,
                background: item.color,
                boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.4)",
                color: "#fff",
                fontSize: 11,
                fontWeight: 600,
                lineHeight: "20px",
                textAlign: "center",
                maskImage: mark,
                WebkitMaskImage: mark,
              }}
            >
              {(Array.from(name.trim())[0] ?? "").toLocaleUpperCase(p.locale)}
            </div>
            {waiting ? (
              <div
                style={{
                  ...abs(17, 0, 11, 11),
                  borderRadius: 5.5,
                  background: WAITING,
                  color: "#0a0a0a",
                  fontSize: 8,
                  fontWeight: 700,
                  lineHeight: "11px",
                  textAlign: "center",
                }}
              >
                {waiting > 9 ? "9+" : waiting}
              </div>
            ) : item.state === "working" ? (
              <div style={{ ...abs(18, 18, 8, 8), borderRadius: 4, background: WORKING }} />
            ) : null}
            {current ? (
              <Text x={30} cy={14} w={box[2] - 20} color={C.strong}>
                {name}
              </Text>
            ) : null}
          </div>
        );
      })}
      {lit("profile.add") ? <div style={{ ...abs(...row.add), borderRadius: 14, background: C.tabHover }} /> : null}
      <At cx={row.add[0] + 14} cy={row.add[1] + 14} size={16}>
        <Line name="plus" size={16} color={C.title} stroke={2} />
      </At>
    </>
  );
};

const Strip: React.FC<{ p: Parsed; input: BrowserInput; s: BrowserState }> = ({ p, input, s }) => {
  const strip = stripBoxes(input, s);
  const t = OKKO_BROWSER_LABELS[p.locale];
  const lit = (name: string) => s.hover === name || s.pressed === name;
  return (
    <>
      <div style={{ ...abs(G.tabX, 56, G.tabW, 1), background: "rgba(255,255,255,0.12)" }} />
      {lit("sidebar.toggle") ? (
        <div style={{ ...abs(88, G.barCy - 14, 28, 28), borderRadius: 8, background: C.wash }} />
      ) : null}
      <At cx={102} cy={G.barCy} size={20}>
        <Line name="sidebar" size={20} color={C.icon} />
      </At>
      {strip.groups.map(({ group, panel, head, open }) => (
        <React.Fragment key={group.id}>
          <div style={{ ...abs(...panel), borderRadius: 12, background: "rgba(0,0,0,0.14)" }} />
          <div style={{ ...abs(...head), borderRadius: 8, background: GROUP[group.color] }} />
          {agentOf(group) ? <AgentPlate group={group} x={head[0] + 5} cy={head[1] + head[3] / 2} /> : null}
          <Text
            x={head[0] + (agentOf(group) ? 29 : 8)}
            cy={head[1] + head[3] / 2}
            w={head[2] - (agentOf(group) ? 29 : 8) - 28}
            color="#1f2a1d"
          >
            {words(group.title, p.locale)}
          </Text>
          <At cx={head[0] + head[2] - 16} cy={head[1] + head[3] / 2} size={16}>
            <Line name={open ? "up" : "down"} size={16} color="#1f2a1d" stroke={2.2} />
          </At>
        </React.Fragment>
      ))}
      {strip.tabs.map(({ tab, box, grouped, active }) => {
        const cy = box[1] + box[3] / 2;
        const x = box[0] + 16;
        const right = box[0] + box[2];
        const title = words(tab.title, p.locale);
        const own = tab.icon === undefined && (title === "OKKO Browser" || title === t.newTab);
        return (
          <React.Fragment key={tab.id}>
            {active || lit(`tab.${tab.id}`) || (grouped && lit("tab.agent") && tab === firstGrouped(strip)) ? (
              <div
                style={{
                  ...abs(...box),
                  borderRadius: 8,
                  background: active ? C.tab : grouped ? "rgba(222,222,223,0.08)" : C.tabHover,
                }}
              />
            ) : null}
            <At cx={x} cy={cy} size={16}>
              {own ? <OkkoTile /> : <SiteIcon letter={tab.icon} color={tab.iconColor} />}
            </At>
            <Text x={x + 16} cy={cy} w={right - (active ? 32 : 8) - x - 16} color={active ? C.strong : C.title}>
              {title}
            </Text>
            {active ? (
              <At cx={right - 16} cy={cy} size={15}>
                <Line name="close" size={15} color={C.strong} stroke={2.2} />
              </At>
            ) : null}
          </React.Fragment>
        );
      })}
      {lit("newTab") ? <div style={{ ...abs(...strip.newTab), borderRadius: 10, background: C.wash }} /> : null}
      <At cx={28} cy={strip.newTab[1] + G.newTabH / 2} size={17}>
        <Line name="plus" size={17} color={C.title} stroke={2.2} />
      </At>
      <Text x={44} cy={strip.newTab[1] + G.newTabH / 2} w={170} color={C.title}>
        {t.newTab}
      </Text>
      <Profiles p={p} input={input} lit={lit} />
    </>
  );
};

const firstGrouped = (strip: ReturnType<typeof stripBoxes>) => strip.tabs.find((t) => t.grouped)?.tab;

const Toolbar: React.FC<{ p: Parsed; s: BrowserState; front: boolean }> = ({ p, s, front }) => {
  const x = toolbarX(p.width);
  const t = OKKO_BROWSER_LABELS[p.locale];
  const ink = front ? C.icon : C.iconBehind;
  const site = hostOf(s.address);
  const agents = p.agents ?? p.groups.length;
  const lit = (name: string) => s.hover === name || s.pressed === name;
  const button = (name: LineName, cx: number, color: string) => (
    <At cx={cx} cy={G.barCy} size={20}>
      <Line name={name} size={20} color={color} />
    </At>
  );
  return (
    <>
      {(["back", "forward", "reload", "ublock", "extensions", "menu"] as const).map((name) =>
        lit(name) || (name === "ublock" && s.ublockOpen) ? (
          <div key={name} style={{ ...abs(x[name] - 15, G.barCy - 15, 30, 30), borderRadius: 8, background: C.wash }} />
        ) : null,
      )}
      {lit("address") ? (
        <div
          style={{
            ...abs(x.site - 14, G.barCy - 15, x.star + 16 - x.site + 14, 30),
            borderRadius: 15,
            background: "#313132",
          }}
        />
      ) : null}
      {button("back", x.back, s.canBack ? ink : C.iconOff)}
      {button("forward", x.forward, s.canForward ? ink : C.iconOff)}
      {button("reload", x.reload, ink)}
      <div style={{ ...abs(x.site - 12, G.barCy - 12, 24, 24), borderRadius: 12, background: C.raised }} />
      <At cx={x.site} cy={G.barCy} size={16}>
        {site ? <SiteControls size={16} color={C.icon} /> : <GoogleG size={16} />}
      </At>
      <Text x={x.address} cy={G.barCy} w={x.star - 24 - x.address} size={14} color={C.text}>
        {site ? (
          <>
            {site}
            <span style={{ color: C.muted }}>{s.address.slice(s.address.indexOf(site) + site.length)}</span>
          </>
        ) : (
          t.omnibox
        )}
      </Text>
      {site ? button("star", x.star, ink) : null}
      <div style={abs(x.okko - 9, G.barCy - 5.5, 18, 11)}>
        <OkkoMark width={18} />
      </div>
      {agents ? <Badge cx={x.okko + 1} text={String(agents)} color="#3c4149" /> : null}
      <At cx={x.ublock} cy={G.barCy} size={16}>
        <Shield size={16} on={!site || s.mode > 0} />
      </At>
      {s.blocked ? (
        <Badge cx={x.ublock + 1} text={s.blocked > 999 ? "1k" : String(s.blocked)} color={C.toolbar} />
      ) : null}
      {button("extensions", x.extensions, ink)}
      <div style={{ ...abs(x.separator - 0.5, G.barCy - 8, 1, 16), background: C.borderStrong }} />
      {[-5.5, 0, 5.5].map((dy) => (
        <div
          key={dy}
          style={{ ...abs(x.menu - 1.6, G.barCy + dy - 1.6, 3.2, 3.2), borderRadius: 2, background: ink }}
        />
      ))}
    </>
  );
};

const UblockPopup: React.FC<{ p: Parsed; s: BrowserState }> = ({ p, s }) => {
  const t = OKKO_BROWSER_LABELS[p.locale].ublock;
  const box = popupBox(p.width);
  const cy = modeBox(p.width, 0)[1] - box[1] + 14;
  const stop = (level: number) => modeBox(p.width, level)[0] - box[0] + 25;
  const inner = box[2] - 32;
  return (
    <div
      style={{
        ...abs(...box),
        borderRadius: 10,
        background: C.surface,
        boxShadow: "0 0 0 1px rgba(255,255,255,0.1), 0 8px 24px rgba(0,0,0,0.5)",
      }}
    >
      <Text x={16} cy={24} w={inner} size={12} align="center" color={C.muted}>
        {t.title}
      </Text>
      <Text x={16} cy={52} w={inner} size={16} weight={600} align="center" color={C.strong}>
        {hostOf(s.address) || "—"}
      </Text>
      <div style={{ ...abs(stop(0), cy - 4, stop(3) - stop(0), 8), borderRadius: 4, background: C.borderStrong }} />
      <div style={{ ...abs(stop(0), cy - 4, stop(s.mode) - stop(0), 8), borderRadius: 4, background: "#5f86d8" }} />
      {[0, 1, 2, 3].map((level) => (
        <div
          key={level}
          style={{ ...abs(stop(level) - 2, cy - 2, 4, 4), borderRadius: 2, background: "rgba(255,255,255,0.55)" }}
        />
      ))}
      <div
        style={{
          ...abs(stop(s.mode) - 11, cy - 11, 22, 22),
          borderRadius: 11,
          background: s.mode ? "#8fb0f5" : C.faint,
          boxShadow: "0 1px 3px rgba(0,0,0,0.5)",
        }}
      />
      <Text x={16} cy={134} w={inner} size={15} weight={600} align="center" color={C.text}>
        {t.modes[s.mode]}
      </Text>
      <Text x={16} cy={154} w={inner} size={12} align="center" color={C.muted}>
        {t.label}
      </Text>
    </div>
  );
};

/** The new tab: the watermark, the field, the reconnect link and the sites, in a 600 pt column. */
const NewTabPage: React.FC<{ p: Parsed; s: BrowserState; box: Box }> = ({ p, s, box }) => {
  const t = OKKO_BROWSER_LABELS[p.locale];
  const typed = s.fills.find((f) => f.slot === "search");
  return (
    <div
      style={{
        width: Math.min(600, box[2] - 48),
        margin: "0 auto",
        paddingTop: box[3] * 0.2,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
      }}
    >
      <div style={{ opacity: 0.4 }}>
        <OkkoMark width={72} color={C.faint} />
      </div>
      <div
        data-tour="page.search"
        data-slot="search"
        style={{
          boxSizing: "border-box",
          width: "100%",
          height: 44,
          marginTop: 56,
          padding: "0 16px 0 20px",
          display: "flex",
          alignItems: "center",
          gap: 10,
          borderRadius: 22,
          border: `1px solid ${typed ? "rgba(208,214,224,0.35)" : C.border}`,
          background: C.surface,
          boxShadow: "0 2px 12px rgba(0,0,0,0.35)",
          fontSize: 15,
          color: typed?.text ? C.text : C.faint,
          whiteSpace: "pre",
          cursor: "text",
        }}
      >
        <Line name="search" size={16} color={C.faint} stroke={2} />
        <span>{typed?.text || t.search}</span>
      </div>
      <div
        data-tour="page.reconnect"
        style={{ marginTop: 40, padding: "0 4px", fontSize: 13, lineHeight: "20px", color: C.faint }}
      >
        {t.reconnect}
      </div>
      {p.bookmarks.length ? (
        <div style={{ boxSizing: "border-box", width: "100%", marginTop: 40, padding: "0 12px" }}>
          {p.bookmarks.map((item, i) => (
            <div
              key={i}
              data-tour={`page.bookmark.${i}`}
              data-go={item.go}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                height: 32,
                padding: "0 8px",
                fontSize: 14,
                color: C.muted,
                cursor: item.go ? "pointer" : undefined,
              }}
            >
              <SiteIcon letter={item.icon} color={item.iconColor} />
              <span>{words(item.title, p.locale)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
};

/** The aurora's own formula with its slow wave at rest: how strongly the light covers the pane, top to bottom. */
const AURORA =
  "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.015) 25%, rgba(0,0,0,0.28) 50%, rgba(0,0,0,0.51) 62.5%, rgba(0,0,0,0.71) 75%, rgba(0,0,0,0.88) 90%, rgba(0,0,0,0.88) 100%)";
/** iOS app-icon outline (|x|^5 + |y|^5 = 1), as the product draws its tile. */
const SQUIRCLE = `M${Array.from({ length: 96 }, (_, step) => {
  const a = (step / 96) * 2 * Math.PI;
  const side = (v: number) => (50 + 50 * Math.sign(v) * Math.abs(v) ** 0.4).toFixed(2);
  return `${side(Math.cos(a))} ${side(Math.sin(a))}`;
}).join("L")}Z`;
const RINGS = [
  { radius: 50, period: 60, turn: 1, offset: -60 },
  { radius: 31, period: 46, turn: -1, offset: 35 },
] as const;

const Orbit: React.FC<{ frame: number; size: number }> = ({ frame, size }) => (
  <div style={{ position: "relative", width: size, height: size }}>
    {[
      [0, 0.14],
      [9, 0.23],
      [19, 0.36],
    ].map(([inset, opacity]) => (
      <div
        key={inset}
        style={{
          position: "absolute",
          inset: `${inset}%`,
          border: `1px solid ${C.secondary}`,
          borderRadius: "50%",
          opacity,
        }}
      />
    ))}
    <div style={{ ...abs(size * 0.305, size * 0.305, size * 0.39, size * 0.39) }}>
      <svg
        width="100%"
        height="100%"
        viewBox="-1 -1 102 102"
        style={{ position: "absolute", overflow: "visible", filter: "drop-shadow(0 12px 28px rgba(8,9,10,0.45))" }}
      >
        <path d={SQUIRCLE} fill={C.toolbar} stroke={C.borderStrong} strokeWidth={0.6} />
      </svg>
      <div style={{ position: "absolute", left: "14%", top: "27.5%" }}>
        <OkkoMark width={size * 0.39 * 0.72} />
      </div>
    </div>
    {ORBIT.map((name, i) => {
      const ring = RINGS[i % 2]!;
      const onRing = Math.ceil((ORBIT.length - (i % 2)) / 2);
      const degrees = ring.offset + (360 * Math.floor(i / 2)) / onRing + (ring.turn * 360 * frame) / 30 / ring.period;
      const d = size * 0.15;
      const cx = size * (0.5 + (ring.radius / 100) * Math.cos((degrees * Math.PI) / 180));
      const cy = size * (0.5 + (ring.radius / 100) * Math.sin((degrees * Math.PI) / 180));
      return (
        <div
          key={name}
          style={{
            ...abs(cx - d / 2, cy - d / 2, d, d),
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "50%",
            background: C.raised,
            boxShadow: `inset 0 0 0 1px ${C.borderStrong}, 0 2px 4px rgba(0,0,0,0.4)`,
          }}
        >
          <Line name={name} size={23} color={C.text} stroke={1.7} />
        </div>
      );
    })}
  </div>
);

const list = (items: string[], and: string) =>
  items.length > 1 ? `${items.slice(0, -1).join(", ")} ${and} ${items.at(-1)}` : (items[0] ?? "");

/** The first run's import step: the picker, the move and its report. */
const ImportPage: React.FC<{ p: Parsed; s: BrowserState; frame: number }> = ({ p, s, frame }) => {
  const t = OKKO_BROWSER_LABELS[p.locale].import;
  const stage = importStage(s);
  const source = s.import.source;
  const items = importItems(source);
  const compact = p.width <= 1000;
  const inset = compact ? 24 : 40;
  const rhythm = p.height <= 700 ? 24 : compact ? 20 : 32;
  const step = Math.min(items.length - 1, Math.floor(s.import.frames / IMPORT_STEP));
  const item = items[step];
  const moving = item === "history" || item === "bookmarks" || item === "passwords" ? t.moving[item] : t.moving.other;
  const small: React.CSSProperties = { fontSize: 13, lineHeight: "18px", color: C.secondary };
  const body: React.CSSProperties = { fontSize: 15, lineHeight: "22px" };
  const busy = stage === "moving";
  const button: React.CSSProperties = {
    boxSizing: "border-box",
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    minHeight: 38,
    padding: "8px 16px",
    borderRadius: 6,
    fontSize: 15,
    lineHeight: "20px",
    fontWeight: 500,
    whiteSpace: "pre",
  };
  const art = p.width * 0.42;
  return (
    <div style={{ ...abs(0, 0, p.width, p.height), background: C.surface, color: C.text }}>
      <div style={{ ...abs(p.width - art, 0, art, p.height), overflow: "hidden" }}>
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(to right, #9294f7, #ff79c3 50%, #ffc166)",
            maskImage: AURORA,
            WebkitMaskImage: AURORA,
          }}
        />
        <div style={{ position: "absolute", left: art * 0.08, top: 32 + (p.height - 32 - art * 0.84) / 2 }}>
          <Orbit frame={frame} size={art * 0.84} />
        </div>
      </div>
      <div
        style={{
          ...abs(inset, 32, p.width - inset * 2, 6),
          overflow: "hidden",
          borderRadius: 3,
          background: C.pressed,
        }}
      >
        <div
          style={{
            width: "40%",
            height: "100%",
            borderRadius: 3,
            background: "linear-gradient(90deg, #ff5fb7, #ff8a2b, #ffb547, #ff8a2b, #ff5fb7)",
            backgroundSize: "200% 100%",
            backgroundPosition: `${-200 * (((frame / 30) % 6) / 6)}% 0`,
          }}
        />
      </div>
      <div
        style={{
          boxSizing: "border-box",
          ...abs(0, 0, p.width - art, p.height),
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: `${38 + rhythm}px 0 ${rhythm}px`,
        }}
      >
        <div
          style={{
            boxSizing: "border-box",
            flex: 1,
            width: "100%",
            maxWidth: 640 + inset * 2,
            padding: `0 ${inset}px`,
            display: "flex",
            flexDirection: "column",
            gap: rhythm,
          }}
        >
          <div style={{ display: "grid", gap: compact ? 12 : 16 }}>
            <div
              data-tour="page.import.title"
              style={{ fontSize: compact ? 26 : 32, lineHeight: 1.1819, fontWeight: 500, color: C.strong }}
            >
              {t.heading}
            </div>
            <div style={{ fontSize: compact ? 15 : 17, lineHeight: 1.4667, color: C.secondary }}>{t.lead}</div>
          </div>
          {stage === "pick" ? (
            <div style={{ display: "grid", gap: 16 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
                {p.importSources.map((entry) => {
                  const on = entry.id === source?.id;
                  return (
                    <div
                      key={entry.id}
                      data-tour={`page.import.source.${entry.id}`}
                      data-go={`import.${entry.id}`}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "auto minmax(0, 1fr) auto",
                        alignItems: "center",
                        gap: compact ? 8 : 12,
                        padding: compact ? 12 : "16px 20px",
                        borderRadius: 12,
                        background: on ? C.pressed : C.raised,
                        boxShadow: on ? `inset 0 0 0 1px ${C.borderStrong}` : undefined,
                        cursor: "pointer",
                      }}
                    >
                      <BrowserIcon icon={entry.icon} size={compact ? 40 : 56} color={C.text} />
                      <span style={{ ...body, fontWeight: 500 }}>{words(entry.name, p.locale)}</span>
                      <span
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: 8,
                          background: on
                            ? `radial-gradient(circle at center, ${C.secondary} 0 3px, ${C.surface} 3.5px)`
                            : C.surface,
                          boxShadow: `inset 0 0 0 1px ${on ? C.secondary : "#666a72"}`,
                        }}
                      />
                    </div>
                  );
                })}
              </div>
              {source && items.length ? (
                <div data-tour="page.import.promise" style={{ ...small, display: "grid", gap: 4 }}>
                  <span>
                    {`${t.from} ${words(source.name, p.locale)}: ${list(
                      items.map((name) => t.words[name]),
                      t.and,
                    )}.`}
                  </span>
                  <span>{t.signInAgain}</span>
                  {items.includes("passwords") ? <span>{t.keychain}</span> : null}
                </div>
              ) : null}
            </div>
          ) : (
            <div
              data-tour="page.import.report"
              style={{ display: "grid", gap: 12, padding: 20, borderRadius: 12, background: C.raised }}
            >
              {source ? (
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <BrowserIcon icon={source.icon} size={32} color={C.text} />
                  <span style={{ ...body, fontWeight: 500 }}>{words(source.name, p.locale)}</span>
                </div>
              ) : null}
              {busy ? (
                <>
                  <span style={body}>{moving}</span>
                  <div style={{ height: 6, borderRadius: 4, overflow: "hidden", background: C.pressed }}>
                    <div
                      style={{
                        width: `${(100 * (step + 0.5)) / Math.max(1, items.length)}%`,
                        height: "100%",
                        borderRadius: 4,
                        background: "#f4f5f0",
                      }}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div style={{ ...body, display: "flex", alignItems: "center", gap: 8 }}>
                    <Line name="check" size={16} color="#3fbe63" stroke={2} />
                    {t.done}
                  </div>
                  {items.map((name) => (
                    <div key={name} style={{ ...body, display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: C.secondary }}>{t.items[name]}</span>
                      <span style={{ fontVariantNumeric: "tabular-nums" }}>
                        {source!.counts[name]!.toLocaleString(p.locale)}
                      </span>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
        <div
          style={{
            boxSizing: "border-box",
            width: "100%",
            maxWidth: 640 + inset * 2,
            padding: `0 ${inset}px`,
            display: "flex",
            alignItems: "center",
          }}
        >
          {stage === "pick" ? (
            <span
              data-tour="page.import.skip"
              style={{ ...button, border: `1px solid ${C.borderStrong}`, background: C.raised, color: C.text }}
            >
              {t.skip}
            </span>
          ) : null}
          <span
            data-tour="page.import.continue"
            data-go={stage === "pick" && source ? "import.run" : undefined}
            style={{
              ...button,
              marginLeft: "auto",
              border: `1px solid ${busy ? C.borderStrong : "transparent"}`,
              background: busy ? C.raised : "#f4f5f0",
              color: busy ? C.faint : "#08090a",
              cursor: busy ? undefined : "pointer",
            }}
          >
            {t.next}
            <span style={{ marginLeft: 4, opacity: 0.6, fontSize: "1.1em", lineHeight: 1 }}>↩</span>
          </span>
        </div>
      </div>
    </div>
  );
};

/** A page picture's URL: the host page sets a base for public/ files; a Remotion bundle serves them itself. */
const pictureUrl = (src: string) => {
  const base = (globalThis as { __hostPublic?: string }).__hostPublic;
  return base ? `${base}${src}` : staticFile(src);
};

const WebPage: React.FC<{ p: Parsed; input: BrowserInput; s: BrowserState; locale: OkkoBrowserLocale }> = ({
  p,
  input,
  s,
  locale,
}) => {
  const page = pageAt(input, s.page);
  const html = s.fills.reduce(
    (out, fill) => fillSlot(out, fill.slot, fill.text, fill.typing),
    words(page.html ?? "", locale),
  );
  // React writes innerHTML again for a new object, even with the same text: a stable one keeps the page's nodes, so a
  // press and its release land on the same element.
  const body = React.useMemo(() => ({ __html: html }), [html]);
  const css = React.useMemo(
    () => ({
      __html: `@scope (.okko-browser-page) {\n[data-go]{cursor:pointer}\n[data-slot]{cursor:text}\n${p.css}\n}`,
    }),
    [p.css],
  );
  // Every picture stays mounted, so a page that opens later shows its picture in its first frame.
  const shots = Object.entries(input.pages).flatMap(([id, { shot }]) => (shot ? [{ id, ...shot }] : []));
  return (
    <>
      <style dangerouslySetInnerHTML={css} />
      {shots.map((shot) => (
        <Img
          key={shot.id}
          src={pictureUrl(words(shot.src, locale))}
          alt=""
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: shot.width,
            height: shot.height,
            maxWidth: "none",
            transform: `translateY(${-s.scroll}px)`,
            visibility: shot.id === s.page ? "visible" : "hidden",
          }}
        />
      ))}
      <div
        className="okko-browser-page"
        lang={locale}
        style={{
          position: "relative",
          minHeight: "100%",
          transform: `translateY(${-s.scroll}px)`,
          fontFamily: SYSTEM_FONT,
          fontSize: 16,
          lineHeight: 1.5,
          color: "#1b1b1b",
          cursor: "default",
        }}
        dangerouslySetInnerHTML={body}
      />
    </>
  );
};

export const OkkoBrowser: React.FC<OkkoBrowserProps> = (props) => {
  const frame = useCurrentFrame();
  const p = okkoBrowserSchema.parse(props);
  const input = inputOf(p);
  const s = resolveBrowser(input, frame);
  const front = p.active !== false;
  const frameProps = { width: p.width, height: p.height, scale: p.scale, shadow: p.shadow };
  if (fullWindow(input, s))
    return (
      <WindowFrame {...frameProps} background={C.surface}>
        <div style={{ WebkitFontSmoothing: "antialiased" }}>
          <ImportPage p={p} s={s} frame={frame} />
          <TrafficLights active={front} cy={16} cx={[18, 41, 64]} />
        </div>
      </WindowFrame>
    );
  const box = pageBox(p.width, p.height);
  const page = pageAt(input, s.page);
  const web = page.html !== undefined;
  const card = p.width - G.strip - G.inset;
  return (
    <WindowFrame {...frameProps} background={front ? C.stripFront : C.strip}>
      <div style={{ WebkitFontSmoothing: "antialiased", cursor: "default" }}>
        <div
          style={{
            ...abs(G.strip, G.inset, card, p.height - G.inset * 2),
            borderRadius: G.cardRadius,
            background: C.toolbar,
          }}
        />
        <TrafficLights active={front} cy={G.barCy} cx={G.lights} />
        <Strip p={p} input={input} s={s} />
        <Toolbar p={p} s={s} front={front} />
        <div
          style={{
            ...abs(...box),
            overflow: "hidden",
            borderRadius: `0 0 ${G.cardRadius}px ${G.cardRadius}px`,
            background: web ? page.background : C.toolbar,
          }}
        >
          {web ? <WebPage p={p} input={input} s={s} locale={p.locale} /> : <NewTabPage p={p} s={s} box={box} />}
        </div>
        <div
          style={{
            ...abs(G.strip, G.inset, card, p.height - G.inset * 2),
            borderRadius: G.cardRadius,
            boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.12)",
            pointerEvents: "none",
          }}
        />
        {s.ublockOpen ? <UblockPopup p={p} s={s} /> : null}
      </div>
    </WindowFrame>
  );
};
