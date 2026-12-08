import { items as camera } from "./camera";
import { items as behindwords } from "./behind-words";
import { items as behindarrays } from "./behind-arrays";
import { items as light } from "./light";
import { items as reframe } from "./reframe";
import { items as ui } from "./ui";
import { items as data } from "./data";
import { items as accents } from "./accents";
import type { LibraryCategory, LibraryItem } from "../types";

/**
 * Every Reel FX family's blocks (docs/reel-fx.md). Each family registers its blocks in its own file, so families are
 * built in parallel without touching shared indexes; each category index adds the reel blocks of its category.
 */
export const reelItems: readonly LibraryItem[] = [
  camera,
  behindwords,
  behindarrays,
  light,
  reframe,
  ui,
  data,
  accents,
].flat();

export const reelItemsIn = (category: LibraryCategory): LibraryItem[] =>
  reelItems.filter((item) => item.category === category);
