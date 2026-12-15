/**
 * Preview entry for the Codex desktop replica (`ui/CodexApp.tsx`):
 * - `CodexRefEmpty`: still at the empty-state reference's point size (1318 x 931, window 1206 x 819 at 56,38).
 * - `CodexRefThread`: still at the thread reference's point size (1427 x 942, window 1315 x 830 at 56,38).
 *   Both render neutral defaults; pass `--props=public/projects/app-replicas/codex-ref-props.json`
 *   (git-ignored, keys `empty` and `thread`) to set the reference copy, and `--scale=2` to compare
 *   with the retina screenshots (codex-empty-dark-2026-12-14.png, codex-running-thread-dark-2026-12-14.png).
 * - `CodexDemo`: 12 s at 1920 x 1080, window centred over a dark desktop: type a prompt in the empty
 *   state, send, think, a tool line, a streamed answer, finish.
 */
import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { CodexApp, type CodexAppProps } from "../CodexApp";
import { codexDemoProps } from "../codex/demo";

type RefProps = { empty?: CodexAppProps; thread?: CodexAppProps };

const RefStill: React.FC<{ app: CodexAppProps }> = ({ app }) => (
  <AbsoluteFill style={{ background: "transparent" }}>
    <CodexApp {...app} x={56} y={38} />
  </AbsoluteFill>
);

const RefEmpty: React.FC<RefProps> = ({ empty }) => (
  <RefStill app={{ mode: "empty", width: 1206, height: 819, running: false, selected: "docs-site", ...empty }} />
);
const RefThread: React.FC<RefProps> = ({ thread }) => <RefStill app={{ width: 1315, height: 830, ...thread }} />;

const Demo: React.FC<CodexAppProps> = (props) => (
  <AbsoluteFill style={{ background: "radial-gradient(120% 90% at 30% 20%, #2b3346 0%, #151821 55%, #0b0c10 100%)" }}>
    <CodexApp {...props} />
  </AbsoluteFill>
);

const Root: React.FC = () => (
  <>
    <Composition
      id="CodexRefEmpty"
      component={RefEmpty}
      width={1318}
      height={931}
      fps={30}
      durationInFrames={1}
      defaultProps={{} as RefProps}
    />
    <Composition
      id="CodexRefThread"
      component={RefThread}
      width={1427}
      height={942}
      fps={30}
      durationInFrames={1}
      defaultProps={{} as RefProps}
    />
    <Composition
      id="CodexDemo"
      component={Demo}
      width={1920}
      height={1080}
      fps={30}
      durationInFrames={360}
      defaultProps={{ ...codexDemoProps, scale: 1.15 }}
    />
  </>
);

registerRoot(Root);
