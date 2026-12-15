/**
 * A modelled, lit, generic device with a product's screen on its glass. three.js draws the body (bevelled metal,
 * glass, keys, stand, a contact shadow, studio reflections); the screen stays a DOM layer projected onto the glass
 * through the exact homography of the same camera (projection.ts), so the cursor, loupe and click effects keep working
 * and stay sharp. Every pose is a pure function of the frame (device-shot.ts); no useFrame.
 */
import React, { useMemo } from "react";
import { ThreeCanvas } from "@remotion/three";
import { ContactShadows, Environment, Lightformer, PerspectiveCamera } from "@react-three/drei";
import * as THREE from "three";
import { bodyMatrix, type DeviceSpec, type ShotState } from "./device-shot";
import { homographyCss, quadFacing, rectToQuad, type Homography, type Quad } from "./projection";

export type DeviceFinish = "silver" | "graphite" | "midnight" | "white" | "sand";

/** Body colour, metalness, roughness, key colour, and the studio's tone that bead-blasted metal reflects. */
const FINISH: Record<DeviceFinish, { color: string; metal: number; rough: number; key: string; room: string }> = {
  silver: { color: "#d4d6db", metal: 1, rough: 0.42, key: "#1d1e22", room: "#8d9098" },
  graphite: { color: "#5d6068", metal: 1, rough: 0.44, key: "#16171a", room: "#4a4d55" },
  midnight: { color: "#2a3040", metal: 0.9, rough: 0.46, key: "#101218", room: "#3a3e4a" },
  white: { color: "#ecebe8", metal: 0.05, rough: 0.45, key: "#f4f3f0", room: "#9a9ca2" },
  sand: { color: "#d2bf9f", metal: 1, rough: 0.42, key: "#1d1b18", room: "#8f8a82" },
};

/** Softboxes in a toned room, baked once: what the metal and glass reflect. */
const DeviceEnvironment: React.FC<{ room: string }> = ({ room }) => (
  <Environment resolution={256} frames={1}>
    <color attach="background" args={[room]} />
    <Lightformer
      form="rect"
      intensity={4}
      color="#fff6ea"
      position={[0, 6, 1]}
      rotation-x={Math.PI / 2}
      scale={[12, 5, 1]}
    />
    <Lightformer form="rect" intensity={2.4} position={[-6, 1.5, 2]} rotation-y={Math.PI / 2} scale={[9, 2.5, 1]} />
    <Lightformer
      form="rect"
      intensity={1.6}
      color="#dde6ff"
      position={[6, 1, 1]}
      rotation-y={-Math.PI / 2}
      scale={[7, 1.6, 1]}
    />
    <Lightformer form="rect" intensity={1.2} position={[0, 2, 8]} rotation-y={Math.PI} scale={[10, 4, 1]} />
    <Lightformer
      form="rect"
      intensity={0.8}
      color="#000000"
      position={[0, -5, 0]}
      rotation-x={-Math.PI / 2}
      scale={[20, 20, 1]}
    />
  </Environment>
);

const deg = (d: number) => (d * Math.PI) / 180;

/** A rounded rectangle extruded to `depth`, centred on the origin, with a small bevel that catches the light. */
const useSlab = (w: number, h: number, depth: number, radius: number, bevel = 0.012) =>
  useMemo(() => {
    const r = Math.min(radius, w / 2 - 1e-4, h / 2 - 1e-4);
    const x = -w / 2 + bevel;
    const y = -h / 2 + bevel;
    const iw = w - 2 * bevel;
    const ih = h - 2 * bevel;
    const ir = Math.max(0.002, r - bevel);
    const shape = new THREE.Shape();
    shape.moveTo(x + ir, y);
    shape.lineTo(x + iw - ir, y);
    shape.quadraticCurveTo(x + iw, y, x + iw, y + ir);
    shape.lineTo(x + iw, y + ih - ir);
    shape.quadraticCurveTo(x + iw, y + ih, x + iw - ir, y + ih);
    shape.lineTo(x + ir, y + ih);
    shape.quadraticCurveTo(x, y + ih, x, y + ih - ir);
    shape.lineTo(x, y + ir);
    shape.quadraticCurveTo(x, y, x + ir, y);
    const core = Math.max(0.001, depth - 2 * bevel);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: core,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 6,
      curveSegments: 24,
    });
    geometry.translate(0, 0, -core / 2);
    geometry.computeVertexNormals();
    return geometry;
  }, [w, h, depth, radius, bevel]);

