// Sample the ACTUAL rendered background pixel behind each accent-card chip's
// text and compute white-on-that contrast. Composited pixels, not CSS values —
// the chip bg is rgba(9,26,51,.55) so the sphere underneath changes the result.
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
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 25)); } window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 400)); });
    const boxes = await p.evaluate(() => {
      const card = document.querySelector('.service-card.card-accent');
      card.scrollIntoView({ block: 'center' });
      return new Promise(res => setTimeout(() => res([...card.querySelectorAll('.chip')].map(ch => { const b = ch.getBoundingClientRect(); return { t: ch.textContent.trim(), x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; })), 400));
    });
    const buf = await p.screenshot();
    const img = sharp(buf);
    const { width, height } = await img.metadata();
    const raw = await img.raw().toBuffer();
    const chan = raw.length / (width * height);
    const px = (x, y) => { const i = (y * width + x) * chan; return [raw[i], raw[i + 1], raw[i + 2]]; };
    results[vp] = boxes.map(b => {
      // sample a grid inside the chip, take the LIGHTEST pixel that is not text-white
      const samples = [];
      for (let dy = 3; dy < b.h - 3; dy += 2) for (let dx = 4; dx < b.w - 4; dx += 2) {
        const x = b.x + dx, y = b.y + dy;
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        samples.push(px(x, y));
      }
      const nonText = samples.filter(s => !(s[0] > 200 && s[1] > 200 && s[2] > 200));
      nonText.sort((a, b2) => lum(b2) - lum(a));
      const lightest = nonText[0] || [0, 0, 0];
      const median = nonText[Math.floor(nonText.length / 2)] || [0, 0, 0];
      return { chip: b.t, lightestBg: lightest, worstContrastVsWhite: +ratio([255, 255, 255], lightest).toFixed(2), medianBg: median, medianContrast: +ratio([255, 255, 255], median).toFixed(2) };
    });
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(__dirname, '..', 'logs', 'chip_contrast.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
})();
