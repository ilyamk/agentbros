import { z } from "zod";
import { localeTextSchema } from "./walkthrough-locale-text";

/**
 * How a walkthrough looks and moves: the stage (background, frame, padding, corners, inset, shadow), the cursor, the
 * camera's direction and curves, its lens effects, captions, key overlays and sounds. One schema, read by
 * `walkthrough.json` (`style`), by the topic styles agents save (`walkthrough:style`) and by the composition, so a
 * setting has one default and one meaning everywhere. Presets: src/lib/walkthrough/styles.ts. Guide:
 * docs/walkthroughs.md#style.
 */

const colour = z.string().min(1);

/**
 * What sits behind the screen. `block` takes any motion-library block of the backgrounds category (mesh-gradient,
 * grain-gradient, liquid-light, light-rays, spotlight-studio, paper-fibre…) with its own props, so living abstract
 * grounds come from the library; `image` and `video` take a public/ path (project or shared media, never a binary in
 * git). `blur` softens any of them, in output pixels at 1080p.
 */
export const walkthroughBackgroundSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("block"),
      id: z.string().min(1),
      props: z.record(z.string(), z.unknown()).default({}),
      blur: z.number().min(0).max(80).default(0),
    })
    .strict(),
  z.object({ kind: z.literal("color"), color: colour }).strict(),
  z
    .object({
      kind: z.literal("gradient"),
      colors: z.array(colour).min(2).max(6),
      angle: z.number().min(0).max(360).default(135),
      /** `radial` puts the first colour in the middle. */
      shape: z.enum(["linear", "radial"]).default("linear"),
      blur: z.number().min(0).max(80).default(0),
    })
    .strict(),
  z
    .object({
      kind: z.literal("image"),
      src: z.string().min(1),
      blur: z.number().min(0).max(80).default(0),
      dim: z.number().min(0).max(0.9).default(0),
    })
    .strict(),
  z
    .object({
      kind: z.literal("video"),
      src: z.string().min(1),
      blur: z.number().min(0).max(80).default(0),
      dim: z.number().min(0).max(0.9).default(0),
    })
    .strict(),
]);
export type WalkthroughBackground = z.infer<typeof walkthroughBackgroundSchema>;

/**
 * The device or window around the screen. Generic, unbranded frames only: `browser` (a neutral bar with the page's
 * address, no traffic lights), `window` (a plain title bar), `phone`, `tablet` and `laptop` (neutral bezels). A named
 * platform frame (Safari, a macOS window, an iPhone model) is a replica and needs a fresh, dated reference screenshot
 * first (docs/real-ui.md); it is not drawn by this schema.
 */
export const walkthroughFrameSchema = z
  .object({
    kind: z.enum(["none", "browser", "window", "phone", "tablet", "laptop", "monitor"]).default("none"),
    tone: z.enum(["light", "dark"]).default("light"),
    /** Text in the browser's address pill or the window's title; defaults to the capture URL's host. */
    label: z.string().optional(),
    /**
     * `flat`: a drawn frame, cheap and sharp. `3d`: a modelled, lit device (metal, glass, bevels, reflections and a
     * contact shadow) that the `shot` camera moves around; the screen is projected onto it in perspective.
     * `monitor` is 3D only (flat draws it as a window).
     */
    render: z.enum(["flat", "3d"]).default("flat"),
    /**
     * In 3D: `photo` uses the real device model where one is synced (phone, laptop: public/shared/3d, docs/photoreal-3d.md),
     * `drawn` always draws the generic body. The drawn body's `finish` applies only to drawn devices.
     */
    model: z.enum(["photo", "drawn"]).default("photo"),
    /** The drawn body's material in 3D. */
    finish: z.enum(["silver", "graphite", "midnight", "white", "sand"]).default("graphite"),
  })
  .strict();
export type WalkthroughFrame = z.infer<typeof walkthroughFrameSchema>;

