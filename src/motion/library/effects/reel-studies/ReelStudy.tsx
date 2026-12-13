import React, { useLayoutEffect, useRef } from "react";
import {
  AbsoluteFill,
  Img,
  cancelRender,
  continueRender,
  delayRender,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { profiles, sourceFrame, imageAt, studySchema, type Study, type StudyProps } from "./plan";
import {
  Stage,
  H,
  W,
  cover,
  fullFrame,
  pictureSize,
  product,
  surface,
  studioBackdrop,
  type Picture,
  type Draw,
} from "./stage";
import { depth } from "./depth";
import { interfaces } from "./interface";
import { transitions } from "./transitions";
import { print } from "./print";
import { craft } from "./craft";
import { drawGuide } from "./guide";
export { studySchema, studyDefaults } from "./plan";

const treatments: Record<Study, Draw> = { ...depth, ...interfaces, ...transitions, ...print, ...craft };

function masked(plate: Picture, matte: Picture) {
  const { width, height } = pictureSize(plate);
  const ctx = surface(width, height);
  ctx.drawImage(plate, 0, 0);
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(matte, 0, 0, width, height);
  return ctx.canvas;
}

export const ReelStudy: React.FC<StudyProps & { sourceOffset?: number }> = ({ sourceOffset = 0, ...input }) => {
  const p = studySchema.parse(input);
  return (
    <ShotCanvas
      p={p}
      sourceOffset={sourceOffset}
      title={profiles[p.mode].title}
      offsets={p.mode === "clone-row" && p.matte ? [-8, -4, 0, 4, 8] : []}
      draw={(stage) => {
        treatments[p.mode](stage);
        drawGuide(stage, p.mode);
      }}
    />
  );
};

export const ShotCanvas: React.FC<{
  p: Stage["p"];
  title: string;
  offsets: number[];
  sourceOffset?: number;
  draw: Draw;
  depth?: string;
  prepare?: () => Promise<unknown>;
}> = ({ p, title, offsets, sourceOffset = 0, draw, prepare, depth: depthPath }) => {
  const frame = useCurrentFrame(),
    { width, height, fps } = useVideoConfig();
  const canvas = useRef<HTMLCanvasElement>(null);
  const inputs = useRef<HTMLDivElement>(null);
  const source = sourceFrame(p, frame + sourceOffset, fps);
  const at = (file: string) => imageAt(file, source);
  const paths = [p.plate, p.matte, p.clean, p.next, ...p.images].map(at);

  for (const offset of offsets) {
    const f = sourceFrame(p, frame + sourceOffset + offset, fps);
    paths.push(imageAt(p.plate, f), imageAt(p.matte, f));
  }
  if (depthPath) paths.push(at(depthPath));
  const files = [...new Set(paths.filter(Boolean))];
  useLayoutEffect(() => {
    const node = canvas.current!,
      images = Array.from(inputs.current!.querySelectorAll("img"));
    const ticket = delayRender("Shot · " + title);
    let active = true;
    let released = false;
    const release = () => {
      if (!released) {
        released = true;
        continueRender(ticket);
      }
    };
    Promise.all([...images.map((img) => img.decode()), ...(prepare ? [prepare()] : [])])
      .then(() => {
        if (!active) return;
        const get = (file: string) => images[files.indexOf(file)]!;
        const demo = p.plate ? null : product(frame / p.lengthFrames);
        const plate = demo?.plate ?? fullFrame(get(paths[0]!));
        const subject = demo?.subject ?? (p.matte ? masked(plate, fullFrame(get(paths[1]!))) : plate);
        const room = p.clean ? fullFrame(get(paths[2]!)) : (demo?.room ?? studioBackdrop().canvas);
        let next: Picture;
        if (p.next) next = fullFrame(get(paths[3]!));
        else {
          const tight = surface();
          tight.translate(W * p.focusX, H * p.focusY);
          tight.scale(1.32, 1.32);
          cover(tight, plate, -W * p.focusX, -H * p.focusY);
          next = tight.canvas;
        }
        const photos = offsets.length
          ? offsets.map((_, i) => {
              const start = 4 + p.images.length + 2 * i;
              return demo
                ? product((frame + offsets[i]!) / p.lengthFrames).subject
                : masked(fullFrame(get(paths[start]!)), fullFrame(get(paths[start + 1]!)));
            })
          : p.images.map((file) => get(at(file)));
        const c = node.getContext("2d")!;
        c.setTransform(width / W, 0, 0, height / H, 0, 0);
        c.save();
        try {
          c.fillStyle = p.ink;
          c.fillRect(0, 0, W, H);
          const stage = new Stage(
            c,
            p,
            frame,
            plate,
            subject,
            room,
            next,
            photos,
            depthPath ? fullFrame(get(at(depthPath))) : undefined,
          );
          draw(stage);
        } finally {
          c.restore();
        }
      })
      .catch((error: Error) => {
        if (active) cancelRender(error);
      })
      .finally(() => {
        release();
      });
    return () => {
      active = false;
      release();
    };
  });
  return (
    <AbsoluteFill>
      <div ref={inputs} style={{ position: "absolute", opacity: 0, width: 1, height: 1, overflow: "hidden" }}>
        {files.map((file) => (
          <Img key={file} src={staticFile(file)} />
        ))}
      </div>
      <canvas ref={canvas} width={width} height={height} />
    </AbsoluteFill>
  );
};
