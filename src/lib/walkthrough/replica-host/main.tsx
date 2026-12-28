/**
 * The replica host: a page that plays an app replica (Finder, Codex, Claude Code) so `capture:app` can record it as if
 * it were the real app. It reads `window.__tourData` = { app, props, fps }, draws the replica at the frame of the page
 * clock (the capturer's injected clock), and lays an invisible element with `data-tour="<target>"` over every box of
 * the replica's layout, so walkthrough targets ({ tour: "send" }), clicks, hovers and focus tracks resolve on it.
 *
 * Input becomes replica events at the frame it happens: a click on a target maps to the app's own event (a sidebar
 * row selects, `send` sends), and the walkthrough's `state` action appends any event (`type`, `stream`, `think`…)
 * through `window.__tour.state(type, data)`. Built by replica-host/build.ts; never part of a Remotion bundle.
 */
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Thumbnail } from "@remotion/player";
import { replicaApps, type ReplicaApp } from "./apps";

type HostData = { app: ReplicaApp; props?: Record<string, unknown>; fps?: number };
type Event = { type: string; at: number } & Record<string, unknown>;

declare global {
  interface Window {
    __tourData?: HostData;
    __tour?: { state: (name: string, data: unknown) => Promise<void> };
  }
}

// The capturer injects __tourData; `?app=` opens a replica with its defaults for a quick look.
const data: HostData = window.__tourData ?? {
  app: (new URLSearchParams(location.search).get("app") ?? "codex") as ReplicaApp,
};
const app = replicaApps[data.app];
if (!app) throw new Error(`Replica host: unknown app "${String(data.app)}"`);
const fps = data.fps ?? 30;
const base = (data.props ?? {}) as Record<string, unknown>;
const authored = ((base.script as Event[] | undefined) ?? []).slice();
const live: Event[] = [];
const frameNow = () => Math.max(0, Math.round((performance.now() / 1000) * fps));

const Host: React.FC<{ frame: number }> = ({ frame }) => {
  const props = { ...app.fixed(base), script: [...authored, ...live].sort((a, b) => a.at - b.at) };
  const [width, height] = app.size(props);
  const boxes = app.layout(props, frame);
  const click = (target: string) => {
    const event = app.click(target, frameNow());
    if (event) live.push(event);
  };
  // A page drawn from data (the OKKO Browser replica) links its states with data-go="<page id>".
  const follow = (event: React.MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-go]") : null;
    if (!link) return;
    event.preventDefault();
    live.push({ type: "page", page: link.dataset.go, at: frameNow() });
  };
  return (
    <div style={{ position: "relative", width, height, overflow: "hidden" }} onClick={follow}>
      <Thumbnail
        component={app.component}
        inputProps={props}
        frameToDisplay={frame}
        durationInFrames={Math.max(frame + 1, 60 * 60 * fps)}
        compositionWidth={width}
        compositionHeight={height}
        fps={fps}
        style={{ width, height }}
      />
      {Object.entries(boxes).map(([name, [x, y, w, h]]) => (
        <div
          key={name}
          data-tour={name}
          role="button"
          aria-label={name}
          onClick={() => click(name)}
          style={{ position: "absolute", left: x, top: y, width: w, height: h, cursor: app.cursor(name) }}
        />
      ))}
    </div>
  );
};

document.body.style.margin = "0";
document.body.style.background = app.background;
const container = document.createElement("div");
document.body.appendChild(container);
const root = createRoot(container);
let shown = -1;
const draw = () => {
  const frame = frameNow();
  if (frame !== shown) {
    shown = frame;
    try {
      flushSync(() => root.render(<Host frame={frame} />));
    } catch (error) {
      // A bad prop shows on the page (and in the capture's console), not as every target missing.
      console.error(error);
      flushSync(() => root.render(<pre style={{ color: "#f66", padding: 24 }}>{String(error)}</pre>));
    }
  }
};
const tick = () => {
  draw();
  requestAnimationFrame(tick);
};
window.__tour = {
  state: async (name, value) => {
    live.push({ ...((value ?? {}) as Record<string, unknown>), type: name, at: frameNow() });
    shown = -1;
    draw();
  },
};
tick();
