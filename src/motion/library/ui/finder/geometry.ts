/**
 * Pure geometry and state of the `MacFinder` replica (macOS 27 Finder, dark, column view).
 *
 * Every number is in points (CSS pixels at scale 1), measured on 2x reference screenshots dated
 * 2026-12-14. Drawing (`MacFinder.tsx`) and `macFinderLayout` both read these constants and
 * `resolveFinder`, so the boxes a cursor aims at are the boxes that are drawn.
 */

export const G = {
  windowW: 920,
  windowH: 436,
  radius: 24,
  sidebarW: 194, // includes its 0.5 pt edge line
  toolbarH: 52,
  capsuleY: 8,
  capsuleH: 36,
  traffic: { cy: 26, cx: [25.5, 48.5, 72], d: 14 },
  // toolbar capsules, measured from the window's right edge (x = windowW - right)
  nav: { x: 201.5, w: 73.5 },
  title: { x: 287 },
  view: { right: 386.5, w: 160.5 },
  group: { right: 218, w: 47 },
  actions: { right: 163.5, w: 111.5 },
  search: { right: 44.5, w: 36.5 },
  sidebar: {
    firstHeaderCy: 63,
    headerToItem: 24.5,
    pitch: 32,
    itemToHeader: 39.5,
    pill: { x: 10, w: 174, h: 31, r: 9 },
    iconCx: 28.5,
    textX: 46,
    cloudCx: 168,
    headerX: 17,
  },
  column: {
    w: 244,
    pitch: 245, // 244 + 1 pt divider
    topPad: 5.5,
    headerH: 27.5,
    rowH: 22,
    pill: { x: 10, w: 224, r: 6 },
    iconX: 17,
    iconW: 14,
    textX: 37,
    chevronCx: 225,
    cloudCx: 210.5,
    textRight: 219,
    textRightCloud: 197,
  },
  preview: { minW: 481, barH: 70 },
  font: {
    family: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro", system-ui, sans-serif',
    sidebar: 13,
    sidebarHeader: 11,
    row: 13,
    title: 15,
  },
} as const;

export type ViewMode = "icons" | "list" | "columns" | "gallery";

export type FinderEntry = {
  name: string;
  kind: string;
  cloud?: boolean;
  thumb?: string;
  group?: string;
  info?: string;
  created?: string;
};

export type FinderSidebarItem = { label: string; icon: string; cloud?: boolean };
export type FinderSidebarSection = { title: string; items: FinderSidebarItem[] };

export type FinderEvent =
  | { at: number; type: "sidebar"; label: string; duration?: number }
  | { at: number; type: "open"; name: string; column?: number; duration?: number }
  | { at: number; type: "select"; name: string; column?: number; duration?: number }
  | { at: number; type: "back"; duration?: number }
  | { at: number; type: "forward"; duration?: number }
  | { at: number; type: "preview"; show: boolean; duration?: number }
  | { at: number; type: "hover"; target: string | null; duration?: number }
  | { at: number; type: "press"; target: string; duration?: number }
  | { at: number; type: "view"; mode: ViewMode; duration?: number };

export type FinderInput = {
  width: number;
  height: number;
  sidebar: FinderSidebarSection[];
  tree: Record<string, FinderEntry[]>;
  path: string[];
  selected?: string;
  showPreview: boolean;
  view: ViewMode;
  hover?: string;
  canGoBack: boolean;
  script: FinderEvent[];
};

/** A navigation state: one column per path element, plus an optional selected file in the last column. */
export type NavState = {
  path: string[];
  selected?: string;
  showPreview: boolean;
  view: ViewMode;
};

export type Box = [number, number, number, number];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Finder's scroll settle: a fast start and a long, soft landing. */
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const keyOf = (path: string[], depth: number) => path.slice(0, depth + 1).join("/");

export const entriesOf = (input: Pick<FinderInput, "tree">, path: string[], depth: number): FinderEntry[] =>
  input.tree[keyOf(path, depth)] ?? [];

const findEntry = (input: Pick<FinderInput, "tree">, path: string[], depth: number, name: string) =>
  entriesOf(input, path, depth).find((e) => e.name === name);