const Slab: React.FC<{
  w: number;
  h: number;
  depth: number;
  radius: number;
  bevel?: number;
  children: React.ReactNode;
  position?: [number, number, number];
  rotation?: [number, number, number];
}> = ({ w, h, depth, radius, bevel, children, position, rotation }) => {
  const geometry = useSlab(w, h, depth, radius, bevel);
  return (
    <mesh geometry={geometry} position={position} rotation={rotation} castShadow receiveShadow>
      {children}
    </mesh>
  );
};

const Metal: React.FC<{ finish: DeviceFinish }> = ({ finish }) => {
  const f = FINISH[finish];
  return (
    <meshPhysicalMaterial
      color={f.color}
      metalness={f.metal}
      roughness={f.rough}
      clearcoat={f.metal < 0.5 ? 0.6 : 0.15}
      clearcoatRoughness={0.3}
      envMapIntensity={1.1}
    />
  );
};

const Glass: React.FC<{ tint?: string }> = ({ tint = "#050507" }) => (
  <meshPhysicalMaterial color={tint} metalness={0.1} roughness={0.06} clearcoat={1} clearcoatRoughness={0.02} />
);

/** The screen's backing: black glass the DOM layer covers; seen alone when the screen faces away. */
const ScreenBacking: React.FC<{ spec: DeviceSpec }> = ({ spec }) => (
  <mesh position={[spec.screenOffset[0], spec.screenOffset[1], spec.body.depth / 2 + 0.0003]}>
    <planeGeometry args={[spec.screen.w, spec.screen.h]} />
    <meshStandardMaterial color="#020203" roughness={0.2} metalness={0} />
  </mesh>
);

/** Phone and tablet: a metal band, a glass front, side keys and a rear lens module. */
const Handheld: React.FC<{ spec: DeviceSpec; finish: DeviceFinish }> = ({ spec, finish }) => {
  const { w, h, depth, radius } = spec.body;
  const phone = spec.kind === "phone";
  const portrait = h >= w;
  const lens = Math.min(w, h) * (phone ? 0.075 : 0.045);
  const module = lens * (phone ? 3.1 : 1.6);
  return (
    <group>
      <Slab w={w} h={h} depth={depth} radius={radius} bevel={depth * 0.32}>
        <Metal finish={finish} />
      </Slab>
      <Slab w={w - 0.01} h={h - 0.01} depth={0.004} radius={radius - 0.005} bevel={0.0015} position={[0, 0, depth / 2]}>
        <Glass />
      </Slab>
      <Slab
        w={w - 0.012}
        h={h - 0.012}
        depth={0.004}
        radius={radius - 0.006}
        bevel={0.0015}
        position={[0, 0, -depth / 2]}
      >
        <meshPhysicalMaterial
          color={FINISH[finish].color}
          metalness={0.2}
          roughness={0.55}
          clearcoat={0.8}
          clearcoatRoughness={0.4}
        />
      </Slab>
      {/* Side keys on the long edge. */}
      {(portrait ? [0.22, 0.34] : [0.22]).map((at, i) => (
        <mesh
          key={i}
          position={portrait ? [w / 2 + 0.004, h * (0.5 - at), 0] : [w * (0.5 - at), h / 2 + 0.004, 0]}
          castShadow
        >
          <boxGeometry args={portrait ? [0.012, h * 0.08, depth * 0.38] : [w * 0.08, 0.012, depth * 0.38]} />
          <Metal finish={finish} />
        </mesh>
      ))}
      {/* Rear lens module: a raised plate and lenses, seen when the device turns. */}
      <group position={[-w / 2 + module * 0.75, h / 2 - module * 0.75, -depth / 2 - 0.006]} rotation={[0, Math.PI, 0]}>
        <Slab w={module} h={module} depth={0.012} radius={module * 0.28} bevel={0.004}>
          <meshPhysicalMaterial color={FINISH[finish].color} metalness={0.6} roughness={0.3} clearcoat={1} />
        </Slab>
        {(phone
          ? [
              [-module * 0.22, module * 0.22],
              [-module * 0.22, -module * 0.22],
            ]
          : [[0, 0]]
        ).map(([x, y], i) => (
          <group key={i} position={[x!, y!, 0.008]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[lens * 0.62, lens * 0.66, 0.012, 40]} />
              <meshPhysicalMaterial color="#202227" metalness={0.9} roughness={0.25} />
            </mesh>
            <mesh position={[0, 0, 0.0065]}>
              <circleGeometry args={[lens * 0.44, 40]} />
              <meshPhysicalMaterial color="#05060a" roughness={0.02} clearcoat={1} metalness={0.2} />
            </mesh>
          </group>
        ))}
      </group>
      <ScreenBacking spec={spec} />
    </group>
  );
};

