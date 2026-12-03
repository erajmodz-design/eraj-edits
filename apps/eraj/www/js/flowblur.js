/* Моушн-блюр «Внутри» (owner 2026-12-03, like RSMB in After Effects): smears what MOVES INSIDE the video, not the layer.
 * 1) motion between this frame and the next one: block matching on small grey copies (CPU, ~10 ms),
 *    flat areas take their neighbours' motion, then the field is smoothed;
 * 2) a WebGL shader averages 14 samples of the frame along each pixel's own motion, scaled by the shutter.
 * Used on pause (preview) and in the export; never while playing (owner: blur lagged). */

const GW = 112;          // width of the grey copies the motion is measured on
const B = 6, R = 7;      // block size and search radius (grey pixels)

let gl = null, cv = null, prog = null, U = {}, texImg = null, texFlow = null, broken = false;
let grey = null;

function greyOf(img, w, h, gw, gh) {
  grey ??= typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(gw, gh) : document.createElement("canvas");
  if (grey.width !== gw || grey.height !== gh) { grey.width = gw; grey.height = gh; }
  const x = grey.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, gw, gh);
  const d = x.getImageData(0, 0, gw, gh).data, out = new Float32Array(gw * gh);
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  return out;
}

/** Motion field from A to B: Float32Array [vx, vy] per block, in grey pixels; bw × bh blocks. */
function flowField(a, b, gw, gh) {
  const bw = Math.floor(gw / B), bh = Math.floor(gh / B), v = new Float32Array(bw * bh * 2), conf = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    const x0 = bx * B, y0 = by * B;
    let best = Infinity, bdx = 0, bdy = 0, zero = 0, mean = 0, varr = 0;
    for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) mean += a[(y0 + y) * gw + x0 + x];
    mean /= B * B;
    for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) { const d = a[(y0 + y) * gw + x0 + x] - mean; varr += d * d; }
    for (let dy = -R; dy <= R; dy++) {
      if (y0 + dy < 0 || y0 + dy + B > gh) continue;
      for (let dx = -R; dx <= R; dx++) {
        if (x0 + dx < 0 || x0 + dx + B > gw) continue;
        let s = 0;
        for (let y = 0; y < B && s < best; y++) {
          const ra = (y0 + y) * gw + x0, rb = (y0 + dy + y) * gw + x0 + dx;
          for (let x = 0; x < B; x++) s += Math.abs(a[ra + x] - b[rb + x]);
        }
        s += (Math.abs(dx) + Math.abs(dy)) * 0.6;   // tiny bias to the smallest motion: no jitter on noise
        if (dx === 0 && dy === 0) zero = s;
        if (s < best) { best = s; bdx = dx; bdy = dy; }
      }
    }
    const i = by * bw + bx;
    v[i * 2] = bdx; v[i * 2 + 1] = bdy;
    conf[i] = varr > B * B * 25 && best < zero * 0.85 ? 1 : (varr > B * B * 25 ? 0.6 : 0.05);   // flat block: trust neighbours
  }
  // smooth: weighted 3×3 average, twice
  for (let pass = 0; pass < 2; pass++) {
    const o = new Float32Array(v.length);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      let sx = 0, sy = 0, sw = 0;
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        const yy = y + j, xx = x + k; if (yy < 0 || xx < 0 || yy >= bh || xx >= bw) continue;
        const n = yy * bw + xx, w = conf[n] * (j || k ? 1 : 2);
        sx += v[n * 2] * w; sy += v[n * 2 + 1] * w; sw += w;
      }
      const i = y * bw + x; o[i * 2] = sw ? sx / sw : 0; o[i * 2 + 1] = sw ? sy / sw : 0;
    }
    v.set(o);
  }
  return { v, bw, bh };
}

const VS = `attribute vec2 p; varying vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p.x, -p.y, 0.0, 1.0); }`;
const FS = `precision mediump float;
varying vec2 uv; uniform sampler2D img; uniform sampler2D flow; uniform vec2 scale; uniform float a0, a1;
void main() {
  vec2 v = (texture2D(flow, uv).rg - 0.5) * scale;   // this pixel's motion to the next frame, in uv
  vec4 acc = vec4(0.0);
  for (int i = 0; i < 14; i++) { float s = mix(a0, a1, (float(i) + 0.5) / 14.0); acc += texture2D(img, clamp(uv - v * s, 0.0, 1.0)); }
  gl_FragColor = acc / 14.0;
}`;
const RANGE = 16;   // flow texture stores -16..16 grey px

function init() {
  cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(2, 2) : document.createElement("canvas");
  gl = cv.getContext("webgl", { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
  if (!gl) { broken = true; return; }
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const mk = (unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    return t; };
  texImg = mk(0); texFlow = mk(1);
  gl.uniform1i(gl.getUniformLocation(prog, "img"), 0); gl.uniform1i(gl.getUniformLocation(prog, "flow"), 1);
  for (const n of ["scale", "a0", "a1"]) U[n] = gl.getUniformLocation(prog, n);
}

/**
 * Picture `a` ({ img, w, h }) smeared along the motion towards `b` (the next frame).
 * k = shutter part of one frame (0..1+), phase "back" | "center" | "fwd". Returns { img: canvas, w, h } or `a`.
 */
export function innerBlur(a, b, k, phase = "center") {
  if (broken || !a?.img || !b?.img || k < 0.02) return a;
  try {
    if (!gl) init();
    if (broken) return a;
    const w = a.w || a.img.width, h = a.h || a.img.height;
    const gw = GW, gh = Math.max(B * 2, Math.round((GW * h) / w));
    const f = flowField(greyOf(a.img, w, h, gw, gh), greyOf(b.img, b.w || w, b.h || h, gw, gh), gw, gh);
    const px = new Uint8Array(f.bw * f.bh * 4);
    let moving = 0;
    for (let i = 0; i < f.bw * f.bh; i++) {
      const vx = f.v[i * 2], vy = f.v[i * 2 + 1];
      if (Math.abs(vx) + Math.abs(vy) > 0.3) moving++;
      px[i * 4] = Math.round(Math.max(0, Math.min(255, 127.5 + (vx / RANGE) * 127.5)));
      px[i * 4 + 1] = Math.round(Math.max(0, Math.min(255, 127.5 + (vy / RANGE) * 127.5)));
      px[i * 4 + 3] = 255;
    }
    if (!moving) return a;   // nothing moves: the frame as it is
    const ow = Math.min(2048, Math.round(w)), oh = Math.min(2048, Math.round(h));
    if (cv.width !== ow || cv.height !== oh) { cv.width = ow; cv.height = oh; }
    gl.viewport(0, 0, ow, oh);
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, f.bw, f.bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, a.img);
    // grey px -> uv: the field's 0..1 colour maps to -RANGE..RANGE grey pixels
    gl.uniform2f(U.scale, (2 * RANGE) / gw, (2 * RANGE) / gh);
    const [s0, s1] = phase === "back" ? [-k, 0] : phase === "fwd" ? [0, k] : [-k / 2, k / 2];   // uv - v*s: s<0 = where it was before
    gl.uniform1f(U.a0, s0); gl.uniform1f(U.a1, s1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return { img: cv, w: ow, h: oh };
  } catch (err) { console.error(err); broken = true; return a; }
}
