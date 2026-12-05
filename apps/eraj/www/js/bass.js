/* «Бас» (owner 2026-12-05, from a TikTok bass visualizer he sent): the cut part of the picture (a zone like in Вайб, or the
 * whole object) grows out with the music - ears / spikes / wave / pulse made by stretching its own edge outwards - with
 * white neon outlines of the last moments behind the edge (the trail), and a shake + zoom punch on every beat.
 * The music is read once (decodeAudioData) into 24 bands at 30 frames a second; one WebGL pass draws a frame.
 * item.bass = { on, whole: 0|1, zones: [{ sh, b, pts, m, px, py, trk }] (one zone), form: ears|spikes|wave|pulse, amt 0-100,
 *   color "#rrggbb", neon 0-100, trail 0-6, glow 0-100, shake 0-100, zoom 0-100, tpl } */
import { zoneMask, zoneMove } from "./bop.js";

export const BASS_FORMS = [["ears", "Уши"], ["spikes", "Шипы"], ["wave", "Волна"], ["pulse", "Пульс"]];
export const BASS_COLORS = ["#ffffff", "#8fb4ff", "#3df5ff", "#b84dff", "#ff1f3d", "#ff7a1a", "#ffd23f", "#3dff7a"];
export const BASS_DEF = { on: 1, whole: 0, form: "ears", amt: 70, color: "#8fb4ff", neon: 70, trail: 4, glow: 60, shake: 50, zoom: 40,
  zones: [{ sh: "oval", b: [0.3, 0.32, 0.7, 0.55], px: 0.5, py: 0.55 }] };
/* templates (owner: «шаблоны»): name, settings */
export const BASS_TPL = [
  ["rabbit", "Кролик", { form: "ears", amt: 75, color: "#8fb4ff", neon: 75, trail: 4, glow: 60, shake: 55, zoom: 40 }],
  ["hedge", "Ёж", { form: "spikes", amt: 60, color: "#ffffff", neon: 80, trail: 3, glow: 50, shake: 45, zoom: 30 }],
  ["wave", "Волна", { form: "wave", amt: 55, color: "#3df5ff", neon: 65, trail: 5, glow: 70, shake: 30, zoom: 35 }],
  ["pulse", "Пульс", { form: "pulse", amt: 50, color: "#b84dff", neon: 60, trail: 6, glow: 80, shake: 25, zoom: 60 }],
  ["fire", "Огонь", { form: "spikes", amt: 80, color: "#ff7a1a", neon: 85, trail: 5, glow: 75, shake: 70, zoom: 45 }],
  ["blood", "Кровь", { form: "ears", amt: 90, color: "#ff1f3d", neon: 90, trail: 3, glow: 60, shake: 80, zoom: 50 }],
  ["calm", "Тихо", { form: "wave", amt: 30, color: "#ffffff", neon: 45, trail: 2, glow: 40, shake: 0, zoom: 15 }],
];
export const bassOn = (l) => !!l?.bass?.on && l.type === "media";

/* ---------- the music: 24 bands, 30 frames a second, 0..1 ---------- */
const NB = 24, SFPS = 30;
const specs = new Map();   // mediaId -> { fps, n, d: Float32Array } | Promise
let onReady = null;
export function setBassRedraw(fn) { onReady = fn; }
function fft(re, im) {   // in place, length a power of two
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const p = i + k, q = p + len / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr;
        re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}
