/**
 * Pure state and geometry of the Claude Code replica: `resolveFrame` applies the script up to a
 * frame, `layoutFrame` places every element in window CSS px. The component draws only from
 * these numbers, so `claudeCodeAppLayout` boxes match the picture by construction.
 *
 * Geometry measured from the 2026-12-14 reference (retina 2x, window 1166 x 786 pt).
 */
import { rowSchema, type ClaudeCodeAppResolved, type NavItem, type SidebarRow, type TranscriptItem } from "./schema";

export const FPS = 30;

export const FONT_SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif';
export const FONT_MONO = '"SF Mono", ui-monospace, Menlo, monospace';

export const C = {
  sidebar: "#252627",
  main: "#191919",
  divider: "#3a3b3c",
  headerLine: "#353535",
  text: "#efefef",
  textSidebar: "#f0f0f0",
  muted: "#a1a1a2",
  grey: "#9c9c9c",
  selected: "#454647",
  segment: "#303132",
  segmentActive: "#595a5b",
  badge: "#38393a",
  cardBorder: "#262626",
  composer: "#303030",
  composerBorder: "#414141",
  send: "#b96747",
  green: "#6bd45f",
  red: "#e69592",
  orange: "#cc7c5e",
  wave: "#845442",
  purple: "#b297f8",
  blue: "#407bd9",
  avatar: "#745fe0",
  code: "#2a2a2a",
  bubble: "#2f2f2f",
};

/** Type sizes and line heights (px). */
export const T = {
  body: 15,
  bodyLH: 21.5,
  code: 13.5,
  sidebar: 14.2,
  small: 12.5,
  title: 14.1,
  titleWeight: 400,
  footer: 13,
  task: 14,
  badge: 12,
  taskLH: 28,
};

export const G = {
  radius: 14,
  sidebarW: 253,
  headerH: 44,
  contentW: 736,
  composerW: 768,
  composerH: 44,
  /** Composer top = height - composerFromBottom. */
  composerFromBottom: 84,
  /** Last transcript item's bottom = composer top - bottomGap. */
  bottomGap: 51,
  textMaxW: 650,
  rowPitch: 34,
  rowH: 32,
  rowX: 12,
  rowW: 229,
  /** Sidebar footer divider = height - footerFromBottom. */
  footerFromBottom: 45,
};

// ---------- text measuring ----------

let ctx: CanvasRenderingContext2D | null | undefined;
const cache = new Map<string, number>();

export function measure(text: string, size: number, mono = false, weight = 400): number {
  const key = `${mono ? "m" : "s"}${size}${weight}|${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  if (ctx === undefined) {
    ctx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  }
  let w: number;
  if (ctx) {
    ctx.font = `${weight} ${size}px ${mono ? FONT_MONO : FONT_SANS}`;
    w = ctx.measureText(text).width;
  } else {
    w = text.length * size * (mono ? 0.6 : 0.52);
  }
  cache.set(key, w);
  return w;
}

// ---------- rich text wrapping ----------

export type Run = { text: string; code: boolean };
export type PlacedWord = { runs: Run[]; x: number; w: number; index: number };
export type Line = { words: PlacedWord[]; width: number };

const CODE_PAD = 4;

function runWidth(r: Run): number {
  return r.code ? measure(r.text, T.code, true) + CODE_PAD * 2 : measure(r.text, T.body);
}

/** Splits text into words of runs; `backticks` mark inline code. Newlines force a line break. */
export function parseRich(text: string): { words: Run[][]; breaks: Set<number> } {
  const words: Run[][] = [];
  const breaks = new Set<number>();
  let code = false;
  let cur: Run[] = [];
  let buf = "";
  const flushRun = () => {
    if (buf) cur.push({ text: buf, code });
    buf = "";
  };
  const flushWord = () => {
    flushRun();
    if (cur.length) words.push(cur);
    cur = [];
  };
  for (const ch of text) {
    if (ch === "`") {
      flushRun();
      code = !code;
    } else if (ch === "\n") {
      flushWord();
      breaks.add(words.length);
    } else if (ch === " " && !code) {
      flushWord();
    } else {
      buf += ch;
    }
  }
  flushWord();
  return { words, breaks };
}

export function wrapRich(text: string, maxW: number): Line[] {
  const { words, breaks } = parseRich(text);
  const space = measure(" ", T.body);
  const lines: Line[] = [];
  let line: Line = { words: [], width: 0 };
  words.forEach((runs, index) => {
    const w = runs.reduce((s, r) => s + runWidth(r), 0);
    const forced = breaks.has(index) && line.words.length > 0;
    const x = line.words.length ? line.width + space : 0;
    if (forced || (line.words.length && x + w > maxW)) {
      lines.push(line);
      line = { words: [], width: 0 };
    }
    const nx = line.words.length ? line.width + space : 0;
    line.words.push({ runs, x: nx, w, index });
    line.width = nx + w;
  });
  if (line.words.length) lines.push(line);
  return lines;
}

