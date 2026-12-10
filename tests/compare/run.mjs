#!/usr/bin/env node
// Visual comparison: the site vs the prototype's reference renders, side by side.
//   node tests/compare/run.mjs <siteBaseURL> <refBaseURL> <outDir> [--pages=home,about] [--widths=1440,390] [--workers=2]
// e.g. node tests/compare/run.mjs http://localhost:8814/zbs-site http://localhost:8801 /tmp/verify/compare
//
// For every page and width: both sides load with a virtual clock (tests/lib/clock.js), are scrolled from the top in
// 120 px steps (scrollTo, one real frame + two pumped frames a step, as a wheel would), and at each scroll point are
// settled for 30 pumped frames and captured with time-based CSS animations jumped to their end (window.__freezeCss; scroll-driven ones untouched). Scroll points are taken from the reference:
// the top, every 0.75 viewport down to the end, the end, and the page's known hot spots (tests/lib/pages.mjs); the
// site is captured at the same scrollY. Each pair gets a diff and two scores: `full` (% of pixels differing) and
// `dom` (the same frame captured again with every <canvas> hidden — layout,
// text and images alone). Output: <outDir>/index.html, results.json, shots/.
import fs from 'node:fs';
import path from 'node:path';
import { launch } from '../lib/pw.mjs';
import { compare, sideBySide } from '../lib/img.mjs';
import { PAGES, WIDTHS, HOTSPOTS, join } from '../lib/pages.mjs';
import { report } from '../lib/report.mjs';

const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const opt = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')));
const [siteBase, refBase, outDir] = args;
if (!siteBase || !refBase || !outDir) { console.error('usage: run.mjs <siteBaseURL> <refBaseURL> <outDir>'); process.exit(2); }
const pages = opt.pages ? PAGES.filter(p => opt.pages.split(',').includes(p.id)) : PAGES;
const widths = opt.widths ? WIDTHS.filter(w => opt.widths.split(',').includes(String(w.w))) : WIDTHS;
const WORKERS = +(opt.workers || 2);
const CLOCK = fs.readFileSync(new URL('../lib/clock.js', import.meta.url), 'utf8');
const shotDir = path.join(outDir, 'shots');
fs.mkdirSync(shotDir, { recursive: true });

async function open(browser, url, vp) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  await ctx.addInitScript(CLOCK);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('requestfailed', r => errors.push('requestfailed: ' + r.url() + ' ' + (r.failure() || {}).errorText));
  page.on('response', r => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); });
  try { await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 }); }
  catch { await page.goto(url, { waitUntil: 'load', timeout: 30000 }); }
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.__settle(40));
  await page.waitForTimeout(300); // debounced resize/font handlers (real timers)
  await page.evaluate(() => window.__settle(10));
  // One synthetic resize, so both sides measure their scroll stops from the final layout. Without it the stops'
  // measures depend on when fonts/images landed relative to the (pumped) frames, and the same page gives different
  // frames run to run (about «Наш путь»: ±2px on the site, up to 28px on the reference). That dependence is itself
  // checked in tests/behaviour (stops: same place before and after a resize).
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__settle(30));
  return { ctx, page, errors };
}

async function measure(page, id, vp) {
  return page.evaluate(([hs, vh]) => {
    const H = document.documentElement.scrollHeight, maxY = Math.max(0, H - vh);
    const clampY = y => Math.round(Math.min(maxY, Math.max(0, y)));
    const docTop = el => el.getBoundingClientRect().top + window.scrollY;
    const spots = (hs || []).map(h => {
      if (h[0] === 'pin') {
        const [, sel, f, label] = h, el = document.querySelector(sel), set = el && el.closest('[data-pinset]');
        const sp = set && set.querySelector(':scope > .pinset__sp');
        if (!sp) return { label, y: null, missing: sel + ' in [data-pinset]' };
        const r = el.getBoundingClientRect(), travel = sp.getBoundingClientRect().height;
        const y0 = docTop(el) - Math.max(0, (vh - r.height) / 2);
        return { label, y: clampY(y0 + f * travel), travel: Math.round(travel) };
      }
      const [sel, f, o, label] = h, el = document.querySelector(sel);
      if (!el) return { label, y: null, missing: sel };
      const r = el.getBoundingClientRect();
      return { label, y: clampY(docTop(el) + f * Math.max(0, r.height - vh) + o * vh) };
    });
    return { H, maxY, spots };
  }, [HOTSPOTS[id], vp.h]);
}

function points(m, vh) {
  const pts = [];
  for (let y = 0; y < m.maxY; y += Math.round(vh * 0.75)) pts.push({ y, label: y === 0 ? 'top' : `${(y / vh).toFixed(2)} vh` });
  pts.push({ y: m.maxY, label: 'end' });
  for (const s of m.spots) if (s.y !== null) pts.push({ y: s.y, label: s.label, hot: true });
  pts.sort((a, b) => a.y - b.y || (b.hot ? 1 : 0) - (a.hot ? 1 : 0));
  const out = [];
  for (const p of pts) {
    const prev = out[out.length - 1];
    if (prev && Math.abs(prev.y - p.y) < 8) { if (p.hot && !prev.hot) Object.assign(prev, p); continue; }
    out.push(p);
  }
  return out;
}

