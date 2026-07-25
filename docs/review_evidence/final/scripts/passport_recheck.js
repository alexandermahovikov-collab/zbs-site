#!/usr/bin/env node
'use strict';
/* Review round 1 — re-measure key visual values on the LIVE original and on our build,
   matching elements by role/text rather than by Tilda class names. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const PROBE = () => {
  const out = {};
  const cs = (el) => el ? getComputedStyle(el) : null;
  const pick = (el, extra) => {
    if (!el) return null;
    const c = getComputedStyle(el), r = el.getBoundingClientRect();
    const o = {
      text: (el.textContent || '').trim().slice(0, 45),
      fontFamily: c.fontFamily, fontSize: c.fontSize, fontWeight: c.fontWeight, lineHeight: c.lineHeight,
      color: c.color, background: c.backgroundColor, backgroundImage: c.backgroundImage.slice(0, 60),
      borderRadius: c.borderRadius, boxShadow: c.boxShadow.slice(0, 70), padding: c.padding,
      w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y),
      letterSpacing: c.letterSpacing, textTransform: c.textTransform
    };
    if (extra) Object.assign(o, extra(el, c, r));
    return o;
  };
  const byText = (sel, txt) => [...document.querySelectorAll(sel)].find(e => (e.textContent || '').trim().toLowerCase().includes(txt.toLowerCase()));

  out.h1 = pick(document.querySelector('h1'));
  // first h2 that is a real section heading (has visible text, > 20px font)
  out.h2 = pick([...document.querySelectorAll('h2')].find(e => e.textContent.trim().length > 3 && parseFloat(getComputedStyle(e).fontSize) > 20));
  // dominant paragraph size in the document body
  const ps = [...document.querySelectorAll('p, div')].filter(e => e.children.length === 0 && e.textContent.trim().length > 60);
  const sizes = {};
  ps.forEach(e => { const s = getComputedStyle(e); const k = s.fontSize + '/' + s.lineHeight + '/' + s.fontWeight; sizes[k] = (sizes[k] || 0) + 1; });
  out.bodyTextHistogram = Object.entries(sizes).sort((a, b) => b[1] - a[1]).slice(0, 5);
  out.bodySample = pick(ps.sort((a, b) => b.textContent.length - a.textContent.length)[0]);
  // CTA button
  out.cta = pick(byText('a,button,div', 'Оставить заявку') || byText('a,button,div', 'Получить консультацию'));
  // header container: nearest fixed/sticky element containing the logo
  out.headerFixed = (() => {
    const els = [...document.querySelectorAll('div,header,nav')].filter(e => {
      const c = getComputedStyle(e); const r = e.getBoundingClientRect();
      return (c.position === 'fixed' || c.position === 'sticky') && r.height > 40 && r.height < 140 && r.width > 300 && r.y < 200;
    });
    els.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width);
    return els.slice(0, 4).map(e => pick(e));
  })();
  // page background of the first light section below hero
  out.pageBg = getComputedStyle(document.body).backgroundColor;
  out.htmlBg = getComputedStyle(document.documentElement).backgroundColor;
  // hero section
  out.hero = (() => {
    const h1 = document.querySelector('h1'); if (!h1) return null;
    let el = h1;
    while (el && el.parentElement) {
      const c = getComputedStyle(el);
      const bg = c.backgroundColor, bi = c.backgroundImage;
      if ((bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') || (bi && bi !== 'none')) return pick(el);
      el = el.parentElement;
    }
    return null;
  })();
  // widest content container width (max width of elements with children, centred)
  out.containerWidths = (() => {
    const m = {};
    [...document.querySelectorAll('div,section')].forEach(e => {
      const r = e.getBoundingClientRect();
      const w = Math.round(r.width);
      if (w > 700 && w < 1500 && r.height > 100) m[w] = (m[w] || 0) + 1;
    });
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 6);
  })();
  // yellow highlight in h1
  out.yellowInH1 = (() => {
    const h1 = document.querySelector('h1'); if (!h1) return null;
    const spans = [...h1.querySelectorAll('*')].map(e => ({ t: e.textContent.trim().slice(0, 30), color: getComputedStyle(e).color, bg: getComputedStyle(e).backgroundColor }));
    return spans;
  })();
  return out;
};

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const targets = process.argv.slice(2);
  const result = {};
  for (const t of targets) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    try {
      await page.goto(t, { waitUntil: 'networkidle', timeout: 60000 });
    } catch (e) {
      await page.goto(t, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => { });
    }
    await page.waitForTimeout(2500);
    result[t] = await page.evaluate(PROBE);
    await ctx.close();
  }
  await browser.close();
  console.log(JSON.stringify(result, null, 1));
  fs.writeFileSync(path.resolve(__dirname, '..', 'logs', 'passport_recheck.json'), JSON.stringify(result, null, 2));
})();
