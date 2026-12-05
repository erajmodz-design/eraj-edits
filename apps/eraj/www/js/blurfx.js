/* Блюр-эффекты (owner 2026-12-04: «блюр не действует на видео», he wants blur on ANY video, with curves and 20+ ready
   templates). Unlike the motion smear (flowblur.js), these need no motion at all: the layer is drawn into a frame-size
   picture, then ONE WebGL pass smears it along a line / out from a point / around a point / softly in all directions,
   with an optional RGB split. Strength is the keyable prop "bfx.amt" (0-100), so templates are just keys + curves.
   Cheap: 12 samples (16 for Размытие), half size while playing; full size on pause and in the export.

   item.bfx = { on, type: "dir"|"zoom"|"spin"|"gauss"|"rgb", amt 0-100 (keyable "bfx.amt"), ang (deg, «Угол»),
                cx, cy (0-1, centre of zoom/spin, in the frame), rgb 0-100 (colour split) } */

export const BFX_TYPES = [["dir", "Направленный"], ["zoom", "Зум"], ["spin", "Вращение"], ["gauss", "Размытие"], ["rgb", "RGB-сдвиг"]];
const TYPE_N = { dir: 0, zoom: 1, spin: 2, gauss: 3, rgb: 4 };

const VS = `attribute vec2 p; varying vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p.x, -p.y, 0.0, 1.0); }`;
const FS = `precision mediump float;
varying vec2 uv; uniform sampler2D img; uniform float ty, amt, ang, rgb, n, asp, lite; uniform vec2 c;
vec2 at(float f, float i, float j) {
  if (ty < 0.5) { vec2 d = vec2(cos(ang), sin(ang) * asp) * amt * 0.14; return uv + d * (f - 0.5); }   // along a line
  if (ty < 1.5) return c + (uv - c) * (1.0 - amt * 0.32 * f);                                           // out of the centre
  if (ty < 2.5) { float a = amt * 0.7 * (f - 0.5); vec2 q = (uv - c) * vec2(1.0, 1.0 / asp);             // around the centre
    q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)); return c + q * vec2(1.0, asp); }
  if (ty < 3.5) { float r = sqrt(f) * amt * 0.035, th = i * 2.39996 + j * 6.2832;                        // soft, all ways
    return uv + vec2(cos(th), sin(th) * asp) * r; }
  return uv;
}
vec4 tap(vec2 p) { return texture2D(img, clamp(p, 0.0, 1.0)); }
void main() {
  float j = lite > 0.5 ? fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) : 0.5;
  vec2 sd = ty < 0.5 || ty > 3.5 ? vec2(cos(ang), sin(ang) * asp) : vec2(0.0);   // RGB split direction (line types)
  float k = rgb * (0.012 + amt * 0.03);
  vec4 acc = vec4(0.0);
  float m = ty > 3.5 ? 1.0 : n;
  for (int i = 0; i < 16; i++) {
    if (float(i) >= m) break;
    float f = (float(i) + j) / m;
    vec2 p = at(f, float(i), j);
    vec4 col = tap(p);
    if (k > 0.0) {
      vec2 pr, pb;
      if (ty > 0.5 && ty < 3.5) { pr = c + (p - c) * (1.0 + k * 2.0); pb = c + (p - c) * (1.0 - k * 2.0); }   // zoom/spin/soft: split out of the centre
      else { pr = p + sd * k; pb = p - sd * k; }
      col.r = tap(pr).r; col.b = tap(pb).b;
    }
    acc += col;
  }
  gl_FragColor = acc / m;
}`;

