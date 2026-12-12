import React from "react";
import { AbsoluteFill, Composition, Freeze, Img, registerRoot, Sequence, staticFile, useCurrentFrame } from "remotion";
import { CameraLayer } from "../../src/components/TimelineFx";
import { TimelineOverlays } from "../../src/components/TimelineOverlays";
import { CutPresentation } from "../../src/components/TimelineCutPresentation";
import { cutWindow } from "./programme";
import { StyledCaptions } from "../../src/motion/library/captions/Captions";
import {
  CAPTION_PRESETS,
  elasticWordBoxPreset,
  captionStyleSchema,
  type CaptionPresetId,
} from "../../src/motion/library/captions/style";
import { still, words, frames, fps } from "./direction";
import type { Shot } from "./programme";
const timebase = { num: fps, den: 1 };
const Plate: React.FC<{ matte?: boolean; close?: boolean }> = ({ matte, close }) => (
  <Img
    src={staticFile(still(matte ? "person" : "plate", useCurrentFrame()))}
    style={{
      position: "absolute",
      width: "100%",
      height: "100%",
      transform: close ? "scale(1.27)" : undefined,
      transformOrigin: "49% 26%",
    }}
  />
);
const demoCut = (block: string, f: number) => {
  const { frames: n, from } = cutWindow(block);
  const side = {
    block,
    from,
    frames: n,
    props:
      block === "cut-flash"
        ? { intensity: 0.58 }
        : block === "match-cut"
          ? { originX: 0.49, originY: 0.26, toX: 0.49, toY: 0.26 }
          : {},
  };
  if (f < from || f >= from + n) return <Plate close={f >= 37} />;
  return (
    <>
      <CutPresentation exiting={side}>
        <Plate />
      </CutPresentation>
      <CutPresentation entering={side}>
        <Plate close />
      </CutPresentation>
    </>
  );
};
function captions(id: string) {
  const hold = id === "caption-phrase-hold";
  const preset = hold
    ? CAPTION_PRESETS["clean-sentence"]
    : id === "caption-word-box"
      ? elasticWordBoxPreset
      : CAPTION_PRESETS[id.slice(8) as CaptionPresetId];
  const props = captionStyleSchema.parse({
    ...preset,
    words,
    language: "en",
    accent: id === "caption-word-box" ? "#2544CF" : "#DAFF64",
    accent2: "#FFB88D",
    placement: "safe-zone",
    ...(hold
      ? {
          phrasing: { breakAt: [78 / fps], pauseMs: 420, tailSec: 0.24 },
          active: { ...preset.active, upcomingOpacity: 1 },
        }
      : {}),
  });
  return <StyledCaptions {...props} />;
}
const Demo: React.FC<{ shot: Shot }> = ({ shot }) => {
  const f = useCurrentFrame();
  if (shot.family === "cut") return demoCut(shot.id, f);
  const overlays = shot.overlays.map((o) =>
    o.block === "re-broll-split-panel" ? { ...o, props: { ...o.props, media: still("jet", f) } } : o,
  );
  const layers = { overlays, timebase };
  return (
    <>
      <CameraLayer {...layers}>
        <Plate />
        {overlays.some((o) => o.layer === "behind-subject") ? (
          <>
            <AbsoluteFill
              style={{
                opacity: Math.max(
                  0,
                  Math.min(1, (f - shot.overlays[0]!.start.num) / 7, (shot.overlays[0]!.end.num - f) / 7),
                ),
                background: "linear-gradient(145deg,#102677 0%,#0B1440 43%,transparent 62%)",
              }}
            />
            <TimelineOverlays {...layers} layer="behind-subject" />
            <Plate matte />
          </>
        ) : null}
      </CameraLayer>
      <TimelineOverlays {...layers} layer="below-captions" />
      {shot.family === "caption" ? captions(shot.id) : null}
      <TimelineOverlays {...layers} layer="above-captions" />
    </>
  );
};
type Props = { shots: Shot[]; sheet: boolean };
const Reel: React.FC<Props> = ({ shots, sheet }) => {
  const f = useCurrentFrame(),
    i = sheet ? f : Math.floor(f / frames);
  const shot = shots[i]!;
  const demo = <Demo shot={shot} />;
  return (
    <AbsoluteFill style={{ backgroundColor: "#0A1222", overflow: "hidden" }}>
      {sheet ? (
        <Freeze frame={shot.poster}>{demo}</Freeze>
      ) : (
        <Sequence from={i * frames} durationInFrames={frames}>
          {demo}
        </Sequence>
      )}
    </AbsoluteFill>
  );
};
registerRoot(() => (
  <Composition
    id="Reel"
    component={Reel}
    fps={fps}
    width={1080}
    height={1920}
    durationInFrames={frames}
    defaultProps={{ shots: [] as Shot[], sheet: false }}
    calculateMetadata={({ props }) => ({
      durationInFrames: props.sheet ? Math.max(frames, props.shots.length) : props.shots.length * frames,
    })}
  />
));
