// Round 6 re-verification of commit 0342a54:
//  R5-26 — timeline resting frame must show whole cards at 1440 / 768 / 390
//  R6-1  — values card order + icon pairing
const { chromium } = require('playwright');
const OUT = 'docs/review_evidence/round6';
const VPS = [{ n: 'desktop', w: 1440, h: 900 }, { n: 'tablet', w: 768, h: 1024 }, { n: 'mobile', w: 390, h: 844 }];

(async () => {
  const b = await chromium.launch();
  const report = {};
  for (const vp of VPS) {
    const p = await b.newPage({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 2 });
    await p.goto('file://' + process.cwd() + '/dist/about/index.html');
    for (let y = 0; y < 9000; y += 400) { await p.evaluate(v => window.scrollTo(0, v), y); await p.waitForTimeout(90); }
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(700);

    const m = await p.evaluate(() => {
      const track = document.querySelector('.timeline-dark');
      if (!track) return null;
      const items = [...track.querySelectorAll('.timeline-item-dark')];
      const tr = track.getBoundingClientRect();
      const cs = getComputedStyle(track);
      const rects = items.map(i => { const r = i.getBoundingClientRect(); return { l: Math.round(r.left - tr.left + track.scrollLeft), w: Math.round(r.width) }; });
      const pitch = rects.length > 1 ? rects[1].l - rects[0].l : null;
      // how much of the first card that crosses the right edge is visible
      let cut = null, idx = null;
      rects.forEach((r, i) => {
        const start = r.l - track.scrollLeft, end = start + r.w;
        if (start < track.clientWidth && end > track.clientWidth) { cut = Math.round(track.clientWidth - start); idx = i + 1; }
      });
      return {
        clientWidth: track.clientWidth, scrollWidth: track.scrollWidth, scrollLeft: track.scrollLeft,
        snap: cs.scrollSnapType, count: items.length, pitch, itemW: rects[0] && rects[0].w,
        wholeCardsVisible: rects.filter(r => (r.l - track.scrollLeft) >= 0 && (r.l - track.scrollLeft + r.w) <= track.clientWidth + 1).length,
        partiallyVisibleCardIndex: idx, partiallyVisiblePx: cut
      };
    });
    report[vp.n] = m;

    const box = await p.evaluate(() => { const e = document.querySelector('.timeline-dark'); const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; });
    await p.screenshot({ path: `${OUT}/crops/FIX_timeline_rest_${vp.n}.png`, fullPage: true, clip: { x: Math.max(0, box.x - 10), y: Math.max(0, box.y - 10), width: Math.min(box.w + 20, vp.w), height: Math.min(box.h + 20, 900) } });

    if (vp.n === 'desktop') {
      const vals = await p.evaluate(() => [...document.querySelectorAll('.value-card-dark')].map(c => ({
        text: (c.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 42),
        icon: (c.querySelector('img') || {}).getAttribute ? c.querySelector('img').getAttribute('src').split('/').pop() : null
      })));
      report.values = vals;
      const vb = await p.evaluate(() => { const e = document.querySelector('.values-grid-dark'); const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; });
      await p.screenshot({ path: `${OUT}/crops/FIX_values_band.png`, fullPage: true, clip: { x: Math.max(0, vb.x - 20), y: Math.max(0, vb.y - 20), width: vb.w + 40, height: vb.h + 40 } });
    }
    await p.close();
  }
  console.log(JSON.stringify(report, null, 1));
  await b.close();
})();
