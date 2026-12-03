/* Импорт LUT (owner 2026-12-03): the user's own .cube colour looks (Resolve, Premiere, CapCut packs).
 * A .cube file is DATA: parsed with a strict numeric reader (no code, no includes), size ≤ 64, then kept in IndexedDB
 * as raw RGB bytes laid out as an atlas (N*N × N: blue slices side by side) for the shader in glfx.js.
 * The user's library (name + id) lives in localStorage "eraj.luts"; an object keeps adjust.cube = { id, name } + cubeAmt. */
import { putMedia, getMedia } from "./media.js";

export const MAX_N = 64;
const LIB = "eraj.luts";

/** Parses .cube text -> { n, data: Uint8Array(n*n*n*4) atlas, min, max, title }. Throws a Russian message on bad files. */
export function parseCube(text) {
  if (typeof text !== "string" || text.length > 12e6) throw new Error("Файл слишком большой");
  let n = 0, title = "", min = [0, 0, 0], max = [1, 1, 1], data = null, i = 0;
  const num = (s) => { if (!/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s)) throw new Error("В файле не числа"); return Number(s); };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line[0] === "#") continue;
    const p = line.split(/\s+/);
    const key = p[0].toUpperCase();
    if (key === "TITLE") { title = line.slice(5).trim().replace(/^"|"$/g, "").slice(0, 40); continue; }
    if (key === "LUT_3D_SIZE") {
      n = num(p[1]);
      if (!Number.isInteger(n) || n < 2 || n > MAX_N) throw new Error(`Размер LUT ${p[1]} не поддерживается (до ${MAX_N})`);
      data = new Uint8Array(n * n * n * 4);
      continue;
    }
    if (key === "LUT_1D_SIZE") throw new Error("Это 1D LUT — нужен 3D (.cube с LUT_3D_SIZE)");
    if (key === "DOMAIN_MIN") { min = p.slice(1, 4).map(num); continue; }
    if (key === "DOMAIN_MAX") { max = p.slice(1, 4).map(num); continue; }
    if (/^[A-Z_]+$/.test(key)) continue;   // other keywords (LUT_3D_INPUT_RANGE, …): ignored
    if (!data) throw new Error("Нет строки LUT_3D_SIZE");
    if (p.length !== 3) throw new Error("Строка цвета должна иметь 3 числа");
    if (i >= n * n * n) throw new Error("Лишние строки в файле");
    const r = i % n, g = Math.floor(i / n) % n, b = Math.floor(i / (n * n));
    const o = (g * n * n + b * n + r) * 4;   // row = green, column = blue slice * n + red
    for (let k = 0; k < 3; k++) data[o + k] = Math.round(Math.max(0, Math.min(1, num(p[k]))) * 255);
    data[o + 3] = 255;
    i++;
  }
  if (!data) throw new Error("Это не .cube файл");
  if (i !== n * n * n) throw new Error(`Файл неполный: ${i} из ${n * n * n} цветов`);
  if (min.some((v, k) => !(max[k] > v))) throw new Error("Неверный DOMAIN в файле");
  return { n, data, min, max, title };
}

/* Stored form: 16-byte header (n, min, max as float32 after a magic) + atlas bytes. */
function pack({ n, data, min, max }) {
  const head = new Float32Array([n, ...min, ...max, 0]);
  return new Blob([new Uint8Array(head.buffer), data], { type: "application/octet-stream" });
}
async function unpack(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const head = new Float32Array(buf.slice(0, 32).buffer);
  const n = head[0];
  if (!Number.isInteger(n) || n < 2 || n > MAX_N || buf.length !== 32 + n * n * n * 4) throw new Error("bad lut");
  return { n, min: [...head.slice(1, 4)], max: [...head.slice(4, 7)], data: buf.subarray(32) };
}

const cache = new Map(), loading = new Map();
let onReady = null;
export const setCubeReady = (fn) => { onReady = fn; };

/** Loaded LUT for the shader, or null (starts loading it and calls onReady when it is in). */
export function cubeData(id) {
  if (!id) return null;
  if (cache.has(id)) return cache.get(id);
  if (!loading.has(id)) loading.set(id, loadCube(id).then(() => onReady?.()).catch(() => {}));
  return null;
}
export async function loadCube(id) {
  if (cache.has(id)) return cache.get(id);
  const blob = await getMedia(id);
  const lut = blob ? await unpack(blob) : null;
  cache.set(id, lut);
  return lut;
}
/** Export: every LUT in the project is loaded before the first frame. */
export const preloadCubes = (p) => Promise.all([...(p.clips || []), ...(p.layers || [])].map((c) => c.adjust?.cube?.id).filter(Boolean).map((id) => loadCube(id).catch(() => null)));

export function lutLibrary() { try { return JSON.parse(localStorage.getItem(LIB) || "[]").filter((x) => x && typeof x.id === "string" && typeof x.name === "string"); } catch { return []; } }
function saveLibrary(list) { try { localStorage.setItem(LIB, JSON.stringify(list)); } catch {} }

/** Reads a picked .cube File, stores it, adds it to the library; returns { id, name }. */
export async function importCube(file) {
  if (!/\.cube$/i.test(file.name)) throw new Error("Нужен файл .cube");
  const lut = parseCube(await file.text());
  const id = `lut_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  await putMedia(id, pack(lut));
  cache.set(id, lut);
  const name = (lut.title || file.name.replace(/\.cube$/i, "")).slice(0, 40);
  saveLibrary([{ id, name }, ...lutLibrary()].slice(0, 60));
  return { id, name };
}
export function forgetCube(id) { saveLibrary(lutLibrary().filter((x) => x.id !== id)); }
