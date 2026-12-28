import { Composition, registerRoot } from "remotion";
import { WalkthroughChapter, calculateWalkthroughMetadata, type WalkthroughChapterProps } from "./WalkthroughChapter";
import { WalkthroughShort, calculateShortMetadata, type WalkthroughShortProps } from "./WalkthroughShort";

/**
 * Entry of walkthrough renders (`walkthrough:render`), kept out of src/Root.tsx: its metadata loads a project's
 * timeline and capture, which do not exist in a fresh checkout. One composition per format; the stage, camera and
 * captions lay themselves out for the frame they are given. `WalkthroughShort` is the vertical film of a style whose
 * `vertical.layout` is `short`.
 */
const defaultProps: WalkthroughChapterProps = { project: "demo", chapter: "intro", locale: "en" };
const shortProps: WalkthroughShortProps = { ...defaultProps };

const FORMATS = [
  { id: "WalkthroughLandscape", width: 1920, height: 1080 },
  { id: "WalkthroughVertical", width: 1080, height: 1920 },
  { id: "WalkthroughSquare", width: 1080, height: 1080 },
] as const;

const WalkthroughRoot: React.FC = () => (
  <>
    {FORMATS.map((format) => (
      <Composition
        key={format.id}
        id={format.id}
        component={WalkthroughChapter}
        width={format.width}
        height={format.height}
        fps={30}
        durationInFrames={30}
        defaultProps={defaultProps}
        calculateMetadata={calculateWalkthroughMetadata}
      />
    ))}
    <Composition
      id="WalkthroughShort"
      component={WalkthroughShort}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={30}
      defaultProps={shortProps}
      calculateMetadata={calculateShortMetadata}
    />
  </>
);

registerRoot(WalkthroughRoot);
