import { clipSourceFrame, visualObjectPosition } from "../lib/timeline-ir/reframe";
import { coverRect, matteFileFor } from "../lib/fx/matte";
import { cutSplit } from "../lib/fx/cut-transitions";
import { CutPresentation, type CutSide } from "./TimelineCutPresentation";
import { attenuateAudio } from "../lib/audio/clip-gain";
import React from "react";
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  Freeze,
  Img,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Audio, Video } from "@remotion/media";
import { SceneSchema } from "../types/video";
import type { TimelineIR } from "../types/timeline";
import type { ProjectVideoProps } from "../lib/project-props";
import { compileTimelineIR } from "../lib/timeline-ir/compiler";
import { numeric } from "../lib/timeline-ir/rational";
import { audioClipTiming, handleTiming, mediaTiming, renderBoundary } from "../lib/timeline-ir/render";
import { SceneRenderer } from "./PromoVideo";
import { StockVideoScene } from "./StockVideoScene";
import { TalkingHeadPanel } from "./TalkingHeadScene";
import { TalkingHeadLayout } from "../templates/talkinghead/TalkingHeadLayout";
import { KaraokeCaptions } from "../templates/talkinghead/KaraokeCaptions";
import { TimelineCaptions } from "./TimelineCaptions";
import { TimelineOverlays } from "./TimelineOverlays";
import { CameraLayer } from "./TimelineFx";
import { captionYieldOpacity, overlayRenders } from "../lib/timeline-ir/overlays";
import { resolveCaptionStyle, timelineCaptionWords } from "../lib/captions/profiles";
import { CanvasMoodContext } from "../templates/leftpanel/_canvas";
import { spacing, captionLayout } from "../lib/design-tokens";

