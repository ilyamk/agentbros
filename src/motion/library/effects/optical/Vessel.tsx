import { Environment } from "@react-three/drei";
import { ThreeCanvas } from "@remotion/three";
import React, { useMemo } from "react";
import { staticFile, useVideoConfig } from "remotion";
import { TorusGeometry } from "three";
import { StudioEnvironment } from "../../three/shared";
import { HDRIS } from "../../three/studio-hdri";
import type { OpticalProps } from "./plan";

function ribbedLoop(quality: OpticalProps["quality"], seed: number) {
  const g = new TorusGeometry(1, 0.33, quality === "master" ? 80 : 40, quality === "master" ? 512 : 256);
  const pos = g.attributes.position!,
    uv = g.attributes.uv!;
  for (let i = 0; i < pos.count; i++) {
    const a = uv.getX(i) * 2 * Math.PI,
      b = uv.getY(i) * 2 * Math.PI;
    const theta = a * 3 + seed * 0.31;
    const r = 0.31 + 0.083 * Math.sin(theta) + 0.016 * Math.cos(a * 48 + b * 2);
    const d = 0.95 + r * Math.cos(b) + 0.125 * Math.cos(theta);
    pos.setXYZ(i, d * Math.cos(a), d * Math.sin(a), 0.36 * Math.sin(theta) + r * Math.sin(b));
  }
  g.computeVertexNormals();
  return g;
}

export const Vessel: React.FC<{ options: OpticalProps; t: number }> = ({ options: p, t }) => {
  const { width, height } = useVideoConfig();
  const shape = useMemo(() => ribbedLoop(p.quality, p.seed), [p.quality, p.seed]);
  const scale = Math.min(1, width / height) * p.scale;
  return (
    <ThreeCanvas
      width={width}
      height={height}
      camera={{ position: [0, 0, 5.6], fov: 36 }}
      gl={{ antialias: true, alpha: false }}
    >
      <color attach="background" args={[p.ground]} />
      {p.hdri ? (
        <Environment files={staticFile(HDRIS[p.hdri])} environmentIntensity={1.25} />
      ) : (
        <StudioEnvironment intensity={1.1 + p.energy} warmth={p.accent} />
      )}
      <directionalLight position={[3 * Math.cos(t), 4, 2]} intensity={1 + p.energy} color={p.accent} />
      <pointLight position={[-2, 2 * Math.sin(t), -1]} intensity={16} color={p.body} />
      <group
        position={[(p.focus * width) / height, 0, 0]}
        rotation={[0.24 + 0.48 * Math.sin(t), 0.49 * Math.cos(t), t]}
        scale={scale}
      >
        <mesh geometry={shape}>
          <meshPhysicalMaterial
            color={p.body}
            metalness={0.12}
            roughness={0.105}
            transmission={0.84}
            thickness={0.88}
            ior={1.53}
            dispersion={0.39}
            iridescence={0.48}
            clearcoat={1}
            clearcoatRoughness={0.074}
          />
        </mesh>
        <mesh rotation={[0.32, -0.14, 0]}>
          <torusGeometry args={[0.66, 0.024, 18, 180]} />
          <meshStandardMaterial metalness={0.86} roughness={0.23} color={p.accent} />
        </mesh>
      </group>
    </ThreeCanvas>
  );
};