export function wordCount(text: string): number {
  return parseRich(text).words.length;
}

// ---------- script resolution ----------

export type Status = "pending" | "in_progress" | "completed";

export type LiveItem = TranscriptItem & {
  /** Frame the item appeared; -Infinity for items present from the start. */
  appearAt: number;
  /** For streamed text: frame of each word, so lines and words can be revealed. */
  wordFrames?: number[];
  /** For task lists: frame each task last changed status. */
  changedAt?: number[];
  /** Original transcript index (stable key). */
  key: string;
};

export type Resolved = {
  title: string;
  items: LiveItem[];
  composerText: string;
  caret: boolean;
  /** Frame the send button was last pressed. */
  sentAt: number;
  /** Frame the last typing run finishes; the caret stays solid before it. */
  typingUntil: number;
  running: Map<string, boolean>;
  /** A `new` event opened the current session: the rows given in the props are no longer selected. */
  fresh: boolean;
  /** Rows of the sessions `new` opened that have a message, newest first. */
  sessions: SidebarRow[];
};

const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
export const easeOut = ease;

/** A session's name until it is given one: its first message's first line, cut at a word. */
function sessionName(message: string): string {
  const line = message.trim().split("\n")[0].replaceAll("`", "");
  if (line.length <= 48) return line;
  return `${line.slice(0, 48).replace(/\s+\S*$/, "")}…`;
}

export function resolveFrame(p: ClaudeCodeAppResolved, frame: number): Resolved {
  const items: LiveItem[] = p.transcript.map((it, i) => ({
    ...structuredClone(it),
    appearAt: -Infinity,
    key: `t${i}`,
    changedAt: it.type === "tasks" ? it.items.map(() => -Infinity) : undefined,
  }));
  let composerText = p.composer.text;
  let caret = p.composer.caret;
  let title = p.title;
  let sentAt = -Infinity;
  let typingUntil = -Infinity;
  const running = new Map<string, boolean>();
  // The session `new` opened last; its sidebar row appears with its first user message.
  let session: { title?: string; row?: SidebarRow } | null = null;
  let sessions: SidebarRow[] = [];
  const firstMessage = (text: string) => {
    if (!session || session.row) return;
    title = session.title ?? sessionName(text);
    session.row = rowSchema.parse({ label: title, selected: true });
    sessions = [session.row, ...sessions];
  };
  const ordered = p.script.map((e, i) => ({ e, i })).sort((a, b) => a.e.at - b.e.at || a.i - b.i);
  for (const { e, i } of ordered) {
    if (e.at > frame) break;
    const dt = frame - e.at;
    switch (e.type) {
      case "type": {
        const n = Math.min(e.text.length, Math.floor((dt / FPS) * e.charsPerSecond) + 1);
        composerText = Array.from(e.text).slice(0, n).join("");
        caret = true;
        typingUntil = e.at + Math.ceil((e.text.length / e.charsPerSecond) * FPS);
        break;
      }
      case "send": {
        if (composerText.trim()) {
          items.push({ type: "user", text: composerText, appearAt: e.at, key: `s${i}` });
          firstMessage(composerText);
        }
        composerText = "";
        caret = false;
        sentAt = e.at;
        break;
      }
      case "append": {
        const it = structuredClone(e.item) as TranscriptItem;
        items.push({
          ...it,
          appearAt: e.at,
          key: `s${i}`,
          changedAt: it.type === "tasks" ? it.items.map(() => e.at) : undefined,
        });
        if (it.type === "user") firstMessage(it.text);
        break;
      }
      case "stream": {
        const n = wordCount(e.text);
        const wordFrames = Array.from({ length: n }, (_, k) => e.at + (k * FPS) / e.wordsPerSecond);
        items.push({ type: "text", text: e.text, appearAt: e.at, wordFrames, key: `s${i}` });
        break;
      }
      case "task": {
        const lists = items.filter((it) => it.type === "tasks");
        const list = lists[e.list < 0 ? lists.length + e.list : e.list];
        if (list && list.type === "tasks" && list.items[e.index]) {
          list.items[e.index].status = e.status;
          list.changedAt![e.index] = e.at;
        }
        break;
      }
      case "activity": {
        if (e.until === null || frame < e.until) {
          items.push({
            type: "activity",
            label: e.label,
            elapsed: e.elapsed,
            showThumbnail: e.showThumbnail,
            thumbnail: e.thumbnail,
            appearAt: e.at,
            key: `s${i}`,
          });
        }
        break;
      }
      case "running":
        running.set(e.label, e.running);
        break;
      case "title":
        title = e.title;
        if (session) {
          session.title = e.title;
          if (session.row) session.row.label = e.title;
        }
        break;
      case "new":
        items.length = 0;
        sessions = sessions.map((row) => ({ ...row, selected: false }));
        session = { title: e.title };
        title = "";
        composerText = "";
        caret = true;
        sentAt = -Infinity;
        typingUntil = -Infinity;
        break;
    }
  }
  // A live activity row stays at the end of the transcript.
  const acts = items.filter((it) => it.type === "activity");
  const rest = items.filter((it) => it.type !== "activity");
  return {
    title,
    items: [...rest, ...acts],
    composerText,
    caret,
    sentAt,
    typingUntil,
    running,
    fresh: session !== null,
    sessions,
  };
}

