/**
 * Face and person detection over a video, shared by `reframe:track` and `subject:track`: OpenCV YuNet + HOG through the
 * multicam Python worker, or Apple Vision on macOS. Both return normalised boxes on the video's decoded frame numbers.
 */
import path from "node:path";
import { z } from "zod";
import { appleVideoDetections } from "../apple/detections";
import { emitProgress } from "../cli";
import { pythonRequirementsHash } from "../python";
import { ensureModel, YUNET } from "./models";
import type { Detections } from "./reframe";
import { runMulticamWorker } from "./worker";

export const DetectionsSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  fps: z.number().positive(),
  frameCount: z.number().int().positive(),
  samples: z.array(
    z.object({
      frame: z.number().int().nonnegative(),
      faces: z.array(z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number(), score: z.number() })),
      people: z.array(z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number(), score: z.number() })),
    }),
  ),
});

/** `opencv` is YuNet faces + HOG people (every OS); `vision` is Apple Vision (macOS, constant frame rate only). */
export type DetectorEngine = "opencv" | "vision";

/** What produced a set of detections, as `CropPathSchema.detector` records it. */
export function detectorLabels(engine: DetectorEngine): { face: string; person: string } {
  return engine === "vision"
    ? { face: "Apple Vision face rectangles", person: "Apple Vision human rectangles" }
    : {
        face: `${YUNET.name} (opencv_zoo, MIT) via OpenCV (uv.lock ${pythonRequirementsHash()})`,
        person: "OpenCV HOG people detector",
      };
}

export async function detectFaces(
  file: string,
  options: { engine: DetectorEngine; sampleFps: number },
): Promise<{ detections: Detections; engine: DetectorEngine; detector: { face: string; person: string } }> {
  let detections: Detections;
  if (options.engine === "vision") {
    emitProgress(`Detecting faces and people with Apple Vision at ${options.sampleFps} samples per second`);
    detections = DetectionsSchema.parse(await appleVideoDetections(file, options.sampleFps));
  } else {
    const model = await ensureModel(YUNET, "reframe", ".onnx");
    emitProgress(`Detecting faces and people at ${options.sampleFps} samples per second`);
    detections = DetectionsSchema.parse(
      runMulticamWorker("detect", {
        media: path.resolve(file),
        model,
        sampleFps: options.sampleFps,
        maxWidth: 640,
        faceScore: 0.6,
        personScore: 0.5,
      }),
    );
  }
  return { detections, engine: options.engine, detector: detectorLabels(options.engine) };
}
