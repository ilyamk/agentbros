# Template: a new Reel FX block

Use this only when no library block serves the beat (`pnpm library:list --query "<verb>"` first). Follow [the library rules](../../../../../src/motion/library/AGENTS.md): deterministic, frame-driven, defaults that preview well, `cues`, `inspiredBy`, a preview sheet. Reel FX blocks live in `src/motion/library/effects/` (or `camera/`, `ui/` by what they are) and add the planned `overlay` metadata (Reel FX P0.2) so the timeline can place them over footage.

Replace `sticker-pop` / `StickerPop` with the block's id and name. The example is an accent that pops in on a word, holds and exits.

## 1. Pure plan: `src/motion/library/effects/sticker-pop-plan.ts`

Numbers only, no React, so node tests can import it.

```ts
import { z } from "zod";

export const stickerPopSchema = z.object({
  text: z.string().default("NO WAY"),
  /** Frame of the hit, relative to the block start: the compiler aligns this to the anchor word. */
  hitFrame: z.number().int().min(0).default(6),
  holdFrames: z.number().int().min(6).default(36),
  scale: z.number().min(0.5).max(1.6).default(1),
  /** Pixel anchor written by the fx compiler from the subject track; centre of the frame by default. */
  anchorX: z.number().default(540),
  anchorY: z.number().default(760),
  ground: z.enum(["transparent", "solid"]).default("transparent"),
});
export type StickerPopProps = z.infer<typeof stickerPopSchema>;
export const stickerPopDefaults: StickerPopProps = stickerPopSchema.parse({});

export const stickerPopDuration = (p: StickerPopProps) => p.hitFrame + p.holdFrames + 8;

/** Pure function of the frame: scale and opacity of the sticker. */
export function stickerPopAt(frame: number, p: StickerPopProps): { scale: number; opacity: number } {
  const exitStart = p.hitFrame + p.holdFrames;
  if (frame < 0 || frame >= stickerPopDuration(p)) return { scale: 0, opacity: 0 };
  if (frame < p.hitFrame) {
    const t = frame / Math.max(1, p.hitFrame);
    return { scale: p.scale * (0.4 + 0.75 * t), opacity: t };
  }
  if (frame < exitStart) {
    const settle = Math.min(1, (frame - p.hitFrame) / 4);
    return { scale: p.scale * (1.15 - 0.15 * settle), opacity: 1 };
  }
  const t = (frame - exitStart) / 8;
  return { scale: p.scale * (1 - 0.3 * t), opacity: 1 - t };
}
```

## 2. Component: `src/motion/library/effects/StickerPop.tsx`

```tsx
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { stickerPopAt, type StickerPopProps } from "./sticker-pop-plan";

export { stickerPopSchema } from "./sticker-pop-plan";

export const StickerPop: React.FC<StickerPopProps> = (p) => {
  const frame = useCurrentFrame();
  const { scale, opacity } = stickerPopAt(frame, p);
  return (
    <AbsoluteFill style={{ background: p.ground === "solid" ? "#111" : "transparent" }}>
      <div
        style={{
          position: "absolute",
          left: p.anchorX,
          top: p.anchorY,
          transform: `translate(-50%, -50%) scale(${scale})`,
          opacity,
        }}
      >
        {/* Fit text with the src/motion fitting helpers, not a fixed font size. */}
        {p.text}
      </div>
    </AbsoluteFill>
  );
};
```

No CSS animations, transitions, timers or `Date.now`; randomness only through `random(seed)` with the overlay id as seed.

## 3. Catalogue entry in `src/motion/library/effects/index.ts`

```ts
defineItem({
  id: "sticker-pop",
  category: "effects",
  title: "Sticker pop",
  description: "A short word sticker pops in on a spoken reaction, settles and shrinks out. For a reaction beat beside the face, never on it.",
  tags: ["sticker", "pop", "reaction", "reel", "accent"],
  component: StickerPop,
  schema: stickerPopSchema,
  defaultProps: stickerPopDefaults,
  durationInFrames: stickerPopDuration(stickerPopDefaults),
  durationForProps: stickerPopDuration,
  formats: ["vertical"],
  inspiredBy: ["claude-reel-effects (idea only, PolyForm Shield upstream: no code)"],
  importPath: `${BASE}/StickerPop`,
  cues: (p) => [
    { frame: p.hitFrame, kind: "hit", sfx: "pop", weight: "hero", label: p.text },
    { frame: p.hitFrame + p.holdFrames, kind: "exit", sfx: "none", weight: "support" },
  ],
  // Planned (Reel FX P0.2): lets the timeline place the block over footage.
  overlay: {
    layers: ["above-captions", "below-captions"],
    class: "accent",
    needsSubject: false,
    anchorProps: { x: "anchorX", y: "anchorY" },
    yieldCaptions: "below-card",
    box: { width: 420, height: 180 }, // for FX_OVER_FACE and the UI-zone sensors
  },
}),
```

A UI block that depicts a platform adds `ui: "dated-replica"` and takes `referenceDate` and `referencePath` props ([real UI](../../../../../docs/real-ui.md)). A camera block sets `layers: ["camera"]`, `class: "camera"` and exports a pure `cameraAt(frame, props)` instead of drawing.

## 4. Test: `tests/sticker-pop-plan.test.ts`

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { stickerPopAt, stickerPopDefaults, stickerPopDuration } from "../src/motion/library/effects/sticker-pop-plan";

test("sticker-pop is invisible outside its span and fully shown at the hit", () => {
  const p = stickerPopDefaults;
  assert.equal(stickerPopAt(-1, p).opacity, 0);
  assert.equal(stickerPopAt(stickerPopDuration(p), p).opacity, 0);
  assert.equal(stickerPopAt(p.hitFrame, p).opacity, 1);
});

test("sticker-pop is a pure function of the frame", () => {
  const p = stickerPopDefaults;
  for (let f = 0; f < stickerPopDuration(p); f++) assert.deepEqual(stickerPopAt(f, p), stickerPopAt(f, p));
});
```

## 5. Finish

Run `pnpm library:catalogue`, `pnpm library:preview --id sticker-pop` and open the sheet; add `credits/sticker-pop.json` with `inspiredBy` and run `pnpm credits:write-doc`; add the block to the [grammar](../grammar.md) data in `src/lib/fx/grammar.ts` (planned) and to the playbooks it serves.
