/* Eraj animation engine: per-property keyframes with cubic Bézier segments (After Effects / Alight Motion level).
 *
 * Data
 *   track = { value: number, keys: Key[] }            one track per property (positionX, scale, glowRadius, timeRemap…)
 *   Key   = { t, v, handles: "smooth" | "broken", curve: Curve }
 *   Curve = { p1: { x, y }, p2: { x, y } }             the segment from this key to the next one
 *         | { fn: "bounce" | "elastic" | "hold" }      a few presets that need a formula
 *   x of P1/P2 is normalised time, clamped to [0, 1] (time never runs backwards);
 *   y is normalised value and is NOT clamped (y < 0 or y > 1 gives overshoot, springs, recoil).
 */

export const PROPERTIES = ["positionX", "positionY", "scale", "rotation", "opacity", "timeRemap", "glowRadius", "glowIntensity"];

const EPS = 1e-5;
const clamp01 = (x) => Math.min(1, Math.max(0, x));

export const curve = (x1, y1, x2, y2) => ({ p1: { x: clamp01(x1), y: y1 }, p2: { x: clamp01(x2), y: y2 } });
export const cloneCurve = (c) => JSON.parse(JSON.stringify(c));

/* ---------- presets ---------- */
export const PRESETS = [
  { id: "linear", name: "Linear", curve: curve(0, 0, 1, 1) },
  { id: "easeIn", name: "Ease In", curve: curve(0.42, 0, 1, 1) },
  { id: "easeOut", name: "Ease Out", curve: curve(0, 0, 0.58, 1) },
  { id: "easeInOut", name: "Ease In-Out", curve: curve(0.65, 0, 0.35, 1) },
  { id: "overshoot", name: "Overshoot", curve: curve(0.34, 1.56, 0.64, 1) },
  { id: "bounce", name: "Bounce", curve: { fn: "bounce" } },
];
export const LIBRARY = [
  { g: "Ease In", id: "inSine", name: "In Sine", curve: curve(0.12, 0, 0.39, 0) },
  { g: "Ease In", id: "inCubic", name: "In Cubic", curve: curve(0.32, 0, 0.67, 0) },
  { g: "Ease In", id: "inExpo", name: "In Expo", curve: curve(0.7, 0, 0.84, 0) },
  { g: "Ease Out", id: "outSine", name: "Out Sine", curve: curve(0.61, 1, 0.88, 1) },
  { g: "Ease Out", id: "outCubic", name: "Out Cubic", curve: curve(0.33, 1, 0.68, 1) },
  { g: "Ease Out", id: "outExpo", name: "Out Expo", curve: curve(0.16, 1, 0.3, 1) },
  { g: "In-Out", id: "ioSine", name: "In-Out Sine", curve: curve(0.37, 0, 0.63, 1) },
  { g: "In-Out", id: "ioExpo", name: "In-Out Expo", curve: curve(0.87, 0, 0.13, 1) },
  { g: "Edit", id: "velocity", name: "Velocity", curve: curve(0.95, 0, 0.05, 1) },
  { g: "Edit", id: "spring", name: "Spring", curve: curve(0.3, 1.6, 0.55, 1) },
  { g: "Edit", id: "backIn", name: "Back In", curve: curve(0.36, 0, 0.66, -0.56) },
  { g: "Edit", id: "recoil", name: "Recoil", curve: curve(0.2, -0.35, 0.4, 1.4) },
  { g: "Edit", id: "elastic", name: "Elastic", curve: { fn: "elastic" } },
  { g: "Edit", id: "hold", name: "Hold", curve: { fn: "hold" } },
];
export const DEFAULT_CURVE = () => curve(0.65, 0, 0.35, 1);

const FN = {
  hold: (x) => (x < 1 ? 0 : 1),
  bounce: (x) => {
    const n = 7.5625, d = 2.75;
    if (x < 1 / d) return n * x * x;
    if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
    if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
    return n * (x -= 2.625 / d) * x + 0.984375;
  },
  elastic: (x) => (x <= 0 || x >= 1 ? clamp01(x) : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * (2 * Math.PI) / 3) + 1),
};

/* ---------- cubic Bézier maths ---------- */
// one coordinate of B(s) with endpoints 0 and 1 and control values a, b
const coord = (a, b, s) => 3 * (1 - s) * (1 - s) * s * a + 3 * (1 - s) * s * s * b + s * s * s;
const dcoord = (a, b, s) => 3 * (1 - s) * (1 - s) * a + 6 * (1 - s) * s * (b - a) + 3 * s * s * (1 - b);

