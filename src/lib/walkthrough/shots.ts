import { curves } from "../../motion/timing";
import type { WalkthroughShotCrop, WalkthroughShots } from "../../types/walkthrough-shots";
import { segmentAt } from "./segments";
import type { ChapterTimeline, TakeWord, TimelineSegment } from "./time";
import { normaliseWord } from "./words";

/**
 * The framing of a short vertical film, pure: shots.json plus one locale's timeline and capture become the moves of the
 * card's crop on frames. The composition (WalkthroughShort) plays them, `walkthrough:shots` drafts and checks them and
 * `walkthrough:render` checks them again, so all three agree. Every length is in seconds, so 30 and 60 fps look alike.
 */

/** The card on the 1080x1920 frame, clear of the platforms' buttons (about 220 px at the top, 370 at the bottom). */
export const SHORT_CARD = { x: 40, w: 1000, bar: 46, maxContent: 1010, bottom: 1384, top: 328 } as const;

/** A shot tied to nothing but its beat starts this long before it, so the crop is moving as the phrase begins. */
const BEAT_LEAD_SEC = 0.2;
const MOVE_SEC = 0.75;
/** A held crop keeps easing in by this share over this long, so the screen is never a still picture. */
const CREEP = { share: 0.03, sec: 5 };

export type ShortSegment = Pick<TimelineSegment, "id" | "from" | "to" | "viewport"> &
  Partial<Pick<TimelineSegment, "capture" | "window" | "appName" | "address">>;

type ShotTimeline = Pick<ChapterTimeline, "fps" | "durationInFrames" | "viewport"> & {
  beats: readonly Pick<ChapterTimeline["beats"][number], "id" | "from" | "to">[];
  segments?: readonly ShortSegment[];
  capture?: string;
};
type ShotEvent = { frame: number; action: string; box?: readonly number[] };

/** One move of the crop: from frame `at` for `length` frames, to this crop. `still`: the opening, which never creeps. */
export type ShotKey = { at: number; length: number; x: number; y: number; w: number; still?: boolean };

/** The chapter's apps in order; a chapter of one app is one segment from start to end. */
export const shortSegments = (timeline: ShotTimeline): readonly ShortSegment[] =>
  timeline.segments?.length
    ? timeline.segments
    : [
        {
          id: "all",
          from: 0,
          to: timeline.durationInFrames,
          viewport: timeline.viewport,
          ...(timeline.capture ? { capture: timeline.capture } : {}),
        },
      ];

const eventsOf = (events: readonly ShotEvent[], beat: { from: number; to: number }) =>
  events.filter((e) => e.action !== "char" && e.frame >= beat.from && e.frame < beat.to);

/** How tall the picture is on the card for a crop this wide, in output pixels. */
export const cardContent = (w: number, viewportHeight: number) =>
  Math.min(SHORT_CARD.maxContent, (viewportHeight * SHORT_CARD.w) / w);

/** The room between the header and the opening window, in output pixels: the headline is set to fill it. */
export const headlineRoom = (w: number, viewportHeight: number, bar: number) =>
  SHORT_CARD.bottom - SHORT_CARD.top - cardContent(w, viewportHeight) - bar - 24;
/** Under this a headline no longer reads: the opening window is too tall for the layout (a phone capture). */
const HEADLINE_MIN = 100;

/** The frame a shot starts on, before it is held inside its segment; a string says why it has none. */
const startOf = (
  shot: WalkthroughShotCrop,
  beat: { from: number; to: number },
  events: readonly ShotEvent[],
  fps: number,
): number | string => {
  if (shot.part !== undefined) return beat.from + shot.part * (beat.to - beat.from);
  if (shot.click === undefined && shot.event === undefined) return beat.from - BEAT_LEAD_SEC * fps;
  const inside = eventsOf(events, beat).filter((e) => shot.click === undefined || e.action === "click");
  const found = inside[(shot.click ?? shot.event)!];
  if (!found)
    return shot.click === undefined
      ? `no event ${shot.event}: the beat has ${inside.length}, counted from 0`
      : `no click ${shot.click}: the beat has ${inside.length}, counted from 0`;
  return found.frame - (shot.lead ?? 0) * fps;
};