let gl = null, cv = null, U = {}, broken = false, tex = null;
function init() {
  cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(2, 2) : document.createElement("canvas");
  gl = cv.getContext("webgl", { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
  if (!gl) { broken = true; return; }
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);   // text/shapes have see-through parts: average premultiplied, no dark fringes
  gl.uniform1i(gl.getUniformLocation(prog, "img"), 0);
  for (const n of ["ty", "amt", "ang", "rgb", "n", "asp", "lite", "c"]) U[n] = gl.getUniformLocation(prog, n);
}

/** True when `c` is the shared WebGL canvas bfxRender returns (it cannot be fed back into itself). */
export const isBfxCanvas = (c) => !!cv && c === cv;
/** Compiles the shader before playback reaches the first effect: the first compile froze one frame (owner: «лагает» at a joint). */
export function bfxWarm(w = 4, h = 4) {   // w,h = the preview size: playback renders at half of it, so the GL canvas gets that size now
  if (broken) return;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const o = bfxRender(c, { type: "dir", ang: 0 }, 50, true);
  const d = document.createElement("canvas"); d.width = d.height = 2; d.getContext("2d").drawImage(o, 0, 0, 2, 2);   // the first GL→2D copy is slow too
}

export const bfxOn = (l) => !!(l.bfx?.on && l.bfx.type);

/**
 * Applies the blur effect to `pic` (a canvas with the drawn layer, frame size). amt 0-100 (already keyed).
 * lite = half size + noise instead of steps (while playing). Returns a canvas to draw over the frame, or pic itself.
 */
export function bfxRender(pic, fx, amt, lite = false, keep = false) {   // keep: pic is already half size, do not halve again
  const a = Math.max(0, Math.min(fx.big ? 450 : 100, amt)) / 100, r = fx.type === "rgb" ? a : Math.max(0, Math.min(100, fx.rgb || 0)) / 100 * Math.min(1, a * 3);   // RGB-сдвиг: the strength IS the split
  if (broken || (a < 0.01 && r < 0.01)) return pic;
  try {
    if (!gl) init();
    if (broken) return pic;
    const w = pic.width, h = pic.height, ow = Math.max(2, Math.round(lite && !keep ? w / 2 : w)), oh = Math.max(2, Math.round(lite && !keep ? h / 2 : h));
    if (cv.width !== ow || cv.height !== oh) { cv.width = ow; cv.height = oh; }
    gl.viewport(0, 0, ow, oh);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic);
    gl.uniform1f(U.ty, TYPE_N[fx.type] ?? 0); gl.uniform1f(U.amt, a); gl.uniform1f(U.rgb, r);
    gl.uniform1f(U.ang, ((fx.ang || 0) * Math.PI) / 180); gl.uniform1f(U.asp, w / h);
    gl.uniform1f(U.n, fx.type === "gauss" ? 16 : lite ? 8 : 12); gl.uniform1f(U.lite, lite ? 1 : 0);
    gl.uniform2f(U.c, fx.cx ?? 0.5, fx.cy ?? 0.5);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return cv;
  } catch (err) { console.error(err); broken = true; return pic; }
}

/* ---------- templates (owner: 20+ ready ones with curves) ----------
   Each = type + settings + keys of «Сила» over its length: [part of the length 0-1, strength, curve to the next key].
   Curves: the same Bézier numbers as the editor's curves, or c: "steps" | "random" | "elastic". */
