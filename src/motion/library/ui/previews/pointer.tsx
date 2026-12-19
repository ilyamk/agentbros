import React from "react";
import { useCurrentFrame } from "remotion";

/** A preview pointer for the replica demos: eased moves between the centres of the targets a script clicks. */

export type PointerKey = { at: number; target: string };
type Boxes = (frame: number, target: string) => [number, number, number, number] | undefined;

const centre = (boxes: Boxes, frame: number, target: string) => {
  const b = boxes(frame, target);
  return b ? { x: b[0] + Math.min(b[2] / 2, 60), y: b[1] + b[3] / 2 } : { x: 0, y: 0 };
};

export const pointerAt = (frame: number, keys: PointerKey[], boxes: Boxes) => {
  let pos = centre(boxes, 0, keys[0]!.target);
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i]!;
    const start = k.at - 22;
    if (frame < start) break;
    const from = centre(boxes, keys[i - 1]!.at, keys[i - 1]!.target);
    const to = centre(boxes, k.at - 1, k.target);
    const t = Math.min(1, (frame - start) / 20);
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    pos = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e };
  }
  const click = keys.some((k) => k.at > 0 && frame >= k.at && frame < k.at + 5);
  return { ...pos, click };
};

export const PreviewPointer: React.FC<{ at: (frame: number) => { x: number; y: number; click: boolean } }> = ({
  at,
}) => {
  const frame = useCurrentFrame();
  const { x, y, click } = at(frame);
  return (
    <svg
      width={26}
      height={36}
      viewBox="0 0 26 36"
      style={{
        position: "absolute",
        left: x - 3,
        top: y - 2,
        transform: `scale(${click ? 0.88 : 1})`,
        transformOrigin: "3px 2px",
      }}
    >
      <path
        d="M3 2 L3 27 L9.2 21.4 L13.4 31.2 L17.6 29.4 L13.5 19.8 L21.8 19.8 Z"
        fill="#000"
        stroke="#fff"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
};
