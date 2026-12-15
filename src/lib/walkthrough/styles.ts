import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  walkthroughStyleSchema,
  type WalkthroughStyle,
  type WalkthroughStyleInput,
} from "../../types/walkthrough-style";

/**
 * Walkthrough style presets and topic styles (docs/walkthroughs.md#style).
 * - Presets are generic, unbranded starting points, tracked here.
 * - A topic style is a style an agent tuned for one product or series and saved under a name
 *   (`walkthrough:style --action save`): public/shared/walkthrough-styles/<name>.json, git-ignored, so every video on that
 *   topic renders with the same settings. A project pins the topic style's hash when it renders and is told when the
 *   style has changed since.
 */

type Preset = { description: string; style: WalkthroughStyleInput };

export const WALKTHROUGH_PRESETS: Record<string, Preset> = {
  studio: {
    description: "Violet mesh light behind a rounded screen; focused zooms, ripple clicks. The default.",
    style: {
      background: {
        kind: "block",
        id: "mesh-gradient",
        props: {
          base: "#2a1a6e",
          colours: ["#6d5cff", "#2fd3e6", "#b06cff", "#3b2bd1", "#7ee0ff"],
          speed: 0.25,
          size: 0.8,
          blend: "screen",
          grain: 0,
          seed: "stage-7",
        },
        blur: 28,
      },
    },
  },
  daylight: {
    description: "Pale warm gradient, light browser frame, soft shadow: friendly onboarding and help-centre videos.",
    style: {
      background: { kind: "gradient", colors: ["#fde7d9", "#e9e4ff", "#d8f1ff"], angle: 140, shape: "linear", blur: 0 },
      frame: { kind: "browser", tone: "light" },
      padding: 0.08,
      radius: 12,
      shadow: { opacity: 0.28, distance: 0.035, softness: 0.1 },
      cursor: { style: "outline", click: "circle", clickColor: "rgba(80,70,230,0.55)" },
      camera: { style: "smooth" },
      captions: { look: "pill", tone: "light" },
    },
  },
  midnight: {
    description: "Dark grain gradient with a dark window frame: developer tools, dashboards, night themes.",
    style: {
      background: {
        kind: "block",
        id: "grain-gradient",
        props: {
          ramp: ["#05060a", "#10162a", "#22305a", "#4d5fa8", "#a9b6ff"],
          scale: 1.1,
          speed: 0.4,
          contrast: 1.2,
          grain: 0.3,
          seed: 11,
        },
        blur: 0,
      },
      frame: { kind: "window", tone: "dark" },
      padding: 0.07,
      radius: 12,
      inset: { width: 1, color: "rgba(255,255,255,0.14)" },
      shadow: { opacity: 0.7, distance: 0.03, softness: 0.14 },
      cursor: { style: "arrow", click: "shockwave" },
      camera: { style: "snappy" },
      captions: { look: "bar" },
    },
  },
  spotlight: {
    description: "A studio light on a near-black floor and strong zoom vignette: launches and feature reveals.",
    style: {
      background: {
        kind: "block",
        id: "spotlight-studio",
        props: { ground: "#07080c", light: "#e8ecff", floor: 0.74, intensity: 0.9, seed: "studio", demo: false },
        blur: 0,
      },
      padding: 0.12,
      radius: 16,
      shadow: { opacity: 0.8, distance: 0.05, softness: 0.16 },
      cursor: { style: "bold", click: "ripple" },
      camera: { style: "cinematic", vignette: 0.6, motionBlur: 0.7 },
    },
  },
  paper: {
    description: "Warm paper ground, no shadow drama, calm camera: lessons and educational chapters.",
    style: {
      background: {
        kind: "block",
        id: "paper-fibre",
        props: { paper: "#efe9df", fibre: "#8a7a64", texture: 0.7, lightX: 0.3, lightY: 0.2, falloff: 0.8, seed: 3 },
        blur: 0,
      },
      frame: { kind: "browser", tone: "light" },
      padding: 0.09,
      radius: 10,
      shadow: { opacity: 0.22, distance: 0.02, softness: 0.06 },
      cursor: { style: "arrow", motion: "medium", click: "circle", clickColor: "rgba(40,30,20,0.35)" },
      camera: { style: "smooth", motionBlur: 0.2 },
      captions: { look: "pill", tone: "light" },
      sounds: { pack: "soft", volume: 0.28 },
    },
  },
  aurora: {
    description: "Teal and violet light drifting on near-black; spring zooms and a lens: short social cut-downs.",
    style: {
      background: {
        kind: "block",
        id: "mesh-gradient",
        props: {
          base: "#05060c",
          colours: ["#1fd1b9", "#6b5cff", "#0b3d91", "#c04cff"],
          speed: 0.35,
          size: 0.55,
          blend: "screen",
          grain: 0.04,
          seed: "aurora",
        },
        blur: 40,
      },
      padding: 0.1,
      radius: 18,
      cursor: { style: "dot", size: 30, click: "ripple" },
      camera: { style: "spring" },
      loupe: { zoom: 2.2, refraction: 0.75, dispersion: 0.5 },
      sounds: { pack: "crisp" },
    },
  },
  minimal: {
    description: "A flat colour, no frame, no effects beyond the zoom: documentation and internal demos.",
    style: {
      background: { kind: "color", color: "#eceef2" },
      padding: 0.05,
      radius: 8,
      shadow: { opacity: 0.18, distance: 0.015, softness: 0.05 },
      cursor: { click: "press" },
      camera: { style: "focused", motionBlur: 0 },
      captions: { look: "bar" },
      keys: false,
      sounds: { pack: "off" },
    },
  },
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Deep merge of plain objects; arrays and a `background` replace what was there. */
export const mergeStyle = (base: Record<string, unknown>, over: Record<string, unknown>): Record<string, unknown> => {
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(over)) {
    if (value === undefined) continue;
    out[key] =
      key !== "background" && isObject(value) && isObject(out[key])
        ? mergeStyle(out[key] as Record<string, unknown>, value)
        : value;
  }
  return out;
};