/** How the camera moves around a 3D device; the region camera still zooms inside the screen. */
export const walkthroughShotSchema = z
  .object({
    /**
     * The move: `still`; `drift`, `float`, `sway` (living holds); `orbit`, `push-in`, `pull-out` (over the film);
     * `dolly-zoom`, `crane`, `turntable`, `rise`, `fly-in`, `open-lid` (an entrance over `introSec`, then a drift).
     */
    motion: z
      .enum([
        "still",
        "drift",
        "float",
        "sway",
        "orbit",
        "push-in",
        "pull-out",
        "dolly-zoom",
        "crane",
        "turntable",
        "rise",
        "fly-in",
        "open-lid",
      ])
      .default("drift"),
    /** Degrees the camera sits to the side of the screen's axis (negative: from the left). */
    yaw: z.number().min(-60).max(60).default(-12),
    /** Degrees above the screen's centre. */
    pitch: z.number().min(-30).max(45).default(10),
    /** Camera roll, degrees (a Dutch tilt). */
    roll: z.number().min(-15).max(15).default(0),
    /** Lens field of view, degrees: low is long and flat, high is wide and deep. */
    fov: z.number().min(10).max(70).default(28),
    /** Share of the frame the device fills at rest. */
    fill: z.number().min(0.3).max(1.2).default(0.74),
    /** Seconds of the entrance moves. */
    introSec: z.number().min(0.3).max(6).default(1.6),
    /** Strength of the move, 0 to 2. */
    intensity: z.number().min(0).max(2).default(1),
    /** 0 to 1: how far the camera itself also leans and pushes toward what the region camera zooms on. */
    follow: z.number().min(0).max(1).default(0.35),
  })
  .strict();
export type WalkthroughShot = z.infer<typeof walkthroughShotSchema>;

/**
 * The look of the screen's surface and of the whole picture. `retina`, `screenGrain`, `glare` and `glow` belong to the
 * glass of a 3D device and never draw over a flat recording: they would change the product's own colours.
 */
export const walkthroughFinishSchema = z
  .object({
    /** 0 to 1: the display's subpixel grid (3D only), visible only as the camera gets close (the "retina" look). */
    retina: z.number().min(0).max(1).default(0),
    /** 0 to 1: fine moving noise on the screen (3D only). */
    screenGrain: z.number().min(0).max(1).default(0),
    /** 0 to 1: a soft reflection band on the screen glass that moves with the camera (3D only). */
    glare: z.number().min(0).max(1).default(0.3),
    /** 0 to 1: the screen's light spilling onto the scene around it (3D). */
    glow: z.number().min(0).max(1).default(0.25),
    /** 0 to 1: film grain over the whole picture. */
    grain: z.number().min(0).max(1).default(0),
  })
  .strict();
export type WalkthroughFinish = z.infer<typeof walkthroughFinishSchema>;

export const walkthroughCursorSchema = z
  .object({
    /** `arrow` the system-like pointer; `outline` a white-ringed black arrow; `bold` a large high-contrast arrow; `dot` a soft circle; `touch` a fingertip circle for phone captures; `circle` a soft disc that swells over links and tightens and darkens on a press; `ring` a hollow ring whose middle fills on a press. */
    style: z.enum(["arrow", "outline", "bold", "dot", "touch", "circle", "ring"]).default("arrow"),
    /** Size in CSS pixels of the capture (the camera scales it with the screen). */
    size: z.number().min(12).max(96).default(26),
    /** How the pointer travels: `smooth` an unhurried hand, `medium`, `rapid` a quick expert, `none` straight and fast. */
    motion: z.enum(["smooth", "medium", "rapid", "none"]).default("smooth"),
    /** Keep the arrow over links and text fields instead of the hand and I-beam the page asked for. */
    alwaysArrow: z.boolean().default(false),
    /** Fade the pointer out after this many seconds at rest; null keeps it. */
    hideIdleSec: z.number().min(0.5).max(30).nullable().default(null),
    /** Tilt in the direction of travel, a few degrees. */
    tilt: z.boolean().default(true),
    /** What a click looks like: a press of the pointer only, or a ring that spreads from it. */
    click: z.enum(["press", "ripple", "circle", "shockwave", "none"]).default("ripple"),
    clickColor: colour.default("rgba(255,255,255,0.9)"),
  })
  .strict();
export type WalkthroughCursor = z.infer<typeof walkthroughCursorSchema>;

