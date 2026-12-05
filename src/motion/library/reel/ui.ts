import type { LibraryItem } from "../types";

/**
 * Reel FX family F: Pixel-faithful interface replicas from dated reference screenshots: comment, follow tap, messages, toggles, widgets, check pills, tier list.
 * Block files live in ./ui/; register each block here with `defineItem`, never in a category index. Import only
 * block files and shared helpers, never a category `index.ts` (it imports this file) or three.js.
 */
export const items: LibraryItem[] = [];
