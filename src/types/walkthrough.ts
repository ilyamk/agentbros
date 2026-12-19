import { z } from "zod";
import { captureMockSchema } from "../lib/capture-app/steps";
import { boxPointSchema } from "../lib/capture-app/target";
import { RENDER_PROFILE_IDS, type RenderProfileId } from "../lib/render-profiles";
import { REPLICA_APPS } from "../lib/walkthrough/replica-host/registry";
import { walkthroughStyleRefSchema } from "./walkthrough-style";

/**
 * A scripted product walkthrough (RFC 0008): chapters of beats, each a spoken line with the actions it shows. Everything
 * after this file is computed: `walkthrough:time` turns it plus each locale's voice takes into capture steps and a
 * timeline, the capture adapter records the product on those frames, and the composition stages it.
 * File: public/projects/<id>/walkthrough.json.
 */

const localeCode = z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/, "a locale code such as en or pt-BR");

/** Text per locale ({ en: "…", ru: "…" }), or one string used for every locale. */
export const localeTextSchema = z.union([z.string().min(1), z.record(localeCode, z.string().min(1))]);
export type LocaleText = z.infer<typeof localeTextSchema>;

const nth = z.number().int().min(0).optional();

/**
 * Most stable handle first: `tour` (a `data-tour` id the product adds for walkthroughs), `testId`, `role` with its
 * accessible name per locale, `css` last (`walkthrough:verify` warns on it).
 */
export const walkthroughTargetSchema = z.union([
  z.object({ tour: z.string().min(1), nth }).strict(),
  z.object({ testId: z.string().min(1), nth }).strict(),
  z.object({ role: z.string().min(1), name: localeTextSchema, exact: z.boolean().optional(), nth }).strict(),
  z.object({ css: z.string().min(1), nth }).strict(),
  /**
   * Visible words on the page, per locale (a marker over exactly them); matched inside one text node. `closest` takes
   * the whole object they name instead: their nearest ancestor matching that CSS selector (a row, a card, a chip).
   */
  z.object({ text: localeTextSchema, closest: z.string().min(1).optional(), nth }).strict(),
]);
export type WalkthroughTarget = z.infer<typeof walkthroughTargetSchema>;

/**
 * When an action happens: on a word or phrase of the beat's line (`on`, per locale; `onNth` picks a repeated one),
 * else at the beat's start; `offset` seconds move it either way (an Escape a moment before the next line).
 */
const timing = {
  on: localeTextSchema.optional(),
  onNth: z.number().int().min(1).optional(),
  offset: z.number().min(-5).max(10).optional(),
};

/** How long the pointer travels in a drag, a selection or reading along. */
const travelSec = z.number().min(0.2).max(20).optional();

export const walkthroughActionSchema = z.discriminatedUnion("do", [
  z
    .object({ do: z.literal("click"), target: walkthroughTargetSchema, point: boxPointSchema.optional(), ...timing })
    .strict(),
  z
    .object({ do: z.literal("hover"), target: walkthroughTargetSchema, point: boxPointSchema.optional(), ...timing })
    .strict(),
  z
    .object({
      do: z.literal("type"),
      target: walkthroughTargetSchema.optional(),
      text: localeTextSchema,
      /** Frames a character at 30 fps (default 2); a 60 fps profile keeps the same speed. */
      framesPerChar: z.number().int().min(1).max(10).optional(),
      ...timing,
    })
    .strict(),
  z.object({ do: z.literal("key"), key: z.string().min(1), ...timing }).strict(),
  /** Press, pull and release: onto another element (`to`) or by CSS pixels (`by`: a slider, a divider). Give one. */
  z
    .object({
      do: z.literal("drag"),
      target: walkthroughTargetSchema,
      point: boxPointSchema.optional(),
      to: walkthroughTargetSchema.optional(),
      toPoint: boxPointSchema.optional(),
      by: z.tuple([z.number(), z.number()]).optional(),
      durationSec: travelSec,
      ...timing,
    })
    .strict(),
  /** Select the target's text with the pointer, from its first character to its last. */
  z.object({ do: z.literal("select"), target: walkthroughTargetSchema, durationSec: travelSec, ...timing }).strict(),
  /** Lead the eye along the target's lines while the voice reads them; by default to the end of the spoken line. */
  z.object({ do: z.literal("follow"), target: walkthroughTargetSchema, durationSec: travelSec, ...timing }).strict(),
  /** A live product state through the product's bridge (`window.__tour.state`): an error toast, a dialog, a loading list. */
  z.object({ do: z.literal("state"), name: z.string().min(1), data: z.unknown().optional(), ...timing }).strict(),
  z
    .object({
      do: z.literal("scroll"),
      target: walkthroughTargetSchema.optional(),
      dy: z.number(),
      /** Length in frames at 30 fps (default 20); a 60 fps profile keeps the same length in time. */
      durationFrames: z.number().int().min(1).optional(),
      ...timing,
    })
    .strict(),
]);
export type WalkthroughAction = z.infer<typeof walkthroughActionSchema>;

