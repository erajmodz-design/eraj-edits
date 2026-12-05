/* Twixtor (owner 2026-12-05): smooth slow motion / smooth anime by making the frames between two source frames.
 * mode "flow" = Дорисовка: motion is measured both ways between the two drawings (block matching, flowblur.js) and a
 *   WebGL shader moves each pixel part of the way from A and from B, then mixes them (like Twixtor / RSMB interpolation).
 * mode "blend" = Смешивание: A and B are cross-faded (fast, double outlines on big motion).
 * ANIME: drawings repeat on 2s/3s, so the in-between runs from the first frame of this drawing to the first frame of the
 * next one, which also smooths anime at normal speed.
 * item.twx = { on: 1, mode: "flow"|"blend", sf: source fps (found once) }. Pause + export only; while playing the
 * player's own frames show (a phone cannot measure motion 30 times a second in full). */
import { Input, BlobSource, ALL_FORMATS, CanvasSink } from "mediabunny";
import { editMedia } from "./media.js";
import { greyOf, flowField, meanDiff } from "./flowblur.js";

export const twxOn = (l) => !!l?.twx?.on && l.type === "media" && l.kind === "video" && !l.freeze;

/* ---------- source frame rate ---------- */
const fpsOf = new Map();
export async function sourceFps(mediaId) {
  if (!fpsOf.has(mediaId)) fpsOf.set(mediaId, (async () => {
    try {
      const blob = await editMedia(mediaId); if (!blob) return 0;
      const vt = await new Input({ source: new BlobSource(blob), formats: ALL_FORMATS }).getPrimaryVideoTrack();
      const r = (await vt?.computePacketStats(90))?.averagePacketRate || 0;
      return r > 5 && r < 241 ? Math.round(r * 1000) / 1000 : 0;
    } catch { return 0; }
  })());
  return fpsOf.get(mediaId);
}
export const sfOf = (l) => l.twx?.sf || 24;

/** Source frame indexes needed for source second s: 4 back, 4 ahead (an anime drawing lasts up to 4 frames). */
export function twxWindow(s, sf, dur) {
  const i0 = Math.floor(s * sf + 1e-4), last = Math.max(0, Math.floor((dur || 1e9) * sf) - 1), out = [];
  for (let j = -3; j <= 4; j++) out.push(Math.max(0, Math.min(last, i0 + j)));
  return { i0, idx: out };
}

/** frames = pictures for twxWindow(...).idx; returns { img, w, h } for source second s. */
export function twxFrame(frames, s, sf, mode = "flow") {
  if (!frames || frames.length < 8 || frames.some((f) => !f?.img)) return frames?.[3] || null;
  const a = frames[3], w = a.w || a.img.width, h = a.h || a.img.height, gw = 128, gh = Math.max(16, Math.round((128 * h) / w));
  const g = frames.map((f, k) => greyOf(4 + k, f.img, gw, gh));
  const same = (x, y) => meanDiff(g[x], g[y]) <= 1.2;
  let p = 3; while (p > 0 && same(p - 1, 3)) p--;          // first frame of this drawing
  let n = 4; while (n < 8 && same(n, 3)) n++;              // first frame of the next drawing
  if (n >= 8) return a;                                    // the picture stands: nothing to make
  const i0 = Math.floor(s * sf + 1e-4), pos = s * sf - (i0 - 3);   // position inside the window, in frames
  const u = Math.max(0, Math.min(1, (pos - p) / (n - p)));
  if (u < 0.02) return frames[p];
  if (u > 0.98) return frames[n];
  return mode === "blend" ? blend(frames[p], frames[n], u, w, h) : flowMix(frames[p], frames[n], g[p], g[n], u, w, h, gw, gh) || blend(frames[p], frames[n], u, w, h);
}

let bcv = null;
function blend(A, B, u, w, h) {
  bcv ??= typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : document.createElement("canvas");
  if (bcv.width !== w || bcv.height !== h) { bcv.width = w; bcv.height = h; }
  const x = bcv.getContext("2d");
  x.globalAlpha = 1; x.drawImage(A.img, 0, 0, w, h); x.globalAlpha = u; x.drawImage(B.img, 0, 0, w, h); x.globalAlpha = 1;
  return { img: bcv, w, h };
}

