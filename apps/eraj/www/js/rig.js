/* Кости (owner 2026-12-03, "мини-блендер"): a picture gets a skeleton; turning a joint bends the picture like a
 * Blender armature, keys and curves work like every other setting (props "bone.<joint id>" in item.kf / item.bk).
 * A grid mesh over the picture follows the bones (each point = mix of its 3 nearest bones), drawn by WebGL; hair
 * strands swing after the head on their own (a small spring, worked out from the keys, so the export is the same).
 *
 * item.rig = { j: [{ id, name, p, u, v }], ang: { id: degrees }, paint: { gridIndex: owner joint id }, sway: 0..100, v }
 *   u, v = rest place of the joint in the picture box (0..1); a bone = joint -> its child, turned by the joint. */

import { getProp } from "./keyframes.js";

/* [id, chip name (null = not a part you pick), parent, u, v, r] - fits a standing figure; the user drags the circles.
   r = thickness of the bone parent -> this joint, in torso lengths (a wide body and thin arms keep the side of a
   hoodie still when the arm goes up); r 0 = only a link (shoulders hang on the body, strands on the head), it bends nothing. */
const TEMPLATE = [
  ["root", null, null, 0.5, 0.79, 0],
  ["body", "Тело", "root", 0.5, 0.79, 0],
  ["neck", "Голова", "body", 0.5, 0.52, 0.42],
  ["headTop", null, "neck", 0.5, 0.25, 0.8],
  ["hairF", "Чёлка", "neck", 0.5, 0.3, 0],
  ["hairFt", null, "hairF", 0.47, 0.44, 0.13],
  ["hairL", "Прядь Л", "neck", 0.4, 0.34, 0],
  ["hairLt", null, "hairL", 0.385, 0.43, 0.1],
  ["hairR", "Прядь П", "neck", 0.6, 0.34, 0],
  ["hairRt", null, "hairR", 0.615, 0.43, 0.1],
  ["shL", "Плечо Л", "body", 0.39, 0.59, 0],
  ["elL", "Локоть Л", "shL", 0.363, 0.68, 0.11],
  ["wrL", "Кисть Л", "elL", 0.357, 0.76, 0.1],
  ["haL", null, "wrL", 0.357, 0.8, 0.09],
  ["shR", "Плечо П", "body", 0.61, 0.59, 0],
  ["elR", "Локоть П", "shR", 0.637, 0.68, 0.11],
  ["wrR", "Кисть П", "elR", 0.643, 0.76, 0.1],
  ["haR", null, "wrR", 0.643, 0.8, 0.09],
  ["hipL", "Бедро Л", "root", 0.457, 0.8, 0],
  ["knL", "Колено Л", "hipL", 0.452, 0.87, 0.14],
  ["anL", null, "knL", 0.447, 0.94, 0.12],
  ["hipR", "Бедро П", "root", 0.543, 0.8, 0],
  ["knR", "Колено П", "hipR", 0.548, 0.87, 0.14],
  ["anR", null, "knR", 0.553, 0.94, 0.12],
];
/** Which bones lie in front: hair over the face, arms over the body. Smaller = closer. */
const DEPTH = (id) => (/^hair/.test(id) ? 0.1 : /^(sh|el|wr|ha)/.test(id) ? 0.25 : id === "neck" ? 0.45 : /^(hip|kn|an)/.test(id) ? 0.6 : 0.55);

export const makeRig = () => ({ j: TEMPLATE.map(([id, name, p, u, v, r]) => ({ id, name, p, u, v, r })), ang: {}, paint: {}, sway: 50, v: 1 });
/** Puts the standing-figure skeleton back (keys and pose stay). */
export function resetTemplate(rig) { rig.j = makeRig().j; rig.paint = {}; rig.v = (rig.v || 0) + 1; }
export const rigParts = (rig) => rig.j.filter((j) => j.name);
export const rigProps = (item) => (item?.rig ? rigParts(item.rig).map((j) => "bone." + j.id) : []);
export const isHair = (id) => /^hair/.test(id || "");

/* ---------- pose: 2D affine matrices [a, b, c, d, e, f] in "aspect space" (x = u * w/h, y = v) ---------- */
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const app = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const rotAbout = (x, y, deg) => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [c, s, -s, c, x - c * x + s * y, y - s * x - c * y];
};
const ID = [1, 0, 0, 1, 0, 0];

