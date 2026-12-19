import React from "react";
import { useCurrentFrame } from "remotion";
import { z } from "zod";
import {
  G,
  clipToContent,
  columnEntrance,
  columnRows,
  columnShift,
  entriesOf,
  iconCells,
  listRows,
  previewShift,
  previewVisible,
  previewWidth,
  resolveFinder,
  sidebarRows,
  toolbarBoxes,
  type Box,
  type FinderEntry,
  type FinderInput,
} from "./finder/geometry";
import { BigDocument, Chevron, CloudDownload, FileIcon, SidebarCloud, SidebarIcon, ToolbarGlyph } from "./finder/icons";
import { middleEllipsis } from "./finder/text";
import { finderText } from "./finder/labels";
import { MAC_LOCALES, type MacLocale } from "./macos/locale";

/**
 * MacFinder: a pixel-faithful replica of the macOS 27 Finder window (dark appearance, column view),
 * rebuilt at 1:1 from dated 2x reference screenshots (2026-12-14, window 920 x 436 pt).
 *
 * - Content is props: sidebar sections, a folder tree keyed by path ("Projects/acme-web"), the open
 *   path (one column per element), the selected file and the preview pane.
 * - Motion is a frame-pure `script` of timed events at 30 fps (sidebar click, open, select, back,
 *   preview, hover, press, view). Folder opens slide the column strip with an eased scroll.
 * - `macFinderLayout(props, frame)` returns the CSS-pixel boxes of named targets for cursors and
 *   callouts, computed from the same geometry that draws the window.
 * - The window draws its own chrome (rounded corners, rim, traffic lights, shadow) and is transparent
 *   outside, so it sits on any desktop. Font: the Mac system font (SF Pro via -apple-system).
 */

const entryKinds = [
  "folder",
  "md",
  "png",
  "swift",
  "plist",
  "yml",
  "xcodeproj",
  "entitlements",
  "resolved",
  "generic",
  "dmg",
  "zip",
  "json",
  "html",
  "vcf",
  "app",
] as const;

const finderEntrySchema = z.object({
  name: z.string().describe("File or folder name as Finder shows it (extensions as the user's Finder shows them)"),
  kind: z.enum(entryKinds).describe("Icon kind; folders get a chevron and open into a new column"),
  cloud: z.boolean().optional().describe("Show the iCloud download badge at the row's right"),
  thumb: z
    .enum(["image", "light", "dark", "phone", "wide", "wide-light", "ring"])
    .optional()
    .describe("Thumbnail style of a png row (a drawn miniature, not the real image)"),
  group: z.string().optional().describe("Date group header above this row, e.g. 'Today' (Finder's Group By Date)"),
  info: z.string().optional().describe("Preview subtitle, e.g. 'PNG image - 837 KB'"),
  created: z.string().optional().describe("Preview 'Created' value, e.g. 'Today, 09:25'"),
});

const sidebarIcons = [
  "downloads",
  "folder",
  "applications",
  "desktop",
  "documents",
  "dropbox",
  "icloud",
  "home",
  "drive",
  "airdrop",
  "network",
  "recents",
  "trash",
] as const;

const sidebarSectionSchema = z.object({
  title: z.string(),
  items: z.array(
    z.object({
      label: z.string().describe("Label; also the tree key of the folder it opens"),
      icon: z.enum(sidebarIcons),
      cloud: z.boolean().optional().describe("iCloud badge at the item's right (Desktop & Documents in iCloud)"),
    }),
  ),
});

const at = z.number().min(0).describe("Frame (30 fps) at which the event happens");
const duration = z.number().min(1).optional().describe("Transition length in frames (default 12)");

export const finderEventSchema = z.discriminatedUnion("type", [
  z
    .object({ type: z.literal("sidebar"), at, duration, label: z.string() })
    .describe(
      "Click a sidebar item: its row turns selected, the title changes and the columns are replaced by its folder",
    ),
  z
    .object({ type: z.literal("open"), at, duration, name: z.string(), column: z.number().int().min(0).optional() })
    .describe(
      "Open a folder row (default: in the deepest column): it turns blue, earlier selections grey, a new column slides in and the strip scrolls left if needed",
    ),
  z
    .object({ type: z.literal("select"), at, duration, name: z.string(), column: z.number().int().min(0).optional() })
    .describe(
      "Select a row: a file gets the blue highlight (and the preview pane if showPreview); a folder opens like 'open'",
    ),
  z
    .object({ type: z.literal("back"), at, duration })
    .describe("Press the back button: returns to the previous location"),
  z.object({ type: z.literal("forward"), at, duration }).describe("Press the forward button"),
  z
    .object({ type: z.literal("preview"), at, duration, show: z.boolean() })
    .describe("Show or hide the preview pane for the selected file (it slides in from the right)"),
  z
    .object({ type: z.literal("hover"), at, duration, target: z.string().nullable() })
    .describe(
      "Hover highlight on a layout target (sidebar.<label>, row.<column>.<name>, back, view.columns, search, …); null clears",
    ),
  z
    .object({ type: z.literal("press"), at, duration, target: z.string() })
    .describe("Momentary pressed state of a toolbar target (back, forward, view.*, group, share, tag, more, search)"),
  z
    .object({ type: z.literal("view"), at, duration, mode: z.enum(["icons", "list", "columns", "gallery"]) })
    .describe("Switch the view-switcher's active segment (the content stays in column view)"),
]);

