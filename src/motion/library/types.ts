import type React from "react";
import type { z } from "zod";
import type { TechniqueFunction } from "../../types/reference";
import type { ExperimentId } from "../../lib/experiments/registry";

export type LibraryFormat = "vertical" | "square" | "landscape";

export const FORMAT_SIZE: Record<LibraryFormat, { width: number; height: number }> = {
  vertical: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
  landscape: { width: 1920, height: 1080 },
};

export type LibraryCategory =
  | "typography"
  | "finish"
  | "backgrounds"
  | "ui"
  | "transitions"
  | "camera"
  | "three"
  | "data"
  | "scenes"
  | "kinetic"
  | "effects"
  | "captions";

/** A named moment inside a block that sound and the edit can lock to. */
export type CueKind = "land" | "hit" | "cut" | "reveal" | "click" | "type" | "exit" | "peak" | "stop";
/** Suggested sound family for a cue; the sound step picks the actual file. */
export type SfxKind =
  "click" | "pop" | "whoosh" | "impact" | "chime" | "riser" | "sub-drop" | "tick" | "glass" | "none";
export type FoleyDirection = {
  material: "glass" | "paper" | "switch" | "brushed-metal";
  speed?: "slow" | "quick";
  position?: "left" | "centre" | "right";
  treatment?: "silence" | "contact" | "layered";
};
export type Cue = {
  foley?: FoleyDirection;
  /** Block-local half-open interval reserved for dialogue or a deliberate rest. */
  quiet?: { from: number; until: number; reason: string };
  /** Frame relative to the block's own start. */
  frame: number;
  kind: CueKind;
  sfx?: SfxKind;
  /** hero = the one sound the moment is about; support = everything else. */
  weight?: "hero" | "support";
  label?: string;
};

/** What an overlay does to a reel's rhythm: one major at a time, accents around it, camera moves, finish, cut marks. */
export type OverlayClass = "major" | "accent" | "camera" | "finish" | "cut";
/** Timeline overlay layers (`OverlayLayerSchema` in src/types/timeline.ts). */
export type OverlayLayerName = "below-captions" | "above-captions" | "camera" | "behind-subject";

/**
 * How a block stands over a user's footage on the timeline (Reel FX). A block with it may be placed on the layers it
 * lists, whatever its category; the fx compiler and checks read the rest.
 */
export type LibraryOverlay = {
  layers: OverlayLayerName[];
  class: OverlayClass;
  /** Needs the subject track: a matte (behind-subject) or face positions. */
  needsSubject?: boolean;
  /**
   * Props that receive an anchor's position, in output pixels or (`unit: "share"`) as shares of the output frame, as
   * a camera's zoom origin is; the fx compiler fills them. `scale` receives the face's width, `headRise` the height
   * from the face's centre up to the skull top (both px), from the subject track's head model.
   */
  anchorProps?: { x: string; y: string; scale?: string; headRise?: string; unit?: "px" | "share" };
  /** What captions do while the block shows; a plan may override it per effect. */
  yieldCaptions?: "hide" | "below-card";
  /** A replica of a product interface (dated reference screenshot) or a real capture; checked by FX_FAKE_UI. */
  ui?: "dated-replica" | "real-capture";
  /** Default occupied box, as shares of the frame, for face and safe-zone checks. */
  box?: { x: number; y: number; w: number; h: number };
  /**
   * How the checks read `box`: `solid` (the default) covers all it spans; `ring` surrounds the face with an open middle
   * (brackets, a frame), so only its band can cover the face; `picture` is a full-bleed picture layout drawn around
   * the footage that its paired camera block moves aside (a b-roll panel, grid tiles): neither face nor interface check
   * applies, the camera half keeps the face clear.
   */
  boxKind?: "solid" | "ring" | "picture";
  /** The prop that receives a plan's `ticks`: one frame per item, relative to the block's start. */
  ticks?: string;
  /** Reel FX family, for agents browsing the library (`library:list --family`). */
  family?: ReelFamily;
  /** The beat kinds (`BeatKindSchema` in src/types/fx-plan.ts) the block serves, first the one it serves best. */
  beats?: string[];
  /** The intensity levels (1–5) the block suits, inclusive. */
  intensity?: [number, number];
  /** Blocks it combines well with in the same few seconds, and ones it must not share the screen with. */
  pairsWith?: string[];
  avoidWith?: string[];
  /**
   * How `fx:showcase` demonstrates it on stock footage: English props merged over the defaults, the second of the clip
   * it starts at, how long it runs, the face anchor it takes and its offset (`anchorDx`, `anchorDy` in face widths).
   * A camera block and its drawing half (a `pairsWith` id that extends its own) are shown together, on the camera's
   * span.
   */
  showcase?: {
    props?: Record<string, unknown>;
    atSec?: number;
    durationSec?: number;
    anchor?: string;
    anchorDx?: number;
    anchorDy?: number;
  };
};

/** Reel FX families: camera, words behind the subject, arrays behind it, light and grade, reframing, interface
 * replicas, lists and data, accents and cut marks. */
export type ReelFamily = "camera" | "behind-words" | "behind-arrays" | "light" | "reframe" | "ui" | "data" | "accents";

