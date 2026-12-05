/* Моушн-блюр по движению в видео (owner 2026-12-03, like RSMB; v2 after his Gojo export: ghosts, flicker, wrong smears).
 * 1) motion: block matching on small grey copies (CPU). ANIME: frames repeat (drawn on 2s/3s), so the motion is taken to
 *    the NEXT DIFFERENT frame and divided by how many frames away it is - an even smear on every frame, no flicker.
 *    Blocks that do not really match (a new drawing, something covered) get NO smear instead of a wrong one.
 * 2) a WebGL shader averages 14 samples along each pixel's motion, scaled by the shutter, capped by «Макс. смаз»,
 *    zero where the user painted «не смазывать».
 * Controls (item.mblur): max (% of width), detail 0-100 (block size), smooth 0-4, protect [[u, v, r], ...].
 * Preview on pause + export only (owner: blur lagged while playing). */

const GW = 128;      // width of the grey copies the motion is measured on
const R = 9;         // search radius in grey pixels (~7 % of the width per step)

let gl = null, cv = null, prog = null, U = {}, broken = false;
const greyCv = [];

export function greyOf(slot, img, gw, gh) {
  greyCv[slot] ??= typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(gw, gh) : document.createElement("canvas");
  const c = greyCv[slot];
  if (c.width !== gw || c.height !== gh) { c.width = gw; c.height = gh; }
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, gw, gh);
  const d = x.getImageData(0, 0, gw, gh).data, out = new Float32Array(gw * gh);
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  return out;
}
export const meanDiff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 3) s += Math.abs(a[i] - b[i]); return (s * 3) / a.length; };

/** Motion field A -> B per block (grey px); bad matches are zero with low trust. */
export function flowField(a, b, gw, gh, B, passes, fast = false, trust = false) {
  const bw = Math.floor(gw / B), bh = Math.floor(gh / B), v = new Float32Array(bw * bh * 2), conf = new Float32Array(bw * bh), ok = trust ? new Float32Array(bw * bh) : null;
  const NB = B * B;
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    const x0 = bx * B, y0 = by * B;
    let best = Infinity, bdx = 0, bdy = 0, zero = Infinity, mean = 0, varr = 0;
    for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) mean += a[(y0 + y) * gw + x0 + x];
    mean /= NB;
    for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) { const d = a[(y0 + y) * gw + x0 + x] - mean; varr += d * d; }
    const step = fast ? 2 : 1;   // live: every 2nd shift first, then the 8 around the best (~3.5× less work)
    const tryAt = (dx, dy) => {
        if (x0 + dx < 0 || x0 + dx + B > gw || y0 + dy < 0 || y0 + dy + B > gh) return;
        let s = 0;
        for (let y = 0; y < B && s < best; y++) {
          const ra = (y0 + y) * gw + x0, rb = (y0 + dy + y) * gw + x0 + dx;
          for (let x = 0; x < B; x++) s += Math.abs(a[ra + x] - b[rb + x]);
        }
        s += (Math.abs(dx) + Math.abs(dy)) * NB * 0.04;   // prefer the smallest motion: no jitter on noise
        if (dx === 0 && dy === 0) zero = s;
        if (s < best) { best = s; bdx = dx; bdy = dy; }
    };
    tryAt(0, 0);
    for (let dy = -R + (fast ? 1 : 0); dy <= R; dy += step) for (let dx = -R + (fast ? 1 : 0); dx <= R; dx += step) if (dx || dy) tryAt(dx, dy);
    if (fast) { const cx = bdx, cy = bdy; for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) if ((j || k) && (cx + k || cy + j)) tryAt(cx + k, cy + j); }
    const i = by * bw + bx, textured = varr > NB * 30, err = best / NB;
    if (ok) ok[i] = err > 16 ? 0 : 1;   // Twixtor: a block that matches nothing is cross-faded, not moved
    if (err > 16) { v[i * 2] = 0; v[i * 2 + 1] = 0; conf[i] = 0.5; }            // no real match: a new drawing, covered - no smear
    else { v[i * 2] = bdx; v[i * 2 + 1] = bdy; conf[i] = textured && best < zero * 0.8 ? 1 : textured ? 0.5 : 0.05; }
  }
  for (let pass = 0; pass < passes; pass++) {   // Сглаживание: weighted 3×3 average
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
  return { v, bw, bh, conf: ok };
}