/* ---------- Дорисовка: warp both drawings towards the in-between moment ---------- */
const RANGE = 24;
const VS = `attribute vec2 p; varying vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p.x, -p.y, 0.0, 1.0); }`;
const FS = `precision mediump float;
varying vec2 uv; uniform sampler2D A; uniform sampler2D B; uniform sampler2D F; uniform sampler2D G; uniform vec2 scale; uniform float u;
void main() {
  vec2 f = (texture2D(F, uv).rg - 0.5) * scale;           // A -> B
  vec2 g = (texture2D(G, uv).rg - 0.5) * scale;           // B -> A
  vec2 v = mix(f, -g, u);                                  // motion through this pixel at the in-between moment
  float ok = min(texture2D(F, uv).b, texture2D(G, uv).b);  // both ways agree = trust the motion
  vec4 a = texture2D(A, clamp(uv - v * u, 0.0, 1.0)), b = texture2D(B, clamp(uv + v * (1.0 - u), 0.0, 1.0));
  vec4 warped = mix(a, b, u), plain = mix(texture2D(A, uv), texture2D(B, uv), u);
  gl_FragColor = mix(plain, warped, ok);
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
  ["A", "B", "F", "G"].forEach((n, unit) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    gl.uniform1i(gl.getUniformLocation(prog, n), unit);
  });
  U.scale = gl.getUniformLocation(prog, "scale"); U.u = gl.getUniformLocation(prog, "u");
}
function pack(f) {
  const px = new Uint8Array(f.bw * f.bh * 4);
  for (let i = 0; i < f.bw * f.bh; i++) {
    px[i * 4] = Math.round(Math.max(0, Math.min(255, 127.5 + (f.v[i * 2] / RANGE) * 127.5)));
    px[i * 4 + 1] = Math.round(Math.max(0, Math.min(255, 127.5 + (f.v[i * 2 + 1] / RANGE) * 127.5)));
    px[i * 4 + 2] = Math.round(Math.max(0, Math.min(1, f.conf ? f.conf[i] : 1)) * 255);
    px[i * 4 + 3] = 255;
  }
  return px;
}
const flowCache = new Map();   // the same pair of drawings is measured once for all in-between frames
export const twxStats = { flows: 0, frames: 0 };
function flowMix(A, B, ga, gb, u, w, h, gw, gh) {
  if (broken) return null;
  try {
    if (!gl) init();
    if (broken) return null;
    const key = A.img, sub = flowCache.get(key);
    let pr = sub?.b === B.img ? sub.pr : null;
    if (!pr) {
      const f = flowField(ga, gb, gw, gh, 6, 2, false, true), g = flowField(gb, ga, gw, gh, 6, 2, false, true);
      pr = { F: pack(f), G: pack(g), bw: f.bw, bh: f.bh };
      flowCache.set(key, { b: B.img, pr }); while (flowCache.size > 6) flowCache.delete(flowCache.keys().next().value);
      twxStats.flows++;
    }
    const ow = Math.min(2048, Math.round(w)), oh = Math.max(2, Math.round((ow * h) / w));
    if (cv.width !== ow || cv.height !== oh) { cv.width = ow; cv.height = oh; }
    gl.viewport(0, 0, ow, oh);
    gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, A.img);
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, B.img);
    gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, pr.bw, pr.bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, pr.F);
    gl.activeTexture(gl.TEXTURE3); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, pr.bw, pr.bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, pr.G);
    gl.uniform2f(U.scale, (2 * RANGE) / gw, (2 * RANGE) / gh); gl.uniform1f(U.u, u);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    twxStats.frames++;
    return { img: cv, w: ow, h: oh };
  } catch (err) { console.error(err); broken = true; return null; }
}

/* ---------- export: source frames read in order, kept by index ---------- */
export async function twxStream(mediaId, sf, maxSide = 1920) {
  const blob = await editMedia(mediaId); if (!blob) return null;
  const vt = await new Input({ source: new BlobSource(blob), formats: ALL_FORMATS }).getPrimaryVideoTrack();
  if (!vt || !(await vt.canDecode())) return null;
  const first = await vt.getFirstTimestamp(), k = Math.min(1, maxSide / Math.max(vt.displayWidth, vt.displayHeight));
  const w = Math.round(vt.displayWidth * k), h = Math.round(vt.displayHeight * k);
  const sink = new CanvasSink(vt, { width: w, height: h, fit: "fill", poolSize: 0 });
  const got = new Map();   // index -> { img, w, h }
  let it = null, top = -1, done = false;
  const open = async (from) => { await it?.return?.(); it = sink.canvases(first + Math.max(0, from) / sf); top = from - 1; done = false; };
  return {
    async frames(idx) {
      const lo = Math.min(...idx), hi = Math.max(...idx);
      if (!it || lo < top - 12 || hi > top + 90) { if (!idx.every((i) => got.has(i))) { got.clear(); await open(lo); } }
      while (!done && top < hi) {
        const r = await it.next();
        if (r.done) { done = true; break; }
        const i = Math.round((r.value.timestamp - first) * sf); top = Math.max(top, i);
        got.set(i, { img: r.value.canvas, w, h });
      }
      for (const i of [...got.keys()]) if (i < lo - 2) got.delete(i);
      const last = (i) => { for (let j = i; j >= 0; j--) if (got.has(j)) return got.get(j); return got.values().next().value; };
      return idx.map((i) => got.get(i) || last(i));
    },
    async close() { await it?.return?.(); got.clear(); },
  };
}
