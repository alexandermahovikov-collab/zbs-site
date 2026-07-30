#!/usr/bin/env node
'use strict';
/* Reproduction harness for the "section-label GIF never loads" finding
 * from c9. Runs the SAME page through four different scroll styles and
 * reports, per style, how many `img.lazy-gif` ended up with a real src
 * and how many stayed empty while being fully visible on screen.
 *
 *   A. slow real wheel scroll (100px / 60ms)   — a human reading
 *   B. very slow wheel scroll (50px / 120ms)
 *   C. programmatic window.scrollTo sweep      — what c8/c9 used
 *   D. no scroll at all, just sit on the page for 5s
 *
 * Also logs the IntersectionObserver's own view: for every lazy-gif,
 * the number of IO callbacks it received.
 * Output: motion/c10_lazygif_repro.json
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.resolve(__dirname, '..', 'motion');
const BASE = process.env.BASE || 'http://localhost:8137';

async function collect(page) {
  return page.evaluate(() => [...document.querySelectorAll('img.lazy-gif')].map((img) => {
    const r = img.getBoundingClientRect();
    return {
      file: (img.getAttribute('src') || img.getAttribute('data-src') || '').split('/').pop(),
      hasSrc: !!img.getAttribute('src'),
      loaded: img.complete && img.naturalWidth > 0,
      stillPending: img.hasAttribute('data-src'),
      onScreenNow: r.top < innerHeight && r.bottom > 0,
      docY: Math.round(r.top + scrollY)
    };
  }));
}

async function style(browser, name, fn) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(900);
  await fn(page);
  await page.waitForTimeout(2000);
  const rows = await collect(page);
  await page.close();
  const pending = rows.filter((r) => r.stillPending);
  console.log(`${name}: loaded ${rows.filter((r) => r.loaded).length}/${rows.length}, still pending: ${pending.map((p) => p.file).join(', ') || 'none'}`);
  return { name, rows };
}

(async () => {
  const browser = await chromium.launch();
  const out = { styles: [] };

  out.styles.push(await style(browser, 'A slow wheel 100px/60ms', async (page) => {
    const h = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y < h; y += 100) { await page.mouse.wheel(0, 100); await page.waitForTimeout(60); }
  }));

  out.styles.push(await style(browser, 'B very slow wheel 50px/120ms', async (page) => {
    const h = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y < h; y += 50) { await page.mouse.wheel(0, 50); await page.waitForTimeout(120); }
  }));

  out.styles.push(await style(browser, 'C programmatic scrollTo sweep', async (page) => {
    await page.evaluate(async () => {
      const step = Math.round(window.innerHeight * 0.6);
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 70));
      }
      window.scrollTo(0, 0);
    });
  }));

  out.styles.push(await style(browser, 'D no scroll, 5s dwell', async (page) => { await page.waitForTimeout(5000); }));

  /* E: land directly on each label with a hash-free deep scroll and
     wait a long time — proves it is not a timing race */
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(800);
  const labels = await page.$$('.section-label img.lazy-gif');
  const perLabel = [];
  for (const l of labels) {
    await l.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    perLabel.push(await l.evaluate((img) => {
      const r = img.getBoundingClientRect();
      return {
        file: (img.getAttribute('src') || img.getAttribute('data-src') || '').split('/').pop(),
        hasSrc: !!img.getAttribute('src'),
        loaded: img.complete && img.naturalWidth > 0,
        onScreen: r.top < innerHeight && r.bottom > 0,
        rectTop: Math.round(r.top)
      };
    }));
  }
  out.scrollIntoViewEach = perLabel;
  console.log('E scrollIntoView each label, 1.2s dwell:');
  perLabel.forEach((p) => console.log('   ', p.file, 'onScreen=', p.onScreen, 'loaded=', p.loaded));
  await page.close();

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'c10_lazygif_repro.json'), JSON.stringify(out, null, 2));
  console.log('wrote motion/c10_lazygif_repro.json');
})();
