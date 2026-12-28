/**
 * Claude desktop app, Code tab (Claude Code), dark theme: a pixel-faithful replica measured from a
 * dated reference screenshot (2026-12-14, macOS, retina 2x, window 1166 x 786 pt). The window draws
 * its own chrome (rounded corners, traffic lights, shadow) and is transparent outside, so it can sit
 * on a desktop. Font: the Mac system face (-apple-system, SF Pro Text / Display), SF Mono for code.
 *
 * Everything animated is a pure function of the frame through the `script` prop (30 fps events):
 * type, send, append, stream, task, activity, running, title, new (an empty session).
 * `claudeCodeAppLayout(props, frame)` returns window-px boxes of named targets drawn from the same geometry.
 */
import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import {
  CheckCircle,
  IconArtifacts,
  IconBack,
  IconBranch,
  IconChatSearch,
  IconChevronDown,
  IconChevronRight,
  IconCode,
  IconFolder,
  IconForward,
  IconLaptop,
  IconList,
  IconMic,
  IconMore,
  IconNew,
  IconPanelRight,
  IconPlugins,
  IconPlus,
  IconProjects,
  IconReturn,
  IconSearch,
  IconSessionBranch,
  IconShare,
  IconSidebar,
  PendingCircle,
  Spinner,
} from "./claude-code/icons";
import {
  C,
  easeOut,
  FONT_MONO,
  FONT_SANS,
  formatElapsed,
  G,
  layoutFrame,
  measure,
  resolveFrame,
  T,
  type Box,
  type Line,
  type Placed,
  type PlacedItem,
  type Resolved,
  type SidebarPlaced,
} from "./claude-code/model";
import { claudeCodeAppSchema, type ClaudeCodeAppProps, type ClaudeCodeAppResolved } from "./claude-code/schema";

export {
  claudeCodeAppSchema,
  scriptEventSchema as claudeCodeScriptEventSchema,
  transcriptItemSchema as claudeCodeTranscriptItemSchema,
} from "./claude-code/schema";
export type { ClaudeCodeAppProps } from "./claude-code/schema";

export const claudeCodeAppDefaults: ClaudeCodeAppResolved = claudeCodeAppSchema.parse({});

// ---------- small drawing helpers ----------

const abs = (x: number, y: number, w?: number, h?: number): React.CSSProperties => ({
  position: "absolute",
  left: x,
  top: y,
  width: w,
  height: h,
});

