/* Захват объекта (owner 2026-12-04): a classic tracker, no neural net. Corners of the chosen frame are followed from frame
   to frame: good corner points inside the frame (Shi-Tomasi) ride pyramidal Lucas-Kanade with a forward-backward check, a
   robust fit (RANSAC) gives a similarity (Точка: move, size, turn) or a homography (Плоскость: 4 corners with perspective),
   and the frame's 4 corners are moved by it. Pure math: no DOM, so it can be tested in Node. */

/* ---------- grey pictures and pyramids ---------- */
/** Grey Float32 picture from RGBA bytes. */
export function toGray(rgba, w, h) {
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
  return { d: g, w, h };
}
function half(im) {
  const w = im.w >> 1, h = im.h >> 1, d = new Float32Array(w * h), s = im.d, W = im.w;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = 2 * y * W + 2 * x;
    d[y * w + x] = (s[i] + s[i + 1] + s[i + W] + s[i + W + 1]) * 0.25;
  }
  return { d, w, h };
}
export function pyramid(im, levels = 3) {
  const p = [im];
  while (p.length < levels && p[p.length - 1].w > 40 && p[p.length - 1].h > 40) p.push(half(p[p.length - 1]));
  return p;
}
function at(im, x, y) {   // bilinear, edges clamped
  const w = im.w, h = im.h;
  x = Math.max(0, Math.min(w - 1.001, x)); y = Math.max(0, Math.min(h - 1.001, y));
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * w + x0, d = im.d;
  return (d[i] * (1 - fx) + d[i + 1] * fx) * (1 - fy) + (d[i + w] * (1 - fx) + d[i + w + 1] * fx) * fy;
}

/* ---------- geometry ---------- */
export function inPoly(x, y, q) {   // q = [x0,y0,x1,y1,...]
  let inside = false;
  for (let i = 0, n = q.length / 2, j = n - 1; i < n; j = i++) {
    const xi = q[2 * i], yi = q[2 * i + 1], xj = q[2 * j], yj = q[2 * j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Similarity (scale s, turn a, move tx ty) taking points A to B by least squares: [x,y] -> s R(a) [x,y] + t. */
export function fitSim(A, B) {
  const n = A.length / 2;
  let ax = 0, ay = 0, bx = 0, by = 0;
  for (let i = 0; i < n; i++) { ax += A[2 * i]; ay += A[2 * i + 1]; bx += B[2 * i]; by += B[2 * i + 1]; }
  ax /= n; ay /= n; bx /= n; by /= n;
  let sxx = 0, sxy = 0, den = 0;
  for (let i = 0; i < n; i++) {
    const x = A[2 * i] - ax, y = A[2 * i + 1] - ay, u = B[2 * i] - bx, v = B[2 * i + 1] - by;
    sxx += x * u + y * v; sxy += x * v - y * u; den += x * x + y * y;
  }
  const a = den > 1e-9 ? sxx / den : 1, b = den > 1e-9 ? sxy / den : 0;   // a = s cos, b = s sin
  return { a, b, tx: bx - a * ax + b * ay, ty: by - b * ax - a * ay, s: Math.hypot(a, b), ang: Math.atan2(b, a) };
}
export const simApply = (S, x, y) => [S.a * x - S.b * y + S.tx, S.b * x + S.a * y + S.ty];
/** Homography (3x3, h[8] = 1) taking points A to B, least squares (DLT, n >= 4). */
export function fitHom(A, B) {
  const n = A.length / 2;
  // normal equations of the 8 unknowns
  const M = Array.from({ length: 8 }, () => new Float64Array(9));
  const add = (r, rhs) => { for (let i = 0; i < 8; i++) { if (!r[i]) continue; for (let j = 0; j < 8; j++) M[i][j] += r[i] * r[j]; M[i][8] += r[i] * rhs; } };
  // condition: centre and scale both sides
  const norm = (P) => { let cx = 0, cy = 0; for (let i = 0; i < n; i++) { cx += P[2 * i]; cy += P[2 * i + 1]; } cx /= n; cy /= n;
    let d = 0; for (let i = 0; i < n; i++) d += Math.hypot(P[2 * i] - cx, P[2 * i + 1] - cy); const k = d > 0 ? (n * Math.SQRT2) / d : 1; return { cx, cy, k }; };
  const na = norm(A), nb = norm(B);
  for (let i = 0; i < n; i++) {
    const x = (A[2 * i] - na.cx) * na.k, y = (A[2 * i + 1] - na.cy) * na.k, u = (B[2 * i] - nb.cx) * nb.k, v = (B[2 * i + 1] - nb.cy) * nb.k;
    add([x, y, 1, 0, 0, 0, -u * x, -u * y], u);
    add([0, 0, 0, x, y, 1, -v * x, -v * y], v);
  }
  const h = solve(M);
  if (!h) return null;
  // undo the conditioning: H = Tb^-1 * Hn * Ta
  const Hn = [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
  const Ta = [na.k, 0, -na.k * na.cx, 0, na.k, -na.k * na.cy, 0, 0, 1];
  const Tbi = [1 / nb.k, 0, nb.cx, 0, 1 / nb.k, nb.cy, 0, 0, 1];
  const H = mul3(Tbi, mul3(Hn, Ta));
  return H.map((x) => x / H[8]);
}
function solve(M) {   // Gauss with pivoting, 8x9
  const n = 8;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      if (f) for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j];
    }
  }
  return Array.from({ length: n }, (_, i) => M[i][n] / M[i][i]);
}
export function mul3(A, B) {
  const C = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[3 * i + j] = A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j];
  return C;
}
export function homApply(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}
/** Homography taking the unit square (0,0)(1,0)(1,1)(0,1) to quad q. */
export const squareTo = (q) => fitHom([0, 0, 1, 0, 1, 1, 0, 1], q);

