import React from "react";
import { useCurrentFrame } from "remotion";
import { z } from "zod";
import { ItemView, fontOf, type Box, type Item, type Site } from "./exportsites/kit";
import { LINKEDIN } from "./exportsites/sites/linkedin";
import { X } from "./exportsites/sites/x";
import { FACEBOOK } from "./exportsites/sites/facebook";
import { FIREFLIES } from "./exportsites/sites/fireflies";

/**
 * ExportSite: replicas of the pages where a person asks a service for a copy of their data, screen by screen: LinkedIn
 * (feed, Me menu, Data privacy, Download my data), X (home, More menu, Account, the password step), Facebook (Settings,
 * Accounts Center, the whole export dialog) and Fireflies (meetings, the download dialog, the
 * data request form, and Settings, MCP & API with the API key, always masked).
 *
 * - Page only, no browser window; 1440 x 813 CSS px as measured on the live pages on 2026-12-25 (English, the theme each
 *   account used). Names, pictures and posts are a demo account's. What follows the final button was never captured, so
 *   that button only presses.
 * - A click on a target opens the screen it leads to; `go` jumps to any screen. `type` fills a field.
 * - Faces the sites own are replaced by open ones: Meta's Optimistic by Figtree, X's Chirp by Libre Franklin.
 */
export const EXPORT_SITES = {
  linkedin: LINKEDIN,
  x: X,
  facebook: FACEBOOK,
  fireflies: FIREFLIES,
} as const satisfies Record<string, Site>;
export type ExportSiteId = keyof typeof EXPORT_SITES;

const at = z.number().min(0).describe("Frame (30 fps) at which the event happens");

export const exportSiteEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("go"), at, screen: z.string() }).describe("Show a screen of the site"),
  z
    .object({ type: z.literal("click"), at, target: z.string() })
    .describe("Click a target: open the screen it leads to"),
  z
    .object({
      type: z.literal("type"),
      at,
      target: z.string(),
      text: z.string(),
      duration: z.number().min(1).optional(),
    })
    .describe("Type into a field"),
  z
    .object({ type: z.literal("scroll"), at, to: z.number().min(0), duration: z.number().min(1).optional() })
    .describe("Scroll the page to `to` CSS pixels, on screens that scroll"),
  z.object({ type: z.literal("hover"), at, target: z.string().nullable() }),
  z.object({ type: z.literal("press"), at, target: z.string() }).describe("Momentary pressed button"),
]);

export const exportSiteSchema = z.object({
  site: z.enum(["linkedin", "x", "facebook", "fireflies"]).default("linkedin"),
  screen: z.string().optional().describe("First screen; default: the site's first"),
  width: z.number().min(1000).default(1440).describe("Page width in CSS pixels (measured at 1440)"),
  height: z.number().min(500).default(813).describe("Page height in CSS pixels (measured at 813)"),
  scale: z.number().positive().default(1),
  script: z.array(exportSiteEventSchema).default([]).describe("Timed events (30 fps)"),
});

export type ExportSiteProps = z.input<typeof exportSiteSchema>;
export const exportSiteDefaults: z.output<typeof exportSiteSchema> = exportSiteSchema.parse({});
type Parsed = z.output<typeof exportSiteSchema>;

type State = {
  screen: string;
  hover: string | null;
  pressed: string | null;
  typed: Record<string, string>;
  scroll: number;
};

const itemsOf = (site: Site, screen: string): Item[] => {
  const found = site.screens[screen];
  if (!found) throw new Error(`ExportSite: no screen "${screen}"; one of ${Object.keys(site.screens).join(", ")}`);
  return found.items.map((i) => site.items[i]!);
};