const defaultSidebar: z.infer<typeof sidebarSectionSchema>[] = [
  {
    title: "Favorites",
    items: [
      { label: "Downloads", icon: "downloads" },
      { label: "Recents", icon: "recents" },
      { label: "Applications", icon: "applications" },
      { label: "Desktop", icon: "desktop", cloud: true },
      { label: "Documents", icon: "documents", cloud: true },
      { label: "Pictures", icon: "folder" },
      { label: "Projects", icon: "folder" },
    ],
  },
  {
    title: "Locations",
    items: [
      { label: "iCloud Drive", icon: "icloud" },
      { label: "user", icon: "home" },
      { label: "Macintosh HD", icon: "drive" },
      { label: "Network", icon: "network" },
    ],
  },
];

type Entry = z.infer<typeof finderEntrySchema>;
const folder = (name: string): Entry => ({ name, kind: "folder" });
const shot = (time: string, thumb: Entry["thumb"], kb: number): Entry => ({
  name: `Screenshot 2026-01-12 at ${time}`,
  kind: "png",
  cloud: true,
  thumb,
  group: "Today",
  info: `PNG image - ${kb} KB`,
  created: `Today, ${time.split(".").slice(0, 2).join(":").padStart(5, "0")}`,
});

const defaultTree: Record<string, Entry[]> = {
  Projects: [
    "acme-web",
    "analytics-pipeline",
    "atlas-cli",
    "billing-service",
    "brand-assets",
    "design-system",
    "docs-site",
    "field-notes",
    "infra-terraform",
    "landing-page",
    "mobile-app",
    "notes-sync",
    "onboarding-flow",
    "payments-sdk",
    "playground",
    "research-2026",
    "website-redesign-archive-2025",
  ].map(folder),
  "Projects/acme-web": [
    { name: "AGENTS.md", kind: "md" },
    { name: "Acme Web.xcodeproj", kind: "xcodeproj" },
    folder("App"),
    { name: "app-icon.png", kind: "png", thumb: "ring", info: "PNG image - 412 KB", created: "Yesterday, 18:02" },
    { name: "CHANGELOG.md", kind: "md" },
    { name: "CONTRIBUTING.md", kind: "md" },
    folder("Config"),
    folder("docs"),
    { name: "getting_started_with_the_acme_web_client.md", kind: "md" },
    { name: "Notes.md", kind: "md" },
    { name: "Package.resolved", kind: "resolved" },
    { name: "Package.swift", kind: "swift" },
    folder("Packages"),
    folder("Plan"),
    { name: "project.yml", kind: "yml" },
    { name: "README.md", kind: "md" },
  ],
  "Projects/acme-web/App": [
    { name: "AcmeWeb.entitlements", kind: "entitlements" },
    { name: "AcmeWebDebug.entitlements", kind: "entitlements" },
    { name: "AcmeWebRelease.entitlements", kind: "entitlements" },
    folder("Assets"),
    { name: "Info.plist", kind: "plist", info: "Property List - 2 KB", created: "Monday, 11:40" },
    folder("Localization"),
    folder("Resources"),
    {
      name: "Screenshot 2026-01-12 at 10.24.31.png",
      kind: "png",
      thumb: "light",
      info: "PNG image - 642 KB",
      created: "Today, 10:24",
    },
    folder("Sources"),
    folder("Tests"),
  ],
  Desktop: [
    shot("9.12.05 AM", "light", 512),
    shot("9.14.48 AM", "image", 837),
    shot("11.02.17", "phone", 391),
    shot("11.02.40", "phone", 402),
    shot("11.03.09", "phone", 377),
    shot("11.20.33", "wide-light", 268),
    shot("11.42.01", "wide", 905),
    shot("11.42.19", "wide", 911),
    shot("11.42.36", "wide", 930),
    shot("11.43.02", "wide", 902),
    shot("11.43.27", "wide", 921),
    shot("11.43.51", "wide", 918),
    shot("11.44.10", "wide", 899),
    shot("11.44.38", "wide", 925),
    shot("11.45.02", "wide", 940),
    shot("11.45.29", "wide", 933),
  ],
};

