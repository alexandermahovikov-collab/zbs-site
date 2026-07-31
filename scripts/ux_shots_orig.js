'use strict';
/**
 * Screenshots of the LIVE ORIGINAL for side-by-side comparison with the
 * `before`/`after` shots that scripts/ux_measure.js writes.
 *
 * Kept separate from ux_measure_orig.js (which produces numbers) because
 * this one needs the network AND is slow, and because a picture is the
 * only way to settle "does it look like the original" once the numbers
 * already agree.
 *
 * Usage: node scripts/ux_shots_orig.js
 * Writes docs/review_evidence/fix_width/original/orig_<page>_<width>.png
 */
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'review_evidence', 'fix_width', 'original');

const PAGES = [
  ['home', 'https://zbs.kz/'],
  ['information', 'https://zbs.kz/information'],
  ['servers', 'https://zbs.kz/products/category/servernoe-oborudovanie']
];
const WIDTHS = [1440, 2000, 390];
// Header-only crops, to compare the pill/burger without a full-page diff.
const HEADER_WIDTHS = [1180, 1024, 768];

(async () => {
  const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
  const browser = await chromium.launch();
  fs.mkdirSync(OUT, { recursive: true });

  for (const [name, url] of PAGES) {
    for (const w of WIDTHS) {
      const page = await browser.newPage({ viewport: { width: w, height: 1000 }, deviceScaleFactor: 1 });
      await page.goto(url, { waitUntil: 'networkidle', timeout: 120000 }).catch(() => {});
      await page.waitForTimeout(2500);
      await page.screenshot({ path: path.join(OUT, `orig_${name}_${w}_top.png`) });
      console.log(`orig_${name}_${w}_top.png`);
      await page.close();
    }
  }
  for (const w of HEADER_WIDTHS) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
    await page.goto('https://zbs.kz/information', { waitUntil: 'domcontentloaded', timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(2600);
    await page.screenshot({ path: path.join(OUT, `orig_burger_${w}.png`),
      clip: { x: 0, y: 0, width: w, height: 160 } });
    console.log(`orig_burger_${w}.png`);
    await page.close();
  }
  await browser.close();
  console.log('wrote ' + path.relative(ROOT, OUT));
})();