const LIN = [0, 0, 1, 1], SM = [0.65, 0, 0.35, 1], OUT = [0.1, 0.9, 0.2, 1], IN = [0.8, 0, 0.9, 0.1], VEL = [0.95, 0, 0.05, 1];
export const BFX_PRESETS = [
  // по схеме «старт / середина / конец» (owner 2026-12-05)
  { id: "s_ssm", name: "Резко · смаз · плавно", type: "dir", ang: 0, len: 0.5, keys: [[0, 0, [0.05, 0.75, 0.3, 1]], [0.38, 100, [0.15, 0.85, 0.35, 1]], [1, 0]], why: "Резкий старт, сильный смаз в середине, плавный конец — главный переход эдитов" },
  { id: "s_zsm", name: "Зум: резко · смаз · плавно", type: "zoom", len: 0.5, keys: [[0, 0, [0.05, 0.75, 0.3, 1]], [0.38, 100, [0.15, 0.85, 0.35, 1]], [1, 0]], why: "То же на зуме: удар из центра, мягко успокаивается" },
  { id: "s_rsm", name: "Вращение: резко · плавно", type: "spin", len: 0.5, keys: [[0, 0, [0.05, 0.75, 0.3, 1]], [0.38, 100, [0.15, 0.85, 0.35, 1]], [1, 0]], why: "Закрутка с резким началом и мягкой остановкой" },
  { id: "s_ppp", name: "Плавно · смаз · плавно", type: "dir", ang: 0, len: 0.7, keys: [[0, 0, SM], [0.5, 100, [0.15, 0.85, 0.35, 1]], [1, 0]], why: "Мягкий вход и выход, пик ровно посередине" },
  { id: "s_shr", name: "Резко · держать · резко", type: "dir", ang: 0, rgb: 30, len: 0.45, keys: [[0, 0, [0.05, 0.75, 0.3, 1]], [0.23, 100, LIN], [0.53, 100, [0.8, 0, 0.95, 0.4]], [1, 0]], why: "Смаз держится в середине и резко обрывается: под жёсткий бит" },
  // направленный
  { id: "flash", name: "Вспышка", type: "dir", ang: 0, len: 0.35, keys: [[0, 0, OUT], [0.3, 100, IN], [1, 0]], why: "Короткий смаз на бит: резко нарастает и быстро уходит" },
  { id: "dash", name: "Рывок", type: "dir", ang: 0, len: 0.4, keys: [[0, 100, OUT], [1, 0]], why: "Начало быстрое, потом успокаивается: вход в новую сцену" },
  { id: "leave", name: "Уход", type: "dir", ang: 0, len: 0.4, keys: [[0, 0, IN], [1, 100]], why: "Конец быстрый: ставь перед разрезом, следующий кадр — с «Рывком»" },
  { id: "fsf", name: "Быстро-медленно-быстро", type: "dir", ang: 0, len: 0.8, keys: [[0, 100, OUT], [0.35, 12, LIN], [0.65, 12, IN], [1, 100]], why: "Начало быстрое, середина замедлена, конец снова быстрый" },
  { id: "slowd", name: "Медленный", type: "dir", ang: 0, len: 1.2, keys: [[0, 0, SM], [0.5, 40, SM], [1, 0]], why: "Мягкая волна смаза: для спокойных сцен" },
  { id: "drop", name: "Удар вниз", type: "dir", ang: 90, len: 0.25, keys: [[0, 100, OUT], [1, 0]], why: "Вертикальный удар: приземление, удар по земле" },
  { id: "swipe", name: "Свайп", type: "dir", ang: 0, rgb: 40, len: 0.3, keys: [[0, 0, LIN], [0.5, 100, LIN], [1, 0]], why: "Ровный смаз туда-обратно с цветным краем: переход между кадрами" },
  { id: "accel", name: "Разгон", type: "dir", ang: 0, len: 0.7, keys: [[0, 0, VEL], [1, 100]], why: "Сначала почти ничего, в конце резкий рост: разгон перед переходом" },
  { id: "brake", name: "Торможение", type: "dir", ang: 0, len: 0.7, keys: [[0, 100, VEL], [1, 0]], why: "Сильный смаз, который резко гаснет: остановка" },
  // зум
  { id: "zhit", name: "Зум-удар", type: "zoom", len: 0.35, keys: [[0, 100, OUT], [1, 0]], why: "Удар из центра на сильную долю бита" },
  { id: "zin", name: "Зум-влёт", type: "zoom", len: 0.5, keys: [[0, 0, IN], [1, 100]], why: "Затягивает в центр к концу: выход в переход" },
  { id: "zpulse", name: "Зум-пульс", type: "zoom", len: 0.8, keys: [[0, 0, OUT], [0.2, 70, IN], [0.5, 0, OUT], [0.7, 70, IN], [1, 0]], why: "Два толчка подряд: под двойной бит" },
  { id: "ztrans", name: "Зум-переход", type: "zoom", len: 0.6, keys: [[0, 0, IN], [0.5, 100, OUT], [1, 0]], why: "Пик ровно посередине: ставь так, чтобы середина попала на разрез" },
  { id: "hyper", name: "Гиперпрыжок", type: "zoom", rgb: 60, len: 0.5, keys: [[0, 0, IN], [0.45, 100, OUT], [1, 0]], why: "Зум с цветными краями: прыжок, сила, телепорт" },
  { id: "zslow", name: "Медленный зум", type: "zoom", len: 1.5, keys: [[0, 0, SM], [1, 35]], why: "Медленно нарастает: мечтательная, атмосферная сцена" },
  { id: "zspring", name: "Пружина", type: "zoom", len: 0.7, keys: [[0, 100, { c: "elastic" }], [1, 0]], why: "Удар и упругое покачивание: мультяшный акцент" },
  // вращение
  { id: "vortex", name: "Вихрь", type: "spin", len: 0.5, keys: [[0, 0, IN], [0.5, 100, OUT], [1, 0]], why: "Закручивает и отпускает: переход с поворотом" },
  { id: "spinhit", name: "Поворот-удар", type: "spin", len: 0.35, keys: [[0, 100, OUT], [1, 0]], why: "Резкий поворот в начале: вход после разреза" },
  { id: "spiral", name: "Спираль-уход", type: "spin", len: 0.5, keys: [[0, 0, IN], [1, 100]], why: "Закручивает к концу: уход в следующий кадр" },
  // размытие
  { id: "focus", name: "Фокус", type: "gauss", len: 0.8, keys: [[0, 100, SM], [1, 0]], why: "Из размытия в резкость: начало сцены, появление героя" },
  { id: "defocus", name: "Расфокус", type: "gauss", len: 0.8, keys: [[0, 0, SM], [1, 100]], why: "Из резкости в размытие: конец сцены, под текст" },
  { id: "dream", name: "Мечта", type: "gauss", len: 1.5, keys: [[0, 0, SM], [0.3, 30, LIN], [0.7, 30, SM], [1, 0]], why: "Лёгкая дымка в середине: воспоминание, флэшбек" },
  { id: "blink", name: "Моргание", type: "gauss", len: 0.25, keys: [[0, 0, OUT], [0.4, 80, IN], [1, 0]], why: "Короткая муть: моргание, удар по голове" },
  // RGB и ступени
  { id: "glitch", name: "Глитч RGB", type: "rgb", ang: 0, len: 0.4, keys: [[0, 0, { c: "random", n: 8 }], [0.9, 100, LIN], [1, 0]], why: "Рваные скачки цвета: глитч, сбой, помехи" },
  { id: "shiver", name: "Дрожь RGB", type: "rgb", ang: 90, len: 0.3, keys: [[0, 0, LIN], [0.5, 60, LIN], [1, 0]], why: "Короткий цветной сдвиг: лёгкий акцент без смаза" },
  { id: "hitrgb", name: "Удар + RGB", type: "dir", ang: 0, rgb: 50, len: 0.3, keys: [[0, 100, OUT], [1, 0]], why: "Смаз и цветной край вместе: самый сильный акцент" },
  { id: "steps", name: "Ступени", type: "dir", ang: 0, len: 0.6, keys: [[0, 0, { c: "steps", n: 4 }], [0.8, 100, LIN], [1, 0]], why: "Смаз нарастает рывками: под быстрые удары, стоп-кадры" },
];