export const macFinderSchema = z.object({
  width: z.number().min(640).default(G.windowW).describe("Window width in points (reference: 920)"),
  height: z.number().min(300).default(G.windowH).describe("Window height in points (reference: 436)"),
  scale: z
    .number()
    .positive()
    .default(1)
    .describe("Uniform scale of the whole window (2 = retina size in a 1x composition)"),
  shadow: z.boolean().default(true).describe("Draw the macOS window shadow (transparent outside the window)"),
  sidebar: z.array(sidebarSectionSchema).default(defaultSidebar).describe("Sidebar sections and items, top to bottom"),
  tree: z
    .record(z.string(), z.array(finderEntrySchema))
    .default(defaultTree)
    .describe(
      "Folder contents keyed by path joined with '/', starting at a sidebar label: 'Projects', 'Projects/acme-web'",
    ),
  path: z
    .array(z.string())
    .min(1)
    .default(["Projects", "acme-web", "App"])
    .describe(
      "Open path: a sidebar label then folder names; one column per element, each selection shown in the previous column",
    ),
  selected: z.string().optional().describe("Selected file in the deepest column (blue); folders in the path turn grey"),
  showPreview: z.boolean().default(true).describe("Show the preview pane when a file is selected"),
  view: z
    .enum(["icons", "list", "columns", "gallery"])
    .default("columns")
    .describe(
      "View mode: columns is the faithful one; icons and list are simplified (deepest folder only); gallery draws columns",
    ),
  hover: z.string().optional().describe("Initial hover target (same names as macFinderLayout)"),
  canGoBack: z.boolean().default(true).describe("Back button enabled before any navigation (the window has history)"),
  toolbarBand: z
    .enum(["auto", "flat", "raised"])
    .default("auto")
    .describe(
      "Toolbar backdrop: 'raised' (scroll-edge band, as without group headers), 'flat', or 'auto' (flat when a column shows a group header)",
    ),
  script: z.array(finderEventSchema).default([]).describe("Timed events (30 fps), applied in order of `at`"),
  locale: z
    .enum(MAC_LOCALES)
    .default("en")
    .describe(
      "Interface language: en or ru. Sidebar labels, tree keys and targets stay English; system names (Downloads → «Загрузки»), section titles, date groups and the preview pane are drawn in macOS's own Russian (finder/labels.ts)",
    ),
});

export type MacFinderProps = z.input<typeof macFinderSchema>;
export const macFinderDefaults: z.output<typeof macFinderSchema> = macFinderSchema.parse({});

const toInput = (p: z.output<typeof macFinderSchema>): FinderInput => ({
  width: p.width,
  height: p.height,
  sidebar: p.sidebar,
  tree: p.tree,
  path: p.path,
  selected: p.selected,
  showPreview: p.showPreview,
  view: p.view,
  hover: p.hover,
  canGoBack: p.canGoBack,
  script: p.script,
});

// ---------- colours (sampled from the references) ----------

const C = {
  window: "#212122",
  sidebar: "#252628",
  sidebarEdge: "#424446",
  sidebarSelect: "#3F4042",
  band: "#29292A",
  bandLine: "#313131",
  header: "#282929",
  headerLine: "#373838",
  divider: "#393939",
  text: "#DDDDDD",
  sidebarText: "#FFFFFF",
  sectionText: "#737476",
  headerText: "#9E9F9F",
  secondary: "#9B9B9B",
  title: "#E9E9E9",
  blue: "#2458C9",
  grey: "#464749",
  link: "#5A9AF8",
  accent: "#1892FF",
  locationIcon: "#B5B5BC",
  capsule: "#3F3F41",
  capsuleActive: "#535354",
};

/** The window's language for drawn text (labels.ts); English unless the block's `locale` is "ru". */
const LocaleContext = React.createContext<MacLocale>("en");
const useText = () => {
  const locale = React.useContext(LocaleContext);
  return (text: string) => finderText(text, locale);
};

const font = (size: number, weight = 400) => ({ fontFamily: G.font.family, fontSize: size, fontWeight: weight });

// ---------- layout ----------

/**
 * Boxes `[x, y, w, h]` in CSS pixels, relative to the component's top-left corner (the window's
 * top-left), at `frame`. Names: `window`, `close`, `minimize`, `zoom`, `back`, `forward`, `title`,
 * `view.icons|list|columns|gallery`, `group`, `share`, `tag`, `more`, `search`, `sidebar.<label>`,
 * `column.<i>`, `row.<i>.<name>` (visible columns, 0 = first), `preview`, `preview.icon`,
 * `preview.rotate|markup|more`.
 */
