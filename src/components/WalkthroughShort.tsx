import { loadFont } from "@remotion/google-fonts/Inter";
import { measureText } from "@remotion/layout-utils";
import { Audio, Video } from "@remotion/media";
import { getImageDimensions } from "@remotion/media-utils";
import React from "react";
import {
  AbsoluteFill,
  Img,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  type CalculateMetadataFunction,
} from "remotion";
import { z } from "zod";
import {
  SHORT_CARD as CARD,
  endCardFrom,
  headlineRoom,
  regionAt,
  resolveShots,
  shortSegments,
  wordStarts,
  type ShortSegment,
} from "../lib/walkthrough/shots";
import { normaliseWord } from "../lib/walkthrough/words";
import {
  ClickEffects,
  HumanCursor,
  Marks,
  StageBackground,
  boxAt,
  type Box,
  type PointerEvent,
  type StageBackgroundSpec,
  type TrackRun,
} from "../motion/library/screen";
import { curves } from "../motion/timing";
import { textFor } from "../types/walkthrough-locale-text";
import { walkthroughShotCropSchema } from "../types/walkthrough-shots";
import { captionsShown, walkthroughStyleSchema, type WalkthroughStyle } from "../types/walkthrough-style";
import { calculateWalkthroughMetadata, wallpaperPath, type WalkthroughChapterProps } from "./WalkthroughChapter";

const { fontFamily, waitUntilDone } = loadFont("normal", {
  weights: ["600", "700", "800"],
  subsets: ["latin", "cyrillic"],
});

/**
 * One walkthrough chapter as a phone film (`style.vertical.layout: "short"`, docs/walkthroughs.md#short-vertical-films):
 * a headline above the app window, then a card with a moving crop of the same capture (shots.json), captions that light
 * word by word, and an end card. The look is the layout's own; from the style it takes `vertical`, the wallpaper (or
 * the background), the window's names and whether captions show. The voice plays alone.
 */
export const walkthroughShortSchema = z.object({
  project: z.string().min(1),
  chapter: z.string().min(1),
  locale: z.string().min(1),
  style: walkthroughStyleSchema.prefault({}),
  headline: z.string().default(""),
  tagline: z.string().optional(),
  shots: z.array(walkthroughShotCropSchema).default([]),
  /** Each beat's spoken words, in seconds from its start. */
  words: z.record(z.string(), z.array(z.object({ text: z.string(), start: z.number(), end: z.number() }))).default({}),
  seed: z.number().int().default(1),
});

/** Type sizes and the wallpaper's shape, measured once in the metadata, where the font is known to be loaded. */
type Measured = {
  headline: number;
  headerName: number;
  headerAddress: number;
  name: number;
  address: number;
  captions: number[];
  /** Width over height; null draws the style's background instead of a wallpaper. */
  wallpaper: number | null;
};
export type WalkthroughShortProps = z.input<typeof walkthroughShortSchema> &
  Pick<WalkthroughChapterProps, "timeline" | "capture"> & { measured?: Measured };

const W = 1080;
const HEADLINE = { width: 960, lineHeight: 1.04, tracking: -0.035, max: 100, min: 60 };
const CAPTION = { size: 58, tracking: -0.015, width: W - 80 - 60 };

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const widthOf = (text: string, fontWeight: number, fontSize: number, tracking: number) =>
  measureText({ text, fontFamily, fontWeight, fontSize, letterSpacing: `${tracking * fontSize}px` }).width;

/** The type size, at most `size`, at which one line is no wider than `width`. */
const fitLine = (text: string, fontWeight: number, size: number, tracking: number, width: number) =>
  Math.floor(size * Math.min(1, width / Math.max(1, widthOf(text, fontWeight, size, tracking))));

/** The largest headline size whose lines fit the room: three lines keep 100 px, a fourth makes the type smaller. */
const headlineSize = (text: string, height: number) => {
  const { width, lineHeight, tracking, max, min } = HEADLINE;
  for (let size = Math.min(max, Math.floor(height / 2 / lineHeight)); size > min; size -= 2) {
    let lines = 1;
    let line = "";
    for (const word of text.split(" ")) {
      const longer = line ? `${line} ${word}` : word;
      if (line && widthOf(longer, 800, size, tracking) > width - 4) {
        lines += 1;
        line = word;
      } else line = longer;
    }
    if (lines * size * lineHeight <= height) return size;
  }
  return min;
};

