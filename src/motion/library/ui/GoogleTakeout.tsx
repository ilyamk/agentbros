import React from "react";
import { useCurrentFrame } from "remotion";
import { loadFont as loadGoogleSans } from "@remotion/google-fonts/GoogleSans";
import { loadFont as loadRoboto } from "@remotion/google-fonts/Roboto";
import { z } from "zod";
import { TAKEOUT_LABELS, TAKEOUT_LOCALES, type Product } from "./takeout/labels";
import { Material, ProductGlyph } from "./takeout/icons";
import { TK, resolveTakeout, takeoutDoc, type RowBox, type TakeoutEvent } from "./takeout/model";

/**
 * GoogleTakeout: a pixel-faithful replica of takeout.google.com (the page only, no browser window), rebuilt at 1:1 from
 * measurements and screenshots of the live page dated 2026-12-25 (1440 x 813 CSS px, English and Russian).
 *
 * - Step 1: the product list with its counter, Deselect all, each row's checkbox and format buttons, Next step. The
 *   list is shortened to the first rows, the rows round Mail and the last ones; every row is the page's own.
 * - Step 2: destination, frequency, file type and size (the size list opens), Create export.
 * - What follows Create export was never captured, so the button only presses.
 * - Motion is a frame-pure `script` (30 fps). `googleTakeoutLayout(props, frame)` returns the boxes in view.
 */

type Box = [number, number, number, number];

const at = z.number().min(0).describe("Frame (30 fps) at which the event happens");

export const googleTakeoutEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("deselect"), at }).describe("Deselect all (Select all when nothing is selected)"),
  z.object({ type: z.literal("toggle"), at, product: z.string() }).describe("Tick or untick a product row"),
  z.object({ type: z.literal("next"), at }).describe("Next step: the options open"),
  z.object({ type: z.literal("openSize"), at }).describe("Open or close the file size list"),
  z.object({ type: z.literal("pickSize"), at, index: z.number().int().min(0).max(4) }).describe("1, 2, 4, 10, 50 GB"),
  z
    .object({
      type: z.literal("scroll"),
      at,
      to: z.union([z.number(), z.string()]),
      duration: z.number().min(1).optional(),
    })
    .describe('Scroll to a row id ("mail"), "end" or pixels'),
  z.object({ type: z.literal("hover"), at, target: z.string().nullable() }),
  z.object({ type: z.literal("press"), at, target: z.string() }).describe("Momentary pressed button"),
]);

export const googleTakeoutSchema = z.object({
  width: z.number().min(1100).default(1440).describe("Page width in CSS pixels (reference: 1440)"),
  height: z.number().min(500).default(813).describe("Page height in CSS pixels (reference: 813)"),
  scale: z.number().positive().default(1),
  locale: z.enum(TAKEOUT_LOCALES).default("en").describe("The page's own language"),
  initials: z.string().max(2).default("A").describe("Letter in the demo account's avatar"),
  script: z.array(googleTakeoutEventSchema).default([]).describe("Timed events (30 fps)"),
});

export type GoogleTakeoutProps = z.input<typeof googleTakeoutSchema>;
export const googleTakeoutDefaults: z.output<typeof googleTakeoutSchema> = googleTakeoutSchema.parse({});

const subsets: ("latin" | "cyrillic")[] = ["latin", "cyrillic"];
// Loaded when the page is first drawn: the whole library is imported by every render.
let sansFamily: string | undefined;
let robotoFamily: string | undefined;
const sans = () =>
  (sansFamily ??= `${loadGoogleSans("normal", { weights: ["400", "500"], subsets }).fontFamily}, Arial, sans-serif`);
const roboto = () =>
  (robotoFamily ??= `${loadRoboto("normal", { weights: ["400", "500"], subsets }).fontFamily}, Arial, sans-serif`);

const C = {
  ink: "#3c4043",
  blue: "#1a73e8",
  action: "#0b57d0",
  link: "#2962ff",
  line: "#dadce0",
  soft: "#444746",
  muted: "#5f6368",
  off: "rgba(60,64,67,0.38)",
};
const RAISED = "rgba(60,64,67,0.3) 0 1px 2px 0, rgba(60,64,67,0.15) 0 1px 3px 1px";