/** Keys as instances, so the keyboard costs one draw call. */
const Keyboard: React.FC<{ width: number; depth: number; color: string }> = ({ width, depth, color }) => {
  const rows = 6;
  const cols = 14;
  const gap = 0.012;
  const key = (width - gap * (cols + 1)) / cols;
  const keyD = (depth - gap * (rows + 1)) / rows;
  const ref = React.useRef<THREE.InstancedMesh>(null);
  const layout = useMemo(() => {
    const cells: { x: number; z: number; w: number }[] = [];
    for (let r = 0; r < rows; r++) {
      const z = -depth / 2 + gap + keyD / 2 + r * (keyD + gap);
      if (r === rows - 1) {
        // Bottom row: modifiers either side of a long space bar.
        const left = 4;
        const space = key * 5 + gap * 4;
        let x = -width / 2 + gap;
        for (let c = 0; c < left; c++, x += key + gap) cells.push({ x: x + key / 2, z, w: key });
        cells.push({ x: x + space / 2, z, w: space });
        x += space + gap;
        while (x + key <= width / 2 - gap + 1e-6) {
          cells.push({ x: x + key / 2, z, w: key });
          x += key + gap;
        }
        continue;
      }
      for (let c = 0; c < cols; c++) cells.push({ x: -width / 2 + gap + key / 2 + c * (key + gap), z, w: key });
    }
    return cells;
  }, [width, depth, key, keyD]);
  React.useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    layout.forEach((cell, i) => {
      m.compose(new THREE.Vector3(cell.x, 0.006, cell.z), new THREE.Quaternion(), new THREE.Vector3(cell.w, 1, keyD));
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [layout, keyD]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, layout.length]} castShadow receiveShadow>
      <boxGeometry args={[1, 0.01, 1]} />
      <meshPhysicalMaterial color={color} roughness={0.55} metalness={0.1} clearcoat={0.2} />
    </instancedMesh>
  );
};