export const macFinderLayout = (props: MacFinderProps = {}, frame = 0): Record<string, Box> => {
  const p = macFinderSchema.parse(props);
  const input = toInput(p);
  const r = resolveFinder(input, frame);
  const k = p.scale;
  const out: Record<string, Box> = {};
  const put = (name: string, b: Box) => {
    out[name] = [b[0] * k, b[1] * k, b[2] * k, b[3] * k];
  };
  put("window", [0, 0, p.width, p.height]);
  ["close", "minimize", "zoom"].forEach((n, i) =>
    put(n, [G.traffic.cx[i] - G.traffic.d / 2, G.traffic.cy - G.traffic.d / 2, G.traffic.d, G.traffic.d]),
  );
  const tb = toolbarBoxes(p.width);
  for (const n of [
    "back",
    "forward",
    "view.icons",
    "view.list",
    "view.columns",
    "view.gallery",
    "group",
    "share",
    "tag",
    "more",
    "search",
  ] as const) {
    put(n, tb[n]);
  }
  put("title", [G.title.x, G.capsuleY, 200, G.capsuleH]);
  for (const { item, cy } of sidebarRows(p.sidebar).items) {
    const top = cy - G.sidebar.pill.h / 2;
    const h = Math.min(G.sidebar.pill.h, p.height - top);
    if (h > 0.5) put(`sidebar.${item.label}`, [G.sidebar.pill.x, top, G.sidebar.pill.w, h]);
  }
  const s = r.state;
  const clipped = (name: string, b: Box) => {
    const c = clipToContent(b, p.width, p.height);
    if (c) put(name, c);
  };
  const last = s.path.length - 1;
  if (s.view === "list") {
    for (const row of listRows(entriesOf(input, s.path, last))) {
      clipped(`row.0.${row.entry.name}`, [G.sidebarW + 10, row.y, p.width - G.sidebarW - 20, G.column.rowH]);
    }
    return out;
  }
  if (s.view === "icons") {
    for (const c of iconCells(entriesOf(input, s.path, last), p.width))
      clipped(`row.0.${c.entry.name}`, [c.x, c.y, c.w, c.h]);
    return out;
  }
  s.path.forEach((_, i) => {
    const x = G.sidebarW + i * G.column.pitch - r.scrollX + columnShift(columnEntrance(r, i));
    clipped(`column.${i}`, [x, G.toolbarH, G.column.w, p.height - G.toolbarH]);
    for (const row of columnRows(entriesOf(input, s.path, i)).rows) {
      clipped(`row.${i}.${row.entry.name}`, [x + G.column.pill.x, row.y, G.column.pill.w, G.column.rowH]);
    }
  });
  if (previewVisible(input, s)) {
    const x = G.sidebarW + s.path.length * G.column.pitch - r.scrollX + previewShift(r.previewProgress);
    const w = previewWidth(input, s);
    clipped("preview", [x, G.toolbarH, w, p.height - G.toolbarH]);
    clipped("preview.icon", [x + (w - 128) / 2 + 0.5, 76, 128, 171]);
    const barY = p.height - G.preview.barH;
    (
      [
        ["rotate", -76],
        ["markup", 0],
        ["more", 76],
      ] as const
    ).forEach(([n, dx]) => clipped(`preview.${n}`, [x + w / 2 + dx - 36, barY + 6, 72, 56]));
  }
  return out;
};

// ---------- drawing ----------

const abs = (x: number, y: number, w: number, h: number): React.CSSProperties => ({
  position: "absolute",
  left: x,
  top: y,
  width: w,
  height: h,
});

const Capsule: React.FC<{ box: Box; children?: React.ReactNode; round?: boolean }> = ({ box, children, round }) => (
  <div
    style={{
      ...abs(...box),
      borderRadius: round ? "50%" : box[3] / 2,
      background: "linear-gradient(180deg, #444446 0%, #3E3E40 45%, #3E3E40 100%)",
      boxShadow:
        "0 0 0 0.5px rgba(0,0,0,0.85), inset 0 0.5px 0 rgba(255,255,255,0.32), inset 0 -0.5px 0 rgba(255,255,255,0.22), inset 0.5px 0 0 rgba(255,255,255,0.14), inset -0.5px 0 0 rgba(255,255,255,0.14), 0 1px 3px rgba(0,0,0,0.25)",
    }}
  >
    {children}
  </div>
);

const Glyph: React.FC<{ cx: number; cy: number; children: React.ReactNode }> = ({ cx, cy, children }) => (
  <div style={{ position: "absolute", left: cx, top: cy, transform: "translate(-50%, -50%)", display: "flex" }}>
    {children}
  </div>
);

const Text: React.FC<{
  x: number;
  cy: number;
  size: number;
  weight?: number;
  color: string;
  children: string;
  letterSpacing?: number;
  anchor?: "left" | "right" | "center";
}> = ({ x, cy, size, weight = 400, color, children, letterSpacing, anchor = "left" }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: cy - 1,
      transform: `translate(${anchor === "left" ? 0 : anchor === "right" ? -100 : -50}%, -50%)`,
      fontFamily: G.font.family,
      fontSize: size,
      fontWeight: weight,
      color,
      whiteSpace: "pre",
      lineHeight: 1,
      letterSpacing,
      WebkitFontSmoothing: "antialiased",
    }}
  >
    {children}
  </div>
);

