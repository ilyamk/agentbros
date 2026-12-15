/**
 * A 3D device's proportions and the shot around it, as pure functions of the frame. The same numbers drive the
 * three.js scene (Device3D) and the projection of the DOM screen onto its glass, so the two can never disagree.
 * Devices are generic: proportions follow the capture's aspect, with no real model's features (docs/real-ui.md).
 */
import * as THREE from "three";
import type { Point, Quad } from "./projection";

export type DeviceKind = "browser" | "window" | "phone" | "tablet" | "laptop" | "monitor";

export type DeviceSpec = {
  kind: DeviceKind;
  /** The screen in scene units, and its corner radius. */
  screen: { w: number; h: number; radius: number };
  /** The front slab around the screen (the lid for a laptop, the panel for a monitor). */
  body: { w: number; h: number; depth: number; radius: number };
  /** The screen's centre relative to the body's centre. */
  screenOffset: [number, number];
  /** Laptop base: width, depth, thickness. */
  base?: { w: number; d: number; t: number };
  /** Monitor stand: height from the floor to the panel's lower edge. */
  stand?: { h: number };
  /** Where the body's centre sits in the device frame (a laptop's lid hangs from its hinge). */
  bodyCentre: [number, number, number];
  /** What the shot frames: the size to fit and the point to look at, in the device frame. */
  fit: { w: number; h: number; target: [number, number, number] };
  /** The floor under the device, for the contact shadow. */
  floorY: number;
  /**
   * A real model's content rectangle on the glass, in the device frame: top-left, top-right, bottom-right,
   * bottom-left (device-model.ts). It replaces the drawn screen, and the lid cannot move.
   */
  corners?: [number, number, number][];
};

const LAPTOP_OPEN = 108;

/** Proportions for a screen of aspect h/w (the layer's, chrome bar included). */
export const deviceSpec = (kind: DeviceKind, aspect: number): DeviceSpec => {
  if (kind === "phone" || kind === "tablet") {
    const short = kind === "phone" ? 1 : 1.7;
    const bezel = kind === "phone" ? 0.048 : 0.085;
    const sw = aspect >= 1 ? short : short / aspect;
    const sh = sw * aspect;
    const w = sw + 2 * bezel;
    const h = sh + 2 * bezel;
    const radius = Math.min(w, h) * (kind === "phone" ? 0.15 : 0.07);
    return {
      kind,
      screen: { w: sw, h: sh, radius: Math.max(0.01, radius - bezel * 0.9) },
      body: { w, h, depth: kind === "phone" ? 0.085 : 0.065, radius },
      screenOffset: [0, 0],
      bodyCentre: [0, 0, 0],
      fit: { w, h, target: [0, 0, 0] },
      floorY: -h / 2 - 0.35,
    };
  }
  if (kind === "laptop") {
    const sw = 3;
    const sh = sw * aspect;
    const side = 0.1;
    const top = 0.14;
    const bottom = 0.2;
    const w = sw + 2 * side;
    const h = sh + top + bottom;
    const base = { w, d: h * 0.94, t: 0.085 };
    return {
      kind,
      screen: { w: sw, h: sh, radius: 0.035 },
      body: { w, h, depth: 0.035, radius: 0.09 },
      screenOffset: [0, (bottom - top) / 2],
      base,
      bodyCentre: [0, h / 2, 0],
      fit: { w: w * 1.08, h: h * 1.25, target: [0, h * 0.3, -h * 0.14] },
      floorY: -base.t,
    };
  }
  if (kind === "monitor") {
    const sw = 3.4;
    const sh = sw * aspect;
    const side = 0.05;
    const chin = 0.12;
    const w = sw + 2 * side;
    const h = sh + side + chin;
    const stand = { h: h * 0.34 };
    return {
      kind,
      screen: { w: sw, h: sh, radius: 0.02 },
      body: { w, h, depth: 0.05, radius: 0.05 },
      screenOffset: [0, (chin - side) / 2],
      stand,
      bodyCentre: [0, stand.h + h / 2, 0],
      fit: { w, h: h + stand.h * 0.7, target: [0, stand.h + h * 0.48, 0] },
      floorY: 0,
    };
  }
  // A browser or app window as a thin glass slab: the chrome bar is part of the screen layer.
  const sw = 3;
  const sh = sw * aspect;
  return {
    kind,
    screen: { w: sw, h: sh, radius: 0.045 },
    body: { w: sw, h: sh, depth: 0.03, radius: 0.045 },
    screenOffset: [0, 0],
    bodyCentre: [0, 0, 0],
    fit: { w: sw, h: sh, target: [0, 0, 0] },
    floorY: -sh / 2 - 0.45,
  };
};

