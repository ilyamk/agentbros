import { random } from "remotion";
import { renderProfile } from "../render-profiles";
import type { CaptureScript, CaptureStep } from "../capture-app/steps";
import type { CaptureTarget } from "../capture-app/target";
import { REPLICA_REGISTRY, replicaMenuBar, type ReplicaEntry } from "./replica-host/registry";
import {
  MARK_COLOURS,
  MAX_ACTIONS_PER_CHAPTER,
  mergeData,
  segmentSource,
  textFor,
  type WalkthroughChapter,
  type WalkthroughSource,
  type Walkthrough,
  type WalkthroughAction,
  type WalkthroughBeat,
  type WalkthroughCamera,
  type WalkthroughTarget,
  isPaidVoice,
} from "../../types/walkthrough";

/**
 * walkthrough:time's work, pure: one chapter of the script plus one locale's voice takes (with word timings) become the
 * capture steps, frame by frame, and the timeline the composition plays. An action anchored on a word lands on that
 * word; a click is preceded by a hover on the same point so the real pointer arrives when the drawn one does.
 */

export type TakeWord = { text: string; start: number; end: number };
export type Take = { durationSec: number; words: TakeWord[]; /** public/-relative path of the audio */ file: string };

export type TimeOptions = {
  fps?: number;
  /** Silence before the first line. */
  leadInSec?: number;
  /** How long after the anchor word starts the click lands. */
  clickLagSec?: number;
  /** Frames the pointer rests on a control before the click lands (default: a seeded 150-320 ms, dwell and press). */
  dwellFrames?: number;
};

export const HOLD_SECONDS = { none: 0.15, default: 0.6, read: 1.2 } as const;
const TAIL_MIN_SEC = 1.0;
const CAPTION_MAX_WORDS = 6;

export type TimelineBeat = {
  id: string;
  from: number;
  to: number;
  voice: string;
  durationSec: number;
  camera: WalkthroughCamera;
  /** Name of the tracked focus box in capture.json `tracks`. */
  focus?: string;
  pad?: number;
  /** Dim everything but the focus. */
  highlight?: boolean;
  /** How many actions the beat shows: the camera's direction zooms on beats that act and widens on beats that only explain. */
  acts: number;
};

export type TimelineAction = {
  beat: string;
  frame: number;
  do: WalkthroughAction["do"];
  anchor?: string;
  /** A key's name, a state's name, or the typed text. */
  value?: string;
  /** Last frame of typing, dragging, selecting or reading along. */
  until?: number;
};
export type TimelineCaption = { from: number; to: number; text: string };
/** A marker over a tracked box (capture.json `tracks`), from one frame to another, in a CSS colour. */
export type TimelineMark = {
  from: number;
  to: number;
  focus: string;
  colour: string;
  style: "marker" | "underline" | "box";
};

/**
 * One app of a multi-app chapter on the chapter's timeline: frames `from` (inclusive) to `to`, its own capture and the
 * window it plays in. Desktop fields left out fall back to the style's `desktop` at render.
 */
export type TimelineSegment = {
  id: string;
  from: number;
  to: number;
  url: string;
  adapter: WalkthroughSource["adapter"];
  app?: string;
  viewport: [number, number];
  scale: number;
  window?: "app" | "browser" | "none";
  appName?: string;
  menus?: string[];
  address?: string;
  /** The installed app whose Dock icon this segment's app uses. */
  dock?: string;
  enter: "dock" | "window" | "cut";
  /** public/-relative capture.mp4 of this segment (walkthrough:time adds it). */
  capture?: string;
};

export type ChapterTimeline = {
  version: 1;
  chapter: string;
  locale: string;
  fps: number;
  durationInFrames: number;
  url: string;
  viewport: [number, number];
  scale: number;
  beats: TimelineBeat[];
  actions: TimelineAction[];
  captions: TimelineCaption[];
  marks: TimelineMark[];
  /** Frames of clicks and key presses, for sound cues. */
  clicks: number[];
  keys: number[];
  /** Only a chapter of several apps: its segments in order, covering the whole timeline. */
  segments?: TimelineSegment[];
};

