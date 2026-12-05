import type { LibraryItem } from "../types";

/**
 * Reel FX family D: Light and grade: spotlight, mood grades, before/after grade swipe, film timeline, dot reveal.
 * Block files live in ./light/; register each block here with `defineItem`, never in a category index. Import only
 * block files and shared helpers, never a category `index.ts` (it imports this file) or three.js.
 */
export const items: LibraryItem[] = [];
