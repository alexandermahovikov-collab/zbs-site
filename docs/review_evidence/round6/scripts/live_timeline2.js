// Round 6 reviewer — LIVE zbs.kz /about timeline: enumerate medallions by scrolling
// every horizontally-scrollable container to its end, collecting img rects at each step.
const { chromium } = require('playwright');
const OUT = 'docs/review_evidence/round6';

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await p.goto('https://zbs.kz/about', { waitUntil: 'networkidle', timeout: 90000 });
  for (let y = 0; y < 9000; y += 400) { await p.evaluate(v => window.scrollTo(0, v), y); await p.waitForTimeout(120); }
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(1500);

  // 1. every horizontally scrollable element
  const scrollers = await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('*').forEach((el, idx) => {
      if (el.scrollWidth > el.clientWidth + 50 && el.clientWidth > 300) {
        el.setAttribute('data-rev-scroller', String(idx));
        out.push({ idx, tag: el.tagName, cls: (typeof el.className === 'string' ? el.className : '').slice(0, 60), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
      }
    });
    return out;
  });
  console.log('SCROLLERS:', JSON.stringify(scrollers, null, 1));

  // 2. collect all images across scroll positions of each scroller
  const seen = new Map();
  const snap = async () => {
    const imgs = await p.evaluate(() => [...document.querySelectorAll('img')].map(i => {
      const r = i.getBoundingClientRect();
      return { src: (i.currentSrc || i.src || '').split('?')[0], x: Math.round(r.left + window.scrollX), y: Math.round(r.top + window.scrollY), w: Math.round(r.width), h: Math.round(r.height) };
    }));
    imgs.forEach(i => { if (i.w > 10) seen.set(i.src + '@' + i.y, i); });
  };
  await snap();
  for (const s of scrollers) {
    const max = s.scrollWidth - s.clientWidth;
    for (let sx = 0; sx <= max; sx += Math.max(200, Math.floor(max / 8))) {
      await p.evaluate(({ idx, sx }) => { const el = document.querySelector(`[data-rev-scroller="${idx}"]`); if (el) el.scrollLeft = sx; }, { idx: s.idx, sx });
      await p.waitForTimeout(350);
      await snap();
    }
  }

  // 3. cluster by y to find rows of same-sized round images
  const all = [...seen.values()];
  const byY = {};
  all.forEach(i => { const k = Math.round(i.y / 25) * 25; (byY[k] = byY[k] || []).push(i); });
  const rows = Object.entries(byY).filter(([, v]) => v.length >= 3)
    .map(([y, v]) => ({ y: +y, n: v.length, items: v.sort((a, c) => a.x - c.x).map(i => ({ f: i.src.split('/').pop(), x: i.x, w: i.w, h: i.h })) }));
  console.log('ROWS(>=3 imgs):', JSON.stringify(rows, null, 1));
  await b.close();
})();
