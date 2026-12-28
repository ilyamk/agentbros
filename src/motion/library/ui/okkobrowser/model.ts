/**
 * Pure state and geometry of the `okko-browser` replica (OKKO Browser 1.3.0, dark). Boxes are window points, measured
 * on the captures of 2026-12-27 (1600 x 976 pt) and snapped to the product's own constants (240 pt strip, 34 pt tabs,
 * a 5 pt gutter on every side of the page card, 4 pt inside and around a group's card). The drawing and `okkoBrowserLayout` both read `chromeBoxes`, so a target is what is drawn.
 */
import type { Box } from "../macos/kit";
import { IMPORT_ITEMS, type ImportItem, type OkkoBrowserLocale } from "./labels";

export type Words = string | { ru: string; en: string };
export const words = (text: Words, locale: OkkoBrowserLocale): string =>
  typeof text === "string" ? text : text[locale];

export const GROUP_COLORS = ["grey", "blue", "red", "yellow", "green", "pink", "purple", "cyan", "orange"] as const;
export type GroupColor = (typeof GROUP_COLORS)[number];

export type BrowserTab = { id: string; title: Words; group?: string; icon?: string; iconColor?: string };
export type AgentState = "working" | "waiting" | "idle";
export type BrowserGroup = {
  id: string;
  title: Words;
  color: GroupColor;
  agent?: "claude" | "codex" | "none";
  state?: AgentState;
};
export type BrowserProfile = { name: Words; color: string; state?: AgentState; waiting?: number };
export type BrowserPage = {
  tab?: string;
  address: Words;
  background: string;
  html?: Words;
  /** A picture of a real page under the HTML: public/-relative path and its size in page pixels. */
  shot?: { src: Words; width: number; height: number };
  blocked?: number;
};
export type ImportSource = {
  id: string;
  name: Words;
  icon: "chrome" | "globe";
  counts: Partial<Record<ImportItem, number>>;
};

export type OkkoBrowserEvent =
  | { type: "page"; at: number; page: string }
  | { type: "tab"; at: number; tab: string }
  | { type: "scroll"; at: number; to: number; frames?: number }
  | { type: "fill"; at: number; slot: string; text: Words }
  | { type: "ublock"; at: number; open?: boolean; mode?: number }
  | { type: "newTab"; at: number }
  | { type: "close"; at: number; tab: string }
  | { type: "group"; at: number; group: string }
  | { type: "back"; at: number }
  | { type: "forward"; at: number }
  | { type: "hover"; at: number; target: string | null }
  | { type: "press"; at: number; target: string };

export type BrowserInput = {
  locale: OkkoBrowserLocale;
  width: number;
  height: number;
  tabs: BrowserTab[];
  groups: BrowserGroup[];
  profiles: BrowserProfile[];
  profile: number;
  active?: string;
  start?: string;
  pages: Record<string, BrowserPage>;
  importSources: ImportSource[];
  blocked: number;
  script: readonly OkkoBrowserEvent[];
};

export const G = {
  strip: 240,
  toolbar: 46,
  inset: 5,
  cardRadius: 10,
  tabX: 12,
  tabW: 216,
  tabH: 34,
  tabGap: 2,
  tabsTop: 65,
  cardPad: 4,
  groupHeadH: 26,
  newTabH: 32,
  profileH: 28,
  profileGap: 2,
  lights: [20, 43, 66] as readonly number[],
  barCy: 28,
} as const;

export const FILL_FRAMES = 2;
const SCROLL_FRAMES = 24;
const PRESS_FRAMES = 6;
/** Frames each category takes on the import screen (the real time depends on the data). */
export const IMPORT_STEP = 30;

/* ---------- pages ---------- */

const importScreen = (page: string) => page === "import" || page.startsWith("import.");
export const isBuiltIn = (page: string) => page === "newtab" || importScreen(page);

export const pageAt = (p: BrowserInput, id: string): BrowserPage => {
  const own = p.pages[id];
  if (own && (own.html !== undefined || isBuiltIn(id))) return own;
  if (isBuiltIn(id)) return { address: "", background: "#262627" };
  throw new Error(`OkkoBrowser: no page "${id}"; one of ${[...Object.keys(p.pages), "newtab", "import"].join(", ")}`);
};

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const slotTag = (html: string, slot: string) => {
  const name = slot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`<([a-zA-Z][\\w-]*)\\b[^>]*\\sdata-slot=(["'])${name}\\2[^>]*>`).exec(html);
};