const VS = `attribute vec2 p; varying vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p.x, -p.y, 0.0, 1.0); }`;
const FS = `precision mediump float;
varying vec2 uv; uniform sampler2D img; uniform sampler2D flow; uniform sampler2D keep; uniform vec2 scale; uniform float a0, a1, rgb, mir, n, lite, ow;
void main() {
  vec2 v = (texture2D(flow, uv).rg - 0.5) * scale * (1.0 - texture2D(keep, uv).r);
  float j = lite > 0.5 ? fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) : 0.5;   // light: noise instead of steps
  vec4 acc = vec4(0.0);
  for (int i = 0; i < 14; i++) {
    if (float(i) >= n) break;
    float s = mix(a0, a1, (float(i) + j) / n);
    vec2 p0 = uv - v * s, pr = uv - v * s * (1.0 + rgb), pb = uv - v * s * (1.0 - rgb);
    if (mir > 0.5) { p0 = 1.0 - abs(1.0 - abs(p0)); pr = 1.0 - abs(1.0 - abs(pr)); pb = 1.0 - abs(1.0 - abs(pb)); }   // Края: отразить
    vec4 c = texture2D(img, clamp(p0, 0.0, 1.0));
    c.r = texture2D(img, clamp(pr, 0.0, 1.0)).r; c.b = texture2D(img, clamp(pb, 0.0, 1.0)).b;   // RGB-смаз: red and blue trail apart
    acc += c;
  }
  acc /= n;
  if (lite > 0.5) acc.a *= smoothstep(0.6, 2.5, length(v * (a1 - a0)) * ow);   // light: still parts transparent - the sharp full frame shows there
  gl_FragColor = acc;
}`;
const RANGE = 24;   // the flow texture stores -24..24 grey px

function init() {
  cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(2, 2) : document.createElement("canvas");
  gl = cv.getContext("webgl", { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
  if (!gl) { broken = true; return; }
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  for (let unit = 0; unit < 3; unit++) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
  }
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(gl.getUniformLocation(prog, "img"), 0); gl.uniform1i(gl.getUniformLocation(prog, "flow"), 1); gl.uniform1i(gl.getUniformLocation(prog, "keep"), 2);
  for (const n of ["scale", "a0", "a1", "rgb", "mir", "n", "lite", "ow"]) U[n] = gl.getUniformLocation(prog, n);
}

let keepCv = null;
function keepMask(list, gw, gh) {
  keepCv ??= typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(gw, gh) : document.createElement("canvas");
  if (keepCv.width !== gw || keepCv.height !== gh) { keepCv.width = gw; keepCv.height = gh; }
  const x = keepCv.getContext("2d");
  x.fillStyle = "#000"; x.fillRect(0, 0, gw, gh);
  for (const [u, v, r] of list || []) {
    const cx = u * gw, cy = v * gh, rr = Math.max(1, r * gw), g = x.createRadialGradient(cx, cy, rr * 0.6, cx, cy, rr);
    g.addColorStop(0, "#fff"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rr, 0, Math.PI * 2); x.fill();
  }
  return keepCv;
}


/** Draws the smear with the motion texture px (bw×bh). lite = half size, 6 samples with noise, sharp full frame under it. */
let liteCv = null;
function renderGL(a, w, h, px, bw, bh, gw, gh, k, phase, opts, lite) {
  const ow = Math.min(lite ? 640 : 2048, Math.round(lite ? w / 2 : w)), oh = Math.max(2, Math.round((ow * h) / w));
  if (cv.width !== ow || cv.height !== oh) { cv.width = ow; cv.height = oh; }
  gl.viewport(0, 0, ow, oh);
  if (lite) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, keepMask(opts.protect, gw, gh));
  gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, bw, bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, a.img);
  gl.uniform2f(U.scale, (2 * RANGE) / gw, (2 * RANGE) / gh);
  const [s0, s1] = phase === "back" ? [-k, 0] : phase === "fwd" ? [0, k] : [-k / 2, k / 2];   // uv - v*s: s<0 = where it was before
  gl.uniform1f(U.a0, s0); gl.uniform1f(U.a1, s1);
  gl.uniform1f(U.rgb, (Math.max(0, Math.min(100, opts.rgb || 0)) / 100) * 0.6); gl.uniform1f(U.mir, opts.edge === "mirror" ? 1 : 0);
  gl.uniform1f(U.n, lite ? 6 : 14); gl.uniform1f(U.lite, lite ? 1 : 0); gl.uniform1f(U.ow, ow);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  if (!lite) return { img: cv, w: ow, h: oh };
  const fw = Math.min(1280, Math.round(w)), fh = Math.max(2, Math.round((fw * h) / w));   // sharp frame + the small smear on top
  liteCv ??= typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(fw, fh) : document.createElement("canvas");
  if (liteCv.width !== fw || liteCv.height !== fh) { liteCv.width = fw; liteCv.height = fh; }
  const x = liteCv.getContext("2d");
  x.clearRect(0, 0, fw, fh); x.drawImage(a.img, 0, 0, fw, fh); x.drawImage(cv, 0, 0, fw, fh);
  return { img: liteCv, w: fw, h: fh };
}

