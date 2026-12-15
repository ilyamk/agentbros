/**
 * CodexApp — pixel-faithful replica of the OpenAI Codex desktop app (macOS, dark theme), rebuilt from
 * dated reference screenshots of 2026-12-14 (empty new-chat state and a running thread).
 *
 * Everything on screen is a prop; `script` animates it frame-purely (type into the composer, send,
 * think, stream an answer, tool lines, sidebar spinners, new chat). `codexAppLayout(props, frame)`
 * returns the CSS-px boxes of named targets from the same layout the component draws, so a screencast
 * can aim a cursor or camera at them.
 *
 * Font: the Mac system font through `system-ui` (SF Pro Text / Display in Remotion's Chrome on macOS),
 * SF Mono through `ui-monospace` for inline code.
 */
import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { CodexIcon, CodexLogo } from "./codex/icons";
import { type Box, type CodexLayout, K, layoutCodex, threadHeight, type ThreadOp } from "./codex/layout";
import { type CodexAppConfig, type CodexAppProps, codexAppSchema } from "./codex/schema";
import { resolveCodexState, type CodexState } from "./codex/state";
import { measure, MONO, SANS, track } from "./codex/text";

export { codexAppSchema, codexEventSchema } from "./codex/schema";
export type { CodexAppConfig, CodexAppProps, CodexEvent } from "./codex/schema";
export type { Box } from "./codex/layout";

export const codexAppDefaults: CodexAppConfig = codexAppSchema.parse({});

/** Colours sampled from the references. */
const C = {
  sidebar: "#1f1f20",
  main: "#111111",
  divider: "#252525",
  rowSelected: "#303031",
  text: "#fcfcfc",
  side: "#d0d0d2",
  grey: "#8e8e8f",
  muted: "#868787",
  thinking: "#787878",
  placeholder: "#626262",
  effort: "#939595",
  access: "#d25e28",
  link: "#adcaea",
  composer: "#2d2e2e",
  composerLine: "#3b3b3b",
  tab: "#212121",
  bubble: "#1d1d1d",
  code: "#2a2a2a",
  tick: "#404040",
  focus: "#2f6bd0",
};

const parse = (p: CodexAppProps | CodexAppConfig): CodexAppConfig => codexAppSchema.parse(p);

const stageOrigin = (p: CodexAppConfig, stage: { width: number; height: number }) => ({
  x: p.x ?? (stage.width - p.width * p.scale) / 2,
  y: p.y ?? (stage.height - p.height * p.scale) / 2,
});

/** Content height averaged over the last frames, so auto-scroll glides instead of jumping a line. */
const smoothedHeight = (p: CodexAppConfig, st: CodexState, frame: number, colW: number): number | undefined => {
  if (p.script.length === 0 || st.mode !== "thread") return undefined;
  const span = 5;
  let sum = 0;
  let n = 0;
  for (let k = 0; k < span; k++) {
    const f = frame - k;
    if (f < 0) break;
    const s = k === 0 ? st : resolveCodexState(p, f);
    if (s.mode !== "thread") break;
    sum += threadHeight(s.items, colW);
    n++;
  }
  return n > 0 ? sum / n : undefined;
};

const computeLayout = (p: CodexAppConfig, frame: number) => {
  const st = resolveCodexState(p, frame);
  const mainW = p.width - K.sidebarW;
  const colW = Math.min(K.colW, mainW - 48);
  const layout = layoutCodex(p, st, smoothedHeight(p, st, frame, colW));
  return { st, layout };
};