/**
 * `auto` (default) lets the style's direction decide: zoom on what the beat clicks, types or focuses, the whole screen
 * when it only explains. `wide` the whole screen, `zoom` fit the focus, `follow` zoom and keep the pointer in frame,
 * `loupe` a glass lens over the focus with the screen still whole, `keep` the previous framing.
 */
export const walkthroughCameraSchema = z.enum(["auto", "wide", "zoom", "follow", "loupe", "keep"]);
export type WalkthroughCamera = z.infer<typeof walkthroughCameraSchema>;

/** Marker colours: translucent highlighter inks that read on light and dark interfaces. */
export const MARK_COLOURS = {
  yellow: "rgba(255, 214, 10, 0.55)",
  green: "rgba(52, 211, 120, 0.45)",
  pink: "rgba(255, 92, 170, 0.42)",
  blue: "rgba(64, 156, 255, 0.42)",
  orange: "rgba(255, 149, 0, 0.5)",
  purple: "rgba(168, 112, 255, 0.45)",
} as const;

/**
 * A highlight drawn over words or a control while the voice talks about it: `marker` (a highlighter stroke that
 * sweeps on), `underline` (a stroke under the words) or `box` (a rounded outline). Timed like an action; it stays to
 * the beat's end, or to the chapter's with `until: "end"`.
 */
export const walkthroughMarkSchema = z
  .object({
    target: walkthroughTargetSchema,
    colour: z
      .union([z.enum(Object.keys(MARK_COLOURS) as [keyof typeof MARK_COLOURS]), z.string().min(1)])
      .default("yellow"),
    style: z.enum(["marker", "underline", "box"]).default("marker"),
    until: z.enum(["beat", "end"]).default("beat"),
    ...timing,
  })
  .strict();
export type WalkthroughMark = z.infer<typeof walkthroughMarkSchema>;

export const walkthroughBeatSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "lowercase letters, digits and dashes"),
    say: localeTextSchema,
    actions: z.array(walkthroughActionSchema).default([]),
    /** What the camera frames in this beat; `pad` is extra room around it as a fraction of its size. */
    focus: z
      .object({
        target: walkthroughTargetSchema,
        pad: z.number().min(0).max(1).optional(),
        /** Dim everything but the focus while the beat lasts. */
        highlight: z.boolean().optional(),
      })
      .strict()
      .optional(),
    camera: walkthroughCameraSchema.default("auto"),
    /** How the line is delivered (eleven_v4 audio tag, without brackets): `warm`, `excited`, `curious`. Not shown. */
    tone: z.string().min(1).max(40).optional(),
    marks: z.array(walkthroughMarkSchema).max(6).default([]),
    /**
     * Silence after the line: `read` (1.2 s, a new screen to take in), `none` (0.15 s) or seconds. Default 0.6 s.
     */
    hold: z.union([z.enum(["read", "none"]), z.number().min(0).max(10)]).optional(),
  })
  .strict()
  .refine((beat) => ["wide", "keep", "auto"].includes(beat.camera) || beat.focus, {
    message: "camera zoom, follow and loupe need a focus",
  });
export type WalkthroughBeat = z.infer<typeof walkthroughBeatSchema>;

const CAPTURE_MASTER_SETTINGS = ["prores4444", "none"] as const;

const viewportSchema = z.tuple([z.number().int().min(320), z.number().int().min(320)]);
const ADAPTERS = ["gallery", "web", "replica"] as const;