export function analyse(buf) {
  const sr = buf.sampleRate, ch = buf.getChannelData(0), N = 1024, hop = sr / SFPS, n = Math.max(1, Math.floor(ch.length / hop));
  const edges = Array.from({ length: NB + 1 }, (_, i) => Math.max(1, Math.round((40 * Math.pow(8000 / 40, i / NB) * N) / sr)));
  const win = new Float32Array(N).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  const re = new Float32Array(N), im = new Float32Array(N), d = new Float32Array(n * NB);
  for (let f = 0; f < n; f++) {
    const o = Math.floor(f * hop - N / 2);
    for (let i = 0; i < N; i++) { const j = o + i; re[i] = j >= 0 && j < ch.length ? ch[j] * win[i] : 0; im[i] = 0; }
    fft(re, im);
    for (let b = 0; b < NB; b++) {
      let s = 0; const a = edges[b], z = Math.max(a + 1, edges[b + 1]);
      for (let k = a; k < z; k++) s += Math.hypot(re[k], im[k]);
      d[f * NB + b] = Math.log1p(s / (z - a));
    }
  }
  for (let b = 0; b < NB; b++) {   // each band to 0..1 between its quiet floor and its loud top
    const v = []; for (let f = 0; f < n; f += 3) v.push(d[f * NB + b]); v.sort((x, y) => x - y);
    const lo = v[Math.floor(v.length * 0.2)] || 0, hi = v[Math.floor(v.length * 0.98)] || 1;
    for (let f = 0; f < n; f++) d[f * NB + b] = Math.max(0, Math.min(1, (d[f * NB + b] - lo) / (hi - lo || 1)));
  }
  for (let b = 0; b < NB; b++) {   // fast up, slow down: shapes do not flicker
    let prev = 0; for (let f = 0; f < n; f++) { const i = f * NB + b; prev = Math.max(d[i], prev * 0.86); d[i] = prev; }
  }
  return { fps: SFPS, n, d };
}
/** starts reading the music once; null until ready */
export function bassSpec(mediaId, urlFn) {
  const s = specs.get(mediaId);
  if (s && !(s instanceof Promise)) return s;
  if (!s && urlFn) {
    const p = (async () => {
      try {
        const data = await (await fetch(await urlFn(mediaId))).arrayBuffer();
        const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext, ac = new AC(1, 22050, 22050);
        const r = analyse(await ac.decodeAudioData(data));
        specs.set(mediaId, r); onReady?.(); return r;
      } catch (err) { console.error("bass: music not read", err); specs.set(mediaId, { fps: SFPS, n: 0, d: new Float32Array(0) }); return null; }
    })();
    specs.set(mediaId, p);
  }
  return null;
}
/** for the export: waits until the music is read */
export async function bassSpecAsync(mediaId, urlFn) { bassSpec(mediaId, urlFn); const s = specs.get(mediaId); return s instanceof Promise ? await s : s; }
const bandsAt = (sp, s) => { const f = Math.max(0, Math.min(sp.n - 1, Math.round(s * sp.fps))), o = f * NB; return sp.d.subarray(o, o + NB); };

/* ---------- displacement per angle (64 steps, top -> bottom, mirrored left/right) ---------- */
const NA = 64, ROWS = 7;
function shapeRow(out, o, bands, form, beatE) {
  const bass = bands ? (bands[0] + bands[1] + bands[2] + bands[3]) / 4 : beatE, mid = bands ? (bands[6] + bands[8] + bands[10]) / 3 : beatE * 0.6;
  for (let i = 0; i < NA; i++) {
    const u = i / (NA - 1), th = u * Math.PI;   // 0 = top, PI = bottom
    let v;
    if (form === "ears") {
      const ear = Math.exp(-(((th - 0.42) / 0.16) ** 2)), side = Math.exp(-(((th - 1.75) / 0.3) ** 2));
      v = ear * (0.25 + 1.75 * bass) * bass + side * mid * 0.35 + (bands ? bands[Math.min(NB - 1, 4 + Math.floor(u * 14))] * 0.12 : 0);
    } else if (form === "spikes") {
      const k = Math.floor(u * 11), f = (u * 11) % 1, b = bands ? bands[Math.min(NB - 1, k * 2)] : beatE;
      v = Math.pow(Math.max(0, 1 - Math.abs(f - 0.5) * 2), 2.2) * b * 1.3;
    } else if (form === "wave") {
      const x = u * (NB - 1), a = Math.floor(x), f = x - a;
      v = bands ? (bands[a] * (1 - f) + bands[Math.min(NB - 1, a + 1)] * f) * 0.7 : beatE * 0.5 * (0.6 + 0.4 * Math.sin(u * 9));
    } else v = bass * 0.45;
    out[o + i] = Math.max(0, Math.min(255, Math.round(v * 140)));
  }
}