const T: React.FC<{
  x: number;
  y: number;
  w?: number;
  s?: number;
  l?: number;
  weight?: number;
  c?: string;
  ls?: number;
  font?: string;
  right?: boolean;
  children: React.ReactNode;
}> = ({ x, y, w, s = 14, l = 20, weight = 400, c = C.ink, ls = 0, font = sans(), right, children }) => (
  <div
    style={{
      position: "absolute",
      left: right ? undefined : x,
      right: right ? x : undefined,
      top: y,
      width: w,
      whiteSpace: "pre",
      fontFamily: font,
      fontSize: s,
      lineHeight: `${l}px`,
      fontWeight: weight,
      color: c,
      letterSpacing: ls,
    }}
  >
    {children}
  </div>
);

const R: React.FC<{ b: Box; style?: React.CSSProperties; children?: React.ReactNode }> = ({ b, style, children }) => (
  <div
    style={{
      position: "absolute",
      left: b[0],
      top: b[1],
      width: b[2],
      height: b[3],
      boxSizing: "border-box",
      ...style,
    }}
  >
    {children}
  </div>
);

const Check: React.FC<{ x: number; y: number; on: boolean }> = ({ x, y, on }) => (
  <R
    b={[x, y, 18, 18]}
    style={{ borderRadius: 2, border: `2px solid ${on ? C.blue : C.muted}`, background: on ? C.blue : undefined }}
  >
    {on ? (
      <svg width={14} height={14} viewBox="0 0 24 24" style={{ display: "block" }}>
        <path d="M1.73,12.91 8.1,19.28 22.79,4.59" fill="none" stroke="#fff" strokeWidth={3.12} />
      </svg>
    ) : null}
  </R>
);

const Chip: React.FC<{ icon: "file" | "list"; on: boolean; children: string }> = ({ icon, on, children }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      height: 32,
      boxSizing: "border-box",
      border: `1px solid ${on ? C.line : "rgba(60,64,67,0.12)"}`,
      borderRadius: 16,
      padding: "0 15px 0 11px",
      fontFamily: sans(),
      fontSize: 14,
      fontWeight: 500,
      letterSpacing: 0.15,
      color: on ? C.blue : C.off,
      whiteSpace: "pre",
    }}
  >
    <Material name={icon} size={18} color={on ? C.blue : C.off} />
    <span style={{ marginLeft: 8 }}>{children}</span>
  </div>
);

const Row: React.FC<{ box: RowBox; first: boolean; on: boolean; more: string }> = ({ box, first, on, more }) => {
  const row: Product = box.row;
  return (
    <>
      {first ? null : <R b={[TK.rowX, box.border, TK.rowW, 1]} style={{ background: C.line }} />}
      <R b={[TK.rowX, box.title, 32, 32]}>
        <ProductGlyph icon={row.icon} />
      </R>
      <T x={471} y={box.title} weight={500} ls={0.25}>
        {row.title}
      </T>
      {row.lines.map((line, i) => (
        <T key={line} x={471} y={box.title + 20 + 20 * i} ls={0.2} font={roboto()}>
          {line}
          {row.more && i === row.lines.length - 1 ? (
            <>
              {" "}
              <span style={{ color: C.link, textDecoration: "underline" }}>{more}</span>
            </>
          ) : null}
        </T>
      ))}
      <Check x={980} y={box.title + 25} on={on} />
      {row.note ? (
        <>
          <R b={[TK.rowX, box.note, TK.rowW, 68]} style={{ background: "#e8f0fe", borderRadius: 8 }} />
          <R b={[455, box.note + 14, 24, 24]}>
            <Material name="info" size={24} color={C.blue} />
          </R>
          {row.note.map((line, i) => (
            <T key={line} x={495} y={box.note + 14 + 20 * i} ls={0.2} font={roboto()}>
              {line}
            </T>
          ))}
        </>
      ) : null}
      <div style={{ position: "absolute", left: TK.rowX, top: box.chips, display: "flex" }}>
        <Chip icon="file" on={on}>
          {row.formats}
        </Chip>
        {row.data ? (
          <Chip icon="list" on={on}>
            {row.data}
          </Chip>
        ) : null}
      </div>
    </>
  );
};

