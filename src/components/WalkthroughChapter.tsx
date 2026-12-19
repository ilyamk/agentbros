import { loadFont } from "@remotion/google-fonts/Inter";
import { Audio, Video } from "@remotion/media";
import React from "react";
import {
  AbsoluteFill,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  type CalculateMetadataFunction,
} from "remotion";
import { z } from "zod";
import type { ChapterTimeline } from "../lib/walkthrough/time";
import { RegionCamera } from "../motion/camera";
import {
  CHROME,
  CameraBlur,
  ChromeBar,
  ClickEffects,
  DeviceScene,
  Glare,
  Grain,
  ProjectedScreen,
  RetinaMask,
  applyHomography,
  deviceSpec,
  localScale,
  rectToQuad,
  retinaOpacity,
  screenQuad,
  shotState,
  type DeviceKind,
  useDeviceModel,
  Highlight,
  HumanCursor,
  pathFor,
  KeyCaps,
  Loupe,
  Marks,
  StageBackground,
  StageFrame,
  ZoomVignette,
  boxAt,
  cameraAt,
  screenCameraKeys,
  screenPlacement,
  zoomMax,
  type Box,
  type PointerEvent,
  type StageBackgroundSpec,
  type TrackRun,
} from "../motion/library/screen";
import { DESKTOP_DISPLAYS, MENU_BAR, MacDesktop, desktopLayout } from "../motion/library/screen/MacDesktop";
import { AppSwitchDesktop } from "../motion/library/screen/AppSwitchDesktop";
import {
  APP_DESKTOP,
  captureToDesktop,
  dockClicks,
  planAppWindows,
  switchCameraBeats,
  type AppSegment,
} from "../motion/library/screen/app-switch";
import { captionsShown, formatOf, walkthroughStyleSchema, type WalkthroughStyle } from "../types/walkthrough-style";

const { fontFamily } = loadFont("normal", { weights: ["600"], subsets: ["latin", "cyrillic"] });

/** Sounds per event, public/ paths (walkthrough:render resolves the style's pack and drops files that are not synced). */
const soundsSchema = z
  .object({
    click: z.string().nullable().default(null),
    type: z.string().nullable().default(null),
    key: z.string().nullable().default(null),
    zoom: z.string().nullable().default(null),
    open: z.string().nullable().default(null),
    error: z.string().nullable().default(null),
    success: z.string().nullable().default(null),
    music: z.string().nullable().default(null),
  })
  .prefault({});

/**
 * One walkthrough chapter in one locale (RFC 0008, docs/walkthroughs.md): the capture on a styled stage, a camera that
 * directs itself from the beats, a cursor driven by the capture's own pointer events, click rings, a loupe, captions,
 * key caps, the voice and event sounds. Everything comes from walkthrough:time's timeline.json and the capture's
 * capture.json, loaded in calculateMetadata; the look is one WalkthroughStyle.
 */
export const walkthroughChapterSchema = z.object({
  project: z.string().min(1),
  chapter: z.string().min(1),
  locale: z.string().min(1),
  style: walkthroughStyleSchema.prefault({}),
  sounds: soundsSchema,
  /** Seed of the pointer's humanlike variation. */
  seed: z.number().int().default(1),
  /** Output pixels per composition pixel (the render profile's scale): the camera zooms only as far as the capture allows at it. */
  outputScale: z.number().min(1).max(4).default(1),
  /** A real device model in public/ (walkthrough:render resolves frame.model), or null for the drawn body. */
  device: z.string().nullable().default(null),
  /**
   * Only the screen (capture, region camera, pointer, loupes) at the capture's pixels, no stage, device or captions:
   * frames for a Blender shot that maps them onto a real model's glass (walkthrough:render --photo).
   */
  screenOnly: z.boolean().default(false),
  /**
   * A photographic plate in public/ (walkthrough:render --photo: Blender with the screen on a real model's glass)
   * played in place of the stage and device; captions, keys and sound stay on top.
   */
  plate: z.string().nullable().default(null),
  /** The Dock's apps with their extracted icons in public/ (walkthrough:render resolves style.desktop.apps). */
  dockApps: z
    .array(z.object({ name: z.string(), icon: z.string().nullable(), running: z.boolean().optional() }))
    .default([]),
});