/**
 * Puts the framing on one locale's frames: the moves of each segment in order, and everything that is wrong with it
 * (`problems`, empty when it can be rendered). A crop that only hangs below the window is moved up, not refused:
 * its height comes from the card, not from the file.
 */
export const resolveShots = (
  shots: readonly WalkthroughShotCrop[],
  timeline: ShotTimeline,
  events: readonly ShotEvent[],
): { keys: ShotKey[][]; problems: string[] } => {
  const { fps } = timeline;
  const segments = shortSegments(timeline);
  const keys: ShotKey[][] = segments.map(() => []);
  const problems: string[] = [];
  shots.forEach((shot, i) => {
    const where = `shot ${i + 1} (beat ${shot.beat})`;
    const beat = timeline.beats.find((b) => b.id === shot.beat);
    if (!beat) {
      problems.push(`${where}: the chapter has no such beat`);
      return;
    }
    const at = startOf(shot, beat, events, fps);
    if (typeof at === "string") {
      problems.push(`${where}: ${at}`);
      return;
    }
    const { segment, index } = segmentAt(segments, beat.from);
    const [vw, vh] = segment.viewport;
    if (shot.x + shot.w > vw + 1 || shot.y >= vh)
      problems.push(`${where}: the crop leaves the ${vw}x${vh} window of ${segment.id}`);
    if (index === 0 && !keys[0]!.length && headlineRoom(shot.w, vh, SHORT_CARD.bar) < HEADLINE_MIN)
      problems.push(`${where}: the opening window leaves no room for the headline; open on a wider crop or window`);
    // A segment starts on its first beat: a move that would begin before it begins with it.
    const start = Math.max(segment.from, Math.round(at));
    if (start >= segment.to) problems.push(`${where}: starts after ${segment.id} has left the screen`);
    const own = keys[index]!;
    if (own.length && start < own.at(-1)!.at)
      problems.push(`${where}: starts on frame ${start}, before the shot above it (${own.at(-1)!.at})`);
    own.push({
      at: start,
      length: Math.max(1, Math.round((shot.sec ?? MOVE_SEC) * fps)),
      x: shot.x,
      y: shot.y,
      w: shot.w,
      ...(index === 0 && !own.length ? { still: true } : {}),
    });
  });
  segments.forEach((segment, i) => {
    // The film opens on the whole window under the headline, then moves in: the first segment needs both.
    const want = i === 0 ? 2 : 1;
    if (keys[i]!.length < want)
      problems.push(
        i === 0
          ? `segment ${segment.id}: needs two shots, the opening window and the first move into it (it has ${keys[i]!.length})`
          : `segment ${segment.id}: has no shot`,
      );
  });
  return { keys, problems };
};

/** Where the end card comes in: over the last beat, which is spoken on it, and never before that beat. */
export const endCardFrom = (timeline: Pick<ShotTimeline, "beats" | "fps">, outroSec: number): number => {
  const end = timeline.beats.at(-1)!;
  return Math.max(end.from, end.to - Math.round(outroSec * timeline.fps));
};