export type ChapterCapture = CaptureScript & {
  url: string;
  mobile: boolean;
  durationSec: number;
  fps: number;
  viewport: [number, number];
  scale: number;
  settleMs: number;
  seed: number;
};

/** One segment's capture: the steps rebased to its own frame 0, and where it sits on the chapter's timeline. */
export type SegmentCapture = ChapterCapture & { segment: string; from: number; to: number };

export class WalkthroughTimeError extends Error {}

/** Letters and digits only, lower case, in any script; "OKKO's" and "okkos" compare equal. */
export const normaliseWord = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * Finds a word or phrase in a take: both sides are reduced to one stream of letters and digits, so spoken forms that
 * split or join words differently from the script still match. Returns the index of the take word where it starts.
 */
export const findAnchor = (words: TakeWord[], anchor: string, occurrence = 1): number | undefined => {
  const target = normaliseWord(anchor);
  if (!target) return undefined;
  let stream = "";
  const owner: number[] = [];
  words.forEach((word, i) => {
    const part = normaliseWord(word.text);
    stream += part;
    for (let k = 0; k < part.length; k++) owner.push(i);
  });
  let found = 0;
  for (let from = 0; ;) {
    const at = stream.indexOf(target, from);
    if (at < 0) return undefined;
    from = at + 1;
    // An anchor starts a word: "data" must not match inside "metadata".
    if (at > 0 && owner[at - 1] === owner[at]) continue;
    if (++found === occurrence) return owner[at];
  }
};

/** A chapter voiced as one take already carries its pauses: an unset hold adds nothing there. */
const holdSeconds = (beat: WalkthroughBeat, wholeTake = false) =>
  beat.hold === undefined
    ? wholeTake
      ? 0
      : HOLD_SECONDS.default
    : typeof beat.hold === "number"
      ? beat.hold
      : HOLD_SECONDS[beat.hold];

/**
 * A replica's props: the source's data, plus the chapter's `locale` for a localized replica (`localized` in its
 * registry entry: finder, macos-settings, apple-mail, macos-contacts, app-store) when the data does not set one. Other
 * replicas get their data unchanged.
 */
export const replicaProps = (source: WalkthroughSource, data: unknown, locale: string) => {
  const props = (data ?? {}) as Record<string, unknown>;
  const entry: ReplicaEntry | undefined = source.app ? REPLICA_REGISTRY[source.app] : undefined;
  if (!entry?.localized || "locale" in props) return props;
  return { ...props, locale: locale === "ru" ? "ru" : "en" };
};

/** The page a chapter (or a segment, with its own source) starts on. */
export const resolveUrl = (
  script: Walkthrough | { source: WalkthroughSource },
  chapter: { scenario?: string; url?: string },
  locale: string,
) =>
  script.source.adapter === "replica"
    ? `replica:${script.source.app ?? "codex"}`
    : (chapter.url ??
      script.source.urlTemplate
        .replaceAll("{scenario}", encodeURIComponent(chapter.scenario ?? ""))
        .replaceAll("{locale}", encodeURIComponent(locale))
        .replaceAll("{theme}", encodeURIComponent(script.source.theme)));

/** A segment as the capture and the desktop need it: its whole source, start state, data and window. */
export type ResolvedSegment = {
  id: string;
  /** Index of its first beat in the chapter. */
  first: number;
  source: WalkthroughSource;
  scenario?: string;
  url?: string;
  data: unknown;
  mocks: NonNullable<WalkthroughSource["mocks"]>;
  window?: "app" | "browser" | "none";
  appName?: string;
  menus?: string[];
  address?: string;
  dock?: string;
  enter: "dock" | "window" | "cut";
};

/**
 * The segments of a chapter with their sources resolved, or undefined for a chapter of one app. A replica's registry
 * entry gives its window, menu bar name, menus and Dock icon unless the segment's `desktop` says otherwise.
 */