const Toolbar: React.FC<{
  width: number;
  title: string;
  view: string;
  canBack: boolean;
  canForward: boolean;
  hover?: string;
  pressed?: string;
  pressAmount: number;
}> = ({ width, title, view, canBack, canForward, hover, pressed, pressAmount }) => {
  const tb = toolbarBoxes(width);
  const cy = G.capsuleY + G.capsuleH / 2;
  const hl = (name: string, box: Box, r = 14) => {
    const a = (hover === name ? 0.08 : 0) + (pressed === name ? 0.12 * pressAmount : 0);
    if (a <= 0) return null;
    const w = Math.min(box[2], 34);
    return (
      <div
        style={{
          ...abs(box[0] + (box[2] - w) / 2, cy - 14, w, 28),
          borderRadius: r,
          background: `rgba(255,255,255,${a})`,
        }}
      />
    );
  };
  return (
    <>
      <Capsule box={tb.navCapsule} />
      {hl("back", tb.back)}
      {hl("forward", tb.forward)}
      <Glyph cx={220.5} cy={cy}>
        <Chevron dir="left" size={17} weight={1.45} color={canBack ? "#F2F2F2" : "#7A7A7B"} />
      </Glyph>
      <div style={{ ...abs(238.25, cy - 12, 1, 24), background: "#727273", width: 1 }} />
      <Glyph cx={256.5} cy={cy}>
        <Chevron dir="right" size={17} weight={1.45} color={canForward ? "#F2F2F2" : "#7A7A7B"} />
      </Glyph>
      <Text x={G.title.x} cy={cy + 0.5} size={G.font.title} weight={600} color={C.title}>
        {title}
      </Text>

      <Capsule box={tb.viewCapsule} />
      {(["icons", "list", "columns", "gallery"] as const).map((v) => {
        const b = tb[`view.${v}`];
        const active = v === view;
        return (
          <React.Fragment key={v}>
            {active ? (
              <div style={{ ...abs(b[0] + 1, cy - 13, b[2] - 2, 26), borderRadius: 13, background: C.capsuleActive }} />
            ) : (
              hl(`view.${v}`, b)
            )}
            <Glyph cx={b[0] + b[2] / 2} cy={cy}>
              <ToolbarGlyph name={v} size={v === "list" ? 21 : 20.5} />
            </Glyph>
          </React.Fragment>
        );
      })}
      <div style={{ ...abs(tb.viewCapsule[0] + 41.25, cy - 12, 1, 24), background: "#6A6A6B" }} />

      <Capsule box={tb.group} />
      {hl("group", tb.group)}
      <Glyph cx={tb.group[0] + 17.5} cy={cy}>
        <ToolbarGlyph name="group" size={20} />
      </Glyph>
      <Glyph cx={tb.group[0] + 36} cy={cy}>
        <Chevron dir="down" size={9} weight={1.7} color="#E8E8E8" />
      </Glyph>

      <Capsule box={tb.actionsCapsule} />
      {(["share", "tag", "more"] as const).map((n) => (
        <React.Fragment key={n}>
          {hl(n, tb[n])}
          <Glyph cx={tb[n][0] + tb[n][2] / 2} cy={cy - (n === "share" ? 0.5 : 0)}>
            <ToolbarGlyph name={n} size={n === "more" ? 20.5 : 21} />
          </Glyph>
        </React.Fragment>
      ))}

      <Capsule box={tb.search} round />
      {hl("search", tb.search, 18)}
      <Glyph cx={tb.search[0] + tb.search[2] / 2} cy={cy}>
        <ToolbarGlyph name="search" size={18} />
      </Glyph>
    </>
  );
};

const Row: React.FC<{
  entry: FinderEntry;
  y: number;
  selection?: "blue" | "grey";
  hover: boolean;
}> = ({ entry, y, selection, hover }) => {
  const cy = y + G.column.rowH / 2;
  const isFolder = entry.kind === "folder";
  const right = entry.cloud ? G.column.textRightCloud : G.column.textRight;
  const fs = font(G.font.row);
  const label = middleEllipsis(entry.name, fs, right - G.column.textX);
  const selected = !!selection;
  return (
    <>
      {selection || hover ? (
        <div
          style={{
            ...abs(G.column.pill.x, y, G.column.pill.w, G.column.rowH),
            borderRadius: G.column.pill.r,
            background: selection === "blue" ? C.blue : selection === "grey" ? C.grey : "rgba(255,255,255,0.06)",
          }}
        />
      ) : null}
      <Glyph cx={G.column.iconX + G.column.iconW / 2} cy={cy}>
        <FileIcon kind={entry.kind} thumb={entry.thumb} />
      </Glyph>
      <Text x={G.column.textX} cy={cy + 0.25} size={G.font.row} color={selection === "blue" ? "#FFFFFF" : C.text}>
        {label}
      </Text>
      {entry.cloud ? (
        <Glyph cx={G.column.cloudCx} cy={cy}>
          <CloudDownload color={selected ? "rgba(255,255,255,0.6)" : C.secondary} />
        </Glyph>
      ) : null}
      {isFolder ? (
        <Glyph cx={G.column.chevronCx} cy={cy}>
          <Chevron size={10} weight={1.25} color={selection === "blue" ? "#FFFFFF" : "#8E8E8F"} />
        </Glyph>
      ) : null}
    </>
  );
};

