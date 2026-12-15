import type { CodexAppConfig } from "./schema";
import type { CodexState, LiveItem } from "./state";
import { countPieces, type Line, measure, MONO, type Piece, wrap, type TextStyle } from "./text";

/** [x, y, width, height] in CSS px. */
export type Box = [number, number, number, number];

/** Measured from the 2026-12-14 references (points = CSS px). */
export const K = {
  sidebarW: 290,
  titleH: 46,
  colW: 736,
  lh: 22.75,
  body: 14,
  composerH: 98,
  composerGap: 16,
  composerR: 20,
  threadBottomGap: 42.5,
  threadTopPad: 64,
  rowPitch: 31,
  bubbleMax: 0.7,
} as const;

export const bodyStyle: TextStyle = { size: K.body, weight: 400, codeSize: 13, codePadX: 4.5, codeGap: 1 };

export type SidebarRow = {
  key: string;
  kind: "nav" | "header" | "chat" | "project";
  label: string;
  icon: string | null;
  labelX: number;
  y: number;
  status: "idle" | "running" | "link" | "unread";
  selected: boolean;
  open: boolean;
  age: number;
};

export type ThreadOp =
  | { op: "line"; item: number; x: number; y: number; pieces: Piece[]; tone: "body" | "bubble" }
  | { op: "dot"; item: number; x: number; y: number }
  | { op: "links"; item: number; x: number; y: number; chips: { x: number; label: string; w: number }[] }
  | { op: "meta"; item: number; x: number; y: number; time: string }
  | { op: "bubble"; item: number; x: number; y: number; w: number; h: number }
  | { op: "tool"; item: number; x: number; y: number; text: string; icon: string }
  | { op: "thinking"; item: number; x: number; y: number; label: string };

export type CodexLayout = {
  w: number;
  h: number;
  rows: SidebarRow[];
  footerY: number;
  mainX: number;
  mainW: number;
  colX: number;
  composer: { x: number; y: number; w: number; h: number; lines: Line[] };
  tabTop: number;
  empty: { logoY: number; headlineY: number; suggestionY: number };
  ops: ThreadOp[];
  items: LiveItem[];
  railTicks: number[];
  /** Content height hidden above the viewport (drives the scrollbar thumb). */
  overflow: number;
  boxes: Record<string, Box>;
};

const blockGap = (type: string) => (type === "links" ? 7.25 : 14.25);
const itemGap = (prev: LiveItem | undefined, cur: LiveItem) => {
  if (!prev) return 0;
  if (prev.kind === "user") return 48;
  if (cur.kind === "user") return 34;
  return 16;
};

/** Takes the first `n` pieces of `lines`, dropping lines that have none left. */
const takePieces = (lines: Line[], n: number): Line[] => {
  const out: Line[] = [];
  for (const l of lines) {
    if (n <= 0) break;
    out.push({ pieces: l.pieces.slice(0, n), width: l.width });
    n -= l.pieces.length;
  }
  return out;
};

/** Lays out one thread item at y=0; returns its ops and height. */
const layoutItem = (it: LiveItem, index: number, colX: number, colW: number): { ops: ThreadOp[]; h: number } => {
  const ops: ThreadOp[] = [];
  const lh = K.lh;
  if (it.kind === "user") {
    const maxW = colW * K.bubbleMax;
    const lines = wrap(it.text, maxW - 32, bodyStyle);
    const textW = Math.max(...lines.map((l) => l.width));
    const w = lines.length > 1 ? maxW : Math.min(maxW, Math.ceil(textW) + 32);
    const h = 20.5 + lines.length * lh;
    const x = colX + colW - w;
    ops.push({ op: "bubble", item: index, x, y: 0, w, h });
    lines.forEach((l, i) =>
      ops.push({ op: "line", item: index, x: x + 16, y: 11 + i * lh, pieces: l.pieces, tone: "bubble" }),
    );
    return { ops, h };
  }
  if (it.kind === "tool") {
    ops.push({ op: "tool", item: index, x: colX, y: 0, text: it.text, icon: it.icon });
    return { ops, h: lh };
  }
  if (it.kind === "thinking") {
    ops.push({ op: "thinking", item: index, x: colX, y: 0, label: it.label });
    return { ops, h: lh };
  }
  let budget = it.words ?? Number.POSITIVE_INFINITY;
  let y = 0;
  let first = true;
  for (const b of it.blocks) {
    if (budget <= 0) break;
    if (!first) y += blockGap(b.type);
    first = false;
    if (b.type === "paragraph") {
      const all = wrap(b.text, colW, bodyStyle);
      const lines = takePieces(all, budget);
      budget -= countPieces(b.text);
      lines.forEach((l, i) =>
        ops.push({ op: "line", item: index, x: colX, y: y + i * lh, pieces: l.pieces, tone: "body" }),
      );
      y += lines.length * lh;
    } else if (b.type === "bullets") {
      for (const text of b.items) {
        if (budget <= 0) break;
        const all = wrap(text, colW - 28, bodyStyle);
        const lines = takePieces(all, budget);
        budget -= countPieces(text);
        ops.push({ op: "dot", item: index, x: colX + 13.5, y: y + lh / 2 });
        lines.forEach((l, i) =>
          ops.push({ op: "line", item: index, x: colX + 28, y: y + i * lh, pieces: l.pieces, tone: "body" }),
        );
        y += lines.length * lh;
      }
    } else {
      const chips: { x: number; label: string; w: number }[] = [];
      let x = colX + 2.5;
      for (const label of b.items) {
        if (budget <= 0) break;
        budget -= countPieces(label);
        const w = 17 + measure(label, K.body);
        chips.push({ x, label, w });
        x += w + 15;
      }
      ops.push({ op: "links", item: index, x: colX, y, chips });
      y += lh;
    }
  }
  if (it.meta && it.showMeta && it.words === null) {
    y += 7.25;
    ops.push({ op: "meta", item: index, x: colX, y, time: it.meta });
    y += lh;
  }
  return { ops, h: y };
};