/**
 * The deepest zoom inside a device's screen: it stays sharp further, but past about twice a screen inside a device
 * stops reading as a screen. The flat stage keeps its own limit (the capture's pixels).
 */
const LAYERED_ZOOM = 2;

/**
 * A wallpaper from the shared collection by its short name (`macos/26-tahoe-light`, `raycast/glaze-1`:
 * public/shared/wallpapers, `pnpm assets:sync --family wallpapers`), or any public/ image path as is.
 */
export const wallpaperPath = (name: string | null): string | null =>
  name === null || /\.[a-z0-9]+$/i.test(name) ? name : `shared/wallpapers/${name}.jpg`;

/**
 * Whether a chapter shows a macOS desktop: `on` always (flat: the whole stage is the desktop, as a screen recording of
 * a Mac); `auto` for a laptop or monitor in a layered screen (3D or the photographic route).
 */
export const desktopFor = (style: WalkthroughStyle, layered: boolean): boolean => {
  if (style.desktop.show === "off") return false;
  if (style.desktop.show === "on") return true;
  return layered && (style.frame.kind === "laptop" || style.frame.kind === "monitor");
};

/** A flat desktop is drawn as a MacBook display: its longer side is this many points. */
const FLAT_DESKTOP_POINTS = 1728;

export type WalkthroughChapterProps = z.input<typeof walkthroughChapterSchema> & {
  timeline?: ChapterTimeline & { capture: string };
  capture?: {
    events: (PointerEvent & { segment?: string })[];
    tracks?: Record<string, TrackRun[]>;
    /** A chapter of several apps: the segment each tracked name was recorded in. */
    trackSegments?: Record<string, string>;
  };
};

const chapterFiles = (props: { project: string; chapter: string; locale: string }) => {
  const base = `projects/${props.project}/walkthrough/${props.chapter}/${props.locale}`;
  return { timeline: `${base}/timeline.json`, capture: `${base}/capture/capture.json` };
};

export const calculateWalkthroughMetadata: CalculateMetadataFunction<WalkthroughChapterProps> = async ({ props }) => {
  const files = chapterFiles(props);
  const load = async <T,>(file: string): Promise<T> => {
    const response = await fetch(staticFile(file));
    if (!response.ok)
      throw new Error(
        `Walkthrough: cannot load ${file} (${response.status}); run walkthrough:time and walkthrough:capture`,
      );
    return (await response.json()) as T;
  };
  const timeline = await load<NonNullable<WalkthroughChapterProps["timeline"]>>(files.timeline);
  const capture = await load<NonNullable<WalkthroughChapterProps["capture"]>>(files.capture);
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return {
    durationInFrames: timeline.durationInFrames,
    fps: timeline.fps,
    ...(props.screenOnly
      ? (() => {
          const style = walkthroughStyleSchema.parse(props.style ?? {});
          const display = desktopFor(style, true)
            ? DESKTOP_DISPLAYS[style.frame.kind === "monitor" ? "monitor" : "laptop"]
            : { width: timeline.viewport[0], height: timeline.viewport[1] };
          return { width: even(display.width * timeline.scale), height: even(display.height * timeline.scale) };
        })()
      : {}),
    props: {
      ...props,
      timeline,
      capture: {
        events: capture.events,
        tracks: capture.tracks,
        ...(capture.trackSegments ? { trackSegments: capture.trackSegments } : {}),
      },
    },
  };
};

type CaptionLook = "pill" | "plain" | "bar";