type Snapshot = ReturnType<typeof compileTimelineIR>;
type Clip = Snapshot["tracks"][number]["clips"][number];
const url = (source: string) => (/^https?:\/\//.test(source) ? source : staticFile(source));

/** The burned-caption band, which gives way while a card with `yieldCaptions` owns it (opacity on the band itself, so
 * the captions' own layout is untouched). */
const CaptionBand: React.FC<{
  overlays: TimelineIR["overlays"];
  timebase: TimelineIR["timebase"];
  style: React.CSSProperties;
  children: React.ReactNode;
}> = ({ overlays, timebase, style, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const opacity = captionYieldOpacity(frame, overlays, timebase, fps);
  return (
    <AbsoluteFill style={opacity < 1 ? { ...style, opacity } : style}>{opacity > 0 ? children : null}</AbsoluteFill>
  );
};

const ClipVisual: React.FC<{
  clip: Clip;
  props: ProjectVideoProps;
  ownedFrames: number;
  before: number;
  after: number;
  fadeFrames: number;
  incomingFrames: number;
  /** Draw only the subject: the picture masked by the matte of its source frame (behind-subject plate). */
  subjectOnly?: boolean;
}> = ({ clip, props, ownedFrames, before, after, fadeFrames, incomingFrames, subjectOnly }) => {
  const frame = useCurrentFrame() - before;
  const { fps, width, height } = useVideoConfig();
  const asset = props.timelineAssets?.[clip.assetId];
  const payload = clip.payload ?? {};
  const sourceFrame = clipSourceFrame(clip.source, clip.rate, frame, fps, ownedFrames + after);
  const objectPosition = visualObjectPosition(
    payload,
    height > width ? "vertical" : height === width ? "square" : "landscape",
    sourceFrame,
  );
  const timing = handleTiming(clip, asset, fps, ownedFrames, before, after);
  const captionReservePx = props.timeline?.tracks.some((track) => track.clips.some((row) => row.captions.length > 0))
    ? Math.ceil(
        (props.talkingHead?.captionStyle?.fontSize ?? captionLayout.fontSize) *
          captionLayout.lineHeight *
          captionLayout.reservedRows,
      ) + spacing.headlineGap
    : 0;
  const transform = payload.transform as { scale?: number; x?: number; y?: number; rotation?: number } | undefined;
  const opacity =
    frame >= ownedFrames && fadeFrames > 0
      ? Math.max(0, 1 - (frame - ownedFrames) / fadeFrames)
      : incomingFrames > 0
        ? Math.min(1, frame / incomingFrames)
        : 1;
  let visual: React.ReactNode;
  if (asset?.kind === "image") {
    visual = (
      <Img src={url(asset.source)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition }} />
    );
  } else if (asset?.kind === "video") {
    const authored = SceneSchema.safeParse(payload.scene);
    const video =
      authored.success && authored.data.visualType === "video" && !props.talkingHead?.enabled ? (
        <StockVideoScene
          videoUrl={asset.source}
          videoTiming={timing}
          headline={authored.data.headline ?? ""}
          subtext={authored.data.subtext}
          accentColor={props.accentColor}
          textColor={props.textColor}
          captionReservePx={captionReservePx}
        />
      ) : (
        <Video
          objectFit="cover"
          src={url(asset.source)}
          {...timing}
          muted
          style={{ width: "100%", height: "100%", objectPosition }}
        />
      );
    visual = frame >= ownedFrames + after ? <Freeze frame={before + ownedFrames + after - 1}>{video}</Freeze> : video;
  } else {
    const scene = SceneSchema.parse(payload.scene);
    visual = (
      <Freeze frame={timing.trimBefore + Math.round(Math.min(frame, ownedFrames - 1) * timing.playbackRate)}>
        {props.talkingHead?.enabled ? (
          <TalkingHeadPanel scene={scene} />
        ) : (
          <SceneRenderer
            scene={scene}
            accentColor={props.accentColor}
            bgColor={props.bgColor}
            textColor={props.textColor}
            captionsEnabled={props.captionsEnabled}
            captionReservePx={captionReservePx}
          />
        )}
      </Freeze>
    );
  }
  if (subjectOnly) {
    const file = matteFileFor(props.subjectMattes, sourceFrame);
    // No matte on this frame: the plate paints nothing rather than the whole picture (fx:check FX_NO_MATTE).
    if (!file) return null;
    const mask = `url("${staticFile(file)}")`;
    // The matte goes on the exact rectangle object-fit: cover gives the video, in pixels: CSS mask-size: cover does
    // not land where the video's cover does in the renderer, so the plate would miss the head.
    const rect = coverRect(props.subjectMattes!, { width, height }, objectPosition);
    const maskSize = `${rect.width}px ${rect.height}px`;
    const maskPosition = `${rect.left}px ${rect.top}px`;
    visual = (
      <>
        {/* Holds the frame until its matte has loaded and decoded, so the CSS mask never paints empty. */}
        <Img src={staticFile(file)} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} />
        <MatteDecoded key={file} src={staticFile(file)} />
        <AbsoluteFill
          style={{
            maskImage: mask,
            WebkitMaskImage: mask,
            maskMode: "luminance",
            maskSize,
            WebkitMaskSize: maskSize,
            maskPosition,
            WebkitMaskPosition: maskPosition,
            maskRepeat: "no-repeat",
            WebkitMaskRepeat: "no-repeat",
          }}
        >
          {visual}
        </AbsoluteFill>
      </>
    );
  }
  return (
    <AbsoluteFill
      style={{
        opacity,
        transform: `translate(${transform?.x ?? 0}px, ${transform?.y ?? 0}px) scale(${transform?.scale ?? 1}) rotate(${transform?.rotation ?? 0}deg)`,
      }}
    >
      {visual}
    </AbsoluteFill>
  );
};

/**
 * Holds the frame until the matte is decoded, not only loaded: under a busy renderer a CSS mask whose image is still
 * decoding paints nothing for a frame, and the head drops out from in front of a behind-subject layer.
 */
const MatteDecoded: React.FC<{ src: string }> = ({ src }) => {
  const [handle] = React.useState(() => delayRender(`Decode matte ${src}`));
  React.useEffect(() => {
    const image = new Image();
    image.src = src;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      continueRender(handle);
    };
    image.decode().then(finish, finish);
    return finish;
  }, [handle, src]);
  return null;
};