export const chapterSegments = (
  script: Walkthrough,
  chapter: WalkthroughChapter,
  locale = "en",
): ResolvedSegment[] | undefined =>
  chapter.segments?.map((segment) => {
    const source = segmentSource(script.source, segment.source);
    const entry = source.adapter === "replica" && source.app ? REPLICA_REGISTRY[source.app] : undefined;
    const bar = source.adapter === "replica" && source.app ? replicaMenuBar(source.app, locale) : undefined;
    const window = segment.desktop?.window ?? entry?.window;
    const appName = segment.desktop?.appName ?? bar?.appName;
    const menus = segment.desktop?.menus ?? bar?.menus;
    const address = segment.desktop?.address ?? (entry && "address" in entry ? (entry.address as string) : undefined);
    const dock = entry ? ((entry as { dockName?: string }).dockName ?? entry.appName) : appName;
    return {
      id: segment.id,
      first: chapter.beats.findIndex((beat) => beat.id === segment.from),
      source,
      ...(segment.scenario ? { scenario: segment.scenario } : {}),
      ...(segment.url ? { url: segment.url } : {}),
      data: mergeData(source.data, segment.data),
      mocks: [...(segment.mocks ?? []), ...(source.mocks ?? [])],
      ...(window ? { window } : {}),
      ...(appName ? { appName } : {}),
      ...(menus ? { menus } : {}),
      ...(address ? { address } : {}),
      ...(dock ? { dock } : {}),
      enter: segment.enter ?? "dock",
    };
  });

/** A script target as capture:app takes it, with the accessible name in this locale. */
export const captureTargetFor = (target: WalkthroughTarget, locale: string, where: string): CaptureTarget => {
  if ("text" in target) {
    const text = textFor(target.text, locale);
    if (!text) throw new WalkthroughTimeError(`${where}: the text target has no ${locale} text`);
    return {
      text,
      ...(target.closest ? { closest: target.closest } : {}),
      ...(target.nth === undefined ? {} : { nth: target.nth }),
    };
  }
  if (!("role" in target)) return target;
  const name = textFor(target.name, locale);
  if (!name) throw new WalkthroughTimeError(`${where}: the ${target.role}'s name has no ${locale} text`);
  return {
    role: target.role,
    name,
    ...(target.exact === undefined ? {} : { exact: target.exact }),
    ...(target.nth === undefined ? {} : { nth: target.nth }),
  };
};

/** Script tokens timed by the take's words, grouped into short phrases that break at punctuation. */
export const captionPhrases = (line: string, words: TakeWord[], offsetSec: number, fps: number): TimelineCaption[] => {
  const tokens = line.split(/\s+/).filter(Boolean);
  const timed: { text: string; start: number; end: number }[] = [];
  let i = 0;
  for (const token of tokens) {
    const want = normaliseWord(token);
    if (i >= words.length) break;
    if (!want) {
      // A dash or other mark is not spoken: it takes the previous word's end.
      const at = timed.at(-1)?.end ?? words[i]!.start;
      timed.push({ text: token, start: at, end: at });
      continue;
    }
    const start = words[i]!.start;
    let end = start;
    let got = "";
    while (i < words.length && got.length < want.length) {
      got += normaliseWord(words[i]!.text);
      end = words[i]!.end;
      i++;
    }
    timed.push({ text: token, start, end });
  }
  // Tokens the take ran out for (the voice dropped a word) share the last timing.
  for (const token of tokens.slice(timed.length)) {
    const last = timed.at(-1) ?? { start: 0, end: 0 };
    timed.push({ text: token, start: last.end, end: last.end });
  }
  const frame = (sec: number) => Math.round((offsetSec + sec) * fps);
  // Clauses end at punctuation; a clause longer than CAPTION_MAX_WORDS splits into near-equal parts, so a line
  // never ends on one stranded word ("But it all starts with your" / "data."). A one-word clause joins the next.
  const clauses: (typeof timed)[] = [];
  let current: typeof timed = [];
  timed.forEach((token, k) => {
    current.push(token);
    if (/[.,?!:;…]$/.test(token.text) || k === timed.length - 1) {
      clauses.push(current);
      current = [];
    }
  });
  const merged: (typeof timed)[] = [];
  for (const clause of clauses) {
    const last = merged.at(-1);
    if (last && last.length === 1 && last.length + clause.length <= CAPTION_MAX_WORDS) last.push(...clause);
    else merged.push([...clause]);
  }
  const phrases: TimelineCaption[] = [];
  for (const clause of merged) {
    const parts = Math.ceil(clause.length / CAPTION_MAX_WORDS);
    for (let p = 0; p < parts; p++) {
      const group = clause.slice(
        Math.round((p * clause.length) / parts),
        Math.round(((p + 1) * clause.length) / parts),
      );
      phrases.push({
        from: frame(group[0]!.start),
        to: frame(group.at(-1)!.end) + Math.round(fps / 5),
        text: group.map((t) => t.text).join(" "),
      });
    }
  }
  return phrases;
};

