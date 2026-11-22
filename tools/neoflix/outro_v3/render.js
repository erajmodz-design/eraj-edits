// node render.js test 1.0 3.5 ...   -> test_<t>.jpg
// node render.js video out.mp4      -> 60 fps frames piped to ffmpeg
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const DUR = +(process.env.DUR||15.5), FPS = 60;
(async () => {
  const [mode, ...rest] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto('file://' + path.join(__dirname, (process.env.HTML||'outro.html')));
  await p.evaluate(() => document.fonts.ready);
  if (mode === 'test') {
    for (const t of rest) {
      await p.evaluate(t => window.seek(t), +t);
      await p.screenshot({ path: path.join(__dirname, `test_${t}.jpg`), type: 'jpeg', quality: 85 });
    }
  } else {
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', rest[0]], { stdio: ['pipe', 'inherit', 'inherit'] });
    const N = Math.round(DUR * FPS);
    for (let i = 0; i < N; i++) {
      await p.evaluate(t => window.seek(t), i / FPS);
      const buf = await p.screenshot({ type: 'jpeg', quality: 95 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (i % 120 === 0) console.log('frame', i, '/', N);
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r));
  }
  await b.close();
})();