const Column: React.FC<{
  entries: FinderEntry[];
  x: number;
  height: number;
  index: number;
  selectedName?: string;
  selection?: "blue" | "grey";
  hover?: string;
  opacity: number;
  shift: number;
}> = ({ entries, x, height, index, selectedName, selection, hover, opacity, shift }) => {
  const { rows, headers } = columnRows(entries);
  const t = useText();
  return (
    <div style={{ ...abs(x, 0, G.column.w, height), overflow: "hidden", opacity }}>
      <div style={{ position: "absolute", inset: 0, transform: `translateX(${shift}px)` }}>
        {headers.map((h) => (
          <React.Fragment key={`${h.label}-${h.y}`}>
            <div style={{ ...abs(0, h.y, G.column.w, G.column.headerH - 0.5), background: C.header }} />
            <div style={{ ...abs(0, h.y + G.column.headerH - 0.5, G.column.w, 0.5), background: C.headerLine }} />
            <Text x={37} cy={h.y + 14.5} size={11} weight={600} color={C.headerText}>
              {t(h.label)}
            </Text>
          </React.Fragment>
        ))}
        {rows.map((r) => (
          <Row
            key={r.entry.name}
            entry={r.entry}
            y={r.y}
            selection={r.entry.name === selectedName ? selection : undefined}
            hover={hover === `row.${index}.${r.entry.name}`}
          />
        ))}
      </div>
    </div>
  );
};

