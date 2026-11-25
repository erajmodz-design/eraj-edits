/* Eframe "Pixel wipe": a layer assembles from pixel blocks along a moving edge, with tinted blocks on the edge
   and sparks ahead of it. Our own take on the pixel-wipe idea (no plugin code).
   pixelWipe(ctx, src, p, opts): draws src (canvas/image) over the ctx area at progress p in [0,1].
   opts: cell (px), band (fraction of the travel length), dir "up" | "down" | "right" | "left",
         tints [colours], seed, frame (for flicker), minLum (skip dark blocks), fresh (src changes every frame). */
const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const cache = new WeakMap();
function cells(src, w, h, cell, fresh) {
  let m = cache.get(src); if (!m) cache.set(src, m = {});
  const key = w + "x" + h + "@" + cell; if (m[key] && !fresh) return m[key];
  const cw = Math.ceil(w / cell), ch = Math.ceil(h / cell);
  const c = m[key]?.canvas || document.createElement("canvas"); c.width = cw; c.height = ch;
  const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.clearRect(0, 0, cw, ch); x.drawImage(src, 0, 0, cw, ch);
  return m[key] = { cw, ch, d: x.getImageData(0, 0, cw, ch).data, canvas: c };
}
export function pixelWipe(ctx, src, p, o = {}) {
  const w = o.width ?? ctx.canvas.width, h = o.height ?? ctx.canvas.height, dir = o.dir ?? "up";
  const horiz = dir === "right" || dir === "left", len = horiz ? w : h;
  const cell = Math.max(2, Math.round(o.cell ?? Math.min(w, h) / 54)), band = (o.band ?? .24) * len, seed = o.seed ?? 7;
  const tints = o.tints ?? ["#00E5FF", "#FF9F0A"], frame = o.frame ?? 0, minLum = o.minLum ?? 28;
  if (p <= 0) return; if (p >= 1) { ctx.drawImage(src, 0, 0, w, h); return; }
  const { cw, ch, d } = cells(src, w, h, cell, o.fresh);
  const sx = src.width / w, sy = src.height / h;
  const e = -band + p * (len + 2 * band);              // edge distance from the start side
  // distance of cell (i,j) from the start side, and the "line" a cell belongs to (ragged solid edge per line)
  const along = (i, j) => dir === "up" ? h - (j + 1) * cell : dir === "down" ? j * cell : dir === "right" ? i * cell : w - (i + 1) * cell;
  const solidLim = (line) => e - band * (.55 + .45 * hash(line, 1, seed));
  ctx.save();
  const lines = horiz ? ch : cw;
  for (let L = 0; L < lines; L++) {
    const lim = solidLim(L); if (lim <= 0) continue;
    const S = Math.min(len, Math.ceil(lim / cell) * cell);
    if (horiz) { const x0 = dir === "right" ? 0 : w - S, y0 = L * cell; ctx.drawImage(src, x0 * sx, y0 * sy, S * sx, cell * sy, x0, y0, S, cell); }
    else { const y0 = dir === "down" ? 0 : h - S, x0 = L * cell; ctx.drawImage(src, x0 * sx, y0 * sy, cell * sx, S * sy, x0, y0, cell, S); }
  }
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    const a = along(i, j), rel = (e - a) / band;       // 1 = solid side of the band, 0 = edge, <0 = ahead of it
    if (rel < -.7 || rel > 1.05) continue;
    const k = (j * cw + i) * 4; if (d[k + 3] < 20) continue;
    const lum = .3 * d[k] + .59 * d[k + 1] + .11 * d[k + 2]; if (lum < minLum) continue;
    if (a < solidLim(horiz ? j : i)) continue;          // already solid
    const r = hash(i, j, seed), fl = hash(i, j, seed + 1 + (frame >> 1));
    let show, tint = null, size = 1;
    if (rel >= 0) { show = r < .25 + .75 * rel; if (rel < .45 && fl > .55) tint = tints[(i + j) % tints.length]; }
    else { show = r < .22 * (1 + rel / .7) && fl > .35; tint = tints[(i * 3 + j) % tints.length]; size = fl > .85 ? 2 : 1; }
    if (!show) continue;
    const x = i * cell, y = j * cell;
    ctx.globalAlpha = rel < 0 ? .85 : 1;
    ctx.fillStyle = `rgb(${d[k]},${d[k + 1]},${d[k + 2]})`; ctx.fillRect(x, y, cell * size, cell * size);
    if (tint) { ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = rel < 0 ? .9 : .55; ctx.fillStyle = tint; ctx.fillRect(x, y, cell * size, cell * size); ctx.globalCompositeOperation = "source-over"; }
  }
  ctx.restore();
}