/* ---------- corner points (Shi-Tomasi) ---------- */
export function goodPoints(im, quad, max = 60, minDist = 7, keep = []) {
  const { w, h, d } = im, R = 2, pts = [];
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let i = 0; i < 4; i++) { x0 = Math.min(x0, quad[2 * i]); x1 = Math.max(x1, quad[2 * i]); y0 = Math.min(y0, quad[2 * i + 1]); y1 = Math.max(y1, quad[2 * i + 1]); }
  x0 = Math.max(R + 2, Math.floor(x0)); y0 = Math.max(R + 2, Math.floor(y0)); x1 = Math.min(w - R - 3, Math.ceil(x1)); y1 = Math.min(h - R - 3, Math.ceil(y1));
  let best = 0;
  const step = Math.max(1, Math.round(Math.sqrt(((x1 - x0) * (y1 - y0)) / 6000)));   // big frames: sample every few pixels
  for (let y = y0; y <= y1; y += step) for (let x = x0; x <= x1; x += step) {
    if (!inPoly(x, y, quad)) continue;
    let a = 0, b = 0, c = 0;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const k = (y + j) * w + x + i, gx = (d[k + 1] - d[k - 1]) * 0.5, gy = (d[k + w] - d[k - w]) * 0.5;
      a += gx * gx; b += gx * gy; c += gy * gy;
    }
    const ev = (a + c) / 2 - Math.sqrt(((a - c) / 2) ** 2 + b * b);   // the smaller eigenvalue: big only at corners
    if (ev > 0) { pts.push([ev, x, y]); if (ev > best) best = ev; }
  }
  pts.sort((p, q) => q[0] - p[0]);
  const out = [], md2 = minDist * minDist, taken = keep.slice();
  for (const [ev, x, y] of pts) {
    if (ev < best * 0.03 || out.length / 2 >= max) break;
    let ok = true;
    for (let i = 0; i < taken.length; i += 2) if ((taken[i] - x) ** 2 + (taken[i + 1] - y) ** 2 < md2) { ok = false; break; }
    if (ok) { out.push(x, y); taken.push(x, y); }
  }
  return out;
}