/**
 * Boxes `[x, y, w, h]` in stage CSS px of the named targets at `frame` (pass the composition size as
 * `stage` when the window is centred). Call it in the browser (a component or `calculateMetadata`):
 * text is measured in the DOM, and under node the widths are rough estimates. Targets: `window`, `sidebar`, `main`,
 * `titleBar`, `title`, `share`, `list`, `panel`, `trafficLights`, `toggleSidebar`, `appMenu`, `filter`,
 * `search`, `newChat`, `nav.<label>` (also `sidebar.<label>`), `sidebar.<chat title or project name>`, `footer`, `usage`,
 * `composer`, `composerInput`, `plus`, `access`, `modelPicker`, `mic`, `send`, `message.<index>`,
 * `message.last`, and in the empty state `logo`, `headline`, `suggestion`, `environment`.
 */
export const codexAppLayout = (
  props: CodexAppProps,
  frame = 0,
  stage: { width: number; height: number } = { width: 1920, height: 1080 },
): Record<string, Box> => {
  const p = parse(props);
  const { layout } = computeLayout(p, frame);
  const o = stageOrigin(p, stage);
  const out: Record<string, Box> = {};
  for (const [k, [x, y, w, h]] of Object.entries(layout.boxes)) {
    out[k] = [o.x + x * p.scale, o.y + y * p.scale, w * p.scale, h * p.scale];
  }
  return out;
};

const font = (size: number, weight = 400, family = SANS): React.CSSProperties => ({
  fontFamily: family,
  fontSize: size,
  fontWeight: weight,
  letterSpacing: track(size, family),
  whiteSpace: "pre",
});

const abs = (x: number, y: number, extra?: React.CSSProperties): React.CSSProperties => ({
  position: "absolute",
  left: x,
  top: y,
  ...extra,
});

/** A label vertically centred on `cy`, one line of `lh`. */
const Label: React.FC<{
  x: number;
  cy: number;
  text: string;
  size?: number;
  weight?: number;
  color: string;
  maxW?: number;
  family?: string;
}> = ({ x, cy, text, size = K.body, weight = 400, color, maxW, family = SANS }) => (
  <div
    style={abs(x, cy - 12, {
      ...font(size, weight, family),
      height: 24,
      lineHeight: "24px",
      color,
      ...(maxW !== undefined
        ? {
            width: maxW,
            overflow: "hidden",
            WebkitMaskImage: "linear-gradient(to right, black calc(100% - 22px), transparent)",
            maskImage: "linear-gradient(to right, black calc(100% - 22px), transparent)",
          }
        : null),
    })}
  >
    {text}
  </div>
);

const Icon: React.FC<{ name: string; cx: number; cy: number; size?: number; color: string; sw?: number }> = ({
  name,
  cx,
  cy,
  size = 16,
  color,
  sw,
}) => (
  <div style={abs(cx - size / 2, cy - size / 2, { width: size, height: size })}>
    <CodexIcon name={name} size={size} color={color} strokeWidth={sw} />
  </div>
);

const TrafficLights: React.FC = () => {
  const lights = [
    ["#e0604f", "#e2685a"],
    ["#f3bd00", "#f3c22e"],
    ["#5fbd2c", "#6cc43e"],
  ];
  return (
    <>
      {lights.map(([edge, mid], i) => (
        <div
          key={i}
          style={abs(15.75 + i * 23, 15.75, {
            width: 14,
            height: 14,
            borderRadius: 7,
            background: `radial-gradient(circle at 50% 60%, ${mid} 0%, ${edge} 70%)`,
            boxShadow: "inset 0 0 0 0.5px rgba(0,0,0,0.12)",
          })}
        />
      ))}
    </>
  );
};

const Spinner: React.FC<{ cx: number; cy: number; frame: number; size?: number; color?: string }> = ({
  cx,
  cy,
  frame,
  size = 13,
  color = C.side,
}) => (
  <div
    style={abs(cx - size / 2, cy - size / 2, {
      width: size,
      height: size,
      transform: `rotate(${(frame * 12) % 360}deg)`,
    })}
  >
    <svg width={size} height={size} viewBox="0 0 20 20" style={{ display: "block" }}>
      <circle
        cx="10"
        cy="10"
        r="7.6"
        fill="none"
        stroke={color}
        strokeWidth={2.2}
        strokeDasharray="38 10"
        strokeLinecap="round"
      />
    </svg>
  </div>
);

