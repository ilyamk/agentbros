import React from "react";
import { loadFont as loadFigtree } from "@remotion/google-fonts/Figtree";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadLato } from "@remotion/google-fonts/Lato";
import { loadFont as loadFranklin } from "@remotion/google-fonts/LibreFranklin";
import { Glyph } from "./glyphs";

/**
 * Pages drawn from measurements: every item carries the box, text, colour and icon the live page had at 1440 x 813 CSS
 * pixels, so a page is data (`sites/<site>.ts`), not hand-placed JSX.
 */
export type Box = [number, number, number, number];
type Side = [number, string] | 0;

export type Item = {
  r: number[];
  t?: string;
  /** Text in runs: [text, colour?, weight?]. */
  runs?: (string | number)[][];
  s?: number;
  l?: number;
  w?: number;
  c?: string;
  ls?: number;
  a?: string;
  /** Text padding: top, right, bottom, left. */
  p?: number[];
  bg?: string;
  bd?: (number | (string | number)[])[];
  sh?: string;
  rad?: string;
  op?: number;
  /** Index of a measured vector icon. */
  i?: number;
  /** A drawn glyph, for icons the page serves as pictures. */
  g?: string;
  id?: string;
  /** Screen a click opens. */
  go?: string | null;
  hit?: number[];
  /** 1: one line, centred in its box; 0: wraps although the box is a line high. Unset: by the box height. */
  m?: number;
  z?: number;
  /** 1: moves with the page's scroll. */
  y?: number;
};

export type Shape = { d?: string; f?: string; eo?: boolean; st?: string; w?: number; raw?: string };
/** `items` index the site's shared list: a dialog and the page behind it repeat across screens. */
export type Screen = {
  url: string;
  bg: string;
  items: number[];
  /** How far the page scrolls, in CSS pixels; unset: it does not. */
  scroll?: number;
};
export type Site = {
  fonts: { main: string; alt?: string; altFrom?: string };
  icons: { v: string; p: Shape[] }[];
  items: Item[];
  screens: Record<string, Screen>;
};

const latin = { subsets: ["latin"] as "latin"[] };
const SYSTEM = `-apple-system, "SF Pro Text", "Helvetica Neue", Arial, sans-serif`;
/** Each face loads when a page that uses it is first drawn: the whole library is imported by every render. */
const FACES: Record<string, () => string> = {
  system: () => SYSTEM,
  // Open stand-ins for the sites' own faces: Meta's Optimistic, X's Chirp.
  figtree: () => `${loadFigtree("normal", { weights: ["400", "500", "600", "700"], ...latin }).fontFamily}, sans-serif`,
  franklin: () => `${loadFranklin("normal", { weights: ["400", "500", "700"], ...latin }).fontFamily}, sans-serif`,
  inter: () => `${loadInter("normal", { weights: ["400", "500"], ...latin }).fontFamily}, sans-serif`,
  lato: () => `${loadLato("normal", { weights: ["300", "400"], ...latin }).fontFamily}, sans-serif`,
};
const loaded: Record<string, string> = {};

export const fontOf = (site: Site, screen: Screen): string => {
  const name = site.fonts.altFrom && screen.url.includes(site.fonts.altFrom) ? site.fonts.alt! : site.fonts.main;
  return (loaded[name] ??= FACES[name]!());
};

const attr = (raw: string, name: string) => Number(new RegExp(`${name}[=: ]?([-\\d.]+)`).exec(raw)?.[1] ?? 0);