const resolve = (p: Parsed, frame: number): State => {
  const site: Site = EXPORT_SITES[p.site];
  const s: State = {
    screen: p.screen ?? Object.keys(site.screens)[0]!,
    hover: null,
    pressed: null,
    typed: {},
    scroll: 0,
  };
  for (const e of [...p.script].sort((a, b) => a.at - b.at)) {
    if (e.at > frame) break;
    if (e.type === "go") {
      s.screen = e.screen;
      s.scroll = 0;
    } else if (e.type === "click") {
      const hit = itemsOf(site, s.screen)
        .filter((i) => i.id === e.target)
        .at(-1);
      if (hit?.go) {
        s.screen = hit.go;
        s.scroll = 0;
      } else if (frame - e.at < 6) s.pressed = e.target;
    } else if (e.type === "type") {
      const done = Math.min(1, (frame - e.at) / Math.max(1, e.duration ?? 30));
      s.typed[e.target] = e.text.slice(0, Math.round(e.text.length * done));
    } else if (e.type === "scroll") {
      const k = Math.min(1, (frame - e.at) / Math.max(1, e.duration ?? 24));
      s.scroll += (Math.min(e.to, site.screens[s.screen]!.scroll ?? 0) - s.scroll) * k * k * (3 - 2 * k);
    } else if (e.type === "hover") s.hover = e.target;
    else if (e.type === "press" && frame - e.at < 6) s.pressed = e.target;
  }
  itemsOf(site, s.screen);
  return s;
};

/** Where a scrolling page starts, below its fixed header (Fireflies settings). */
const HEADER = 96;

/** Boxes `[x, y, w, h]` in CSS pixels of the shown screen's targets at `frame`, plus `page`. */
export const exportSiteLayout = (props: ExportSiteProps = {}, frame = 0): Record<string, Box> => {
  const p = exportSiteSchema.parse(props);
  const s = resolve(p, frame);
  const dx = (p.width - 1440) / 2;
  const out: Record<string, Box> = { page: [0, 0, p.width * p.scale, p.height * p.scale] };
  for (const it of itemsOf(EXPORT_SITES[p.site], s.screen)) {
    if (!it.id) continue;
    const [x, top, w, h] = (it.hit ?? it.r) as Box;
    const y = it.y ? top - s.scroll : top;
    // A scrolled target counts once it is whole on the page, clear of the header above it.
    if (it.y ? y >= HEADER && y + h <= p.height : y < p.height)
      out[it.id] = [(x + dx) * p.scale, y * p.scale, w * p.scale, h * p.scale];
  }
  return out;
};

export const ExportSite: React.FC<ExportSiteProps> = (props) => {
  const frame = useCurrentFrame();
  const p = exportSiteSchema.parse(props);
  const site: Site = EXPORT_SITES[p.site];
  const s = resolve(p, frame);
  const screen = site.screens[s.screen]!;
  const font = fontOf(site, screen);
  const items = itemsOf(site, s.screen);
  return (
    <div style={{ position: "relative", width: p.width * p.scale, height: p.height * p.scale, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          width: p.width,
          height: p.height,
          background: screen.bg,
          overflow: "hidden",
          transform: p.scale === 1 ? undefined : `scale(${p.scale})`,
          transformOrigin: "0 0",
          WebkitFontSmoothing: "antialiased",
        }}
      >
        <div style={{ position: "absolute", left: (p.width - 1440) / 2, top: 0, width: 1440, height: p.height }}>
          {items.map((item, i) => (
            <ItemView
              key={i}
              item={item}
              site={site}
              font={font}
              scroll={s.scroll}
              lit={item.id && item.id === s.pressed ? "press" : item.id && item.id === s.hover ? "hover" : undefined}
            />
          ))}
          {items
            .filter((item) => item.id && item.hit && s.typed[item.id])
            .map((item) => (
              <div
                key={item.id}
                style={{
                  position: "absolute",
                  left: item.hit![0]! + 3,
                  top: item.hit![1]! + item.hit![3]! / 2 - 12,
                  fontFamily: font,
                  fontSize: 18,
                  lineHeight: "24px",
                  color: item.c,
                  whiteSpace: "pre",
                }}
              >
                {s.typed[item.id!]}
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};