/** A single text line whose line box is centred on `cy`. */
const Txt: React.FC<{
  x: number;
  cy: number;
  size: number;
  color: string;
  weight?: number;
  lh?: number;
  maxW?: number;
  fade?: boolean;
  mono?: boolean;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ x, cy, size, color, weight = 400, lh, maxW, fade, mono, style, children }) => {
  const h = lh ?? Math.round(size * 1.4);
  const mask = fade ? "linear-gradient(90deg, #000 calc(100% - 30px), transparent)" : undefined;
  return (
    <div
      style={{
        ...abs(x, cy - h / 2, maxW, h),
        fontFamily: mono ? FONT_MONO : FONT_SANS,
        fontSize: size,
        lineHeight: `${h}px`,
        fontWeight: weight,
        color,
        whiteSpace: "pre",
        overflow: maxW ? "hidden" : undefined,
        WebkitMaskImage: mask,
        maskImage: mask,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/** Centres a fixed-size glyph on (cx, cy). */
const At: React.FC<{
  cx: number;
  cy: number;
  size: number;
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ cx, cy, size, children, style }) => (
  <div style={{ ...abs(cx - size / 2, cy - size / 2, size, size), ...style }}>{children}</div>
);

const NAV_ICONS = {
  new: IconNew,
  search: IconSearch,
  projects: IconProjects,
  artifacts: IconArtifacts,
  plugins: IconPlugins,
  more: IconMore,
  code: IconCode,
  chat: IconChatSearch,
} as const;

// ---------- sidebar ----------

const Sidebar: React.FC<{ p: ClaudeCodeAppResolved; L: Placed; r: Resolved; frame: number }> = ({ p, L, r, frame }) => {
  const footerY = L.footerY;
  return (
    <div style={{ ...abs(0, 0, G.sidebarW, L.H), background: C.sidebar }}>
      {/* traffic lights */}
      {[
        ["#e5695c", 24],
        ["#f3c32d", 47],
        ["#62be2e", 70],
      ].map(([c, x]) => (
        <div
          key={x}
          style={{
            ...abs((x as number) - 7, 15, 14, 14),
            borderRadius: 7,
            background: `radial-gradient(circle at 50% 70%, ${c as string} 0%, ${c as string} 45%, color-mix(in srgb, ${c as string} 82%, #000) 100%)`,
            boxShadow: "inset 0 0 0 0.5px rgba(0,0,0,0.22)",
          }}
        />
      ))}
      <At cx={98} cy={22} size={19}>
        <IconSidebar size={19} color={C.textSidebar} stroke={1.45} />
      </At>
      <At cx={126} cy={22} size={19}>
        <IconBack size={19} color={C.textSidebar} stroke={1.6} />
      </At>
      <At cx={154} cy={22} size={19}>
        <IconForward size={19} color="#77787a" stroke={1.6} />
      </At>
      {/* chat / code segmented toggle */}
      <div style={{ ...abs(176, 8, 70, 28), borderRadius: 9, background: C.segment }} />
      <div style={{ ...abs(210, 8, 36, 28), borderRadius: 8, background: C.segmentActive }} />
      <At cx={194} cy={22} size={18}>
        <IconChatSearch size={18} color={C.textSidebar} stroke={1.5} />
      </At>
      <At cx={228} cy={22} size={18}>
        <IconCode size={18} color={C.textSidebar} stroke={1.5} />
      </At>

      {/* scrolling list, clipped above the footer */}
      <div style={{ ...abs(0, 0, G.sidebarW, footerY), overflow: "hidden" }}>
        {L.sidebar.map((s, i) => (
          <SidebarItem key={i} s={s} r={r} frame={frame} />
        ))}
      </div>

      {/* footer */}
      <div style={{ ...abs(0, footerY, G.sidebarW, 1), background: C.divider }} />
      <div
        style={{
          ...abs(16, L.H - 32, 20, 20),
          borderRadius: 10,
          background: C.avatar,
          color: "#fff",
          fontFamily: FONT_SANS,
          fontSize: 11,
          fontWeight: 500,
          lineHeight: "20px",
          textAlign: "center",
        }}
      >
        {p.account.initial}
      </div>
      <Txt x={44} cy={L.H - 22} size={T.sidebar} color={C.textSidebar}>
        {p.account.name}
        <span style={{ color: C.muted, fontSize: T.small }}>{` · ${p.account.plan}`}</span>
      </Txt>
      <At cx={195} cy={L.H - 22} size={13}>
        <IconChevronDown size={13} color={C.muted} stroke={1.5} />
      </At>
      {p.account.busy ? (
        <At cx={231} cy={L.H - 22} size={15}>
          <Spinner size={15} color={C.blue} track="rgba(64,123,217,0.0)" angle={frame * 9} width={2} arc={0.72} />
        </At>
      ) : null}
    </div>
  );
};

const SidebarItem: React.FC<{ s: SidebarPlaced; r: Resolved; frame: number }> = ({ s, r, frame }) => {
  const [x, y, w, h] = s.box;
  const cy = y + h / 2;
  if (s.kind === "header") {
    const tw = measure(s.label, T.small);
    return (
      <>
        <Txt x={18} cy={cy} size={T.small} color={C.muted}>
          {s.label}
        </Txt>
        <At cx={18 + tw + 11.5} cy={cy + 0.5} size={11}>
          <IconChevronDown size={11} color={C.muted} stroke={1.6} />
        </At>
      </>
    );
  }
  if (s.kind === "nav" && s.nav) {
    const Icon = NAV_ICONS[s.nav.icon];
    const tw = measure(s.label, T.sidebar);
    return (
      <>
        <At cx={26} cy={cy} size={18}>
          <Icon size={18} color={C.textSidebar} stroke={1.45} />
        </At>
        <Txt x={44} cy={cy} size={T.sidebar} color={C.textSidebar}>
          {s.label}
        </Txt>
        {s.nav.badge ? (
          <div
            style={{
              ...abs(44 + tw + 7.5, cy - 8.5, measure(s.nav.badge, T.badge) + 15, 17),
              borderRadius: 8.5,
              background: C.badge,
              color: C.muted,
              fontFamily: FONT_SANS,
              fontSize: T.badge,
              lineHeight: "17px",
              textAlign: "center",
            }}
          >
            {s.nav.badge}
          </div>
        ) : null}
      </>
    );
  }
  const row = s.row!;
  const running = r.running.get(row.label) ?? row.running;
  const hasIcon = s.kind === "pinned" && row.icon !== "none";
  const textX = hasIcon ? 44 : row.indent ? 38 : 18;
  // right-hand group: chevron, branch glyph, count; right-aligned at x 209
  let groupLeft = x + w;
  const parts: React.ReactNode[] = [];
  if (row.branch || row.count !== null) {
    let gx = 209;
    if (row.count !== null) {
      const cw = measure(String(row.count), T.sidebar);
      gx -= cw;
      parts.push(
        <Txt key="c" x={gx} cy={cy} size={T.sidebar} color={C.muted}>
          {String(row.count)}
        </Txt>,
      );
      gx -= 4;
    }
    if (row.branch) {
      parts.push(
        <At key="b" cx={gx - 7} cy={cy} size={15}>
          <IconSessionBranch size={15} color={C.purple} stroke={1.6} />
        </At>,
      );
      gx -= 14;
    }
    if (row.chevron) {
      parts.push(
        <At key="v" cx={gx - 14} cy={cy} size={13}>
          <IconChevronDown size={13} color={C.muted} stroke={1.6} />
        </At>,
      );
      gx -= 18;
    }
    groupLeft = gx - 4;
  }
  if (row.unread) groupLeft = Math.min(groupLeft, 214);
  if (row.selected) groupLeft = Math.min(groupLeft, 206);
  if (running) groupLeft = Math.min(groupLeft, 210);
  return (
    <>
      {row.selected ? (
        <div style={{ ...abs(x - 4, y + 0.5, w + 8, h - 1), borderRadius: 10, background: C.selected }} />
      ) : null}
      {hasIcon ? (
        <At cx={26} cy={cy} size={18}>
          {React.createElement(NAV_ICONS[row.icon as "code" | "chat"], {
            size: 18,
            color: C.textSidebar,
            stroke: 1.45,
          })}
        </At>
      ) : null}
      <Txt
        x={textX}
        cy={s.kind === "row" ? cy - 1 : cy}
        size={T.sidebar}
        color={C.textSidebar}
        maxW={groupLeft - textX}
        fade
      >
        {row.label}
      </Txt>
      {parts}
      {running ? (
        <At cx={229} cy={cy} size={13}>
          <Spinner size={13} color={C.textSidebar} angle={frame * 12} width={1.7} />
        </At>
      ) : row.selected ? (
        <At cx={229} cy={cy} size={16}>
          <IconMore size={16} color={C.textSidebar} stroke={1.35} />
        </At>
      ) : row.unread ? (
        <div style={{ ...abs(226.5, cy - 2.5, 5, 5), borderRadius: 2.5, background: "#cfcfcf" }} />
      ) : null}
    </>
  );
};

// ---------- transcript ----------

const RichLines: React.FC<{
  lines: Line[];
  x: number;
  y: number;
  color: string;
  wordFrames?: number[];
  frame: number;
}> = ({ lines, x, y, color, wordFrames, frame }) => (
  <>
    {lines.map((line, li) => (
      <div key={li} style={{ ...abs(x, y + li * T.bodyLH, undefined, T.bodyLH) }}>
        {line.words.map((wd) => {
          const f0 = wordFrames?.[wd.index];
          if (f0 !== undefined && f0 > frame) return null;
          const o =
            f0 === undefined
              ? 1
              : interpolate(frame - f0, [0, 5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          let rx = wd.x;
          return wd.runs.map((run, ri) => {
            const w = run.code ? measure(run.text, T.code, true) + 8 : measure(run.text, T.body);
            const left = rx;
            rx += w;
            return run.code ? (
              <span
                key={`${wd.index}-${ri}`}
                style={{
                  ...abs(left, 1.5, w, T.bodyLH - 3),
                  borderRadius: 4,
                  background: C.code,
                  fontFamily: FONT_MONO,
                  fontSize: T.code,
                  lineHeight: `${T.bodyLH - 3}px`,
                  textAlign: "center",
                  color,
                  opacity: o,
                  whiteSpace: "pre",
                }}
              >
                {run.text}
              </span>
            ) : (
              <span
                key={`${wd.index}-${ri}`}
                style={{
                  ...abs(left, 0, undefined, T.bodyLH),
                  fontFamily: FONT_SANS,
                  fontSize: T.body,
                  lineHeight: `${T.bodyLH}px`,
                  color,
                  opacity: o,
                  whiteSpace: "pre",
                }}
              >
                {run.text}
              </span>
            );
          });
        })}
      </div>
    ))}
  </>
);

const Wave: React.FC<{ x0: number; x1: number; cy: number }> = ({ x0, x1, cy }) => {
  const w = Math.max(0, x1 - x0);
  const period = 9.5;
  const amp = 1.6;
  let d = `M0 ${amp}`;
  for (let x = 0; x < w; x += period / 2) {
    const nx = Math.min(w, x + period / 2);
    const up = Math.round(x / (period / 2)) % 2 === 0;
    d += ` Q${(x + nx) / 2} ${up ? -amp : amp * 3} ${nx} ${amp}`;
  }
  return (
    <svg width={w} height={amp * 4} style={{ ...abs(x0, cy - amp * 2 + 0.5, w, amp * 4), overflow: "visible" }}>
      <path d={d} fill="none" stroke={C.wave} strokeWidth={1.1} transform={`translate(0 ${amp * 0.5})`} />
    </svg>
  );
};

const Thumb: React.FC<{ src: string | null; x: number; y: number }> = ({ src, x, y }) => (
  <div style={{ ...abs(x, y, 39, 22), borderRadius: 5, overflow: "hidden", background: "#e8e8ec" }}>
    {src ? (
      <Img src={staticFile(src)} style={{ width: 39, height: 22, objectFit: "cover" }} />
    ) : (
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gridTemplateRows: "repeat(3, 1fr)",
          width: 39,
          height: 22,
          gap: 0.5,
        }}
      >
        {Array.from({ length: 9 }, (_, i) => (
          <div
            key={i}
            style={{
              background:
                i < 6 && i % 3 !== 1
                  ? "linear-gradient(135deg, #9d8cf0 0%, #d9d4fa 55%, #f4f4f8 100%)"
                  : i >= 6 && i % 3 !== 2
                    ? "linear-gradient(90deg, #5a5a5e 30%, #e9e9ec 30%, #e9e9ec 70%, #5a5a5e 70%)"
                    : "#f3f3f5",
            }}
          />
        ))}
      </div>
    )}
  </div>
);

const TranscriptItemView: React.FC<{ P: PlacedItem; L: Placed; frame: number }> = ({ P, L, frame }) => {
  const it = P.item;
  const [x, y, w, h] = P.box;
  const tx = x + 4;
  const style: React.CSSProperties = { opacity: P.enter, transform: `translateY(${(1 - P.enter) * 8}px)` };
  if (it.type === "text") {
    return (
      <div style={{ ...abs(0, 0), ...style, opacity: it.wordFrames ? 1 : P.enter }}>
        <RichLines lines={P.lines ?? []} x={tx} y={y - 2} color={C.text} wordFrames={it.wordFrames} frame={frame} />
      </div>
    );
  }
  if (it.type === "user") {
    return (
      <div style={{ ...abs(0, 0), ...style }}>
        <div style={{ ...abs(x, y, w, h), borderRadius: 18, background: C.bubble }} />
        <RichLines lines={P.lines ?? []} x={x + 16} y={y + 10} color={C.text} frame={frame} />
      </div>
    );
  }
  const cy = y + h / 2;
  if (it.type === "edited") {
    const a = `Edited ${it.files} file${it.files === 1 ? "" : "s"}`;
    const aw = measure(a, T.body);
    const plus = `+${it.added}`;
    const pw = measure(plus, T.body);
    const minus = `−${it.removed}`;
    const mw = measure(minus, T.body);
    return (
      <div style={{ ...abs(0, 0), ...style }}>
        <Txt x={tx} cy={cy - 1} size={T.body} color={C.grey}>
          {a}
        </Txt>
        <Txt x={tx + aw + 8} cy={cy - 1} size={T.body} color={C.green}>
          {plus}
        </Txt>
        <Txt x={tx + aw + 8 + pw + 8} cy={cy - 1} size={T.body} color={C.red}>
          {minus}
        </Txt>
        <At cx={tx + aw + 16 + pw + mw + 11.5} cy={cy - 1} size={11}>
          <IconChevronRight size={11} color={C.grey} stroke={1.6} />
        </At>
      </div>
    );
  }
  if (it.type === "new") {
    const lw = measure(it.label, T.small);
    const mid = x + w / 2;
    return (
      <div style={{ ...abs(0, 0), ...style }}>
        <Wave x0={x} x1={mid - lw / 2 - 13} cy={cy} />
        <Txt x={mid - lw / 2} cy={cy} size={T.small} color={C.orange}>
          {it.label}
        </Txt>
        <Wave x0={mid + lw / 2 + 13} x1={x + w} cy={cy} />
      </div>
    );
  }
  if (it.type === "tasks") {
    return (
      <div style={{ ...abs(0, 0), ...style }}>
        <div style={{ ...abs(x, y, w, h), borderRadius: 12, boxShadow: `inset 0 0 0 1px ${C.cardBorder}` }} />
        <Txt x={x + 12} cy={y + 12.5 + T.taskLH / 2} size={T.task} color={C.text}>
          {it.intro}
        </Txt>
        {it.items.map((task, k) => {
          const b = P.tasks![k];
          const tcy = b[1] + b[3] / 2;
          const since = frame - (it.changedAt?.[k] ?? -Infinity);
          const pop =
            task.status === "completed" && since < 10
              ? 0.6 + 0.4 * easeOut(since / 7) + 0.08 * Math.sin(Math.min(1, since / 10) * Math.PI)
              : 1;
          const color = task.status === "completed" ? C.grey : C.text;
          return (
            <React.Fragment key={k}>
              <At cx={x + 20} cy={tcy - 1} size={15}>
                {task.status === "completed" ? (
                  <CheckCircle size={15} pop={pop} />
                ) : task.status === "in_progress" ? (
                  <Spinner
                    size={15}
                    color="#ebebeb"
                    track="rgba(255,255,255,0.22)"
                    angle={frame * 12}
                    width={1.5}
                    arc={0.28}
                  />
                ) : (
                  <PendingCircle size={15} />
                )}
              </At>
              <Txt x={x + 36} cy={tcy - 2} size={T.task} color={color}>
                {task.label}
              </Txt>
            </React.Fragment>
          );
        })}
      </div>
    );
  }
  if (it.type === "activity") {
    const secs = it.elapsed + (it.appearAt === -Infinity ? frame : Math.max(0, frame - it.appearAt)) / 30;
    const label = it.label;
    const lw = measure(label, T.body);
    const el = formatElapsed(secs);
    const ew = measure(el, T.body);
    return (
      <div style={{ ...abs(0, 0), ...style }}>
        {[0, 1, 2].map((k) => {
          const s = 3.2 + 0.8 * Math.cos((2 * Math.PI * frame) / 24 - k * 2.64);
          const dx = [x + 9, x + 14.25, x + 18.75][k];
          return (
            <div key={k} style={{ ...abs(dx - s / 2, cy - s / 2, s, s), borderRadius: s, background: C.orange }} />
          );
        })}
        <Txt x={x + 36} cy={cy} size={T.body} color="#a2a2a2">
          {label}
        </Txt>
        <Txt x={x + 36 + lw + 8} cy={cy} size={T.body} color={C.grey}>
          {el}
        </Txt>
        <At cx={x + 36 + lw + 8 + ew + 11.5} cy={cy} size={11}>
          <IconChevronRight size={11} color={C.grey} stroke={1.6} />
        </At>
        {it.showThumbnail ? <Thumb src={it.thumbnail} x={x + w - 40} y={y} /> : null}
      </div>
    );
  }
  return null;
};

// ---------- composer ----------

const Composer: React.FC<{ p: ClaudeCodeAppResolved; L: Placed; r: Resolved; frame: number }> = ({
  p,
  L,
  r,
  frame,
}) => {
  const [x, y, w, h] = L.composer;
  const cy = y + h / 2;
  const textX = x + 44;
  const avail = w - 45 - 110;
  const text = r.composerText;
  const tw = measure(text, T.body);
  const shift = Math.max(0, tw + 2 - avail);
  const caretOn = r.caret && (frame < r.typingUntil + 4 || Math.floor(frame / 16) % 2 === 0);
  const press = frame - r.sentAt;
  const sendScale = press >= 0 && press < 8 ? 1 - 0.1 * Math.sin((press / 8) * Math.PI) : 1;
  const [sx, sy, sw, sh] = L.send;
  const F = L.chips;
  return (
    <>
      <div
        style={{
          ...abs(x, y, w, h),
          borderRadius: 14,
          background: C.composer,
          boxShadow: `inset 0 0 0 1px ${C.composerBorder}, 0 0 0 2px rgba(0,0,0,0.05), 0 2px 10px rgba(0,0,0,0.12)`,
        }}
      />
      <At cx={x + 22} cy={cy} size={18}>
        <IconPlus size={18} color={C.text} stroke={1.5} />
      </At>
      <div style={{ ...abs(textX, cy - 15, avail, 30), overflow: "hidden" }}>
        <div
          style={{
            ...abs(-shift, 0, undefined, 30),
            fontFamily: FONT_SANS,
            fontSize: T.body,
            lineHeight: "30px",
            color: text ? C.text : "#8b8b8b",
            whiteSpace: "pre",
          }}
        >
          {text || p.composer.placeholder}
        </div>
        {caretOn ? <div style={{ ...abs((text ? tw : 0) - shift + 0.5, 6, 1.5, 18), background: C.text }} /> : null}
      </div>
      <At cx={x + w - 78} cy={cy} size={18}>
        <IconMic size={18} color={C.text} stroke={1.5} />
      </At>
      <At cx={x + w - 55} cy={cy - 1} size={10}>
        <IconChevronDown size={10} color={C.muted} stroke={1.7} />
      </At>
      <div
        style={{
          ...abs(sx, sy, sw, sh),
          borderRadius: 8,
          background: C.send,
          transform: `scale(${sendScale})`,
        }}
      >
        <At cx={sw / 2} cy={sh / 2} size={18}>
          <IconReturn size={18} color="#ffffff" stroke={1.7} />
        </At>
      </div>
      {/* footer chips */}
      <At cx={F.folder.icon} cy={F.cy} size={15}>
        <IconFolder size={15} color={C.text} stroke={1.35} />
      </At>
      <Txt x={F.folder.textX} cy={F.cy} size={T.footer} color={C.text}>
        {p.footer.folder}
      </Txt>
      <At cx={F.location.icon} cy={F.cy} size={15.5}>
        <IconLaptop size={15.5} color={C.text} stroke={1.35} />
      </At>
      <Txt x={F.location.textX} cy={F.cy} size={T.footer} color={C.text}>
        {p.footer.location}
      </Txt>
      <At cx={F.branch.icon} cy={F.cy} size={14}>
        <IconBranch size={14} color={C.text} stroke={1.4} />
      </At>
      <Txt x={F.branch.textX} cy={F.cy} size={T.footer} color={C.text}>
        {p.footer.branch}
      </Txt>
      <Txt x={F.model[0] + 4} cy={F.cy} size={T.footer} color={C.text}>
        {p.footer.model}
      </Txt>
      <Txt x={F.effort[0] + 4} cy={F.cy} size={T.footer} color={C.grey}>
        {p.footer.effort}
      </Txt>
      <div style={{ ...abs(F.usage[0], F.usage[1], F.usage[2], F.usage[3]), borderRadius: 5, background: "#3b3b3d" }} />
      <div
        style={{
          ...abs(F.usage[0] + 2, F.usage[1] + 2, Math.max(6, (F.usage[2] - 4) * p.footer.usage), F.usage[3] - 4),
          borderRadius: 3,
          background: C.blue,
        }}
      />
    </>
  );
};

// ---------- window ----------

export const ClaudeCodeApp: React.FC<ClaudeCodeAppProps> = (raw) => {
  const frame = useCurrentFrame();
  const p = React.useMemo(() => claudeCodeAppSchema.parse(raw), [raw]);
  const r = resolveFrame(p, frame);
  const L = layoutFrame(p, r, frame);
  const mainW = L.W - L.mainX;
  const titleW = measure(r.title, T.title, false, T.titleWeight);
  return (
    <div
      style={{
        position: "relative",
        width: L.W,
        height: L.H,
        borderRadius: G.radius,
        overflow: "hidden",
        background: C.main,
        fontFamily: FONT_SANS,
        WebkitFontSmoothing: "antialiased",
        boxShadow: p.shadow
          ? "0 0 0 0.5px rgba(0,0,0,0.6), 0 22px 60px rgba(0,0,0,0.45), 0 6px 18px rgba(0,0,0,0.25)"
          : undefined,
      }}
    >
      <Sidebar p={p} L={L} r={r} frame={frame} />
      <div style={{ ...abs(G.sidebarW, 0, 1, L.H), background: C.divider }} />

      {/* transcript, clipped under the header */}
      <div style={{ ...abs(L.mainX, G.headerH + 1, mainW, L.H - G.headerH - 1), overflow: "hidden" }}>
        <div style={{ ...abs(-L.mainX, -(G.headerH + 1)) }}>
          {L.items.map((P) => (
            <TranscriptItemView key={P.item.key} P={P} L={L} frame={frame} />
          ))}
        </div>
      </div>

      {/* header */}
      <div style={{ ...abs(L.mainX, 0, mainW, G.headerH), background: C.main }} />
      <div style={{ ...abs(L.mainX, G.headerH, mainW, 1), background: C.headerLine }} />
      <Txt x={L.mainX + 17.5} cy={22} size={T.title} color={C.text} weight={T.titleWeight}>
        {r.title}
      </Txt>
      {r.fresh && !r.title ? null : (
        <At cx={L.mainX + 17.5 + titleW + 17.5} cy={22} size={15}>
          <IconMore size={15} color={C.text} stroke={0.95} />
        </At>
      )}
      <At cx={L.W - 86} cy={22} size={19}>
        <IconShare size={19} color={C.text} stroke={1.5} />
      </At>
      <At cx={L.W - 54} cy={22} size={19}>
        <IconList size={19} color={C.text} stroke={1.5} />
      </At>
      <At cx={L.W - 22} cy={22} size={19}>
        <IconPanelRight size={19} color={C.text} stroke={1.5} />
      </At>

      <Composer p={p} L={L} r={r} frame={frame} />

      {/* window edge */}
      <div
        style={{
          ...abs(0, 0, L.W, L.H),
          borderRadius: G.radius,
          boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.13)",
          pointerEvents: "none",
        }}
      />
    </div>
  );
};

/**
 * Window-px boxes [x, y, w, h] of named targets at `frame` (default: after the whole script):
 * `window`, `sidebar`, `title`, `composer`, `send`, `newSession`, `sidebar.<label>` (nav, pinned
 * and session rows), `message.<i>` (visible transcript items, top to bottom), `task.<i>` (rows of
 * the last task list) and `task.<list>.<i>`, `activity`, `folder`, `location`, `branch`, `model`,
 * `effort`, `usage`. After a `new` event there is no `title` or `message.<i>` until the first message.
 * Add the window's position on the stage to place a cursor or camera.
 * Text widths come from canvas measureText: call it in the browser (a composition or
 * calculateMetadata) for exact boxes; in node it falls back to an approximate character width.
 */
export function claudeCodeAppLayout(props: ClaudeCodeAppProps = {}, frame?: number): Record<string, Box> {
  const p = claudeCodeAppSchema.parse(props);
  const f = frame ?? Math.max(0, ...p.script.map((e) => e.at + 600));
  const r = resolveFrame(p, f);
  const L = layoutFrame(p, r, f);
  const out: Record<string, Box> = {
    window: [0, 0, L.W, L.H],
    sidebar: [0, 0, G.sidebarW, L.H],
    title: [L.mainX + 17.5, 10, measure(r.title, T.title, false, T.titleWeight), 24],
    composer: L.composer,
    send: L.send,
    folder: L.chips.folder.box,
    location: L.chips.location.box,
    branch: L.chips.branch.box,
    model: L.chips.model,
    effort: L.chips.effort,
    usage: L.chips.usage,
  };
  for (const s of L.sidebar) {
    if (s.kind === "header") continue;
    if (s.box[1] + s.box[3] > L.footerY) continue;
    const k = `sidebar.${s.label}`;
    if (!out[k]) out[k] = s.box;
    if (s.kind === "nav" && s.nav?.icon === "new" && !out.newSession) out.newSession = s.box;
  }
  if (r.fresh && !r.title) delete out.title;
  let list = 0;
  L.items.forEach((P, i) => {
    out[`message.${i}`] = P.box;
    if (P.item.type === "activity") out.activity = P.box;
    if (P.tasks) {
      P.tasks.forEach((b, k) => {
        out[`task.${list}.${k}`] = b;
        out[`task.${k}`] = b;
      });
      list += 1;
    }
  });
  return out;
}