const Captions: React.FC<{
  captions: ChapterTimeline["captions"];
  look: CaptionLook;
  tone: "dark" | "light";
  size: number;
  /** Top or bottom for a caption that starts on this frame. */
  placeAt: (frame: number) => "top" | "bottom";
}> = ({ captions, look, tone, size, placeAt }) => {
  const frame = useCurrentFrame();
  const { height, width } = useVideoConfig();
  const line = captions.find((c) => frame >= c.from && frame < c.to);
  if (!line) return null;
  // A caption keeps the side it started on, so it never jumps mid-phrase.
  const side = placeAt(line.from);
  const font = height * size * (width < height ? 0.62 : 1);
  const edge = look === "bar" ? 0 : height * 0.045;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        ...(side === "top" ? { top: edge } : { bottom: edge }),
        display: "flex",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          fontFamily,
          fontWeight: 600,
          fontSize: font,
          lineHeight: 1.25,
          color: tone === "light" ? "#16151c" : "#fff",
          textAlign: "center",
          ...(look === "pill"
            ? {
                padding: `${font * 0.32}px ${font * 0.7}px`,
                borderRadius: font * 0.5,
                background: tone === "light" ? "rgba(255,255,255,0.86)" : "rgba(16, 14, 30, 0.66)",
                boxShadow: tone === "light" ? "0 6px 24px rgba(20,16,60,0.16)" : "none",
                maxWidth: "82%",
              }
            : look === "bar"
              ? {
                  padding: `${font * 0.55}px ${font}px`,
                  background: tone === "light" ? "rgba(250,250,252,0.9)" : "rgba(10,10,14,0.78)",
                  width: "100%",
                }
              : {
                  maxWidth: "82%",
                  textShadow:
                    tone === "light"
                      ? "0 0 6px rgba(255,255,255,0.9), 0 0 2px rgba(255,255,255,1)"
                      : "0 2px 6px rgba(0,0,0,0.65), 0 0 2px rgba(0,0,0,0.8)",
                }),
        }}
      >
        {line.text}
      </div>
    </div>
  );
};

/** What a beat is about at a frame: its tracked focus, else the last element its pointer acted on. */
const subjectAt = (
  frame: number,
  beat: ChapterTimeline["beats"][number] | undefined,
  tracks: Record<string, TrackRun[]> | undefined,
  events: PointerEvent[],
): Box | null => {
  if (!beat) return null;
  if (beat.focus) return boxAt(tracks?.[beat.focus], frame);
  const acted = events.filter((e) => e.box && e.frame >= beat.from && e.frame <= frame && e.action !== "char");
  return (acted.at(-1)?.box as Box | undefined) ?? null;
};

/** Which sound a product state plays, by its name. */
export const stateSound = (name: string): "error" | "success" | "open" =>
  /error|fail|invalid|denied|wrong|offline/i.test(name)
    ? "error"
    : /success|saved|done|complete|sent|paid|ready/i.test(name)
      ? "success"
      : "open";

/**
 * A multi-app chapter's segments with the style's desktop filling what the script left out: a page (gallery, web)
 * gets an app window unless the style asks for a browser; a replica's own chrome comes from its registry entry.
 */
export const appSegmentsFor = (
  segments: NonNullable<ChapterTimeline["segments"]>,
  style: WalkthroughStyle,
): AppSegment[] =>
  segments.map((segment) => {
    const appName = segment.appName ?? style.desktop.appName ?? style.frame.label ?? hostOf(segment.url);
    return {
      id: segment.id,
      from: segment.from,
      to: segment.to,
      viewport: segment.viewport,
      scale: segment.scale,
      window: segment.window ?? (style.desktop.window === "none" ? "app" : style.desktop.window),
      appName,
      menus: segment.menus ?? style.desktop.menus,
      address: segment.address ?? hostOf(segment.url),
      dock: segment.dock ?? appName,
      enter: segment.enter,
      capture: segment.capture ?? "",
    };
  });

const hostOf = (url: string) => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "file:" ? "localhost" : parsed.host;
  } catch {
    return url;
  }
};

