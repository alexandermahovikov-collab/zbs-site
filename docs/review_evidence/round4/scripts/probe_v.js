#!/usr/bin/env node
'use strict';
/* Round 4 — targeted DOM/computed-style probe against the round-3 acceptance
   criteria (V1..V33) and the orchestrator's reference fixture. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const B = 'http://localhost:8123';
const out = {};

async function scroll(p) {
  await p.evaluate(async () => {
    let y = 0;
    for (let i = 0; i < 200; i++) { if (y > document.documentElement.scrollHeight) break; window.scrollTo(0, y); await new Promise(r => setTimeout(r, 90)); y += 500; }
    window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 500));
  });
}

(async () => {
  const br = await chromium.launch({ channel: 'chrome', headless: true });

  // ---------- desktop 1440 ----------
  let ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  let p = await ctx.newPage();

  await p.goto(B + '/', { waitUntil: 'load' }); await scroll(p);
  out.home_desktop = await p.evaluate(() => {
    const cs = e => e ? getComputedStyle(e) : null;
    const r = e => e ? e.getBoundingClientRect().toJSON() : null;
    const cue = document.querySelector('.hero-scroll-cue');
    const sub = document.querySelector('.hero-subtitle');
    const btn = document.querySelector('.hero .btn-primary, .hero .btn');
    const secBtns = [...document.querySelectorAll('.btn')].map(b => ({ t: b.textContent.trim().slice(0, 24), bg: cs(b).backgroundColor, col: cs(b).color, rad: cs(b).borderRadius, w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) }));
    const corner = document.querySelector('.service-card-arrow, .service-card .card-corner, .service-card a[class*=arrow], .service-card-link');
    const cornerEls = [...document.querySelectorAll('.service-card *')].filter(e => /arrow|corner|chevron/i.test(e.className)).map(e => ({ cls: e.className, bg: cs(e).backgroundColor, rad: cs(e).borderRadius, w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height), txt: e.textContent.trim().slice(0, 4) }));
    const chips = [...document.querySelectorAll('.service-card .chip, .service-card [class*=chip]')].map(c => ({ cls: c.className, bg: cs(c).backgroundColor, hasImg: !!c.querySelector('img'), txt: c.textContent.trim().slice(0, 18) }));
    return {
      cueExists: !!cue, cueRect: r(cue), cueDisplay: cue ? cs(cue).display : null, cueOpacity: cue ? cs(cue).opacity : null, cueColor: cue ? cs(cue).color : null,
      subFont: sub ? cs(sub).fontSize : null, subColor: sub ? cs(sub).color : null, subW: sub ? Math.round(r(sub).width) : null,
      heroBtn: btn ? { bg: cs(btn).backgroundColor, col: cs(btn).color, rad: cs(btn).borderRadius } : null,
      buttons: secBtns.slice(0, 14),
      cornerEls: cornerEls.slice(0, 3),
      chipSample: chips.slice(0, 12),
      testimonialImgs: document.querySelectorAll('.testimonial-card img, [class*=testimonial] img').length,
      testimonialCards: document.querySelectorAll('[class*=testimonial]').length,
      ctaHeadingAccent: !!document.querySelector('.cta-panel .heading-accent, .cta-panel mark'),
      ctaHeadingHTML: (document.querySelector('.cta-panel h2') || {}).innerHTML,
      ctaPanelBg: (() => { const e = document.querySelector('.cta-panel'); return e ? cs(e).backgroundColor : null; })(),
      ctaSectionBg: (() => { const e = document.querySelector('.cta-panel'); const s = e && e.closest('section'); return s ? cs(s).backgroundColor : null; })(),
      consentBox: (() => { const e = document.querySelector('input[type=checkbox]'); return e ? { app: cs(e).appearance, acc: cs(e).accentColor, w: Math.round(r(e).width), h: Math.round(r(e).height), bg: cs(e).backgroundColor, border: cs(e).border } : null; })(),
      docH: document.documentElement.scrollHeight
    };
  });

  await p.goto(B + '/certificates/', { waitUntil: 'load' }); await scroll(p);
  out.certificates_desktop = await p.evaluate(() => {
    const cs = e => getComputedStyle(e);
    const tiles = [...document.querySelectorAll('.cert-grid > *, [class*=cert][class*=item], [class*=certificate-card]')];
    const imgs = [...document.querySelectorAll('main img')].filter(i => /cert|license/.test(i.currentSrc || i.src || i.dataset.src || ''));
    const first = tiles[0];
    return {
      tiles: tiles.length, certImgs: imgs.length,
      firstTile: first ? { cls: first.className, bg: cs(first).backgroundColor, rad: cs(first).borderRadius, shadow: cs(first).boxShadow, w: Math.round(first.getBoundingClientRect().width), h: Math.round(first.getBoundingClientRect().height) } : null,
      cols: (() => { const g = document.querySelector('.cert-grid, [class*=cert][class*=grid]'); return g ? cs(g).gridTemplateColumns : null; })(),
      heroBg: (() => { const h = document.querySelector('.section-page-head, .hero, .page-head'); return h ? { cls: h.className, bg: cs(h).backgroundColor, bgImg: cs(h).backgroundImage.slice(0, 60), h: Math.round(h.getBoundingClientRect().height) } : null; })(),
      h1Color: (() => { const h = document.querySelector('h1'); return h ? cs(h).color : null; })()
    };
  });

  await p.goto(B + '/clients/', { waitUntil: 'load' }); await scroll(p);
  out.clients_desktop = await p.evaluate(() => {
    const cs = e => getComputedStyle(e);
    const grid = document.querySelector('[class*=client][class*=grid], .clients-logo-grid, .logo-grid');
    const letters = document.querySelector('[class*=letter][class*=grid], .letters-grid');
    return {
      logoGridCols: grid ? cs(grid).gridTemplateColumns : null,
      logoCount: grid ? grid.children.length : 0,
      logoGridCls: grid ? grid.className : null,
      lettersCols: letters ? cs(letters).gridTemplateColumns : null,
      lettersCount: letters ? letters.children.length : 0,
      lettersCls: letters ? letters.className : null,
      firstLetter: letters && letters.children[0] ? { bg: cs(letters.children[0]).backgroundColor, rad: cs(letters.children[0]).borderRadius, shadow: cs(letters.children[0]).boxShadow } : null,
      heroBg: (() => { const h = document.querySelector('.section-page-head, .hero, .page-head'); return h ? { cls: h.className, bg: cs(h).backgroundColor, h: Math.round(h.getBoundingClientRect().height) } : null; })(),
      h1Color: cs(document.querySelector('h1')).color
    };
  });

  await p.goto(B + '/policy/', { waitUntil: 'load' }); await scroll(p);
  out.policy_desktop = await p.evaluate(() => {
    const txt = document.body.innerText;
    const blocks = [...document.querySelectorAll('main p, main li')].map(e => e.textContent.trim());
    const subs = blocks.filter(t => /^4\.1\.\d+\./.test(t));
    const merged = blocks.filter(t => (t.match(/\d+\.\d+\.\d+\./g) || []).length > 1);
    return {
      subItemsOwnBlock: subs.length, mergedBlocks: merged.length,
      mergedSample: merged.slice(0, 2).map(t => t.slice(0, 140)),
      ariaCurrent: document.querySelectorAll('[aria-current="page"]').length,
      h1Size: getComputedStyle(document.querySelector('h1')).fontSize
    };
  });

  await p.goto(B + '/contacts/', { waitUntil: 'load' }); await scroll(p);
  out.contacts_desktop = await p.evaluate(() => {
    const cs = e => getComputedStyle(e);
    const h = document.querySelector('.section-page-head, .hero, .page-head');
    return {
      headCls: h ? h.className : null, headBg: h ? cs(h).backgroundColor : null,
      contactCards: document.querySelectorAll('.contact-card').length,
      ctaH2: [...document.querySelectorAll('h2')].map(e => e.textContent.trim().slice(0, 60)),
      footerPins: document.querySelectorAll('footer img[src*=pin], footer [class*=pin]').length,
      hoursColor: (() => { const e = [...document.querySelectorAll('*')].find(x => x.children.length === 0 && /Пн|график|Режим|09:00|9:00/i.test(x.textContent)); return e ? { txt: e.textContent.trim().slice(0, 50), col: cs(e).color, bg: cs(e.parentElement).backgroundColor } : null; })()
    };
  });

  await p.goto(B + '/about/', { waitUntil: 'load' }); await scroll(p);
  out.about_desktop = await p.evaluate(() => {
    const cs = e => getComputedStyle(e);
    const tl = document.querySelector('.timeline, [class*=timeline]');
    const hidden = [...document.querySelectorAll('.reveal')].filter(e => !e.classList.contains('is-visible')).map(e => ({ cls: e.className, tag: e.tagName, txt: e.textContent.trim().slice(0, 60), rect: e.getBoundingClientRect().toJSON() }));
    return {
      teamLink: [...document.querySelectorAll('a')].filter(a => /команд/i.test(a.textContent)).map(a => ({ t: a.textContent.trim(), href: a.getAttribute('href') })),
      timeline: tl ? { cls: tl.className, overflowX: cs(tl).overflowX, items: tl.children.length, sw: tl.scrollWidth, cw: tl.clientWidth } : null,
      darkSections: [...document.querySelectorAll('section')].map(s => ({ cls: s.className.slice(0, 60), bg: cs(s).backgroundColor, h: Math.round(s.getBoundingClientRect().height) })),
      hiddenReveal: hidden,
      valueIcons: document.querySelectorAll('[class*=value] img, [class*=value] svg').length,
      docH: document.documentElement.scrollHeight
    };
  });

  await p.goto(B + '/information/', { waitUntil: 'load' }); await scroll(p);
  out.information_desktop = await p.evaluate(() => {
    const cs = e => getComputedStyle(e);
    const badges = [...document.querySelectorAll('.hero img, [class*=badge] img')].map(i => ({ src: (i.currentSrc || i.src).split('/').pop(), w: Math.round(i.getBoundingClientRect().width), h: Math.round(i.getBoundingClientRect().height), nw: i.naturalWidth, parentBg: cs(i.closest('[class*=badge]') || i.parentElement).backgroundColor }));
    const port = [...document.querySelectorAll('[class*=portfolio] [class*=card], .portfolio-card')].map(c => ({ cls: c.className.slice(0, 40), w: Math.round(c.getBoundingClientRect().width), h: Math.round(c.getBoundingClientRect().height), imgs: c.querySelectorAll('img').length, txt: c.textContent.trim().replace(/\s+/g, ' ').slice(0, 50) }));
    const crumbs = document.querySelectorAll('nav[aria-label] li, .breadcrumb li, [class*=crumb] li');
    return { heroBadges: badges.slice(0, 12), portfolioCards: port.slice(0, 8), crumbLevels: crumbs.length, ariaCurrent: document.querySelectorAll('[aria-current="page"]').length };
  });

  await p.goto(B + '/vacancies/', { waitUntil: 'load' }); await scroll(p);
  out.vacancies_desktop = await p.evaluate(() => {
    const cs = e => getComputedStyle(e);
    return [...document.querySelectorAll('a,button')].filter(b => /Узнать больше/i.test(b.textContent)).map(b => ({ bg: cs(b).backgroundColor, col: cs(b).color, rad: cs(b).borderRadius, w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) }));
  });

  // texture upscale
  out.texture = await p.evaluate(() => {
    const e = document.querySelector('.hero-wave-layer');
    if (!e) return null;
    const cs = getComputedStyle(e);
    return { bgImage: cs.backgroundImage.slice(0, 120), bgSize: cs.backgroundSize, repeat: cs.backgroundRepeat, opacity: cs.opacity, pos: cs.position, rect: e.getBoundingClientRect().toJSON() };
  });
  await ctx.close();

  // ---------- tablet 768 ----------
  ctx = await br.newContext({ viewport: { width: 768, height: 1024 } });
  p = await ctx.newPage();
  await p.goto(B + '/clients/', { waitUntil: 'load' }); await scroll(p);
  out.clients_tablet = await p.evaluate(() => {
    const cs = e => getComputedStyle(e);
    const letters = document.querySelector('[class*=letter][class*=grid], .letters-grid');
    const grid = document.querySelector('[class*=client][class*=grid], .clients-logo-grid, .logo-grid');
    return { lettersCols: letters ? cs(letters).gridTemplateColumns : null, logoCols: grid ? cs(grid).gridTemplateColumns : null };
  });
  await p.goto(B + '/', { waitUntil: 'load' });
  out.header_tablet = await p.evaluate(() => {
    const cs = e => getComputedStyle(e);
    const ph = document.querySelector('.header-phone');
    const span = ph ? [...ph.querySelectorAll('span')] : [];
    const burger = document.querySelector('.header-burger, [class*=burger]');
    const pill = document.querySelector('.header-pill');
    return {
      phoneHTML: ph ? ph.outerHTML.replace(/\s+/g, ' ').slice(0, 220) : null,
      phoneSpans: span.map(s => ({ t: s.textContent.trim().slice(0, 20), disp: cs(s).display })),
      phoneVisibleText: ph ? ph.innerText.trim() : null,
      burger: burger ? { disp: cs(burger).display, bg: cs(burger).backgroundColor, rad: cs(burger).borderRadius } : null,
      pillW: pill ? Math.round(pill.getBoundingClientRect().width) : null,
      pillScroll: pill ? pill.scrollWidth : null, pillClient: pill ? pill.clientWidth : null,
      navDisplay: (() => { const n = document.querySelector('.header-nav, nav'); return n ? cs(n).display : null; })()
    };
  });
  await p.goto(B + '/certificates/', { waitUntil: 'load' }); await scroll(p);
  out.certificates_tablet = await p.evaluate(() => {
    const g = document.querySelector('.cert-grid, [class*=cert][class*=grid]');
    return { cols: g ? getComputedStyle(g).gridTemplateColumns : null, tiles: g ? g.children.length : 0, docH: document.documentElement.scrollHeight };
  });
  await ctx.close();

  // ---------- mobile 390 ----------
  ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  p = await ctx.newPage();
  await p.goto(B + '/clients/', { waitUntil: 'load' }); await scroll(p);
  out.clients_mobile = await p.evaluate(() => {
    const cs = e => getComputedStyle(e);
    const letters = document.querySelector('[class*=letter][class*=grid], .letters-grid');
    const grid = document.querySelector('[class*=client][class*=grid], .clients-logo-grid, .logo-grid');
    return { lettersCols: letters ? cs(letters).gridTemplateColumns : null, logoCols: grid ? cs(grid).gridTemplateColumns : null };
  });
  await p.goto(B + '/', { waitUntil: 'load' });
  out.header_mobile = await p.evaluate(() => {
    const cs = e => getComputedStyle(e);
    const burger = document.querySelector('.header-burger, [class*=burger]');
    const ph = document.querySelector('.header-phone');
    return { burger: burger ? { disp: cs(burger).display, bg: cs(burger).backgroundColor, rad: cs(burger).borderRadius, w: Math.round(burger.getBoundingClientRect().width) } : null, phoneText: ph ? ph.innerText.trim() : null };
  });
  await ctx.close();

  await br.close();
  fs.writeFileSync(path.join(__dirname, '..', 'logs', 'probe_v.json'), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 1));
})();
