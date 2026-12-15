/**
 * A real device model (a normalised GLB from scripts/blender/prepare_devices.py: metres, the display mesh named
 * `screen` with 0..1 UVs, facing +Z) made ready for the stage: placed on the floor at the scene's scale, turned to
 * the content's orientation, and its display plane measured from the screen mesh's own UVs so the DOM screen lands on
 * the glass exactly. See docs/photoreal-3d.md for the models and their licences.
 */
import React, { useEffect, useState } from "react";
import { continueRender, delayRender, staticFile } from "remotion";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { DeviceKind, DeviceSpec } from "./device-shot";

export type ModelDevice = { object: THREE.Object3D; spec: DeviceSpec };

/** Least squares P ≈ O + U·u + V·v over the screen's vertices: the display plane in UV terms. */
const fitPlane = (points: THREE.Vector3[], uvs: [number, number][]) => {
  const ata = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const atb = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  points.forEach((p, i) => {
    const row = [1, uvs[i]![0], uvs[i]![1]];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) ata[r]![c]! += row[r]! * row[c]!;
      atb[r]!.addScaledVector(p, row[r]!);
    }
  });
  const m = new THREE.Matrix3()
    .set(...(ata.flat() as [number, number, number, number, number, number, number, number, number]))
    .invert();
  const e = m.elements; // column-major
  const solve = (r: number) =>
    new THREE.Vector3()
      .addScaledVector(atb[0]!, e[r]!)
      .addScaledVector(atb[1]!, e[3 + r]!)
      .addScaledVector(atb[2]!, e[6 + r]!);
  return { origin: solve(0), u: solve(1), v: solve(2) };
};

/** Content (s, t) in 0..1 → screen UV, for the four quarter turns. */
const TURNS: ((s: number, t: number) => [number, number])[] = [
  (s, t) => [s, t],
  (s, t) => [t, 1 - s],
  (s, t) => [1 - s, 1 - t],
  (s, t) => [1 - t, s],
];

const SIZE: Partial<Record<DeviceKind, number>> = { phone: 2.15, laptop: 3.3 };

/**
 * Prepares a loaded model: scales it to the scene, turns a phone a quarter when the content's orientation differs
 * from its display, stands it on y = 0, and returns the device spec with the content rectangle's corners on the glass
 * (contained in the display at the content's aspect, centred).
 */
export const prepareModel = (source: THREE.Object3D, kind: DeviceKind, aspect: number): ModelDevice => {
  const model = source.clone(true);
  model.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (mesh.name === "screen")
      mesh.material = new THREE.MeshPhysicalMaterial({
        color: "#020203",
        roughness: 0.08,
        clearcoat: 1,
        clearcoatRoughness: 0.03,
        envMapIntensity: 0.6,
      });
  });
  const turn = new THREE.Group();
  turn.add(model);
  const root = new THREE.Group();
  root.add(turn);

  const screen = model.getObjectByName("screen") as THREE.Mesh | undefined;
  if (!screen?.isMesh) throw new Error("device model has no mesh named 'screen'");
  const measure = () => {
    root.updateMatrixWorld(true);
    const pos = screen.geometry.getAttribute("position");
    const uv = screen.geometry.getAttribute("uv");
    const points: THREE.Vector3[] = [];
    const uvs: [number, number][] = [];
    for (let i = 0; i < pos.count; i++) {
      points.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(screen.matrixWorld));
      uvs.push([uv.getX(i), uv.getY(i)]);
    }
    return fitPlane(points, uvs);
  };

  // Scale to the scene, and turn a phone whose display's orientation differs from the content's.
  let plane = measure();
  const box = new THREE.Box3().setFromObject(root);
  const extent = Math.max(...box.getSize(new THREE.Vector3()).toArray());
  root.scale.setScalar((SIZE[kind] ?? 3) / extent);
  plane = measure();
  const portraitDisplay = plane.v.length() > plane.u.length();
  if (kind !== "laptop" && portraitDisplay !== aspect > 1) turn.rotation.z = -Math.PI / 2;
  plane = measure();

  // Stand on the floor, centred.
  const after = new THREE.Box3().setFromObject(root);
  const centre = after.getCenter(new THREE.Vector3());
  root.position.set(-centre.x, -after.min.y, -centre.z);
  plane = measure();

  // Which quarter turn of the content reads upright on screen: right along +X, down along -Y.
  const at = (uvAt: [number, number]) =>
    plane.origin.clone().addScaledVector(plane.u, uvAt[0]).addScaledVector(plane.v, uvAt[1]);
  let best = TURNS[0]!;
  let score = -Infinity;
  for (const map of TURNS) {
    const o = at(map(0, 0));
    const ax = at(map(1, 0)).sub(o);
    const ay = at(map(0, 1)).sub(o);
    const s = ax.x / ax.length() - ay.y / ay.length();
    if (s > score) {
      score = s;
      best = map;
    }
  }
  const o = at(best(0, 0));
  const width = at(best(1, 0)).sub(o).length();
  const height = at(best(0, 1)).sub(o).length();
  // Contain the content at its own aspect.
  const [cw, ch] = height / width > aspect ? [width, width * aspect] : [height / aspect, height];
  const s0 = (1 - cw / width) / 2;
  const t0 = (1 - ch / height) / 2;
  const corner = (s: number, t: number) => at(best(s0 + s * (cw / width), t0 + t * (ch / height))).toArray();

  const size = after.getSize(new THREE.Vector3());
  const finalBox = new THREE.Box3().setFromObject(root);
  const target = finalBox.getCenter(new THREE.Vector3());
  return {
    object: root,
    spec: {
      kind,
      screen: { w: cw, h: ch, radius: kind === "phone" ? Math.min(cw, ch) * 0.13 : Math.min(cw, ch) * 0.012 },
      body: { w: size.x, h: size.y, depth: size.z, radius: 0 },
      screenOffset: [0, 0],
      bodyCentre: [0, 0, 0],
      corners: [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)],
      fit: { w: size.x * 1.08, h: kind === "laptop" ? size.y * 1.5 : size.y, target: [target.x, target.y, target.z] },
      floorY: kind === "laptop" ? 0 : -0.35,
    },
  };
};

/** Loads a device GLB from public/ while the frame waits (delayRender), or returns null without a source. */
export const useDeviceModel = (src: string | null, kind: DeviceKind, aspect: number): ModelDevice | null => {
  const [loaded, setLoaded] = useState<THREE.Object3D | null>(null);
  const [handle] = useState(() => (src ? delayRender(`Device model ${src}`) : null));
  useEffect(() => {
    if (!src || handle === null) return;
    new GLTFLoader().load(
      staticFile(src),
      (gltf) => setLoaded(gltf.scene),
      undefined,
      (error) => {
        console.error(error);
        continueRender(handle);
      },
    );
  }, [src, handle]);
  const prepared = React.useMemo(() => (loaded ? prepareModel(loaded, kind, aspect) : null), [loaded, kind, aspect]);
  // Release the frame only once the prepared model is in the tree, so the 3D canvas draws it, not the drawn body.
  useEffect(() => {
    if (prepared && handle !== null) continueRender(handle);
  }, [prepared, handle]);
  return prepared;
};
