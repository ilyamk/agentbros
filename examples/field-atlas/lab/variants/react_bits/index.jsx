import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ThreadField } from "./ThreadField.jsx";

const data = window.REPO_DATA;
const gateColours = { user: "#f1b56d", critic: "#93cbbd", measure: "#a7b6f3", none: "#e1ddd1" };
const gateLabels = {
  user: "Human decision",
  critic: "Creative review",
  measure: "Measured check",
  none: "Stage hand-off",
};

function App() {
  const [routeId, setRouteId] = useState(data.routes[0].id);
  const [stageIndex, setStageIndex] = useState(0);
  const [playing, setPlaying] = useState(!matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [interactive, setInteractive] = useState(true);
  const phaseRef = useRef(0);
  const route = data.routes.find((item) => item.id === routeId);
  const stage = route.stages[stageIndex];
  const toolReferences = useMemo(() => route.stages.reduce((total, item) => total + item.tools.length, 0), [route]);
  const uniqueTools = useMemo(() => new Set(route.stages.flatMap((item) => item.tools)).size, [route]);
  const owners = useMemo(() => new Set(route.stages.map((item) => item.agent)).size, [route]);
  const gates = useMemo(() => route.stages.filter((item) => item.gate === "user").length, [route]);
  const sequence = useMemo(
    () =>
      route.stages.map((item, index) => {
        const t = index / (route.stages.length - 1);
        const x = 45 + t * 910;
        const y = 278 + 80 * Math.sin(t * Math.PI * 2.2 - 0.65);
        return { ...item, index, x, y };
      }),
    [route],
  );

  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const changed = () => {
      if (reduced.matches) setPlaying(false);
    };
    reduced.addEventListener("change", changed);
    return () => reduced.removeEventListener("change", changed);
  }, []);

  useEffect(() => {
    if (!playing) return;
    let request = 0;
    let previous = null;
    const frame = (now) => {
      if (document.hidden) previous = null;
      else {
        if (previous !== null) phaseRef.current += Math.min(100, now - previous) / 1800;
        if (phaseRef.current >= 1) {
          phaseRef.current %= 1;
          setStageIndex((index) => (index + 1) % route.stages.length);
        }
        previous = now;
      }
      request = requestAnimationFrame(frame);
    };
    request = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(request);
  }, [playing, route]);

  const selectStage = (index) => {
    setStageIndex(index);
    setPlaying(false);
    phaseRef.current = 0;
  };
  const changeRoute = (id) => {
    setRouteId(id);
    setStageIndex(0);
    phaseRef.current = 0;
  };
  const active = sequence[stageIndex];

  return (
    <main className="shell" data-ready="true">
      <header className="masthead">
        <a href="../../index.html">AGENT BROS. / DATA LAB</a>
        <span>REACT · THREAD FIELD</span>
      </header>
      <section className="intro">
        <div>
          <p className="eyebrow">ROUTE CONFIGURATION / SIGNAL STUDY</p>
          <h1>
            The work
            <br />
            <em>travels in threads.</em>
          </h1>
        </div>
        <p className="lede">
          Follow a production route through its people, tools and decision gates. Every strand corresponds to one
          declared tool reference.
        </p>
      </section>
      <section className="workspace">
        <div className="field-panel">
          <div className="field-toolbar">
            <label>
              PRODUCTION ROUTE
              <select id="route" value={routeId} onChange={(event) => changeRoute(event.target.value)}>
                {data.routes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <button id="play" onClick={() => setPlaying((value) => !value)}>
              {playing ? "Pause motion" : "Play motion"}
            </button>
          </div>
          <div className="field" data-stage={stage.id}>
            <ThreadField
              count={toolReferences}
              intensity={1.1 + stage.outputCount * 0.09}
              separated={stage.gate === "user"}
              colour={gateColours[stage.gate]}
              paused={!playing}
              interactive={interactive}
            />
            <div className="field-heading" aria-hidden="true">
              <span>
                {String(stageIndex + 1).padStart(2, "0")} / {route.stages.length}
              </span>
              <h2>{stage.label}</h2>
            </div>
            <svg className="route-wire" viewBox="0 0 1000 540" aria-label="Ordered production stages">
              <path className="baseline" d={"M" + sequence.map((item) => item.x + "," + item.y).join("L")} />
              {sequence.map((item) => (
                <g
                  key={item.id}
                  className={"stage-node" + (item.index === stageIndex ? " is-active" : "")}
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect ${item.label}`}
                  aria-pressed={item.index === stageIndex}
                  onClick={() => selectStage(item.index)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      selectStage(item.index);
                    }
                  }}
                >
                  <circle className="stage-hit" cx={item.x} cy={item.y} r={13} />
                  <circle
                    className="gate-aura"
                    cx={item.x}
                    cy={item.y}
                    r={item.gate === "user" ? 12 : 8}
                    stroke={gateColours[item.gate]}
                  />
                  <circle
                    className="stage-dot"
                    cx={item.x}
                    cy={item.y}
                    r={item.index === stageIndex ? 6 : 3}
                    fill={gateColours[item.gate]}
                  />
                  <text x={item.x} y={item.y + 29}>
                    {String(item.index + 1).padStart(2, "0")}
                  </text>
                </g>
              ))}
              <circle className="focus-ring" pointerEvents="none" cx={active.x} cy={active.y} r="20" />
            </svg>
            <div className="field-footer">
              <span>{toolReferences} STRANDS / DECLARED TOOL REFERENCES</span>
              <span>DISPLAY TIMING IS ILLUSTRATIVE</span>
            </div>
          </div>
          <div className="stage-controls">
            <label htmlFor="stage">
              SELECT STAGE{" "}
              <span>
                {stageIndex + 1} / {route.stages.length}
              </span>
            </label>
            <input
              id="stage"
              aria-label="Select production stage"
              type="range"
              min="0"
              max={route.stages.length - 1}
              value={stageIndex}
              onChange={(event) => selectStage(Number(event.target.value))}
            />
            <div className="stage-buttons">
              {sequence.map((item) => (
                <button
                  key={item.id}
                  aria-pressed={item.index === stageIndex}
                  style={/** @type {React.CSSProperties} */ ({ "--gate": gateColours[item.gate] })}
                  onClick={() => selectStage(item.index)}
                  title={item.label}
                >
                  {String(item.index + 1).padStart(2, "0")}
                </button>
              ))}
            </div>
          </div>
        </div>
        <aside className="inspector">
          <p className="eyebrow">SELECTED STAGE</p>
          <h2>{stage.label}</h2>
          <p className="gate" style={/** @type {React.CSSProperties} */ ({ "--gate": gateColours[stage.gate] })}>
            {gateLabels[stage.gate]}
          </p>
          <p className="purpose">{stage.purpose}</p>
          <dl>
            <div>
              <dt>OWNER</dt>
              <dd>{stage.agent}</dd>
            </div>
            <div>
              <dt>DECLARED OUTPUTS</dt>
              <dd>{stage.outputCount}</dd>
            </div>
          </dl>
          <p className="eyebrow">CONFIGURED COMMANDS</p>
          <div className="commands">
            {stage.tools.length ? (
              stage.tools.map((tool) => <code key={tool}>{tool}</code>)
            ) : (
              <p>Owner-led stage with no configured command.</p>
            )}
          </div>
          <div className="legend">
            <p>FIELD ENCODING</p>
            <span>Strands = route tool references</span>
            <span>Wave amplitude = declared output count</span>
            <span>Parting = human decision gate</span>
            <label>
              <input type="checkbox" checked={interactive} onChange={(event) => setInteractive(event.target.checked)} />{" "}
              Pointer response
            </label>
          </div>
        </aside>
      </section>
      <section className="metrics" aria-label="Selected route totals">
        {[
          [route.stages.length, "ORDERED STAGES"],
          [owners, "STAGE OWNERS"],
          [uniqueTools, "UNIQUE COMMANDS"],
          [toolReferences, "TOOL REFERENCES"],
          [gates, "HUMAN DECISIONS"],
        ].map(([value, label]) => (
          <div key={label}>
            <strong>{value}</strong>
            <span>{label}</span>
          </div>
        ))}
      </section>
      <footer className="notes">
        <p>
          Source <code>src/lib/film/routes.ts</code> and <code>chain.ts</code> · Snapshot {data.snapshot.commit}
        </p>
        <p>
          React 19.3.1 · Canvas 2D · <a href="meta.json">Study notes</a>
        </p>
      </footer>
    </main>
  );
}

const root = createRoot(document.getElementById("root"));
root.render(<App />);
window.__REACT_BITS_STUDY__ = { dispose: () => root.unmount(), version: "Canvas 2D" };