const StepHead: React.FC<{ y: number; n: string; title: string; counter?: string; tone?: "on" | "off" | "done" }> = ({
  y,
  n,
  title,
  counter,
  tone = "on",
}) => (
  <>
    {tone === "done" ? (
      <R b={[417, y + 19, 20, 20]} style={{ borderRadius: 10, background: "#d2e3fc" }}>
        <svg width={20} height={20} viewBox="0 0 24 24" style={{ display: "block" }}>
          <path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" fill={C.blue} />
        </svg>
      </R>
    ) : (
      <R
        b={[415, y + 20, 24, 24]}
        style={{
          borderRadius: 14,
          border: `1px solid ${tone === "on" ? "#d2e3fc" : C.line}`,
          color: tone === "on" ? C.blue : C.muted,
          fontFamily: sans(),
          fontSize: 14,
          fontWeight: 500,
          lineHeight: "22px",
          textAlign: "center",
        }}
      >
        {n}
      </R>
    )}
    <T x={463} y={y + 20} s={16} l={24} weight={500} ls={0.1} c={tone === "off" ? C.muted : C.ink}>
      {title}
    </T>
    {counter ? (
      <T x={415} right y={y + 22} weight={500} ls={0.25}>
        {counter}
      </T>
    ) : null}
  </>
);

const Select: React.FC<{ b: Box; open?: boolean; children: string }> = ({ b, open, children }) => (
  <R b={b} style={{ border: open ? "2px solid #c4c7c5" : `1px solid ${C.line}`, borderRadius: 4, background: "#fff" }}>
    <T x={open ? 14 : 15} y={open ? 10 : 11} s={16} l={24} c="#1f1f1f">
      {children}
    </T>
    <svg
      width={10}
      height={5}
      viewBox="0 0 10 5"
      style={{ position: "absolute", right: 18, top: 21, transform: open ? "scaleY(-1)" : undefined }}
    >
      <path d="M0 0h10L5 5z" fill="#9aa0a6" />
    </svg>
  </R>
);

const Button: React.FC<{ right: number; y: number; pressed: boolean; hover: boolean; children: string }> = ({
  right,
  y,
  pressed,
  hover,
  children,
}) => (
  <div
    style={{
      position: "absolute",
      right,
      top: y,
      height: 40,
      padding: "0 24px",
      borderRadius: 20,
      background: pressed ? "#0a4bb5" : hover ? "#1f64d6" : C.action,
      color: "#fff",
      fontFamily: sans(),
      fontSize: 14,
      fontWeight: 500,
      lineHeight: "40px",
      whiteSpace: "pre",
    }}
  >
    {children}
  </div>
);

/** Button widths on the page per language, for the layout. */
const WIDTHS = { en: { deselect: 100.5, next: 110, create: 138.7 }, ru: { deselect: 137.5, next: 90.3, create: 162 } };

/**
 * Boxes `[x, y, w, h]` in CSS pixels from the page's top-left at `frame`, only parts in view: deselectAll, product.<id>
 * (its checkbox), row.<id>, next, destination, frequency.<0..2>, type, size, size.<0..4>, sizeNote, create, note.
 */
