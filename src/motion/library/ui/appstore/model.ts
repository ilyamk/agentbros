/**
 * Pure state and geometry of the `app-store` replica (Mac App Store, macOS 26, dark): a product page measured on the
 * 1x window capture dated 2026-12-19 (window 1180 x 724 pt). Drawing (AppStore.tsx) and `appStoreLayout` read these.
 */
import type { Box } from "../macos/kit";
import type { MacLocale } from "../macos/locale";
import { face, measure } from "../macos/text";
import { APP_STORE_LABELS as T } from "./labels";

export const A = {
  windowW: 1180,
  windowH: 724,
  sidebarW: 220,
  search: [10, 59, 200, 29] as Box,
  tabs: { firstCy: 125, pitch: 38, pill: [10, 200, 38] as const, iconCx: 29, textX: 48 },
  account: { cx: 36, cy: 688, d: 36, textX: 62 },
  back: { cx: 246, cy: 26, d: 36 },
  share: { cx: 1153, cy: 26, d: 36 },
  content: { left: 260, right: 1140 },
  icon: [270, 72, 94, 94] as Box,
  nameX: 406,
  nameCy: 77,
  categoryCy: 104,
  offer: { x: 405, y: 145, h: 30, minW: 69, padX: 17 },
  dividers: [200, 291, 437],
  badges: { headCy: 222, valueCy: 245, captionCy: 269 },
  whatsNewCy: 334,
  notesCy: 370,
  previewCy: 461,
  shots: { top: 490, w: 430, gap: 20 },
} as const;

export const TABS = ["discover", "arcade", "create", "work", "play", "develop", "categories", "updates"] as const;
export type Tab = (typeof TABS)[number];

export type Offer = "get" | "waiting" | "progress" | "open";

export type AppStoreEvent =
  | { type: "get"; at: number; wait?: number; duration?: number }
  | { type: "progress"; at: number; to: number; duration?: number }
  | { type: "installed"; at: number }
  | { type: "hover"; at: number; target: string | null }
  | { type: "press"; at: number; target: string };

export type AppStoreInput = { offer: Offer; progress: number; hover?: string; script: AppStoreEvent[] };
export type AppStoreState = {
  offer: Offer;
  progress: number;
  /** Frames since the ring started waiting (spins the indeterminate arc). */
  spin: number;
  hover?: string;
  pressed?: string;
  pressT: number;
};

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/**
 * The offer button over time. `get` at `at`: the button turns into the waiting ring for `wait` frames (default 18),
 * then the ring fills over `duration` frames (default 75) and the button reads Open. `progress` moves the ring to `to`
 * (0..1) for a scripted, uneven download; `installed` jumps to Open.
 */
export const resolveAppStore = (input: AppStoreInput, frame: number): AppStoreState => {
  const events = [...input.script].sort((a, b) => a.at - b.at);
  let offer: Offer = input.offer;
  let progress = input.progress;
  let spin = frame; // a page that starts waiting spins from frame 0
  let hover = input.hover;
  let pressed: string | undefined;
  let pressAt = -1e9;
  for (const e of events) {
    if (e.at > frame) break;
    switch (e.type) {
      case "get": {
        // a click on Open (the app is installed) opens it; the page stays as it is
        if (offer === "open") break;
        const wait = e.wait ?? 18;
        const d = e.duration ?? 75;
        const t = frame - e.at;
        if (t < wait) {
          offer = "waiting";
          spin = t;
          progress = 0;
        } else if (t < wait + d) {
          offer = "progress";
          progress = ease(clamp01((t - wait) / d));
        } else {
          offer = "open";
          progress = 1;
        }
        break;
      }
      case "progress": {
        const from = progress;
        const t = clamp01((frame - e.at) / Math.max(1, e.duration ?? 20));
        offer = "progress";
        progress = from + (e.to - from) * ease(t);
        if (progress >= 1 && t >= 1) offer = "open";
        break;
      }
      case "installed":
        offer = "open";
        progress = 1;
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
  return {
    offer,
    progress,
    spin,
    hover,
    pressed,
    pressT: pressed ? Math.max(0, 1 - Math.abs(frame - pressAt - 2) / 5) : 0,
  };
};

/** The offer capsule's box: its width follows the word (Get, Open, Загрузить, Открыть); the ring is 30 pt round. */
export const offerBox = (offer: Offer, locale: MacLocale): Box => {
  const o = A.offer;
  if (offer === "waiting" || offer === "progress") return [o.x, o.y, o.h, o.h];
  const word = offer === "open" ? T.open[locale] : T.get[locale];
  const w = Math.max(o.minW, Math.ceil(measure(word, face(15, 600)) + 2 * o.padX));
  return [o.x, o.y, w, o.h];
};

export const tabCy = (i: number) => A.tabs.firstCy + i * A.tabs.pitch;

/** Badge column centres: six columns across the content, as the reference spaces them. */
export const badgeCx = (i: number, n: number, left: number = A.content.left, right: number = A.content.right) =>
  left + ((right - left) / n) * (i + 0.5);