/** The matte file of an asset frame, from the window that holds it; none outside every window. */
export const TimelineComposition: React.FC<ProjectVideoProps & { timeline: TimelineIR }> = (props) => {
  const { fps } = useVideoConfig();
  const frame = useCurrentFrame();
  const snapshot = compileTimelineIR(props.timeline);
  const boundary = (frame: Clip["start"]) => renderBoundary(frame, snapshot.timebase, fps);
  const visualTracks = (subjectOnly: boolean) =>
    snapshot.tracks
      .filter((track) => track.kind === "visual")
      .map((track) => (
        <AbsoluteFill key={`${track.id}${subjectOnly ? ":subject" : ""}`}>
          {track.clips.map((clip, index) => {
            if (subjectOnly && clip.assetId !== props.subjectMattes?.assetId) return null;
            const start = boundary(clip.start),
              end = boundary(clip.end);
            const fade = clip.transition.kind === "fade" ? boundary(clip.transition.duration) : 0;
            const previous = track.clips[index - 1];
            const incoming = previous?.transition.kind === "fade" ? boundary(previous.transition.duration) : 0;
            // Presentations sit on the cut with their swap on it: the outgoing clip holds its last frame for `rest`
            // frames after the cut, the incoming one its first frame for `lead` frames before it.
            const exitCut = clip.transition.kind === "presentation" ? clip.transition : null;
            const enterCut = previous?.transition.kind === "presentation" ? previous.transition : null;
            const exitFrames = exitCut ? boundary(exitCut.duration) : 0;
            const enterFrames = enterCut ? boundary(enterCut.duration) : 0;
            const exitSplit = exitCut ? cutSplit(exitCut.block, exitFrames) : null;
            const enterSplit = enterCut ? cutSplit(enterCut.block, enterFrames) : null;
            const before = enterCut?.handles === "source" ? enterSplit!.lead : 0;
            const after = exitCut?.handles === "source" ? exitSplit!.rest : 0;
            const exiting: CutSide | undefined = exitCut
              ? {
                  block: exitCut.block,
                  props: exitCut.props,
                  frames: exitFrames,
                  from: before + end - start - exitSplit!.lead,
                }
              : undefined;
            const entering: CutSide | undefined = enterCut
              ? { block: enterCut.block, props: enterCut.props, frames: enterFrames, from: before - enterSplit!.lead }
              : undefined;
            const picture = (
              <ClipVisual
                clip={clip}
                props={props}
                ownedFrames={end - start}
                before={before}
                after={after}
                fadeFrames={fade}
                incomingFrames={incoming}
                subjectOnly={subjectOnly}
              />
            );
            return (
              <React.Fragment key={clip.id}>
                {entering && !before && enterSplit!.lead > 0 ? (
                  <Sequence from={start - enterSplit!.lead} durationInFrames={enterSplit!.lead}>
                    <CutPresentation entering={{ ...entering, from: 0 }}>
                      <Freeze frame={0}>{picture}</Freeze>
                    </CutPresentation>
                  </Sequence>
                ) : null}
                <Sequence from={start - before} durationInFrames={before + end - start + fade + (exitSplit?.rest ?? 0)}>
                  <CutPresentation entering={entering} exiting={exiting}>
                    {picture}
                  </CutPresentation>
                </Sequence>
              </React.Fragment>
            );
          })}
        </AbsoluteFill>
      ));
  const visual = visualTracks(false);
  // The subject plate mounts only while a behind-subject overlay shows, so a recut without one decodes nothing extra.
  const behindActive = overlayRenders(snapshot.overlays, "behind-subject", snapshot.timebase, fps).some(
    (item) => frame >= item.from && frame < item.from + item.durationInFrames,
  );
  const presenter = snapshot.tracks
    .filter((track) => track.kind === "presenter")
    .flatMap((track) =>
      track.clips.map((clip) => {
        const asset = props.timelineAssets![clip.assetId];
        const timing = mediaTiming(clip.source, clip.rate, fps);
        return (
          <Sequence
            key={`${track.id}:${clip.id}`}
            from={boundary(clip.start)}
            durationInFrames={boundary(clip.end) - boundary(clip.start)}
          >
            <Video
              objectFit="cover"
              src={url(asset.source)}
              {...timing}
              muted={
                !!props.audioMaster ||
                props.talkingHead?.audioSource !== "embedded" ||
                clip.payload?.speechMuted === true
              }
              volume={typeof clip.payload?.volume === "number" ? clip.payload.volume : 1}
              style={{
                width: "100%",
                height: "100%",
                objectPosition:
                  props.talkingHead?.presenterCrop?.[props.format] ??
                  (props.format === "landscape" ? "50% 50%" : "50% 30%"),
              }}
            />
          </Sequence>
        );
      }),
    );
  const captionStyle = resolveCaptionStyle(props);
  const captions = snapshot.tracks.flatMap((track) =>
    track.clips
      .filter((clip) => props.captionsEnabled !== false && clip.captions.length)
      .map((clip) => (
        <Sequence
          key={`${track.id}:${clip.id}:captions`}
          layout="none"
          from={boundary(clip.start)}
          durationInFrames={boundary(clip.end) - boundary(clip.start)}
        >
          {captionStyle.profile === "karaoke" ? (
            <KaraokeCaptions
              words={clip.captions.map((word) => ({
                text: word.text,
                start: numeric(word.start) / numeric(snapshot.timebase),
                end: numeric(word.end) / numeric(snapshot.timebase),
                emphasis: word.emphasis,
              }))}
              startOffsetSec={boundary(clip.start) / fps}
              style={props.talkingHead?.captionStyle}
            />
          ) : (
            <TimelineCaptions
              style={captionStyle}
              words={timelineCaptionWords(clip.captions, snapshot.timebase)}
              startOffsetSec={boundary(clip.start) / fps}
              inline={!!props.talkingHead?.enabled}
            />
          )}
        </Sequence>
      )),
  );
  const audio = snapshot.tracks
    .filter((track) => !props.audioMaster && ["voiceover", "music", "sfx"].includes(track.kind))
    .flatMap((track) =>
      track.clips.map((clip) => {
        const asset = props.timelineAssets![clip.assetId];
        return (
          <Sequence
            key={`${track.id}:${clip.id}`}
            from={boundary(clip.start)}
            durationInFrames={boundary(clip.end) - boundary(clip.start)}
            layout="none"
          >
            <Audio
              src={url(asset.source)}
              {...audioClipTiming(clip.source, clip.rate, fps, clip.payload?.loop === true)}
              volume={attenuateAudio(
                clip.payload,
                typeof clip.payload?.volume === "number"
                  ? clip.payload.volume
                  : track.kind === "music"
                    ? props.musicVolume
                    : 1,
              )}
              loop={clip.payload?.loop === true}
            />
          </Sequence>
        );
      }),
    );
  // In the talking-head layout both layers sit above the whole layout, whose captions are inside it.
  const overlayLayer = (layer: "below-captions" | "above-captions" | "behind-subject") => (
    <TimelineOverlays overlays={snapshot.overlays} layer={layer} timebase={snapshot.timebase} />
  );
  return (
    <CanvasMoodContext.Provider value={props.talkingHead?.leftPanelCanvas ?? "light"}>
      <AbsoluteFill style={{ backgroundColor: props.bgColor }}>
        {props.talkingHead?.enabled ? (
          <>
            <TalkingHeadLayout
              config={props.talkingHead}
              presenterChildren={presenter}
              leftChildren={visual}
              captionsChildren={captions}
            />
            {overlayLayer("below-captions")}
            {overlayLayer("above-captions")}
          </>
        ) : (
          <>
            <CameraLayer overlays={snapshot.overlays} timebase={snapshot.timebase}>
              {visual}
              {overlayLayer("behind-subject")}
              {behindActive && props.subjectMattes ? visualTracks(true) : null}
            </CameraLayer>
            {overlayLayer("below-captions")}
            <CaptionBand
              overlays={snapshot.overlays}
              timebase={snapshot.timebase}
              style={{
                justifyContent: "flex-end",
                paddingBottom: spacing.safeBottom[props.format],
                paddingLeft: spacing.sidePadding[props.format],
                paddingRight: spacing.sidePadding[props.format],
                boxSizing: "border-box",
                pointerEvents: "none",
              }}
            >
              {captions}
            </CaptionBand>
            {presenter}
            {overlayLayer("above-captions")}
          </>
        )}
        {audio}
      </AbsoluteFill>
    </CanvasMoodContext.Provider>
  );
};
