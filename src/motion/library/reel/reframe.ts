import type { LibraryItem } from "../types";

/**
 * Reel FX family E: Reframing the picture: split headline, card drop, b-roll split, reel frame, profile grid, cover star, halftone paper.
 * Block files live in ./reframe/; register each block here with `defineItem`, never in a category index. Import only
 * block files and shared helpers, never a category `index.ts` (it imports this file) or three.js.
 */
export const items: LibraryItem[] = [];
