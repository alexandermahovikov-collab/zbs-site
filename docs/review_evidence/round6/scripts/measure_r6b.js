// Round 6 verification, pass B — corrected selectors.
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = 'http://localhost:8123';
const VP = { desktop: { width: 1440, height: 900 }, tablet: { width: 768, height: 1024 }, mobile: { width: 390, height: 844 } };

(async () => {
  const browser = await chromium.launch();
  const out = {};
  async function open(vp) {
    const ctx = await browser.newContext({ viewport: VP[vp], deviceScaleFactor: 2 });
    return { p: await ctx.newPage(), ctx };
  }
  async function settle(p) {
    await p.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 25)); }
      window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 350));
    });
  }

  // accent card chips + title
  for (const vp of ['desktop', 'tablet', 'mobile']) {
    const { p, ctx } = await open(vp);
    await p.goto(BASE + '/', { waitUntil: 'networkidle' });
    await settle(p);
    out['accent_' + vp] = await p.evaluate(() => {
      const card = document.querySelector('.service-card.card-accent');
      if (!card) return 'MISSING';
      const pattern = card.querySelector('.service-card-pattern');
      const pb = pattern ? pattern.getBoundingClientRect() : null;
      const chips = [...card.querySelectorAll('.chip')].map(ch => {
        const b = ch.getBoundingClientRect(); const cs = getComputedStyle(ch);
        const overlap = pb ? Math.max(0, Math.min(b.right, pb.right) - Math.max(b.left, pb.left)) * Math.max(0, Math.min(b.bottom, pb.bottom) - Math.max(b.top, pb.top)) : 0;
        return { t: ch.textContent.trim(), bg: cs.backgroundColor, color: cs.color, z: cs.zIndex, pos: cs.position, overlapsPatternPx2: Math.round(overlap), area: Math.round(b.width * b.height) };
      });
      const row = card.querySelector('.service-card-chips');
      const title = card.querySelector('.service-card-link') || card.querySelector('h3');
      const tb = title.getBoundingClientRect(); const tcs = getComputedStyle(title);
      return {
        chips, rowZ: row ? getComputedStyle(row).zIndex : null, rowPos: row ? getComputedStyle(row).position : null,
        patternZ: pattern ? getComputedStyle(pattern).zIndex : null,
        title: { text: title.textContent.trim(), w: Math.round(tb.width), h: Math.round(tb.height), fs: tcs.fontSize, lh: tcs.lineHeight, wrap: tcs.overflowWrap, wordBreak: tcs.wordBreak, lines: Math.round(tb.height / parseFloat(tcs.lineHeight)) }
      };
    });
    await ctx.close();
  }

  // about: timeline track/snap, value cards, medallion pixel check
  {
    const { p, ctx } = await open('desktop');
    await p.goto(BASE + '/about/', { waitUntil: 'networkidle' });
    await settle(p);
    out.timelineTrack = await p.evaluate(() => {
      const t = document.querySelector('.timeline-dark');
      const hint = document.querySelector('.timeline-scroll-hint');
      const items = [...document.querySelectorAll('.timeline-item-dark')];
      const tb = t.getBoundingClientRect();
      return {
        snap: getComputedStyle(t).scrollSnapType, overflowX: getComputedStyle(t).overflowX,
        hintDisplay: hint ? getComputedStyle(hint).display : 'MISSING',
        hintText: hint ? hint.textContent.trim() : null,
        trackW: Math.round(tb.width), scrollW: Math.round(t.scrollWidth),
        itemSnapAlign: items[0] ? getComputedStyle(items[0]).scrollSnapAlign : null,
        itemW: items.map(i => Math.round(i.getBoundingClientRect().width)),
        fullyVisible: items.filter(i => { const b = i.getBoundingClientRect(); return b.left >= tb.left - 1 && b.right <= tb.right + 1; }).length,
        count: items.length
      };
    });
    out.valuesB = await p.evaluate(() => {
      const cards = [...document.querySelectorAll('.value-card-dark')];
      return {
        count: cards.length,
        cards: cards.map(c => { const b = c.getBoundingClientRect(); const ic = c.querySelector('.value-icon'); const ib = ic ? ic.getBoundingClientRect() : null;
          const txt = [...c.childNodes].map(n => n.textContent).join(' ').trim().replace(/\s+/g, ' ').slice(0, 30);
          return { w: Math.round(b.width), h: Math.round(b.height), t: txt, iconW: ib ? Math.round(ib.width) : null, iconBg: ic ? getComputedStyle(ic).backgroundColor : null, iconBorder: ic ? getComputedStyle(ic).borderRadius : null }; })
      };
    });
    await ctx.close();
  }

  // contacts grid
  for (const vp of ['desktop', 'tablet', 'mobile']) {
    const { p, ctx } = await open('desktop' === vp ? 'desktop' : vp);
    await p.goto(BASE + '/contacts/', { waitUntil: 'networkidle' });
    await settle(p);
    out['contactsB_' + vp] = await p.evaluate(() => {
      const grid = document.querySelector('.contact-info-grid');
      const h1 = document.querySelector('h1');
      const hb = h1.getBoundingClientRect();
      const cols = grid ? getComputedStyle(grid).gridTemplateColumns : null;
      const kids = grid ? [...grid.children].map(c => { const b = c.getBoundingClientRect(); return { t: c.textContent.trim().replace(/\s+/g, ' ').slice(0, 44), l: Math.round(b.left), r: Math.round(b.right), top: Math.round(b.top + scrollY) }; }) : [];
      const gb = grid ? grid.getBoundingClientRect() : null;
      return { cols, kids, h1Bottom: Math.round(hb.bottom + scrollY), gridTop: gb ? Math.round(gb.top + scrollY) : null, gap: gb ? Math.round(gb.top - hb.bottom) : null, gridL: gb ? Math.round(gb.left) : null, gridR: gb ? Math.round(gb.right) : null, vw: innerWidth };
    });
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(__dirname + '/../logs/measure_r6b.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
})();