/** Applies one script event to a navigation state. History is kept for back/forward. */
const apply = (
  input: FinderInput,
  s: NavState,
  ev: FinderEvent,
  history: { back: NavState[]; forward: NavState[] },
): NavState => {
  const push = (next: NavState) => {
    history.back.push(s);
    history.forward.length = 0;
    return next;
  };
  switch (ev.type) {
    case "sidebar":
      return push({ ...s, path: [ev.label], selected: undefined });
    case "open": {
      const col = ev.column ?? s.path.length - 1;
      return push({ ...s, path: [...s.path.slice(0, col + 1), ev.name], selected: undefined });
    }
    case "select": {
      const col = ev.column ?? s.path.length - 1;
      const entry = findEntry(input, s.path, col, ev.name);
      if (entry?.kind === "folder")
        return push({ ...s, path: [...s.path.slice(0, col + 1), ev.name], selected: undefined });
      return { ...s, path: s.path.slice(0, col + 1), selected: ev.name };
    }
    case "back": {
      const prev = history.back.pop();
      if (!prev) return s;
      history.forward.push(s);
      return { ...prev, view: s.view, showPreview: s.showPreview };
    }
    case "forward": {
      const next = history.forward.pop();
      if (!next) return s;
      history.back.push(s);
      return { ...next, view: s.view, showPreview: s.showPreview };
    }
    case "preview":
      return { ...s, showPreview: ev.show };
    case "view":
      return { ...s, view: ev.mode };
    default:
      return s;
  }
};

export const previewVisible = (input: FinderInput, s: NavState) => {
  if (!s.showPreview || !s.selected) return false;
  const e = findEntry(input, s.path, s.path.length - 1, s.selected);
  return !!e && e.kind !== "folder";
};

const viewportW = (input: FinderInput) => input.width - G.sidebarW;

export const previewWidth = (input: FinderInput, s: NavState) =>
  Math.max(G.preview.minW, viewportW(input) - s.path.length * G.column.pitch);

/** Horizontal scroll of the column strip: the strip is right-aligned once it overflows. */
export const scrollTarget = (input: FinderInput, s: NavState) => {
  const content = s.path.length * G.column.pitch + (previewVisible(input, s) ? previewWidth(input, s) : 0);
  return Math.max(0, content - viewportW(input));
};

export type FinderResolved = {
  state: NavState;
  prev: NavState;
  /** Index of the last applied event, -1 for none. */
  index: number;
  /** Eased progress of the last event's transition (1 when settled). */
  progress: number;
  scrollX: number;
  previewProgress: number;
  hover?: string;
  pressed?: string;
  pressAmount: number;
  canBack: boolean;
  canForward: boolean;
};

/** Folds the script up to `frame` into the state to draw, with continuous scroll and preview values. */
export const resolveFinder = (input: FinderInput, frame: number): FinderResolved => {
  const events = [...input.script].sort((a, b) => a.at - b.at);
  const history = { back: [] as NavState[], forward: [] as NavState[] };
  const initial: NavState = {
    path: input.path,
    selected: input.selected,
    showPreview: input.showPreview,
    view: input.view,
  };
  let state = initial;
  let prev = initial;
  let index = -1;
  let hover = input.hover;
  let pressed: string | undefined;
  let pressAmount = 0;

  // Chained transitions: each event starts from the value the previous one had reached.
  const chans = {
    scroll: { from: scrollTarget(input, initial), to: scrollTarget(input, initial), at: -Infinity, dur: 1 },
    preview: {
      from: previewVisible(input, initial) ? 1 : 0,
      to: previewVisible(input, initial) ? 1 : 0,
      at: -Infinity,
      dur: 1,
    },
  };
  const valueAt = (c: { from: number; to: number; at: number; dur: number }, f: number) =>
    lerp(c.from, c.to, easeOut((f - c.at) / c.dur));

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.at > frame) break;
    const dur = Math.max(1, ev.duration ?? 12);
    if (ev.type === "hover") {
      hover = ev.target ?? undefined;
      continue;
    }
    if (ev.type === "press") {
      pressed = ev.target;
      pressAmount = clamp01(1 - (frame - ev.at) / dur);
      continue;
    }
    prev = state;
    state = apply(input, state, ev, history);
    index = i;
    if (ev.type === "back" || ev.type === "forward") {
      pressed = ev.type;
      pressAmount = clamp01(1 - (frame - ev.at) / 8);
    }
    for (const [name, target] of [
      ["scroll", scrollTarget(input, state)],
      ["preview", previewVisible(input, state) ? 1 : 0],
    ] as const) {
      const c = chans[name];
      const cur = valueAt(c, ev.at);
      chans[name] = { from: cur, to: target, at: ev.at, dur };
    }
  }
  const last = index >= 0 ? events[index] : undefined;
  const progress = last ? easeOut((frame - last.at) / Math.max(1, last.duration ?? 12)) : 1;
  return {
    state,
    prev,
    index,
    progress,
    scrollX: valueAt(chans.scroll, frame),
    previewProgress: valueAt(chans.preview, frame),
    hover,
    pressed,
    pressAmount,
    canBack: input.canGoBack || history.back.length > 0,
    canForward: history.forward.length > 0,
  };
};

