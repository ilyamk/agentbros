import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { OkkoBrowser, type OkkoBrowserProps } from "../OkkoBrowser";

/**
 * Preview entry of the OkkoBrowser replica (OKKO Browser 1.3.0, dark).
 *
 * - `OkkoBrowserStill`: 1440 x 900, any props:
 *     pnpm exec remotion still src/motion/library/ui/previews/okko-browser-root.tsx OkkoBrowserStill \
 *       out/qa/okko-browser/import.png --props='{"start":"import","locale":"ru"}'
 * - `OkkoBrowserRefNewTab`, `OkkoBrowserRefPage`: 1600 x 976, behind other windows, laid out like the captures of
 *   2026-12-27 for a side-by-side check (the page itself is ours).
 */
const Still: React.FC<OkkoBrowserProps> = (props) => (
  <AbsoluteFill>
    <OkkoBrowser shadow={false} {...props} />
  </AbsoluteFill>
);

const reference: OkkoBrowserProps = {
  width: 1600,
  height: 976,
  active: false,
  blocked: 1,
  tabs: [
    { id: "own", title: "OKKO Browser" },
    { id: "t1", title: "Example Domain", group: "g1" },
    { id: "t2", title: "Example Domain", group: "g1" },
  ],
  groups: [{ id: "g1", title: "claude/return-terms", color: "green" }],
  profiles: [
    { name: "Studio", state: "working" },
    { name: "Sales", color: "#48494a" },
    { name: "Support", color: "#55348b", state: "working" },
    { name: "Research", color: "#3f7d37" },
  ],
  css: "p{margin:0;padding-top:250px;text-align:center;color:#fff}",
  pages: { main: { tab: "t1", address: "example.com", background: "#222222", html: "<p>Example Domain</p>" } },
};

const Root: React.FC = () => (
  <>
    <Composition
      id="OkkoBrowserStill"
      component={Still}
      width={1440}
      height={900}
      fps={30}
      durationInFrames={300}
      defaultProps={{} as OkkoBrowserProps}
    />
    <Composition
      id="OkkoBrowserRefNewTab"
      component={Still}
      width={1600}
      height={976}
      fps={30}
      durationInFrames={1}
      defaultProps={
        {
          ...reference,
          start: "newtab",
          pages: { ...reference.pages, newtab: { tab: "own" } },
          bookmarks: [
            { title: "harborlane.example", icon: "H", iconColor: "#1f6f72" },
            { title: "stillwater.example", icon: "S", iconColor: "#3a7d6b" },
          ],
        } as OkkoBrowserProps
      }
    />
    <Composition
      id="OkkoBrowserRefPage"
      component={Still}
      width={1600}
      height={976}
      fps={30}
      durationInFrames={1}
      defaultProps={reference}
    />
  </>
);

registerRoot(Root);