/** Where a caption breaks: two balanced lines when it is too long for one, so the plate hugs the words. */
const captionBreak = (words: readonly string[]) => {
  if (words.join(" ").length <= 29) return words.length;
  const longest = (k: number) => Math.max(words.slice(0, k).join(" ").length, words.slice(k).join(" ").length);
  return words
    .map((_, k) => k)
    .slice(1)
    .filter((k) => normaliseWord(words[k]!))
    .reduce((best, k) => (longest(k) < longest(best) ? k : best), 1);
};

/** The window around a segment's capture: a native app draws its own chrome, a page gets the style's window. */
const windowOf = (segment: ShortSegment, style: WalkthroughStyle, several: boolean) =>
  segment.window ?? (several && style.desktop.window === "none" ? "app" : style.desktop.window);
const barOf = (segment: ShortSegment, style: WalkthroughStyle, several: boolean) =>
  windowOf(segment, style, several) === "none" ? 0 : CARD.bar;

const brandOf = (style: WalkthroughStyle) => {
  const brand = style.vertical?.brand;
  if (!brand) throw new Error("WalkthroughShort needs style.vertical.brand");
  return brand;
};

export const calculateShortMetadata: CalculateMetadataFunction<WalkthroughShortProps> = async (input) => {
  const { headline, style, locale, shots } = walkthroughShortSchema.parse(input.props);
  const { project, chapter, locale: _, ...own } = input.props;
  const base = await calculateWalkthroughMetadata({
    ...input,
    props: { project, chapter, locale },
    defaultProps: { project, chapter, locale },
  });
  const { timeline, capture } = base.props as Required<Pick<WalkthroughShortProps, "timeline" | "capture">>;
  await waitUntilDone();
  const brand = brandOf(style);
  const segments = shortSegments(timeline);
  const { keys, problems } = resolveShots(shots, timeline, capture.events);
  if (problems.length) throw new Error(`WalkthroughShort: the framing does not fit: ${problems.join("; ")}`);
  const note = textFor(brand.nameNote, locale);
  const address = textFor(brand.address, locale) ?? "";
  const headerAddress = fitLine(address, 700, 36, 0, 420);
  const pill = address ? widthOf(address, 700, headerAddress, 0) + 55 + 20 : 0;
  const wallpaper = wallpaperPath(style.desktop.wallpaper);
  const shape = wallpaper ? await getImageDimensions(staticFile(wallpaper)) : null;
  return {
    fps: timeline.fps,
    durationInFrames: timeline.durationInFrames,
    props: {
      ...own,
      project,
      chapter,
      locale,
      timeline,
      capture,
      measured: {
        headline: headlineSize(
          headline,
          headlineRoom(
            keys[0]![0]!.w,
            segments[0]!.viewport[1],
            barOf(segments[0]!, style, Boolean(timeline.segments?.length)),
          ),
        ),
        headerName: fitLine(brand.name, 800, 54, 0.01, 988 - pill - (brand.mark ? 130 : 0)),
        headerAddress,
        name: fitLine(brand.name, 800, 150, 0.01, 960 - (note ? widthOf(note, 600, 52, 0) + 24 : 0)),
        address: fitLine(address, 800, 66, -0.02, 960 - 108),
        captions: timeline.captions.map(({ text }) => {
          const words = text.split(/\s+/);
          const cut = captionBreak(words);
          const lines = [words.slice(0, cut).join(" "), words.slice(cut).join(" ")];
          return Math.min(...lines.map((line) => fitLine(line, 800, CAPTION.size, CAPTION.tracking, CAPTION.width)));
        }),
        wallpaper: shape ? shape.width / shape.height : null,
      },
    },
  };
};

const Name: React.FC<{ text: string; size: number }> = ({ text, size }) => (
  <span
    style={{
      fontFamily,
      fontWeight: 800,
      fontSize: size,
      letterSpacing: "0.01em",
      color: "#fff",
      lineHeight: 1,
      whiteSpace: "nowrap",
    }}
  >
    {text}
  </span>
);

