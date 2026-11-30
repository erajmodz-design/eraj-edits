/* Own colour engine (WebGL) for Настроить: the settings a canvas CSS filter cannot do (CapCut-like list).
 * One shared GL canvas; applyGL() runs the shader on a picture and returns that canvas to drawImage() at once.
 * Works the same in the preview and in the export (OffscreenCanvas). Values are -100..100 (or 0..100). */

export const GL_KEYS = ["vibrance", "sharpen", "clarity", "highlights", "shadows", "whites", "blacks", "temp", "tint", "fade", "vignette", "grain"];
/* Кривые: points [[x, y], ...] in 0..1 per channel (rgb = all, then r, g, b), like CapCut. */
export const CURVE_CH = ["rgb", "r", "g", "b"];
const curveOn = (pts) => Array.isArray(pts) && pts.some(([x, y]) => Math.abs(x - y) > 0.002);
export const curvesOn = (cv) => !!cv && CURVE_CH.some((k) => curveOn(cv[k]));
/* HSL: 8 colours (hue centres in degrees), each [тон, насыщенность, яркость] in -100..100, like CapCut. */
export const HSL_COLORS = [["red", 0, "#d4574e"], ["orange", 30, "#d9894a"], ["yellow", 58, "#d8c35a"], ["green", 120, "#8fb36b"],
  ["cyan", 180, "#6fb5b5"], ["blue", 225, "#6f8fc4"], ["purple", 275, "#9a7cc4"], ["magenta", 320, "#c27aa8"]];
export const hslOn = (h) => !!h && Object.values(h).some((v) => v && v.some((x) => x));
export const needsGL = (a) => !!a && (GL_KEYS.some((k) => a[k]) || curvesOn(a.curves) || hslOn(a.hsl));