/** Angle of every joint at `local` seconds, hair swing included. */
export function anglesAt(item, local) {
  const rig = item.rig, out = {};
  for (const j of rig.j) out[j.id] = j.name ? getProp(item, "bone." + j.id, local) || 0 : 0;
  const s = (rig.sway ?? 50) / 100;
  if (s > 0) for (const j of rig.j) if (j.name && isHair(j.id)) out[j.id] += swing(item, j, local) * s;
  return out;
}
/** World turn of joint `id` (its own angle plus all its parents'), from the keys only. */
function worldTurn(item, id, local) {
  let a = 0, j = item.rig.j.find((x) => x.id === id);
  while (j) { if (j.name) a += getProp(item, "bone." + j.id, local) || 0; j = item.rig.j.find((x) => x.id === j.p); }
  return a;
}
/** Hair lags behind the head and springs back (a damped spring run over the last 0.8 s), plus a light breeze. */
function swing(item, j, local) {
  const dt = 1 / 60, T = 0.8;
  let th = worldTurn(item, j.p, local - T), phi = th, vel = 0;
  for (let t = local - T + dt; t <= local + 1e-6; t += dt) {
    th = worldTurn(item, j.p, t);
    const acc = 90 * (th - phi) - 9 * vel;   // stiffness, damping
    vel += acc * dt; phi += vel * dt;
  }
  const lag = Math.max(-45, Math.min(45, (phi - th) * 1.6));
  const seed = j.id.length * 1.7 + j.id.charCodeAt(j.id.length - 1) * 0.13;
  return lag + 4 * Math.sin(2 * Math.PI * 0.55 * local + seed) + 1.5 * Math.sin(2 * Math.PI * 1.3 * local + seed * 2);
}

/** Matrices of every joint for angles `ang`; aspect = box w / h. */
export function poseOf(rig, ang, aspect) {
  const M = {};
  for (const j of rig.j) {
    const r = rotAbout(j.u * aspect, j.v, ang[j.id] || 0);
    M[j.id] = j.p && M[j.p] ? mul(M[j.p], r) : r;
  }
  return M;
}
/** Where each joint is now, in box parts (0..1). */
export function jointsAt(rig, ang, aspect) {
  const M = poseOf(rig, ang, aspect), out = {};
  for (const j of rig.j) {
    const m = j.p ? M[j.p] : ID, [x, y] = app(m, j.u * aspect, j.v);
    out[j.id] = { u: x / aspect, v: y };
  }
  return out;
}

/* ---------- binding: which bones move each grid point (cached until the joints or the brush change) ---------- */
export const GRID = 60;
const bindCache = new WeakMap();
/** Bones that bend the picture (links skipped), each with its thickness in aspect units. */
function bones(rig, aspect) {
  const by = Object.fromEntries(rig.j.map((j) => [j.id, j]));
  const n = by.neck, b0 = by.body, L = n && b0 ? Math.max(0.05, Math.hypot((n.u - b0.u) * aspect, n.v - b0.v)) : 0.25;
  return rig.j.filter((j) => j.p && by[j.p] && (j.r ?? 0.12) > 0).map((j) => ({ owner: j.p, a: by[j.p], b: j, r: (j.r ?? 0.12) * L }))
    .filter((b) => Math.hypot(b.a.u - b.b.u, b.a.v - b.b.v) > 1e-4);
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
export function bindOf(rig, aspect) {
  const key = `${rig.v}|${aspect.toFixed(3)}`, old = bindCache.get(rig);
  if (old?.key === key) return old;
  const B = bones(rig, aspect), n = GRID + 1, w = [];
  for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) {
    const u = gx / GRID, v = gy / GRID, idx = gy * n + gx, painted = rig.paint?.[idx];
    if (painted && rig.j.some((j) => j.id === painted)) { w.push([[painted, 1]]); continue; }
    // distance in bone thicknesses: a point inside a thin arm belongs to the arm, the hoodie's side to the wide body
    const d = B.map((b) => [b.owner, segDist(u * aspect, v, b.a.u * aspect, b.a.v, b.b.u * aspect, b.b.v) / b.r]).sort((a, b) => a[1] - b[1]).slice(0, 3);
    const raw = d.map(([o, dn]) => [o, 1 / (Math.pow(dn, 8) + 0.02)]), sum = raw.reduce((s, x) => s + x[1], 0) || 1;
    const merged = {};
    for (const [o, x] of raw) merged[o] = (merged[o] || 0) + x / sum;
    w.push(Object.entries(merged));
  }
  const res = { key, w };
  bindCache.set(rig, res);
  return res;
}
/** Brush: grid points within radius r (box parts, measured on the height) of (u, v) now belong to `owner`. */
export function paintAt(rig, aspect, u, v, r, owner) {
  const n = GRID + 1;
  let changed = false;
  for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) {
    if (Math.hypot((gx / GRID - u) * aspect, gy / GRID - v) > r) continue;
    const idx = gy * n + gx;
    if (owner ? rig.paint[idx] !== owner : idx in rig.paint) { changed = true; if (owner) rig.paint[idx] = owner; else delete rig.paint[idx]; }
  }
  if (changed) rig.v = (rig.v || 0) + 1;
  return changed;
}

