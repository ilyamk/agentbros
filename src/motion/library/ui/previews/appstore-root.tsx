import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { AppStore, appStoreLayout, type AppStoreProps } from "../AppStore";
import { PreviewPointer, pointerAt, type PointerKey } from "./pointer";

/**
 * Preview entry of the AppStore replica (Mac App Store, macOS 26 dark).
 *
 * - `AppStoreStill`: 1180 x 724, the window alone at the origin, like the dated 1x reference (render with --scale=2).
 *   `state` picks the offer button: get, waiting, progress (the ring 60% full), open; `locale` en|ru:
 *     pnpm exec remotion still src/motion/library/ui/previews/appstore-root.tsx AppStoreStill \
 *       out/qa/app-store/open-ru.png --scale=2 --props='{"state":"open","locale":"ru"}'
 *   With the real artwork (pnpm assets:sync --family app-store): add "previews" with the four
 *   shared/app-store/telegram-lite/screen-N.jpg paths and "icon" (…/icon.png) to --props; missing files draw placeholders.
 * - `AppStoreDemo`: 1920 x 1080, 5 s: Get, the waiting ring, the download, Open.
 */

type State = "get" | "waiting" | "progress" | "open";
type StillProps = AppStoreProps & { state?: State };

const stateProps: Record<State, AppStoreProps> = {
  get: { offer: "get" },
  waiting: { offer: "waiting" },
  progress: { offer: "progress", progress: 0.6 },
  open: { offer: "open" },
};

const StillFrame: React.FC<StillProps> = ({ state = "open", ...props }) => (
  <AbsoluteFill style={{ background: "transparent" }}>
    <AppStore shadow={false} {...stateProps[state]} {...props} />
  </AbsoluteFill>
);

const SCALE = 1.25;
const demoProps: AppStoreProps = {
  scale: SCALE,
  script: [
    { type: "hover", at: 20, target: "offer" },
    { type: "press", at: 30, target: "offer" },
    { type: "get", at: 32, wait: 16, duration: 70 },
  ],
};

const keys: PointerKey[] = [
  { at: 0, target: "search" },
  { at: 24, target: "offer" },
  { at: 130, target: "offer" },
];

const Demo: React.FC = () => {
  const w = 1180 * SCALE;
  const h = 724 * SCALE;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(160deg, #1d2a44 0%, #3a2f4f 55%, #14161c 100%)" }}>
      <div style={{ position: "absolute", left: (1920 - w) / 2, top: (1080 - h) / 2 }}>
        <AppStore {...demoProps} />
        <PreviewPointer at={(frame) => pointerAt(frame, keys, (f, t) => appStoreLayout(demoProps, f)[t])} />
      </div>
    </AbsoluteFill>
  );
};

const AppStoreRoot: React.FC = () => (
  <>
    <Composition
      id="AppStoreStill"
      component={StillFrame}
      width={1180}
      height={724}
      fps={30}
      durationInFrames={1}
      defaultProps={{ state: "open" } as StillProps}
    />
    <Composition id="AppStoreDemo" component={Demo} width={1920} height={1080} fps={30} durationInFrames={150} />
  </>
);

registerRoot(AppStoreRoot);
