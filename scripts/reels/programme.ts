import { CUT_PRESENTATIONS, isCutPresentation, cutSplit } from "../../src/lib/fx/cut-transitions";
import { isDrawingHalf, showcasePartner, type ShowcaseBlock } from "../../src/lib/fx/showcase";
import type { LibraryItem } from "../../src/motion/library/types";
import type { TimelineOverlay } from "../../src/types/timeline";
import { directions, frames } from "./direction";
export type Shot = { id: string; family: string; title: string; poster: number; overlays: TimelineOverlay[] };
const at = (num: number) => ({ num, den: 1 });
const beats: Record<string, [number, number]> = {
  "type-lower-third": [0, 44],
  "hook-text": [2, 46],
  "end-card-loop": [71, 111],
  "acc-marker-pass": [88, 108],
  "acc-uninstall": [36, 39],
  "cam-punch": [32, 45],
  "cam-slow-push": [0, 119],
  "camera-shake": [35, 38],
  "cam-rabbit-hole": [24, 39],
  "cam-dutch-tilt": [30, 45],
  "cam-locked-on": [24, 53],
  "fx-dot-reveal": [29, 42],
  "data-countdown-flip": [0, 45],
  "ui-check-list": [12, 64],
  "behind-orbit": [6, 66],
  "behind-crayon-write": [10, 60],
  "behind-noise-wall": [12, 65],
  "behind-carousel": [8, 76],
  "behind-the-bill": [8, 72],
  "acc-focus-lock": [19, 48],
  "acc-tear-ticket": [19, 51],
  "data-select-resize": [16, 68],
};
export function cutWindow(block: string) {
  if (!isCutPresentation(block)) throw Error(block);
  const frames = CUT_PRESENTATIONS[block].defaultFrames;
  return { frames, from: 37 - cutSplit(block, frames).lead };
}

export function programme(items: readonly LibraryItem[]): Shot[] {
  const blocks = items
    .filter((i) => i.overlay)
    .map((i) => ({ id: i.id, title: i.title, description: i.description, overlay: i.overlay! })) as ShowcaseBlock[];
  function layer(id: string, start: number): TimelineOverlay {
    const item = items.find((i) => i.id === id)!;
    const props = { ...directions[id], ...("ground" in item.defaultProps ? { ground: "transparent" } : {}) };
    const parsed = item.schema.parse({ ...item.defaultProps, ...props });
    const length = item.durationForProps?.(parsed) ?? item.durationInFrames;
    return {
      id,
      block: id,
      props,
      start: at(start),
      end: at(Math.min(frames, start + length)),
      layer: item.overlay!.layers[0]!,
    };
  }
  const cuts = Object.keys(CUT_PRESENTATIONS).map((id) => ({
    id,
    family: "cut",
    title: id.replaceAll("-", " "),
    poster: id === "crystal-gate" ? 32 : 37,
    overlays: [],
  }));
  const captions = items
    .filter((i) => i.category === "captions")
    .map((i) => ({
      id: i.id,
      title: i.title,
      family: "caption",
      poster: i.id === "caption-typewriter" ? 65 : 53,
      overlays: [],
    }));
  const singles = blocks
    .filter((b) => !isDrawingHalf(b, blocks))
    .map((b) => {
      const pair = showcasePartner(b, blocks);
      const [start, poster] = beats[b.id] ?? [14, 58];
      const overlays = [layer(b.id, start)];
      if (pair) overlays.push(layer(pair.id, start));
      return { id: b.id, title: b.title, family: b.overlay.family!, poster, overlays };
    });
  const chart = singles.find((s) => s.id === "data-glass-graph")!;
  for (const variant of ["bars", "bento"]) {
    const layer = chart.overlays[0]!;
    const props =
      variant === "bars"
        ? { kind: "bars" }
        : {
            variant,
            tiles: [
              { label: "Clip", value: "4.4 s" },
              { label: "Frames", value: "132" },
              { label: "Rate", value: "30 fps" },
            ],
          };
    singles.push({
      ...chart,
      id: "data-glass-" + variant,
      title: variant === "bars" ? "Speech levels" : "Clip metadata",
      overlays: [{ ...layer, props: { ...layer.props, ...props } }],
    });
  }
  const order = [
    "accents",
    "caption",
    "camera",
    "cut",
    "behind-words",
    "behind-arrays",
    "reframe",
    "light",
    "ui",
    "data",
  ];
  return [...singles, ...captions, ...cuts].sort((a, b) => order.indexOf(a.family) - order.indexOf(b.family));
}