/* ---------- Lucas-Kanade ---------- */
const WIN = 6;   // window radius (13x13)
function lkPoint(P0, P1, x, y, gx0 = 0, gy0 = 0) {
  let gx = gx0, gy = gy0;
  for (let L = P0.length - 1; L >= 0; L--) {
    const I = P0[L], J = P1[L], s = 1 / (1 << L), px = x * s, py = y * s;
    gx *= L === P0.length - 1 ? s : 2; gy *= L === P0.length - 1 ? s : 2;
    let a = 0, b = 0, c = 0;
    const ix = [], iy = [], iv = [];
    for (let j = -WIN; j <= WIN; j++) for (let i = -WIN; i <= WIN; i++) {
      const X = px + i, Y = py + j, v = at(I, X, Y), dx = (at(I, X + 1, Y) - at(I, X - 1, Y)) * 0.5, dy = (at(I, X, Y + 1) - at(I, X, Y - 1)) * 0.5;
      ix.push(dx); iy.push(dy); iv.push(v); a += dx * dx; b += dx * dy; c += dy * dy;
    }
    const det = a * c - b * b;
    if (det < 1e-6) return null;
    let dx = 0, dy = 0;
    for (let it = 0; it < 12; it++) {
      let ex = 0, ey = 0, k = 0;
      for (let j = -WIN; j <= WIN; j++) for (let i = -WIN; i <= WIN; i++, k++) {
        const e = iv[k] - at(J, px + i + gx + dx, py + j + gy + dy);
        ex += e * ix[k]; ey += e * iy[k];
      }
      const ux = (c * ex - b * ey) / det, uy = (a * ey - b * ex) / det;
      dx += ux; dy += uy;
      if (ux * ux + uy * uy < 1e-4) break;
    }
    gx += dx; gy += dy;
  }
  return [x + gx, y + gy];
}
/** Points of pyramid P0 followed into P1; null where lost or not coming back (forward-backward > 1 px). */
export function lkTrack(P0, P1, pts, guess) {
  const out = [];
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i], y = pts[i + 1], g = guess ? guess(x, y) : [x, y];
    const f = lkPoint(P0, P1, x, y, g[0] - x, g[1] - y);
    if (!f || f[0] < 1 || f[1] < 1 || f[0] > P0[0].w - 2 || f[1] > P0[0].h - 2) { out.push(null); continue; }
    const b = lkPoint(P1, P0, f[0], f[1], x - f[0], y - f[1]);
    out.push(b && (b[0] - x) ** 2 + (b[1] - y) ** 2 < 1 ? f : null);
  }
  return out;
}

/* ---------- robust fit ---------- */
function ransac(A, B, plane, thr = 2) {
  const n = A.length / 2, need = plane ? 4 : 2;
  if (n < need) return null;
  let best = null, bestIn = [];
  const iters = n <= need ? 1 : 120;
  for (let it = 0; it < iters; it++) {
    const idx = new Set();
    while (idx.size < need) idx.add(n <= need ? idx.size : (Math.random() * n) | 0);
    const ia = [], ib = [];
    for (const i of idx) { ia.push(A[2 * i], A[2 * i + 1]); ib.push(B[2 * i], B[2 * i + 1]); }
    const M = plane ? fitHom(ia, ib) : fitSim(ia, ib);
    if (!M) continue;
    const ins = [];
    for (let i = 0; i < n; i++) {
      const p = plane ? homApply(M, A[2 * i], A[2 * i + 1]) : simApply(M, A[2 * i], A[2 * i + 1]);
      if ((p[0] - B[2 * i]) ** 2 + (p[1] - B[2 * i + 1]) ** 2 < thr * thr) ins.push(i);
    }
    if (ins.length > bestIn.length) { bestIn = ins; best = M; }
  }
  if (bestIn.length < need) return null;
  const ia = [], ib = [];
  for (const i of bestIn) { ia.push(A[2 * i], A[2 * i + 1]); ib.push(B[2 * i], B[2 * i + 1]); }
  const M = (plane ? fitHom(ia, ib) : fitSim(ia, ib)) || best;
  return { M, inliers: bestIn };
}

/* ---------- finding the object again (owner 2026-12-04: «в аниме часто рука прикрывает объект») ----------
   Small pictures (templates) of the corner points are cut from the last good frame; while the object is hidden the
   frame keeps gliding with its last speed, and every frame each template is looked for around where it should be
   (normalised cross-correlation, coarse on the half-size picture, then exact). Enough matching templates that agree
   on one move = the object is back. */
