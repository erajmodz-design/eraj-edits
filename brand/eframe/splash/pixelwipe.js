/* Eframe "Pixel wipe": a layer assembles from (or dissolves into) pixel blocks along a moving edge,
   with tinted blocks on the edge. Our own take on the pixel-wipe idea (no plugin code).
   pixelWipe(ctx, src, p, opts) draws src (canvas/image, ctx-sized) at progress p in [0,1]. */
const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const cache = new WeakMap();
function cells(src, w, h, cell) {
  let m = cache.get(src); if (!m) cache.set(src, m = {});
  const key = w + "x" + h + "@" + cell; if (m[key]) return m[key];
  const cw = Math.ceil(w / cell), ch = Math.ceil(h / cell), c = document.createElement("canvas"); c.width = cw; c.height = ch;
  const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, cw, ch);
  return m[key] = { cw, ch, d: x.getImageData(0, 0, cw, ch).data };
}
export function pixelWipe(ctx, src, p, o = {}) {
  const w = o.width ?? ctx.canvas.width, h = o.height ?? ctx.canvas.height;
  const cell = Math.max(2, Math.round(o.cell ?? w / 54)), band = (o.band ?? .24) * h, seed = o.seed ?? 7;
  const tints = o.tints ?? ["#00E5FF", "#FF9F0A"], frame = o.frame ?? 0, minLum = o.minLum ?? 28, dir = o.dir ?? "up";
  if (p <= 0) return; if (p >= 1) { ctx.drawImage(src, 0, 0, w, h); return; }
  const { cw, ch, d } = cells(src, w, h, cell);
  // edge position measured from the side the wipe starts at (bottom for "up")
  const e = -band + p * (h + 2 * band);                // distance of the edge from the start side
  const yOf = (row) => row * cell;
  const along = (row) => dir === "up" ? h - (row + 1) * cell : row * cell; // distance from the start side
  ctx.save();
  // 1) solid part: per column, a ragged edge behind the band
  for (let i = 0; i < cw; i++) {
    const lim = e - band * (.55 + .45 * hash(i, 1, seed));
    if (lim <= 0) continue;
    const L = Math.min(h, Math.ceil(lim / cell) * cell);
    const sy = dir === "up" ? h - L : 0;
    ctx.drawImage(src, i * cell * src.width / w, sy * src.height / h, cell * src.width / w, L * src.height / h, i * cell, sy, cell, L);
  }
  // 2) the band: pixel blocks, denser toward the solid side, tinted near the edge, sparse sparks ahead of it
  for (let j = 0; j < ch; j++) {
    const a = along(j), rel = (e - a) / band;          // 1 = deep in band (solid side), 0 = at the edge, <0 ahead
    if (rel < -.7 || rel > 1.05) continue;
    for (let i = 0; i < cw; i++) {
      const k = (j * cw + i) * 4, lum = .3 * d[k] + .59 * d[k + 1] + .11 * d[k + 2];
      if (lum < minLum) continue;
      const solidAt = e - band * (.55 + .45 * hash(i, 1, seed));
      if (a < solidAt) continue;                        // already solid
      const r = hash(i, j, seed), fl = hash(i, j, seed + 1 + (frame >> 1));
      let show, tint = null, size = 1;
      if (rel >= 0) { show = r < .25 + .75 * rel; if (rel < .45 && fl > .55) tint = tints[(i + j) % tints.length]; }
      else { show = r < .22 * (1 + rel / .7) && fl > .35; tint = tints[(i * 3 + j) % tints.length]; size = fl > .85 ? 2 : 1; }
      if (!show) continue;
      const x = i * cell, y = yOf(j);
      ctx.globalAlpha = rel < 0 ? .85 : 1;
      ctx.fillStyle = `rgb(${d[k]},${d[k + 1]},${d[k + 2]})`; ctx.fillRect(x, y, cell * size, cell * size);
      if (tint) { ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = rel < 0 ? .9 : .55; ctx.fillStyle = tint; ctx.fillRect(x, y, cell * size, cell * size); ctx.globalCompositeOperation = "source-over"; }
    }
  }
  ctx.restore();
}
