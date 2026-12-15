/**
 * logo:find: a brand's real logo as vector, never drawn by hand. Sources, in the order they are tried:
 *
 * 1. the brand's own press kit, when the user or the brief gives its URL (`--url`): the owner's file and terms;
 * 2. Simple Icons (simpleicons.org): one-colour brand marks, CC0 for the drawing, source and guidelines per icon;
 * 3. SVGL (svgl.app): full-colour brand logos and wordmarks, credited to their owners;
 * 4. Iconify (iconify.design): 200+ icon sets, each with its own licence (logos, devicon, skill-icons…);
 * 5. Wikimedia Commons: SVG files with a licence per file.
 *
 * Every candidate carries its licence and source; the brand itself stays its owner's trademark whatever the licence of
 * the drawing, so a logo is used to name the product, as in its own press material, never altered. A raster is never a
 * candidate (docs/icon-resources.md).
 */

export type LogoSource = "url" | "simpleicons" | "svgl" | "iconify" | "wikimedia";
export const LOGO_SOURCES: readonly Exclude<LogoSource, "url">[] = ["simpleicons", "svgl", "iconify", "wikimedia"];

export type LogoCandidate = {
  source: LogoSource;
  id: string;
  title: string;
  /** Direct URL of the SVG. */
  svg: string;
  /** Licence of the drawing (SPDX where known). */
  licence: string;
  licenceUrl?: string;
  /** The page that documents the file: its source, author or set. */
  page: string;
  author?: string;
  guidelines?: string;
  /** Brand colour, when the source gives one. */
  hex?: string;
  variant?: string;
};

export type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

const UA = { "User-Agent": "agentbros-logo-find/1 (https://github.com/agentbros)" };
export const defaultFetch: Fetcher = (url) => fetch(url, { headers: UA, signal: AbortSignal.timeout(20_000) });

const json = async <T>(fetcher: Fetcher, url: string): Promise<T> => {
  const response = await fetcher(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return JSON.parse(await response.text()) as T;
};

const norm = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "");

/** Simple Icons' slug rule (its own slugs file wins when given). */
export const simpleIconsSlug = (title: string) =>
  title
    .toLowerCase()
    .replace(/\+/g, "plus")
    .replace(/\./g, "dot")
    .replace(/&/g, "and")
    .normalize("NFKD")
    .replace(/[^a-z0-9]/g, "");

type SimpleIcon = {
  title: string;
  slug?: string;
  hex: string;
  source: string;
  guidelines?: string;
  license?: { type: string; url?: string };
  aliases?: { aka?: string[] };
};

export const searchSimpleIcons = async (name: string, fetcher: Fetcher): Promise<LogoCandidate[]> => {
  const icons = await json<SimpleIcon[]>(
    fetcher,
    "https://cdn.jsdelivr.net/npm/simple-icons@latest/data/simple-icons.json",
  );
  const want = norm(name);
  return icons
    .filter((icon) =>
      [icon.title, ...(icon.aliases?.aka ?? [])].some((t) => norm(t) === want || norm(t).startsWith(want)),
    )
    .sort((a, b) => Number(norm(b.title) === want) - Number(norm(a.title) === want))
    .slice(0, 5)
    .map((icon) => {
      const slug = icon.slug ?? simpleIconsSlug(icon.title);
      return {
        source: "simpleicons",
        id: slug,
        title: icon.title,
        svg: `https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/${slug}.svg`,
        licence: icon.license?.type ?? "CC0-1.0",
        licenceUrl: icon.license?.url ?? "https://github.com/simple-icons/simple-icons/blob/develop/LICENSE.md",
        page: icon.source,
        hex: `#${icon.hex}`,
        ...(icon.guidelines ? { guidelines: icon.guidelines } : {}),
        variant: "mono",
      } satisfies LogoCandidate;
    });
};

type SvglEntry = {
  id: number;
  title: string;
  route: string | { light: string; dark: string };
  wordmark?: string | { light: string; dark: string };
  url: string;
  brandUrl?: string;
};

export const searchSvgl = async (name: string, fetcher: Fetcher): Promise<LogoCandidate[]> => {
  const found = await json<SvglEntry[]>(fetcher, `https://api.svgl.app?search=${encodeURIComponent(name)}`);
  return found.slice(0, 5).flatMap((entry) => {
    const variants: [string, string][] = [];
    const add = (kind: string, route: SvglEntry["route"] | undefined) => {
      if (!route) return;
      if (typeof route === "string") variants.push([kind, route]);
      else variants.push([`${kind}-light`, route.light], [`${kind}-dark`, route.dark]);
    };
    add("mark", entry.route);
    add("wordmark", entry.wordmark);
    return variants.map(([variant, svg]) => ({
      source: "svgl" as const,
      id: `${entry.id}-${variant}`,
      title: entry.title,
      svg,
      licence: "trademark of its owner (SVGL collects owners' logos; check the brand's guidelines)",
      licenceUrl: "https://github.com/pheralb/svgl#-license",
      page: entry.brandUrl ?? entry.url,
      variant,
    }));
  });
};

type IconifySearch = {
  icons: string[];
  collections: Record<string, { name: string; license?: { title: string; spdx?: string; url?: string } }>;
};

/** Sets whose icons are brand logos rather than glyphs of them. */
const LOGO_SETS = ["logos", "devicon", "skill-icons", "vscode-icons", "simple-icons", "cib", "fa6-brands"];

