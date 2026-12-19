import React from "react";
import { getStaticFiles, Img, staticFile, useCurrentFrame } from "remotion";
import { z } from "zod";
import { Label, TrafficLights, WindowFrame, abs, type Box } from "./macos/kit";
import { MAC_LOCALES, textOf } from "./macos/locale";
import { face, measure } from "./macos/text";
import { BackGlyph, DeveloperGlyph, PlaneIcon, SearchGlyph, ShareGlyph, SidebarTab, Stars } from "./appstore/icons";
import { APP_STORE_LABELS as T, chartValue, decimal, ratingsCaption, versionLine, weeksAgo } from "./appstore/labels";
import {
  A,
  TABS,
  badgeCx,
  offerBox,
  resolveAppStore,
  tabCy,
  type AppStoreInput,
  type AppStoreState,
} from "./appstore/model";

/**
 * AppStore: a pixel-faithful replica of the Mac App Store on macOS 26 (dark), rebuilt at 1:1 from a 1x window capture
 * of the Telegram Lite product page dated 2026-12-19 (window 1180 x 724 pt).
 *
 * - The sidebar (Search, Discover … Updates, the account), the product page: icon, name, category, the offer button,
 *   the six badges (ratings, age, chart, developer, language, size), What’s New with its version, and Preview.
 * - The offer button: Get, the waiting ring, the download ring filling, Open (`offer`, or the `get` event).
 * - `locale`: "en" or "ru": macOS's own strings (appstore/labels.ts names each table and key). The page's facts are
 *   props (`app`), filled with what the reference shows; store-served captions the Mac holds no string for (`ageCaption`,
 *   `languageCaption`) stay as given. The account is a demo name with initials. `previews` and `icon` take the store's real artwork
 *   (public/shared/app-store, `pnpm assets:sync --family app-store`); without it the block draws placeholders.
 * - Motion is a frame-pure `script` (30 fps): get, progress, installed, hover, press. `appStoreLayout(props, frame)`
 *   returns boxes with locale-independent names.
 */

const at = z.number().min(0).describe("Frame (30 fps) at which the event happens");

export const appStoreEventSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("get"),
      at,
      wait: z.number().min(0).optional().describe("Frames of the waiting ring before bytes arrive (default 18)"),
      duration: z.number().min(1).optional().describe("Frames the ring takes to fill (default 75)"),
    })
    .describe(
      "Click Get: the button becomes the waiting ring, the ring fills, then Open (a click on Open changes nothing)",
    ),
  z
    .object({ type: z.literal("progress"), at, to: z.number().min(0).max(1), duration: z.number().min(1).optional() })
    .describe("Move the download ring to `to` (0..1); reaching 1 shows Open"),
  z.object({ type: z.literal("installed"), at }).describe("Jump to Open"),
  z
    .object({ type: z.literal("hover"), at, target: z.string().nullable() })
    .describe("Hover highlight on a layout target; null clears"),
  z.object({ type: z.literal("press"), at, target: z.string() }).describe("Momentary pressed button"),
]);

const appSchema = z.object({
  name: z.string().default("Telegram Lite"),
  category: z
    .string()
    .optional()
    .describe("Category under the name; default Social Networking (CoreTypes' localised category name)"),
  ratings: z.number().int().min(0).default(26),
  rating: z.number().min(0).max(5).default(4.4),
  age: z.string().default("13+"),
  chart: z.number().int().min(1).default(11),
  developer: z.string().default("Telegram FZ-LLC"),
  language: z.string().default("EN"),
  sizeMb: z.number().default(609.1),
  version: z.string().default("7.4.7"),
  weeksAgo: z.number().int().min(0).default(2),
  notes: z.string().default("— Bug fixes and other minor improvements"),
});

