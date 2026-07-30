// Round 6 reviewer — capture the LIVE zbs.kz /about timeline carousel:
// all medallion image sources + their milestone dates, plus a crop of the row.
const { chromium } = require('playwright');
const OUT = 'docs/review_evidence/round6';

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await p.goto('https://zbs.kz/about', { waitUntil: 'networkidle', timeout: 90000 });
  // scroll through so lazy content materializes
  for (let y = 0; y < 8000; y += 500) { await p.evaluate(v => window.scrollTo(0, v), y); await p.waitForTimeout(120); }
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(1200);

  // Find every image on the page with its rect + resolved src, and every text node
  // that looks like a milestone date, then pair each date with the nearest image above it.
  const data = await p.evaluate(() => {
    const imgs = [...document.querySelectorAll('img')].map(i => {
      const r = i.getBoundingClientRect();
      return {
        src: (i.currentSrc || i.src || i.dataset.original || '').split('?')[0],
        x: Math.round(r.left + window.scrollX), y: Math.round(r.top + window.scrollY),
        w: Math.round(r.width), h: Math.round(r.height)
      };
    }).filter(i => i.w > 20 && i.w < 200 && i.h > 20);
    const dateRe = /^(\d{1,2}\s+\w+\s+\d{4}\s*г?\.?|\w+\s+\d{4}\s*г?\.?|\d{4}\s*г\.)$/i;
    const dates = [];
    document.querySelectorAll('div,span,p,h3,h4,strong').forEach(el => {
      if (el.children.length) return;
      const t = (el.textContent || '').trim();
      if (t.length < 4 || t.length > 30) return;
      if (!dateRe.test(t)) return;
      const r = el.getBoundingClientRect();
      dates.push({ t, x: Math.round(r.left + window.scrollX), y: Math.round(r.top + window.scrollY) });
    });
    return { imgs, dates };
  });

  // pair: for each date, nearest image whose y is above it and x within 120px
  const pairs = data.dates.map(d => {
    const cands = data.imgs.filter(i => i.y < d.y && d.y - i.y < 400 && Math.abs(i.x - d.x) < 140);
    cands.sort((a, b) => (d.y - a.y) - (d.y - b.y));
    return { date: d.t, dx: d.x, image: cands[0] ? cands[0].src.split('/').pop() : null, imgX: cands[0] ? cands[0].x : null };
  });

  console.log(JSON.stringify({ pairs, allImgs: data.imgs.map(i => ({ f: i.src.split('/').pop(), x: i.x, y: i.y, w: i.w, h: i.h })) }, null, 1));

  // screenshot the medallion band
  if (pairs.length) {
    const ys = data.imgs.filter(i => pairs.some(pp => pp.image === i.src.split('/').pop()));
    if (ys.length) {
      const top = Math.min(...ys.map(i => i.y)) - 20;
      const h = Math.max(...ys.map(i => i.y + i.h)) - top + 20;
      await p.screenshot({ path: OUT + '/crops/ORIG_about_timeline_band.png', clip: { x: 0, y: top, width: 1440, height: Math.min(h, 400) } });
    }
  }
  await p.screenshot({ path: OUT + '/shots_orig/about_live_full.png', fullPage: true });
  await b.close();
})();
