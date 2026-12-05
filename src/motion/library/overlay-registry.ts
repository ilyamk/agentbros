import { items as data } from "./data";
import { items as kinetic } from "./kinetic";
import { items as typography } from "./typography";
import { items as ui } from "./ui";
import { items as reelCamera } from "./camera/ReelCamera";
import { reelItems } from "./reel";
import type { LibraryItem } from "./types";

/**
 * Reel FX blocks from other categories (camera, effects, transitions) that declare `overlay`. Import each block's own
 * file, never a category index: the full registry would pull three.js and heavy effects into every timeline render.
 */
const OWN_CATEGORIES = new Set(["typography", "data", "ui", "kinetic"]);
const fxBlocks: LibraryItem[] = [...reelCamera, ...reelItems.filter((item) => !OWN_CATEGORIES.has(item.category))];

/**
 * Every block a timeline may place over footage: the `OVERLAY_CATEGORIES` (src/lib/timeline-ir/overlays.ts) and the
 * Reel FX blocks. tests/overlay-registry.test.ts keeps it equal to the catalogue's overlay-capable items.
 */
export const overlayBlocks: readonly LibraryItem[] = [...typography, ...data, ...ui, ...kinetic, ...fxBlocks];

export function overlayBlock(id: string): LibraryItem | undefined {
  return overlayBlocks.find((item) => item.id === id);
}