const Icon: React.FC<{ icon: Site["icons"][number]; w: number; h: number; color?: string }> = ({
  icon,
  w,
  h,
  color,
}) => (
  <svg width={w} height={h} viewBox={icon.v} style={{ display: "block" }}>
    {icon.p.map((s, k) => {
      const paint = {
        fill: s.f && s.f !== "none" ? (icon.p.length === 1 && color ? color : s.f) : s.f === "none" ? "none" : color,
        stroke: s.st && s.st !== "none" ? s.st : undefined,
        strokeWidth: s.w,
        strokeLinecap: "round" as const,
        strokeLinejoin: "round" as const,
      };
      if (s.d) return <path key={k} d={s.d} fillRule={s.eo ? "evenodd" : undefined} {...paint} />;
      if (s.raw?.startsWith("circle"))
        return <circle key={k} cx={attr(s.raw, "cx")} cy={attr(s.raw, "cy")} r={attr(s.raw, " r")} {...paint} />;
      if (s.raw?.startsWith("rect"))
        return (
          <rect
            key={k}
            x={attr(s.raw, " x")}
            y={attr(s.raw, " y")}
            width={attr(s.raw, "width")}
            height={attr(s.raw, "height")}
            rx={attr(s.raw, "rx")}
            {...paint}
          />
        );
      return null;
    })}
  </svg>
);

const side = (b: Item["bd"], k: number): string | undefined => {
  const s = b?.[k] as Side | undefined;
  return s ? `${s[0]}px solid ${s[1]}` : undefined;
};

/** SF tracking the live pages show and Chrome's headless shell leaves out, in px per glyph, by font size. */
const systemTracking = (size: number): number =>
  size <= 12 ? 0 : size < 20 ? -0.08 * (size - 12) : size < 24 ? -0.7 : size < 30 ? -0.95 : -1;

export const ItemView: React.FC<{
  item: Item;
  site: Site;
  font: string;
  text?: string;
  lit?: "hover" | "press";
  scroll?: number;
}> = ({ item: it, site, font, text, lit, scroll = 0 }) => {
  const [x, top, w, h] = it.r as Box;
  const y = it.y ? top - scroll : top;
  const label = text ?? it.t;
  const pad = it.p ?? [0, 0, 0, 0];
  const line = it.l ?? 20;
  const inner = h - pad[0]! - pad[2]!;
  const single = it.m === undefined ? inner < line * 1.6 : it.m === 1;
  const centred = single || it.m === 0;
  const tracking = it.ls ?? (font === SYSTEM ? systemTracking(it.s ?? 15) : undefined);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: w,
        height: h,
        boxSizing: "border-box",
        background: it.bg,
        borderTop: side(it.bd, 0),
        borderRight: side(it.bd, 1),
        borderBottom: side(it.bd, 2),
        borderLeft: side(it.bd, 3),
        borderRadius: it.rad,
        boxShadow: it.sh,
        opacity: it.op,
        filter: lit && (it.bg || it.t) ? `brightness(${lit === "press" ? 0.85 : 1.12})` : undefined,
      }}
    >
      {it.i !== undefined ? <Icon icon={site.icons[it.i]!} w={w} h={h} color={it.c} /> : null}
      {it.g ? <Glyph name={it.g} w={w} h={h} color={it.c} /> : null}
      {label ? (
        <div
          style={{
            position: "absolute",
            left: pad[3],
            top: single ? pad[0]! + inner / 2 - line / 2 : centred ? pad[0]! + inner / 2 : pad[0],
            transform: centred && !single ? "translateY(-50%)" : undefined,
            // A hair of slack: the measured width is the text's own, rounded.
            width: w - pad[1]! - pad[3]! + (single ? 0 : 2),
            whiteSpace: single ? "pre" : "pre-line",
            display: single && it.a ? "flex" : undefined,
            justifyContent: it.a === "center" ? "center" : it.a === "right" ? "flex-end" : undefined,
            textAlign: it.a === "center" ? "center" : it.a === "right" ? "right" : undefined,
            fontFamily: font,
            fontSize: it.s,
            lineHeight: `${line}px`,
            fontWeight: it.w,
            letterSpacing: tracking,
            color: it.c,
          }}
        >
          {it.runs
            ? it.runs.map(([t, c, fw], k) => (
                <span key={k} style={{ color: c as string | undefined, fontWeight: fw as number | undefined }}>
                  {t}
                </span>
              ))
            : label}
        </div>
      ) : null}
    </div>
  );
};