const TR = 5;   // template radius (11x11)
function cutTemplate(im, x, y) {
  const t = new Float32Array((2 * TR + 1) ** 2); let k = 0, m = 0;
  for (let j = -TR; j <= TR; j++) for (let i = -TR; i <= TR; i++) { const v = at(im, x + i, y + j); t[k++] = v; m += v; }
  m /= t.length; let d = 0;
  for (let i = 0; i < t.length; i++) { t[i] -= m; d += t[i] * t[i]; }
  return d > 1e-3 ? { t, n: Math.sqrt(d) } : null;
}
function ncc(im, T, x, y, step) {   // template T against picture im at (x, y); step 2 = every other pixel (half picture)
  let k = 0, m = 0, sxy = 0, sxx = 0;
  const vals = new Float32Array(T.t.length);
  for (let j = -TR; j <= TR; j++) for (let i = -TR; i <= TR; i++) { const v = at(im, x + i * step, y + j * step); vals[k++] = v; m += v; }
  m /= vals.length;
  for (let i = 0; i < vals.length; i++) { const v = vals[i] - m; sxy += v * T.t[i]; sxx += v * v; }
  return sxx > 1e-3 ? sxy / (Math.sqrt(sxx) * T.n) : -1;
}
function findTemplate(im, T, px, py, R) {
  let best = -2, bx = px, by = py;
  for (let y = py - R; y <= py + R; y += 2) for (let x = px - R; x <= px + R; x += 2) {   // coarse: every 2 px
    const c = ncc(im, T, x, y, 1); if (c > best) { best = c; bx = x; by = y; }
  }
  const cx = bx, cy = by;
  for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) { const c = ncc(im, T, x, y, 1); if (c > best) { best = c; bx = x; by = y; } }
  return [bx, by, best];
}

/**
 * One tracker: start(pyr, quad) then step(pyr) for every next frame (either direction).
 * step returns { quad, ok: true } while the object is seen, { quad: guess, ok: false } while it is hidden and being
 * looked for (the runner gives up after a while and fills found gaps smoothly).
 */
export function makeTracker(plane) {
  let prev = null, pts = [], quad = null, n0 = 0, vel = null, last = null, lostN = 0, guess = null;
  const ap = plane ? homApply : simApply;
  const minIn = () => Math.max(plane ? 5 : 3, n0 * 0.15);
  const fitOf = (A, B) => {
    let fit = A.length / 2 >= (plane ? 6 : 3) ? ransac(A, B, plane) : null;
    if (!fit && plane && A.length / 2 >= 3) fit = ((r) => r && { M: simToHom(r.M), inliers: r.inliers })(ransac(A, B, false));   // too few for perspective: move/size/turn
    return fit;
  };
  const cent = (q) => [(q[0] + q[2] + q[4] + q[6]) / 4, (q[1] + q[3] + q[5] + q[7]) / 4];
  const remember = (P) => {   // templates of the points from this good frame
    const T = [];
    for (let i = 0; i < pts.length && T.length < 50; i += 2) { const t = cutTemplate(P[0], pts[i], pts[i + 1]); if (t) T.push([pts[i], pts[i + 1], t]); }
    last = { quad: quad.slice(), T };
  };
  return {
    start(P, q) {
      prev = P; quad = q.slice(); lostN = 0; vel = [0, 0];
      pts = goodPoints(P[0], quad, 60, Math.max(5, Math.min(P[0].w, P[0].h) / 60));
      n0 = pts.length / 2;
      remember(P);
      return n0 >= (plane ? 6 : 3);
    },
    step(P) {
      if (lostN === 0) {
        const moved = lkTrack(prev, P, pts);
        const A = [], B = [];
        moved.forEach((p, i) => { if (p) { A.push(pts[2 * i], pts[2 * i + 1]); B.push(p[0], p[1]); } });
        const fit = fitOf(A, B);
        if (fit && fit.inliers.length >= minIn()) {
          const c0 = cent(quad);
          quad = Array.from({ length: 4 }, (_, i) => ap(fit.M, quad[2 * i], quad[2 * i + 1])).flat();
          const c1 = cent(quad); vel = [c1[0] - c0[0], c1[1] - c0[1]];
          pts = fit.inliers.flatMap((i) => [B[2 * i], B[2 * i + 1]]);
          // fresh points only while the fit is clean: a hand coming over the object must not lend its own corners
          if (pts.length / 2 < n0 * 0.6 && fit.inliers.length / (A.length / 2) > 0.7) pts = pts.concat(goodPoints(P[0], quad, Math.max(0, 60 - pts.length / 2), Math.max(5, Math.min(P[0].w, P[0].h) / 60), pts));
          prev = P;
          if (fit.inliers.length / (A.length / 2) > 0.6) remember(P);   // keep the look of the object up to date
          return { quad: quad.slice(), ok: true };
        }
        lostN = 0; guess = last.quad.slice();
      }
      // hidden: glide on with the last speed (slowing down), look for the remembered pieces around the guess
      lostN++;
      const k = Math.pow(0.92, lostN), dx = vel[0] * k, dy = vel[1] * k;
      guess = guess.map((v, i) => v + (i % 2 ? dy : dx));
      const [gx, gy] = cent(guess), [lx, ly] = cent(last.quad), sx = gx - lx, sy = gy - ly;
      const R = Math.min(60, 10 + lostN * 3), A = [], B = [];
      for (const [x, y, T] of last.T) {
        const [fx, fy, c] = findTemplate(P[0], T, Math.round(x + sx), Math.round(y + sy), R);
        if (c > 0.82) { A.push(x, y); B.push(fx, fy); }
      }
      const fit = A.length / 2 >= Math.max(plane ? 6 : 3, last.T.length * 0.35) ? ransac(A, B, plane, 2.5) : null;
      if (fit && fit.inliers.length >= Math.max(plane ? 6 : 3, last.T.length * 0.3)) {   // found again
        quad = Array.from({ length: 4 }, (_, i) => ap(fit.M, last.quad[2 * i], last.quad[2 * i + 1])).flat();
        pts = fit.inliers.flatMap((i) => [B[2 * i], B[2 * i + 1]]);
        if (pts.length / 2 < n0 * 0.6) pts = pts.concat(goodPoints(P[0], quad, Math.max(0, 60 - pts.length / 2), Math.max(5, Math.min(P[0].w, P[0].h) / 60), pts));
        prev = P; lostN = 0; vel = [0, 0]; remember(P);
        return { quad: quad.slice(), ok: true, found: true };
      }
      prev = P;
      return { quad: guess.slice(), ok: false };
    },
    get points() { return pts; },
    get hidden() { return lostN; },
  };
}
const simToHom = (S) => [S.a, -S.b, S.tx, S.b, S.a, S.ty, 0, 0, 1];