async function traverse(page, pts) {
  const res = [];
  for (const p of pts) {
    const actual = await page.evaluate(y => window.__scrollTo(y), p.y);
    await page.evaluate(() => window.__settle(30));
    await page.evaluate(() => document.fonts.ready);
    const info = await page.evaluate(() => ({
      y: window.scrollY,
      canvases: [...document.querySelectorAll('canvas')].map(c => c.getBoundingClientRect())
        .filter(r => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight)
        .map(r => ({ x: r.left, y: r.top, w: r.width, h: r.height })),
    }));
    await page.evaluate(() => window.__freezeCss());
    const png = await page.screenshot({ caret: 'hide' });
    // the same frame with every canvas hidden: the DOM layer alone (text, layout, images), for the `dom` score
    await page.evaluate(() => { const st = document.createElement('style'); st.id = '__nocv'; st.textContent = 'canvas{visibility:hidden!important}'; document.head.appendChild(st); });
    const pngDom = await page.screenshot({ caret: 'hide' });
    await page.evaluate(() => document.getElementById('__nocv').remove());
    res.push({ ...info, actual, png, pngDom });
  }
  return res;
}

async function job(browser, pg, vp) {
  const t0 = Date.now();
  const ref = await open(browser, join(refBase, pg.ref), vp);
  const mRef = await measure(ref.page, pg.id, vp);
  const pts = points(mRef, vp.h);
  const refShots = await traverse(ref.page, pts);
  await ref.ctx.close();
  const site = await open(browser, join(siteBase, pg.path), vp);
  const mSite = await measure(site.page, pg.id, vp);
  const siteShots = await traverse(site.page, pts);
  await site.ctx.close();
  const shots = [];
  for (let i = 0; i < pts.length; i++) {
    const s = siteShots[i], r = refShots[i];
    const c = await compare(s.png, r.png);
    const d = await compare(s.pngDom, r.pngDom);
    const base = `${pg.id}_${vp.w}_${String(i).padStart(2, '0')}`;
    const caption = `${pg.id} ${vp.w}x${vp.h} y=${pts[i].y} (${pts[i].label}) dom ${d.full}% full ${c.full}%`;
    fs.writeFileSync(path.join(shotDir, base + '_site.png'), s.png);
    fs.writeFileSync(path.join(shotDir, base + '_ref.png'), r.png);
    fs.writeFileSync(path.join(shotDir, base + '_diff.png'), c.diff);
    fs.writeFileSync(path.join(shotDir, base + '_domdiff.png'), d.diff);
    fs.writeFileSync(path.join(shotDir, base + '_sbs.png'), await sideBySide(s.png, r.png, c.diff, caption));
    // the band of rows where the masked difference sits (for the report)
    let y0 = -1, y1 = -1; d.rows.forEach((n, y) => { if (n > 2) { if (y0 < 0) y0 = y; y1 = y; } });
    shots.push({ i, base, page: pg.id, w: vp.w, h: vp.h, y: pts[i].y, label: pts[i].label, hot: !!pts[i].hot,
      siteY: s.y, refY: r.y, full: c.full, dom: d.full, band: y0 < 0 ? null : [y0, y1],
      canvases: { site: s.canvases.length, ref: r.canvases.length } });
  }
  const r = { page: pg.id, path: pg.path, ref: pg.ref, w: vp.w, h: vp.h, heightSite: mSite.H, heightRef: mRef.H,
    missingSpots: [...mRef.spots, ...mSite.spots].filter(s => s.missing).map(s => s.missing),
    errorsSite: site.errors, errorsRef: ref.errors, shots, secs: Math.round((Date.now() - t0) / 1000) };
  console.log(`${pg.id} ${vp.w}: ${shots.length} shots, H site ${mSite.H} / ref ${mRef.H}, worst dom ${Math.max(...shots.map(s => s.dom))}% / full ${Math.max(...shots.map(s => s.full))}%, ${r.secs}s` +
    (site.errors.length ? `, ${site.errors.length} site errors` : ''));
  return r;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const u of [join(siteBase, pages[0].path), join(refBase, pages[0].ref)]) {
    try { const r = await fetch(u); if (r.status !== 200) throw new Error('HTTP ' + r.status); }
    catch (e) { console.error(`cannot reach ${u}: ${e.message}`); process.exit(2); }
  }
  const browser = await launch();
  const jobs = pages.flatMap(pg => widths.map(vp => [pg, vp]));
  const results = [];
  let k = 0;
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    while (k < jobs.length) {
      const [pg, vp] = jobs[k++];
      try { results.push(await job(browser, pg, vp)); }
      catch (e) { console.error(`${pg.id} ${vp.w}: FAILED ${e.stack || e}`); }
    }
  }));
  await browser.close();
  const order = (a, b) => PAGES.findIndex(p => p.id === a.page) - PAGES.findIndex(p => p.id === b.page) || b.w - a.w;
  results.sort(order);
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 1));
  report(results, outDir);
  console.log(`report: ${path.join(outDir, 'index.html')}`);
}