export const walkthroughSourceSchema = z
  .object({
    /**
     * `gallery`: a product fixture harness (no login, no network); `web`: a local or staging build with seeded data;
     * `replica`: an app replica from the motion library (`app`), played on a host page and recorded like a product.
     */
    adapter: z.enum(ADAPTERS),
    /** URL with {scenario}, {locale} and {theme} placeholders (not used by `replica`). */
    urlTemplate: z.string().min(1).default("replica:"),
    /**
     * `replica`: the app to play (src/lib/walkthrough/replica-host/registry.ts: finder, codex, claude-code). Its props
     * are `data` (the source's, then the chapter's); targets are its layout names (`{ "tour": "send" }`); a `state`
     * action appends one of its script events (`{ "do": "state", "name": "stream", "data": { "blocks": [...] } }`).
     * Set `viewport` to its window size.
     */
    app: z.enum(REPLICA_APPS).optional(),
    theme: z.string().min(1).default("light"),
    viewport: viewportSchema.default([1440, 900]),
    /** Device scale factor of the capture; it caps how far the camera can zoom without upscaling. */
    scale: z.number().min(1).max(4).default(2),
    settleMs: z.number().int().min(0).default(1000),
    seed: z.number().int().default(1),
    /** Phone emulation (touch, mobile user agent); pair with a phone viewport such as [390, 844] and scale 3. */
    mobile: z.boolean().default(false),
    /**
     * Data the product shows, written for the story (window.__tourData before its scripts run): the product's demo
     * harness reads it instead of real accounts. Never real people's data.
     */
    data: z.unknown().optional(),
    /** Network answers served instead of the real ones (seeded lists, a failing save). */
    mocks: z.array(captureMockSchema).optional(),
    /**
     * A master of each capture for later editing: `prores4444` writes capture.master.mov (ProRes 4444, 10-bit 4:4:4,
     * about 36 MB a second at 5760x3600, 60 fps) under out/<project>/masters/, `none` keeps only the mp4. Unset: on for the
     * `master-4k60` profile, off for the rest (captureMasterFor). Never packaged.
     */
    master: z.enum(CAPTURE_MASTER_SETTINGS).optional(),
  })
  .strict()
  .refine((source) => (source.adapter === "replica") === Boolean(source.app), {
    message: "a replica source names its app, and only a replica source does",
  });
export type WalkthroughSource = z.infer<typeof walkthroughSourceSchema>;

/**
 * A segment's own source, over the project's: every field it leaves out is the project's. A segment that changes the
 * adapter (or the replica app) starts from the defaults instead for what belongs to the other app (`urlTemplate`,
 * `app`, `viewport`, `data`, `mocks`) and keeps the rest (`theme`, `scale`, `settleMs`, `seed`, `mobile`, `master`).
 */
export const walkthroughSourceOverrideSchema = z
  .object({
    adapter: z.enum(ADAPTERS).optional(),
    urlTemplate: z.string().min(1).optional(),
    app: z.enum(REPLICA_APPS).optional(),
    theme: z.string().min(1).optional(),
    viewport: viewportSchema.optional(),
    scale: z.number().min(1).max(4).optional(),
    settleMs: z.number().int().min(0).optional(),
    mobile: z.boolean().optional(),
    data: z.unknown().optional(),
    mocks: z.array(captureMockSchema).optional(),
    master: z.enum(CAPTURE_MASTER_SETTINGS).optional(),
  })
  .strict();

/**
 * One app of a lesson that moves across several (Apple Mail, then OKKO): from its first beat (`from`, a beat id of the
 * chapter) to the next segment's, recorded with its own source and played on the same desktop, voice and timeline.
 */
