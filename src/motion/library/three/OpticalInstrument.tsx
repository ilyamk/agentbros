import { PerspectiveCamera } from "@react-three/drei";
import { DepthOfField, EffectComposer, ToneMapping } from "@react-three/postprocessing";
import { ThreeCanvas } from "@remotion/three";
import { ToneMappingMode } from "postprocessing";
import React, { useLayoutEffect, useMemo, useRef } from "react";
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  DataTexture,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Object3D,
  RepeatWrapping,
  RGBAFormat,
} from "three";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { cameraOrientation } from "./shot-plan";
import { StudioEnvironment } from "./shared";
import { OPTIC_FACE, OPTIC_FOV, OPTIC_RADIUS, surfacePose, type SurfaceToObjectProps } from "./surface-to-object-plan";

import study from "./surface-to-object.json";

const quarterTurn = Math.PI / 2;
const radialSegments = 128;
const mountHeight = study.mountHeight;

function brushedSurface() {
  // Horizontal tool marks use the same deterministic microgeometry on every render.
  const size = 256;
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = (x + y * size) * 4;
      const line = ((Math.imul(y, 1103515245) >>> 16) & 63) - 32;
      const variation = Math.sin((x * Math.PI) / 32 + (y % 13)) * 3;
      const value = Math.round(145 + line + variation);
      rgba.set([value, value, value, 255], index);
    }
  }
  const texture = new DataTexture(rgba, size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.generateMipmaps = true;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const ridges = Array.from({ length: 96 }, (_, index) => (index * 2 * Math.PI) / 96);
const indices = Array.from({ length: 60 }, (_, index) => (index * 2 * Math.PI) / 60);

const Instrument: React.FC<Pick<SurfaceToObjectProps, "metalRoughness" | "frostRoughness" | "plasticRoughness">> = ({
  metalRoughness,
  frostRoughness,
  plasticRoughness,
}) => {
  const metal = useMemo(brushedSurface, []);
  const grip = useRef<InstancedMesh>(null);
  const marks = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!grip.current || !marks.current) return;
    const pose = new Object3D();
    const colour = new Color();
    ridges.forEach((angle, index) => {
      pose.position.set(Math.cos(angle) * 0.824, Math.sin(angle) * 0.824, 0.085);
      pose.rotation.z = angle;
      pose.updateMatrix();
      grip.current!.setMatrixAt(index, pose.matrix);
    });
    indices.forEach((angle, index) => {
      const long = index % 5 === 0;
      pose.position.set(Math.cos(angle) * 0.75, Math.sin(angle) * 0.75, 0.7792);
      pose.rotation.z = angle;
      pose.scale.set(long ? 0.085 : 0.033, long ? 0.009 : 0.004, 1);
      pose.updateMatrix();
      marks.current!.setMatrixAt(index, pose.matrix);
      marks.current!.setColorAt(index, colour.set(index === 45 ? "#dd4925" : long ? "#f0d9b4" : "#9c856c"));
    });
    grip.current.instanceMatrix.needsUpdate = true;
    marks.current.instanceMatrix.needsUpdate = true;
    if (marks.current.instanceColor) marks.current.instanceColor.needsUpdate = true;
  }, []);
  useLayoutEffect(() => () => metal.dispose(), [metal]);
  return (
    <group>
      {study.barrel.map(({ radius, z, depth, finish }) => (
        <mesh key={z} position-z={z} rotation-x={quarterTurn}>
          <cylinderGeometry args={[radius, radius, depth, radialSegments, 1, true]} />
          {finish === "plastic" ? (
            <meshStandardMaterial color="#292522" metalness={0.08} roughness={plasticRoughness} />
          ) : (
            <meshPhysicalMaterial
              color={finish === "steel" ? "#a99982" : "#50483f"}
              metalness={0.94}
              roughness={metalRoughness}
              anisotropy={0.62}
              anisotropyRotation={quarterTurn}
              bumpMap={metal}
              bumpScale={0.0028}
            />
          )}
        </mesh>
      ))}
      <instancedMesh ref={grip} args={[undefined, undefined, ridges.length]}>
        <boxGeometry args={[0.022, 0.013, 0.234]} />
        <meshStandardMaterial color="#38312b" roughness={plasticRoughness} metalness={0.29} />
      </instancedMesh>
      {[
        [-0.675, 0.793, 0.018],
        [0.405, 0.817, 0.015],
        [OPTIC_FACE, OPTIC_RADIUS - 0.02, 0.02],
      ].map(([z, radius, thickness]) => (
        <mesh key={z} position-z={z}>
          <torusGeometry args={[radius, thickness, 16, radialSegments]} />
          <meshPhysicalMaterial color="#c6a17c" metalness={0.93} roughness={metalRoughness * 0.84} />
        </mesh>
      ))}
      <mesh position-z={0.778}>
        <ringGeometry args={[0.584, 0.809, radialSegments]} />
        <meshStandardMaterial
          color="#3e352d"
          metalness={0.84}
          roughness={metalRoughness}
          bumpMap={metal}
          bumpScale={0.0018}
        />
      </mesh>
      <instancedMesh ref={marks} args={[undefined, undefined, indices.length]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <mesh position-z={0.26}>
        <circleGeometry args={[0.819, 96]} />
        <meshStandardMaterial color="#161b1b" roughness={0.84} />
      </mesh>
      {[0.557, 0.58, 0.621].map((radius, i) => (
        <mesh key={radius} position-z={0.74 + i * 0.01}>
          <torusGeometry args={[radius, 0.012, 12, radialSegments]} />
          <meshStandardMaterial color={i === 2 ? "#968066" : "#211f1d"} roughness={0.29} metalness={0.82} />
        </mesh>
      ))}
      <mesh position-z={0.51} scale={[1, 1, 0.29]}>
        <sphereGeometry args={[0.555, 96, 48]} />
        <meshPhysicalMaterial
          color="#193237"
          metalness={0.64}
          roughness={0.16}
          clearcoat={0.84}
          clearcoatRoughness={0.13}
        />
      </mesh>
      <mesh position-z={0.582} scale={[1, 1, 0.12]}>
        <sphereGeometry args={[0.558, 96, 48]} />
        <meshPhysicalMaterial
          color="#a4baa7"
          metalness={0.16}
          roughness={frostRoughness}
          ior={1.46}
          transmission={0.91}
          thickness={0.11}
          attenuationColor="#8bb49d"
          attenuationDistance={1.15}
        />
      </mesh>
      <mesh position={[0, mountHeight + 0.055, -0.18]}>
        <boxGeometry args={[1.24, 0.106, 0.66]} />
        <meshStandardMaterial color="#282826" roughness={plasticRoughness} />
      </mesh>
      <mesh position={[0, -0.856, -0.22]} rotation-x={quarterTurn}>
        <cylinderGeometry args={[0.19, 0.19, 0.1, 48]} />
        <meshStandardMaterial color="#282826" roughness={plasticRoughness} />
      </mesh>
    </group>
  );
};