/**
 * The camera. `style` picks the curves: `focused` arrives fast and settles (easiest to read), `smooth` glides,
 * `snappy` cuts quickly, `spring` lands with a small give, `cinematic` pulls back a touch before pushing in, `instant`
 * jumps. Zooming out is always gentler than zooming in. `direction: auto` decides per beat (beats with
 * `camera: auto`): zoom on what a beat clicks, types or focuses; back to the whole screen when a beat only explains.
 */
export const walkthroughCameraStyleSchema = z
  .object({
    style: z.enum(["focused", "smooth", "snappy", "spring", "cinematic", "instant"]).default("focused"),
    /** Seconds a zoom takes; null takes the style's own. */
    moveSec: z.number().min(0.05).max(3).nullable().default(null),
    /** Share of the deepest zoom the capture allows (its device pixels); 1 goes as deep as the pixels hold. */
    depth: z.number().min(0.3).max(1).default(1),
    /** Room around a focus, as a fraction of its size. */
    pad: z.number().min(0).max(1).default(0.12),
    /** A beat that only explains (no actions) and lasts at least this long returns to the whole screen. */
    wideAfterSec: z.number().min(0).max(20).default(3.5),
    /** Shortest time between two moves, so the camera never pumps. */
    minHoldSec: z.number().min(0).max(5).default(0.8),
    /** Blur while the camera moves, 0 to 1 (velocity-driven, none at rest). */
    motionBlur: z.number().min(0).max(1).default(0.5),
    /**
     * Darkening of the edges as the camera zooms in, 0 to 1 at full zoom. Off by default: a rare look (the stage
     * preset), not a finish for every film.
     */
    vignette: z.number().min(0).max(1).default(0),
    vignetteColor: colour.default("#000000"),
    /** Tilt of a few tenths of a degree while travelling, for a hand-held feel; 0 is a locked-off camera. */
    sway: z.number().min(0).max(1).default(0),
  })
  .strict();
export type WalkthroughCameraStyle = z.infer<typeof walkthroughCameraStyleSchema>;

/**
 * The loupe: a glass lens that magnifies one place while the rest of the screen stays in view (a beat with
 * `camera: loupe`). `refraction` bends the image near the rim, `dispersion` splits its colours there.
 */
export const walkthroughLoupeSchema = z
  .object({
    /**
     * lens: clear optical glass. liquid: thick "liquid glass" with a strong colour split at the rim and a body that
     * stretches as it glides. Either way only a thin rim bends.
     */
    look: z.enum(["lens", "liquid"]).default("lens"),
    /** true: the lens glides after the pointer, a few frames behind it. Default: it sits on the focus and holds all of it. */
    glide: z.boolean().default(false),
    /** The smallest lens radius as a share of the output's shorter side; it grows until its flat middle holds the object. */
    radius: z.number().min(0.1).max(0.6).default(0.42),
    zoom: z.number().min(1.2).max(4).default(2),
    refraction: z.number().min(0).max(1).default(0.45),
    dispersion: z.number().min(0).max(1).default(0.2),
    /** Dim the screen outside the lens, 0 to 0.8. */
    dim: z.number().min(0).max(0.8).default(0),
    rim: colour.default("rgba(255,255,255,0.85)"),
  })
  .strict();
export type WalkthroughLoupe = z.infer<typeof walkthroughLoupeSchema>;

export const walkthroughCaptionsSchema = z
  .object({
    /**
     * Burned-in captions: `true`, `false`, or per format (`{ "landscape": false, "vertical": true }`, a format left out
     * shows them). A landscape lesson bound for YouTube ships clean and uploads its .srt/.vtt/.srv3, which
     * walkthrough:package writes either way.
     */
    show: z
      .union([
        z.boolean(),
        z
          .object({
            landscape: z.boolean().optional(),
            vertical: z.boolean().optional(),
            square: z.boolean().optional(),
          })
          .strict(),
      ])
      .default(true),
    /** `auto` sits at the bottom and moves to the top while the focus would be under it. */
    position: z.enum(["auto", "bottom", "top"]).default("auto"),
    look: z.enum(["pill", "plain", "bar"]).default("pill"),
    /** `dark`: white text on a dark plate; `light`: dark text on a light plate, for pale grounds. */
    tone: z.enum(["dark", "light"]).default("dark"),
    /** Text height as a share of the output's height. */
    size: z.number().min(0.02).max(0.06).default(0.034),
  })
  .strict();