export const walkthroughSegmentSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "lowercase letters, digits and dashes"),
    /** The beat this segment starts at; it runs to the next segment's beat (the first segment starts at the first beat). */
    from: z.string().min(1),
    source: walkthroughSourceOverrideSchema.optional(),
    /** The start state: a scenario id filled into the segment's `urlTemplate`, or a full URL (a replica: any name). */
    scenario: z.string().min(1).optional(),
    url: z.string().min(1).optional(),
    /** Scenario data for this segment (window.__tourData), over its source's. */
    data: z.unknown().optional(),
    /** Network answers for this segment, after its source's. */
    mocks: z.array(captureMockSchema).optional(),
    /**
     * The app's window on the desktop and its name in the menu bar. Defaults: a replica's registry entry (native apps
     * draw their own chrome: `none`), else `style.desktop` (`window`, `appName`, `menus`). `address`: the browser bar's
     * text for a `browser` window (default: the page's host).
     */
    desktop: z
      .object({
        window: z.enum(["app", "browser", "none"]).optional(),
        appName: z.string().min(1).optional(),
        menus: z.array(z.string().min(1)).max(10).optional(),
        address: z.string().min(1).optional(),
      })
      .strict()
      .optional(),
    /**
     * How the app comes forward when the segment starts: `dock` (default with a Dock: the pointer clicks its Dock icon
     * and the window opens), `window` (the window rises without a click), `cut`. The first segment is already open.
     */
    enter: z.enum(["dock", "window", "cut"]).optional(),
  })
  .strict()
  .refine((segment) => Boolean(segment.scenario) !== Boolean(segment.url), {
    message: "a segment needs exactly one of scenario or url",
  });
export type WalkthroughSegment = z.infer<typeof walkthroughSegmentSchema>;

export const walkthroughChapterSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "lowercase letters, digits and dashes"),
    title: localeTextSchema.optional(),
    /** The start state: a scenario id filled into `source.urlTemplate`, or a full URL (a replica: any name). */
    scenario: z.string().min(1).optional(),
    url: z.string().min(1).optional(),
    /** Scenario data for this chapter (window.__tourData), over the source's. */
    data: z.unknown().optional(),
    /** Network answers for this chapter, after the source's. */
    mocks: z.array(captureMockSchema).optional(),
    beats: z.array(walkthroughBeatSchema).min(1),
    /**
     * A lesson across several apps: each segment starts at one of the beats and has its own source (adapter, app, URL,
     * viewport, data), captured on its own and played on one desktop with one voice. Without segments the chapter is
     * one app from `scenario` or `url`; with them, the chapter has neither and each segment has one.
     */
    segments: z.array(walkthroughSegmentSchema).min(1).max(8).optional(),
  })
  .strict()
  .superRefine((chapter, ctx) => {
    if (!chapter.segments) {
      if (Boolean(chapter.scenario) === Boolean(chapter.url))
        ctx.addIssue({ code: "custom", message: "a chapter needs exactly one of scenario or url" });
      return;
    }
    if (chapter.scenario || chapter.url || chapter.data !== undefined || chapter.mocks)
      ctx.addIssue({
        code: "custom",
        message: "a chapter with segments sets scenario, url, data and mocks per segment, not on the chapter",
      });
    const order = chapter.beats.map((beat) => beat.id);
    let last = -1;
    const ids = new Set<string>();
    chapter.segments.forEach((segment, i) => {
      const at = order.indexOf(segment.from);
      if (ids.has(segment.id))
        ctx.addIssue({ code: "custom", path: ["segments", i, "id"], message: `segment id ${segment.id} repeats` });
      ids.add(segment.id);
      if (at < 0)
        ctx.addIssue({
          code: "custom",
          path: ["segments", i, "from"],
          message: `segment ${segment.id} starts at beat ${segment.from}, which is not in this chapter`,
        });
      else if (i === 0 && at !== 0)
        ctx.addIssue({
          code: "custom",
          path: ["segments", 0, "from"],
          message: `the first segment starts at the chapter's first beat (${order[0]})`,
        });
      else if (at <= last)
        ctx.addIssue({
          code: "custom",
          path: ["segments", i, "from"],
          message: `segment ${segment.id} must start after the previous segment's first beat`,
        });
      if (at >= 0) last = at;
    });
  });
export type WalkthroughChapter = z.infer<typeof walkthroughChapterSchema>;

export const WALKTHROUGH_VOICES = ["local", "elevenlabs", "fish", "minimax", "clone"] as const;
export type WalkthroughVoice = (typeof WALKTHROUGH_VOICES)[number];
export const isPaidVoice = (engine: WalkthroughVoice) =>
  engine === "elevenlabs" || engine === "fish" || engine === "minimax";

