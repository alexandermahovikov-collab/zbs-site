// Measures what a page transfers, by type: on first load (load + network idle) and after a full scroll to the
// bottom. Sizes are the bytes the server sent; for text types (html/js/css/svg/json) also the gzip size, since a
// static dev server (python http.server) does not compress but GitHub Pages does.
//   node scripts/measure-transfer.mjs http://localhost:8812/zbs-site/ [more urls...]
// Playwright is resolved from NODE_PATH (e.g. NODE_PATH=/home/claude/tools/node_modules).
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
const require = createRequire(import.meta.url);
const { chromium } = require(require.resolve('playwright', { paths: (process.env.NODE_PATH || '').split(':').concat([process.cwd()]) }));

const urls = process.argv.slice(2);
const kind = (url, ct) => {
  const p = new URL(url).pathname;
  if (/\.woff2?$/.test(p) || /font/.test(ct)) return 'font';
  if (/\.js$/.test(p) || /javascript/.test(ct)) return 'js';
  if (/\.css$/.test(p) || /text\/css/.test(ct)) return 'css';
  if (/\.(png|jpe?g|webp|avif|gif|svg)$/.test(p) || /^image\//.test(ct)) return 'img';
  if (/html/.test(ct)) return 'html';
  return 'other';
};
const textual = k => k === 'js' || k === 'css' || k === 'html';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
for (const url of urls) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const seen = new Map();
  let phase = 'load';
  page.on('response', async r => {
    if (!r.url().startsWith('http')) return;
    const ph = phase;                                    // the phase the response arrived in, not when its body did
    try {
      const b = await r.body();
      const ct = r.headers()['content-type'] || '';
      const k = kind(r.url(), ct);
      const svg = /\.svg$/.test(new URL(r.url()).pathname);
      const gz = textual(k) || svg ? gzipSync(b, { level: 9 }).length : b.length;
      if (!seen.has(r.url())) seen.set(r.url(), { k, raw: b.length, gz, phase: ph });
    } catch { /* redirects, aborted */ }
  });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  phase = 'scroll';
  await page.evaluate(async () => {
    const H = () => document.documentElement.scrollHeight;
    for (let y = 0; y < H(); y += 400) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); }
  });
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(800);
  const sum = ph => {
    const t = {};
    for (const v of seen.values()) {
      if (ph && v.phase !== ph) continue;
      const o = t[v.k] || (t[v.k] = { n: 0, raw: 0, gz: 0 });
      o.n++; o.raw += v.raw; o.gz += v.gz;
    }
    const all = Object.values(t).reduce((a, o) => ({ n: a.n + o.n, raw: a.raw + o.raw, gz: a.gz + o.gz }), { n: 0, raw: 0, gz: 0 });
    t.TOTAL = all;
    return t;
  };
  const fmt = t => Object.entries(t).map(([k, o]) => `${k.padEnd(6)} ${String(o.n).padStart(3)} req  ${(o.raw / 1024).toFixed(1).padStart(8)} KB raw  ${(o.gz / 1024).toFixed(1).padStart(8)} KB gz`).join('\n');
  console.log(`\n== ${url}\n-- first load\n${fmt(sum('load'))}\n-- after scrolling to the bottom (cumulative)\n${fmt(sum())}`);
  if (process.env.LIST) for (const [u, v] of seen) console.log(v.phase.padEnd(6), v.k.padEnd(5), String(v.raw).padStart(8), u);
  await page.close();
}
await browser.close();