/** The camera's move around a device. */
export const DEVICE_MOTIONS = [
  "still",
  "drift",
  "float",
  "sway",
  "orbit",
  "push-in",
  "pull-out",
  "dolly-zoom",
  "crane",
  "turntable",
  "rise",
  "fly-in",
  "open-lid",
] as const;

export type DeviceShot = {
  motion: (typeof DEVICE_MOTIONS)[number];
  /** Degrees to the side of the screen's axis, above its centre, and of camera roll. */
  yaw: number;
  pitch: number;
  roll: number;
  fov: number;
  /** Share of the frame the device fills at rest. */
  fill: number;
  introSec: number;
  intensity: number;
  follow: number;
};

export type ShotFocus = { u: number; v: number; zoom: number };

export type ShotState = {
  camera: {
    position: [number, number, number];
    target: [number, number, number];
    up: [number, number, number];
    fov: number;
  };
  device: { position: [number, number, number]; rotation: [number, number, number] };
  /** Degrees between a laptop's lid and its base (0 closed). */
  lid: number;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - (1 - clamp01(t)) ** 3;
const easeInOut = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};
const deg = (d: number) => (d * Math.PI) / 180;

const fitDistance = (aspect: number, w: number, h: number, fov: number, fill: number) => {
  const tan = Math.tan(deg(fov) / 2);
  return Math.max(h / (2 * tan * fill), w / (2 * tan * aspect * fill));
};

/** The laptop lid's transform in the device frame. */
const lidMatrix = (spec: DeviceSpec, lid: number) => {
  const hinge = new THREE.Matrix4().makeTranslation(0, 0, -(spec.base?.d ?? 0) / 2);
  return hinge.multiply(new THREE.Matrix4().makeRotationX(deg(90 - lid)));
};

/** Body frame → device frame: the laptop lid's hinge, or the body's resting place. */
export const bodyMatrix = (spec: DeviceSpec, lid: number) =>
  (spec.kind === "laptop" ? lidMatrix(spec, lid) : new THREE.Matrix4()).multiply(
    new THREE.Matrix4().makeTranslation(...spec.bodyCentre),
  );

export const deviceMatrix = (state: ShotState) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(...state.device.position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...state.device.rotation)),
    new THREE.Vector3(1, 1, 1),
  );

/** A point of the screen (u, v in 0..1 from the top-left) in the device frame. */
const screenPoint = (spec: DeviceSpec, lid: number, u: number, v: number) => {
  if (spec.corners) {
    const [tl, tr, br, bl] = spec.corners.map((c) => new THREE.Vector3(...c)) as [
      THREE.Vector3,
      THREE.Vector3,
      THREE.Vector3,
      THREE.Vector3,
    ];
    const top = tl.lerp(tr, u);
    return top.lerp(bl.lerp(br, u), v);
  }
  return drawnScreenPoint(spec, lid, u, v);
};

const drawnScreenPoint = (spec: DeviceSpec, lid: number, u: number, v: number) =>
  new THREE.Vector3(
    spec.screenOffset[0] + (u - 0.5) * spec.screen.w,
    spec.screenOffset[1] + (0.5 - v) * spec.screen.h,
    spec.body.depth / 2 + 0.0005,
  ).applyMatrix4(bodyMatrix(spec, lid));