export const googleTakeoutLayout = (props: GoogleTakeoutProps = {}, frame = 0): Record<string, Box> => {
  const p = googleTakeoutSchema.parse(props);
  const t = TAKEOUT_LABELS[p.locale];
  const s = resolveTakeout(t, p.script as TakeoutEvent[], frame, p.height);
  const doc = takeoutDoc(t);
  const w = WIDTHS[p.locale];
  const dx = Math.round((p.width - 1440) / 2);
  const out: Record<string, Box> = {};
  const put = (name: string, b: Box, top: number = TK.header + TK.pinned) => {
    const y = b[1] - s.scroll;
    if (y < (s.scroll > doc.card - TK.header ? top : TK.header) || y + b[3] > p.height) return;
    out[name] = [(b[0] + dx) * p.scale, y * p.scale, b[2] * p.scale, b[3] * p.scale];
  };
  out.page = [0, 0, p.width * p.scale, p.height * p.scale];
  out.title = [(448 + dx) * p.scale, 74 * p.scale, 240 * p.scale, 36 * p.scale];
  if (s.step === 1) {
    put("deselectAll", [1009 - w.deselect, doc.card + 92, w.deselect, 40]);
    for (const r of doc.rows) {
      put(`product.${r.row.id}`, [969, r.title + 14, 40, 40]);
      put(`row.${r.row.id}`, [TK.rowX, r.title, TK.rowW, r.end - r.title]);
    }
    put("next", [1025 - w.next, doc.list.footer + 13, w.next, 40]);
    return out;
  }
  const o = doc.options;
  put("destination", [TK.rowX, o.select, TK.rowW, 48]);
  put("note", [TK.rowX, o.link, TK.rowW, 20 * t.linkNote.length]);
  o.radios.forEach((y, i) => put(`frequency.${i}`, [441, y - 4, 400, 28]));
  put("type", [TK.rowX, o.typeSelect, 200, 48]);
  put("size", [TK.rowX, o.sizeSelect, 200, 48]);
  put("create", [1025 - w.create, o.footer + 13, w.create, 40]);
  if (s.sizeOpen) t.sizes.forEach((_, i) => put(`size.${i}`, [TK.rowX, o.sizeSelect + 56 + 40 * i, 200, 40]));
  return out;
};