const Laptop: React.FC<{ spec: DeviceSpec; finish: DeviceFinish; lid: number }> = ({ spec, finish, lid }) => {
  const base = spec.base!;
  const { w, h, depth, radius } = spec.body;
  const lidPose = bodyMatrix(spec, lid);
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  lidPose.decompose(position, quaternion, new THREE.Vector3());
  const well = { w: base.w * 0.86, d: base.d * 0.42 };
  return (
    <group>
      {/* Base: a flat slab with a keyboard well and a trackpad. */}
      <Slab
        w={base.w}
        h={base.d}
        depth={base.t}
        radius={radius}
        bevel={base.t * 0.35}
        position={[0, -base.t / 2, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <Metal finish={finish} />
      </Slab>
      <mesh position={[0, 0.0008, -base.d * 0.17]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[well.w, well.d]} />
        <meshStandardMaterial color="#0b0c0e" roughness={0.8} />
      </mesh>
      <group position={[0, 0, -base.d * 0.17]}>
        <Keyboard width={well.w * 0.97} depth={well.d * 0.94} color={FINISH[finish].key} />
      </group>
      <Slab
        w={base.w * 0.36}
        h={base.d * 0.3}
        depth={0.004}
        radius={0.03}
        bevel={0.0015}
        position={[0, 0.0005, base.d * 0.26]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <meshPhysicalMaterial color={FINISH[finish].color} metalness={0.5} roughness={0.22} clearcoat={0.9} />
      </Slab>
      {/* Hinge barrel. */}
      <mesh position={[0, -0.01, -base.d / 2 + 0.01]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.03, 0.03, base.w * 0.8, 32]} />
        <meshPhysicalMaterial color="#1a1b1e" metalness={0.8} roughness={0.35} />
      </mesh>
      {/* Lid: metal back, black glass front, the screen. */}
      <group position={position} quaternion={quaternion}>
        <Slab w={w} h={h} depth={depth} radius={radius} bevel={depth * 0.3}>
          <Metal finish={finish} />
        </Slab>
        <Slab
          w={w - 0.012}
          h={h - 0.012}
          depth={0.003}
          radius={radius - 0.006}
          bevel={0.001}
          position={[0, 0, depth / 2]}
        >
          <Glass tint="#08090b" />
        </Slab>
        <ScreenBacking spec={spec} />
      </group>
    </group>
  );
};

const Monitor: React.FC<{ spec: DeviceSpec; finish: DeviceFinish }> = ({ spec, finish }) => {
  const { w, h, depth, radius } = spec.body;
  const stand = spec.stand!;
  const [cx, cy, cz] = spec.bodyCentre;
  return (
    <group>
      <group position={[cx, cy, cz]}>
        <Slab w={w} h={h} depth={depth} radius={radius} bevel={depth * 0.3}>
          <Metal finish={finish} />
        </Slab>
        <Slab
          w={w - 0.01}
          h={h - 0.01}
          depth={0.003}
          radius={radius - 0.005}
          bevel={0.001}
          position={[0, 0, depth / 2]}
        >
          <Glass tint="#07080a" />
        </Slab>
        <Slab
          w={w * 0.55}
          h={h * 0.5}
          depth={0.07}
          radius={0.06}
          bevel={0.02}
          position={[0, -h * 0.05, -depth / 2 - 0.03]}
        >
          <Metal finish={finish} />
        </Slab>
        <ScreenBacking spec={spec} />
      </group>
      {/* Neck and foot. */}
      <Slab
        w={w * 0.12}
        h={stand.h + h * 0.3}
        depth={0.05}
        radius={0.02}
        bevel={0.012}
        position={[0, (stand.h + h * 0.3) / 2, cz - depth / 2 - 0.1]}
        rotation={[deg(-6), 0, 0]}
      >
        <Metal finish={finish} />
      </Slab>
      <Slab
        w={w * 0.34}
        h={w * 0.2}
        depth={0.03}
        radius={0.05}
        bevel={0.01}
        position={[0, 0.015, cz - 0.1]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <Metal finish={finish} />
      </Slab>
    </group>
  );
};

const WindowSlab: React.FC<{ spec: DeviceSpec; tone: "light" | "dark" }> = ({ spec, tone }) => {
  const { w, h, depth, radius } = spec.body;
  return (
    <group>
      <Slab w={w + 0.012} h={h + 0.012} depth={depth} radius={radius + 0.006} bevel={depth * 0.4}>
        <meshPhysicalMaterial
          color={tone === "dark" ? "#24262c" : "#f4f4f6"}
          metalness={0}
          roughness={0.35}
          clearcoat={1}
          clearcoatRoughness={0.15}
          transmission={0}
        />
      </Slab>
      <ScreenBacking spec={spec} />
    </group>
  );
};

/** The device scene alone: camera, studio light, the body and the contact shadow. */
export const DeviceScene: React.FC<{
  spec: DeviceSpec;
  state: ShotState;
  finish: DeviceFinish;
  tone: "light" | "dark";
  glow: number;
  width: number;
  height: number;
  /** A prepared real model (device-model.ts) in place of the drawn body. */
  model?: THREE.Object3D | null;
}> = ({ spec, state, finish, tone, glow, width, height, model }) => {
  const { camera, device, lid } = state;
  let screenCentre: THREE.Vector3;
  let facing: THREE.Vector3;
  if (spec.corners) {
    const [tl, tr, br, bl] = spec.corners.map((c) => new THREE.Vector3(...c)) as THREE.Vector3[];
    screenCentre = tl!.clone().add(tr!).add(br!).add(bl!).multiplyScalar(0.25);
    facing = tr!.clone().sub(tl!).cross(bl!.clone().sub(tl!)).normalize().negate();
  } else {
    screenCentre = new THREE.Vector3(spec.screenOffset[0], spec.screenOffset[1], spec.body.depth / 2).applyMatrix4(
      bodyMatrix(spec, lid),
    );
    facing = new THREE.Vector3(0, 0, 1).transformDirection(bodyMatrix(spec, lid));
  }
  const glowTarget = useMemo(() => new THREE.Object3D(), []);
  glowTarget.position.copy(screenCentre.clone().add(facing.clone().multiplyScalar(3)));
  const extent = Math.max(spec.fit.w, spec.fit.h);
  return (
    <ThreeCanvas width={width} height={height} gl={{ antialias: true, alpha: true }} shadows>
      <PerspectiveCamera
        makeDefault
        position={camera.position}
        up={camera.up}
        fov={camera.fov}
        near={0.02}
        far={200}
        onUpdate={(c) => {
          c.up.set(...camera.up);
          c.lookAt(...camera.target);
          c.updateProjectionMatrix();
        }}
      />
      <DeviceEnvironment room={FINISH[finish].room} />
      <ambientLight intensity={0.22} />
      <spotLight position={[3, 6, 5]} angle={0.5} penumbra={1} intensity={55} color="#fff4e8" castShadow />
      <spotLight position={[-4, 2, -3]} angle={0.6} penumbra={1} intensity={45} color="#d9e4ff" />
      <group position={device.position} rotation={device.rotation}>
        {model ? (
          <primitive object={model} />
        ) : spec.kind === "phone" || spec.kind === "tablet" ? (
          <Handheld spec={spec} finish={finish} />
        ) : spec.kind === "laptop" ? (
          <Laptop spec={spec} finish={finish} lid={lid} />
        ) : spec.kind === "monitor" ? (
          <Monitor spec={spec} finish={finish} />
        ) : (
          <WindowSlab spec={spec} tone={tone} />
        )}
        {glow > 0 ? (
          <>
            <primitive object={glowTarget} />
            <spotLight
              position={screenCentre.clone().add(facing.clone().multiplyScalar(0.05))}
              target={glowTarget}
              angle={1.1}
              penumbra={1}
              intensity={18 * glow}
              color="#dfe7ff"
              distance={extent * 2}
            />
          </>
        ) : null}
      </group>
      <ContactShadows
        position={[0, spec.floorY - 0.002, 0]}
        opacity={0.55}
        scale={extent * 2.4}
        blur={2.6}
        far={extent}
        resolution={1024}
        color="#000000"
      />
    </ThreeCanvas>
  );
};

/** The DOM screen drawn onto the device's glass; hidden when it faces away. */
export const ProjectedScreen: React.FC<{
  quad: Quad;
  width: number;
  height: number;
  radius: number;
  children: React.ReactNode;
}> = ({ quad, width, height, radius, children }) => {
  if (quadFacing(quad) <= 0) return null;
  let h: Homography;
  try {
    h = rectToQuad(width, height, quad);
  } catch {
    return null;
  }
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width,
        height,
        transformOrigin: "0 0",
        transform: homographyCss(h),
        borderRadius: radius,
        overflow: "hidden",
        backfaceVisibility: "hidden",
      }}
    >
      {children}
    </div>
  );
};