/** The shot on a frame: camera, device pose and lid. */
export const shotState = (
  frame: number,
  options: {
    fps: number;
    durationInFrames: number;
    shot: DeviceShot;
    spec: DeviceSpec;
    aspect: number;
    focus?: ShotFocus;
  },
): ShotState => {
  const { shot, spec, fps } = options;
  const t = frame / fps;
  const k = shot.intensity;
  const total = Math.max(1, options.durationInFrames / fps);
  const p = easeOut(t / shot.introSec);
  const along = easeInOut(t / total);
  let az = shot.yaw;
  let el = shot.pitch;
  let fov = shot.fov;
  let distScale = 1;
  const pos: [number, number, number] = [0, 0, 0];
  const rot: [number, number, number] = [0, 0, 0];
  let lid = spec.kind === "laptop" && !spec.corners ? LAPTOP_OPEN : 0;
  const motion = shot.motion === "open-lid" && (spec.kind !== "laptop" || spec.corners) ? "rise" : shot.motion;

  // A living hold under every move but `still`: slow, incommensurate periods so it never visibly loops.
  if (motion !== "still") {
    az += 2.2 * k * Math.sin((2 * Math.PI * t) / 11.3);
    el += 0.9 * k * Math.sin((2 * Math.PI * t) / 13.7 + 1);
  }
  switch (motion) {
    case "float":
      pos[1] += 0.022 * k * spec.fit.h * Math.sin((2 * Math.PI * t) / 4.6);
      rot[2] += deg(0.7 * k) * Math.sin((2 * Math.PI * t) / 6.1);
      rot[0] += deg(0.9 * k) * Math.sin((2 * Math.PI * t) / 5.3 + 0.7);
      break;
    case "sway":
      az += 7 * k * Math.sin((2 * Math.PI * t) / 7.5);
      break;
    case "orbit":
      az += k * mix(-16, 16, along);
      break;
    case "push-in":
      distScale *= mix(1, mix(1.2, 0.9, along), Math.min(1, k));
      break;
    case "pull-out":
      distScale *= mix(1, mix(0.9, 1.2, along), Math.min(1, k));
      break;
    case "dolly-zoom": {
      const f = fov + 26 * k * (1 - p);
      distScale *= Math.tan(deg(fov) / 2) / Math.tan(deg(f) / 2);
      fov = f;
      break;
    }
    case "crane":
      el += 28 * k * (1 - p);
      distScale *= 1 + 0.18 * k * (1 - p);
      break;
    case "turntable":
      rot[1] += deg(-200 * k) * (1 - p);
      break;
    case "rise":
      pos[1] -= spec.fit.h * 0.55 * k * (1 - p);
      rot[0] += deg(24 * k) * (1 - p);
      break;
    case "fly-in":
      distScale *= 1 + 2.4 * k * (1 - p);
      rot[1] += deg(38 * k) * (1 - p);
      rot[2] += deg(-9 * k) * (1 - p);
      break;
    case "open-lid":
      lid = mix(2, LAPTOP_OPEN, easeInOut(t / shot.introSec));
      el += 16 * k * (1 - p);
      break;
    default:
      break;
  }

  const target = new THREE.Vector3(...spec.fit.target);
  // Follow: lean toward and push in on what the region camera magnifies.
  if (options.focus && shot.follow > 0) {
    const pull = shot.follow * (1 - 1 / Math.max(1, options.focus.zoom));
    const centre = screenPoint(spec, lid, 0.5, 0.5);
    const focus = screenPoint(spec, lid, options.focus.u, options.focus.v);
    target.add(focus.sub(centre).multiplyScalar(pull));
    distScale *= 1 - 0.4 * pull;
  }
  const dist = fitDistance(options.aspect, spec.fit.w, spec.fit.h, fov, shot.fill) * distScale;
  const position = new THREE.Vector3(
    Math.sin(deg(az)) * Math.cos(deg(el)),
    Math.sin(deg(el)),
    Math.cos(deg(az)) * Math.cos(deg(el)),
  )
    .multiplyScalar(dist)
    .add(target);
  const forward = target.clone().sub(position).normalize();
  const up = new THREE.Vector3(0, 1, 0).applyAxisAngle(forward, deg(-shot.roll));
  return {
    camera: { position: position.toArray(), target: target.toArray(), up: up.toArray(), fov },
    device: { position: pos, rotation: rot },
    lid,
  };
};

export const shotCamera = (state: ShotState, aspect: number) => {
  const camera = new THREE.PerspectiveCamera(state.camera.fov, aspect, 0.01, 200);
  camera.position.set(...state.camera.position);
  camera.up.set(...state.camera.up);
  camera.lookAt(...state.camera.target);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  return camera;
};

/** The screen's four corners in output pixels on this shot. */
export const screenQuad = (state: ShotState, spec: DeviceSpec, output: { width: number; height: number }): Quad => {
  const camera = shotCamera(state, output.width / output.height);
  const world = deviceMatrix(state);
  const corner = (u: number, v: number): Point => {
    const p = screenPoint(spec, state.lid, u, v).applyMatrix4(world).project(camera);
    return [((p.x + 1) / 2) * output.width, ((1 - p.y) / 2) * output.height];
  };
  return [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
};
