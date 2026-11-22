import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Chord, type CustomLayerProps } from "@nivo/chord";
import { HeatMap } from "@nivo/heatmap";

type Stage = { id: string; label: string; gate: string; agent: string; tools: string[] };
type Route = { id: string; label: string; stages: Stage[] };
type Block = { id: string; name: string; category: string; tags: string[] };
type RepoData = {
  blocks: Block[];
  blockGroups: { id: string; count: number }[];
  routes: Route[];
  commands: { id: string; group: string; groupLabel: string }[];
  commandGroups: { id: string; count: number; label: string }[];
  summary: { blocks: number; routes: number; commands: number };
};
declare global {
  interface Window {
    REPO_DATA: RepoData;
    NIVO_LAB?: { metrics: Record<string, number>; setScene: (scene: Scene) => void };
  }
}
type Scene = "chord" | "matrix";
type Pair = { source: string; target: string };
const systemCategories = new Set(["ui", "data", "scenes", "kinetic", "camera", "typography"]);

function SelectedArc({ center, arcs, arcGenerator, active }: CustomLayerProps & { active: string }) {
  const arc = arcs.find((item) => item.id === active);
  const path = arc ? arcGenerator(arc) : null;
  return path ? (
    <g transform={`translate(${center[0]} ${center[1]})`} pointerEvents="none" aria-hidden="true">
      <path d={path} fill="none" stroke="#242621" strokeWidth={2.4} data-active-arc={active} />
    </g>
  ) : null;
}
const repo = window.REPO_DATA;
const colours = [
  "#ab3427",
  "#c45d39",
  "#be8150",
  "#697350",
  "#88906c",
  "#a5ab8b",
  "#314a46",
  "#5b7970",
  "#98aba1",
  "#414e65",
  "#79869c",
  "#acabb1",
];
const categories = repo.blockGroups.map((group) => group.id);
const colour = new Map(categories.map((id, index) => [id, colours[index]]));
const commandById = new Map(repo.commands.map((command) => [command.id, command]));
const byCategory = new Map(categories.map((id) => [id, repo.blocks.filter((block) => block.category === id)]));
const tags = new Map(categories.map((id) => [id, new Set(byCategory.get(id)!.flatMap((block) => block.tags))]));
const label = (id: string) => (id === "three" ? "3D" : id === "ui" ? "UI" : id.charAt(0).toUpperCase() + id.slice(1));

function sharedTags(source: string, target: string) {
  return [...tags.get(source)!].filter((tag) => tags.get(target)!.has(tag)).sort();
}
function pairCount(source: string, target: string) {
  let count = 0;
  for (const a of byCategory.get(source)!) {
    for (const b of byCategory.get(target)!) {
      if (a.tags.some((tag) => b.tags.includes(tag))) count++;
    }
  }
  return count;
}

const allSharedPairs = categories
  .flatMap((a, i) => categories.slice(i + 1).map((b) => pairCount(a, b)))
  .reduce((a, b) => a + b, 0);
const allSharedTags = categories
  .flatMap((a, i) => categories.slice(i + 1).map((b) => sharedTags(a, b).length))
  .reduce((a, b) => a + b, 0);
const totalMentions = repo.routes.reduce(
  (sum, route) => sum + route.stages.reduce((n, stage) => n + stage.tools.length, 0),
  0,
);
const groups = repo.commandGroups.filter((group) =>
  repo.routes.some((route) =>
    route.stages.some((stage) => stage.tools.some((tool) => commandById.get(tool)?.group === group.id)),
  ),
);

function useSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 650, height: 650 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      setSize({ width, height: Math.min(680, Math.max(340, width * 0.88)) });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, ...size };
}

const theme = {
  fontFamily: 'ui-monospace, "SFMono-Regular", Consolas, monospace',
  fontSize: 10,
  text: { fill: "#34382f" },
  labels: { text: { fontSize: 10, fontWeight: 600 } },
  axis: {
    ticks: { line: { stroke: "#c9c7bc" }, text: { fill: "#51574c", fontSize: 10 } },
    domain: { line: { stroke: "#c9c7bc" } },
  },
  tooltip: {
    container: {
      background: "#fffdf6",
      color: "#22291f",
      border: "1px solid #c9c7bc",
      fontSize: 12,
      borderRadius: 0,
      boxShadow: "0 4px 24px #1b251d1c",
    },
  },
};
const motion = { mass: 1, tension: 78, friction: 23, clamp: false };