/**
 * Sounds by event. `pack` picks a set from public/shared/sfx (synced media, never in git); a path overrides one event;
 * null silences it. Clicks, typing and key presses play under the voice; zooms add a hint of air (`zoomVolume`).
 */
const soundRef = z.string().min(1).nullable().optional();
export const walkthroughSoundsSchema = z
  .object({
    pack: z.enum(["soft", "classic", "crisp", "mechanical", "off"]).default("soft"),
    volume: z.number().min(0).max(1).default(0.35),
    /** The camera's move sound as a share of `volume`: a hint of air, never a whoosh over the voice. 0 silences it. */
    zoomVolume: z.number().min(0).max(1).default(0.2),
    click: soundRef,
    type: soundRef,
    key: soundRef,
    zoom: soundRef,
    open: soundRef,
    error: soundRef,
    success: soundRef,
    /** Background music, a public/ path; ducked under the voice. */
    music: z.string().min(1).nullable().default(null),
    musicVolume: z.number().min(0).max(1).default(0.12),
  })
  .strict();
export type WalkthroughSounds = z.infer<typeof walkthroughSoundsSchema>;

/**
 * A macOS desktop on a laptop or monitor's display (src/motion/library/screen/MacDesktop.tsx): wallpaper, menu bar, Dock and
 * the product in an app or browser window at its own size, instead of the product stretched over the whole display.
 */
export const walkthroughDesktopSchema = z
  .object({
    /**
     * `auto`: on for a laptop or monitor in 3D and the photographic route; `on`: always, and a flat render becomes a
     * full-frame Mac screen recording (the stage is the desktop at MacBook points, the product in a window); `off`: never.
     */
    show: z.enum(["auto", "on", "off"]).default("auto"),
    /**
     * `app`: a window with traffic lights and the title; `browser`: a browser window with the page's address; `none`:
     * no frame of ours, for a product that draws its own window chrome (an app replica).
     */
    window: z.enum(["app", "browser", "none"]).default("app"),
    /** The app's name, bold in the menu bar, and the window's title (default: frame.label, else the page's host). */
    appName: z.string().min(1).optional(),
    menus: z.array(z.string().min(1)).max(10).default(["File", "Edit", "View", "Window", "Help"]),
    /** The menu bar's clock text, fixed for the whole film. */
    clock: z.string().min(1).default("Mon Sep 22  9:41"),
    dock: z.enum(["left", "bottom", "hidden"]).default("bottom"),
    /**
     * Installed apps for the Dock, by name ("Finder", "Google Chrome"): walkthrough:render extracts their icons into
     * the project (never tracked). The shown app is marked running. An app without an icon file gets a plain tile.
     */
    apps: z
      .array(z.string().min(1))
      .max(24)
      .default(["Finder", "Safari", "Mail", "Calendar", "Notes", "System Settings"]),
    /**
     * A wallpaper from the shared collection by short name (`macos/26-tahoe-light`, `macos/27-golden-gate`,
     * `raycast/glaze-1`; list: public/shared/wallpapers/sources.json), or an image path under public/; null draws a deep
     * blue field.
     */
    wallpaper: z.string().min(1).nullable().default(null),
  })
  .strict();
export type WalkthroughDesktop = z.infer<typeof walkthroughDesktopSchema>;

export type WalkthroughFormat = "landscape" | "vertical" | "square";

/** A frame's format from its size: wider is landscape, taller vertical, else square. */
export const formatOf = (width: number, height: number): WalkthroughFormat =>
  width > height ? "landscape" : height > width ? "vertical" : "square";

/** Whether captions are burned into this format. */
export const captionsShown = (
  show: boolean | Partial<Record<WalkthroughFormat, boolean>>,
  format: WalkthroughFormat,
) => (typeof show === "boolean" ? show : (show[format] ?? true));