/* ---------- drawing with WebGL (one draw call); without WebGL the picture is drawn unbent ---------- */
const PAD = 0.45;   // room around the box for limbs that swing out of it
let G = null;
function glSetup() {
  if (G !== null) return G;
  try {
    const cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(2, 2) : document.createElement("canvas");
    const gl = cv.getContext("webgl", { premultipliedAlpha: true, preserveDrawingBuffer: true, alpha: true, depth: true, antialias: true });
    if (!gl) return (G = false);
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec3 p;attribute vec2 t;varying vec2 v;void main(){v=t;gl_Position=vec4(p,1.0);}"));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, "precision mediump float;uniform sampler2D s;varying vec2 v;void main(){vec4 c=texture2D(s,v);if(c.a<0.04)discard;gl_FragColor=c;}"));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return (G = false);
    gl.useProgram(pr);
    const n = GRID + 1, uv = new Float32Array(n * n * 2), idx = new Uint16Array(GRID * GRID * 6);
    for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) { uv[(gy * n + gx) * 2] = gx / GRID; uv[(gy * n + gx) * 2 + 1] = gy / GRID; }
    let k = 0;
    for (let gy = 0; gy < GRID; gy++) for (let gx = 0; gx < GRID; gx++) {
      const a = gy * n + gx, b = a + 1, c = a + n, d = c + 1;
      idx.set([a, b, d, a, d, c], k); k += 6;
    }
    const tb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tb); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
    const lt = gl.getAttribLocation(pr, "t"); gl.enableVertexAttribArray(lt); gl.vertexAttribPointer(lt, 2, gl.FLOAT, false, 0, 0);
    const pb = gl.createBuffer();
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.DYNAMIC_DRAW);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [p, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    G = { cv, gl, pr, pb, ib, lp: gl.getAttribLocation(pr, "p"), pos: new Float32Array(n * n * 3), all: idx, live: new Uint16Array(idx.length), count: idx.length };
  } catch { G = false; }
  return G;
}

let restId = null;
/** While the skeleton is being placed (screen Кости → Кости), the picture shows unbent. */
export const setRigRest = (id) => { restId = id; };

/**
 * Draws picture `src` bent by the skeleton, centred, size w×h (like c.drawImage(src, -w/2, -h/2, w, h)).
 * `item` = the layer (with its keys), `local` = seconds since it started.
 */
