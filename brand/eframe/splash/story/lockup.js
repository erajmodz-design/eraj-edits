// node lockup.js <out_dir> <bg>: renders variants A, B, C of the static lockup
const { chromium } = require("playwright"); const fs = require("fs"), path = require("path");
(async () => {
  const out = process.argv[2], bg = process.argv[3] || "#000";
  const glyphs = encodeURIComponent(fs.readFileSync(path.join(__dirname, "glyphs.json"), "utf8"));
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 2400 } });
  await p.goto("file://" + path.join(__dirname, "lockup.html") + "#" + glyphs);
  for (const v of (process.argv[4] || "A,B,C").split(",")) { await p.evaluate(([v, bg]) => window.draw(v, bg), [v, bg]); await p.screenshot({ path: path.join(out, `lockup-${v}.png`) }); }
  await b.close();
})();
