import type { OpticalProps } from "./plan";
import { header, screen, finish, screenFragment, noise } from "./common";
import { terrainFragment, terrainVertex } from "./terrain";
import { particleFragment, particleVertex } from "./constellation";
import { seeds, particleCount } from "./seeds";
import * as surfaces from "./surfaces";
import { organic } from "./nacre";
const fields = { ...surfaces, organic };
const rgb = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);

function programme(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const p = gl.createProgram()!;
  for (const [kind, body] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, header + body);
    gl.compileShader(shader);
    const problem = gl.getShaderInfoLog(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      gl.deleteProgram(p);
      throw Error("Optical shader failed: " + problem);
    }
    gl.attachShader(p, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(p);
    gl.deleteProgram(p);
    throw Error("Optical link failed: " + info);
  }
  return p;
}

function glyph(p: OpticalProps, w: number, h: number, font: string) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#000";
  pen.fillRect(0, 0, w, h);
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.font = 'bold 240px "' + font + '",sans-serif';
  const size = Math.min(0.55 * h, (240 * w * 0.79) / Math.max(1, pen.measureText(p.label).width));
  pen.font = "bold " + size + 'px "' + font + '",sans-serif';
  pen.fillStyle = "#fff";
  pen.translate(0, h);
  pen.scale(1, -1);
  pen.fillText(p.label, w * 0.5, h * 0.5);
  return canvas;
}

/** Allocation happens once per mounted treatment. No feedback texture or mutable clock survives a seek. */
export function makePass(canvas: HTMLCanvasElement, p: OpticalProps, font: string, points?: Uint32Array) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw Error("Optical treatments need WebGL 2. Render with --gl angle or use a pre-rendered plate.");
  const { width: w, height: h } = canvas;
  const { kind } = p;
  if (kind === "glass") throw Error("Glass requires the physical renderer");
  const terrain = kind === "terrain",
    particles = kind === "particles";
  const main = terrain
    ? programme(gl, noise + terrainVertex, noise + terrainFragment)
    : particles
      ? programme(gl, particleVertex, particleFragment)
      : programme(gl, screen, screenFragment(fields[kind], kind === "type"));
  const post = programme(gl, screen, finish);
  const fb = gl.createFramebuffer(),
    tex = gl.createTexture(),
    depth = gl.createRenderbuffer(),
    buf = gl.createBuffer();
  const text = gl.createTexture();
  const dispose = () => {
    gl.deleteFramebuffer(fb);
    gl.deleteRenderbuffer(depth);
    gl.deleteTexture(tex);
    gl.deleteTexture(text);
    gl.deleteBuffer(buf);
    gl.deleteProgram(main);
    gl.deleteProgram(post);
  };
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, text);
  if (kind === "type") gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, glyph(p, w, h, font));
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  for (const d of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, d, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, Math.min(8, 1 + Math.floor(Math.log2(Math.max(w, h)))), gl.RGBA8, w, h);
  for (const d of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, d, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    dispose();
    throw Error("Optical framebuffer unavailable");
  }
  const n = p.quality === "master" ? 900 : 450;
  if (terrain) {
    const idx = new Uint32Array(n * n * 6);
    for (let y = 0, k = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * (n + 1) + x;
        idx.set([i, i + 1, i + n + 1, i + n + 1, i + 1, i + n + 2], k);
        k += 6;
      }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  }
  if (particles) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, points ? new Uint32Array(points) : seeds(p.seed), gl.STATIC_DRAW);
    gl.vertexAttribIPointer(0, 4, gl.UNSIGNED_INT, 0, 0);
  }
  gl.viewport(0, 0, w, h);

  const uniforms = (program: WebGLProgram, t: number, options: OpticalProps) => {
    gl.useProgram(program);
    const loc = (key: string) => gl.getUniformLocation(program, key);
    for (const [k, v] of Object.entries({
      u: t,
      aspect: w / h,
      seed: options.seed,
      zoom: options.scale,
      grain: options.grain,
      energy: options.energy,
      focus: options.focus,
    }))
      gl.uniform1f(loc(k), v);
    for (const k of ["accent", "body", "ground"] as const) gl.uniform3fv(loc(k), rgb(options[k]));
    gl.uniform2f(loc("size"), w, h);
    gl.uniform1i(loc("glyph"), 1);
    gl.uniform1i(loc("img"), 0);
    gl.uniform1i(loc("divisions"), n);
  };
  return {
    dispose,
    draw(t: number, options: OpticalProps) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      const [r, g, b] = rgb(options.ground);
      gl.clearColor(r, g, b, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      uniforms(main, t, options);
      if (terrain) gl.drawElements(gl.TRIANGLES, n * n * 6, gl.UNSIGNED_INT, 0);
      else if (particles) {
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.enableVertexAttribArray(0);
        gl.drawArrays(gl.POINTS, 0, p.quality === "master" ? particleCount : particleCount / 2);
        gl.disableVertexAttribArray(0);
        gl.disable(gl.BLEND);
      } else gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.DEPTH_TEST);
      gl.generateMipmap(gl.TEXTURE_2D);
      uniforms(post, t, options);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (gl.isContextLost()) throw Error("Lost the optical render context");
    },
  };
}