export function drawRigged(c, src, w, h, item, local) {
  const g = glSetup(), rig = item.rig;
  if (!g || !rig) { c.drawImage(src, -w / 2, -h / 2, w, h); return; }
  const aspect = w / h, ang = restId === item.id ? {} : anglesAt(item, local);
  const M = poseOf(rig, ang, aspect), bind = bindOf(rig, aspect);
  const fw = w * (1 + 2 * PAD), fh = h * (1 + 2 * PAD), k = Math.min(1, 2048 / Math.max(fw, fh));
  const cw = Math.max(2, Math.round(fw * k)), ch = Math.max(2, Math.round(fh * k));
  const { gl, cv, pos } = g;
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  const n = GRID + 1;
  for (let i = 0; i < n * n; i++) {
    const u = (i % n) / GRID, v = Math.floor(i / n) / GRID;
    let x = 0, y = 0, z = 0;
    let top = 0;
    for (const [o, wt] of bind.w[i]) { const [px, py] = app(M[o] || ID, u * aspect, v); x += px * wt; y += py * wt; if (wt > top) { top = wt; z = DEPTH(o); } }   // the main bone decides what is in front
    const bx = (x / aspect) * w + PAD * w, by = y * h + PAD * h;   // box pixels + padding
    pos[i * 3] = (bx / fw) * 2 - 1; pos[i * 3 + 1] = 1 - (by / fh) * 2; pos[i * 3 + 2] = z * 2 - 1;
  }
  gl.viewport(0, 0, cw, ch);
  gl.clearColor(0, 0, 0, 0); gl.clearDepth(1);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); }
  catch { c.drawImage(src, -w / 2, -h / 2, w, h); return; }
  // a cell stretched more than 3 times (between a raised arm and the body) would smear the picture into a band:
  // it is left out, so the limb comes away cleanly (owner: "почему одежда порвана")
  const cell = Math.max(w, h) / GRID, lim2 = Math.pow(3 * cell, 2), sx = fw / 2, sy = fh / 2;
  const len2 = (a, b) => Math.pow((pos[a * 3] - pos[b * 3]) * sx, 2) + Math.pow((pos[a * 3 + 1] - pos[b * 3 + 1]) * sy, 2);
  let m = 0;
  for (let i = 0; i < g.all.length; i += 3) {
    const a = g.all[i], b = g.all[i + 1], c2 = g.all[i + 2];
    if (len2(a, b) > lim2 || len2(b, c2) > lim2 || len2(a, c2) > lim2 * 2) continue;
    g.live[m++] = a; g.live[m++] = b; g.live[m++] = c2;
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.live.subarray(0, m), gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, g.pb); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(g.lp); gl.vertexAttribPointer(g.lp, 3, gl.FLOAT, false, 0, 0);
  gl.drawElements(gl.TRIANGLES, m, gl.UNSIGNED_SHORT, 0);
  c.drawImage(cv, -fw / 2, -fh / 2, fw, fh);
}

/* ---------- skeleton on the preview (editor only, never exported) ---------- */
/** Frame point of box point (u, v) for a layer copy `l` with box size w×h. */
export function boxToFrame(l, box, W, H, u, v) {
  const a = ((l.rotation || 0) * Math.PI) / 180, sx = l.sx ?? 1, sy = l.sy ?? 1;
  const x = (u - 0.5) * box.w * sx * (l.flipX ? -1 : 1), y = (v - 0.5) * box.h * sy * (l.flipY ? -1 : 1);
  return [l.x * W + x * Math.cos(a) - y * Math.sin(a), l.y * H + x * Math.sin(a) + y * Math.cos(a)];
}
export function frameToBox(l, box, W, H, px, py) {
  const a = (-(l.rotation || 0) * Math.PI) / 180, sx = l.sx ?? 1, sy = l.sy ?? 1;
  const dx = px - l.x * W, dy = py - l.y * H;
  const x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a);
  return [x / (box.w * sx * (l.flipX ? -1 : 1)) + 0.5, y / (box.h * sy * (l.flipY ? -1 : 1)) + 0.5];
}

