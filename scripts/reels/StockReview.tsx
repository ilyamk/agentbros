import React from "react";
import { AbsoluteFill, Composition, Img, registerRoot, staticFile, useCurrentFrame } from "remotion";
import { hexLuma } from "../../src/motion/library/effects/plates";
import { libraryItems } from "../../src/motion/library/registry";
import { PreviewSource } from "../../src/motion/library/preview-source";
import { FORMAT_SIZE, previewDuration, type LibraryFormat } from "../../src/motion/library/types";
import { StyledCaptions } from "../../src/motion/library/captions/Captions";
import { captionStyleSchema } from "../../src/motion/library/captions/style";
import { FilmFinish } from "../../src/motion/library/finish/FilmFinish";
import { FlarePulse, flarePulseSchema } from "../../src/motion/library/finish/FlarePulse";
import { TextureOverlay, textureOverlaySchema } from "../../src/motion/library/finish/TextureOverlay";
import { needsMask, type Study } from "../../src/motion/library/effects/reel-studies/plan";
import { liveProfiles, type LiveMode } from "../../src/motion/library/effects/live/LiveShot";

type ReviewProps = { id: string; format: LibraryFormat; probe?: number };
const sequence = (dir: string, n: number) =>
  dir + "/" + String(n).padStart(3, "0") + (dir === "mask" ? ".png" : ".jpg");
const portrait = (dir: string, n: number) => (
  <Img
    src={staticFile(sequence(dir, n))}
    style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover" }}
  />
);