export const walkthroughVoiceSchema = z
  .object({
    /**
     * `local`: free Apple voices (voiceover:local), the draft for timing and sign-off. `elevenlabs`: the final voice
     * (paid, a cloned or library voice id), through the studio's budgeted provider path. `fish` (Fish Audio S3 Pro) and
     * `minimax` (MiniMax Speech 2.8 HD on fal) are the other paid voices, and `clone` a registered voice read on this
     * machine. A new engine or voice changes the word timings, so walkthrough:time and walkthrough:capture run again
     * after it.
     */
    engine: z.enum(WALKTHROUGH_VOICES).default("local"),
    voice: z.string().min(1).optional(),
    /** ElevenLabs model id (eleven_multilingual_v2 by default; eleven_v4 for expressive delivery and audio tags), or the `clone` model (voxcpm2 by default). */
    model: z.string().min(1).optional(),
    /**
     * `line` (default): one take per beat. `chapter` (paid voices): one continuous take per chapter, read as a whole
     * so the delivery flows, then cut into beats at the pauses between them by the provider's word alignment, or by the local recogniser's
     * where the provider gives none (fish, minimax). The
     * take already holds the natural pauses, so a beat without `hold` adds no silence of its own.
     */
    take: z.enum(["line", "chapter"]).default("line"),
    /** Words spoken differently from their spelling, as IPA (eleven_v4): `{ "OKKO": "ˈoʊkoʊ" }`. Captions keep the spelling. */
    pronunciations: z.record(z.string().min(1), z.string().min(1)).optional(),
    /**
     * Per-locale overrides of `voice`, `model` and `pronunciations` (a Russian narrator and a Russian reading of the
     * brand beside the English ones), so one script voices every locale. `engine` and `take` stay shared.
     */
    locales: z
      .record(
        localeCode,
        z
          .object({
            voice: z.string().min(1).optional(),
            model: z.string().min(1).optional(),
            pronunciations: z.record(z.string().min(1), z.string().min(1)).optional(),
          })
          .strict(),
      )
      .optional(),
  })
  .strict();

/**
 * Who the walkthrough is for and what it must achieve, written before the script: the audience and their moment, the
 * one thing the viewer should understand or feel, the action at the end and where the film plays. `walkthrough:script`
 * prints it above the lines and warns when it is missing.
 */
export const walkthroughBriefSchema = z
  .object({
    audience: z.string().min(1),
    goal: z.string().min(1),
    /** The last line's job: a verb plus where ("Download OKKO at okko.app"). */
    cta: localeTextSchema.optional(),
    placement: z.string().min(1).optional(),
    /** The values the script must show, most important first; each should be proved on screen by a beat. */
    values: z.array(z.string().min(1)).max(5).optional(),
  })
  .strict();

/**
 * How the finished videos are named and listed (walkthrough:package). `topic` leads every file name so a series sorts
 * together, `order` places the video in it, `slug` names it. The listing (title, summary, description, tags, chapters)
 * is written by the agent in each locale and checked against YouTube's limits; chapters start at a beat.
 */
export const walkthroughPublishSchema = z
  .object({
    topic: z.string().min(1).max(40).optional(),
    order: z.number().int().min(1).max(99).optional(),
    slug: z.string().min(1).max(40).optional(),
    title: localeTextSchema.optional(),
    summary: localeTextSchema.optional(),
    description: localeTextSchema.optional(),
    tags: z.array(localeTextSchema).max(40).optional(),
    chapters: z
      .array(z.object({ beat: z.string().min(1), title: localeTextSchema }).strict())
      .max(60)
      .optional(),
  })
  .strict();

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Data over data: two plain objects merge (the later wins), anything else replaces. */
export const mergeData = (under: unknown, over: unknown): unknown =>
  over !== undefined && under !== undefined && isPlainObject(over) && isPlainObject(under)
    ? { ...under, ...over }
    : (over ?? under);

/**
 * A segment's whole source: its override over the project's source. A segment of another adapter or replica app keeps
 * only the project's capture settings (theme, scale, settle time, seed, phone emulation, master); the app's own fields
 * (template, app, viewport, data, mocks) come from the override or the defaults. Throws a ZodError when the result is
 * not a valid source.
 */
export const segmentSource = (
  project: WalkthroughSource,
  override: z.infer<typeof walkthroughSourceOverrideSchema> | undefined,
): WalkthroughSource => {
  if (!override) return project;
  const adapter = override.adapter ?? project.adapter;
  const sameApp = adapter === project.adapter && (override.app ?? project.app) === project.app;
  const base = sameApp
    ? project
    : {
        theme: project.theme,
        scale: project.scale,
        settleMs: project.settleMs,
        seed: project.seed,
        mobile: project.mobile,
        ...(project.master ? { master: project.master } : {}),
      };
  return walkthroughSourceSchema.parse({ ...base, ...override, adapter });
};