/** Curve parameter s with x(s) = tx: Newton–Raphson (|x(s) − tx| < 1e-5), bisection as a fallback. */
export function solveS(x1, x2, tx) {
  tx = clamp01(tx);
  let s = tx;
  for (let i = 0; i < 8; i++) {
    const err = coord(x1, x2, s) - tx;
    if (Math.abs(err) < EPS) return s;
    const d = dcoord(x1, x2, s);
    if (Math.abs(d) < 1e-7) break;
    s -= err / d;
    if (s < 0 || s > 1) break;
  }
  let lo = 0, hi = 1;
  s = tx;
  for (let i = 0; i < 60; i++) {
    const x = coord(x1, x2, s);
    if (Math.abs(x - tx) < EPS) return s;
    if (x < tx) lo = s; else hi = s;
    s = (lo + hi) / 2;
  }
  return s;
}

/** Eased progress y for normalised time tx in [0, 1]; y may leave [0, 1] (overshoot). */
export function ease(c, tx) {
  if (!c) return ease(DEFAULT_CURVE(), tx);
  if (c.fn) return FN[c.fn](clamp01(tx));
  const s = solveS(c.p1.x, c.p2.x, tx);
  return coord(c.p1.y, c.p2.y, s);
}

/** dy/dx of the easing at tx (slope of the normalised curve). */
export function easeSlope(c, tx) {
  if (c?.fn) { const h = 1e-3, a = clamp01(tx - h), b = clamp01(tx + h); return (FN[c.fn](b) - FN[c.fn](a)) / (b - a || 1); }
  c ||= DEFAULT_CURVE();
  const s = solveS(c.p1.x, c.p2.x, tx);
  const dx = dcoord(c.p1.x, c.p2.x, s);
  return Math.abs(dx) < 1e-9 ? (dcoord(c.p1.y, c.p2.y, s) >= 0 ? 1e6 : -1e6) : dcoord(c.p1.y, c.p2.y, s) / dx;
}

/* ---------- tracks ---------- */
export const createTrack = (value) => ({ value, keys: [] });

/** Index of the segment containing `time` (or -1 before the first / after the last key). */
export function segmentIndex(track, time) {
  const k = track.keys;
  if (k.length < 2 || time < k[0].t || time > k[k.length - 1].t) return -1;
  for (let i = 0; i < k.length - 1; i++) if (time >= k[i].t && time <= k[i + 1].t) return i;
  return -1;
}

/** Value of the property at `time` (seconds). */
export function valueAt(track, time) {
  const k = track.keys;
  if (!k.length) return track.value;
  if (time <= k[0].t) return k[0].v;
  if (time >= k[k.length - 1].t) return k[k.length - 1].v;
  const i = segmentIndex(track, time), a = k[i], b = k[i + 1];
  return a.v + (b.v - a.v) * ease(a.curve, (time - a.t) / (b.t - a.t));
}

/** Speed: first derivative of the value, in property units per second. */
export function speedAt(track, time) {
  const i = segmentIndex(track, time);
  if (i < 0) return 0;
  const a = track.keys[i], b = track.keys[i + 1], dT = b.t - a.t;
  return ((b.v - a.v) / dT) * easeSlope(a.curve, (time - a.t) / dT);
}

const near = (a, b, tol) => Math.abs(a - b) <= tol;

/** Adds or updates a key at `time`. New keys get a smooth ease. Returns the key. */
export function setKey(track, time, value, tol = 1 / 120) {
  const hit = track.keys.find((k) => near(k.t, time, tol));
  if (hit) { hit.v = value; return hit; }
  const key = { t: time, v: value, handles: "smooth", curve: DEFAULT_CURVE() };
  track.keys.push(key);
  track.keys.sort((a, b) => a.t - b.t);
  return key;
}

export function removeKey(track, time, tol = 1 / 120) {
  const i = track.keys.findIndex((k) => near(k.t, time, tol));
  if (i < 0) return false;
  track.value = valueAt(track, time);
  track.keys.splice(i, 1);
  return true;
}

/** Changing a value at `time`: edits/creates a key if the property is animated, else the static value. */
export function setValue(track, time, value, tol) {
  if (track.keys.length) setKey(track, time, value, tol);
  else track.value = value;
}

/* ---------- handles in absolute (time, value) space ---------- */
/** Out-handle of key i (P1 of segment i) and in-handle of key i (P2 of segment i−1), as {t, v}. */
export function outHandle(track, i) {
  const a = track.keys[i], b = track.keys[i + 1];
  if (!b || a.curve?.fn) return null;
  return { t: a.t + a.curve.p1.x * (b.t - a.t), v: a.v + a.curve.p1.y * (b.v - a.v) };
}
export function inHandle(track, i) {
  const a = track.keys[i - 1], b = track.keys[i];
  if (!a || a.curve?.fn) return null;
  return { t: a.t + a.curve.p2.x * (b.t - a.t), v: a.v + a.curve.p2.y * (b.v - a.v) };
}

/** Real slope (value units per second) of a handle direction. */
const outSlope = (track, i) => { const a = track.keys[i], b = track.keys[i + 1], c = a.curve.p1; return c.x < EPS ? null : ((b.v - a.v) / (b.t - a.t)) * (c.y / c.x); };
const inSlope = (track, i) => { const a = track.keys[i - 1], b = track.keys[i], c = a.curve.p2; return 1 - c.x < EPS ? null : ((b.v - a.v) / (b.t - a.t)) * ((1 - c.y) / (1 - c.x)); };