export const topicStyleDir = (root: string) => path.join(root, "public", "shared", "walkthrough-styles");
const NAME = /^[a-z0-9][a-z0-9-]{0,47}$/;

export type SavedStyle = { name: string; from: string; savedAt: string; style: WalkthroughStyle };

export const topicStyleFile = (root: string, name: string) => {
  if (!NAME.test(name)) throw new Error(`style name "${name}": lowercase letters, digits and dashes`);
  return path.join(topicStyleDir(root), `${name}.json`);
};

export const listTopicStyles = (root: string): string[] =>
  existsSync(topicStyleDir(root))
    ? readdirSync(topicStyleDir(root))
        .filter((f) => f.endsWith(".json"))
        .map((f) => f.replace(/\.json$/, ""))
        .sort()
    : [];

export const readTopicStyle = (root: string, name: string): SavedStyle | undefined => {
  const file = topicStyleFile(root, name);
  if (!existsSync(file)) return undefined;
  const saved = JSON.parse(readFileSync(file, "utf8")) as SavedStyle;
  return { ...saved, style: walkthroughStyleSchema.parse(saved.style) };
};

export const writeTopicStyle = (root: string, name: string, from: string, style: WalkthroughStyle, savedAt: string) => {
  const file = topicStyleFile(root, name);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify({ name, from, savedAt, style } satisfies SavedStyle, null, 2)}\n`);
  return file;
};

export const styleHash = (style: WalkthroughStyle) =>
  createHash("sha256").update(JSON.stringify(style)).digest("hex").slice(0, 16);

/**
 * The style a walkthrough renders with: its `use` (a preset, else a saved topic style), then its overrides.
 * `root` is needed only for topic styles; a missing name is an error that lists what exists.
 */
export const resolveStyle = (
  ref: Record<string, unknown> | undefined,
  root?: string,
): { style: WalkthroughStyle; use: string; source: "preset" | "topic"; hash: string } => {
  const { use = "studio", ...overrides } = ref ?? {};
  const name = String(use);
  let base: Record<string, unknown>;
  let source: "preset" | "topic";
  if (WALKTHROUGH_PRESETS[name]) {
    base = WALKTHROUGH_PRESETS[name]!.style as Record<string, unknown>;
    source = "preset";
  } else {
    const saved = root ? readTopicStyle(root, name) : undefined;
    if (!saved)
      throw new Error(
        `style "${name}" is neither a preset (${Object.keys(WALKTHROUGH_PRESETS).join(", ")}) nor a saved topic style${root ? ` (${listTopicStyles(root).join(", ") || "none saved"})` : ""}`,
      );
    base = saved.style as Record<string, unknown>;
    source = "topic";
  }
  const style = walkthroughStyleSchema.parse(mergeStyle(base, overrides));
  return { style, use: name, source, hash: styleHash(style) };
};

type SoundEvent = "click" | "type" | "key" | "zoom" | "open" | "error" | "success";

/**
 * Sound packs, public/ paths of synced shared media (public/shared/sfx, `pnpm assets:sync`; licences in its
 * manifests). Quiet, short interface sounds: they sit under the voice.
 */
export const SOUND_PACKS: Record<"soft" | "classic" | "crisp" | "mechanical", Record<SoundEvent, string>> = {
  // The default: a rounded tap (centroid about 1 kHz, generated by sfx:synth) and dark air under camera moves.
  soft: {
    click: "shared/sfx/synth/tap.wav",
    type: "shared/sfx/kenney/interface/tick_001.ogg",
    key: "shared/sfx/synth/tap.wav",
    zoom: "shared/sfx/synth/air.wav",
    open: "shared/sfx/kenney/interface/open_001.ogg",
    error: "shared/sfx/kenney/interface/error_004.ogg",
    success: "shared/sfx/kenney/interface/confirmation_001.ogg",
  },
  // A recorded desk mouse: the old default, more physical and sharper.
  classic: {
    click: "shared/sfx/click/freesound-256455-mouse-click.mp3",
    type: "shared/sfx/kenney/interface/tick_001.ogg",
    key: "shared/sfx/kenney/interface/select_001.ogg",
    zoom: "shared/sfx/whoosh/freesound-195937-short-wind-noise.mp3",
    open: "shared/sfx/kenney/interface/open_001.ogg",
    error: "shared/sfx/kenney/interface/error_004.ogg",
    success: "shared/sfx/kenney/interface/confirmation_001.ogg",
  },
  crisp: {
    click: "shared/sfx/click/freesound-528561-soft-ui-button-click.mp3",
    type: "shared/sfx/kenney/ui/click1.wav",
    key: "shared/sfx/kenney/ui/switch3.wav",
    zoom: "shared/sfx/whoosh/freesound-683101-quick-woosh.mp3",
    open: "shared/sfx/pop/freesound-537061-message-pop-sound.mp3",
    error: "shared/sfx/kenney/interface/error_006.ogg",
    success: "shared/sfx/chime/freesound-352661-complete-chime.mp3",
  },
  mechanical: {
    click: "shared/sfx/click/freesound-534103-mouse-click-single-00.mp3",
    type: "shared/sfx/kenney/interface/click_002.ogg",
    key: "shared/sfx/kenney/interface/click_004.ogg",
    zoom: "shared/sfx/synth/whoosh.wav",
    open: "shared/sfx/kenney/interface/maximize_001.ogg",
    error: "shared/sfx/kenney/interface/error_002.ogg",
    success: "shared/sfx/kenney/interface/confirmation_002.ogg",
  },
};

/**
 * The sound file of each event for this style: the pack's, an override's, or none. Files that are not on disk (shared
 * media not synced) are dropped with a warning, so a render never fails on a missing click.
 */
export const resolveSounds = (style: WalkthroughStyle, root: string) => {
  const events: SoundEvent[] = ["click", "type", "key", "zoom", "open", "error", "success"];
  const pack = style.sounds.pack === "off" ? undefined : SOUND_PACKS[style.sounds.pack];
  const warnings: string[] = [];
  const pick = (file: string | null | undefined, what: string) => {
    if (!file) return null;
    if (existsSync(path.join(root, "public", file))) return file;
    warnings.push(`${what}: public/${file} is not on disk (run pnpm assets:sync); silent`);
    return null;
  };
  const sounds = Object.fromEntries(
    events.map((event) => {
      const override = style.sounds[event];
      return [event, pick(override === undefined ? pack?.[event] : override, `sound ${event}`)];
    }),
  ) as Record<SoundEvent, string | null>;
  return { sounds: { ...sounds, music: pick(style.sounds.music, "music") }, warnings };
};
