import type { TakeoutLabels, Product } from "./labels";

/** Geometry measured on the live page at 1440 px wide (2026-12-25); all numbers are CSS pixels. */
export const TK = { header: 120, pinned: 64, cardX: 391, cardW: 658, rowX: 431, rowW: 578 } as const;

export type TakeoutEvent =
  | { type: "deselect"; at: number }
  | { type: "toggle"; at: number; product: string }
  | { type: "next"; at: number }
  | { type: "openSize"; at: number }
  | { type: "pickSize"; at: number; index: number }
  | { type: "scroll"; at: number; to: number | string; duration?: number }
  | { type: "hover"; at: number; target: string | null }
  | { type: "press"; at: number; target: string };

export type TakeoutState = {
  step: 1 | 2;
  checked: Set<string>;
  count: number;
  size: number;
  sizeOpen: boolean;
  scroll: number;
  hover: string | null;
  pressed: string | null;
};

export type RowBox = { row: Product; border: number; title: number; note: number; chips: number; end: number };

/** The document's fixed points for a language, in page coordinates (scroll 0). */
export const takeoutDoc = (t: TakeoutLabels) => {
  const card = 343 - (4 - t.intro.length) * 28;
  let title = card + 176;
  const rows: RowBox[] = t.rows.map((row) => {
    const body = title + Math.max(54, 20 + 20 * row.lines.length);
    const note = body + 16;
    const chips = row.note ? note + 68 + 28 : body + 12;
    const box = { row, border: title - 21, title, note, chips, end: chips + 32 };
    title = box.end + 41;
    return box;
  });
  const footer = rows[rows.length - 1]!.end + 24;
  const list = { footer, cardEnd: footer + 65, step2: footer + 78, links: footer + 233, height: footer + 281 };
  const top = card + 77;
  const link = top + 189.6;
  const frequency = link + 36.8 + 20 * t.linkNote.length;
  const type = frequency + 251.2;
  const options = {
    top,
    transfer: top + 124,
    select: top + 141.6,
    link: top + 202.4,
    frequency,
    radios: t.options.map((_, i) => frequency + 37.2 + 68 * i),
    type,
    typeSelect: type + 53.6,
    zipNote: type + 114.4,
    sizeLabel: type + 158.4,
    sizeSelect: type + 176,
    sizeNote: type + 236.8,
    footer: type + 296.8,
    cardEnd: type + 361.8,
    progress: type + 374.8,
    links: type + 465,
    height: type + 513,
  };
  return { card, rows, list, options };
};

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

export const scrollTarget = (t: TakeoutLabels, step: 1 | 2, viewport: number, to: number | string): number => {
  const doc = takeoutDoc(t);
  const max = Math.max(0, (step === 1 ? doc.list.height : doc.options.height) - viewport);
  if (typeof to === "number") return Math.min(max, Math.max(0, to));
  if (to === "end") return max;
  const row = doc.rows.find((r) => r.row.id === to);
  if (!row) throw new Error(`GoogleTakeout: no row "${to}" to scroll to`);
  // As in the reference: Mail's title sits 456 px from the top of the page.
  return Math.min(max, Math.max(0, row.title - 456.5));
};

export const resolveTakeout = (
  t: TakeoutLabels,
  script: readonly TakeoutEvent[],
  frame: number,
  viewport: number,
): TakeoutState => {
  const s: TakeoutState = {
    step: 1,
    checked: new Set(t.rows.filter((r) => !r.off).map((r) => r.id)),
    count: t.initial,
    size: 1,
    sizeOpen: false,
    scroll: 0,
    hover: null,
    pressed: null,
  };
  for (const e of [...script].sort((a, b) => a.at - b.at)) {
    if (e.at > frame) break;
    if (e.type === "deselect") {
      const all = s.count === 0;
      s.checked = new Set(all ? t.rows.map((r) => r.id) : []);
      s.count = all ? t.total : 0;
    } else if (e.type === "toggle") {
      if (s.checked.has(e.product)) {
        s.checked.delete(e.product);
        s.count -= 1;
      } else {
        s.checked.add(e.product);
        s.count += 1;
      }
    } else if (e.type === "next") {
      s.step = 2;
      s.scroll = takeoutDoc(t).card - 121;
    } else if (e.type === "openSize") s.sizeOpen = !s.sizeOpen;
    else if (e.type === "pickSize") {
      s.size = e.index;
      s.sizeOpen = false;
    } else if (e.type === "scroll") {
      const to = scrollTarget(t, s.step, viewport, e.to);
      const k = Math.min(1, (frame - e.at) / Math.max(1, e.duration ?? 24));
      s.scroll += (to - s.scroll) * ease(k);
    } else if (e.type === "hover") s.hover = e.target;
    else if (e.type === "press" && frame - e.at < 6) s.pressed = e.target;
  }
  return s;
};