export const WalkthroughChapter: React.FC<WalkthroughChapterProps> = (input) => {
  const props = walkthroughChapterSchema.parse(input);
  const { style, sounds, outputScale } = props;
  const { timeline, capture } = input;
  const frame = useCurrentFrame();
  const { width, height, fps, durationInFrames } = useVideoConfig();
  if (!timeline || !capture)
    throw new Error("WalkthroughChapter needs timeline and capture (calculateMetadata loads them)");
  const stage = { width, height };
  // A chapter of several apps: one Mac desktop in points with a window per app; the pointer, camera and marks work
  // in the desktop's points, so the camera continues and the pointer travels from one app to the next.
  const multi = timeline.segments?.length ? appSegmentsFor(timeline.segments, style) : null;
  if (multi && (props.screenOnly || props.plate || style.frame.render === "3d"))
    throw new Error("A chapter of several apps renders flat on the desktop (no 3D device or photographic route yet)");
  const appWindows = multi ? planAppWindows(APP_DESKTOP, multi, style.desktop.dock) : [];
  const appScale = Math.min(width / APP_DESKTOP.width, height / APP_DESKTOP.height);
  const onDesktop = multi ? captureToDesktop(capture, multi, appWindows) : null;
  const events = onDesktop
    ? [...onDesktop.events, ...dockClicks(multi!, props.dockApps, style.desktop.dock, APP_DESKTOP)].sort(
        (a, b) => a.frame - b.frame,
      )
    : capture.events;
  const tracks = onDesktop ? onDesktop.tracks : capture.tracks;
  const viewport: [number, number] = multi ? [APP_DESKTOP.width, APP_DESKTOP.height] : timeline.viewport;
  const [vw, vh] = viewport;
  const kind = style.frame.kind;
  const screenOnly = props.screenOnly;
  const threeD = !multi && !screenOnly && style.frame.render === "3d" && kind !== "none";
  /** The region camera works inside a screen layer at capture pixels (3D and screen-only), not on the stage. */
  const layered = threeD || screenOnly;
  const chrome = kind === "browser" || kind === "window";

  // 3D: the screen is a layer at the capture's own pixels (sharp when projected), its chrome bar on top; the region
  // camera works inside it. Flat: the screen sits on the stage and the region camera moves the whole stage.
  const layerScale = timeline.scale;
  const barH = threeD && chrome ? Math.round(vw * layerScale * CHROME[kind].top) : 0;
  // A laptop or monitor shows a macOS desktop with the product in a window, not the product over the whole display.
  const desktop = !multi && desktopFor(style, layered);
  // Flat: the stage is the desktop, at a MacBook's points; layered: the device's display at capture pixels.
  const deskScale = layered ? layerScale : Math.max(width, height) / FLAT_DESKTOP_POINTS;
  const display = !desktop
    ? null
    : layered
      ? DESKTOP_DISPLAYS[kind === "monitor" ? "monitor" : "laptop"]
      : { width: width / deskScale, height: height / deskScale };
  const windowBar =
    style.desktop.window === "browser" ? Math.round(vw * CHROME.browser.top) : style.desktop.window === "none" ? 0 : 32;
  const deskLayout = display
    ? desktopLayout(
        display,
        { kind: style.desktop.window, content: { width: vw, height: vh }, bar: windowBar },
        style.desktop.dock,
      )
    : null;
  const inner =
    display && layered
      ? { width: display.width * layerScale, height: display.height * layerScale }
      : { width: vw * layerScale, height: vh * layerScale };
  const layer = { width: inner.width, height: inner.height + barH };
  const deskPlacement = deskLayout
    ? {
        x: deskLayout.content.x * deskScale,
        y: deskLayout.content.y * deskScale,
        scale: deskScale * deskLayout.fit,
        width: deskLayout.content.width * deskScale,
        height: deskLayout.content.height * deskScale,
      }
    : null;
  const framePlacement = screenPlacement(stage, viewport, { padding: style.padding, frame: kind });
  const flatPlacement = !layered && deskPlacement ? deskPlacement : framePlacement;
  const appPlacement = {
    x: (width - APP_DESKTOP.width * appScale) / 2,
    y: (height - APP_DESKTOP.height * appScale) / 2,
    scale: appScale,
    width: APP_DESKTOP.width * appScale,
    height: APP_DESKTOP.height * appScale,
  };
  const placement = multi
    ? appPlacement
    : deskPlacement
      ? deskPlacement
      : layered
        ? { x: 0, y: 0, scale: layerScale, width: inner.width, height: inner.height }
        : flatPlacement;
  const camStage = layered ? inner : stage;
  const cameraOptions = {
    stage: camStage,
    placement,
    viewportWidth: vw,
    // A layered screen is drawn at capture pixels and then projected much smaller (about 60% of a landscape
    // output's width; the Blender plate is 1920 wide): the camera may zoom by that headroom before it blurs.
    // Several apps: capture pixels per desktop point of the least detailed window (scale over its fit).
    captureScale: multi
      ? Math.min(...multi.map((segment, i) => segment.scale / appWindows[i]!.fit)) / outputScale
      : (layered
          ? timeline.scale *
            Math.min(LAYERED_ZOOM, Math.max(1, inner.width / ((screenOnly ? 1920 : Math.max(width, height)) * 0.6)))
          : timeline.scale) / outputScale,
    fps,
    style: style.camera.style,
    moveSec: style.camera.moveSec,
    depth: style.camera.depth,
    pad: style.camera.pad,
    wideAfterSec: style.camera.wideAfterSec,
    minHoldSec: style.camera.minHoldSec,
    // Several apps: the camera never leaves the desktop (outside landscape it is a crop that follows the action, never
    // a band on the background), and a close-up never cuts the menu bar: it shows it whole or starts below it.
    ...(multi ? { bounds: appPlacement, topInset: MENU_BAR * appScale } : {}),
  };
  // Several apps: the camera holds the whole desktop across every switch (Dock, window, menu bar).
  const cameraBeats = multi ? switchCameraBeats(timeline.beats, multi, fps) : timeline.beats;
  const plan = screenCameraKeys(cameraBeats, tracks, cameraOptions, events);
  const { keys } = plan;
  const fullZoom = 1 + (zoomMax(cameraOptions) - 1) * style.camera.depth;

  /** A CSS-pixel point of the capture in the camera's stage (output in flat, the screen layer in 3D). */
  const toStage = (f: number, [px, py]: [number, number]): [number, number] => {
    const cam = cameraAt(f, keys, camStage);
    return [
      cam.x + (placement.x + px * placement.scale) * cam.scale,
      cam.y + (placement.y + py * placement.scale) * cam.scale,
    ];
  };
  const scaleAt = (f: number) => cameraAt(f, keys, camStage).scale * placement.scale;

  const model = useDeviceModel(threeD ? props.device : null, kind as DeviceKind, layer.height / layer.width);
  const spec = threeD ? (model?.spec ?? deviceSpec(kind as DeviceKind, layer.height / layer.width)) : null;
  const shotAt = (f: number) => {
    const cam = cameraAt(f, keys, camStage);
    return shotState(f, {
      fps,
      durationInFrames,
      shot: style.shot,
      spec: spec!,
      aspect: width / height,
      focus: {
        u: (inner.width / 2 - cam.x) / cam.scale / layer.width,
        v: (barH + (inner.height / 2 - cam.y) / cam.scale) / layer.height,
        zoom: cam.scale,
      },
    });
  };
  const homographyAt = (f: number) => rectToQuad(layer.width, layer.height, screenQuad(shotAt(f), spec!, stage));
  /** A CSS-pixel point of the capture in output pixels on a frame. */
  const toOutput = (f: number, p: [number, number]): [number, number] => {
    if (!threeD) return toStage(f, p);
    const [x, y] = toStage(f, p);
    try {
      return applyHomography(homographyAt(f), [x, y + barH]);
    } catch {
      return [x, y];
    }
  };

  const cursorProps = {
    events,
    fps: timeline.fps,
    viewport,
    seed: props.seed,
    size: style.cursor.size,
    look: style.cursor.style,
    motion: style.cursor.motion,
    alwaysArrow: style.cursor.alwaysArrow,
    hideIdleSec: style.cursor.hideIdleSec,
    tilt: style.cursor.tilt,
    press: style.cursor.click === "none" ? 0 : 0.12,
  } as const;
  /** What is drawn over the screen in its own units: marks, the highlight, click rings and the pointer. */
  const overlays = (offset: number) => (
    <>
      <Marks
        marks={timeline.marks ?? []}
        tracks={tracks}
        ground={style.frame.tone === "dark" ? "dark" : "light"}
        offset={offset}
      />
      <Highlight windows={plan.highlights} tracks={tracks} offset={offset} />
      <ClickEffects
        events={events}
        look={style.cursor.click}
        color={style.cursor.clickColor}
        size={style.cursor.size}
        offset={offset}
      />
      <HumanCursor {...cursorProps} offset={offset} />
    </>
  );
  /** The screen layer in CSS pixels (a desktop's points for several apps): the capture and the overlays. */
  const screenLayer = (offset: number) =>
    multi ? (
      <AppSwitchDesktop
        display={APP_DESKTOP}
        segments={multi}
        windows={appWindows}
        tone={style.frame.tone === "light" ? "light" : "dark"}
        clock={style.desktop.clock}
        dock={style.desktop.dock}
        apps={props.dockApps}
        wallpaper={wallpaperPath(style.desktop.wallpaper)}
        offset={offset}
      >
        {overlays(offset)}
      </AppSwitchDesktop>
    ) : (
      <>
        <Video
          src={staticFile(timeline.capture)}
          muted
          {...(offset ? { trimBefore: offset } : {})}
          style={{ width: viewport[0], height: viewport[1] }}
        />
        {overlays(offset)}
      </>
    );

  const placeAt = (f: number): "top" | "bottom" => {
    if (style.captions.position !== "auto") return style.captions.position;
    const beat = timeline.beats.find((b) => f >= b.from && f < b.to);
    const box = subjectAt(f + 8, beat, tracks, events);
    if (!box) return "bottom";
    // Where the subject will be once the camera has settled on it.
    const settle = f + 24;
    const [, top] = toOutput(settle, [box[0], box[1]]);
    // (toOutput projects through the device in 3D.)
    const [, bottom] = toOutput(settle, [box[0], box[1] + box[3]]);
    const band = height * (1 - 0.06 - style.captions.size * 3.2);
    return bottom > band && top > height * 0.3 ? "top" : "bottom";
  };

  const presses = timeline.actions
    .filter((a) => a.do === "key" && a.value)
    .map((a) => ({ frame: a.frame, key: a.value! }));
  const sound = (src: string | null, at: number, key: string, gain = 1) =>
    src ? (
      <Sequence key={key} from={Math.max(0, at)} layout="none">
        <Audio src={staticFile(src)} volume={style.sounds.volume * gain} />
      </Sequence>
    ) : null;
  const speaking = (f: number) => timeline.beats.some((b) => f >= b.from && f < b.from + b.durationSec * fps);

  const cam = cameraAt(frame, keys, camStage);
  /** Output pixels one physical pixel of the capture covers here. */
  const pixel = (cam.scale * placement.scale) / timeline.scale;
  // The lens trails the pointer by a few frames (a weighted mean of its last positions), so it glides, not snaps.
  const pointer = pathFor(cursorProps);
  const glideAt = (f: number, hold: [number, number]): [number, number] => {
    let x = 0,
      y = 0,
      w = 0;
    for (let k = 0; k < 8; k++) {
      const p = pointer.at(f - k);
      if (!p.visible) continue;
      const weight = 8 - k;
      x += p.x * weight;
      y += p.y * weight;
      w += weight;
    }
    return w ? [x / w, y / w] : hold;
  };
  const loupes = (output: { width: number; height: number }) =>
    plan.loupes.map((loupe, i) => (
      <Sequence key={`loupe-${i}`} from={loupe.from} durationInFrames={loupe.to - loupe.from} layout="none">
        <Loupe
          id={`walkthrough-loupe-${i}`}
          from={0}
          to={loupe.to - loupe.from}
          boxAt={(f) => (loupe.focus && boxAt(tracks?.[loupe.focus], f + loupe.from)) || loupe.box}
          {...(style.loupe.glide
            ? {
                at: (f: number) =>
                  glideAt(f + loupe.from, [loupe.box[0] + loupe.box[2] / 2, loupe.box[1] + loupe.box[3] / 2]),
              }
            : {})}
          look={style.loupe}
          scaleAt={(f) => scaleAt(f + loupe.from)}
          toOutput={(f, p) => toStage(f + loupe.from, p)}
          viewport={viewport}
          output={output}
          screen={screenLayer(loupe.from)}
        />
      </Sequence>
    ));
  /** The glass of a 3D device: subpixel grid, fine grain, reflection; `scale` is output px per layer px. A flat recording has none. */
  const surface = (size: { width: number; height: number }, scale: number, shift: number) => (
    <>
      <RetinaMask
        pitch={(cam.scale * placement.scale) / timeline.scale}
        origin={[cam.x + placement.x * cam.scale, cam.y + placement.y * cam.scale]}
        opacity={retinaOpacity(pixel * scale, style.finish.retina)}
      />
      <Grain
        id="walkthrough-screen-grain"
        frame={frame}
        amount={style.finish.screenGrain}
        width={size.width}
        height={size.height}
        frequency={1.4}
      />
      <Glare amount={style.finish.glare} shift={shift} />
    </>
  );

  /** What the region camera moves in a layered screen: the product, or a macOS desktop with the product in a window. */
  const productScale = deskLayout ? deskScale * deskLayout.fit : layerScale;
  const product = (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: vw,
        height: vh,
        transformOrigin: "0 0",
        transform: `scale(${productScale})`,
      }}
    >
      {screenLayer(0)}
    </div>
  );
  const appName = style.desktop.appName ?? style.frame.label ?? hostOf(timeline.url);
  const screenContent =
    display && deskLayout ? (
      <MacDesktop
        display={display}
        scale={deskScale}
        layout={deskLayout}
        window={{
          kind: style.desktop.window,
          content: { width: vw, height: vh },
          bar: windowBar,
          title: appName,
          tone: style.frame.tone,
        }}
        browserBar={
          <ChromeBar kind="browser" tone={style.frame.tone} label={hostOf(timeline.url)} height={windowBar} />
        }
        appName={appName}
        menus={style.desktop.menus}
        clock={style.desktop.clock}
        dock={style.desktop.dock}
        apps={props.dockApps}
        wallpaper={wallpaperPath(style.desktop.wallpaper)}
      >
        {product}
      </MacDesktop>
    ) : (
      product
    );

  const flat = (
    <>
      <CameraBlur keys={keys} stage={stage} amount={style.camera.motionBlur}>
        <RegionCamera stage={stage} frame={frame} keys={keys}>
          {multi ? (
            <>
              {/* The camera stays on the desktop; the style's background only shows if a move overshoots it. */}
              {appPlacement.width < width - 1 || appPlacement.height < height - 1 ? (
                <StageBackground background={style.background as StageBackgroundSpec} />
              ) : null}
              <div
                style={{
                  position: "absolute",
                  left: appPlacement.x,
                  top: appPlacement.y,
                  width: APP_DESKTOP.width,
                  height: APP_DESKTOP.height,
                  transformOrigin: "0 0",
                  transform: `scale(${appScale})`,
                }}
              >
                {screenLayer(0)}
              </div>
            </>
          ) : deskLayout ? (
            screenContent
          ) : (
            <>
              <StageBackground background={style.background as StageBackgroundSpec} />
              <StageFrame look={style} placement={framePlacement} viewport={viewport} label={hostOf(timeline.url)}>
                {screenLayer(0)}
              </StageFrame>
            </>
          )}
        </RegionCamera>
      </CameraBlur>
      {loupes(stage)}
    </>
  );

  let device3d: React.ReactNode = null;
  if (threeD && spec) {
    const state = shotAt(frame);
    const quad = screenQuad(state, spec, stage);
    let stretch = 0.5;
    try {
      stretch = localScale(rectToQuad(layer.width, layer.height, quad), [layer.width / 2, layer.height / 2]);
    } catch {
      // A degenerate quad (edge-on): the screen is not drawn anyway.
    }
    const [cx, , cz] = state.camera.position;
    const [tx, , tz] = state.camera.target;
    const shift = Math.max(-1, Math.min(1, (cx - tx) / Math.max(1e-3, Math.hypot(cx - tx, cz - tz))));
    device3d = (
      <>
        <StageBackground background={style.background as StageBackgroundSpec} />
        <DeviceScene
          spec={spec}
          state={state}
          finish={style.frame.finish}
          tone={style.frame.tone}
          glow={style.finish.glow}
          width={width}
          height={height}
          model={model?.object ?? null}
        />
        <ProjectedScreen
          quad={quad}
          width={layer.width}
          height={layer.height}
          radius={(spec.screen.radius / spec.screen.w) * layer.width}
        >
          {barH ? (
            <div style={{ position: "absolute", left: 0, top: 0, width: layer.width, height: barH }}>
              <ChromeBar
                kind={kind as "browser" | "window"}
                tone={style.frame.tone}
                label={style.frame.label ?? hostOf(timeline.url)}
                height={barH}
              />
            </div>
          ) : null}
          <div
            style={{
              position: "absolute",
              left: 0,
              top: barH,
              width: inner.width,
              height: inner.height,
              overflow: "hidden",
            }}
          >
            <CameraBlur keys={keys} stage={inner} amount={style.camera.motionBlur}>
              <RegionCamera stage={inner} frame={frame} keys={keys}>
                {screenContent}
              </RegionCamera>
            </CameraBlur>
            {loupes(inner)}
            {surface(inner, stretch, shift)}
            {kind === "phone"
              ? (() => {
                  // A small front camera in the display, centred on the top short edge as the phone is held.
                  // The real model's display has a pill-shaped camera cut-out; the drawn phone a round one.
                  const short = Math.min(inner.width, inner.height);
                  const d = short * 0.032;
                  const portrait = inner.height >= inner.width;
                  const [pw, ph] = model ? [short * 0.29, short * 0.085] : [d, d];
                  return (
                    <div
                      style={{
                        position: "absolute",
                        left: portrait ? inner.width / 2 - pw / 2 : short * 0.03,
                        top: portrait ? short * 0.03 : inner.height / 2 - pw / 2,
                        width: portrait ? pw : ph,
                        height: portrait ? ph : pw,
                        borderRadius: ph,
                        background: "radial-gradient(circle at 38% 34%, #2a3145 0%, #08090d 55%, #020203 100%)",
                        boxShadow: "0 0 0 1px rgba(0,0,0,0.6)",
                      }}
                    />
                  );
                })()
              : null}
          </div>
        </ProjectedScreen>
      </>
    );
  }

  if (screenOnly)
    return (
      <AbsoluteFill style={{ backgroundColor: "#000", overflow: "hidden" }}>
        <CameraBlur keys={keys} stage={inner} amount={style.camera.motionBlur}>
          <RegionCamera stage={inner} frame={frame} keys={keys}>
            {screenContent}
          </RegionCamera>
        </CameraBlur>
        {loupes(inner)}
      </AbsoluteFill>
    );

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {props.plate ? (
        <Video src={staticFile(props.plate)} muted style={{ width, height }} />
      ) : threeD ? (
        props.device && !model ? null : (
          device3d
        )
      ) : (
        flat
      )}
      <ZoomVignette
        keys={keys}
        stage={camStage}
        amount={style.camera.vignette}
        full={fullZoom}
        color={style.camera.vignetteColor}
      />
      <Grain id="walkthrough-film-grain" frame={frame} amount={style.finish.grain} width={width} height={height} />
      {style.keys ? <KeyCaps presses={presses} height={height} fontFamily={fontFamily} /> : null}
      {captionsShown(style.captions.show, formatOf(width, height)) ? (
        <Captions
          captions={timeline.captions}
          look={style.captions.look}
          tone={style.captions.tone}
          size={style.captions.size}
          placeAt={placeAt}
        />
      ) : null}
      {timeline.beats.map((beat) => (
        <Sequence key={beat.id} from={beat.from} layout="none">
          <Audio src={staticFile(beat.voice)} />
        </Sequence>
      ))}
      {sounds.music ? (
        <Audio
          src={staticFile(sounds.music)}
          loop
          volume={(f) => style.sounds.musicVolume * (speaking(f) ? 0.55 : 1)}
        />
      ) : null}
      {timeline.clicks.map((at) => sound(sounds.click, at - 1, `click-${at}`))}
      {events
        .filter((e) => e.action === "char")
        .map((e, i) => (i % 2 === 0 ? sound(sounds.type, e.frame, `type-${e.frame}`, 0.45) : null))}
      {presses.map((p) => sound(sounds.key, p.frame, `key-${p.frame}`, 0.8))}
      {timeline.actions
        .filter((a) => a.do === "state" && a.value)
        .map((a) => sound(sounds[stateSound(a.value!)], a.frame, `state-${a.frame}`, 0.9))}
      {plan.moves
        .filter((m) => m.direction !== "pan")
        .map((m) => sound(sounds.zoom, m.frame, `zoom-${m.frame}`, style.sounds.zoomVolume))}
    </AbsoluteFill>
  );
};