/**
 * `html` with `text` as the whole content of the element whose data-slot is `slot` (the `value` of an <input>); a caret
 * follows it while it is typed. The page is a string, so a filled page is still a pure function of the frame.
 */
export const fillSlot = (html: string, slot: string, text: string, caret: boolean): string => {
  const found = slotTag(html, slot);
  if (!found) return html;
  const open = found[0];
  const tag = found[1]!.toLowerCase();
  const start = found.index;
  const after = start + open.length;
  if (tag === "input") {
    const bare = open.replace(/\svalue=("[^"]*"|'[^']*')/, "");
    return `${html.slice(0, start)}${bare.replace(/\s*\/?>$/, () => ` value="${escapeHtml(text)}">`)}${html.slice(after)}`;
  }
  const tags = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
  tags.lastIndex = after;
  let depth = 1;
  let end = html.length;
  for (let m = tags.exec(html); m; m = tags.exec(html)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) {
      end = m.index;
      break;
    }
  }
  const mark =
    caret && tag !== "textarea"
      ? '<span style="display:inline-block;width:0;height:1.1em;margin-right:-1px;border-left:1px solid currentColor;vertical-align:-0.2em"></span>'
      : "";
  return `${html.slice(0, after)}${escapeHtml(text)}${mark}${html.slice(end)}`;
};

/* ---------- state ---------- */

type Fill = { slot: string; text: string; at: number };
type Motion = { from: number; to: number; at: number; frames: number };
type TabState = { history: string[]; index: number; scroll: Motion; fills: Fill[]; since: number };

export type BrowserState = {
  tabs: BrowserTab[];
  tab: string;
  page: string;
  /** The page's address in this locale; empty on a built-in screen. */
  address: string;
  scroll: number;
  fills: { slot: string; text: string; typing: boolean }[];
  canBack: boolean;
  canForward: boolean;
  collapsed: Set<string>;
  ublockOpen: boolean;
  /** uBlock Origin Lite's mode on this site, 0 (off) to 3. */
  mode: number;
  blocked: number;
  import: { source?: ImportSource; frames: number };
  hover: string | null;
  pressed: string | null;
};

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const still = (to: number): Motion => ({ from: to, to, at: 0, frames: 1 });
const scrollAt = (m: Motion, frame: number) =>
  m.from + (m.to - m.from) * ease(Math.min(1, Math.max(0, (frame - m.at) / m.frames)));
