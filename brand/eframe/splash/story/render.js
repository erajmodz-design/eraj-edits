// Renders prototype.html to PNG frames (60 fps): node render.js <out_dir> [fps] [onlyFrames...]
const { chromium } = require("playwright"); const fs = require("fs"), path = require("path");
(async () => {
  const out = process.argv[2], fps = +(process.argv[3] || 60), only = process.argv.slice(4).map(Number);
  fs.mkdirSync(out, { recursive: true });
  const glyphs = encodeURIComponent(fs.readFileSync(path.join(__dirname, "glyphs.json"), "utf8"));
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 2400 } });
  p.on("pageerror", (e) => console.log("ERR", e.message));
  await p.goto("file://" + path.join(__dirname, "prototype.html") + "#" + glyphs); await p.waitForTimeout(300);
  const end = await p.evaluate(() => window.END), n = Math.round(end * fps);
  for (let i = 0; i < n; i++) {
    if (only.length && !only.includes(i)) continue;
    await p.evaluate((t) => window.seek(t), i / fps);
    await p.screenshot({ path: path.join(out, `f${String(i).padStart(4, "0")}.png`) });
  }
  await b.close();
})();