/** The picture's camera at one frame: multiplied scale, offset in shares of the frame, optional roll and motion blur. */
export type CameraState = {
  scale: number;
  x: number;
  y: number;
  rotate?: number;
  /** Motion blur in px at 1080 wide. */
  blur?: number;
  /** Zoom origin in shares of the frame; defaults to the centre (or the anchor). */
  originX?: number;
  originY?: number;
  /** A CSS filter on the picture (a grade, a tone, a blur); active filters chain in order. */
  filter?: string;
  /**
   * The picture shrunk into a rectangle (shares of the frame) with rounded corners, as a card, a reel frame or a grid
   * cell shows it; the smallest active inset wins. `radius` is in px at 1080 wide; `shadow` is the shadow's opacity;
   * `ground` paints the frame around the card (a block's own layout above it draws on the `below-captions` layer);
   * `rotate` rolls the card about its centre, in degrees.
   */
  inset?: {
    x: number;
    y: number;
    w: number;
    h: number;
    radius?: number;
    shadow?: number;
    ground?: string;
    rotate?: number;
  };
  /** Hold the picture on this frame, relative to the block's start (a stop-frame); sound keeps running. */
  freeze?: number;
};

/**
 * One reusable, parameterised building block. Every item renders on its own as a preview
 * composition `Lib-<id>` from `src/motion/library/index.tsx`, so an agent can look at it before use.
 */
export type LibraryItem<P extends Record<string, unknown> = Record<string, unknown>> = {
  /** Kebab-case, unique across the library, e.g. "glyph-spring-blur". */
  id: string;
  category: LibraryCategory;
  title: string;
  /** One or two sentences: what the viewer sees and when to use it. Agents choose from this line. */
  description: string;
  /** Free words for search: mood, motion verb, use case. */
  tags: string[];
  component: React.FC<P>;
  /** Optional mounted demonstration, never used to composite over a project. */
  previewComponent?: React.FC<P>;
  previewProps?: (format: LibraryFormat) => Partial<P>;
  /** Frames of context before the operator starts in its demonstration. */
  previewLead?: number;
  previewTail?: number;
  /** Zod schema of the props. Defaults must make a good-looking preview with no input. */
  schema: z.ZodType<P>;
  defaultProps: P;
  durationInFrames: number;
  durationForProps?: (props: P) => number;
  /** Formats the item has been checked in; the first is the preview default. */
  formats: LibraryFormat[];
  /** Where the idea came from, e.g. "hyperframes: registry/blocks/data-chart (Apache-2.0, idea only)". */
  inspiredBy?: string[];
  /** Import path agents use in their own scenes. */
  importPath: string;
  /**
   * The export a scene should use, when `component` is only a preview wrapper,
   * e.g. "FilmFinish" or "<FilmFinish grain={0.07}>{scene}</FilmFinish>".
   */
  usage?: string;
  /**
   * Frames that sound and the cut should lock to, computed from the props the scene passes.
   * Blocks with no events (grounds, finish) return []. Required for every block (tests/motion-library.test.ts).
   */
  cues?: (props: P) => Cue[];
  /**
   * Set on stock-looking devices (god rays, chrome, flares, light burns, light leaks...):
   * why and when it is still justified. Agents never pick these by default.
   */
  sparing?: string;
  shotTechnique?: { id: string; functions: TechniqueFunction[]; experiment?: ExperimentId };
  /** Set on blocks a timeline may place over a user's footage beyond `OVERLAY_CATEGORIES` (Reel FX). */
  overlay?: LibraryOverlay;
  /**
   * Camera blocks (`overlay.layers` has "camera"): the picture's camera at a frame relative to the block's start, a
   * pure function of frame and props; the timeline composes all active ones. `seed` is the overlay id.
   */
  cameraAt?: (frame: number, props: P, context: { fps: number; durationInFrames: number; seed: string }) => CameraState;
  /**
   * Reel FX blocks whose size or place follows their props: the box they occupy at rest on a 1080×1920 frame, as shares
   * of it, for the face and safe-zone checks. Without it the checks use `overlay.box`, moved to the anchor.
   */
  overlayBox?: (props: P) => { x: number; y: number; w: number; h: number };
};

/** Context belongs only to the catalogue. Overlays keep their own active span. */
export function previewDuration(
  item: Pick<LibraryItem, "durationInFrames" | "durationForProps" | "previewLead" | "previewTail" | "defaultProps">,
  props = item.defaultProps,
) {
  const active = item.durationForProps?.(props) ?? item.durationInFrames;
  const context = (item.previewLead ?? 0) + (item.previewTail ?? 0);
  return context > 0 ? Math.max(item.durationInFrames, active + context) : active;
}

/** Reel anchors use a 1080-unit width even when the picture is wider than it is tall. */
export function centredReelAnchor(format: LibraryFormat) {
  const { width, height } = FORMAT_SIZE[format];
  return { anchorY: (540 * height) / width };
}

/** A complete look: palette, type pairing and motion personality. Scenes read it through props. */
export type LibraryStyle = {
  id: string;
  title: string;
  description: string;
  palette: { background: string; surface: string; text: string; muted: string; accent: string; accent2?: string };
  fonts: { display: string; body: string; mono?: string };
  /** Spring and timing personality. */
  motion: { springDamping: number; springStiffness: number; staggerFrames: number; holdFrames: number };
  /** `preset` names a finish preset (src/motion/library/finish/presets.ts) for FilmFinish; the numbers stay the look's own. */
  finish: {
    grain: number;
    vignette: number;
    motionBlur: boolean;
    glow: number;
    preset?: "clean" | "filmic" | "tactile";
  };
  /** 2–3 flat ground colours to swap on hard cuts; the first is `palette.background`. Pick ink per ground by luminance. */
  grounds?: string[];
  /** Type sizes as shares of frame width: a hero word when type is the shot, a caption when picture is. */
  typeScale?: { hero: number; title: number; caption: number };
};

export const defineItem = <P extends Record<string, unknown>>(item: LibraryItem<P>): LibraryItem =>
  item as unknown as LibraryItem;
