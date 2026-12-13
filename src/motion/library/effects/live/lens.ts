import { H, W, saved, type Draw, type Picture, type Stage } from "../reel-studies/stage";
import { fallbackLens } from "./lens-fallback";
import { lensModes, lensPose, type LensMode, type LensPose } from "./lens-math";
import { lensFragment, lensVertex } from "./lens-shader";

export { lensProfiles } from "./lens-math";

function makeShader(gl: WebGL2RenderingContext, kind: number, body: string) {
  const shader = gl.createShader(kind);
  if (!shader) throw Error("Could not allocate a source effect shader.");
  gl.shaderSource(shader, body);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const problem = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw Error("Source effect shader failed to compile. " + problem);
  }
  return shader;
}

function createPass() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const programme = gl.createProgram();
  if (!programme) return null;
  for (const [kind, code] of [
    [gl.VERTEX_SHADER, lensVertex],
    [gl.FRAGMENT_SHADER, lensFragment],
  ] as const) {
    const shader = makeShader(gl, kind, code);
    gl.attachShader(programme, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(programme);
  if (!gl.getProgramParameter(programme, gl.LINK_STATUS)) {
    const problem = gl.getProgramInfoLog(programme);
    gl.deleteProgram(programme);
    throw Error("Source effect shader failed to link. " + problem);
  }
  gl.useProgram(programme);
  const uniforms = [
    "plate",
    "subject",
    "room",
    "mode",
    "amount",
    "hasDistance",
    "time",
    "phase",
    "frame",
    "seed",
    "focus",
    "light",
    "size",
    "accent",
  ] as const;
  const location = Object.fromEntries(uniforms.map((name) => [name, gl.getUniformLocation(programme, name)])) as Record<
    (typeof uniforms)[number],
    WebGLUniformLocation | null
  >;
  const textures = (["plate", "subject", "room"] as const).map((name, slot) => {
    gl.activeTexture(gl.TEXTURE0 + slot);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
    for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.uniform1i(location[name], slot);
    return texture;
  });
  let wasLost = false;
  canvas.addEventListener("webglcontextlost", () => {
    wasLost = true;
  });
  const lastImages: Array<{ picture: WeakRef<Picture>; source: string } | undefined> = [];
  return {
    render(s: Stage, mode: LensMode, pose: LensPose) {
      if (wasLost || gl.isContextLost()) return false;
      const { width, height } = s.c.canvas;
      const w = Math.min(1080, width);
      const h = Math.min(1920, height);
      if (w !== canvas.width || h !== canvas.height) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      const setImage = (slot: number, image: Picture) => {
        const last = lastImages[slot];
        const uri = image instanceof HTMLImageElement ? image.currentSrc : "";
        if (uri && image === last?.picture.deref() && uri === last.source) return;
        gl.activeTexture(gl.TEXTURE0 + slot);
        gl.bindTexture(gl.TEXTURE_2D, textures[slot]!);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        lastImages[slot] = uri ? { picture: new WeakRef(image), source: uri } : undefined;
      };
      setImage(0, s.plate);
      if (mode === "light-wrap" || mode === "depth-fog" || mode === "disintegration") setImage(1, s.subject);
      if (mode === "disintegration") setImage(2, s.room);
      if (mode === "depth-fog" && s.depthMap) setImage(2, s.depthMap);
      gl.uniform1i(location.hasDistance, s.depthMap ? 1 : 0);
      gl.uniform1i(location.mode, lensModes.indexOf(mode));
      gl.uniform1f(location.amount, pose.amount);
      gl.uniform1f(location.time, pose.t);
      gl.uniform1f(location.phase, pose.signed);
      gl.uniform1f(location.frame, pose.frame);
      gl.uniform1f(location.seed, pose.seed);
      gl.uniform2f(location.focus, s.p.focusX, s.p.focusY);
      gl.uniform2f(location.light, pose.lightX, pose.lightY);
      gl.uniform2f(location.size, w, h);
      const [r, g, b] = [1, 3, 5].map((n) => Number.parseInt(s.p.accent.slice(n, n + 2), 16) / 255);
      gl.uniform3f(location.accent, r!, g!, b!);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      s.c.drawImage(canvas, 0, 0, W, H);
      return !gl.isContextLost();
    },
  };
}

// Composite each pass synchronously so one context can serve all mounted shots in the renderer.
let pass: ReturnType<typeof createPass> | undefined;
function trails(s: Stage, amount: number) {
  s.image(s.plate);
  if (amount === 0 || s.photos.length === 0) return;
  for (let i = s.photos.length - 1; i >= 0; i--) {
    const delay = i + 1;
    const echoes = s.photos[i]!;
    const spread = delay * amount;
    saved(s.c, () => {
      s.c.filter = `saturate(${Math.max(0.28, 1 - delay * 0.17)}) hue-rotate(${delay * -13}deg)`;
      s.image(
        echoes,
        1 + spread * 0.008,
        spread * 13,
        -spread * 2.2,
        delay > 2 ? delay * 0.28 : 0,
        (amount * 0.38) / delay ** 0.38,
      );
    });
  }
  s.image(s.subject);
}

export function drawLens(s: Stage, mode: LensMode, strength = 1, backend: "auto" | "canvas" = "auto") {
  const pose = lensPose(mode, s.t, s.frame, s.p.seed, strength);
  if (!pose.amount) return s.image(s.plate);
  if (mode === "motion-trails") return trails(s, pose.amount);

  if (backend === "auto") {
    if (pass === undefined) pass = createPass();
    if (pass?.render(s, mode, pose)) return;
  }
  fallbackLens(s, mode, pose);
}

export const lensDraw = Object.fromEntries(lensModes.map((mode) => [mode, (s: Stage) => drawLens(s, mode)])) as Record<
  LensMode,
  Draw
>;