export const appStoreSchema = z.object({
  width: z.number().min(900).default(A.windowW).describe("Window width in points (reference: 1180)"),
  height: z.number().min(560).default(A.windowH).describe("Window height in points (reference: 724)"),
  scale: z.number().positive().default(1).describe("Uniform scale of the whole window"),
  shadow: z.boolean().default(true).describe("Draw the macOS window shadow"),
  active: z.boolean().default(true).describe("Key window: coloured traffic lights"),
  locale: z.enum(MAC_LOCALES).default("en").describe("Interface language: en or ru (macOS's own strings)"),
  tab: z.enum(TABS).default("discover").describe("Selected sidebar tab"),
  account: z.string().default("Alex Morgan").describe("Name in the account row (a demo name; initials avatar)"),
  app: appSchema.prefault({}).describe("The product page's facts (defaults: the Telegram Lite page of 2026-12-19)"),
  ageCaption: z.string().default("Years").describe("Caption under the age (served by the store; no Mac string)"),
  languageCaption: z.string().default("+ 6 More").describe("Caption under the language (served by the store)"),
  previews: z
    .array(z.string())
    .default([])
    .describe(
      "The Preview row's screenshots in the store's order: public/ paths (e.g. shared/app-store/<app>/screen-1.jpg, synced by pnpm assets:sync --family app-store) or URLs. Empty, or a file not in public/: drawn placeholders",
    ),
  icon: z
    .string()
    .optional()
    .describe(
      "The app's real icon (a 512 px App Store PNG with its transparent margin): a public/ path or URL; none: a drawn icon",
    ),
  offer: z
    .enum(["get", "waiting", "progress", "open"])
    .default("get")
    .describe("Offer button at frame 0: Get, the waiting ring, the download ring, Open"),
  progress: z.number().min(0).max(1).default(0).describe("Download ring fill when offer is 'progress'"),
  hover: z.string().optional().describe("Initial hover target"),
  script: z.array(appStoreEventSchema).default([]).describe("Timed events (30 fps), applied in order of `at`"),
});

export type AppStoreProps = z.input<typeof appStoreSchema>;
export const appStoreDefaults: z.output<typeof appStoreSchema> = appStoreSchema.parse({});
type Parsed = z.output<typeof appStoreSchema>;

const toInput = (p: Parsed): AppStoreInput => ({
  offer: p.offer,
  progress: p.progress,
  hover: p.hover,
  script: p.script as AppStoreInput["script"],
});

const C = {
  sidebar: "#26272B",
  main: "#212123",
  pill: "#3F4044",
  field: "#35363A",
  divider: "#373739",
  text: "#F2F2F4",
  grey: "#8A8A8E",
  head: "#5E5E62",
  blue: "#3777F3",
  link: "#4C8DF8",
  glass: "#444446",
};

// ---------- layout ----------

/**
 * Boxes `[x, y, w, h]` in CSS pixels from the window's top-left at `frame`: window, close, minimize, zoom, search,
 * tab.<discover|…|updates>, account, back, share, icon, offer (Get, ring or Open as drawn), versionHistory, preview.
 */
export const appStoreLayout = (props: AppStoreProps = {}, frame = 0): Record<string, Box> => {
  const p = appStoreSchema.parse(props);
  const s = resolveAppStore(toInput(p), frame);
  const k = p.scale;
  const out: Record<string, Box> = {};
  const put = (name: string, b: Box) => {
    out[name] = [b[0] * k, b[1] * k, b[2] * k, b[3] * k];
  };
  put("window", [0, 0, p.width, p.height]);
  ["close", "minimize", "zoom"].forEach((n, i) => put(n, [19 + 23 * i, 19, 14, 14]));
  put("search", A.search);
  TABS.forEach((t, i) => put(`tab.${t}`, [A.tabs.pill[0], tabCy(i) - 19, A.tabs.pill[1], A.tabs.pill[2]]));
  put("account", [10, A.account.cy - 22, 200, 44]);
  put("back", [A.back.cx - 18, A.back.cy - 18, 36, 36]);
  put("share", [p.width - (A.windowW - A.share.cx) - 18, A.share.cy - 18, 36, 36]);
  put("icon", A.icon);
  put("offer", offerBox(s.offer, p.locale));
  const right = p.width - (A.windowW - A.content.right);
  const vh = Math.ceil(textWidth(textOf(T.versionHistory, p.locale), 15) + 4);
  put("versionHistory", [right - 5 - vh, A.whatsNewCy - 10, vh, 22]);
  put("preview", [A.content.left, A.shots.top, right - A.content.left, p.height - A.shots.top]);
  return out;
};

const textWidth = (text: string, size: number, weight = 400) => measure(text, face(size, weight));

// ---------- real artwork ----------

const isUrl = (src: string) => /^(https?:|file:|data:|blob:|\.{0,2}\/)/.test(src);

/**
 * The image's URL, or null when a public/ path is not there: in the Studio and the renderer the bundle lists public/
 * (getStaticFiles), so a missing file falls back to the drawing instead of failing the render. Where no list exists
 * (the Player, the walkthrough host) the path is trusted.
 */
const resolveArt = (src: string | undefined): string | null => {
  if (!src) return null;
  if (isUrl(src)) return src;
  const clean = src.replace(/^\/+/, "");
  let listed: { name: string }[] = [];
  try {
    listed = getStaticFiles() ?? [];
  } catch {
    listed = [];
  }
  if (listed.length > 0 && !listed.some((f) => f.name === clean)) return null;
  return staticFile(clean);
};