function App() {
  const [scene, setScene] = useState<Scene>("chord");
  const [metric, setMetric] = useState("tags");
  const [scope, setScope] = useState("all");
  const [gate, setGate] = useState("all");
  const [order, setOrder] = useState("route");
  const [selected, setSelected] = useState("ui");
  const [pair, setPair] = useState<Pair | null>(null);
  const [cell, setCell] = useState({ route: repo.routes[0].id, group: "film" });
  const [animate, setAnimate] = useState(!matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [tour, setTour] = useState(false);
  const size = useSize();
  const narrow = size.width < 530;

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => {
      if (media.matches) {
        setAnimate(false);
        setTour(false);
      }
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);

  useEffect(() => {
    if (!tour) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      if (scene === "chord") setMetric((value) => (value === "tags" ? "pairs" : "tags"));
      else setGate((value) => (value === "all" ? "user" : value === "user" ? "critic" : "all"));
    }, 4800);
    return () => clearInterval(timer);
  }, [tour, scene]);

  useEffect(() => {
    window.NIVO_LAB = {
      metrics: {
        blocks: repo.blocks.length,
        categories: categories.length,
        crossCategoryPairs: allSharedPairs,
        crossCategoryTagIncidences: allSharedTags,
        routeToolMentions: totalMentions,
      },
      setScene,
    };
    return () => {
      delete window.NIVO_LAB;
    };
  }, []);

  const visibleCategories = scope === "all" ? categories : categories.filter((id) => systemCategories.has(id));
  const currentCategory = visibleCategories.includes(selected) ? selected : visibleCategories[0];
  const matrix = useMemo(
    () =>
      visibleCategories.map((a) =>
        visibleCategories.map((b) => (a === b ? 0 : metric === "tags" ? sharedTags(a, b).length : pairCount(a, b))),
      ),
    [scope, metric],
  );
  const relationRows = visibleCategories
    .filter((id) => id !== currentCategory)
    .map((id) => ({
      id,
      value: metric === "tags" ? sharedTags(currentCategory, id).length : pairCount(currentCategory, id),
    }))
    .sort((a, b) => b.value - a.value);
  const activePair =
    pair && visibleCategories.includes(pair.source) && visibleCategories.includes(pair.target)
      ? pair
      : { source: currentCategory, target: relationRows[0].id };
  const pairTags = sharedTags(activePair.source, activePair.target);
  const matchingBlocks = byCategory
    .get(activePair.source)!
    .filter((block) => block.tags.some((tag) => tags.get(activePair.target)!.has(tag)));

  function mentions(route: Route, group: string) {
    return route.stages
      .filter((stage) => gate === "all" || stage.gate === gate)
      .flatMap((stage) => stage.tools)
      .filter((tool) => commandById.get(tool)?.group === group);
  }
  const orderedRoutes = [...repo.routes];
  if (order === "density")
    orderedRoutes.sort((a, b) =>
      groups.reduce((sum, group) => sum + mentions(b, group.id).length - mentions(a, group.id).length, 0),
    );
  const heatmap = orderedRoutes.map((route) => ({
    id: route.label,
    routeId: route.id,
    data: groups.map((group) => ({ x: group.id, y: mentions(route, group.id).length })),
  }));
  const selectedRoute = repo.routes.find((route) => route.id === cell.route)!;
  const selectedTools = mentions(selectedRoute, cell.group);
  const distinctSelectedTools = [...new Set(selectedTools)];
  const selectedStages = selectedRoute.stages.filter(
    (stage) =>
      (gate === "all" || stage.gate === gate) &&
      stage.tools.some((tool) => commandById.get(tool)?.group === cell.group),
  );
  const maxValue = Math.max(1, ...heatmap.flatMap((route) => route.data.map((cell) => cell.y)));

  function chooseCategory(id: string) {
    setSelected(id);
    setPair(null);
    setTour(false);
  }

  return (
    <main>
      <header className="masthead">
        <div>
          <p className="eyebrow">AGENT BROS. PICTURES / REPOSITORY RELATIONSHIPS</p>
          <h1>
            Shared <em>language.</em>
          </h1>
        </div>
        <p className="intro">
          Follow the vocabulary between motion components, then compare the tools declared across production routes.
        </p>
      </header>
      <nav className="toolbar" aria-label="Visualisation controls">
        <div className="tabs">
          <button
            className={scene === "chord" ? "active" : ""}
            aria-pressed={scene === "chord"}
            onClick={() => setScene("chord")}
          >
            Library relationships
          </button>
          <button
            className={scene === "matrix" ? "active" : ""}
            aria-pressed={scene === "matrix"}
            onClick={() => setScene("matrix")}
          >
            Production matrix
          </button>
        </div>
        <div className="motion-controls">
          <label>
            <input
              type="checkbox"
              checked={animate}
              onChange={(event) => {
                setAnimate(event.target.checked);
                if (!event.target.checked) setTour(false);
              }}
            />{" "}
            Animate changes
          </label>
          <button
            aria-pressed={tour}
            onClick={() => {
              setTour(!tour);
              if (!tour) setAnimate(true);
            }}
          >
            {tour ? "Stop guided cycle" : "Guided cycle"}
          </button>
        </div>
      </nav>

      <div className="workspace">
        <section
          className="chart-panel"
          aria-label={scene === "chord" ? "Motion library chord diagram" : "Production tool family matrix"}
        >
          <div className="chart-heading">
            <p>{scene === "chord" ? "CROSS-CATEGORY RELATIONSHIPS" : "DECLARED TOOLS / STAGE REFERENCES"}</p>
            <span>React + Nivo / SVG</span>
          </div>
          <div className="chart-options">
            {scene === "chord" ? (
              <>
                <label>
                  Ribbon weight
                  <select
                    value={metric}
                    onChange={(event) => {
                      setMetric(event.target.value);
                      setTour(false);
                    }}
                  >
                    <option value="tags">Shared tags</option>
                    <option value="pairs">Linked block pairs</option>
                  </select>
                </label>
                <label>
                  Categories
                  <select
                    value={scope}
                    onChange={(event) => {
                      const value = event.target.value;
                      setScope(value);
                      setPair(null);
                      if (value === "system" && !systemCategories.has(selected)) chooseCategory("ui");
                    }}
                  >
                    <option value="all">All twelve</option>
                    <option value="system">Data & interfaces</option>
                  </select>
                </label>
              </>
            ) : (
              <>
                <label>
                  Stage gate
                  <select
                    value={gate}
                    onChange={(event) => {
                      setGate(event.target.value);
                      setTour(false);
                    }}
                  >
                    <option value="all">All stages</option>
                    <option value="user">User approval</option>
                    <option value="critic">Creative critic</option>
                    <option value="measure">Measured check</option>
                    <option value="none">No gate</option>
                  </select>
                </label>
                <label>
                  Route order
                  <select value={order} onChange={(event) => setOrder(event.target.value)}>
                    <option value="route">Repository order</option>
                    <option value="density">Tool references</option>
                  </select>
                </label>
              </>
            )}
          </div>
          <div ref={size.ref} className="chart-size">
            {scene === "chord" ? (
              <Chord
                width={size.width}
                height={size.height}
                data={matrix}
                keys={visibleCategories}
                layers={[
                  "ribbons",
                  "arcs",
                  (props) => <SelectedArc {...props} active={currentCategory} />,
                  "labels",
                  "legends",
                ]}
                margin={{
                  top: narrow ? 18 : 55,
                  right: narrow ? 18 : 90,
                  bottom: narrow ? 18 : 55,
                  left: narrow ? 18 : 90,
                }}
                label={(datum) => label(datum.id)}
                colors={(datum) => colour.get(datum.id)!}
                padAngle={0.036}
                innerRadiusRatio={0.92}
                innerRadiusOffset={0.012}
                arcBorderWidth={0}
                arcOpacity={1}
                activeArcOpacity={1}
                inactiveArcOpacity={0.24}
                ribbonOpacity={0.5}
                activeRibbonOpacity={0.85}
                inactiveRibbonOpacity={0.065}
                ribbonBorderWidth={0.25}
                ribbonBorderColor={{ from: "color", modifiers: [["darker", 0.35]] }}
                ribbonBlendMode="multiply"
                labelOffset={15}
                labelRotation={0}
                labelTextColor="#424b3d"
                enableLabel={!narrow}
                animate={animate}
                motionConfig={motion}
                theme={theme}
                onArcClick={(arc) => chooseCategory(arc.id)}
                onRibbonClick={(ribbon) => {
                  setPair({ source: ribbon.source.id, target: ribbon.target.id });
                  setSelected(ribbon.source.id);
                  setTour(false);
                }}
                arcTooltip={({ arc }) => (
                  <div className="tooltip">
                    <strong>{label(arc.id)}</strong>
                    <br />
                    {byCategory.get(arc.id)!.length} blocks · {arc.value} weighted connections
                  </div>
                )}
                ribbonTooltip={({ ribbon }) => (
                  <div className="tooltip">
                    <strong>
                      {label(ribbon.source.id)} ↔ {label(ribbon.target.id)}
                    </strong>
                    <br />
                    {metric === "tags"
                      ? sharedTags(ribbon.source.id, ribbon.target.id).length + " shared tags"
                      : pairCount(ribbon.source.id, ribbon.target.id) + " linked block pairs"}
                  </div>
                )}
                role="img"
                ariaLabel="Motion categories linked by shared vocabulary. Use the category selector for keyboard inspection."
              />
            ) : (
              <div className="matrix-scroll" tabIndex={0} aria-label="Scrollable route matrix">
                <HeatMap
                  width={Math.max(660, size.width)}
                  height={Math.max(490, size.height)}
                  data={heatmap}
                  margin={{ top: 67, right: 26, bottom: 30, left: 130 }}
                  axisTop={{ tickSize: 0, tickPadding: 12, tickRotation: -40 }}
                  axisLeft={{ tickSize: 0, tickPadding: 12 }}
                  axisBottom={null}
                  colors={(computed) => {
                    const n = (computed.value ?? 0) / maxValue;
                    const r = Math.round(235 - n * 68);
                    const g = Math.round(231 - n * 187);
                    const b = Math.round(219 - n * 180);
                    return n === 0 ? "#f0eee5" : `rgb(${r},${g},${b})`;
                  }}
                  emptyColor="#f0eee5"
                  enableLabels={true}
                  label={(computed) => (computed.value ? String(computed.value) : "·")}
                  labelTextColor={(computed) => ((computed.value ?? 0) / maxValue > 0.56 ? "#fff9ed" : "#584d3d")}
                  cellComponent="rect"
                  borderWidth={0}
                  borderRadius={1}
                  xInnerPadding={0.08}
                  yInnerPadding={0.1}
                  hoverTarget="rowColumn"
                  inactiveOpacity={0.42}
                  activeOpacity={1}
                  animate={animate}
                  motionConfig={motion}
                  theme={theme}
                  onClick={(computed) => {
                    setCell({
                      route: repo.routes.find((route) => route.label === computed.serieId)!.id,
                      group: String(computed.data.x),
                    });
                    setTour(false);
                  }}
                  tooltip={({ cell }) => (
                    <div className="tooltip">
                      <strong>
                        {cell.serieId} / {label(String(cell.data.x))}
                      </strong>
                      <br />
                      {cell.value} configured stage-tool references
                    </div>
                  )}
                  role="img"
                  ariaLabel="Production routes by command family. Each cell counts tool references declared in the selected stages."
                />
              </div>
            )}
          </div>
          <div className="chart-footer">
            <span>{scene === "chord" ? "docs/library/catalogue.json" : "src/lib/film/chain.ts + routes.ts"}</span>
            <span>{scene === "chord" ? "Click an arc or ribbon" : "Click a cell to trace its source"}</span>
          </div>
        </section>

        <aside aria-live="polite">
          {scene === "chord" ? (
            <>
              <p className="eyebrow">COMPONENT VOCABULARY</p>
              <h2>
                One library.
                <br />
                <em>Many connections.</em>
              </h2>
              <p>Each arc is a motion category. A ribbon joins two categories that use the same tags.</p>
              <dl className="metrics">
                <div>
                  <dt>BLOCKS</dt>
                  <dd>{repo.blocks.length}</dd>
                </div>
                <div>
                  <dt>CATEGORIES</dt>
                  <dd>{categories.length}</dd>
                </div>
              </dl>
              <label className="field-label" htmlFor="category">
                Inspect a category
              </label>
              <select id="category" value={currentCategory} onChange={(event) => chooseCategory(event.target.value)}>
                {visibleCategories.map((id) => (
                  <option key={id} value={id}>
                    {label(id)} · {byCategory.get(id)!.length} blocks
                  </option>
                ))}
              </select>
              <div className="pair-readout">
                <p className="eyebrow">SELECTED RELATIONSHIP</p>
                <h3>
                  {label(activePair.source)} <span>↔</span> {label(activePair.target)}
                </h3>
                <strong className="large-number">
                  {metric === "tags" ? pairTags.length : pairCount(activePair.source, activePair.target)}
                </strong>
                <p>
                  {metric === "tags"
                    ? "distinct tags used in both categories"
                    : "cross-category block pairs sharing at least one tag"}
                </p>
                <div className="tag-list">
                  {pairTags.slice(0, 14).map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
              </div>
              <div className="relations" aria-label="Related categories">
                {relationRows.slice(0, 5).map(({ id, value }) => (
                  <button key={id} onClick={() => setPair({ source: currentCategory, target: id })}>
                    <span>{label(id)}</span>
                    <span className="relation-bar">
                      <i
                        style={{
                          width: `${(100 * value) / Math.max(1, relationRows[0].value)}%`,
                          background: colour.get(id),
                        }}
                      />
                    </span>
                    <strong>{value}</strong>
                  </button>
                ))}
              </div>
              <details>
                <summary>Inspect matching blocks</summary>
                <ul>
                  {matchingBlocks.slice(0, 12).map((block) => (
                    <li key={block.id}>{block.name}</li>
                  ))}
                </ul>
              </details>
              <p className="method">
                Each ribbon is counted once between two categories. Switching weight recalculates the same
                relationships. Arc length is the sum of its ribbon weights.
              </p>
            </>
          ) : (
            <>
              <p className="eyebrow">PRODUCTION CONFIGURATION</p>
              <h2>
                Every tool
                <br />
                <em>has a place.</em>
              </h2>
              <p>Read a route across the command families it declares. Colour intensity follows the reference count.</p>
              <dl className="metrics">
                <div>
                  <dt>ROUTES</dt>
                  <dd>{repo.routes.length}</dd>
                </div>
                <div>
                  <dt>REFERENCES</dt>
                  <dd>{heatmap.reduce((sum, route) => sum + route.data.reduce((n, cell) => n + cell.y, 0), 0)}</dd>
                </div>
              </dl>
              <label className="field-label" htmlFor="route">
                Inspect a route
              </label>
              <select
                id="route"
                value={cell.route}
                onChange={(event) => setCell({ ...cell, route: event.target.value })}
              >
                {repo.routes.map((route) => (
                  <option key={route.id} value={route.id}>
                    {route.label}
                  </option>
                ))}
              </select>
              <label className="field-label" htmlFor="family">
                Command family
              </label>
              <select
                id="family"
                value={cell.group}
                onChange={(event) => setCell({ ...cell, group: event.target.value })}
              >
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {label(group.id)}
                  </option>
                ))}
              </select>
              <div className="pair-readout">
                <p className="eyebrow">SELECTED CELL</p>
                <h3>
                  {selectedRoute.label} <span>/</span> {label(cell.group)}
                </h3>
                <strong className="large-number">{selectedTools.length}</strong>
                <p>stage-tool references · {distinctSelectedTools.length} distinct commands</p>
                <div className="tag-list">
                  {distinctSelectedTools.map((tool) => (
                    <span key={tool}>{tool}</span>
                  ))}
                </div>
              </div>
              <details open>
                <summary>{selectedStages.length} source stages</summary>
                <ul>
                  {selectedStages.map((stage) => (
                    <li key={stage.id}>
                      <strong>{stage.label}</strong>
                      <span className="stage-owner">
                        {stage.agent} · {stage.gate}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
              <p className="method">
                A reference means a command is declared for a stage. This snapshot describes the production
                configuration. The guided cycle illustrates gate filtering.
              </p>
            </>
          )}
        </aside>
      </div>
      <footer>
        <span>React 19.3.1 · Nivo 0.99.0</span>
        <span>Repository snapshot · transitions illustrate filter changes</span>
        <a href="meta.json">Experiment notes</a>
      </footer>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing React mount");
createRoot(root).render(<App />);
