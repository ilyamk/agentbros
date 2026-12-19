import React from "react";
import {
  AbsoluteFill,
  Composition,
  Img,
  registerRoot,
  staticFile,
  useCurrentFrame,
  type CalculateMetadataFunction,
} from "remotion";
import { MacFinder, macFinderLayout, type MacFinderProps } from "../MacFinder";
import { finderDownloadsProps } from "../finder/downloads";

/**
 * Preview entry of the MacFinder replica.
 *
 * - `FinderColumnsStill`, `FinderPreviewStill`: 1032 x 548 pt, the window at (56, 38) as in the dated
 *   references (render with --scale=2 to compare at retina size). The defaults are generic. The
 *   reference content is private and lives in a git-ignored props file,
 *   public/projects/app-replicas/finder-ref-props.json (keys `columns` and `preview`, each a
 *   MacFinder props object); `refKey` merges one of them in calculateMetadata:
 *     pnpm exec remotion still src/motion/library/ui/previews/finder-root.tsx FinderColumnsStill \
 *       out/qa/finder/columns.png --scale=2 --props='{"refKey":"columns"}'
 *     pnpm exec remotion still src/motion/library/ui/previews/finder-root.tsx FinderPreviewStill \
 *       out/qa/finder/preview.png --scale=2 --props='{"refKey":"preview"}'
 *   Without the file the generic defaults render.
 * - `FinderDownloadsStill`: the same frame on the lessons' Downloads example (finder/downloads.ts); `state` picks
 *   downloads, telegram (the Telegram Lite folder open, DataExport selected), export (DataExport open,
 *   result.json previewed) or applications; `locale` en|ru:
 *     pnpm exec remotion still src/motion/library/ui/previews/finder-root.tsx FinderDownloadsStill \
 *       out/qa/finder/downloads-ru.png --props='{"state":"export","locale":"ru"}'
 * - `FinderDemo`: 1920 x 1080, 10 s: Desktop, click Projects, open acme-web, open App, select an
 *   image, the preview pane appears. A pointer follows `macFinderLayout` targets.
 */

const ORIGIN = { x: 56, y: 38 };

type StillProps = MacFinderProps & { refKey?: string };

const StillFrame: React.FC<StillProps> = ({ refKey: _refKey, ...props }) => (
  <AbsoluteFill style={{ background: "transparent" }}>
    <div style={{ position: "absolute", left: ORIGIN.x, top: ORIGIN.y }}>
      <MacFinder {...props} />
    </div>
  </AbsoluteFill>
);

/** Merges the private reference content (git-ignored) when `refKey` names one of its states. */
const withReference: CalculateMetadataFunction<StillProps> = async ({ props }) => {
  if (!props.refKey) return { props };
  try {
    const res = await fetch(staticFile("projects/app-replicas/finder-ref-props.json"));
    if (!res.ok) return { props };
    const json = (await res.json()) as Record<string, MacFinderProps>;
    return { props: { ...props, ...(json[props.refKey] ?? {}) } };
  } catch {
    return { props };
  }
};

type DownloadsProps = { state?: "downloads" | "telegram" | "export" | "applications"; locale?: "en" | "ru" };

const DownloadsStill: React.FC<DownloadsProps> = ({ state = "downloads", locale = "en" }) => {
  const base = finderDownloadsProps(locale);
  const data = "DataExport_2026-12-19";
  const view: Record<string, MacFinderProps> = {
    downloads: { path: ["Downloads"], selected: "OKKO.dmg", showPreview: false },
    telegram: { path: ["Downloads", "Telegram Lite", data] },
    export: { path: ["Downloads", "Telegram Lite", data], selected: "result.json" },
    applications: { path: ["Applications"], selected: "OKKO", showPreview: false },
  };
  return (
    <AbsoluteFill style={{ background: "transparent" }}>
      <div style={{ position: "absolute", left: ORIGIN.x, top: ORIGIN.y }}>
        <MacFinder {...base} {...view[state]} />
      </div>
    </AbsoluteFill>
  );
};

const previewStillProps: MacFinderProps = {
  path: ["Desktop"],
  selected: "Screenshot 2026-01-12 at 9.14.48 AM",
};

const SCALE = 1.45;

