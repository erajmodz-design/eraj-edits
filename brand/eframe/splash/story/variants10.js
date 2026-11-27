// node variants10.js <out_dir>: renders the ten lockup prototypes of variants10.html, prints their labels
const { chromium } = require("playwright"); const fs = require("fs"), path = require("path");
(async () => {
  const out = process.argv[2];
  const glyphs = encodeURIComponent(fs.readFileSync(path.join(__dirname, "glyphs.json"), "utf8"));
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 2400 } });
  p.on("pageerror", (e) => console.log("ERR", e.message));
  await p.goto("file://" + path.join(__dirname, "variants10.html") + "#" + glyphs);
  for (let n = 1; n <= 10; n++) { const l = await p.evaluate((n) => window.draw(n), n); console.log(n, l); await p.screenshot({ path: path.join(out, `proto-${n}.png`) }); }
  await b.close();
})();