const pressScale = (st: CodexState, target: string) => {
  if (!st.press || st.press.target !== target) return 1;
  return interpolate(st.press.age, [0, 3, 9], [1, 0.88, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
};

const Sidebar: React.FC<{ p: CodexAppConfig; st: CodexState; L: CodexLayout; frame: number }> = ({
  p,
  st,
  L,
  frame,
}) => {
  const headerW = measure(p.appName, 19, 600);
  return (
    <div style={abs(0, 0, { width: K.sidebarW, height: L.h, overflow: "hidden" })}>
      <TrafficLights />
      <Icon name="sidebar" cx={104} cy={23} size={17} color={C.grey} sw={1.4} />
      <Icon name="chevronLeft" cx={231} cy={23} size={15} color={C.grey} />
      <Icon name="chevronRight" cx={267.5} cy={23} size={15} color="#4c4c4d" />
      <Label x={16} cy={69} text={p.appName} size={19} weight={600} color={C.side} />
      <Icon name="chevronDown" cx={16 + headerW + 13} cy={70} size={12} color={C.side} sw={1.7} />
      <Icon name="filter" cx={231.5} cy={69} size={17} color={C.grey} sw={1.4} />
      <Icon name="search" cx={267.5} cy={69} size={17} color={C.grey} sw={1.5} />
      {p.navDividerAfter !== null ? (
        <div style={abs(0, 164.25, { width: K.sidebarW, height: 0.5, background: "#303030" })} />
      ) : null}
      <div style={abs(0, 0, { width: K.sidebarW, height: L.footerY - 22, overflow: "hidden" })}>
        {L.rows.map((r) => {
          const appear = interpolate(r.age, [0, 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          const scale = pressScale(st, r.key);
          if (r.kind === "header") return <Label key={r.key} x={r.labelX} cy={r.y} text={r.label} color={C.grey} />;
          const hasAcc = r.status !== "idle";
          const color = r.selected ? C.text : C.side;
          return (
            <div key={r.key} style={{ opacity: appear, transform: `translateY(${(1 - appear) * -6}px)` }}>
              {r.selected ? (
                <div
                  style={abs(8, r.y - 15, {
                    width: 273.5,
                    height: 30,
                    borderRadius: 10,
                    background: C.rowSelected,
                    transform: `scale(${scale})`,
                  })}
                />
              ) : null}
              {r.icon ? (
                <Icon
                  name={r.icon}
                  cx={24}
                  cy={r.y}
                  size={r.kind === "project" ? 17 : 17}
                  color={color === C.text ? C.text : C.side}
                  sw={1.35}
                />
              ) : null}
              <Label x={r.labelX} cy={r.y} text={r.label} color={color} maxW={(hasAcc ? 247 : 273) - r.labelX} />
              {r.status === "running" ? <Spinner cx={263.5} cy={r.y} frame={frame} color={color} /> : null}
              {r.status === "link" ? <Icon name="link" cx={263.5} cy={r.y} size={15} color={C.grey} sw={1.4} /> : null}
              {r.status === "unread" ? (
                <div style={abs(260.5, r.y - 3, { width: 6, height: 6, borderRadius: 3, background: C.side })} />
              ) : null}
            </div>
          );
        })}
      </div>
      <div
        style={abs(0, L.footerY - 50, {
          width: K.sidebarW,
          height: 28,
          background: `linear-gradient(to bottom, rgba(31,31,32,0), ${C.sidebar})`,
        })}
      />
      <div
        style={abs(16, L.footerY - 8.5, {
          width: 17,
          height: 17,
          borderRadius: 8.5,
          background: p.user.color,
          color: "#fff",
          ...font(6.5, 600),
          lineHeight: "17px",
          textAlign: "center",
        })}
      >
        {p.user.initials}
      </div>
      <Label x={40.5} cy={L.footerY} text={p.user.name} color={C.grey} />
      <Icon name="usage" cx={256} cy={L.footerY} size={24} color="#babbbd" sw={1.1} />
    </div>
  );
};

const Pieces: React.FC<{ op: Extract<ThreadOp, { op: "line" }> }> = ({ op }) => (
  <>
    {op.pieces.map((pc, i) =>
      pc.kind === "code" ? (
        <div
          key={i}
          style={abs(op.x + pc.x, op.y + (K.lh - 16) / 2, {
            width: pc.w,
            height: 16,
            borderRadius: 4,
            background: C.code,
            color: C.text,
            ...font(13, 400, MONO),
            lineHeight: "16px",
            textAlign: "center",
          })}
        >
          {pc.text}
        </div>
      ) : (
        <div
          key={i}
          style={abs(op.x + pc.x, op.y, {
            ...font(K.body, pc.kind === "bold" ? 600 : 400),
            lineHeight: `${K.lh}px`,
            color: C.text,
          })}
        >
          {pc.text}
        </div>
      ),
    )}
  </>
);

const Shimmer: React.FC<{ x: number; y: number; text: string; frame: number }> = ({ x, y, text, frame }) => {
  const w = measure(text, K.body);
  const pos = ((frame % 45) / 45) * (w + 120) - 60;
  return (
    <div
      style={abs(x, y, {
        ...font(K.body),
        lineHeight: `${K.lh}px`,
        color: "transparent",
        backgroundImage: `linear-gradient(90deg, ${C.thinking} 0px, ${C.thinking} ${pos - 30}px, #d8d8d8 ${pos}px, ${C.thinking} ${pos + 30}px, ${C.thinking} ${w + 200}px)`,
        backgroundSize: `${w + 200}px 100%`,
        backgroundRepeat: "no-repeat",
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
      })}
    >
      {text}
    </div>
  );
};

const ThreadOps: React.FC<{ L: CodexLayout; frame: number }> = ({ L, frame }) => (
  <>
    {L.ops.map((op, i) => {
      const it = L.items[op.item];
      const a = interpolate(it.age, [0, 7], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
      const wrapStyle: React.CSSProperties = { opacity: a, transform: `translateY(${(1 - a) * 8}px)` };
      let node: React.ReactNode = null;
      switch (op.op) {
        case "bubble":
          node = <div style={abs(op.x, op.y, { width: op.w, height: op.h, borderRadius: 20, background: C.bubble })} />;
          break;
        case "line":
          node = <Pieces op={op} />;
          break;
        case "dot":
          node = (
            <div
              style={abs(op.x - 2.25, op.y - 2.25, { width: 4.5, height: 4.5, borderRadius: 3, background: C.text })}
            />
          );
          break;
        case "links":
          node = (
            <>
              {op.chips.map((c, j) => (
                <React.Fragment key={j}>
                  <Icon name="image" cx={c.x + 7} cy={op.y + K.lh / 2} size={14} color={C.link} sw={1.6} />
                  <Label x={c.x + 17} cy={op.y + K.lh / 2} text={c.label} color={C.link} />
                  {j < op.chips.length - 1 ? (
                    <div
                      style={abs(c.x + c.w + 5.4, op.y + K.lh / 2 - 1, {
                        width: 2.2,
                        height: 2.2,
                        borderRadius: 2,
                        background: C.side,
                      })}
                    />
                  ) : null}
                </React.Fragment>
              ))}
            </>
          );
          break;
        case "meta": {
          const cy = op.y + K.lh / 2;
          node = (
            <>
              <Icon name="copy" cx={op.x + 8.5} cy={cy} size={16} color={C.muted} sw={1.35} />
              <Icon name="thumbs" cx={op.x + 37} cy={cy} size={17} color={C.muted} sw={1.3} />
              <Icon name="speaker" cx={op.x + 64.5} cy={cy} size={16} color={C.muted} sw={1.35} />
              <Icon name="ellipsis" cx={op.x + 93} cy={cy} size={16} color={C.muted} />
              <Label x={op.x + 114.5} cy={cy} text={op.time} size={13} color={C.muted} />
            </>
          );
          break;
        }
        case "tool":
          node = (
            <>
              <Icon name={op.icon} cx={op.x + 7} cy={op.y + K.lh / 2} size={16} color={C.muted} sw={1.35} />
              <Label x={op.x + 24.5} cy={op.y + K.lh / 2} text={op.text} color={C.muted} />
            </>
          );
          break;
        case "thinking":
          node = <Shimmer x={op.x} y={op.y} text={op.label} frame={frame} />;
          break;
      }
      return (
        <div key={i} style={wrapStyle}>
          {node}
        </div>
      );
    })}
  </>
);

const Composer: React.FC<{ p: CodexAppConfig; st: CodexState; L: CodexLayout; frame: number }> = ({
  p,
  st,
  L,
  frame,
}) => {
  const c = L.composer;
  const rowY = c.y + c.h - 22;
  const empty = st.composerText.length === 0;
  const caretOn = st.focused && (st.typing || Math.floor(frame / 16) % 2 === 0);
  const lastLine = c.lines[c.lines.length - 1];
  const caretX = c.x + 12.5 + (lastLine ? lastLine.width : 0) + 1;
  const caretY = c.y + 12.6 + Math.max(0, c.lines.length - 1) * K.lh;
  const accessText = st.mode === "empty" ? p.branchLabel : p.accessLabel;
  const button = st.running ? "stop" : empty ? "voice" : "arrowUp";
  const modelW = measure(p.model, 13);
  const effortW = measure(` ${p.effort}`, 13);
  const modelRight = c.x + c.w - 90;
  return (
    <>
      <div
        style={abs(c.x, c.y, {
          width: c.w,
          height: c.h,
          borderRadius: K.composerR,
          background: st.mode === "empty" ? "#2f2f2f" : C.composer,
          boxShadow: `inset 0 0 0 0.5px ${C.composerLine}, inset 0 0 0 1px #313131`,
        })}
      />
      {empty ? (
        <Label
          x={c.x + 12.5}
          cy={c.y + 24}
          text={st.mode === "empty" ? p.placeholder.empty : p.placeholder.thread}
          color={C.placeholder}
        />
      ) : (
        c.lines
          .slice(0, 5)
          .map((l, i) => (
            <Pieces
              key={i}
              op={{ op: "line", item: 0, x: c.x + 12.5, y: c.y + 12.6 + i * K.lh, pieces: l.pieces, tone: "body" }}
            />
          ))
      )}
      {caretOn ? (
        <div
          style={abs(empty ? c.x + 12.5 : caretX, caretY + 2.5, {
            width: 1.5,
            height: 18,
            background: "#f0f0f0",
            borderRadius: 1,
          })}
        />
      ) : null}
      <Icon name="plus" cx={c.x + 22} cy={rowY} size={19} color={C.text} sw={1.5} />
      <Label x={c.x + 43.5} cy={rowY} text={accessText} size={13} color={st.mode === "empty" ? C.effort : C.access} />
      <Label x={modelRight - modelW - effortW} cy={rowY} text={p.model} size={13} color={C.text} />
      <Label x={modelRight - effortW} cy={rowY} text={` ${p.effort}`} size={13} color={C.effort} />
      <Icon name="mic" cx={c.x + c.w - 58} cy={rowY} size={17} color={C.text} sw={1.5} />
      <div
        style={abs(c.x + c.w - 36, rowY - 14, {
          width: 28,
          height: 28,
          borderRadius: 14,
          background: C.text,
          transform: `scale(${pressScale(st, "send")})`,
        })}
      >
        <div style={abs(button === "stop" ? 6 : 5, button === "stop" ? 6 : 5)}>
          <CodexIcon
            name={button}
            size={button === "stop" ? 16 : 18}
            color="#111"
            strokeWidth={button === "voice" ? 1.9 : 2}
          />
        </div>
      </div>
    </>
  );
};

const EmptyState: React.FC<{ p: CodexAppConfig; L: CodexLayout }> = ({ p, L }) => {
  const cx = L.mainX + L.mainW / 2;
  const [before, after] = p.headline.split("{workspace}");
  const head = `${before ?? ""}${p.workspace}${after ?? ""}`;
  const hw = measure(head, 28);
  const bw = measure(before ?? "", 28);
  const ww = measure(p.workspace, 28);
  const hx = cx - hw / 2;
  const tabX = L.colX + 13;
  const chipY = L.tabTop + 21;
  const envW = measure(p.environment, 13);
  const wsX = L.colX + 50.5 + envW + 49;
  const wsW = measure(p.workspace, 13);
  return (
    <>
      <div style={abs(cx - 24, L.empty.logoY - 24)}>
        <CodexLogo size={48} color="#585858" />
      </div>
      <Label x={hx} cy={L.empty.headlineY} text={head} size={28} color={C.text} />
      {p.headline.includes("{workspace}") ? (
        <div
          style={abs(hx + bw, L.empty.headlineY + 15.5, {
            width: ww + measure(after ?? "", 28),
            height: 0,
            borderBottom: "1px dotted rgba(252,252,252,0.75)",
          })}
        />
      ) : null}
      {p.suggestion ? (
        <>
          <Icon name="chat" cx={L.colX + 36.5} cy={L.empty.suggestionY} size={16} color={C.muted} sw={1.35} />
          <Label x={L.colX + 51} cy={L.empty.suggestionY} text={p.suggestion} color={C.muted} />
        </>
      ) : null}
      <div style={abs(tabX, L.tabTop, { width: L.composer.w - 26, height: 60, borderRadius: 16, background: C.tab })} />
      <Icon name="laptop" cx={L.colX + 35.5} cy={chipY} size={17} color={C.text} sw={1.35} />
      <Label x={L.colX + 50.5} cy={chipY} text={p.environment} size={13} color={C.text} />
      <Icon name="folder" cx={wsX - 14.5} cy={chipY} size={16} color={C.text} sw={1.35} />
      <Label x={wsX} cy={chipY} text={p.workspace} size={13} color={C.text} />
      <Icon name="ellipsis" cx={wsX + wsW + 31.5} cy={chipY} size={19} color={C.grey} />
    </>
  );
};

const TitleBar: React.FC<{ p: CodexAppConfig; st: CodexState; L: CodexLayout }> = ({ p, st, L }) => {
  const w = L.w;
  return (
    <>
      {st.mode === "thread" ? (
        <>
          <div
            style={abs(L.mainX, 0, {
              width: L.mainW,
              height: 76,
              background:
                "linear-gradient(to bottom, rgba(17,17,17,1) 0px, rgba(17,17,17,0.93) 12px, rgba(17,17,17,0.72) 32px, rgba(17,17,17,0.3) 46px, rgba(17,17,17,0) 56px)",
            })}
          />
          <Label x={L.mainX + 15} cy={23} text={st.title} size={13} weight={500} color={C.text} />
          <Icon
            name="chevronDown"
            cx={L.mainX + 15 + measure(st.title, 13, 500) + 12}
            cy={24}
            size={11}
            color={C.text}
            sw={1.8}
          />
          <Icon name="share" cx={w - 94.5} cy={23} size={17} color={C.text} sw={1.45} />
          <Icon name="list" cx={w - 60.5} cy={23} size={17} color={C.text} sw={1.45} />
        </>
      ) : null}
      <Icon name="panelRight" cx={w - 24} cy={23} size={17} color={C.text} sw={1.45} />
      {p.panelFocused ? (
        <div
          style={abs(w - 24 - 16, 7, {
            width: 32,
            height: 32,
            borderRadius: 16,
            boxShadow: `inset 0 0 0 1.75px ${C.focus}`,
          })}
        />
      ) : null}
    </>
  );
};

const Rail: React.FC<{ L: CodexLayout }> = ({ L }) => (
  <>
    {L.railTicks.map((t, i) => {
      const last = i === L.railTicks.length - 1;
      const fromTop = i;
      const color = last ? "#9e9e9e" : fromTop === 0 ? "#262626" : fromTop === 1 ? "#333333" : C.tick;
      return (
        <div key={i} style={abs(L.mainX + 16, t, { width: 6, height: 2, background: color, borderRadius: 0.5 })} />
      );
    })}
  </>
);

const DebugBoxes: React.FC<{ boxes: Record<string, Box> }> = ({ boxes }) => (
  <>
    {Object.entries(boxes).map(([k, [x, y, w, h]]) =>
      k === "window" || k === "sidebar" || k === "main" ? null : (
        <div key={k} style={abs(x, y, { width: w, height: h, outline: "1px solid rgba(255,0,170,0.9)" })}>
          <div style={{ ...font(7), color: "#ff4fc4", position: "absolute", left: 1, top: -9 }}>{k}</div>
        </div>
      ),
    )}
  </>
);

/** The Codex desktop window. Transparent outside the window; place it over a desktop. */
export const CodexApp: React.FC<CodexAppProps> = (props) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const p = React.useMemo(() => parse(props), [props]);
  const { st, layout: L } = computeLayout(p, frame);
  const origin = stageOrigin(p, { width, height });
  return (
    <AbsoluteFill style={{ background: "transparent" }}>
      <div
        style={{
          position: "absolute",
          left: origin.x,
          top: origin.y,
          width: p.width,
          height: p.height,
          transform: p.scale !== 1 ? `scale(${p.scale})` : undefined,
          transformOrigin: "top left",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: 16,
            overflow: "hidden",
            background: C.sidebar,
            boxShadow: p.shadow ? "0 28px 70px rgba(0,0,0,0.55), 0 0 0 0.5px rgba(0,0,0,0.85)" : undefined,
            fontFamily: SANS,
            WebkitFontSmoothing: "antialiased",
          }}
        >
          <Sidebar p={p} st={st} L={L} frame={frame} />
          <div
            style={abs(L.mainX, 0, {
              width: L.mainW,
              height: L.h,
              background: C.main,
              borderTopLeftRadius: 8,
              borderBottomLeftRadius: 8,
              boxShadow: `inset 0.5px 0 0 ${C.divider}`,
              overflow: "hidden",
            })}
          >
            <div style={abs(-L.mainX, 0, { width: L.w, height: L.h })}>
              {st.mode === "thread" ? (
                <>
                  <ThreadOps L={L} frame={frame} />
                  <Rail L={L} />
                  {L.overflow + p.scrollback > 0 ? (
                    <div
                      style={abs(L.w - 7.75, L.h - Math.max(24, (L.h * L.h) / (L.h + L.overflow + p.scrollback)), {
                        width: 6,
                        height: Math.max(24, (L.h * L.h) / (L.h + L.overflow + p.scrollback)) + 10,
                        borderRadius: 3,
                        background: "#363636",
                      })}
                    />
                  ) : null}
                </>
              ) : (
                <EmptyState p={p} L={L} />
              )}
              <TitleBar p={p} st={st} L={L} />
              <Composer p={p} st={st} L={L} frame={frame} />
            </div>
          </div>
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: 16,
              boxShadow: "inset 0 0 0 0.5px rgba(255,255,255,0.15)",
              pointerEvents: "none",
            }}
          />
          {p.debugLayout ? <DebugBoxes boxes={L.boxes} /> : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};