/**
 * The master a capture keeps beside its mp4: the source's `master`, else ProRes 4444 for the `master-4k60` profile (a
 * final lesson, whose source the owner keeps for later editing) and none for the rest.
 */
export const captureMasterFor = (
  source: Pick<WalkthroughSource, "master">,
  profile: RenderProfileId,
): "prores4444" | undefined => {
  const setting = source.master ?? (profile === "master-4k60" ? "prores4444" : "none");
  return setting === "none" ? undefined : setting;
};

export const walkthroughSchema = z
  .object({
    version: z.literal(1),
    product: z.object({ name: z.string().min(1), build: z.string().min(1).optional() }).strict(),
    brief: walkthroughBriefSchema.optional(),
    publish: walkthroughPublishSchema.optional(),
    source: walkthroughSourceSchema,
    /** The look and camera: a preset or saved topic style (`use`) and overrides (src/types/walkthrough-style.ts). */
    style: walkthroughStyleRefSchema.prefault({}),
    locales: z.array(localeCode).min(1),
    voice: walkthroughVoiceSchema.prefault({}),
    /**
     * Render quality (src/lib/render-profiles.ts): `standard` 1080p30 by default; `master-4k60` for a final
     * screencast (3840x2160, 60 fps, 68 Mbps). The frame rate is compiled into the timeline and the capture, so a new
     * profile re-runs walkthrough:time and walkthrough:capture.
     */
    profile: z.enum(RENDER_PROFILE_IDS as [RenderProfileId, ...RenderProfileId[]]).default("standard"),
    formats: z
      .array(z.enum(["landscape", "vertical", "square"]))
      .min(1)
      .default(["landscape"]),
    chapters: z.array(walkthroughChapterSchema).min(1),
  })
  .strict()
  .superRefine((script, ctx) => {
    const seen = new Set<string>();
    script.chapters.forEach((chapter, c) =>
      chapter.beats.forEach((beat, b) => {
        if (seen.has(beat.id))
          ctx.addIssue({
            code: "custom",
            path: ["chapters", c, "beats", b, "id"],
            message: `beat id ${beat.id} repeats`,
          });
        seen.add(beat.id);
      }),
    );
    script.chapters.forEach((chapter, c) =>
      chapter.segments?.forEach((segment, i) => {
        const parsed = (() => {
          try {
            return segmentSource(script.source, segment.source);
          } catch (error) {
            return error instanceof z.ZodError ? error : undefined;
          }
        })();
        if (parsed instanceof z.ZodError)
          for (const issue of parsed.issues)
            ctx.addIssue({
              code: "custom",
              path: ["chapters", c, "segments", i, "source", ...issue.path.map(String)],
              message: `segment ${segment.id}: ${issue.message}`,
            });
      }),
    );
    const chapters = new Set<string>();
    script.chapters.forEach((chapter, c) => {
      if (chapters.has(chapter.id))
        ctx.addIssue({ code: "custom", path: ["chapters", c, "id"], message: `chapter id ${chapter.id} repeats` });
      chapters.add(chapter.id);
    });
  });
export type Walkthrough = z.infer<typeof walkthroughSchema>;
export type WalkthroughInput = z.input<typeof walkthroughSchema>;

/** The text for one locale: a plain string serves every locale; a missing locale is undefined. */
export const textFor = (text: LocaleText | undefined, locale: string): string | undefined =>
  text === undefined ? undefined : typeof text === "string" ? text : text[locale];

/** The voice settings one locale is read with: the shared ones, then that locale's overrides (pronunciations merge). */
export const voiceFor = (script: Walkthrough, locale: string) => {
  const own = script.voice.locales?.[locale];
  const pronunciations = { ...script.voice.pronunciations, ...own?.pronunciations };
  return {
    engine: script.voice.engine,
    take: script.voice.take,
    voice: own?.voice ?? script.voice.voice,
    model: own?.model ?? script.voice.model,
    pronunciations: Object.keys(pronunciations).length ? pronunciations : undefined,
  };
};

/** At most this many actions per chapter (product-tutorial rule); more is a warning, not an error. */
export const MAX_ACTIONS_PER_CHAPTER = 12;
