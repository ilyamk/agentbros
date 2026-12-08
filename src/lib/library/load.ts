import { registerHooks } from "node:module";
import type { LibraryItem, LibraryStyle } from "../../motion/library/types";

let hooked = false;

/**
 * Loads the motion library registry in Node. Scripts run as CommonJS, but some render packages
 * (such as `@remotion/media`) export only an ESM entry; resolve those through the `import` condition.
 * Import lazily, after argument parsing: the component graph takes several seconds to load.
 */
function hookResolve() {
  if (!hooked) {
    registerHooks({
      resolve(specifier, context, next) {
        try {
          return next(specifier, context);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ERR_PACKAGE_PATH_NOT_EXPORTED") throw error;
          return next(specifier, { ...context, conditions: ["import", ...(context.conditions ?? [])] });
        }
      },
    });
    hooked = true;
  }
}

export async function loadLibrary(): Promise<{ items: LibraryItem[]; styles: LibraryStyle[] }> {
  hookResolve();
  const registry = await import("../../motion/library/registry");
  return { items: registry.libraryItems, styles: registry.libraryStyles };
}

/** Loads only the blocks a timeline may place over footage (src/motion/library/overlay-registry.ts). */
export async function loadOverlayRegistry(): Promise<readonly LibraryItem[]> {
  hookResolve();
  return (await import("../../motion/library/overlay-registry")).overlayBlocks;
}