/** Motion per block -> texture bytes, scaled to one frame, capped by «Макс. смаз», «Порог» applied. */
function packFlow(f, gap, k, gw, opts) {
  const maxG = (Math.max(0.5, Math.min(40, opts.max ?? 8)) / 100) * gw;
  const px = new Uint8Array(f.bw * f.bh * 4), thr = (Math.max(0, Math.min(100, opts.thr || 0)) / 100) * 4;
  let moving = 0;
  for (let i = 0; i < f.bw * f.bh; i++) {
    let vx = f.v[i * 2] / gap, vy = f.v[i * 2 + 1] / gap;
    if (Math.hypot(vx, vy) < thr) { vx = 0; vy = 0; }
    const len = Math.hypot(vx, vy) * k;
    if (len > maxG) { vx *= maxG / len; vy *= maxG / len; }
    f.v[i * 2] = vx; f.v[i * 2 + 1] = vy;
    if (Math.abs(vx) + Math.abs(vy) > 0.15) moving++;
    px[i * 4] = Math.round(Math.max(0, Math.min(255, 127.5 + (vx / RANGE) * 127.5)));
    px[i * 4 + 1] = Math.round(Math.max(0, Math.min(255, 127.5 + (vy / RANGE) * 127.5)));
    px[i * 4 + 3] = 255;
  }
  return { px, moving };
}

/* LIVE (owner 2026-12-04: the blur was invisible while playing): the motion is measured from the PREVIOUS shown frame
   (the player holds only the current one), 6 samples at half size. A repeated anime drawing keeps the last motion.
   Seeks / jumps reset it (no smear from a cut). */
const live = new Map();
export function flowLive(id, a, srcT, fps, k, phase = "center", opts = {}) {
  if (broken || !a?.img || k < 0.02) return a;
  try {
    if (!gl) init();
    if (broken) return a;
    const w = a.w || a.img.width, h = a.h || a.img.height, gw = GW, gh = Math.max(16, Math.round((GW * h) / w));
    const g = greyOf(2, a.img, gw, gh);
    let st = live.get(id);
    if (!st || srcT < st.t - 1e-3 || srcT - st.t > 0.4 || st.gh !== gh) { live.set(id, { g, t: srcT, gh, pk: null }); return a; }   // start / seek: nothing to compare yet
    if (meanDiff(st.g, g) > 1.2) {   // a new picture: motion from the last different one, per frame
      const B = Math.round(10 - (Math.max(0, Math.min(100, opts.detail ?? 50)) / 100) * 6);
      const t0 = performance.now();
      const f = flowField(st.g, g, gw, gh, B, Math.max(0, Math.min(4, opts.smooth ?? 2)), true);
      flowStats.liveFlowMs = performance.now() - t0;
      const gap = Math.max(1, Math.round((srcT - st.t) * fps));
      st.pk = { ...packFlow(f, gap, k, gw, opts), bw: f.bw, bh: f.bh, k };
      st.g = g; st.t = srcT;
    } else if (srcT - st.t > 0.25) st.pk = null;   // the picture stands still: no smear
    if (!st.pk?.moving) return a;
    const t1 = performance.now(), out = renderGL(a, w, h, st.pk.px, st.pk.bw, st.pk.bh, gw, gh, k, phase, opts, true);
    flowStats.liveGlMs = performance.now() - t1;
    return out;
  } catch (err) { console.error(err); broken = true; return a; }
}
export function forgetLive() { live.clear(); }

let showCv = null;
export const flowStats = { calls: 0 };   // last run, for tests
/**
 * `frames` = [this frame, the next ones...] ({ img, w, h }); k = shutter part of one frame; phase back|center|fwd.
 * opts: { max, detail, smooth, protect, arrows, brush } (arrows/brush draw marks for the preview only).
 * Returns { img, w, h } (or frames[0] when nothing moves).
 */