/**
 * The vertical film. `stage` (the default, also when `vertical` is left out) places the screen on the style's stage, as
 * in the other formats. `short` is a phone film for Shorts, Reels and TikTok (src/components/WalkthroughShort.tsx): a
 * headline (`publish.title`) above the app window, then a card with a moving crop of the capture per phrase
 * (walkthrough/<chapter>/shots.json), captions that light word by word, and an end card.
 */
export const walkthroughVerticalSchema = z
  .object({
    layout: z.enum(["stage", "short"]).default("stage"),
    /** Who the film is from: its header and its end card. */
    brand: z
      .object({
        /** The mark left of the name in the header, a public/ image drawn 56 px high (light, for a dark ground). */
        mark: z.string().min(1).optional(),
        /** The app icon on the end card, a public/ image. */
        icon: z.string().min(1).optional(),
        name: z.string().min(1).max(24),
        /** Small words after the name on the end card, per locale ("for Mac"). */
        nameNote: localeTextSchema.optional(),
        /** Where to go, in the header's pill and on the end card's button ("example.com/app"). */
        address: localeTextSchema.optional(),
      })
      .strict()
      .optional(),
    /** Seconds of the end card, at most the last beat. */
    outroSec: z.number().min(0.5).max(15).default(3.4),
    /** Which part of the wallpaper (`desktop.wallpaper`) stands in the frame: 0 its left edge, 1 its right. */
    wallpaperFocus: z.number().min(0).max(1).default(0.5),
  })
  .strict()
  .refine((vertical) => vertical.layout !== "short" || vertical.brand, {
    path: ["brand"],
    message: "the short layout needs brand.name",
  });
export type WalkthroughVertical = z.infer<typeof walkthroughVerticalSchema>;

export const walkthroughStyleSchema = z
  .object({
    background: walkthroughBackgroundSchema.default({
      kind: "block",
      id: "mesh-gradient",
      props: {},
      blur: 28,
    }),
    frame: walkthroughFrameSchema.prefault({}),
    shot: walkthroughShotSchema.prefault({}),
    finish: walkthroughFinishSchema.prefault({}),
    desktop: walkthroughDesktopSchema.prefault({}),
    /** Space around the framed screen as a share of the output's width (each side). */
    padding: z.number().min(0).max(0.3).default(0.1),
    /** Corner radius in CSS pixels of the capture. */
    radius: z.number().min(0).max(48).default(14),
    /** A border inside the frame, in CSS pixels of the capture. */
    inset: z
      .object({ width: z.number().min(0).max(24).default(0), color: colour.default("rgba(255,255,255,0.6)") })
      .strict()
      .prefault({}),
    shadow: z
      .object({
        /** 0 to 1: how dark. */
        opacity: z.number().min(0).max(1).default(0.55),
        /** Degrees: 90 casts straight down. */
        angle: z.number().min(0).max(360).default(90),
        /** Offset as a share of the screen's height. */
        distance: z.number().min(0).max(0.2).default(0.045),
        /** Blur as a share of the screen's height. */
        softness: z.number().min(0).max(0.4).default(0.11),
      })
      .strict()
      .prefault({}),
    cursor: walkthroughCursorSchema.prefault({}),
    camera: walkthroughCameraStyleSchema.prefault({}),
    loupe: walkthroughLoupeSchema.prefault({}),
    captions: walkthroughCaptionsSchema.prefault({}),
    /** Show key presses (Escape, ⌘K) as key caps. */
    keys: z.boolean().default(true),
    sounds: walkthroughSoundsSchema.prefault({}),
    /** Optional and never defaulted: the style's hash is its JSON, so a style without it keeps its hash. */
    vertical: walkthroughVerticalSchema.optional(),
  })
  .strict();
export type WalkthroughStyle = z.infer<typeof walkthroughStyleSchema>;
export type WalkthroughStyleInput = z.input<typeof walkthroughStyleSchema>;

/**
 * What walkthrough.json says about style: a preset or saved topic style to start from (`use`), then overrides. The
 * overrides are deep-merged objects (a background replaces the whole background).
 */
export const walkthroughStyleRefSchema = z
  .object({
    use: z.string().min(1).default("studio"),
  })
  .catchall(z.unknown());
export type WalkthroughStyleRef = z.infer<typeof walkthroughStyleRefSchema>;
