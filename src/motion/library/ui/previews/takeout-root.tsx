import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { GoogleTakeout, type GoogleTakeoutProps } from "../GoogleTakeout";

/**
 * Preview entry of the GoogleTakeout replica: `TakeoutStill`, 1440 x 813, the page at the origin like the dated
 * reference screenshots (2026-12-25):
 *   pnpm exec remotion still src/motion/library/ui/previews/takeout-root.tsx TakeoutStill out/qa/takeout/start.png \
 *     --props='{"locale":"ru"}'
 */
const Still: React.FC<GoogleTakeoutProps> = (props) => (
  <AbsoluteFill style={{ background: "#fff" }}>
    <GoogleTakeout {...props} />
  </AbsoluteFill>
);

const Root: React.FC = () => (
  <Composition
    id="TakeoutStill"
    component={Still}
    width={1440}
    height={813}
    fps={30}
    durationInFrames={300}
    defaultProps={{} as GoogleTakeoutProps}
  />
);

registerRoot(Root);
