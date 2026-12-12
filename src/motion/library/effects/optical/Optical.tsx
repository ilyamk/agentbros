import React, { useLayoutEffect, useRef, useState } from "react";
import { continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";
import { primaryFont } from "../../../../lib/fonts";
import { useFontReady } from "../../three/shared";
import { PlateLayer } from "../../three/PlateLayer";
import type { Plate } from "../../three/plate-plan";
import { makePass } from "./pass";
import { computeSeeds } from "./seeds";
import { useAudioCurve } from "../../../sync/curves";
import { frames, lightAt, motionAt, opticalPhase, type OpticalProps } from "./plan";
import { Vessel } from "./Vessel";
export { opticalSchema } from "./plan";

type Shot = { p: OpticalProps; t: number };
const Field: React.FC<Shot & { points?: Uint32Array }> = ({ p, t, points }) => {
  const { width, height } = useVideoConfig(),
    canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<ReturnType<typeof makePass> | null>(null);
  const ratio = p.quality === "draft" ? 0.5 : 1;
  useLayoutEffect(() => {
    const pass = makePass(canvas.current!, p, primaryFont, points);
    engine.current = pass;
    return () => {
      pass.dispose();
      engine.current = null;
    };
  }, [width, height, p.kind, p.quality, p.label, p.seed, points]);
  useLayoutEffect(() => {
    engine.current?.draw(t, p);
  });
  return (
    <canvas
      ref={canvas}
      width={Math.ceil(width * ratio)}
      height={Math.ceil(height * ratio)}
      style={{ width, height, display: "block" }}
    />
  );
};
const Foil: React.FC<Shot> = (props) => {
  const ready = useFontReady('700 240px "' + primaryFont + '"');
  return ready ? <Field {...props} /> : null;
};
const Compute: React.FC<Shot> = (props) => {
  const pending = useRef<number | null>(null);
  const [buffer, set] = useState<Uint32Array | null | undefined>();
  useLayoutEffect(() => {
    const handle = delayRender("Particle buffer");
    pending.current = handle;
    let live = true;
    computeSeeds(props.p.seed)
      .catch(() => null)
      .then((data) => {
        if (live) set(data);
      });
    return () => {
      live = false;
      if (pending.current === handle) {
        pending.current = null;
        continueRender(handle);
      }
    };
  }, [props.p.seed]);
  useLayoutEffect(() => {
    if (buffer !== undefined && pending.current !== null) {
      const handle = pending.current;
      pending.current = null;
      continueRender(handle);
    }
  }, [buffer]);
  return buffer === undefined ? null : <Field {...props} points={buffer ?? undefined} />;
};
export const Optical: React.FC<OpticalProps & { lengthFrames?: number; plate?: Plate; kick?: number[] }> = ({
  lengthFrames = frames,
  plate,
  kick,
  ...options
}) => {
  const frame = useCurrentFrame();
  const { sample, movingFrames } = motionAt(frame, lengthFrames, options.holdFrames);
  const t = opticalPhase(sample, movingFrames, options.cycles);
  const beat = useAudioCurve(null, "kick", { smooth: 1, offsetFrames: sample - frame });
  const p = lightAt(options, t, kick ? (kick[sample] ?? 0) : beat);
  if (plate) return <PlateLayer plate={plate} background={p.ground} />;
  if (p.kind === "glass") return <Vessel options={p} t={t} />;
  if (p.kind === "type") return <Foil p={p} t={t} />;
  if (p.kind === "particles" && p.backend === "webgpu") return <Compute key={p.seed} p={p} t={t} />;
  return <Field p={p} t={t} />;
};