/** The App Store icon PNG carries a transparent margin: its tile fills 422 of 512 px, from (45, 50). */
const ICON_ART = { size: 512, tile: 422, x: 45, y: 50 };

// ---------- drawing ----------

const Glass: React.FC<{ cx: number; cy: number; d: number; children: React.ReactNode }> = ({ cx, cy, d, children }) => (
  <div
    style={{
      ...abs(cx - d / 2, cy - d / 2, d, d),
      borderRadius: "50%",
      background: C.glass,
      boxShadow: "inset 0 0.5px 0 rgba(255,255,255,0.18), 0 0 0 0.5px rgba(0,0,0,0.5), 0 2px 6px rgba(0,0,0,0.25)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    {children}
  </div>
);

const Sidebar: React.FC<{ p: Parsed }> = ({ p }) => {
  const initials = p.account
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <>
      <div
        style={{
          ...abs(0, 0, A.sidebarW, p.height),
          background: "linear-gradient(180deg, #27282C 0%, #24262B 55%, #1D2129 100%)",
        }}
      />
      <div style={{ ...abs(A.sidebarW - 1, 0, 1, p.height), background: "#2F3034" }} />
      <div style={{ ...abs(...A.search), borderRadius: A.search[3] / 2, background: C.field }}>
        <div style={{ position: "absolute", left: 9, top: 7 }}>
          <SearchGlyph />
        </div>
        <Label x={28} cy={A.search[3] / 2} size={13} color="#9A9A9E">
          {textOf(T.search, p.locale)}
        </Label>
      </div>
      {TABS.map((t, i) => {
        const cy = tabCy(i);
        const sel = p.tab === t;
        return (
          <React.Fragment key={t}>
            {sel ? (
              <div
                style={{
                  ...abs(A.tabs.pill[0], cy - 19, A.tabs.pill[1], A.tabs.pill[2]),
                  borderRadius: 10,
                  background: C.pill,
                }}
              />
            ) : null}
            <div style={{ position: "absolute", left: A.tabs.iconCx - 10, top: cy - 10 }}>
              <SidebarTab name={t} />
            </div>
            <Label x={A.tabs.textX} cy={cy} size={13.5} weight={600} color={C.text}>
              {textOf(T[t], p.locale)}
            </Label>
          </React.Fragment>
        );
      })}
      <div
        style={{
          ...abs(A.account.cx - A.account.d / 2, A.account.cy - A.account.d / 2, A.account.d, A.account.d),
          borderRadius: "50%",
          background: "linear-gradient(180deg, #A5A9B4 0%, #7B7F8A 100%)",
        }}
      >
        <Label x={A.account.d / 2} cy={A.account.d / 2 + 0.5} size={14} weight={600} anchor="center" color="#FFFFFF">
          {initials}
        </Label>
      </div>
      <Label x={A.account.textX} cy={A.account.cy} size={13} weight={600} color={C.text} maxWidth={150}>
        {p.account}
      </Label>
    </>
  );
};

const OfferButton: React.FC<{ p: Parsed; s: AppStoreState }> = ({ p, s }) => {
  const [x, y, w, h] = offerBox(s.offer, p.locale);
  const pressed = s.pressed === "offer" ? s.pressT : 0;
  if (s.offer === "waiting" || s.offer === "progress") {
    const r = 12.5;
    const c = 2 * Math.PI * r;
    const waiting = s.offer === "waiting";
    const arc = waiting ? 0.28 : s.progress;
    const rotate = waiting ? (s.spin * 14) % 360 : 0;
    return (
      <svg style={{ position: "absolute", left: x, top: y }} width={w} height={h} viewBox="0 0 30 30">
        <circle cx="15" cy="15" r={r} fill="none" stroke="#3A3A3C" strokeWidth={2.6} />
        <circle
          cx="15"
          cy="15"
          r={r}
          fill="none"
          stroke={C.blue}
          strokeWidth={2.6}
          strokeLinecap={waiting ? "round" : "butt"}
          strokeDasharray={`${c * arc} ${c}`}
          transform={`rotate(${-90 + rotate} 15 15)`}
        />
        {waiting ? null : <rect x="11" y="11" width="8" height="8" rx="1.6" fill={C.blue} />}
      </svg>
    );
  }
  const word = s.offer === "open" ? textOf(T.open, p.locale) : textOf(T.get, p.locale);
  return (
    <div
      style={{
        ...abs(x, y, w, h),
        borderRadius: h / 2,
        background: C.blue,
        filter: pressed ? `brightness(${1 - 0.2 * pressed})` : s.hover === "offer" ? "brightness(1.08)" : undefined,
      }}
    >
      <Label x={w / 2} cy={h / 2} size={15} weight={600} anchor="center" color="#FFFFFF">
        {word}
      </Label>
    </div>
  );
};

const Badge: React.FC<{ cx: number; head: string; value?: React.ReactNode; caption: React.ReactNode }> = ({
  cx,
  head,
  value,
  caption,
}) => (
  <>
    <Label x={cx} cy={A.badges.headCy} size={11} weight={600} anchor="center" color={C.head} letterSpacing={0.4}>
      {head.toLocaleUpperCase()}
    </Label>
    {typeof value === "string" ? (
      <Label x={cx} cy={A.badges.valueCy} size={19} weight={700} anchor="center" color={C.grey}>
        {value}
      </Label>
    ) : (
      value
    )}
    {typeof caption === "string" ? (
      <Label x={cx} cy={A.badges.captionCy} size={12} anchor="center" color={C.grey}>
        {caption}
      </Label>
    ) : (
      caption
    )}
  </>
);

const Shot: React.FC<{ x: number; y: number; w: number; h: number; dark: boolean }> = ({ x, y, w, h, dark }) => {
  // a drawn stand-in for a store screenshot: a chat window on a coloured backdrop
  const wx = w * 0.09;
  const wy = h * 0.05;
  const ww = w * 0.82;
  const wh = h * 0.78;
  const line = dark ? "#2E3B50" : "#E4ECF5";
  return (
    <div
      style={{
        ...abs(x, y, w, h),
        borderRadius: 4,
        overflow: "hidden",
        background: dark
          ? "linear-gradient(160deg, #1E2B4A 0%, #111A33 100%)"
          : "linear-gradient(160deg, #6FB6F7 0%, #3E86E6 100%)",
      }}
    >
      <div
        style={{
          ...abs(wx, wy, ww, wh),
          borderRadius: 6,
          background: dark ? "#16202F" : "#FFFFFF",
          boxShadow: "0 6px 20px rgba(0,0,0,0.25)",
        }}
      >
        <div
          style={{ ...abs(0, 0, ww * 0.32, wh), background: dark ? "#1B2638" : "#F5F7FA", borderRadius: "6px 0 0 6px" }}
        />
        {Array.from({ length: 9 }, (_, i) => (
          <React.Fragment key={i}>
            <div
              style={{
                ...abs(8, 18 + (i * (wh - 24)) / 9, 12, 12),
                borderRadius: "50%",
                background: ["#F2A65A", "#6CC3F2", "#9B8CF2", "#62D29A", "#F27C9B"][i % 5],
              }}
            />
            <div style={{ ...abs(26, 20 + (i * (wh - 24)) / 9, ww * 0.18, 3), borderRadius: 2, background: line }} />
            <div
              style={{
                ...abs(26, 26 + (i * (wh - 24)) / 9, ww * 0.12, 2.5),
                borderRadius: 2,
                background: line,
                opacity: 0.7,
              }}
            />
          </React.Fragment>
        ))}
        <div
          style={{
            ...abs(ww * 0.32, 0, ww * 0.68, wh),
            background: dark
              ? "linear-gradient(180deg, #1A2A44, #0F1A2E)"
              : "linear-gradient(180deg, #CFE6C6, #B9D9AE)",
            borderRadius: "0 6px 6px 0",
          }}
        />
        {[0.2, 0.36, 0.52].map((t, i) => (
          <div
            key={t}
            style={{
              ...abs(ww * (i % 2 ? 0.62 : 0.36), wh * t, ww * 0.26, 14),
              borderRadius: 7,
              background: i % 2 ? (dark ? "#2B5278" : "#E2FFC7") : dark ? "#22303F" : "#FFFFFF",
            }}
          />
        ))}
      </div>
    </div>
  );
};

const Page: React.FC<{ p: Parsed; s: AppStoreState }> = ({ p, s }) => {
  const L = p.locale;
  const a = p.app;
  const left = A.content.left;
  const right = p.width - (A.windowW - A.content.right);
  const n = 6;
  const cx = (i: number) => badgeCx(i, n, left, right);
  const category = a.category ?? textOf(T.socialNetworking, L);
  const shots = p.previews.map(resolveArt).filter((src): src is string => src !== null);
  const icon = resolveArt(p.icon);
  const iconScale = A.icon[2] / ICON_ART.tile;
  return (
    <>
      <div style={{ ...abs(A.sidebarW, 0, p.width - A.sidebarW, p.height), background: C.main }} />
      <Glass cx={A.back.cx} cy={A.back.cy} d={A.back.d}>
        <BackGlyph />
      </Glass>
      <Glass cx={p.width - (A.windowW - A.share.cx)} cy={A.share.cy} d={A.share.d}>
        <ShareGlyph />
      </Glass>
      {icon ? (
        <Img
          src={icon}
          style={{
            position: "absolute",
            left: A.icon[0] - ICON_ART.x * iconScale,
            top: A.icon[1] - ICON_ART.y * iconScale,
            width: ICON_ART.size * iconScale,
            height: ICON_ART.size * iconScale,
          }}
        />
      ) : (
        <div style={{ position: "absolute", left: A.icon[0], top: A.icon[1] }}>
          <PlaneIcon size={A.icon[2]} />
        </div>
      )}
      <Label x={A.nameX} cy={A.nameCy} size={24} weight={700} color={C.text} maxWidth={right - A.nameX}>
        {a.name}
      </Label>
      <Label x={A.nameX} cy={A.categoryCy} size={15} color={C.grey}>
        {category}
      </Label>
      <OfferButton p={p} s={s} />
      {A.dividers.map((y) => (
        <div key={y} style={{ ...abs(left, y, right - left, 1), background: C.divider }} />
      ))}
      <Badge
        cx={cx(0)}
        head={ratingsCaption(a.ratings, L)}
        value={decimal(a.rating, L)}
        caption={
          <div style={{ position: "absolute", left: cx(0) - 31, top: A.badges.captionCy - 5 }}>
            <Stars value={a.rating} />
          </div>
        }
      />
      <Badge cx={cx(1)} head={textOf(T.ageRating, L)} value={a.age} caption={p.ageCaption} />
      <Badge cx={cx(2)} head={textOf(T.chart, L)} value={chartValue(a.chart, L)} caption={category} />
      <Badge
        cx={cx(3)}
        head={textOf(T.developer, L)}
        value={
          <div style={{ position: "absolute", left: cx(3) - 11, top: A.badges.valueCy - 11 }}>
            <DeveloperGlyph />
          </div>
        }
        caption={a.developer}
      />
      <Badge cx={cx(4)} head={textOf(T.language, L)} value={a.language} caption={p.languageCaption} />
      <Badge cx={cx(5)} head={textOf(T.size, L)} value={decimal(a.sizeMb, L)} caption={textOf(T.megabytes, L)} />
      <Label x={left + 2} cy={A.whatsNewCy} size={22} weight={700} color={C.text}>
        {textOf(T.whatsNew, L)}
      </Label>
      <Label
        x={right - 5}
        cy={A.whatsNewCy + 2}
        size={15}
        anchor="right"
        color={s.hover === "versionHistory" ? "#6AA3FA" : C.link}
      >
        {textOf(T.versionHistory, L)}
      </Label>
      <Label x={left + 2} cy={A.notesCy} size={13} color="#CFCFD2" maxWidth={right - left - 160}>
        {a.notes}
      </Label>
      <Label x={right - 3} cy={A.notesCy} size={13} anchor="right" color={C.grey}>
        {weeksAgo(a.weeksAgo, L)}
      </Label>
      <Label x={right - 3} cy={A.notesCy + 20} size={13} anchor="right" color={C.grey}>
        {versionLine(a.version, L)}
      </Label>
      <Label x={left + 2} cy={A.previewCy} size={22} weight={700} color={C.text}>
        {textOf(T.preview, L)}
      </Label>
      {Array.from({ length: Math.max(3, shots.length) }, (_, i) => {
        const x = left + i * (A.shots.w + A.shots.gap);
        if (x >= p.width) return null;
        const h = A.shots.w * 0.625; // the store's 16:10 Mac screenshots
        const src = shots[i];
        if (shots.length && !src) return null;
        return src ? (
          <Img
            key={i}
            src={src}
            style={{ ...abs(x, A.shots.top, A.shots.w, h), objectFit: "cover", borderRadius: 4, display: "block" }}
          />
        ) : (
          <Shot key={i} x={x} y={A.shots.top} w={A.shots.w} h={h} dark={i % 2 === 1} />
        );
      })}
    </>
  );
};

export const AppStore: React.FC<AppStoreProps> = (raw) => {
  const frame = useCurrentFrame();
  const p = appStoreSchema.parse(raw);
  const s = resolveAppStore(toInput(p), frame);
  return (
    <WindowFrame width={p.width} height={p.height} scale={p.scale} shadow={p.shadow} background={C.main}>
      <Page p={p} s={s} />
      <Sidebar p={p} />
      <TrafficLights active={p.active} />
    </WindowFrame>
  );
};