/** The strength curve of a template as SVG path points (0..1 box) for its tile. */
export function presetPath(p, w = 60, h = 18) {
  const ease = (e, x) => {   // enough for a picture: Bézier by binary search, special curves approximated
    if (!Array.isArray(e)) return e?.c === "steps" ? Math.floor(x * (e.n || 4)) / (e.n || 4) : e?.c === "random" ? (Math.sin(x * 47) * 0.5 + 0.5) : e?.c === "elastic" ? 1 - Math.cos(x * 9) * Math.exp(-5 * x) : x;
    const [x1, y1, x2, y2] = e, B = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
    let lo = 0, hi = 1; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (B(x1, x2, m) < x) lo = m; else hi = m; }
    return B(y1, y2, (lo + hi) / 2);
  };
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const x = i / 40; let v = p.keys[p.keys.length - 1][1];
    for (let k = 0; k < p.keys.length - 1; k++) { const [a, va, e] = p.keys[k], [b, vb] = p.keys[k + 1];
      if (x >= a && x <= b) { v = va + (vb - va) * ease(e || SM, (x - a) / (b - a || 1)); break; } }
    pts.push(`${(x * w).toFixed(1)},${(h - (Math.max(0, Math.min(110, v)) / 110) * h).toFixed(1)}`);
  }
  return pts.join(" ");
}

/** Writes a template's keys into item.kf["bfx.amt"] from local second `from` (keys already there inside that span are
 *  replaced, others kept: a template can be put on every beat). Returns the end time. */
