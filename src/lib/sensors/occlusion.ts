import type { Occurrence } from "./findings";
import type { MeasuredDarkBlock, MeasuredOcclusion, Rect } from "./page-measure";

// Occlusion: text with an opaque box over it, and a near-black box with nothing in it. Both reached a user on a
// real product film through three critic rounds while textOverlap read 0, since neither is text over text.

const quote = (text: string) => `"${text.length > 48 ? `${text.slice(0, 45)}...` : text}"`;
const box = ({ x, y, width, height }: Rect) =>
  `x=${Math.round(x)} y=${Math.round(y)} w=${Math.round(width)} h=${Math.round(height)}`;
/** A share of the stage's long side per frame: an occluder this fast is a wipe passing over, not a layout. */
const TRANSIT_STAGE_SHARE_PER_FRAME = 0.01;
/** A dark block has to sit in the same place on this many checked frames: a wipe panel or a ground swap moves on. */
const STRAY_MIN_FRAMES = 2;
const GRID_PX = 4;

export type OcclusionRecord = { frame: number; occlusion: MeasuredOcclusion };

export function occlusionOccurrences(records: OcclusionRecord[], stage: { width: number; height: number }) {
  const limit = Math.max(stage.width, stage.height) * TRANSIT_STAGE_SHARE_PER_FRAME;
  const key = ({ occlusion }: OcclusionRecord) => `${occlusion.text}\0${occlusion.occluder.label}`;
  const byKey = new Map<string, OcclusionRecord[]>();
  for (const record of records) byKey.set(key(record), [...(byKey.get(key(record)) ?? []), record]);
  const occurrences: Occurrence[] = [];
  for (const group of byKey.values()) {
    const sorted = [...group].sort((a, b) => a.frame - b.frame);
    for (const [index, record] of sorted.entries()) {
      const here = record.occlusion.occluder.rect;
      // The same box crossing the text at speed between neighbouring checked frames is a transition.
      const passing = [sorted[index - 1], sorted[index + 1]].some((neighbour) => {
        if (!neighbour) return false;
        const there = neighbour.occlusion.occluder.rect;
        return Math.hypot(there.x - here.x, there.y - here.y) / Math.abs(neighbour.frame - record.frame) > limit;
      });
      if (passing) continue;
      const { occlusion } = record;
      occurrences.push({
        code: "TEXT_OCCLUDED",
        frame: record.frame,
        key: key(record),
        text: [occlusion.text],
        elements: [...occlusion.names, ...occlusion.occluder.names],
        message: `Text ${quote(occlusion.text)} (${box(occlusion.textRect)}) is ${Math.round(occlusion.share * 100)}% covered by an opaque <${occlusion.occluder.label}> at ${box(occlusion.occluder.rect)}.`,
        fix: `Move the <${occlusion.occluder.label}> off the text, or the text out from under it, or put the text above it in the stacking order. If the cover is the idea (a card sliding over a label to hide it), add {"code":"TEXT_OCCLUDED","text":${JSON.stringify(occlusion.text.slice(0, 24))},"reason":"..."} to --allow.`,
      });
    }
  }
  return occurrences;
}

export type DarkBlockRecord = { frame: number; block: MeasuredDarkBlock };

const blockKey = ({ label, rect }: MeasuredDarkBlock) =>
  [label, rect.x, rect.y, rect.width, rect.height]
    .map((value) => (typeof value === "number" ? Math.round(value / GRID_PX) : value))
    .join("\0");

/** A near-black box that stays put, empty, on two checked frames or more, and is never a backdrop to anything. */
export function strayBlockOccurrences(records: DarkBlockRecord[]): Occurrence[] {
  const byKey = new Map<string, DarkBlockRecord[]>();
  for (const record of records)
    byKey.set(blockKey(record.block), [...(byKey.get(blockKey(record.block)) ?? []), record]);
  const occurrences: Occurrence[] = [];
  for (const [key, group] of byKey) {
    if (group.some((record) => !record.block.empty)) continue;
    const frames = new Set(group.map((record) => record.frame));
    if (frames.size < STRAY_MIN_FRAMES) continue;
    for (const { frame, block } of group)
      occurrences.push({
        code: "STRAY_BLOCK",
        frame,
        key,
        elements: block.names,
        message: `A solid near-black <${block.label}> (${block.colour}) sits at ${box(block.rect)} with no text, picture or layer in it or over it, on ${frames.size} checked frames.`,
        fix: `Remove the <${block.label}>, or give it the content it was meant to frame. A placeholder, a debug box or a mask left visible reads as a mistake. If it is deliberate (a redaction bar), add {"code":"STRAY_BLOCK","element":"<its id>","reason":"..."} to --allow.`,
      });
  }
  return occurrences;
}