/** Smooth curve through the points that never overshoots (monotone cubic), sampled at x (0..1). */
export function curveFn(pts) {
  const P = (pts && pts.length >= 2 ? pts : [[0, 0], [1, 1]]).slice().sort((a, b) => a[0] - b[0]);
  const n = P.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / Math.max(1e-6, P[i + 1][0] - P[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= P[0][0]) return P[0][1];
    if (x >= P[n - 1][0]) return P[n - 1][1];
    let i = 0; while (x > P[i + 1][0]) i++;
    const h = P[i + 1][0] - P[i][0], t = (x - P[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * P[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * P[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}
const lutCache = new Map();
function lutOf(cv) {
  const key = JSON.stringify(cv);
  if (lutCache.has(key)) return lutCache.get(key);
  const f = Object.fromEntries(CURVE_CH.map((k) => [k, curveFn(cv[k])]));
  const out = new Uint8Array(256 * 4);
  const cl = (v) => Math.max(0, Math.min(1, v));
  for (let i = 0; i < 256; i++) {
    const v = cl(f.rgb(i / 255));
    out[i * 4] = Math.round(cl(f.r(v)) * 255); out[i * 4 + 1] = Math.round(cl(f.g(v)) * 255); out[i * 4 + 2] = Math.round(cl(f.b(v)) * 255); out[i * 4 + 3] = 255;
  }
  if (lutCache.size > 40) lutCache.clear();
  lutCache.set(key, out);
  return out;
}

const VS = `attribute vec2 p; varying vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
const FS = `precision mediump float;
varying vec2 uv; uniform sampler2D tx; uniform sampler2D lut; uniform vec2 px;
uniform float vib, shp, clr, hi, sh, wh, bl, tmp, tnt, fad, vig, grn, seed, useLut, useHsl;
uniform vec3 hsl[8]; uniform float hc[8];
vec3 rgb2hsv(vec3 c) { vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); float e = 1.0e-10;
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x); }
vec3 hsv2rgb(vec3 c) { vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0); return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y); }
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void main() {
  vec4 s = texture2D(tx, uv);
  vec3 c = s.rgb;
  if (shp != 0.0) {
    vec3 b = (texture2D(tx, uv + vec2(px.x, 0.0)).rgb + texture2D(tx, uv - vec2(px.x, 0.0)).rgb
            + texture2D(tx, uv + vec2(0.0, px.y)).rgb + texture2D(tx, uv - vec2(0.0, px.y)).rgb) * 0.25;
    c += (c - b) * shp * 2.0;
  }
  if (clr != 0.0) {
    vec2 r = px * 7.0;
    vec3 b = (texture2D(tx, uv + vec2(r.x, 0.0)).rgb + texture2D(tx, uv - vec2(r.x, 0.0)).rgb + texture2D(tx, uv + vec2(0.0, r.y)).rgb
            + texture2D(tx, uv - vec2(0.0, r.y)).rgb + texture2D(tx, uv + r).rgb + texture2D(tx, uv - r).rgb
            + texture2D(tx, uv + vec2(r.x, -r.y)).rgb + texture2D(tx, uv + vec2(-r.x, r.y)).rgb) * 0.125;
    float L = lum(c);
    c += (c - b) * clr * (1.0 - abs(L - 0.5) * 1.6);
  }
  float L = lum(c);
  float wHi = smoothstep(0.45, 1.0, L), wSh = 1.0 - smoothstep(0.0, 0.55, L);
  c += hi * 0.28 * wHi;
  c += sh * 0.28 * wSh;
  c = mix(c, c * (1.0 + wh * 0.35), smoothstep(0.55, 1.0, L));
  c += bl * 0.14 * (1.0 - smoothstep(0.0, 0.4, L));
  c.r += tmp * 0.10; c.b -= tmp * 0.10;
  c.g -= tnt * 0.08; c.r += tnt * 0.03; c.b += tnt * 0.03;
  if (vib != 0.0) {
    float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
    float k = vib * (1.0 - (mx - mn)) * 1.2;
    c = mix(vec3(lum(c)), c, 1.0 + k);
  }
  if (fad != 0.0) c = c * (1.0 - fad * 0.32) + fad * 0.13;
  if (vig != 0.0) { float d = distance(uv, vec2(0.5)) * 1.414; c *= 1.0 - vig * 0.8 * smoothstep(0.5, 1.15, d); }
  if (grn != 0.0) { float n = fract(sin(dot(uv * 1000.0 + seed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; c += n * grn * 0.22; }
  c = clamp(c, 0.0, 1.0);
  if (useHsl > 0.5) {
    vec3 v = rgb2hsv(c); vec3 acc = vec3(0.0);
    float gate = smoothstep(0.04, 0.22, v.y);   // greys and whites stay as they are
    float ws = 0.0;   // weights add up to 1: every hue fully belongs to its nearest colours
    for (int i = 0; i < 8; i++) { float d = abs(v.x - hc[i]); d = min(d, 1.0 - d); float w = max(0.0, 1.0 - d / 0.14); w *= w; acc += hsl[i] * w; ws += w; }
    acc = acc / max(ws, 1e-4) * gate;
    v.x = fract(v.x + acc.x * 0.083);
    v.y = clamp(v.y * (1.0 + acc.y), 0.0, 1.0);
    v.z = clamp(v.z * (1.0 + acc.z * 0.6), 0.0, 1.0);
    c = hsv2rgb(v);
  }
  if (useLut > 0.5) c = vec3(texture2D(lut, vec2(c.r * 0.996 + 0.002, 0.5)).r, texture2D(lut, vec2(c.g * 0.996 + 0.002, 0.5)).g, texture2D(lut, vec2(c.b * 0.996 + 0.002, 0.5)).b);
  gl_FragColor = vec4(c, s.a);
}`;

let gl = null, cv = null, prog = null, U = {}, broken = false, lutTex = null;

function init() {
  cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(2, 2) : document.createElement("canvas");
  gl = cv.getContext("webgl", { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
  if (!gl) { broken = true; return; }
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog); gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  lutTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lutTex);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform1i(gl.getUniformLocation(prog, "tx"), 0); gl.uniform1i(gl.getUniformLocation(prog, "lut"), 1);
  U.hsl = gl.getUniformLocation(prog, "hsl"); U.hc = gl.getUniformLocation(prog, "hc");
  gl.uniform1fv(U.hc, new Float32Array(HSL_COLORS.map(([, deg]) => deg / 360)));
  for (const n of ["useHsl", "useLut", "px", "vib", "shp", "clr", "hi", "sh", "wh", "bl", "tmp", "tnt", "fad", "vig", "grn", "seed"]) U[n] = gl.getUniformLocation(prog, n);
}

/** Runs the colour shader on `src` (image, video, canvas) at w×h; returns the GL canvas, or null if WebGL is missing. */
export function applyGL(src, w, h, a, seed = 0) {
  if (broken) return null;
  try {
    if (!gl) init();
    if (broken) return null;
    w = Math.max(1, Math.min(2048, Math.round(w))); h = Math.max(1, Math.min(2048, Math.round(h)));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    const v = (k) => (a[k] || 0) / 100;
    gl.uniform2f(U.px, 1 / w, 1 / h);
    gl.uniform1f(U.vib, v("vibrance")); gl.uniform1f(U.shp, v("sharpen")); gl.uniform1f(U.clr, v("clarity"));
    gl.uniform1f(U.hi, v("highlights")); gl.uniform1f(U.sh, v("shadows")); gl.uniform1f(U.wh, v("whites")); gl.uniform1f(U.bl, v("blacks"));
    gl.uniform1f(U.tmp, v("temp")); gl.uniform1f(U.tnt, v("tint")); gl.uniform1f(U.fad, v("fade"));
    const hOn = hslOn(a.hsl);
    gl.uniform1f(U.useHsl, hOn ? 1 : 0);
    if (hOn) gl.uniform3fv(U.hsl, new Float32Array(HSL_COLORS.flatMap(([k]) => (a.hsl[k] || [0, 0, 0]).map((x) => x / 100))));
    const lutOn = curvesOn(a.curves);
    gl.uniform1f(U.useLut, lutOn ? 1 : 0);
    if (lutOn) {
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, lutOf(a.curves));
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.uniform1f(U.vig, v("vignette")); gl.uniform1f(U.grn, v("grain")); gl.uniform1f(U.seed, seed % 97);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return cv;
  } catch (err) { console.error(err); broken = true; return null; }
}