/* ---------- stored track: samples [srcT, u0,v0, u1,v1, u2,v2, u3,v3] (parts of the video picture, source seconds) ---------- */
/** Quad (8 parts of the picture) at source time `st`; held at the ends. */
export function quadAt(trk, st) {
  const s = trk?.s;
  if (!s?.length) return null;
  if (st <= s[0][0]) return s[0].slice(1);
  if (st >= s[s.length - 1][0]) return s[s.length - 1].slice(1);
  let lo = 0, hi = s.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m][0] <= st) lo = m; else hi = m; }
  const a = s[lo], b = s[hi], f = (st - a[0]) / (b[0] - a[0] || 1);
  return a.slice(1).map((v, i) => v + (b[i + 1] - v) * f);
}
/** New samples replace the old ones inside their time range. */
export function mergeSamples(old, add) {
  if (!add.length) return old || [];
  const t0 = Math.min(add[0][0], add[add.length - 1][0]), t1 = Math.max(add[0][0], add[add.length - 1][0]);
  return [...(old || []).filter((x) => x[0] < t0 - 1e-4 || x[0] > t1 + 1e-4), ...add].sort((a, b) => a[0] - b[0]);
}
/** Preset frames (owner: «не только квадрат»): quad in picture parts around centre (cx, cy), `ar` = picture w/h. */
export const TRACK_SHAPES = [["free", "4 угла"], ["square", "Квадрат"], ["circle", "Круг"], ["screen", "Экран"], ["phone", "Телефон"], ["face", "Лицо"]];
export function presetQuad(shape, cx, cy, ar, size = 0.3) {   // ar = picture width / height
  const [w, h] = { square: [1, 1], circle: [1, 1], screen: [16 / 9, 1], phone: [9 / 16, 1], face: [0.75, 1], free: [1, 1] }[shape] || [1, 1];
  const short = Math.min(ar, 1), ux = (size * short * w) / 2 / ar, uy = (size * short * h) / 2;
  if (shape === "free") return [cx - ux * 0.8, cy - uy, cx + ux * 0.8, cy - uy, cx + ux, cy + uy, cx - ux, cy + uy];
  return [cx - ux, cy - uy, cx + ux, cy - uy, cx + ux, cy + uy, cx - ux, cy + uy];
}
