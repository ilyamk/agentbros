import type { LibraryItem } from "../types";

/**
 * Reel FX family A: Camera moves on the subject: face-locked brackets, shoulder zoom, headline box, rabbit hole, dutch tilt.
 * Block files live in ./camera/; register each block here with `defineItem`, never in a category index. Import only
 * block files and shared helpers, never a category `index.ts` (it imports this file) or three.js.
 */
export const items: LibraryItem[] = [];
