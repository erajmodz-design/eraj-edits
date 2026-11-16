// Batch renderer for KADR: node render.mjs jobs.json
// jobs.json: [{id, dir, out, props}] - bundles once, renders every job with software WebGL (no GPU here).
import {bundle} from '@remotion/bundler';
import {renderMedia, selectComposition} from '@remotion/renderer';
import fs from 'node:fs'; import path from 'node:path'; import url from 'node:url';
const here = path.dirname(url.fileURLToPath(import.meta.url));
const jobs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const HS = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
const browserExecutable = fs.existsSync(HS) ? HS : null;
const byDir = {};
for (const j of jobs) (byDir[j.dir] ||= []).push(j);
for (const [dir, list] of Object.entries(byDir)) {
  const serveUrl = await bundle({entryPoint: path.join(here, 'src/index.ts'), publicDir: dir});
  for (const j of list) {
    try {
    const composition = await selectComposition({serveUrl, id: 'Fx', inputProps: j.props, browserExecutable, chromeMode: 'headless-shell',
      chromiumOptions: {gl: 'swangle'}});
    await renderMedia({serveUrl, composition, codec: 'h264', crf: 14, outputLocation: j.out, inputProps: j.props, muted: true,
      browserExecutable, chromeMode: 'headless-shell', chromiumOptions: {gl: 'swangle'}, concurrency: 4, logLevel: 'error'});
    console.log('fx done', j.id);
    } catch (e) { console.log('fx FAILED', j.id, String(e.message || e).split('\n')[0].slice(0, 200)); }
  }
}
