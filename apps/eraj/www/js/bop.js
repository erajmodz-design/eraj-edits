/* Голова (owner 2026-12-05, «кивок на бит», like the CapCut head-bop trick): the user puts a dot on the neck; the part
 * of the picture above it (a soft circle = the head) nods / tilts around the neck on every beat while the body stays.
 * One WebGL pass bends the picture (inverse mapping, soft edge, no tear). Works while playing (cheap) and in the export.
 * item.bop = { on, x, y (neck, parts of the picture), r (head size, part of the picture height), kind nod|tilt|both,
 *   amt (degrees), body 0-100 (small bounce of the whole picture), every 1|2 (every beat / every second beat) }.
 * Beats = the «Биты» marks on the music; with none, 120 BPM so the preview still moves. */
export const BOP_DEF = { on: 1, x: 0.5, y: 0.42, r: 0.16, kind: "nod", amt: 10, body: 30, every: 1 };
export const bopOn = (l) => !!l?.bop?.on && l.type === "media";

/** strength 0..1 at timeline second t: fast hit on the beat, softer way back before the next one; sign alternates */
export function bopEnv(t, beats, every = 1) {
  let list = beats?.length ? beats : null;
  let b0, b1, idx;
  if (list) {
    if (every === 2) list = list.filter((_, i) => i % 2 === 0);
    let lo = 0, hi = list.length - 1;
    if (t < list[0]) return { e: 0, s: 1 };
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (list[m] <= t) lo = m; else hi = m - 1; }
    idx = lo; b0 = list[lo]; b1 = list[lo + 1] ?? b0 + (lo ? list[lo] - list[lo - 1] : 0.5);
  } else { const g = 0.5 * every; idx = Math.floor(t / g); b0 = idx * g; b1 = b0 + g; }
  const gap = Math.max(0.12, b1 - b0), x = t - b0, atk = Math.min(0.07, gap * 0.2), back = Math.min(0.5, gap * 0.85);
  let e;
  if (x < atk) { const u = x / atk; e = 1 - (1 - u) * (1 - u) * (1 - u); }   // cubic-out hit
  else if (x < back) { const u = (x - atk) / (back - atk); e = 1 - u * u * (3 - 2 * u); }
  else e = 0;
  return { e, s: idx % 2 ? -1 : 1 };
}

const VS = `attribute vec2 p; varying vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p.x, -p.y, 0.0, 1.0); }`;
const FS = `precision mediump float;
varying vec2 uv; uniform sampler2D img; uniform vec2 neck; uniform float r, ang, nod, ar, body;
void main() {
  vec2 p = uv; p.y -= body;                                     // Тело: the whole picture bounces a little
  vec2 q = vec2((p.x - neck.x) * ar, p.y - neck.y);            // square units, neck at 0
  vec2 hc = vec2(0.0, -r * 0.9);                               // head centre above the neck
  float d = length(q - hc);
  float w = 1.0 - smoothstep(r * 0.95, r * 1.9, d);            // head = full, fades out around it
  w *= smoothstep(-r * 0.55, r * 0.25, -q.y + r * 0.1);        // below the neck: body stays
  float a = -ang * w;
  vec2 s = vec2(cos(a) * q.x - sin(a) * q.y, sin(a) * q.x + cos(a) * q.y);
  s.y -= nod * w * r;                                          // Кивок: the head dips towards the chest
  s.y = mix(s.y, s.y * (1.0 + nod * 0.6), w * step(s.y, 0.0)); // and squashes a little
  vec2 src = vec2(s.x / ar + neck.x, s.y + neck.y);
  gl_FragColor = texture2D(img, clamp(src, 0.0, 1.0));
}`;
let gl = null, cv = null, U = {}, broken = false;
function init() {
  cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(2, 2) : document.createElement("canvas");
  gl = cv.getContext("webgl", { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
  if (!gl) { broken = true; return; }
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
  for (const n of ["neck", "r", "ang", "nod", "ar", "body"]) U[n] = gl.getUniformLocation(prog, n);
}

const copies = new Map();   // one picture per layer: two bopping layers never share the GL canvas
/** src { img, w, h } -> bent picture for timeline second t; key = layer id */
export function bopFrame(src, bop, t, beats, key, maxSide = 1280) {
  if (broken || !src?.img || !bop) return src;
  const { e, s } = bopEnv(t, beats, bop.every || 1);
  if (e < 0.003) return src;
  try {
    if (!gl) init();
    if (broken) return src;
    const w = src.w || src.img.width, h = src.h || src.img.height, k = Math.min(1, maxSide / Math.max(w, h));
    const ow = Math.max(2, Math.round(w * k)), oh = Math.max(2, Math.round(h * k));
    if (cv.width !== ow || cv.height !== oh) { cv.width = ow; cv.height = oh; }
    gl.viewport(0, 0, ow, oh);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src.img);
    const amt = (Math.max(0, Math.min(30, bop.amt ?? 10)) * Math.PI) / 180, kind = bop.kind || "nod";
    const tilt = kind === "tilt" ? amt * s : kind === "both" ? amt * 0.7 * s : 0;
    const nod = kind === "tilt" ? 0 : (amt / 0.52) * 0.22;   // 30° = a deep nod
    gl.uniform2f(U.neck, bop.x ?? 0.5, bop.y ?? 0.42); gl.uniform1f(U.r, Math.max(0.04, Math.min(0.5, bop.r ?? 0.16)));
    gl.uniform1f(U.ang, tilt * e); gl.uniform1f(U.nod, nod * e); gl.uniform1f(U.ar, w / h);
    gl.uniform1f(U.body, (Math.max(0, Math.min(100, bop.body ?? 30)) / 100) * 0.012 * e);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    let c = copies.get(key);
    if (!c) { c = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(ow, oh) : document.createElement("canvas"); copies.set(key, c); while (copies.size > 8) copies.delete(copies.keys().next().value); }
    if (c.width !== ow || c.height !== oh) { c.width = ow; c.height = oh; }
    const x = c.getContext("2d"); x.clearRect(0, 0, ow, oh); x.drawImage(cv, 0, 0);
    return { img: c, w: ow, h: oh };
  } catch (err) { console.error(err); broken = true; return src; }
}