/** The wallpaper at a little over full height, its subject in the frame, drifting 90 px to the left over the film. */
const Wallpaper: React.FC<{ src: string; ratio: number; focus: number }> = ({ src, ratio, focus }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const drift = 90;
  // A picture too narrow for the frame and its drift is drawn larger.
  const height = Math.max(2020, Math.ceil((W + drift) / ratio));
  const width = Math.round(height * ratio);
  const left = -Math.min(width - W - drift, Math.max(0, width * focus - (W + drift) / 2));
  return (
    <Img
      src={staticFile(src)}
      style={{
        position: "absolute",
        height,
        width,
        maxWidth: "none",
        top: -50,
        left: left - (frame / durationInFrames) * drift,
      }}
    />
  );
};

export const WalkthroughShort: React.FC<WalkthroughShortProps> = (input) => {
  const { style, headline, tagline, shots, words, locale, seed } = walkthroughShortSchema.parse(input);
  const { timeline, capture, measured } = input;
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  if (!timeline || !capture || !measured)
    throw new Error("WalkthroughShort needs timeline, capture and sizes (calculateMetadata loads them)");
  const brand = brandOf(style);
  const address = textFor(brand.address, locale);
  const nameNote = textFor(brand.nameNote, locale);
  const { outroSec, wallpaperFocus } = style.vertical!;
  /** The layout's small delays were set at 60 fps; another rate keeps their length in time. */
  const at60 = (frames: number) => (frames * fps) / 60;

  const { beats } = timeline;
  const outroFrom = endCardFrom(timeline, outroSec);
  const several = Boolean(timeline.segments?.length);
  const segments = shortSegments(timeline);
  const { keys } = resolveShots(shots, timeline, capture.events);
  const now = Math.max(0, segments.filter((s) => frame >= s.from).length - 1);
  const segment = segments[now]!;
  const [vw, vh] = segment.viewport;
  const window = windowOf(segment, style, several);
  const bar = barOf(segment, style, several);
  // The window bar names what is on screen: a site by its address, an app by its name.
  const title =
    (window === "browser" ? segment.address : undefined) ??
    segment.appName ??
    style.desktop.appName ??
    style.frame.label ??
    brand.name;

  // The capture is wider than the phone's window: the drawn pointer and the marks stay inside the part that is shown,
  // on the same element the product was really used on.
  const events: PointerEvent[] = capture.events
    .filter((e) => e.frame >= segment.from && e.frame < segment.to && e.x !== undefined)
    .map((e) => {
      if (!e.box || e.x === undefined || e.y === undefined) return e;
      const shown = regionAt(e.frame, keys[now]!, segment.viewport, fps);
      const lo = Math.max(e.box[0] + 4, shown.x + shown.w * 0.08);
      const hi = Math.min(e.box[0] + e.box[2] - 4, shown.x + shown.w * 0.86);
      return lo < hi ? { ...e, x: Math.min(Math.max(e.x, lo), hi) } : e;
    });
  const live = regionAt(frame, keys[now]!, segment.viewport, fps);
  const marks = (timeline.marks ?? []).map((mark, i) => ({ ...mark, focus: `mark-${i}` }));
  const tracks: Record<string, TrackRun[]> = {};
  (timeline.marks ?? []).forEach((mark, i) => {
    const box = boxAt(capture.tracks?.[mark.focus], frame);
    if (!box) return;
    const x0 = Math.max(box[0], live.x + 14);
    const x1 = Math.min(box[0] + box[2], live.x + live.w - 14);
    const y1 = Math.min(box[1] + box[3], live.y + live.h - 12);
    if (x1 - x0 > box[2] * 0.45 && y1 - box[1] > 8)
      tracks[`mark-${i}`] = [{ from: 0, box: [x0, box[1], x1 - x0, y1 - box[1]] as Box }];
  });

  const scale = CARD.w / live.w;
  const cardH = live.content + bar;
  // The whole app is a landscape window with the headline above it; a close-up grows into the phone's height.
  const push = keys[0]![1]!;
  const hook = 1 - curves.drift(clamp01((frame - push.at) / push.length));
  const top = mix(CARD.top + (CARD.bottom - CARD.top - cardH) / 2, CARD.bottom - cardH, hook);
  const headlineH = headlineRoom(keys[0]![0]!.w, segments[0]!.viewport[1], barOf(segments[0]!, style, several));
  // The next app comes up a little as it takes over.
  const swap = now === 0 ? 1 : curves.expoOut(clamp01((frame - segment.from) / (0.45 * fps)));
  const outro = curves.drift(clamp01((frame - (outroFrom - at60(14))) / (0.7 * fps)));
  const rise = (delay: number) => curves.expoOut(clamp01((frame - outroFrom - at60(delay)) / (0.6 * fps)));
  const risen = (delay: number): React.CSSProperties => ({
    opacity: rise(delay),
    transform: `translateY(${(1 - rise(delay)) * 24}px)`,
  });

  const spokenLine = timeline.captions.findIndex((c) => frame >= c.from && frame < c.to);
  const line = timeline.captions[spokenLine];
  const beat = line && beats.find((b) => line.from >= b.from && line.from < b.to);
  let caption: React.ReactNode = null;
  if (line && beat && captionsShown(style.captions.show, "vertical") && frame < outroFrom - at60(6)) {
    // Which words of the beat this phrase holds: phrases follow the script in order.
    const phrases = timeline.captions
      .filter((c) => c.from >= beat.from && c.from <= line.from)
      .map((c) => c.text.split(/\s+/));
    const list = phrases.at(-1)!;
    const starts = wordStarts(phrases.flat(), words[beat.id] ?? []).slice(-list.length);
    const cut = captionBreak(list);
    const spokenAt = (frame - beat.from) / fps;
    const enter = curves.expoOut(clamp01((frame - line.from + at60(2)) / at60(10)));
    caption = (
      <div
        style={{
          position: "absolute",
          left: 40,
          width: W - 80,
          top: 1400,
          height: 170,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            fontFamily,
            fontWeight: 800,
            fontSize: measured.captions[spokenLine],
            lineHeight: 1.16,
            letterSpacing: `${CAPTION.tracking}em`,
            textAlign: "center",
            whiteSpace: "nowrap",
            color: "#fff",
            padding: "12px 30px 16px",
            borderRadius: 26,
            background: "rgba(8,9,12,0.82)",
            transform: `translateY(${(1 - enter) * 14}px)`,
          }}
        >
          {list.map((word, i) => {
            const start = starts[i];
            const lit = start === undefined || spokenAt >= start - 0.04;
            return (
              <span key={i} style={{ color: lit ? "#fff" : "rgba(255,255,255,0.5)" }}>
                {word}
                {i === cut - 1 && cut < list.length ? <br /> : i < list.length - 1 ? " " : ""}
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  const wallpaper = wallpaperPath(style.desktop.wallpaper);
  return (
    <AbsoluteFill style={{ backgroundColor: "#07080b", overflow: "hidden" }}>
      {wallpaper && measured.wallpaper ? (
        <Wallpaper src={wallpaper} ratio={measured.wallpaper} focus={wallpaperFocus} />
      ) : (
        <StageBackground background={style.background as StageBackgroundSpec} />
      )}
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(180deg, rgba(6,7,10,0.66) 0%, rgba(6,7,10,0.6) 15%, rgba(6,7,10,0.12) 34%, rgba(6,7,10,0) 70%, rgba(6,7,10,0.18) 100%)",
        }}
      />
      <AbsoluteFill style={{ backgroundColor: "#07080b", opacity: Math.max(hook * 0.4, outro * 0.64) }} />

      <div style={{ opacity: 1 - outro }}>
        <div
          style={{
            position: "absolute",
            left: CARD.x + 6,
            right: CARD.x + 6,
            top: 222,
            height: 76,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            {brand.mark ? <Img src={staticFile(brand.mark)} style={{ height: 56 }} /> : null}
            <Name text={brand.name} size={measured.headerName} />
          </div>
          {address ? (
            <div
              style={{
                fontFamily,
                fontWeight: 700,
                fontSize: measured.headerAddress,
                whiteSpace: "nowrap",
                color: "#fff",
                padding: "12px 26px 14px",
                borderRadius: 40,
                background: "rgba(255,255,255,0.16)",
                border: "1.5px solid rgba(255,255,255,0.28)",
              }}
            >
              {address}
            </div>
          ) : null}
        </div>
        <div
          style={{
            position: "absolute",
            left: CARD.x + 6,
            width: HEADLINE.width,
            top: CARD.top,
            height: headlineH,
            display: "flex",
            alignItems: "center",
            opacity: clamp01(hook * 2 - 1),
            transform: `translateY(${(1 - hook) * -50}px)`,
            fontFamily,
            fontWeight: 800,
            fontSize: measured.headline,
            lineHeight: HEADLINE.lineHeight,
            letterSpacing: `${HEADLINE.tracking}em`,
            color: "#fff",
            textWrap: "balance",
          }}
        >
          <div>
            {headline.split(" ").map((word, i) => (
              <React.Fragment key={i}>
                {i > 0 ? " " : ""}
                {word.includes("-") ? <span style={{ whiteSpace: "nowrap" }}>{word}</span> : word}
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: CARD.x,
          top,
          width: CARD.w,
          height: cardH,
          borderRadius: 26,
          overflow: "hidden",
          backgroundColor: "#0c0d10",
          boxShadow: "0 0 0 1.5px rgba(255,255,255,0.16), 0 40px 90px rgba(0,0,0,0.6)",
          opacity: 1 - outro,
          transform: `translateY(${outro * 120 + (1 - swap) * 60}px) scale(${1 - outro * 0.1 - (1 - swap) * 0.04})`,
        }}
      >
        <div
          style={{
            height: bar,
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            gap: 11,
            paddingLeft: 20,
            backgroundColor: "#25262b",
            position: "relative",
          }}
        >
          {["#ff5f57", "#febc2e", "#28c840"].map((colour) => (
            <div key={colour} style={{ width: 17, height: 17, borderRadius: 9, background: colour }} />
          ))}
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily,
              fontWeight: 600,
              fontSize: 21,
              color: "rgba(255,255,255,0.7)",
            }}
          >
            {title}
          </div>
        </div>
        <div
          style={{ position: "absolute", left: 0, top: bar, width: CARD.w, height: live.content, overflow: "hidden" }}
        >
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: vw,
              height: vh,
              transformOrigin: "0 0",
              transform: `translate(${-live.x * scale}px, ${-live.y * scale}px) scale(${scale})`,
            }}
          >
            {segments.map((s) => (
              <Sequence key={s.id} from={s.from} durationInFrames={s.to - s.from} layout="none">
                <Video
                  src={staticFile(s.capture ?? timeline.capture)}
                  muted
                  style={{ width: s.viewport[0], height: s.viewport[1] }}
                />
              </Sequence>
            ))}
            <Marks marks={marks} tracks={tracks} ground="dark" />
            <ClickEffects events={events} look="ripple" color="rgba(255,255,255,0.9)" size={22} offset={0} />
            <HumanCursor
              events={events}
              fps={fps}
              viewport={segment.viewport}
              seed={seed}
              size={22}
              look="circle"
              motion="smooth"
              alwaysArrow={false}
              hideIdleSec={null}
              tilt
              press={0.12}
              offset={0}
            />
          </div>
        </div>
      </div>

      {caption}

      {frame >= outroFrom - at60(14) ? (
        <div
          style={{
            position: "absolute",
            left: 60,
            right: 60,
            top: 400,
            height: 1040,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            opacity: outro,
          }}
        >
          {brand.icon ? (
            <Img
              src={staticFile(brand.icon)}
              style={{
                width: 290,
                transform: `scale(${0.86 + 0.14 * rise(-6)})`,
                filter: "drop-shadow(0 30px 60px rgba(0,0,0,0.6))",
              }}
            />
          ) : null}
          <div style={{ display: "flex", alignItems: "baseline", gap: 24, marginTop: 52 }}>
            <Name text={brand.name} size={measured.name} />
            {nameNote ? (
              <span
                style={{
                  fontFamily,
                  fontWeight: 600,
                  fontSize: 52,
                  whiteSpace: "nowrap",
                  color: "rgba(255,255,255,0.72)",
                }}
              >
                {nameNote}
              </span>
            ) : null}
          </div>
          {tagline ? (
            <div
              style={{
                fontFamily,
                fontWeight: 700,
                fontSize: 60,
                lineHeight: 1.16,
                letterSpacing: "-0.02em",
                color: "#fff",
                textAlign: "center",
                textWrap: "balance",
                marginTop: 36,
                maxWidth: 900,
                ...risen(22),
              }}
            >
              {tagline}
            </div>
          ) : null}
          {address ? (
            <div
              style={{
                fontFamily,
                fontWeight: 800,
                fontSize: measured.address,
                whiteSpace: "nowrap",
                letterSpacing: "-0.02em",
                color: "#0b0c10",
                background: "#fff",
                borderRadius: 60,
                padding: "24px 54px 28px",
                marginTop: 64,
                ...risen(40),
              }}
            >
              {address}
            </div>
          ) : null}
        </div>
      ) : null}

      {beats.map((b) => (
        <Sequence key={b.id} from={b.from} layout="none">
          <Audio src={staticFile(b.voice)} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
