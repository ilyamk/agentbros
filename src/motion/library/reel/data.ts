import type { LibraryItem } from "../types";

/**
 * Reel FX family G: Lists and data with real sources: glass graph and bento, select-resize, countdown flip, wave trim, stat odometer.
 * Block files live in ./data/; register each block here with `defineItem`, never in a category index. Import only
 * block files and shared helpers, never a category `index.ts` (it imports this file) or three.js.
 */
export const items: LibraryItem[] = [];