const PreviewPane: React.FC<{ entry: FinderEntry; x: number; w: number; height: number; progress: number }> = ({
  entry,
  x,
  w,
  height,
  progress,
}) => {
  const cx = w / 2;
  const barY = height - G.preview.barH;
  // A generic document shows its extension, as Finder does ("result.json" → JSON).
  const ext = /\.([a-z0-9]{1,5})$/i.exec(entry.name)?.[1];
  const label = entry.kind === "generic" ? (ext ? ext.toUpperCase() : "DOCUMENT") : entry.kind.toUpperCase();
  const locale = React.useContext(LocaleContext);
  // ru: the kind alone (the en "… document" pattern has no verified Russian form); pass `info` for the exact text.
  const info = entry.info ?? (locale === "ru" ? label : `${label} document`);
  const t = useText();
  return (
    <div style={{ ...abs(x, 0, w, height), opacity: progress, overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, transform: `translateX(${previewShift(progress)}px)` }}>
        <div style={{ position: "absolute", left: cx - 64 + 0.5, top: 76 }}>
          <BigDocument label={label} font={G.font.family} kind={entry.kind} />
        </div>
        <div style={{ ...abs(10, 286, w - 21, barY - 1 - 286), overflow: "hidden" }}>
          <div style={{ position: "absolute", left: 0, top: 0, display: "flex", alignItems: "center", gap: 8 }}>
            <span
              style={{
                fontFamily: G.font.family,
                fontSize: 14.85,
                fontWeight: 600,
                color: C.text,
                whiteSpace: "nowrap",
                lineHeight: "24px",
                WebkitFontSmoothing: "antialiased",
              }}
            >
              {entry.name}
            </span>
            {entry.cloud ? <CloudDownload size={15} color={C.secondary} /> : null}
          </div>
          <Text x={0} cy={33.5} size={13} color={C.secondary}>
            {info}
          </Text>
          <Text x={0} cy={57} size={13} weight={600} color={C.text}>
            {t("Information")}
          </Text>
          <Text x={w - 21} cy={58} size={11} color={C.link} anchor="right">
            {t("Show More")}
          </Text>
          <Text x={0} cy={80} size={11.5} color={C.secondary}>
            {t("Created")}
          </Text>
          <Text x={w - 21 - 1} cy={80} size={11.5} color={C.text} anchor="right">
            {t(entry.created ?? "Today, 09:25")}
          </Text>
        </div>
        <div style={{ ...abs(0, barY - 1, w, 1), background: "#3C3C3D" }} />
        {[
          ["rotate", "Rotate Left", -76],
          ["markup", "Markup", 0],
          ["moreCircle", "More…", 76],
        ].map(([g, text, dx]) => (
          <React.Fragment key={g as string}>
            <Glyph cx={cx + (dx as number)} cy={barY + 24}>
              <ToolbarGlyph name={g as string} size={18} color={C.secondary} />
            </Glyph>
            {locale === "ru" ? (
              // Russian labels are wider than the 76 pt pitch: they wrap inside it, centred, as AppKit wraps a label.
              <div
                style={{
                  ...abs(cx + (dx as number) - 37, barY + 42, 74, 28),
                  fontFamily: G.font.family,
                  fontSize: 11,
                  lineHeight: "12px",
                  color: C.secondary,
                  textAlign: "center",
                  WebkitFontSmoothing: "antialiased",
                }}
              >
                {t(text as string)}
              </div>
            ) : (
              <Text x={cx + (dx as number)} cy={barY + 48.5} size={11} color={C.secondary} anchor="center">
                {t(text as string)}
              </Text>
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

/** Simplified list view: a "Name" header and full-width rows of the deepest folder. */
const ListView: React.FC<{ entries: FinderEntry[]; width: number; selected?: string; hover?: string }> = ({
  entries,
  width,
  selected,
  hover,
}) => {
  const t = useText();
  return (
    <>
      <div style={{ ...abs(0, G.toolbarH, width, 27.5), background: C.header }} />
      <div style={{ ...abs(0, G.toolbarH + 27, width, 0.5), background: C.headerLine }} />
      <Text x={G.column.textX} cy={G.toolbarH + 14.5} size={11} weight={600} color={C.headerText}>
        {t("Name")}
      </Text>
      {listRows(entries).map(({ entry, y }) => {
        const sel = entry.name === selected;
        const hov = hover === `row.0.${entry.name}`;
        const cy = y + G.column.rowH / 2;
        return (
          <React.Fragment key={entry.name}>
            {sel || hov ? (
              <div
                style={{
                  ...abs(10, y, width - 20, G.column.rowH),
                  borderRadius: G.column.pill.r,
                  background: sel ? C.blue : "rgba(255,255,255,0.06)",
                }}
              />
            ) : null}
            <Glyph cx={G.column.iconX + G.column.iconW / 2} cy={cy}>
              <FileIcon kind={entry.kind} thumb={entry.thumb} />
            </Glyph>
            <Text x={G.column.textX} cy={cy + 0.25} size={G.font.row} color={sel ? "#FFFFFF" : C.text}>
              {middleEllipsis(entry.name, font(G.font.row), width - 80)}
            </Text>
          </React.Fragment>
        );
      })}
    </>
  );
};

/** Simplified icon view: large file icons in a grid with centred labels. */
const IconView: React.FC<{ entries: FinderEntry[]; width: number; selected?: string; hover?: string }> = ({
  entries,
  width,
  selected,
  hover,
}) => (
  <>
    {iconCells(entries, width).map(({ entry, x, y, w }) => {
      const sel = entry.name === selected;
      const hov = hover === `row.0.${entry.name}`;
      const left = x - G.sidebarW;
      return (
        <React.Fragment key={entry.name}>
          {sel || hov ? (
            <div
              style={{ ...abs(left + w / 2 - 34, y + 2, 68, 60), borderRadius: 8, background: "rgba(255,255,255,0.1)" }}
            />
          ) : null}
          <div
            style={{
              position: "absolute",
              left: left + w / 2,
              top: y + 32,
              transform: "translate(-50%, -50%) scale(3.4)",
            }}
          >
            <FileIcon kind={entry.kind} thumb={entry.thumb} />
          </div>
          <div
            style={{
              ...abs(left + 4, y + 66, w - 8, 18),
              display: "flex",
              justifyContent: "center",
            }}
          >
            <span
              style={{
                fontFamily: G.font.family,
                fontSize: 12,
                lineHeight: "16px",
                padding: "0 5px",
                borderRadius: 4,
                color: sel ? "#FFFFFF" : C.text,
                background: sel ? C.blue : "transparent",
                whiteSpace: "pre",
              }}
            >
              {middleEllipsis(entry.name, font(12), w - 18)}
            </span>
          </div>
        </React.Fragment>
      );
    })}
  </>
);

export const MacFinder: React.FC<MacFinderProps> = (raw) => {
  const frame = useCurrentFrame();
  const p = macFinderSchema.parse(raw);
  const input = toInput(p);
  const r = resolveFinder(input, frame);
  const s = r.state;
  const { width: W, height: H } = p;
  const viewportW = W - G.sidebarW;
  const last = s.path.length - 1;
  const title = s.path[last];
  const sidebarSel = s.path[0];
  const previewOn = previewVisible(input, s) || r.previewProgress > 0.001;
  const previewEntry = previewVisible(input, s)
    ? entriesOf(input, s.path, last).find((e) => e.name === s.selected)
    : previewVisible(input, r.prev)
      ? entriesOf(input, r.prev.path, r.prev.path.length - 1).find((e) => e.name === r.prev.selected)
      : undefined;
  const anyHeader = s.path.some((_, i) => entriesOf(input, s.path, i).some((e) => e.group));
  const band = p.toolbarBand === "raised" || (p.toolbarBand === "auto" && !anyHeader);
  const deepEntries = entriesOf(input, s.path, last);

  return (
    <LocaleContext.Provider value={p.locale}>
      <div style={{ position: "relative", width: W * p.scale, height: H * p.scale }}>
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: W,
            height: H,
            transform: `scale(${p.scale})`,
            transformOrigin: "0 0",
            borderRadius: G.radius,
            boxShadow: p.shadow
              ? "0 0 0 0.5px rgba(0,0,0,0.95), 0 22px 48px rgba(0,0,0,0.5), 0 4px 14px rgba(0,0,0,0.34)"
              : "0 0 0 0.5px rgba(0,0,0,0.95)",
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: G.radius,
              overflow: "hidden",
              background: C.window,
              fontFamily: G.font.family,
            }}
          >
            {/* content: columns and preview, clipped to the area right of the sidebar */}
            <div style={{ ...abs(G.sidebarW, 0, viewportW, H), overflow: "hidden" }}>
              {band ? (
                <>
                  <div style={{ ...abs(0, 0, viewportW, G.toolbarH), background: C.band }} />
                </>
              ) : null}
              {s.view === "list" ? (
                <ListView entries={deepEntries} width={viewportW} selected={s.selected} hover={r.hover} />
              ) : null}
              {s.view === "icons" ? (
                <IconView entries={deepEntries} width={W} selected={s.selected} hover={r.hover} />
              ) : null}
              <div
                style={{
                  position: "absolute",
                  left: -r.scrollX,
                  top: 0,
                  width: 4000,
                  height: H,
                  display: s.view === "list" || s.view === "icons" ? "none" : undefined,
                }}
              >
                {s.path.map((_, i) => {
                  const entries = entriesOf(input, s.path, i);
                  const isLast = i === last;
                  const selName = isLast ? s.selected : s.path[i + 1];
                  const deepestSel = s.selected ? last : last - 1;
                  const t = columnEntrance(r, i);
                  return (
                    <React.Fragment key={i}>
                      <Column
                        entries={entries}
                        x={i * G.column.pitch}
                        height={H}
                        index={i}
                        selectedName={selName}
                        selection={i === deepestSel ? "blue" : "grey"}
                        hover={r.hover}
                        opacity={Math.min(1, t * 1.6)}
                        shift={columnShift(t)}
                      />
                      <div
                        style={{
                          ...abs(i * G.column.pitch + G.column.w, G.toolbarH, 1, H - G.toolbarH),
                          background: C.divider,
                        }}
                      />
                    </React.Fragment>
                  );
                })}
                {previewOn && previewEntry ? (
                  <PreviewPane
                    entry={previewEntry}
                    x={s.path.length * G.column.pitch}
                    w={previewWidth(input, previewVisible(input, s) ? s : r.prev)}
                    height={H}
                    progress={r.previewProgress}
                  />
                ) : null}
              </div>
              {band ? <div style={{ ...abs(0, G.toolbarH - 0.5, viewportW, 0.5), background: C.bandLine }} /> : null}
            </div>

            {/* sidebar */}
            <div style={{ ...abs(0, 0, G.sidebarW - 0.5, H), background: C.sidebar }} />
            <div style={{ ...abs(G.sidebarW - 0.5, 0, 0.5, H), background: C.sidebarEdge }} />
            {sidebarRows(p.sidebar).headers.map((h) => (
              <Text
                key={h.title}
                x={G.sidebar.headerX - 0.5}
                cy={h.cy + 1}
                size={G.font.sidebarHeader}
                weight={600}
                color={C.sectionText}
              >
                {finderText(h.title, p.locale)}
              </Text>
            ))}
            {sidebarRows(p.sidebar).items.map(({ item, cy }, idx) => {
              const sel = item.label === sidebarSel;
              const hov = r.hover === `sidebar.${item.label}`;
              const favorites = idx < (p.sidebar[0]?.items.length ?? 0);
              return (
                <React.Fragment key={`${item.label}-${idx}`}>
                  {sel || hov ? (
                    <div
                      style={{
                        ...abs(G.sidebar.pill.x, cy - G.sidebar.pill.h / 2, G.sidebar.pill.w, G.sidebar.pill.h),
                        borderRadius: G.sidebar.pill.r,
                        background: sel ? C.sidebarSelect : "rgba(255,255,255,0.06)",
                      }}
                    />
                  ) : null}
                  <Glyph cx={G.sidebar.iconCx} cy={cy}>
                    <SidebarIcon
                      icon={item.icon}
                      size={favorites ? 19 : 22.5}
                      color={favorites ? C.accent : C.locationIcon}
                    />
                  </Glyph>
                  <Text
                    x={G.sidebar.textX}
                    cy={cy + 0.25}
                    size={G.font.sidebar}
                    weight={sel ? 600 : 400}
                    color={C.sidebarText}
                  >
                    {middleEllipsis(
                      finderText(item.label, p.locale),
                      font(G.font.sidebar, sel ? 600 : 400),
                      item.cloud ? 108 : 130,
                    )}
                  </Text>
                  {item.cloud ? (
                    <Glyph cx={G.sidebar.cloudCx} cy={cy}>
                      <SidebarCloud />
                    </Glyph>
                  ) : null}
                </React.Fragment>
              );
            })}

            {/* traffic lights */}
            {["rgb(225,100,88)", "rgb(242,192,48)", "rgb(98,189,48)"].map((c, i) => (
              <div
                key={c}
                style={{
                  ...abs(G.traffic.cx[i] - G.traffic.d / 2, G.traffic.cy - G.traffic.d / 2, G.traffic.d, G.traffic.d),
                  borderRadius: "50%",
                  background: c,
                  boxShadow:
                    "inset 0 1px 0.5px -0.5px rgba(255,255,255,0.7), inset 0 -1px 0.5px -0.5px rgba(255,255,255,0.45)",
                }}
              />
            ))}

            <Toolbar
              width={W}
              title={finderText(title, p.locale)}
              view={s.view}
              canBack={r.canBack}
              canForward={r.canForward}
              hover={r.hover}
              pressed={r.pressed}
              pressAmount={r.pressAmount}
            />
          </div>
          {/* window rim */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: G.radius,
              boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.105)",
              pointerEvents: "none",
            }}
          />
        </div>
      </div>
    </LocaleContext.Provider>
  );
};