const Review: React.FC<ReviewProps> = ({ id, format, probe = 0 }) => {
  const item = libraryItems.find((i) => i.id === id)!;
  const f = useCurrentFrame();
  const count = previewDuration(item);
  const p = { ...item.defaultProps, ...item.previewProps?.(format) };
  const n = 9 + Math.floor(f * Math.min(25 / 30, 149 / count)) + probe;
  const shot = portrait("take", n),
    reverse = portrait("reverse", n);
  const { component: Block, category } = item;
  const Preview = item.previewComponent ?? Block;
  const foreground = portrait("mask", n);
  const live = id.startsWith("live-"),
    study = id.startsWith("reel-") && category === "effects";
  if (live || study) {
    const mode = String(p.mode);
    const mask = live ? liveProfiles[mode as LiveMode].matte : needsMask(mode as Study);
    const images = ["orbit", "couch-wall", "ui-world", "pull-back", "post-wall"].includes(mode)
      ? ["reverse/067.jpg", "detail/090.jpg", "take/048.jpg", "reverse/114.jpg", "detail/041.jpg", "take/120.jpg"]
      : [];
    const props = {
      ...p,
      plate: "take/%03d.jpg",
      matte: mask ? "mask/%03d.png" : "",
      clean: "room.jpg",
      next: mode === "optical-flow" ? "match/%03d.jpg" : "reverse/%03d.jpg",
      sourceFps: 25,
      sourceFrames: 120,
      sourceStart: 9 + probe,
      focusX: 0.48,
      focusY: 0.323,
      images,
      value: 174953,
    };
    return (
      <Block
        {...props}
        {...(mode === "tracked-callout"
          ? {
              word: "MICROPHONE",
              lines: ["Channel 01", "Camera A", "On air"],
              track: [
                { frame: 0, x: 0.895, y: 0.497 },
                { frame: 30, x: 0.91, y: 0.487 },
                { frame: 50, x: 0.892, y: 0.478 },
                { frame: 71, x: 0.88, y: 0.474 },
              ],
            }
          : mode === "object-match"
            ? { focusX: 0.47, focusY: 0.237, nextFocus: { x: 0.49, y: 0.203, scale: 1.16 } }
            : {})}
      />
    );
  }
  if (category === "captions") {
    const props = captionStyleSchema.parse({
      ...p,
      ...(id === "caption-speech-ribbon"
        ? {
            performance: [
              {
                start: 0.46,
                stress: 0.96,
                energy: 0.83,
                syllables: [
                  { end: 0.62, through: 3 },
                  { end: 0.76, through: 6 },
                ],
              },
            ],
            avoid: [{ from: 0, to: 5, left: 0.27, right: 0.7, top: 0.13, bottom: 0.52 }],
          }
        : {}),
    });
    return (
      <>
        {shot}
        <StyledCaptions {...props} />
      </>
    );
  }
  if (id === "clip-fill") return <Block {...p} src="speaker.mp4" />;
  if (id === "film-finish") return <FilmFinish preset="filmic">{shot}</FilmFinish>;
  if (id === "flare-pulse")
    return (
      <>
        {shot}
        <FlarePulse {...flarePulseSchema.parse(p)} />
      </>
    );
  if (id === "texture-overlay")
    return (
      <>
        {shot}
        <TextureOverlay {...textureOverlaySchema.parse(p)} />
      </>
    );
  if (
    category === "backgrounds" ||
    (id.startsWith("optical-") && category === "effects" && !["optical-glass", "optical-type"].includes(id))
  ) {
    return (
      <>
        <Preview {...p} />
        <AbsoluteFill style={{ transform: "translateY(26%)" }}>{foreground}</AbsoluteFill>
      </>
    );
  }
  const behind = item.overlay?.layers.includes("behind-subject") || id === "behind-pop-word";
  if (behind) {
    const array = item.overlay?.family === "behind-arrays";
    return (
      <>
        <AbsoluteFill style={{ filter: "brightness(.42) blur(16px)", transform: "scale(1.12)" }}>{shot}</AbsoluteFill>
        <Block {...p} ground="transparent" anchorY={array ? 709 : 410} />
        <AbsoluteFill style={{ transform: "translateY(20%)" }}>{foreground}</AbsoluteFill>
      </>
    );
  }
  const graphic =
    ["ui", "data", "kinetic", "typography"].includes(category) ||
    (item.overlay && !item.overlay.layers.includes("camera"));
  const overlay =
    graphic &&
    item.schema.safeParse({
      ...p,
      ...("ground" in p ? { ground: "transparent" } : {}),
      ...("background" in p ? { background: "transparent" } : {}),
      ...("backdrop" in p ? { backdrop: "none" } : {}),
      ...(id === "re-broll-split-panel" ? { media: sequence("reverse", n) } : {}),
    });
  const ink = String(p.ink ?? p.color ?? "");
  const dark = /^#[a-f0-9]{6}$/i.test(ink) && hexLuma(ink) < 0.48;
  const overlayReady =
    overlay &&
    overlay.success &&
    (overlay.data.ground === "transparent" ||
      overlay.data.background === "transparent" ||
      overlay.data.backdrop === "none");
  const text = ["typography", "kinetic"].includes(category) && id !== "type-lower-third";
  const content =
    overlayReady && overlay && overlay.success ? (
      <>
        {text ? <AbsoluteFill style={{ background: dark ? "rgba(244,239,227,.76)" : "rgba(8,10,12,.51)" }} /> : null}
        <Block {...overlay.data} />
      </>
    ) : (
      <Preview {...p} />
    );
  return (
    <PreviewSource.Provider value={{ shot, reverse, foreground }}>
      <AbsoluteFill style={{ backgroundColor: "#111316", overflow: "hidden" }}>
        {shot}
        {content}
      </AbsoluteFill>
    </PreviewSource.Provider>
  );
};
const Root = () => (
  <Composition
    id="Review"
    component={Review}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={72}
    defaultProps={{ id: "live-glass-type", format: "vertical" as LibraryFormat }}
    calculateMetadata={({ props }) => ({
      durationInFrames: previewDuration(libraryItems.find((i) => i.id === props.id)!),
      ...FORMAT_SIZE[props.format],
    })}
  />
);
registerRoot(Root);