export function applyPreset(item, p, from, len, dur) {
  item.bfx = { ...(item.bfx || {}), on: true, type: p.type, ang: p.ang ?? item.bfx?.ang ?? 0, rgb: p.rgb ?? 0, cx: item.bfx?.cx ?? 0.5, cy: item.bfx?.cy ?? 0.5, pre: p.id };
  const L = Math.max(0.05, len), a = Math.max(0, Math.min(from, dur - 0.05)), b = Math.min(dur, a + L);
  const keep = (item.kf?.["bfx.amt"] || []).filter((k) => k.t < a - 1e-3 || k.t > b + 1e-3);
  const add = p.keys.map(([f, v, e]) => { const k = { t: +(a + f * (b - a)).toFixed(4), v };
    if (Array.isArray(e)) k.e = [...e]; else if (e?.c) { k.c = e.c; if (e.n) k.n = e.n; } return k; });
  if (!keep.some((k) => k.t < a) && a > 0.01 && add[0].v !== 0) add.unshift({ t: +Math.max(0, a - 0.001).toFixed(4), v: 0 });   // nothing before: stays sharp until it starts
  (item.kf ??= {})["bfx.amt"] = [...keep, ...add].sort((x, y) => x.t - y.t);
  if (keep.every((k) => k.t < a) && add[add.length - 1].v !== 0 && b < dur - 0.01) item.kf["bfx.amt"].push({ t: +Math.min(dur, b + 0.001).toFixed(4), v: 0 });
  return b;
}

/* ---------- Схема (owner 2026-12-05: «резкий старт, размытие в середине, плавный конец — по этой схеме»): three parts
   picked by the user; the same scheme drives the blur strength and the move between two keys. ---------- */
export const SCH_START = [["sharp", "Резкий"], ["smooth", "Плавный"], ["slow", "Медленный"]];
export const SCH_MID = [["strong", "Размытие"], ["soft", "Лёгкое"], ["hold", "Держать"], ["none", "Без"]];
export const SCH_END = [["smooth", "Плавный"], ["sharp", "Резкий"], ["spring", "Пружина"]];
export const SCH_DEF = { a: "sharp", m: "strong", z: "smooth" };
const S_UP = { sharp: [0.05, 0.75, 0.3, 1], smooth: SM, slow: [0.8, 0, 0.9, 0.3] };        // 0 -> peak
const S_DOWN = { smooth: [0.15, 0.85, 0.35, 1], sharp: [0.8, 0, 0.95, 0.4], spring: { c: "elastic" } };   // peak -> 0
/** strength keys of a scheme over 0..1: [part, strength, curve] (like the templates) */
export function schemeKeys(s) {
  const peak = s.m === "soft" ? 50 : s.m === "none" ? 0 : 100, mid = s.a === "sharp" ? 0.38 : s.a === "slow" ? 0.62 : 0.5;
  if (s.m === "hold") return [[0, 0, S_UP[s.a]], [mid - 0.15, 100, LIN], [mid + 0.15, 100, S_DOWN[s.z]], [1, 0]];
  return [[0, 0, S_UP[s.a]], [mid, peak, S_DOWN[s.z]], [1, 0]];
}
/** the move between two keys for a scheme: one Bézier (start handle from «Старт», end handle from «Конец») or elastic */
export function schemeEase(s) {
  if (s.z === "spring") return { c: "elastic" };
  const a = { sharp: [0.05, 0.7], smooth: [0.42, 0], slow: [0.8, 0] }[s.a], z = { smooth: [0.25, 1], sharp: [0.95, 0.45] }[s.z];
  return { e: [...a, ...z] };
}
const SHORT = { sharp: "Резко", smooth: "Плавно", slow: "Медленно", strong: "смаз", soft: "лёгкий", hold: "держать", none: "без", spring: "пружина" };
export const schemeName = (s, short) => short ? `${SHORT[s.a]} · ${SHORT[s.m]} · ${SHORT[s.z].toLowerCase()}` : `${SCH_START.find((x) => x[0] === s.a)[1]} → ${SCH_MID.find((x) => x[0] === s.m)[1].toLowerCase()} → ${SCH_END.find((x) => x[0] === s.z)[1].toLowerCase()}`;
