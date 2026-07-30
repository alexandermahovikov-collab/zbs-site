// Round 6 reviewer — side-by-side bands: live zbs.kz vs our build.
// usage: node band_compare.js <live|ours> <what>
const { chromium } = require('playwright');
const OUT = 'docs/review_evidence/round6/crops';

async function shotBand(page, sel, name, pad = 40) {
  const box = await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height };
  }, sel);
  if (!box) { console.log('MISS', sel); return; }
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true, clip: { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: Math.min(box.w + pad * 2, 1440), height: box.h + pad * 2 } });
  console.log('shot', name, JSON.stringify(box));
}

(async () => {
  const which = process.argv[2];
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });

  if (which === 'live') {
    await p.goto('https://zbs.kz/about', { waitUntil: 'networkidle', timeout: 90000 });
    for (let y = 0; y < 9000; y += 400) { await p.evaluate(v => window.scrollTo(0, v), y); await p.waitForTimeout(120); }
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(1500);
    // timeline band: the row of medallion images near y=850 -> screenshot a wide strip
    await p.screenshot({ path: `${OUT}/ORIG_about_timeline_band.png`, clip: { x: 0, y: 780, width: 1440, height: 260 } });
    // values row near y=475
    await p.screenshot({ path: `${OUT}/ORIG_about_values_band.png`, clip: { x: 0, y: 400, width: 1440, height: 320 } });
    console.log('live bands done');
  } else {
    const base = 'file://' + process.cwd() + '/dist';
    await p.goto(base + '/about/index.html');
    for (let y = 0; y < 9000; y += 400) { await p.evaluate(v => window.scrollTo(0, v), y); await p.waitForTimeout(100); }
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(600);
    await shotBand(p, '.timeline-dark', 'OURS_about_timeline_band', 30);
    await shotBand(p, '.values-grid-dark', 'OURS_about_values_band', 30);
  }
  await b.close();
})();