export function flowBlur(frames, k, phase = "center", opts = {}) {
  const a = frames?.[0];
  if (broken || !a?.img || frames.length < 2 || k < 0.02) return a;
  try {
    if (!gl) init();
    if (broken) return a;
    const w = a.w || a.img.width, h = a.h || a.img.height;
    const gw = GW, gh = Math.max(16, Math.round((GW * h) / w));
    const g0 = greyOf(0, a.img, gw, gh);
    let gj = null, gap = 0;
    for (let j = 1; j < frames.length; j++) {   // АНИМЕ: skip repeated frames, measure to the next new drawing
      if (!frames[j]?.img) continue;
      const g = greyOf(1, frames[j].img, gw, gh);
      if (meanDiff(g0, g) > 1.2) { gj = g; gap = j; break; }
    }
    if (!gj) { flowStats.calls++; flowStats.gap = 0; return a; }   // nothing changes in the next frames
    const B = Math.round(10 - (Math.max(0, Math.min(100, opts.detail ?? 50)) / 100) * 6);   // Детали: blocks 10..4 px
    const f = flowField(g0, gj, gw, gh, B, Math.max(0, Math.min(4, opts.smooth ?? 2)));
    const { px, moving } = packFlow(f, gap, k, gw, opts);
    Object.assign(flowStats, { calls: flowStats.calls + 1, gap, moving, blocks: f.bw * f.bh, B });
    const out = moving ? renderGL(a, w, h, px, f.bw, f.bh, gw, gh, k, phase, opts, false) : a;
    if (!opts.arrows && !opts.brush) return out;
    // preview marks: arrows = where and how far it smears; red = painted «не смазывать»
    const ow = Math.round(w), oh = Math.round(h);
    showCv ??= document.createElement("canvas");
    if (showCv.width !== ow || showCv.height !== oh) { showCv.width = ow; showCv.height = oh; }
    const x = showCv.getContext("2d");
    x.clearRect(0, 0, ow, oh); x.drawImage(out.img, 0, 0, ow, oh);
    const sx = ow / gw, sy = oh / gh;
    if (opts.protect?.length) {
      x.save(); x.globalAlpha = 0.4; x.globalCompositeOperation = "source-over";
      for (const [u, v, r] of opts.protect) { x.fillStyle = "#e0675a"; x.beginPath(); x.arc(u * ow, v * oh, r * ow, 0, Math.PI * 2); x.fill(); }
      x.restore();
    }
    if (opts.arrows) {
      const keep = keepMask(opts.protect, gw, gh).getContext("2d").getImageData(0, 0, gw, gh).data;
      x.lineWidth = Math.max(2.5, ow / 200); x.lineCap = "round"; x.shadowColor = "rgba(0,0,0,.75)"; x.shadowBlur = Math.max(2, ow / 300);   // easy to see on any picture
      for (let by = 0; by < f.bh; by++) for (let bx = 0; bx < f.bw; bx++) {
        if ((bx + by) % 2) continue;   // every other block: readable
        const i = by * f.bw + bx, cx = (bx + 0.5) * B, cy = (by + 0.5) * B;
        const kk = 1 - keep[(Math.min(gh - 1, Math.round(cy)) * gw + Math.min(gw - 1, Math.round(cx))) * 4] / 255;
        let dx = f.v[i * 2] * k * sx * kk, dy = f.v[i * 2 + 1] * k * sy * kk;
        const len0 = Math.hypot(dx, dy), X = cx * sx, Y = cy * sy;
        if (len0 < 1) continue;   // no smear here: nothing drawn (dots were noise)
        const show = Math.min(2 * B * sx, Math.max(B * sx * 0.6, len0 * 4)) / len0;   // drawn 4× longer to be seen; longer = stronger smear
        dx *= show; dy *= show; const len = len0 * show;
        x.strokeStyle = len0 > 0.8 * ((opts.max ?? 8) / 100) * ow ? "#e0675a" : "#e6cfa2";
        x.beginPath(); x.moveTo(X - dx / 2, Y - dy / 2); x.lineTo(X + dx / 2, Y + dy / 2); x.stroke();
        const ang = Math.atan2(dy, dx), hl = Math.min(len * 0.4, ow / 60);
        x.beginPath(); x.moveTo(X + dx / 2, Y + dy / 2); x.lineTo(X + dx / 2 - hl * Math.cos(ang - 0.5), Y + dy / 2 - hl * Math.sin(ang - 0.5));
        x.moveTo(X + dx / 2, Y + dy / 2); x.lineTo(X + dx / 2 - hl * Math.cos(ang + 0.5), Y + dy / 2 - hl * Math.sin(ang + 0.5)); x.stroke();
      }
    }
    return { img: showCv, w: ow, h: oh };
  } catch (err) { console.error(err); broken = true; return a; }
}