export const searchIconify = async (name: string, fetcher: Fetcher): Promise<LogoCandidate[]> => {
  const query = (extra: string) =>
    json<IconifySearch>(
      fetcher,
      `https://api.iconify.design/search?query=${encodeURIComponent(name)}&limit=32${extra}`,
    );
  // Brand-logo sets first; glyph sets only when none of them has the brand.
  let result = await query(`&prefixes=${LOGO_SETS.join(",")}`);
  if (!result.icons.length) result = await query("");
  const rank = (id: string) => {
    const set = id.split(":")[0]!;
    const index = LOGO_SETS.indexOf(set);
    return index === -1 ? LOGO_SETS.length : index;
  };
  return [...result.icons]
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 8)
    .map((id) => {
      const [set, icon] = id.split(":") as [string, string];
      const collection = result.collections[set];
      return {
        source: "iconify",
        id,
        title: `${icon} (${collection?.name ?? set})`,
        svg: `https://api.iconify.design/${set}/${icon}.svg`,
        licence: collection?.license?.spdx ?? collection?.license?.title ?? "unknown: check the set",
        ...(collection?.license?.url ? { licenceUrl: collection.license.url } : {}),
        page: `https://icon-sets.iconify.design/${set}/?icon-filter=${icon}`,
        variant: set,
      };
    });
};

type CommonsResult = {
  query?: {
    pages: Record<
      string,
      {
        title: string;
        imageinfo?: {
          url: string;
          descriptionurl: string;
          mime: string;
          extmetadata?: Record<string, { value: string }>;
        }[];
      }
    >;
  };
  error?: { code: string; info: string };
};

/** The text outside an HTML fragment's tags; the result holds no angle bracket. */
export const textOutsideTags = (html: string) =>
  [...html.matchAll(/(?:^|>)([^<>]*)/g)]
    .map((m) => m[1])
    .join("")
    .trim();

export const searchWikimedia = async (name: string, fetcher: Fetcher): Promise<LogoCandidate[]> => {
  const url =
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=8" +
    `&gsrsearch=${encodeURIComponent(`${name} logo filemime:image/svg+xml`)}` +
    "&prop=imageinfo&iiprop=url|mime|extmetadata&iiextmetadatafilter=LicenseShortName|LicenseUrl|Artist";
  const result = await json<CommonsResult>(fetcher, url);
  if (result.error) throw new Error(`Wikimedia: ${result.error.info}`);
  return Object.values(result.query?.pages ?? {}).flatMap((page) => {
    const info = page.imageinfo?.[0];
    if (!info || info.mime !== "image/svg+xml") return [];
    const meta = info.extmetadata ?? {};
    return [
      {
        source: "wikimedia" as const,
        id: page.title.replace(/^File:/, ""),
        title: page.title.replace(/^File:/, ""),
        svg: info.url,
        licence: meta.LicenseShortName?.value ?? "unknown: read the file page",
        ...(meta.LicenseUrl?.value ? { licenceUrl: meta.LicenseUrl.value } : {}),
        page: info.descriptionurl,
        ...(meta.Artist?.value ? { author: textOutsideTags(meta.Artist.value) } : {}),
      },
    ];
  });
};

const SEARCH = { simpleicons: searchSimpleIcons, svgl: searchSvgl, iconify: searchIconify, wikimedia: searchWikimedia };

export const findLogos = async (
  name: string,
  sources: readonly Exclude<LogoSource, "url">[] = LOGO_SOURCES,
  fetcher: Fetcher = defaultFetch,
) => {
  const candidates: LogoCandidate[] = [];
  const failures: { source: string; message: string }[] = [];
  for (const source of sources) {
    try {
      candidates.push(...(await SEARCH[source](name, fetcher)));
    } catch (error) {
      failures.push({ source, message: error instanceof Error ? error.message : String(error) });
    }
  }
  return { candidates, failures };
};

/**
 * An SVG fit to place: a real <svg> root, no script, no event handlers, no external references, no embedded raster
 * (a "vector" that wraps a PNG is a raster). Returns the problems; empty means usable.
 */
export const svgProblems = (text: string): string[] => {
  const problems: string[] = [];
  if (!/<svg[\s>]/i.test(text)) problems.push("not an SVG");
  if (/<script[\s>]/i.test(text)) problems.push("has a script");
  if (/\son[a-z]+\s*=/i.test(text)) problems.push("has an event handler");
  if (/<image[\s>]/i.test(text) || /data:image\/(png|jpe?g|gif|webp)/i.test(text))
    problems.push("embeds a raster image");
  if (/(?:href|src)\s*=\s*["']\s*(?:https?:|\/\/)/i.test(text)) problems.push("references an external file");
  if (/<foreignObject[\s>]/i.test(text)) problems.push("has foreignObject");
  return problems;
};

/** The licence record kept next to a saved logo (`<file>.svg.licence.json`). */
export const licenceRecord = (candidate: LogoCandidate, savedAs: string, fetchedAt: Date) => ({
  version: 1,
  file: savedAs,
  title: candidate.title,
  source: candidate.source,
  svg: candidate.svg,
  page: candidate.page,
  licence: candidate.licence,
  ...(candidate.licenceUrl ? { licenceUrl: candidate.licenceUrl } : {}),
  ...(candidate.author ? { author: candidate.author } : {}),
  ...(candidate.guidelines ? { guidelines: candidate.guidelines } : {}),
  trademark: "The brand is its owner's trademark: use it to name the product, unaltered, as its guidelines allow.",
  fetchedAt: fetchedAt.toISOString(),
});