/** Rotates the opposite handle of key i so both handles share `slope` (smooth key), keeping its time influence. */
function mirror(track, i, side, slope) {
  if (slope === null || !Number.isFinite(slope)) return;
  if (side === "out") {
    const a = track.keys[i - 1], b = track.keys[i];
    if (!a || a.curve?.fn || Math.abs(b.v - a.v) < EPS) return;
    const c = a.curve.p2, dT = b.t - a.t, dV = b.v - a.v;
    c.y = 1 - (slope * (1 - c.x) * dT) / dV;
  } else {
    const a = track.keys[i], b = track.keys[i + 1];
    if (!b || a.curve?.fn || Math.abs(b.v - a.v) < EPS) return;
    const c = a.curve.p1, dT = b.t - a.t, dV = b.v - a.v;
    c.y = (slope * c.x * dT) / dV;
  }
}

/**
 * Moves a handle of key i to an absolute point {t, v}. side = "out" (towards the next key) or "in".
 * x stays inside its segment; y is free. A smooth key also turns its other handle to stay collinear.
 */
export function moveHandle(track, i, side, point) {
  const key = track.keys[i];
  if (side === "out") {
    const b = track.keys[i + 1];
    if (!b || key.curve?.fn) return;
    const dT = b.t - key.t, dV = b.v - key.v;
    key.curve.p1.x = clamp01((point.t - key.t) / dT);
    if (Math.abs(dV) > EPS) key.curve.p1.y = (point.v - key.v) / dV;
    if (key.handles === "smooth") mirror(track, i, "out", outSlope(track, i));
  } else {
    const a = track.keys[i - 1];
    if (!a || a.curve?.fn) return;
    const dT = key.t - a.t, dV = key.v - a.v;
    a.curve.p2.x = clamp01((point.t - a.t) / dT);
    if (Math.abs(dV) > EPS) a.curve.p2.y = (point.v - a.v) / dV;
    if (key.handles === "smooth") mirror(track, i, "in", inSlope(track, i));
  }
}

/** Speed-graph drag: set the speed (units/s) and influence (0..1) of a handle of key i. */
export function setHandleSpeed(track, i, side, speed, influence) {
  const inf = Math.min(1, Math.max(0.01, influence));
  if (side === "out") {
    const a = track.keys[i], b = track.keys[i + 1];
    if (!b || a.curve?.fn) return;
    const dT = b.t - a.t, dV = b.v - a.v;
    a.curve.p1.x = inf;
    if (Math.abs(dV) > EPS) a.curve.p1.y = (speed * inf * dT) / dV;
    if (a.handles === "smooth") mirror(track, i, "out", speed);
  } else {
    const a = track.keys[i - 1], b = track.keys[i];
    if (!a || a.curve?.fn) return;
    const dT = b.t - a.t, dV = b.v - a.v;
    a.curve.p2.x = 1 - inf;
    if (Math.abs(dV) > EPS) a.curve.p2.y = 1 - (speed * inf * dT) / dV;
    if (b.handles === "smooth") mirror(track, i, "in", speed);
  }
}

/** Speed at a key on each side (units per second). */
export const keySpeed = (track, i, side) => {
  const k = track.keys;
  if (side === "out") return k[i + 1] ? speedAt(track, k[i].t + 1e-6 * (k[i + 1].t - k[i].t)) : 0;
  return k[i - 1] ? speedAt(track, k[i].t - 1e-6 * (k[i].t - k[i - 1].t)) : 0;
};

export function setHandleMode(track, i, mode) {
  const key = track.keys[i];
  key.handles = mode;
  if (mode === "smooth") mirror(track, i, "out", track.keys[i + 1] ? outSlope(track, i) : null);
}

/** Vertical range of the value graph: all samples and handles, so the grid grows with overshoot. */
export function graphBounds(track, samples = 160) {
  const k = track.keys;
  if (!k.length) return { t0: 0, t1: 1, v0: track.value - 1, v1: track.value + 1 };
  const t0 = k[0].t, t1 = k[k.length - 1].t;
  let v0 = Infinity, v1 = -Infinity;
  for (let n = 0; n <= samples; n++) { const v = valueAt(track, t0 + ((t1 - t0) * n) / samples); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  for (let i = 0; i < k.length; i++) for (const h of [outHandle(track, i), inHandle(track, i)]) if (h) { v0 = Math.min(v0, h.v); v1 = Math.max(v1, h.v); }
  if (v1 - v0 < EPS) { v0 -= 1; v1 += 1; }
  const pad = (v1 - v0) * 0.12;
  return { t0, t1: t1 > t0 ? t1 : t0 + 1, v0: v0 - pad, v1: v1 + pad };
}