/** Bones and circles over the picture. mode: "bone" (move), "rigset" (place), "rigbrush" (paint); sel = chosen part. */
export function drawRigOverlay(ctx, l, box, W, H, local, mode, sel) {
  const rig = l.rig, aspect = box.w / box.h;
  const ang = mode === "rigset" ? {} : anglesAt(l, local);
  const J = jointsAt(rig, ang, aspect), f = (id) => boxToFrame(l, box, W, H, J[id].u, J[id].v);
  const by = Object.fromEntries(rig.j.map((j) => [j.id, j]));
  const unit = W / 400, cream = "#e6cfa2", soft = "rgba(243,239,228,.6)";
  const inSel = (id) => { for (let j = by[id]; j; j = by[j.p]) if (j.id === sel) return true; return false; };
  ctx.save();
  ctx.lineCap = "round";
  if (mode === "rigbrush") {   // the painted points of the chosen part
    const n = GRID + 1;
    ctx.fillStyle = "rgba(230,207,162,.55)";
    for (const [idx, o] of Object.entries(rig.paint || {})) {
      if (o !== sel) continue;
      const i = Number(idx), [x, y] = boxToFrame(l, box, W, H, (i % n) / GRID, Math.floor(i / n) / GRID);
      ctx.beginPath(); ctx.arc(x, y, 2.2 * unit, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (const j of rig.j) {
    if (!j.p || !by[j.p] || (j.r ?? 0.12) <= 0) continue;   // links (shoulder to body, strand to head) are not drawn
    const [x1, y1] = f(j.p), [x2, y2] = f(j.id), on = mode !== "rigset" && inSel(j.p) && j.p !== "root";
    ctx.strokeStyle = on ? cream : soft; ctx.lineWidth = (on ? 3.2 : 2) * unit;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  for (const j of rig.j) {
    if (j.id === "root") continue;
    const [x, y] = f(j.id), big = mode === "rigset", on = j.id === sel;
    const r = (big ? 6 : on ? 6 : 4.2) * unit;
    ctx.fillStyle = "#1b1813"; ctx.strokeStyle = big || on ? cream : "rgba(243,239,228,.85)"; ctx.lineWidth = (big || on ? 2.4 : 1.8) * unit;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (on) { ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
  }
  ctx.restore();
}

/** Nearest joint to frame point (px, py) within `maxD` frame pixels (skips the root). */
export function jointNear(l, box, W, H, local, mode, px, py, maxD) {
  const aspect = box.w / box.h, J = jointsAt(l.rig, mode === "rigset" ? {} : anglesAt(l, local), aspect);
  let best = null, bd = maxD;
  for (const j of l.rig.j) {
    if (j.id === "root") continue;
    const [x, y] = boxToFrame(l, box, W, H, J[j.id].u, J[j.id].v), d = Math.hypot(x - px, y - py);
    if (d < bd) { bd = d; best = j; }
  }
  return best;
}
/** Part whose bone is nearest to the frame point (for a tap on an arm). */
export function partNear(l, box, W, H, local, px, py, maxD) {
  const aspect = box.w / box.h, J = jointsAt(l.rig, anglesAt(l, local), aspect), by = Object.fromEntries(l.rig.j.map((j) => [j.id, j]));
  let best = null, bd = maxD;
  for (const j of l.rig.j) {
    const p = by[j.p];
    if (!p || !p.name) continue;
    const [x1, y1] = boxToFrame(l, box, W, H, J[p.id].u, J[p.id].v), [x2, y2] = boxToFrame(l, box, W, H, J[j.id].u, J[j.id].v);
    const d = segDist(px, py, x1, y1, x2, y2);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

/**
 * Pulling joint `id` to box point (u, v): which parts turn. A hand pulls the elbow and the shoulder (like Blender's
 * IK), a tip turns only its own part. Returns new angles { partId: deg } (relative to `ang`), solved by CCD.
 */
export function pullTo(rig, ang, aspect, id, u, v) {
  const by = Object.fromEntries(rig.j.map((j) => [j.id, j]));
  const j = by[id];
  if (!j || !j.p) return {};
  const leaf = !rig.j.some((x) => x.p === id);
  const chain = [];
  const p = by[j.p];
  if (p?.name) chain.push(p.id);
  const gp = p && by[p.p];
  if (!leaf && gp?.name && !["body", "neck"].includes(gp.id) && !isHair(gp.id)) chain.push(gp.id);
  if (!chain.length) return {};
  const a = { ...ang };
  const tx = u * aspect, ty = v;
  for (let it = 0; it < 12; it++) for (const c of chain) {
    const J = jointsAt(rig, a, aspect);
    const cx = J[c].u * aspect, cy = J[c].v, ex = J[id].u * aspect, ey = J[id].v;
    const d = Math.atan2(ty - cy, tx - cx) - Math.atan2(ey - cy, ex - cx);
    let deg = (d * 180) / Math.PI; deg = ((deg + 540) % 360) - 180;
    a[c] = (a[c] || 0) + deg;
  }
  return Object.fromEntries(chain.map((c) => [c, Math.round(a[c] * 10) / 10]));
}