const VS = `attribute vec2 p; varying vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p.x, -p.y, 0.0, 1.0); }`;
const FS = `precision highp float;
varying vec2 uv; uniform sampler2D img, msk, spc; uniform vec2 c, shk, mc0, mc1; uniform float R, ar, amt, zm, neon, glow, trail, whole, mk;
uniform vec3 col;
float A(vec2 s) { vec2 m = mc0 + (s - mc1) / mk; float a = whole > 0.5 ? texture2D(img, s).a : smoothstep(0.32, 0.68, texture2D(msk, m).a);
  return (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0) ? 0.0 : a; }
vec2 toUv(vec2 q) { return c + vec2(q.x / ar, q.y); }
float srcD(float d, float D) { float r0 = R * 0.65; return d <= r0 ? d : r0 + (d - r0) * (R - r0) / (R - r0 + D * 0.7); }
void main() {
  vec2 p = c + (uv - c - shk) / zm;                                // beat: zoom punch + shake (the whole picture)
  vec2 q = vec2((p.x - c.x) * ar, p.y - c.y);
  float d = length(q); vec2 dir = d > 1e-5 ? q / d : vec2(0.0, -1.0);
  float u = acos(clamp(-dir.y, -1.0, 1.0)) / 3.14159265;          // 0 top .. 1 bottom, both sides alike
  float D0 = texture2D(spc, vec2(u, 0.5 / 7.0)).r * R * amt;
  vec2 s0 = toUv(dir * srcD(d, D0));
  float a0 = A(s0);
  vec4 base = texture2D(img, clamp(p, 0.0, 1.0));
  vec4 obj = texture2D(img, clamp(s0, 0.0, 1.0));
  vec3 rgb = mix(base.rgb, obj.rgb, a0);
  float alpha = max(base.a, a0 * obj.a);
  float e = 0.0, g = 0.0, px = 1.5 / 600.0;
  for (int i = 0; i < 7; i++) {                                    // the edge now and its echoes (older shapes pushed out)
    float fi = float(i); if (fi > trail) break;
    float Di = texture2D(spc, vec2(u, (fi + 0.5) / 7.0)).r * R * amt + fi * R * 0.09;
    float sd = srcD(d, Di), k = 1.0 - fi / (trail + 1.0);
    float ein = A(toUv(dir * (sd - px * 1.2))), eout = A(toUv(dir * (sd + px * 1.2)));
    float gin = A(toUv(dir * (sd - px * 6.0))), gout = A(toUv(dir * (sd + px * 6.0)));
    e += max(0.0, ein - eout) * k * (i == 0 ? 1.0 : 0.8);
    g += max(0.0, gin - gout) * k * (i == 0 ? 1.0 : 0.35);
  }
  vec3 core = mix(col, vec3(1.0), 0.55);
  rgb += core * clamp(e * 1.8, 0.0, 1.0) * neon + col * clamp(g, 0.0, 1.0) * glow * 0.55;
  alpha = max(alpha, clamp(e * neon + g * glow * 0.8, 0.0, 1.0));
  gl_FragColor = vec4(min(rgb, 1.0), alpha);
}`;
let gl = null, cv = null, U = {}, broken = false, tImg, tMsk, tSpc;
function init() {
  cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(2, 2) : document.createElement("canvas");
  gl = cv.getContext("webgl", { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
  if (!gl) { broken = true; return; }
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const tex = (unit) => { gl.activeTexture(gl.TEXTURE0 + unit); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    return t; };
  tSpc = tex(2); tMsk = tex(1); tImg = tex(0);
  for (const n of ["img", "msk", "spc", "c", "shk", "mc0", "mc1", "R", "ar", "amt", "zm", "neon", "glow", "trail", "whole", "mk", "col"]) U[n] = gl.getUniformLocation(prog, n);
  gl.uniform1i(U.img, 0); gl.uniform1i(U.msk, 1); gl.uniform1i(U.spc, 2);
}
const spcData = new Uint8Array(NA * ROWS);
const hex = (h) => [1, 3, 5].map((i) => parseInt((h || "#ffffff").slice(i, i + 2), 16) / 255 || 0);
const copies = new Map();
const rnd = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

/**
 * src { img, w, h } -> the bass frame. t = timeline second; ms = music second (null = no music); spec = bassSpec(...) or null;
 * beat = { e, s } from bopEnv (shake/zoom); st = the layer's source second (zone track); key = layer id.
 */
export function bassFrame(src, B, { ms, spec, beat, st, key, maxSide = 1280 }) {
  if (broken || !src?.img || !B) return src;
  try {
    if (!gl) init();
    if (broken) return src;
    const w = src.w || src.img.width, h = src.h || src.img.height, k = Math.min(1, maxSide / Math.max(w, h));
    const ow = Math.max(2, Math.round(w * k)), oh = Math.max(2, Math.round(h * k)), ar = w / h;
    if (cv.width !== ow || cv.height !== oh) { cv.width = ow; cv.height = oh; }
    gl.viewport(0, 0, ow, oh);
    const sp = spec?.n ? spec : null, be = beat?.e || 0;
    for (let r = 0; r < ROWS; r++) shapeRow(spcData, r * NA, sp && ms != null ? bandsAt(sp, ms - r * 0.045) : null, B.form || "ears", sp ? 0 : be * Math.pow(0.8, r));
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tSpc);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, NA, ROWS, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, spcData);
    const whole = !!B.whole, z = B.zones?.[0] || BASS_DEF.zones[0];
    let cx = 0.5, cy = 0.5, R = 0.36 * Math.min(1, ar), mv = null;
    if (!whole) {
      const m = zoneMask(z); if (!m) return src;
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tMsk); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, m);
      mv = zoneMove(z, st);
      const kk = mv ? mv.k : 1, c0 = [(z.b[0] + z.b[2]) / 2, (z.b[1] + z.b[3]) / 2];
      [cx, cy] = mv ? [mv.c1[0] + (c0[0] - mv.c0[0]) * kk, mv.c1[1] + (c0[1] - mv.c0[1]) * kk] : c0;
      R = (Math.max((z.b[2] - z.b[0]) * ar, z.b[3] - z.b[1]) / 2) * kk;
    }
    gl.uniform2f(U.mc0, mv ? mv.c0[0] : 0, mv ? mv.c0[1] : 0); gl.uniform2f(U.mc1, mv ? mv.c1[0] : 0, mv ? mv.c1[1] : 0); gl.uniform1f(U.mk, mv ? mv.k : 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tImg); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src.img);
    const sh = ((B.shake ?? 50) / 100) * 0.035 * be, n = Math.floor((ms ?? 0) * 30);
    gl.uniform2f(U.c, cx, cy); gl.uniform2f(U.shk, (rnd(n) - 0.5) * 2 * sh / ar, (rnd(n + 7.3) - 0.5) * 2 * sh);
    gl.uniform1f(U.R, Math.max(0.03, R)); gl.uniform1f(U.ar, ar); gl.uniform1f(U.amt, ((B.amt ?? 70) / 100) * 1.1 / 0.55);
    gl.uniform1f(U.zm, 1 + ((B.zoom ?? 40) / 100) * 0.12 * be);
    gl.uniform1f(U.neon, (B.neon ?? 70) / 100); gl.uniform1f(U.glow, (B.glow ?? 60) / 100); gl.uniform1f(U.trail, Math.max(0, Math.min(6, B.trail ?? 4)));
    gl.uniform1f(U.whole, whole ? 1 : 0); gl.uniform3f(U.col, ...hex(B.color));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    let c = copies.get(key);
    if (!c) { c = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(ow, oh) : document.createElement("canvas"); copies.set(key, c); while (copies.size > 8) copies.delete(copies.keys().next().value); }
    if (c.width !== ow || c.height !== oh) { c.width = ow; c.height = oh; }
    const x = c.getContext("2d"); x.clearRect(0, 0, ow, oh); x.drawImage(cv, 0, 0);
    return { img: c, w: ow, h: oh };
  } catch (err) { console.error(err); broken = true; return src; }
}