const demoScript: MacFinderProps["script"] = [
  { type: "hover", at: 18, target: "sidebar.Projects" },
  { type: "sidebar", at: 30, label: "Projects" },
  { type: "hover", at: 31, target: null },
  { type: "hover", at: 62, target: "row.0.acme-web" },
  { type: "open", at: 74, name: "acme-web", duration: 14 },
  { type: "hover", at: 75, target: null },
  { type: "hover", at: 112, target: "row.1.App" },
  { type: "open", at: 124, name: "App", duration: 16 },
  { type: "hover", at: 125, target: null },
  { type: "hover", at: 168, target: "row.2.Screenshot 2026-01-12 at 10.24.31.png" },
  { type: "select", at: 180, name: "Screenshot 2026-01-12 at 10.24.31.png", duration: 18 },
  { type: "hover", at: 181, target: null },
];

const demoProps: MacFinderProps = {
  path: ["Desktop"],
  selected: undefined,
  scale: SCALE,
  script: demoScript,
};

/** Pointer path: eased moves between the centres of the targets the script clicks. */
const pointerKeys: { at: number; target: string }[] = [
  { at: 0, target: "search" },
  { at: 30, target: "sidebar.Projects" },
  { at: 74, target: "row.0.acme-web" },
  { at: 124, target: "row.1.App" },
  { at: 180, target: "row.2.Screenshot 2026-01-12 at 10.24.31.png" },
];

const centre = (frame: number, target: string, offsetX = 0) => {
  const b = macFinderLayout(demoProps, frame)[target];
  if (!b) return { x: 0, y: 0 };
  return { x: b[0] + Math.min(b[2] / 2, 60) + offsetX, y: b[1] + b[3] / 2 };
};

const Pointer: React.FC<{ frame: number }> = ({ frame }) => {
  let pos = centre(0, "search");
  for (let i = 1; i < pointerKeys.length; i++) {
    const k = pointerKeys[i];
    const from = centre(pointerKeys[i - 1].at, pointerKeys[i - 1].target);
    const to = centre(k.at - 1, k.target);
    const start = k.at - 22;
    if (frame < start) break;
    const t = Math.min(1, (frame - start) / 20);
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    pos = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e };
  }
  const click = pointerKeys.some((k) => frame >= k.at && frame < k.at + 5 && k.at > 0) ? 0.88 : 1;
  return (
    <svg
      width={26}
      height={36}
      viewBox="0 0 26 36"
      style={{
        position: "absolute",
        left: pos.x - 3,
        top: pos.y - 2,
        transform: `scale(${click})`,
        transformOrigin: "3px 2px",
      }}
    >
      <path
        d="M3 2 L3 27 L9.2 21.4 L13.4 31.2 L17.6 29.4 L13.5 19.8 L21.8 19.8 Z"
        fill="#000"
        stroke="#fff"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
};

const Demo: React.FC<{ wallpaper?: string }> = ({ wallpaper }) => {
  const frame = useCurrentFrame();
  const w = 920 * SCALE;
  const h = 436 * SCALE;
  const left = (1920 - w) / 2;
  const top = (1080 - h) / 2;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(160deg, #1d2a44 0%, #3a2f4f 55%, #14161c 100%)" }}>
      {wallpaper ? (
        <Img
          src={staticFile(wallpaper)}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : null}
      <div style={{ position: "absolute", left, top }}>
        <MacFinder {...demoProps} />
        <Pointer frame={frame} />
      </div>
    </AbsoluteFill>
  );
};

const FinderRoot: React.FC = () => (
  <>
    <Composition
      id="FinderColumnsStill"
      component={StillFrame}
      width={1032}
      height={548}
      fps={30}
      durationInFrames={1}
      defaultProps={{} as StillProps}
      calculateMetadata={withReference}
    />
    <Composition
      id="FinderPreviewStill"
      component={StillFrame}
      width={1032}
      height={548}
      fps={30}
      durationInFrames={1}
      defaultProps={previewStillProps as StillProps}
      calculateMetadata={withReference}
    />
    <Composition
      id="FinderDownloadsStill"
      component={DownloadsStill}
      width={1032}
      height={548}
      fps={30}
      durationInFrames={1}
      defaultProps={{ state: "downloads", locale: "en" } as DownloadsProps}
    />
    <Composition
      id="FinderDemo"
      component={Demo}
      width={1920}
      height={1080}
      fps={30}
      durationInFrames={300}
      defaultProps={{ wallpaper: undefined as string | undefined }}
    />
  </>
);

registerRoot(FinderRoot);