// ---------- geometry ----------

export type Box = [number, number, number, number];

export type PlacedItem = {
  item: LiveItem;
  index: number;
  box: Box;
  /** 0..1 entrance progress. */
  enter: number;
  lines?: Line[];
  visibleWords?: number;
  /** Task rows' boxes (window px). */
  tasks?: Box[];
};

export type SidebarPlaced = {
  kind: "nav" | "pinned" | "row" | "header";
  label: string;
  box: Box;
  nav?: NavItem;
  row?: SidebarRow;
};

export type Placed = {
  W: number;
  H: number;
  mainX: number;
  contentX: number;
  composer: Box;
  send: Box;
  items: PlacedItem[];
  sidebar: SidebarPlaced[];
  footerY: number;
  chips: FooterLayout;
};

const USER_PAD_X = 16;
const USER_PAD_Y = 10;
const TASK_PAD_TOP = 14.5;
const TASK_INTRO_GAP = 6.5;
const TASK_PAD_BOTTOM = 11;

function itemHeight(it: LiveItem, frame: number, maxW: number): { h: number; lines?: Line[]; visibleWords?: number } {
  switch (it.type) {
    case "text": {
      const lines = wrapRich(it.text, maxW);
      if (!it.wordFrames) return { h: lines.length * T.bodyLH, lines };
      const visibleWords = it.wordFrames.filter((f) => f <= frame).length;
      // Each line opens over 4 frames once its first word lands.
      let h = 0;
      for (const line of lines) {
        const first = line.words[0]?.index ?? 0;
        const f0 = it.wordFrames[first];
        if (f0 === undefined || f0 > frame) break;
        h += T.bodyLH * ease((frame - f0 + 1) / 4);
      }
      return { h, lines, visibleWords };
    }
    case "user": {
      const lines = wrapRich(it.text, Math.min(maxW, 520) - USER_PAD_X * 2);
      return { h: lines.length * T.bodyLH + USER_PAD_Y * 2, lines };
    }
    case "edited":
    case "new":
      return { h: T.bodyLH };
    case "tasks":
      return { h: TASK_PAD_TOP + T.taskLH + TASK_INTRO_GAP + it.items.length * T.taskLH + TASK_PAD_BOTTOM };
    case "activity":
      return { h: 22 };
  }
}

function gapBefore(it: LiveItem, prev: LiveItem | undefined): number {
  if (!prev) return 0;
  if (it.type === "new") return 27;
  if (prev.type === "new") return 30.5;
  if (it.type === "user" || prev.type === "user") return 24;
  if (it.type === "tasks") return 12.5;
  if (it.type === "activity") return prev.type === "tasks" ? 23 : 14;
  if (it.type === "edited") return 15;
  return 15;
}

/** The sidebar's rows with the sessions `new` opened on top of their folder's group (else of the first group). */
function sessionRows(
  p: ClaudeCodeAppResolved,
  r: Pick<Resolved, "fresh" | "sessions">,
): Pick<ClaudeCodeAppResolved, "pinned" | "groups"> {
  if (!r.fresh) return p;
  const rest = (rows: SidebarRow[]) => rows.map((row) => ({ ...row, selected: false }));
  const groups = p.groups.map((g) => ({ ...g, rows: rest(g.rows) }));
  if (r.sessions.length) {
    const home = groups.find((g) => g.name === p.footer.folder) ?? groups[0];
    if (home) home.rows = [...r.sessions, ...home.rows];
    else groups.push({ name: p.footer.folder, rows: r.sessions });
  }
  return { pinned: rest(p.pinned), groups };
}

