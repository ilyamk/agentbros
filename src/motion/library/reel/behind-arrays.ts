import type { LibraryItem } from "../types";

/**
 * Reel FX family C: Arrays behind the subject: orbit, carousel, fan build, profile wall, phone fan, line-up.
 * Block files live in ./behind-arrays/; register each block here with `defineItem`, never in a category index. Import only
 * block files and shared helpers, never a category `index.ts` (it imports this file) or three.js.
 */
export const items: LibraryItem[] = [];