/** What the end card would hide: a click, or a move of the crop that starts after the card is there. */
export const hiddenByEndCard = (
  keys: readonly (readonly ShotKey[])[],
  timeline: Pick<ShotTimeline, "beats" | "fps">,
  events: readonly ShotEvent[],
  outroSec: number,
): string[] => {
  const from = endCardFrom(timeline, outroSec);
  const sec = (frame: number) => `${(frame / timeline.fps).toFixed(1)} s`;
  return [
    ...events.filter((e) => e.action === "click" && e.frame >= from).map((e) => `the click at ${sec(e.frame)}`),
    ...keys.flat().filter((k) => k.at > from).map((k) => `the shot that starts at ${sec(k.at)}`), // prettier-ignore
  ];
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The crop on a frame of one segment, held inside its window; each move starts from wherever the last one is. */
export const regionAt = (frame: number, keys: readonly ShotKey[], viewport: readonly [number, number], fps: number) => {
  const [vw, vh] = viewport;
  let { x, y, w } = keys[0]!;
  for (const key of keys.slice(1)) {
    if (frame < key.at) break;
    const t = curves.drift(clamp01((frame - key.at) / key.length));
    x = mix(x, key.x, t);
    y = mix(y, key.y, t);
    w = Math.exp(mix(Math.log(w), Math.log(key.w), t));
  }
  const last = keys.filter((k) => frame >= k.at + k.length).at(-1);
  if (last && !last.still) {
    const next = keys.find((k) => k.at > last.at);
    const held = Math.min(frame, next?.at ?? frame) - last.at - last.length;
    const back = next && frame > next.at ? 1 - curves.drift(clamp01((frame - next.at) / next.length)) : 1;
    const eased = w * CREEP.share * clamp01(held / (CREEP.sec * fps)) * back;
    x += eased / 2;
    y += (eased / 2) * (cardContent(w, vh) / SHORT_CARD.w);
    w -= eased;
  }
  const content = cardContent(w, vh);
  const h = (content * w) / SHORT_CARD.w;
  return { x: Math.min(Math.max(0, x), vw - w), y: Math.min(Math.max(0, y), vh - h), w, h, content };
};

/**
 * A first framing from what the capture recorded: the whole window and a move to the first thing used, then each beat
 * on what it acts on, and the whole window where a beat only explains and at the end. A person corrects and approves it.
 */
export const draftShots = (timeline: ShotTimeline, events: readonly ShotEvent[]): WalkthroughShots => {
  const { fps, beats } = timeline;
  const segments = shortSegments(timeline);
  /** The pointer finds the crop already there; two moves are never closer than a move's length. */
  const lead = 0.65;
  const shots: WalkthroughShotCrop[] = [];
  beats.forEach((beat, i) => {
    const [vw, vh] = segmentAt(segments, beat.from).segment.viewport;
    const close = ([bx = 0, by = 0, bw = 0, bh = 0]: readonly number[]) => {
      const w = Math.min(vw, Math.max(480, bw * 1.6));
      const h = (cardContent(w, vh) * w) / SHORT_CARD.w;
      return {
        x: Math.floor(Math.min(Math.max(0, bx + bw / 2 - w / 2), vw - w)),
        y: Math.floor(Math.min(Math.max(0, by + bh / 2 - h / 2), vh - h)),
        w: Math.round(w),
      };
    };
    const wide = { x: 0, y: 0, w: vw };
    const spots = eventsOf(events, beat).flatMap((e, event) =>
      e.box ? [{ event, frame: e.frame, crop: close(e.box) }] : [],
    );
    const length = beat.to - beat.from;
    let at = beat.from - BEAT_LEAD_SEC * fps;
    if (i === 0) {
      const part = 0.45;
      at = beat.from + part * length;
      const first = spots.shift()?.crop ?? close([vw * 0.2, vh * 0.2, vw * 0.4, vh * 0.3]);
      shots.push({ beat: beat.id, ...wide }, { beat: beat.id, part, ...first });
    } else if (i === beats.length - 1 || !spots.length) shots.push({ beat: beat.id, ...wide });
    else shots.push({ beat: beat.id, ...spots.shift()!.crop });
    for (const { event, frame, crop } of spots) {
      const last = shots.at(-1)!;
      const begins = frame - lead * fps;
      if (begins < at + MOVE_SEC * fps || begins > beat.to - fps) continue;
      const far =
        Math.abs(crop.x - last.x) > last.w * 0.25 ||
        Math.abs(crop.y - last.y) > last.w * 0.25 ||
        Math.abs(crop.w - last.w) > last.w * 0.3;
      if (!far) continue;
      shots.push({ beat: beat.id, event, lead, ...crop });
      at = begins;
    }
  });
  return { version: 1, approved: false, shots };
};

/**
 * When each written word of a beat is spoken, in seconds from the beat's start. The voice may split or join words
 * differently from the script, so both are matched by their letters; a dash or other mark is not spoken and takes the
 * next word's time. Words the take ran out for are undefined.
 */
export const wordStarts = (written: readonly string[], spoken: readonly TakeWord[]): (number | undefined)[] => {
  const heard = spoken.filter((word) => normaliseWord(word.text));
  let i = 0;
  return written.map((word) => {
    const want = normaliseWord(word);
    const start = heard[i]?.start;
    for (let got = ""; want && i < heard.length && got.length < want.length; i++) got += normaliseWord(heard[i]!.text);
    return start;
  });
};