const Sweep: React.FC = () => {
  const mesh = useMemo(() => {
    const floor = mountHeight - 0.006;
    const { sweepStart, sweepRadius } = study;
    const section: Array<[y: number, z: number]> = [[floor, 20]];
    for (let i = 0; i <= 24; i++) {
      const angle = (Math.PI * i) / 48;
      section.push([floor + sweepRadius * (1 - Math.cos(angle)), sweepStart - sweepRadius * Math.sin(angle)]);
    }
    section.push([12, sweepStart - sweepRadius]);
    const points = section.flatMap(([y, z]) => [-18, y, z, 18, y, z]);
    const triangles = section
      .slice(1)
      .flatMap((_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]);
    const mesh = new BufferGeometry();
    mesh.setAttribute("position", new Float32BufferAttribute(points, 3));
    mesh.setIndex(triangles);
    mesh.computeVertexNormals();
    return mesh;
  }, []);
  useLayoutEffect(() => () => mesh.dispose(), [mesh]);
  return (
    <mesh geometry={mesh}>
      <meshStandardMaterial color="#232a2c" roughness={0.92} metalness={0.02} />
    </mesh>
  );
};

export const OpticalInstrument: React.FC<{
  frame: number;
  width: number;
  height: number;
  controls: SurfaceToObjectProps;
}> = ({ frame, width, height, controls }) => {
  const pose = surfacePose(frame);
  useLayoutEffect(() => RectAreaLightUniformsLib.init(), []);
  return (
    <ThreeCanvas width={width} height={height} gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true }}>
      <color attach="background" args={["#121618"]} />
      <PerspectiveCamera
        makeDefault
        position={pose.camera}
        quaternion={cameraOrientation(pose.camera, pose.target)}
        fov={OPTIC_FOV}
        near={0.05}
        far={30}
      />
      <StudioEnvironment intensity={0.73} warmth="#fff2d6" sweep={0.64} />
      <ambientLight intensity={0.13} />
      <directionalLight position={[-3, 5, 4]} intensity={1.68} color="#ffe3bd" />
      <directionalLight position={[2.6, 2.4, -4]} intensity={2.35} color="#add2d9" />
      <rectAreaLight
        position={[pose.cardX, 1.76, 2.13]}
        rotation={[-0.49, 0.18, 0.33]}
        intensity={9}
        width={0.55}
        height={3.15}
        color="#ffdaba"
      />
      <Sweep />
      {/* The instrument is fixed. A contact field follows its foot and dies away before the sweep bends. */}
      <mesh position={[0, mountHeight - 0.003, -0.18]} rotation-x={-quarterTurn}>
        <planeGeometry args={[6, 5]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          vertexShader={`varying vec2 point;
        void main(){
         point=position.xy;
         gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`}
          fragmentShader={`varying vec2 point;
        void main(){
          vec2 rim=max(abs(point)-vec2(.61,.32),vec2(0.));
          float contact=.83*exp(-11.*length(rim));
          vec2 reach=(point-vec2(.18,.14))*vec2(1.02,1.33);
          float penumbra=.52*exp(-1.36*dot(reach,reach));
          gl_FragColor=vec4(.008,.01,.011,contact+penumbra*(1.-contact));
        }`}
        />
      </mesh>
      <Instrument {...controls} />
      {controls.focus ? (
        <EffectComposer depthBuffer multisampling={0}>
          <DepthOfField target={pose.focus} worldFocusRange={0.72} bokehScale={pose.aperture} resolutionScale={0.5} />
          <ToneMapping mode={ToneMappingMode.AGX} />
        </EffectComposer>
      ) : null}
    </ThreeCanvas>
  );
};