export const GoogleTakeout: React.FC<GoogleTakeoutProps> = (props) => {
  const frame = useCurrentFrame();
  const p = googleTakeoutSchema.parse(props);
  const t = TAKEOUT_LABELS[p.locale];
  const s = resolveTakeout(t, p.script as TakeoutEvent[], frame, p.height);
  const doc = takeoutDoc(t);
  const o = doc.options;
  const top = s.scroll > 0 ? "#e9eef6" : "#f0f4f9";
  const cardTop = s.step === 1 ? doc.card : o.top;
  const cardEnd = s.step === 1 ? doc.list.cardEnd : o.cardEnd;
  const pinned = cardTop - s.scroll < TK.header && cardEnd - s.scroll > TK.header + TK.pinned;
  const counter = t.selected(s.count);
  const footer = (y: number) => (
    <div style={{ position: "absolute", left: 20 - Math.round((p.width - 1440) / 2), top: y, display: "flex" }}>
      {t.footer.map((label) => (
        <span
          key={label}
          style={{
            padding: "16px 10px",
            fontFamily: roboto(),
            fontSize: 12,
            lineHeight: "16px",
            letterSpacing: 0.1,
            color: C.soft,
            whiteSpace: "pre",
          }}
        >
          {label}
        </span>
      ))}
    </div>
  );
  return (
    <div
      style={{
        position: "relative",
        width: p.width * p.scale,
        height: p.height * p.scale,
        overflow: "hidden",
        WebkitFontSmoothing: "antialiased",
      }}
    >
      <div
        style={{
          position: "absolute",
          width: p.width,
          height: p.height,
          overflow: "hidden",
          background: "#fff",
          transform: p.scale === 1 ? undefined : `scale(${p.scale})`,
          transformOrigin: "0 0",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: Math.round((p.width - 1440) / 2),
            top: -s.scroll,
            width: 1440,
            height: 1,
          }}
        >
          {t.intro.map((line, i) => (
            <T key={line} x={406} y={144 + 28 * i} s={22} l={28} c="rgba(0,0,0,0.87)">
              {line}
            </T>
          ))}
          <T x={406} y={doc.card - 37} s={12} l={16} weight={500} ls={0.87} font={roboto()} c="rgba(0,0,0,0.87)">
            {t.create}
          </T>
          {s.step === 1 ? (
            <>
              <R
                b={[TK.cardX, doc.card, TK.cardW, doc.list.cardEnd - doc.card]}
                style={{ borderRadius: 8, background: "#fff", boxShadow: RAISED }}
              />
              <StepHead y={doc.card} n="1" title={t.step1} counter={counter} />
              <R b={[TK.cardX, doc.card + 63, TK.cardW, 1]} style={{ background: C.line }} />
              <T x={431} y={doc.card + 100} s={16} l={24} weight={500} ls={0.1}>
                {t.products}
              </T>
              <T x={443} right y={doc.card + 102} weight={500} c={C.action}>
                {s.count === 0 ? t.selectAll : t.deselect}
              </T>
              {doc.rows.map((box, i) => (
                <Row key={box.row.id} box={box} first={i === 0} on={s.checked.has(box.row.id)} more={t.more} />
              ))}
              <R b={[TK.cardX, doc.list.footer, TK.cardW, 1]} style={{ background: C.line }} />
              <Button right={415} y={doc.list.footer + 13} pressed={s.pressed === "next"} hover={s.hover === "next"}>
                {t.next}
              </Button>
              <R
                b={[390, doc.list.step2, 660, 66]}
                style={{ border: `1px solid ${C.line}`, borderRadius: "8px 8px 0 0" }}
              />
              <StepHead y={doc.list.step2 + 1} n="2" title={t.step2} tone="off" />
              <R
                b={[390, doc.list.step2 + 66, 660, 65]}
                style={{ border: `1px solid ${C.line}`, borderTop: 0, borderRadius: "0 0 8px 8px" }}
              />
              <T x={415} y={doc.list.step2 + 86} s={16} l={24} weight={500} ls={0.1} c={C.muted}>
                {t.progress}
              </T>
              {footer(doc.list.links)}
            </>
          ) : (
            <>
              <R b={[390, doc.card - 1, 660, 66]} style={{ border: `1px solid ${C.line}`, borderRadius: 8 }} />
              <StepHead y={doc.card} n="1" title={t.step1} counter={counter} tone="done" />
              <R
                b={[TK.cardX, o.top, TK.cardW, o.cardEnd - o.top]}
                style={{ borderRadius: 8, background: "#fff", boxShadow: RAISED }}
              />
              <StepHead y={o.top} n="2" title={t.step2} />
              <R b={[TK.cardX, o.top + 63, TK.cardW, 1]} style={{ background: C.line }} />
              <T x={431} y={o.top + 88} weight={500} c={C.soft}>
                {t.destination}
              </T>
              <T x={431} y={o.transfer} s={12} l={16} ls={0.1} c={C.soft}>
                {t.transfer}
              </T>
              <Select b={[TK.rowX, o.select, TK.rowW, 48]}>{t.byLink}</Select>
              {t.linkNote.map((line, i) => (
                <T key={line[0]!.text} x={431} y={o.link - 2 + 20 * i} c={C.soft}>
                  {line.map((run) => (
                    <span key={run.text} style={{ color: run.link ? C.link : undefined }}>
                      {run.text}
                    </span>
                  ))}
                </T>
              ))}
              <T x={431} y={o.frequency} weight={500} c={C.soft}>
                {t.frequency}
              </T>
              {t.options.map((option, i) => {
                const y = o.radios[i]!;
                return (
                  <React.Fragment key={option.title}>
                    <R
                      b={[445, y, 20, 20]}
                      style={{ borderRadius: 10, border: `2px solid ${i === 0 ? C.blue : C.muted}` }}
                    />
                    {i === 0 ? <R b={[450, y + 5, 10, 10]} style={{ borderRadius: 5, background: C.blue }} /> : null}
                    <T x={483} y={y} ls={0.2} font={roboto()} c="rgba(0,0,0,0.87)">
                      {option.title}
                    </T>
                    <T x={483} y={y + 34} ls={0.2} font={roboto()}>
                      {option.count}
                    </T>
                  </React.Fragment>
                );
              })}
              <T x={431} y={o.type} weight={500} c={C.soft}>
                {t.typeAndSize}
              </T>
              <T x={431} y={o.type + 36} s={12} l={16} ls={0.1} c={C.soft}>
                {t.fileType}
              </T>
              <Select b={[TK.rowX, o.typeSelect, 200, 48]}>{t.zip}</Select>
              <T x={431} y={o.zipNote} c={C.soft}>
                {t.zipNote}
              </T>
              <T x={431} y={o.sizeLabel} s={12} l={16} ls={0.1} c={C.soft}>
                {t.fileSize}
              </T>
              <T x={431} y={o.sizeNote} c={C.soft}>
                {t.sizeNote}
              </T>
              <R b={[TK.cardX, o.footer, TK.cardW, 1]} style={{ background: C.line }} />
              <Button right={415} y={o.footer + 13} pressed={s.pressed === "create"} hover={s.hover === "create"}>
                {t.createExport}
              </Button>
              <R b={[390, o.progress, 660, 66]} style={{ border: `1px solid ${C.line}`, borderRadius: 8 }} />
              <T x={415} y={o.progress + 21} s={16} l={24} weight={500} ls={0.1} c={C.muted}>
                {t.progress}
              </T>
              {footer(o.links)}
              <Select b={[TK.rowX, o.sizeSelect, 200, 48]} open={s.sizeOpen}>
                {t.sizes[s.size]!}
              </Select>
              {s.sizeOpen ? (
                <R
                  b={[TK.rowX, o.sizeSelect + 48, 200, 216]}
                  style={{
                    background: "#fff",
                    borderRadius: 4,
                    boxShadow: "rgba(0,0,0,0.3) 0 1px 2px 0, rgba(0,0,0,0.15) 0 2px 6px 2px",
                  }}
                >
                  {t.sizes.map((size, i) => (
                    <R
                      key={size}
                      b={[0, 8 + 40 * i, 200, 40]}
                      style={{ background: i === s.size ? "#e1e3e1" : s.hover === `size.${i}` ? "#ececec" : undefined }}
                    >
                      <T x={16} y={10} s={16} c="#1f1f1f">
                        {size}
                      </T>
                    </R>
                  ))}
                </R>
              ) : null}
            </>
          )}
        </div>
        {pinned ? (
          <div style={{ position: "absolute", left: Math.round((p.width - 1440) / 2), top: 0, width: 1440, height: 1 }}>
            <R
              b={[TK.cardX, TK.header, TK.cardW, TK.pinned]}
              style={{ background: "rgba(255,255,255,0.96)", boxShadow: RAISED }}
            />
            <StepHead
              y={TK.header}
              n={String(s.step)}
              title={s.step === 1 ? t.step1 : t.step2}
              counter={s.step === 1 ? counter : undefined}
            />
          </div>
        ) : null}
        <R b={[0, 0, p.width, TK.header]} style={{ background: top }} />
        {[0, 1].map((side) => (
          <R
            key={side}
            b={[side ? p.width - 20 : 0, TK.header, 20, 20]}
            style={{
              background: `radial-gradient(circle at ${side ? "0" : "20px"} 20px, transparent 19.5px, ${top} 20px)`,
            }}
          />
        ))}
        <T x={20} y={8.5} s={22} l={48} weight={500} c={C.muted}>
          Google
        </T>
        <T x={98} y={8.5} s={22} l={48} c="#1f1f1f">
          {t.account}
        </T>
        <R b={[p.width - 140, 20, 24, 24]}>
          <Material name="help" size={24} color="#1f1f1f" />
        </R>
        <R b={[p.width - 94, 20, 24, 24]}>
          <Material name="apps" size={24} color="#1f1f1f" />
        </R>
        <R
          b={[p.width - 50, 16, 32, 32]}
          style={{
            borderRadius: 16,
            background: "#7b5cc6",
            color: "#fff",
            fontFamily: sans(),
            fontSize: 16,
            lineHeight: "32px",
            textAlign: "center",
          }}
        >
          {p.initials}
        </R>
        <div style={{ position: "absolute", left: Math.round((p.width - 1440) / 2), top: 0 }}>
          <R b={[408, 80, 24, 24]}>
            <Material name="back" size={24} color="#1f1f1f" />
          </R>
          <T x={448} y={74} s={28} l={36} weight={500} c="#1f1f1f">
            {t.title}
          </T>
        </div>
      </div>
    </div>
  );
};