export const hostOf = (address: string) => address.replace(/^https?:\/\//, "").split(/[/?#]/)[0]!;

/** The strip's order: a group stands where its first tab does and keeps its tabs together. */
export const stripOrder = (tabs: readonly BrowserTab[]): { group?: string; tabs: BrowserTab[] }[] => {
  const runs: { group?: string; tabs: BrowserTab[] }[] = [];
  for (const tab of tabs) {
    const run = tab.group ? runs.find((r) => r.group === tab.group) : undefined;
    if (run) run.tabs.push(tab);
    else runs.push({ group: tab.group, tabs: [tab] });
  }
  return runs;
};

export const agentTab = (tabs: readonly BrowserTab[]) => stripOrder(tabs).find((run) => run.group)?.tabs[0];

export const resolveBrowser = (p: BrowserInput, frame: number): BrowserState => {
  let tabs: BrowserTab[] = p.tabs.length ? [...p.tabs] : [{ id: "own", title: "OKKO Browser" }];
  const states = new Map<string, TabState>();
  const firstPage = (tab: string) => Object.keys(p.pages).find((id) => p.pages[id]!.tab === tab) ?? "newtab";
  const stateOf = (tab: string): TabState => {
    let s = states.get(tab);
    if (!s) {
      s = { history: [firstPage(tab)], index: 0, scroll: still(0), fills: [], since: 0 };
      states.set(tab, s);
    }
    return s;
  };
  const known = (tab: string) => {
    if (!tabs.some((t) => t.id === tab))
      throw new Error(`OkkoBrowser: no tab "${tab}"; one of ${tabs.map((t) => t.id).join(", ")}`);
    return tab;
  };
  const addressOf = (page: string) => words(pageAt(p, page).address, p.locale);

  const started =
    p.start ?? (p.active === undefined ? (Object.keys(p.pages)[0] ?? "newtab") : firstPage(known(p.active)));
  let tab = known(pageAt(p, started).tab ?? p.active ?? tabs[0]!.id);
  states.set(tab, { history: [started], index: 0, scroll: still(0), fills: [], since: 0 });

  let ublockOpen = false;
  let hover: string | null = null;
  let pressed: string | null = null;
  let source = (p.importSources.find((item) => started === `import.${item.id}`) ?? p.importSources[0])?.id;
  const modes = new Map<string, number>();
  const collapsed = new Set<string>();
  let opened = 0;

  /** Another state of the same address keeps the scroll and the typed text; a new address starts at the top. */
  const arrive = (s: TabState, from: string, to: string, at: number) => {
    const same = addressOf(from) !== "" && addressOf(from) === addressOf(to);
    if (!same) {
      s.scroll = still(0);
      s.fills = [];
    }
    if (from !== to) s.since = at;
  };

  for (const e of [...p.script].sort((a, b) => a.at - b.at)) {
    if (e.at > frame) break;
    const s = stateOf(tab);
    const page = s.history[s.index]!;
    switch (e.type) {
      case "page": {
        const next = pageAt(p, e.page);
        const chosen = p.importSources.find((item) => e.page === `import.${item.id}`);
        if (chosen) source = chosen.id;
        else if (importScreen(e.page) && !["import", "import.run", "import.done"].includes(e.page))
          throw new Error(`OkkoBrowser: no import source "${e.page.slice("import.".length)}"`);
        if (next.tab) tab = known(next.tab);
        const to = stateOf(tab);
        const from = to.history[to.index]!;
        arrive(to, from, e.page, e.at);
        if (from !== e.page) {
          to.history = [...to.history.slice(0, to.index + 1), e.page];
          to.index += 1;
        }
        ublockOpen = false;
        break;
      }
      case "tab": {
        const wanted = e.tab === "agent" && !tabs.some((t) => t.id === "agent") ? agentTab(tabs)?.id : e.tab;
        tab = known(wanted ?? e.tab);
        ublockOpen = false;
        break;
      }
      case "back":
      case "forward": {
        const index = s.index + (e.type === "back" ? -1 : 1);
        if (!s.history[index]) break;
        s.index = index;
        arrive(s, page, s.history[index]!, e.at);
        ublockOpen = false;
        break;
      }
      case "scroll":
        s.scroll = {
          from: scrollAt(s.scroll, e.at),
          to: Math.max(0, e.to),
          at: e.at,
          frames: Math.max(1, e.frames ?? SCROLL_FRAMES),
        };
        break;
      case "fill": {
        const html = pageAt(p, page).html;
        const there =
          html === undefined ? page === "newtab" && e.slot === "search" : slotTag(words(html, p.locale), e.slot);
        if (!there) throw new Error(`OkkoBrowser: page "${page}" has no data-slot "${e.slot}" (${p.locale})`);
        s.fills = [
          ...s.fills.filter((f) => f.slot !== e.slot),
          { slot: e.slot, text: words(e.text, p.locale), at: e.at },
        ];
        break;
      }
      case "ublock":
        if (e.mode !== undefined) modes.set(hostOf(addressOf(page)), e.mode);
        ublockOpen = e.open ?? (e.mode !== undefined ? ublockOpen : !ublockOpen);
        break;
      case "newTab": {
        opened += 1;
        const id = `new.${opened}`;
        tabs = [...tabs, { id, title: "OKKO Browser" }];
        tab = id;
        ublockOpen = false;
        break;
      }
      case "close": {
        const order = stripOrder(tabs).flatMap((run) => run.tabs);
        const i = order.findIndex((t) => t.id === known(e.tab));
        // The last tab would close the window; the replica keeps it.
        if (order.length < 2) break;
        if (tab === e.tab) tab = (order[i + 1] ?? order[i - 1])!.id;
        tabs = tabs.filter((t) => t.id !== e.tab);
        break;
      }
      case "group":
        if (!collapsed.delete(e.group)) collapsed.add(e.group);
        break;
      case "hover":
        hover = e.target;
        break;
      case "press":
        pressed = frame - e.at < PRESS_FRAMES ? e.target : null;
        break;
    }
  }

  const s = stateOf(tab);
  const page = s.history[s.index]!;
  const shown = pageAt(p, page);
  const address = isBuiltIn(page) && shown.html === undefined ? "" : words(shown.address, p.locale);
  const mode = modes.get(hostOf(address)) ?? 2;
  return {
    tabs,
    tab,
    page,
    address,
    scroll: scrollAt(s.scroll, frame),
    fills: s.fills.map((f) => {
      const letters = Array.from(f.text);
      const n = Math.min(letters.length, Math.floor((frame - f.at) / FILL_FRAMES));
      return { slot: f.slot, text: letters.slice(0, n).join(""), typing: n < letters.length };
    }),
    canBack: s.index > 0,
    canForward: s.index < s.history.length - 1,
    collapsed,
    ublockOpen,
    mode,
    blocked: address && mode > 0 ? (shown.blocked ?? p.blocked) : 0,
    import: { source: p.importSources.find((item) => item.id === source), frames: Math.max(0, frame - s.since) },
    hover,
    pressed,
  };
};

/** The first run is a window of its own: no strip, no toolbar. */
export const fullWindow = (p: BrowserInput, s: BrowserState) =>
  importScreen(s.page) && p.pages[s.page]?.html === undefined;

/** The categories the chosen browser gives, in the product's order. */
export const importItems = (source?: ImportSource): ImportItem[] =>
  IMPORT_ITEMS.filter((item) => source?.counts[item] !== undefined);

export const importStage = (s: BrowserState): "pick" | "moving" | "done" => {
  if (s.page === "import.done") return "done";
  if (s.page !== "import.run") return "pick";
  return s.import.frames < importItems(s.import.source).length * IMPORT_STEP ? "moving" : "done";
};

/* ---------- geometry ---------- */

export const pageBox = (width: number, height: number): Box => [
  G.strip,
  G.inset + G.toolbar,
  width - G.strip - G.inset,
  height - G.toolbar - G.inset * 2,
];

export type StripBoxes = {
  tabs: { tab: BrowserTab; box: Box; grouped: boolean; active: boolean }[];
  groups: { group: BrowserGroup; panel: Box; head: Box; open: boolean }[];
  newTab: Box;
};

export const stripBoxes = (p: BrowserInput, s: BrowserState): StripBoxes => {
  const out: StripBoxes = { tabs: [], groups: [], newTab: [0, 0, 0, 0] };
  let y: number = G.tabsTop;
  // `y` runs 2 pt past the last child, the gap of plain tabs; beside a group the gap is as wide as the card's padding.
  const apart = G.cardPad - G.tabGap;
  for (const run of stripOrder(s.tabs)) {
    const group = run.group ? p.groups.find((g) => g.id === run.group) : undefined;
    if (!group) {
      for (const tab of run.tabs) {
        out.tabs.push({ tab, box: [G.tabX, y, G.tabW, G.tabH], grouped: false, active: tab.id === s.tab });
        y += G.tabH + G.tabGap;
      }
      continue;
    }
    const open = !s.collapsed.has(group.id);
    const top = y === G.tabsTop ? y : y + apart;
    const inner = { x: G.tabX + G.cardPad, w: G.tabW - 2 * G.cardPad };
    const head: Box = [inner.x, top + G.cardPad, inner.w, G.groupHeadH];
    y = head[1] + G.groupHeadH + G.cardPad;
    if (open)
      for (const tab of run.tabs) {
        const box: Box = [inner.x, y, inner.w, G.tabH];
        out.tabs.push({ tab, box, grouped: true, active: tab.id === s.tab });
        y += G.tabH + G.tabGap;
      }
    const end = open ? y - G.tabGap + G.cardPad : y;
    out.groups.push({
      group,
      head,
      open,
      panel: [G.tabX, top, G.tabW, end - top],
    });
    y = end + G.cardPad;
  }
  out.newTab = [G.tabX, y + 6, G.tabW, G.newTabH];
  return out;
};

/** A name's width in the 12 pt system font, close enough to lay the pill out without a browser. */
const nameWidth = (name: string) =>
  Array.from(name).reduce(
    (w, ch) => w + (/[ilj.,'|!]/.test(ch) ? 3.2 : /[mwMWшщжюмф]/i.test(ch) ? 9.6 : ch === " " ? 3.4 : 6.8),
    0,
  );

/**
 * The profile row at the foot of the strip: the current profile a pill with its name, the others round, "+" at the far
 * end. With one profile the product shows "+" alone, where the tabs' icons stand.
 */
export const profileBoxes = (p: BrowserInput): { profiles: Box[]; add: Box } => {
  const y = p.height - G.tabX - G.profileH;
  if (p.profiles.length < 2) return { profiles: [], add: [G.tabX, y, G.profileH, G.profileH] };
  const room = G.tabW - p.profiles.length * (G.profileH + G.profileGap);
  let x: number = G.tabX;
  const profiles = p.profiles.map((item, i): Box => {
    const full = Math.ceil(4 + 20 + 6 + nameWidth(words(item.name, p.locale)) + 10);
    const w = i === p.profile ? Math.min(room, Math.max(G.profileH, full)) : G.profileH;
    const box: Box = [x, y, w, G.profileH];
    x += w + G.profileGap;
    return box;
  });
  return { profiles, add: [G.tabX + G.tabW - G.profileH, y, G.profileH, G.profileH] };
};

/** Centres of the toolbar's glyphs. */
export const toolbarX = (width: number) => ({
  back: 263,
  forward: 299,
  reload: 335,
  site: 378,
  address: 398,
  star: width - 204,
  okko: width - 155,
  ublock: width - 118,
  extensions: width - 83,
  separator: width - 55,
  menu: width - 28,
});

export const POPUP = { w: 260, h: 176 } as const;
export const popupBox = (width: number): Box => [toolbarX(width).ublock + 16 - POPUP.w, 47, POPUP.w, POPUP.h];
/** The four stops of the mode slider. */
export const modeBox = (width: number, level: number): Box => {
  const [x, y] = popupBox(width);
  return [x + 30 + level * 50, y + 86, 50, 28];
};

/** The window's own targets at a state. Page targets are `data-tour` elements of the page itself, never listed here. */
export const chromeBoxes = (p: BrowserInput, s: BrowserState): Record<string, Box> => {
  if (fullWindow(p, s)) return {};
  const out: Record<string, Box> = {};
  const strip = stripBoxes(p, s);
  const x = toolbarX(p.width);
  const round = (cx: number): Box => [cx - 15, G.barCy - 15, 30, 30];
  out["sidebar.toggle"] = round(102);
  for (const g of strip.groups) out[`group.${g.group.id}`] = g.head;
  for (const t of strip.tabs) out[`tab.${t.tab.id}`] = t.box;
  // Later boxes lie on top: `tab.agent` over its tab, the close button over both.
  // The tab the event `agent` selects; in a collapsed group it has no box.
  const first = agentTab(s.tabs);
  const agent = strip.tabs.find((t) => t.tab.id === first?.id);
  if (agent) out["tab.agent"] = agent.box;
  const active = strip.tabs.find((t) => t.active);
  if (active) out[`tab.${active.tab.id}.close`] = [active.box[0] + active.box[2] - 27, active.box[1] + 6, 22, 22];
  out.newTab = strip.newTab;
  const row = profileBoxes(p);
  row.profiles.forEach((box, i) => (out[`profile.${i}`] = box));
  out["profile.add"] = row.add;
  out.back = round(x.back);
  out.forward = round(x.forward);
  out.reload = round(x.reload);
  out.address = [x.site - 15, G.barCy - 15, x.star - 22 - (x.site - 15), 30];
  out.ublock = round(x.ublock);
  out.extensions = round(x.extensions);
  out.menu = round(x.menu);
  if (s.ublockOpen) {
    out["ublock.popup"] = popupBox(p.width);
    for (let level = 0; level < 4; level++) out[`ublock.mode.${level}`] = modeBox(p.width, level);
  }
  return out;
};
