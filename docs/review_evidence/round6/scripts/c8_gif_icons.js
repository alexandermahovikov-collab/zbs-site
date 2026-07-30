#!/usr/bin/env node
'use strict';
/* SECTION C item 6 — MOTION_SPEC §6: the seven ready-made GIF icons are
 * in place, looping, and the lazy-gif pattern has a <noscript>
 * fallback.
 *
 * Evidence:
 *  1. static: every `img.lazy-gif[data-src]` in every built HTML file
 *     has a sibling <noscript><img src="<same file>"> fallback;
 *  2. the GIF files themselves are multi-frame and loop forever
 *     (parsed: Graphic Control Extension blocks, per-frame delays,
 *     NETSCAPE2.0 loop block);
 *  3. runtime: after a scroll sweep every lazy-gif has a real `src`,
 *     is `complete`, has naturalWidth > 0, and its rendered pixels
 *     CHANGE between two screenshots taken ~700ms apart (i.e. the GIF
 *     really animates in the page, not just loads).
 * Output: motion/c8_gif_icons.json + motion/gif_<name>_a.png/_b.png
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const OUT = path.resolve(__dirname, '..', 'motion');
const BASE = process.env.BASE || 'http://localhost:8137';

const SPEC_GIFS = ['icon_phone_call', 'icon_services', 'icon_partners', 'icon_certificates', 'icon_about', 'icon_clients', 'icon_form'];

function parseGif(file) {
  const b = fs.readFileSync(file);
  if (b.slice(0, 6).toString('ascii') !== 'GIF89a' && b.slice(0, 6).toString('ascii') !== 'GIF87a') return { valid: false };
  let frames = 0; const delays = [];
  for (let i = 0; i < b.length - 8; i++) {
    if (b[i] === 0x21 && b[i + 1] === 0xF9 && b[i + 2] === 0x04) {
      frames++;
      delays.push(b.readUInt16LE(i + 4) * 10); // centiseconds -> ms
    }
  }
  const loops = b.includes(Buffer.from('NETSCAPE2.0', 'ascii'));
  return {
    valid: true, version: b.slice(0, 6).toString('ascii'), bytes: b.length,
    width: b.readUInt16LE(6), height: b.readUInt16LE(8),
    frames, loopBlock: loops,
    delayMsUnique: [...new Set(delays)].slice(0, 6),
    totalDurationMs: delays.reduce((a, c) => a + c, 0)
  };
}

function allHtml(dir, acc = []) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) allHtml(p, acc);
    else if (e.name.endsWith('.html')) acc.push(p);
  });
  return acc;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const out = { gifFiles: {}, staticMarkup: { filesScanned: 0, lazyGifTotal: 0, missingNoscript: [], mismatchedNoscript: [] }, runtime: [] };

  for (const name of SPEC_GIFS) {
    const f = path.join(ROOT, 'dist', 'assets', 'icons', name + '.gif');
    out.gifFiles[name] = fs.existsSync(f) ? parseGif(f) : { present: false };
  }

  /* --- 1. static markup sweep over the whole build --------------- */
  for (const f of allHtml(path.join(ROOT, 'dist'))) {
    const html = fs.readFileSync(f, 'utf8');
    out.staticMarkup.filesScanned++;
    const rel = path.relative(ROOT, f);
    const re = /<img[^>]*class="[^"]*lazy-gif[^"]*"[^>]*data-src="([^"]+)"[^>]*>\s*(<noscript>\s*<img[^>]*src="([^"]+)"[^>]*>\s*<\/noscript>)?/g;
    let m;
    while ((m = re.exec(html))) {
      out.staticMarkup.lazyGifTotal++;
      if (!m[2]) out.staticMarkup.missingNoscript.push({ file: rel, dataSrc: m[1] });
      else if (m[3] !== m[1]) out.staticMarkup.mismatchedNoscript.push({ file: rel, dataSrc: m[1], noscriptSrc: m[3] });
    }
  }

  /* --- 2. runtime -------------------------------------------------*/
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const url of ['/', '/about/', '/certificates/', '/clients/', '/contacts/']) {
    await page.goto(BASE + url, { waitUntil: 'load' });
    await page.waitForTimeout(600);
    // NB: a REAL wheel scroll, not a window.scrollTo sweep — c10 proves
    // the fast programmatic sweep outruns the lazy-media
    // IntersectionObserver and leaves icons unloaded (a harness
    // artifact, exactly the trap CLAUDE.md documents for .reveal).
    const h = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y < h; y += 100) { await page.mouse.wheel(0, 100); await page.waitForTimeout(55); }
    await page.waitForTimeout(1200);
    const state = await page.evaluate(() => [...document.querySelectorAll('img.lazy-gif')].map((img) => ({
      src: img.getAttribute('src'),
      stillHasDataSrc: img.hasAttribute('data-src'),
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      renderedW: Math.round(img.getBoundingClientRect().width),
      renderedH: Math.round(img.getBoundingClientRect().height),
      alt: img.getAttribute('alt'),
      nextIsNoscript: !!(img.nextElementSibling && img.nextElementSibling.tagName === 'NOSCRIPT')
    })));
    out.runtime.push({ url, gifs: state });
  }

  /* --- 3. does the GIF actually animate on screen? --------------- */
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  const animChecks = [];
  const handles = [await page.$('.header-phone img'), ...(await page.$$('img.lazy-gif'))].filter(Boolean);
  for (let i = 0; i < handles.length; i++) {
    const h = handles[i];
    await h.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1400); // give the lazy loader time to fetch
    const src = await h.evaluate((e) => e.getAttribute('src'));
    const name = path.basename(src || ("gif" + i));
    const a = path.join(OUT, `gif_${name}_a.png`);
    const b = path.join(OUT, `gif_${name}_b.png`);
    await h.screenshot({ path: a });
    await page.waitForTimeout(700);
    await h.screenshot({ path: b });
    const bufA = await sharp(a).removeAlpha().raw().toBuffer();
    const bufB = await sharp(b).removeAlpha().raw().toBuffer();
    let diff = 0;
    for (let k = 0; k < bufA.length; k++) diff += Math.abs(bufA[k] - bufB[k]);
    animChecks.push({ src, meanAbsPixelDiff: Math.round((diff / bufA.length) * 1000) / 1000, animates: diff / bufA.length > 0.5, shots: [path.basename(a), path.basename(b)] });
  }
  out.animation = animChecks;

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'c8_gif_icons.json'), JSON.stringify(out, null, 2));
  console.log('GIF assets:');
  Object.entries(out.gifFiles).forEach(([k, v]) => console.log(' ', k.padEnd(20), v.present === false ? 'MISSING' : `${v.width}x${v.height} frames=${v.frames} loop=${v.loopBlock} total=${v.totalDurationMs}ms`));
  console.log('static markup: files=%d lazy-gif imgs=%d missingNoscript=%d mismatched=%d',
    out.staticMarkup.filesScanned, out.staticMarkup.lazyGifTotal, out.staticMarkup.missingNoscript.length, out.staticMarkup.mismatchedNoscript.length);
  out.runtime.forEach((r) => console.log(' ', r.url, 'gifs=', r.gifs.length, 'loaded=', r.gifs.filter((g) => g.complete && g.naturalWidth > 0).length, 'noscriptSibling=', r.gifs.filter((g) => g.nextIsNoscript).length));
  console.log('animation:'); animChecks.forEach((c) => console.log('  ', c.src, 'pixelDiff=', c.meanAbsPixelDiff, 'animates=', c.animates));
  console.log('wrote motion/c8_gif_icons.json');
})();
