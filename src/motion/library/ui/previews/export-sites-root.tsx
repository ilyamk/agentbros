import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { ExportSite, type ExportSiteProps } from "../ExportSite";

/**
 * Preview entry of the ExportSite replicas: `ExportSiteStill`, 1440 x 813, the page at the origin like the references:
 *   pnpm exec remotion still src/motion/library/ui/previews/export-sites-root.tsx ExportSiteStill out/qa/li.png \
 *     --props='{"site":"linkedin","screen":"archive"}'
 */
const Still: React.FC<ExportSiteProps> = (props) => (
  <AbsoluteFill>
    <ExportSite {...props} />
  </AbsoluteFill>
);

const Root: React.FC = () => (
  <Composition
    id="ExportSiteStill"
    component={Still}
    width={1440}
    height={813}
    fps={30}
    durationInFrames={300}
    defaultProps={{} as ExportSiteProps}
  />
);

registerRoot(Root);