/** Compiles one chapter for one locale. Throws WalkthroughTimeError naming the beat when a line, take or anchor is missing. */
export const compileChapter = (
  script: Walkthrough,
  chapterId: string,
  locale: string,
  takes: Record<string, Take>,
  options: TimeOptions = {},
): { capture: ChapterCapture; timeline: ChapterTimeline; warnings: string[]; segments?: SegmentCapture[] } => {
  const fps = options.fps ?? renderProfile(script.profile).fps;
  const leadIn = options.leadInSec ?? 0.6;
  const lag = options.clickLagSec ?? 0.07;
  /** Frame counts in a script are written at 30 fps; a faster profile keeps their length in time. */
  const scaled = (frames: number) => Math.max(1, Math.round((frames * fps) / 30));
  // A hand settles on the control 80-200 ms, then holds the button 70-120 ms; the click lands as it lets go.
  const dwellFor = (key: string) =>
    options.dwellFrames ?? Math.round((0.15 + 0.17 * random(`dwell-${script.source.seed}-${key}`)) * fps);
  const chapter = script.chapters.find((c) => c.id === chapterId);
  if (!chapter) throw new WalkthroughTimeError(`No chapter ${chapterId}`);
  if (!script.locales.includes(locale))
    throw new WalkthroughTimeError(`Locale ${locale} is not in the script's locales`);
  const F = (sec: number) => Math.round(sec * fps);
  const warnings: string[] = [];
  const segments = (() => {
    try {
      return chapterSegments(script, chapter, locale);
    } catch (error) {
      throw new WalkthroughTimeError(`chapter ${chapter.id}: ${error instanceof Error ? error.message : error}`);
    }
  })();
  /** The segment a beat belongs to (0 in a chapter of one app). */
  const segmentOf = (beatIndex: number) =>
    segments ? segments.reduce((at, segment, i) => (segment.first <= beatIndex ? i : at), 0) : 0;

  const actionCount = chapter.beats.reduce((sum, beat) => sum + beat.actions.length, 0);
  if (actionCount > MAX_ACTIONS_PER_CHAPTER)
    warnings.push(`chapter ${chapter.id} has ${actionCount} actions; split it above ${MAX_ACTIONS_PER_CHAPTER}`);

  const track: Record<string, CaptureTarget> = {};
  /** Which segment each tracked name is recorded in: one target in two apps is two elements. */
  const trackSegment: Record<string, number> = {};
  let currentSegment = 0;
  const trackName = (target: CaptureTarget) => {
    const key = JSON.stringify(target);
    const existing = Object.entries(track).find(
      ([name, t]) => JSON.stringify(t) === key && trackSegment[name] === currentSegment,
    );
    if (existing) return existing[0];
    const name = `focus-${Object.keys(track).length + 1}`;
    track[name] = target;
    trackSegment[name] = currentSegment;
    return name;
  };

  const beats: TimelineBeat[] = [];
  const actions: TimelineAction[] = [];
  const captions: TimelineCaption[] = [];
  const marks: (TimelineMark & { untilEnd: boolean })[] = [];
  const steps: (CaptureStep & { at: number; segment: number })[] = [];
  /** Beat index → its start frame, for the segments' ranges. */
  const beatStart: number[] = [];
  let cursorSec = leadIn;

  chapter.beats.forEach((beat, index) => {
    const where = `beat ${beat.id}`;
    currentSegment = segmentOf(index);
    const push = (step: CaptureStep & { at: number }) => steps.push({ ...step, segment: currentSegment });
    const line = textFor(beat.say, locale);
    if (!line) throw new WalkthroughTimeError(`${where}: no ${locale} line`);
    const take = takes[beat.id];
    if (!take) throw new WalkthroughTimeError(`${where}: no ${locale} voice take`);
    const start = cursorSec;
    beatStart[index] = F(start);
    const end = start + take.durationSec;
    const isLast = index === chapter.beats.length - 1;
    const wholeTake = isPaidVoice(script.voice.engine) && script.voice.take === "chapter";
    cursorSec = end + (isLast ? Math.max(holdSeconds(beat, wholeTake), TAIL_MIN_SEC) : holdSeconds(beat, wholeTake));

    const focus = beat.focus ? trackName(captureTargetFor(beat.focus.target, locale, where)) : undefined;
    beats.push({
      id: beat.id,
      from: F(start),
      to: F(cursorSec),
      voice: take.file,
      durationSec: take.durationSec,
      camera: beat.camera,
      ...(focus ? { focus } : {}),
      ...(beat.focus?.pad === undefined ? {} : { pad: beat.focus.pad }),
      ...(beat.focus?.highlight ? { highlight: true } : {}),
      acts: beat.actions.filter((a) => a.do !== "key" && a.do !== "scroll").length,
    });
    captions.push(...captionPhrases(line, take.words, start, fps));

    beat.marks.forEach((mark, m) => {
      const label = `${where} mark ${m + 1}`;
      let atSec = start + (mark.offset ?? 0);
      if (mark.on !== undefined) {
        const anchor = textFor(mark.on, locale);
        if (!anchor) throw new WalkthroughTimeError(`${label}: no ${locale} anchor word`);
        const w = findAnchor(take.words, anchor, mark.onNth ?? 1);
        if (w === undefined)
          throw new WalkthroughTimeError(`${label}: "${anchor}" is not spoken in the ${locale} take of "${line}"`);
        atSec = start + take.words[w]!.start + (mark.offset ?? 0);
      }
      const colour = MARK_COLOURS[mark.colour as keyof typeof MARK_COLOURS] ?? mark.colour;
      marks.push({
        from: Math.max(0, F(atSec)),
        to: F(cursorSec),
        focus: trackName(captureTargetFor(mark.target, locale, label)),
        colour,
        style: mark.style,
        untilEnd: mark.until === "end",
      });
    });

    beat.actions.forEach((action, a) => {
      const label = `${where} action ${a + 1} (${action.do})`;
      let atSec = start + (action.offset ?? 0);
      let anchorText: string | undefined;
      if (action.on !== undefined) {
        anchorText = textFor(action.on, locale);
        if (!anchorText) throw new WalkthroughTimeError(`${label}: no ${locale} anchor word`);
        const w = findAnchor(take.words, anchorText, action.onNth ?? 1);
        if (w === undefined)
          throw new WalkthroughTimeError(`${label}: "${anchorText}" is not spoken in the ${locale} take of "${line}"`);
        atSec = start + take.words[w]!.start + (action.do === "click" ? lag : 0) + (action.offset ?? 0);
      }
      const frame = Math.max(0, F(atSec));
      const typed = action.do === "type" ? textFor(action.text, locale) : undefined;
      const travels = action.do === "drag" || action.do === "select" || action.do === "follow";
      // Reading along lasts to the end of the spoken line; a drag or a selection about a second.
      const travelFrames = travels
        ? Math.max(2, action.durationSec ? F(action.durationSec) : action.do === "follow" ? F(end) - frame : F(1))
        : 0;
      const busy = actions.find((a) => a.until !== undefined && a.frame <= frame && a.until > frame);
      if (busy && action.do !== "key")
        warnings.push(`${label}: starts while the ${busy.do} of beat ${busy.beat} is still running`);
      if (action.do === "drag" && Boolean(action.to) === Boolean(action.by))
        throw new WalkthroughTimeError(`${label}: give the drag one of \`to\` (an element) or \`by\` (CSS pixels)`);
      actions.push({
        beat: beat.id,
        frame,
        do: action.do,
        ...(anchorText ? { anchor: anchorText } : {}),
        ...(action.do === "key" ? { value: action.key } : {}),
        ...(action.do === "state" ? { value: action.name } : {}),
        ...(typed && action.do === "type"
          ? { value: typed, until: frame + typed.length * scaled(action.framesPerChar ?? 2) }
          : {}),
        ...(travelFrames ? { until: frame + travelFrames } : {}),
      });
      switch (action.do) {
        case "click":
        case "hover": {
          const target = captureTargetFor(action.target, locale, label);
          const point = action.point ? { point: action.point } : {};
          if (action.do === "click") {
            const arrive = frame - dwellFor(`${beat.id}-${a}`);
            // In a chapter of several apps, only this app's steps count: the previous app's page is another capture.
            const previous = steps.filter((s) => s.segment === currentSegment).at(-1)?.at ?? -1;
            if (arrive <= previous)
              warnings.push(
                `${label}: lands ${frame - previous} frames after the previous action; the pointer has no time to travel`,
              );
            else push({ at: arrive, action: "hover", target, ...point });
          }
          push({ at: frame, action: action.do, target, ...point });
          break;
        }
        case "drag":
        case "select":
        case "follow": {
          const target = captureTargetFor(action.target, locale, label);
          const common = { at: frame, target, durationFrames: travelFrames };
          if (action.do !== "drag") push({ ...common, action: action.do });
          else
            push({
              ...common,
              action: "drag",
              ...(action.point ? { point: action.point } : {}),
              ...(action.to ? { to: captureTargetFor(action.to, locale, label) } : {}),
              ...(action.toPoint ? { toPoint: action.toPoint } : {}),
              ...(action.by ? { by: action.by } : {}),
            });
          break;
        }
        case "type": {
          const text = textFor(action.text, locale);
          if (!text) throw new WalkthroughTimeError(`${label}: no ${locale} text to type`);
          push({
            at: frame,
            action: "type",
            text,
            framesPerChar: scaled(action.framesPerChar ?? 2),
            ...(action.target ? { target: captureTargetFor(action.target, locale, label) } : {}),
          });
          break;
        }
        case "key":
          push({ at: frame, action: "key", key: action.key });
          break;
        case "state":
          push({
            at: frame,
            action: "state",
            name: action.name,
            ...(action.data === undefined ? {} : { data: action.data }),
          });
          break;
        case "scroll":
          push({
            at: frame,
            action: "scroll",
            dy: action.dy,
            durationFrames: scaled(action.durationFrames ?? 20),
            ...(action.target ? { target: captureTargetFor(action.target, locale, label) } : {}),
          });
          break;
      }
    });
  });

  // A phrase ends where the next one starts, so two captions never share the screen.
  captions.forEach((caption, i) => {
    const next = captions[i + 1];
    if (next && caption.to > next.from) caption.to = next.from;
  });
  const durationInFrames = F(cursorSec);
  const ordered = steps.map((step, i) => ({ step, i })).sort((a, b) => a.step.at - b.step.at || a.i - b.i);
  const finishedMarks = marks.map(({ untilEnd, ...mark }) => (untilEnd ? { ...mark, to: durationInFrames } : mark));
  const timelineFor = (url: string, viewport: [number, number], scale: number): ChapterTimeline => ({
    version: 1,
    chapter: chapter.id,
    locale,
    fps,
    durationInFrames,
    url,
    viewport,
    scale,
    beats,
    actions,
    captions,
    marks: finishedMarks,
    clicks: actions.filter((a) => a.do === "click").map((a) => a.frame),
    keys: actions.filter((a) => a.do === "key").map((a) => a.frame),
  });
  /** One app's capture script: its page, data and the steps (with their `at` rebased by `from`). */
  const captureFor = (
    source: WalkthroughSource,
    start: { scenario?: string; url?: string },
    data: unknown,
    mocks: NonNullable<WalkthroughSource["mocks"]>,
    own: { step: CaptureStep & { at: number; segment: number } }[],
    tracked: Record<string, CaptureTarget>,
    from: number,
    to: number,
  ): ChapterCapture => {
    // A replica's host reads its app, props and frame rate from __tourData.
    const pageData =
      source.adapter === "replica"
        ? { app: source.app ?? "codex", fps, props: replicaProps(source, data, locale) }
        : data;
    return {
      url: resolveUrl({ source }, start, locale),
      mobile: source.mobile,
      ...(pageData === undefined ? {} : { data: pageData }),
      ...(mocks.length ? { mocks } : {}),
      durationSec: (to - from) / fps,
      fps,
      viewport: source.viewport as [number, number],
      scale: source.scale,
      settleMs: source.settleMs,
      seed: source.seed,
      steps: own.map(({ step: { segment: _segment, ...step } }) => (from ? { ...step, at: step.at - from } : step)),
      ...(Object.keys(tracked).length ? { track: tracked } : {}),
    };
  };

  if (!segments) {
    const url = resolveUrl(script, chapter, locale);
    const viewport = script.source.viewport as [number, number];
    const data = mergeData(script.source.data, chapter.data);
    const mocks = [...(chapter.mocks ?? []), ...(script.source.mocks ?? [])];
    const capture = captureFor(script.source, chapter, data, mocks, ordered, track, 0, durationInFrames);
    return {
      capture,
      timeline: timelineFor(url, viewport, script.source.scale),
      warnings,
    };
  }

  const ranges = segments.map((segment, i) => ({
    from: i === 0 ? 0 : beatStart[segment.first]!,
    to: i === segments.length - 1 ? durationInFrames : beatStart[segments[i + 1]!.first]!,
  }));
  const captures: SegmentCapture[] = segments.map((segment, i) => {
    const { from, to } = ranges[i]!;
    const own = ordered.filter(({ step }) => step.segment === i);
    for (const { step } of own)
      if (step.at < from) {
        warnings.push(
          `segment ${segment.id}: a ${step.action} at frame ${step.at} comes before the segment starts (${from}); it runs at its first frame`,
        );
        step.at = from;
      }
    const tracked = Object.fromEntries(Object.entries(track).filter(([name]) => trackSegment[name] === i));
    return {
      ...captureFor(segment.source, segment, segment.data, segment.mocks, own, tracked, from, to),
      segment: segment.id,
      from,
      to,
    };
  });
  const first = captures[0]!;
  return {
    capture: first,
    segments: captures,
    timeline: {
      ...timelineFor(first.url, first.viewport, first.scale),
      segments: segments.map((segment, i) => ({
        id: segment.id,
        from: ranges[i]!.from,
        to: ranges[i]!.to,
        url: captures[i]!.url,
        adapter: segment.source.adapter,
        ...(segment.source.app ? { app: segment.source.app } : {}),
        viewport: captures[i]!.viewport,
        scale: captures[i]!.scale,
        ...(segment.window ? { window: segment.window } : {}),
        ...(segment.appName ? { appName: segment.appName } : {}),
        ...(segment.menus ? { menus: segment.menus } : {}),
        ...(segment.address ? { address: segment.address } : {}),
        ...(segment.dock ? { dock: segment.dock } : {}),
        enter: i === 0 ? "cut" : segment.enter,
      })),
    },
    warnings,
  };
};

/** A highlight is on screen at least this long, or it reads as a flash. */
const MARK_MIN_SEC = 0.7;

/** Marks whose object was on the captured screen too briefly, or never, while the mark was due. */
export const markWarnings = (
  marks: readonly { from: number; to: number; focus: string }[],
  tracks: Readonly<Record<string, readonly { from: number; box: readonly number[] | null }[]>> | undefined,
  fps: number,
): string[] =>
  marks.flatMap((mark) => {
    const runs = tracks?.[mark.focus] ?? [];
    const seen = runs.reduce((sum, run, i) => {
      if (!run.box) return sum;
      return sum + Math.max(0, Math.min(runs[i + 1]?.from ?? mark.to, mark.to) - Math.max(run.from, mark.from));
    }, 0);
    return seen / fps < MARK_MIN_SEC
      ? [
          `mark at ${(mark.from / fps).toFixed(1)} s (${mark.focus}): its object shows for ${(seen / fps).toFixed(1)} s; move it with \`offset\` or pick another target`,
        ]
      : [];
  });