const shift = (op: ThreadOp, dy: number): ThreadOp => ({ ...op, y: op.y + dy });

/** Height the thread content needs, used to bottom-anchor it and to smooth auto-scroll. */
export const threadHeight = (items: LiveItem[], colW: number) => {
  let y = 0;
  items.forEach((it, i) => {
    y += itemGap(items[i - 1], it) + layoutItem(it, i, 0, colW).h;
  });
  return y;
};

/**
 * The whole layout at one resolved state. `scrollHeight` lets the renderer pass a smoothed content
 * height (auto-scroll easing); by default the content's own height is used.
 */
export const layoutCodex = (p: CodexAppConfig, st: CodexState, scrollHeight?: number): CodexLayout => {
  const w = p.width;
  const h = p.height;
  const boxes: Record<string, Box> = {};
  boxes.window = [0, 0, w, h];
  boxes.sidebar = [0, 0, K.sidebarW, h];

  // Sidebar.
  const rows: SidebarRow[] = [];
  boxes.trafficLights = [15.75, 15.75, 60, 14];
  boxes.toggleSidebar = [96, 15, 16, 16];
  boxes.appMenu = [8, 57, measure(p.appName, 19, 600) + 30, 24];
  boxes.filter = [223.5, 61, 16, 16];
  boxes.search = [259.5, 61, 16, 16];
  const lastNav = p.nav.length - 1;
  p.nav.forEach((n, i) => {
    const y = 115 + K.rowPitch * i - (p.navDividerAfter !== null && i >= p.navDividerAfter ? 4 : 0);
    rows.push({
      key: `nav.${n.label}`,
      kind: "nav",
      label: n.label,
      icon: n.icon,
      labelX: 40,
      y,
      status: "idle",
      selected: false,
      open: false,
      age: 1e6,
    });
  });
  let y = 115 + K.rowPitch * lastNav - (p.navDividerAfter !== null && lastNav >= p.navDividerAfter ? 4 : 0);
  const section = (label: string) => {
    y += 45.5;
    rows.push({
      key: `section.${label}`,
      kind: "header",
      label,
      icon: null,
      labelX: 16,
      y,
      status: "idle",
      selected: false,
      open: false,
      age: 1e6,
    });
    y += 34 - K.rowPitch;
  };
  if (st.pinned.length > 0) {
    section("Pinned");
    for (const c of st.pinned) {
      y += K.rowPitch;
      rows.push({
        key: `sidebar.${c.title}`,
        kind: "chat",
        label: c.title,
        icon: null,
        labelX: 16,
        y,
        status: c.status,
        selected: st.selected === c.title,
        open: false,
        age: c.age,
      });
    }
    y += 0.5;
  }
  if (st.projects.length > 0) {
    section("Projects");
    for (const pr of st.projects) {
      y += K.rowPitch;
      rows.push({
        key: `sidebar.${pr.name}`,
        kind: "project",
        label: pr.name,
        icon: pr.open ? "folderOpen" : "folder",
        labelX: 40,
        y,
        status: "idle",
        selected: st.selected === pr.name,
        open: pr.open,
        age: 1e6,
      });
      if (!pr.open) continue;
      for (const c of pr.chats) {
        y += K.rowPitch;
        rows.push({
          key: `sidebar.${c.title}`,
          kind: "chat",
          label: c.title,
          icon: null,
          labelX: 40,
          y,
          status: c.status,
          selected: st.selected === c.title,
          open: false,
          age: c.age,
        });
      }
    }
  }
  const footerY = h - 23;
  for (const r of rows) {
    if (r.kind === "header") continue;
    const box: Box = [8, r.y - 15, 273.5, 30];
    boxes[r.key] = box;
    if (r.kind === "nav") {
      boxes[`sidebar.${r.label}`] = boxes[`sidebar.${r.label}`] ?? box;
      if (r.icon === "compose") boxes.newChat = box;
    }
  }
  boxes.footer = [8, footerY - 15, 273.5, 30];
  boxes.usage = [244, footerY - 12, 24, 24];

  // Main panel.
  const mainX = K.sidebarW;
  const mainW = w - mainX;
  const colW = Math.min(K.colW, mainW - 48);
  const colX = mainX + (mainW - colW) / 2;
  boxes.main = [mainX, 0, mainW, h];
  boxes.titleBar = [mainX, 0, mainW, K.titleH];
  boxes.panel = [w - 24 - 14, 9, 28, 28];
  if (st.mode === "thread") {
    boxes.title = [mainX + 15, 12, measure(st.title, 13, 500) + 24, 22];
    boxes.share = [w - 94.5 - 14, 9, 28, 28];
    boxes.list = [w - 60.5 - 14, 9, 28, 28];
  }

  // Composer.
  const placeholderEmpty = st.composerText.length === 0;
  const composerLines = placeholderEmpty ? [] : wrap(st.composerText, colW - 25, bodyStyle);
  const extra = Math.max(0, Math.min(5, composerLines.length) - 1) * K.lh;
  const cH = K.composerH + extra;
  const cY = h - K.composerGap - cH;
  const composer = { x: colX, y: cY, w: colW, h: cH, lines: composerLines };
  boxes.composer = [colX, cY, colW, cH];
  boxes.composerInput = [colX + 12.5, cY + 12.5, colW - 25, 23 + extra];
  const rowY = cY + cH - 22;
  boxes.plus = [colX + 22 - 12, rowY - 12, 24, 24];
  boxes.send = [colX + colW - 22 - 14, rowY - 14, 28, 28];
  boxes.mic = [colX + colW - 58 - 12, rowY - 12, 24, 24];
  const modelW = measure(`${p.model} ${p.effort}`, 13);
  boxes.modelPicker = [colX + colW - 90 - modelW - 6, rowY - 12, modelW + 12, 24];
  const accessText = st.mode === "empty" ? p.branchLabel : p.accessLabel;
  boxes.access = [colX + 43.5 - 4, rowY - 12, measure(accessText, 13) + 8, 24];

  // Empty state.
  const tabTop = cY - 40;
  const gc = tabTop / 2 + 14.25;
  const empty = { logoY: gc - 35.75, headlineY: gc + 35.75, suggestionY: tabTop - 36 };
  if (st.mode === "empty") {
    const head = p.headline.replace("{workspace}", p.workspace);
    const hw = measure(head, 28);
    boxes.headline = [mainX + mainW / 2 - hw / 2, empty.headlineY - 17, hw, 34];
    boxes.logo = [mainX + mainW / 2 - 24, empty.logoY - 24, 48, 48];
    if (p.suggestion) boxes.suggestion = [colX + 28, empty.suggestionY - 12, measure(p.suggestion, K.body) + 30, 24];
    boxes.environment = [colX + 13, tabTop, colW - 26, 40];
  }

  // Thread.
  const ops: ThreadOp[] = [];
  let railTicks: number[] = [];
  let overflow = 0;
  if (st.mode === "thread") {
    const placed: { ops: ThreadOp[]; top: number; h: number }[] = [];
    let ty = 0;
    st.items.forEach((it, i) => {
      ty += itemGap(st.items[i - 1], it);
      const r = layoutItem(it, i, colX, colW);
      placed.push({ ops: r.ops, top: ty, h: r.h });
      ty += r.h;
    });
    const contentH = scrollHeight ?? ty;
    const bottom = cY - K.threadBottomGap;
    const top = Math.min(K.threadTopPad, bottom - contentH);
    overflow = Math.max(0, K.threadTopPad - top);
    placed.forEach((pl, i) => {
      for (const op of pl.ops) ops.push(shift(op, top + pl.top));
      boxes[`message.${i}`] = [colX, top + pl.top, colW, pl.h];
      if (st.items[i].kind === "user") {
        const b = pl.ops.find((o) => o.op === "bubble");
        if (b && b.op === "bubble") boxes[`message.${i}`] = [b.x, top + pl.top, b.w, b.h];
      }
    });
    if (placed.length > 0) boxes["message.last"] = boxes[`message.${placed.length - 1}`];
    // The minimap rail: one tick every 10 px down to just above the composer.
    const railBottom = cY - 17.5;
    const railTop = Math.max(138.5, top + 10);
    for (let t = railBottom; t >= railTop; t -= 10) railTicks.unshift(t);
    railTicks = railTicks.slice(-80);
  }

  return {
    w,
    h,
    rows,
    footerY,
    mainX,
    mainW,
    colX,
    composer,
    tabTop,
    empty,
    ops,
    items: st.items,
    railTicks,
    overflow,
    boxes,
  };
};

export const monoWidth = (t: string, size = 13) => measure(t, size, 400, MONO);
