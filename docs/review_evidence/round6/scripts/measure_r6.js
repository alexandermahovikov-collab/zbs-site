// Round 6 verification measurements — precise DOM probes for each builder claim.
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = 'http://localhost:8123';
const VP = { desktop: { width: 1440, height: 900 }, tablet: { width: 768, height: 1024 }, mobile: { width: 390, height: 844 } };

(async () => {
  const browser = await chromium.launch();
  const out = {};

  async function page(vp) {
    const ctx = await browser.newContext({ viewport: VP[vp], deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    return { p, ctx };
  }
  async function settle(p) {
    await p.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 30)); }
      window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 300));
    });
  }

  // ---- R5-9: footer gutter across pages x breakpoints ----
  out.footer = [];
  const footerPages = ['/', '/about/', '/contacts/', '/policy/', '/certificates/', '/vacancies/', '/kz/servers/', '/en/clients/'];
  for (const vp of ['desktop', 'tablet', 'mobile']) {
    const { p, ctx } = await page(vp);
    for (const u of footerPages) {
      await p.goto(BASE + u, { waitUntil: 'networkidle' });
      const r = await p.evaluate(() => {
        const fb = document.querySelector('.footer-bottom');
        if (!fb) return null;
        const b = fb.getBoundingClientRect();
        const cs = getComputedStyle(fb);
        const kids = [...fb.children].map(c => { const k = c.getBoundingClientRect(); return { t: (c.textContent || '').trim().slice(0, 24), l: Math.round(k.left), r: Math.round(k.right) }; });
        return { l: Math.round(b.left), r: Math.round(b.right), padL: cs.paddingLeft, padR: cs.paddingRight, vw: innerWidth, kids };
      });
      out.footer.push({ vp, u, ...r });
    }
    await ctx.close();
  }

  // ---- R5-1/R5-2: about timeline medallions ----
  {
    const { p, ctx } = await page('desktop');
    await p.goto(BASE + '/about/', { waitUntil: 'networkidle' });
    await settle(p);
    out.timeline = await p.evaluate(() => {
      const dots = [...document.querySelectorAll('.timeline-dot')];
      return dots.map(d => {
        const img = d.querySelector('img');
        const cs = getComputedStyle(d);
        const ics = img ? getComputedStyle(img) : null;
        return {
          bg: cs.backgroundColor, w: Math.round(d.getBoundingClientRect().width),
          src: img ? img.getAttribute('src') : null,
          objectFit: ics ? ics.objectFit : null,
          natural: img ? img.naturalWidth + 'x' + img.naturalHeight : null
        };
      });
    });
    out.timelineDates = await p.evaluate(() => [...document.querySelectorAll('.timeline-item')].map(i => (i.querySelector('.timeline-date') || {}).textContent));
    out.timelineScroll = await p.evaluate(() => {
      const t = document.querySelector('.timeline-track') || document.querySelector('.timeline-scroll');
      const hint = document.querySelector('.timeline-scroll-hint');
      return { snap: t ? getComputedStyle(t).scrollSnapType : null, cls: t ? t.className : null, hintDisplay: hint ? getComputedStyle(hint).display : 'MISSING' };
    });
    // ---- R5-3: value cards ----
    out.values = await p.evaluate(() => {
      const cards = [...document.querySelectorAll('.value-card')];
      const badge = document.querySelector('.value-icon-badge');
      return {
        count: cards.length,
        box: cards.slice(0, 3).map(c => { const b = c.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), fs: getComputedStyle(c.querySelector('p, span, div') || c).fontSize }; }),
        badgeExists: !!badge,
        grid: getComputedStyle(document.querySelector('.values-grid-dark') || document.body).gridTemplateColumns
      };
    });
    // ---- R5-4: team link arrow ----
    out.teamLink = await p.evaluate(() => {
      const a = document.querySelector('.about-team-link');
      if (!a) return 'MISSING';
      return { color: getComputedStyle(a).color, html: a.innerHTML.slice(0, 200), hasArrow: !!a.querySelector('.about-team-link-arrow, svg') };
    });
    await ctx.close();
  }

  // ---- R5-14/R5-16: home chips + scroll cue ----
  for (const vp of ['desktop', 'tablet', 'mobile']) {
    const { p, ctx } = await page(vp);
    await p.goto(BASE + '/', { waitUntil: 'networkidle' });
    await settle(p);
    out['home_' + vp] = await p.evaluate(() => {
      const res = {};
      const cue = document.querySelector('.hero-scroll-cue');
      const btn = [...document.querySelectorAll('.hero a.btn, .hero .btn')][0];
      if (cue && btn) {
        const c = cue.getBoundingClientRect(), b = btn.getBoundingClientRect();
        res.cue = { c: { l: Math.round(c.left), t: Math.round(c.top), b: Math.round(c.bottom) }, btn: { l: Math.round(b.left), t: Math.round(b.top), b: Math.round(b.bottom) }, overlapY: Math.round(Math.min(c.bottom, b.bottom) - Math.max(c.top, b.top)) };
      }
      const accent = document.querySelector('.service-card--accent') || document.querySelector('.service-card.is-accent');
      if (accent) {
        const chips = [...accent.querySelectorAll('.chip')];
        res.chips = chips.map(ch => { const cs = getComputedStyle(ch); return { t: ch.textContent.trim(), bg: cs.backgroundColor, color: cs.color, z: cs.zIndex, pos: cs.position }; });
        const h = accent.querySelector('h3, .service-card-title, h2');
        if (h) { const hb = h.getBoundingClientRect(); res.title = { text: h.textContent.trim(), w: Math.round(hb.width), h: Math.round(hb.height), fs: getComputedStyle(h).fontSize, wrap: getComputedStyle(h).overflowWrap, lines: Math.round(hb.height / parseFloat(getComputedStyle(h).lineHeight)) }; }
      }
      res.grid3 = (() => { const g = document.querySelector('.grid--3'); return g ? getComputedStyle(g).gridTemplateColumns : null; })();
      return res;
    });
    await ctx.close();
  }

  // ---- R5-28: contacts layout ----
  for (const vp of ['desktop', 'tablet', 'mobile']) {
    const { p, ctx } = await page(vp);
    await p.goto(BASE + '/contacts/', { waitUntil: 'networkidle' });
    await settle(p);
    out['contacts_' + vp] = await p.evaluate(() => {
      const h1 = document.querySelector('h1');
      const grid = document.querySelector('.contacts-info-grid') || document.querySelector('.contacts-info-section');
      const cols = grid ? getComputedStyle(grid).gridTemplateColumns : null;
      const items = grid ? [...grid.children].map(c => { const b = c.getBoundingClientRect(); return { t: c.textContent.trim().replace(/\s+/g, ' ').slice(0, 40), l: Math.round(b.left), r: Math.round(b.right), top: Math.round(b.top) }; }) : [];
      const first = items[0];
      return { h1b: h1 ? Math.round(h1.getBoundingClientRect().bottom) : null, firstContentTop: first ? first.top : null, cols, items, docW: document.documentElement.scrollWidth };
    });
    await ctx.close();
  }

  // ---- R5-27: policy/vacancies hero clip ----
  {
    const { p, ctx } = await page('desktop');
    for (const u of ['/policy/', '/vacancies/']) {
      await p.goto(BASE + u, { waitUntil: 'networkidle' });
      await settle(p);
      out['heroclip_' + u.replace(/\//g, '')] = await p.evaluate(() => {
        const hero = document.querySelector('.hero');
        const texts = [...hero.querySelectorAll('h1,p,span')].filter(e => e.textContent.trim());
        const last = texts[texts.length - 1];
        const lastB = last.getBoundingClientRect();
        let next = hero.nextElementSibling;
        while (next && getComputedStyle(next).display === 'none') next = next.nextElementSibling;
        const nb = next ? next.getBoundingClientRect() : null;
        return { lastText: last.textContent.trim().slice(0, 40), lastBottom: Math.round(lastB.bottom + scrollY), nextTop: nb ? Math.round(nb.top + scrollY) : null, gap: nb ? Math.round(nb.top - lastB.bottom) : null };
      });
    }
    await ctx.close();
  }

  await browser.close();
  fs.writeFileSync(__dirname + '/../logs/measure_r6.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
})();