export function sidebarRows(p: ClaudeCodeAppResolved, r: Pick<Resolved, "fresh" | "sessions">): SidebarPlaced[] {
  const { pinned, groups } = sessionRows(p, r);
  const out: SidebarPlaced[] = [];
  const box = (cy: number): Box => [G.rowX, cy - G.rowH / 2, G.rowW, G.rowH];
  let cy = 65;
  for (const nav of p.nav) {
    out.push({ kind: "nav", label: nav.label, box: box(cy), nav });
    cy += G.rowPitch;
  }
  cy += 52 - G.rowPitch; // nav to "Pinned"
  out.push({ kind: "header", label: p.pinnedLabel, box: box(cy) });
  for (const row of pinned) {
    cy += G.rowPitch;
    out.push({ kind: "pinned", label: row.label, box: box(cy), row });
  }
  for (const g of groups) {
    cy += 53;
    out.push({ kind: "header", label: g.name, box: box(cy) });
    for (const row of g.rows) {
      cy += G.rowPitch;
      out.push({ kind: "row", label: row.label, box: box(cy), row });
    }
  }
  return out;
}

export function layoutFrame(p: ClaudeCodeAppResolved, r: Resolved, frame: number): Placed {
  const W = p.width;
  const H = p.height;
  const mainX = G.sidebarW + 1;
  const centre = mainX + (W - mainX) / 2;
  const contentX = Math.round(centre - G.contentW / 2);
  const composerTop = H - G.composerFromBottom;
  const composer: Box = [Math.round(centre - G.composerW / 2), composerTop, G.composerW, G.composerH];
  const send: Box = [composer[0] + composer[2] - 36, composerTop + 8.5, 28, 27];

  // Transcript, stacked upward from above the composer.
  const metrics = r.items.map((it) => itemHeight(it, frame, G.textMaxW));
  const placed: PlacedItem[] = [];
  let bottom = composerTop - G.bottomGap;
  for (let i = r.items.length - 1; i >= 0; i--) {
    const it = r.items[i];
    const enter = it.appearAt === -Infinity ? 1 : ease((frame - it.appearAt + 1) / 8);
    const grow = it.type === "text" && it.wordFrames ? 1 : enter;
    const m = metrics[i];
    const h = m.h * grow;
    const top = bottom - h;
    const x = contentX;
    const w =
      it.type === "user"
        ? Math.min(Math.max(...(m.lines ?? []).map((l) => l.width), 0) + USER_PAD_X * 2, 520)
        : G.contentW;
    const bx = it.type === "user" ? contentX + G.contentW - w : x;
    const pi: PlacedItem = {
      item: it,
      index: i,
      box: [bx, top, w, m.h],
      enter,
      lines: m.lines,
      visibleWords: m.visibleWords,
    };
    if (it.type === "tasks") {
      const t0 = top + TASK_PAD_TOP + T.taskLH + TASK_INTRO_GAP;
      pi.tasks = it.items.map((_, k) => [contentX, t0 + k * T.taskLH, G.contentW, T.taskLH]);
    }
    placed.unshift(pi);
    bottom = top - gapBefore(it, r.items[i - 1]) * grow;
  }

  const chips = footerLayout(p, composer);
  return {
    W,
    H,
    mainX,
    contentX,
    composer,
    send,
    items: placed,
    sidebar: sidebarRows(p, r),
    footerY: H - G.footerFromBottom,
    chips,
  };
}

export type Chip = { box: Box; icon: number; textX: number };
export type FooterLayout = {
  cy: number;
  folder: Chip;
  location: Chip;
  branch: Chip;
  model: Box;
  effort: Box;
  usage: Box;
};

/** Chips under the composer: icon centres, text starts and hit boxes (window px). */
export function footerLayout(p: ClaudeCodeAppResolved, composer: Box): FooterLayout {
  const cy = composer[1] + composer[3] + 20.5;
  const box = (x0: number, x1: number): Box => [x0 - 4, cy - 12, x1 - x0 + 8, 24];
  const fIcon = composer[0] + 22;
  const fText = fIcon + 14.5;
  const fEnd = fText + measure(p.footer.folder, T.footer);
  const lIcon = fEnd + 24.25;
  const lText = lIcon + 13.5;
  const lEnd = lText + measure(p.footer.location, T.footer);
  const bIcon = lEnd + 25;
  const bText = bIcon + 14;
  const bEnd = bText + measure(p.footer.branch, T.footer);
  const right = composer[0] + composer[2];
  const usage: Box = [right - 34, cy - 5, 24, 10];
  const effW = measure(p.footer.effort, T.footer);
  const effX = usage[0] - 11.5 - effW;
  const modW = measure(p.footer.model, T.footer);
  const modX = effX - 7.5 - modW;
  return {
    cy,
    folder: { box: box(fIcon - 8, fEnd), icon: fIcon, textX: fText },
    location: { box: box(lIcon - 8, lEnd), icon: lIcon, textX: lText },
    branch: { box: box(bIcon - 7, bEnd), icon: bIcon, textX: bText },
    model: box(modX, modX + modW),
    effort: box(effX, effX + effW),
    usage,
  };
}

export function formatElapsed(sec: number): string {
  const s = Math.floor(sec);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}