/** 0..1 entrance of column `i`: columns that did not exist before the last event slide in. */
export const columnEntrance = (r: FinderResolved, i: number) => {
  if (r.index < 0 || r.progress >= 1) return 1;
  const key = r.state.path.slice(0, i + 1).join("/");
  const existed = r.prev.path.some((_, j) => r.prev.path.slice(0, j + 1).join("/") === key);
  return existed ? 1 : r.progress;
};

/** Horizontal offset of an entering column (pt). */
export const columnShift = (t: number) => (1 - t) * 18;
/** Horizontal offset of the entering preview pane (pt). */
export const previewShift = (progress: number) => (1 - progress) * 28;

/** List view (simplified): one full-width row per entry of the deepest folder. */
export const listRows = (entries: FinderEntry[]) =>
  entries.map((entry, i) => ({ entry, y: G.toolbarH + 28 + i * G.column.rowH }));

/** Icon view (simplified): a grid of 96 x 92 pt cells. */
export const iconCells = (entries: FinderEntry[], width: number) => {
  const cellW = 96;
  const cols = Math.max(1, Math.floor((width - G.sidebarW - 20) / cellW));
  return entries.map((entry, i) => ({
    entry,
    x: G.sidebarW + 10 + (i % cols) * cellW,
    y: G.toolbarH + 12 + Math.floor(i / cols) * 92,
    w: cellW,
    h: 88,
  }));
};

/** Intersects a box with the content viewport (right of the sidebar, below the toolbar); null when hidden. */
export const clipToContent = (b: Box, width: number, height: number): Box | null => {
  const x0 = Math.max(b[0], G.sidebarW);
  const y0 = Math.max(b[1], G.toolbarH);
  const x1 = Math.min(b[0] + b[2], width);
  const y1 = Math.min(b[1] + b[3], height);
  return x1 - x0 > 0.5 && y1 - y0 > 0.5 ? [x0, y0, x1 - x0, y1 - y0] : null;
};

/** Rows of one column with the y of each row and group header, in window points. */
export const columnRows = (entries: FinderEntry[]) => {
  const rows: { entry: FinderEntry; y: number }[] = [];
  const headers: { label: string; y: number }[] = [];
  let y = G.toolbarH;
  let group: string | undefined;
  let first = true;
  for (const entry of entries) {
    if (entry.group && entry.group !== group) {
      headers.push({ label: entry.group, y });
      y += G.column.headerH;
      group = entry.group;
      first = true;
    }
    if (first) {
      y += G.column.topPad;
      first = false;
    }
    rows.push({ entry, y });
    y += G.column.rowH;
  }
  return { rows, headers };
};

export const sidebarRows = (sections: FinderSidebarSection[]) => {
  const headers: { title: string; cy: number }[] = [];
  const items: { item: FinderSidebarItem; cy: number }[] = [];
  let cy = G.sidebar.firstHeaderCy;
  for (const section of sections) {
    headers.push({ title: section.title, cy });
    let itemCy = cy + G.sidebar.headerToItem;
    for (const item of section.items) {
      items.push({ item, cy: itemCy });
      itemCy += G.sidebar.pitch;
    }
    cy = itemCy - G.sidebar.pitch + G.sidebar.itemToHeader;
  }
  return { headers, items };
};

export const toolbarBoxes = (width: number) => {
  const { capsuleY: y, capsuleH: h } = G;
  const viewX = width - G.view.right;
  const segment = (cx: number, w = 36): Box => [cx - w / 2, y, w, h];
  return {
    navCapsule: [G.nav.x, y, G.nav.w, h] as Box,
    back: [G.nav.x, y, G.nav.w / 2, h] as Box,
    forward: [G.nav.x + G.nav.w / 2, y, G.nav.w / 2, h] as Box,
    viewCapsule: [viewX, y, G.view.w, h] as Box,
    "view.icons": segment(viewX + 21.5),
    "view.list": segment(viewX + 60.5),
    "view.columns": segment(viewX + 101),
    "view.gallery": segment(viewX + 140),
    group: [width - G.group.right, y, G.group.w, h] as Box,
    actionsCapsule: [width - G.actions.right, y, G.actions.w, h] as Box,
    share: segment(width - G.actions.right + 19),
    tag: segment(width - G.actions.right + 56),
    more: segment(width - G.actions.right + 92.5),
    search: [width - G.search.right, y, G.search.w, h] as Box,
  };
};
