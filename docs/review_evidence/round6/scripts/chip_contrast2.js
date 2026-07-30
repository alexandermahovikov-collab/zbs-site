// Pass B: sample ONLY inside the chip pill, in a glyph-free band just below the
// top edge, across the middle 60% of the width (avoids the rounded corners that
// contaminated pass A). Also dumps the exact sampled crop for visual check.
const { chromium } = require('playwright');
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');
const VP = { desktop: { width: 1440, height: 900 }, tablet: { width: 768, height: 1024 }, mobile: { width: 390, height: 844 } };

function lum([r, g, b]) { const c = x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b); }
function ratio(a, b) { const l1 = lum(a), l2 = lum(b); const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1]; return (hi + 0.05) / (lo + 0.05); }

(async () => {
  const browser = await chromium.launch();
  const results = {};
  for (const vp of Object.keys(VP)) {
    const ctx = await browser.newContext({ viewport: VP[vp], deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    await p.goto('http://localhost:8123/', { waitUntil: 'networkidle' });
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 25)); } window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 300)); });
    await p.evaluate(() => document.querySelector('.service-card.card-accent').scrollIntoView({ block: 'center' }));
    await p.waitForTimeout(700);
    const boxes = await p.evaluate(() => [...document.querySelector('.service-card.card-accent').querySelectorAll('.chip')]
      .map(ch => { const b = ch.getBoundingClientRect(); return { t: ch.textContent.trim(), x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; }));
    const buf = await p.screenshot();
    await sharp(buf).toFile(path.join(__dirname, '..', 'crops', `SAMPLE_viewport_${vp}.png`));
    const img = sharp(buf);
    const { width, height } = await img.metadata();
    const raw = await img.raw().toBuffer();
    const chan = raw.length / (width * height);
    const px = (x, y) => { const i = (y * width + x) * chan; return [raw[i], raw[i + 1], raw[i + 2]]; };
    results[vp] = boxes.map(b => {
      const samples = [];
      const x0 = b.x + Math.round(b.w * 0.2), x1 = b.x + Math.round(b.w * 0.8);
      for (let dy = 2; dy <= 4; dy++) for (let x = x0; x < x1; x++) {
        const y = b.y + dy;
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        samples.push(px(x, y));
      }
      if (!samples.length) return { chip: b.t, error: 'offscreen', box: b };
      samples.sort((a, c) => lum(c) - lum(a));
      const lightest = samples[0], median = samples[Math.floor(samples.length / 2)];
      return {
        chip: b.t, box: b, n: samples.length,
        lightestBg: lightest, lightestContrast: +ratio([255, 255, 255], lightest).toFixed(2),
        medianBg: median, medianContrast: +ratio([255, 255, 255], median).toFixed(2)
      };
    });
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(__dirname, '..', 'logs', 'chip_contrast2.json'), JSON.stringify(results, null, 2));
  for (const vp of Object.keys(results)) {
    console.log('==', vp);
    for (const r of results[vp]) console.log(`  ${(r.chip || '').padEnd(13)} lightest=${JSON.stringify(r.lightestBg)} ${r.lightestContrast}  median=${JSON.stringify(r.medianBg)} ${r.medianContrast}`);
  }
})();
