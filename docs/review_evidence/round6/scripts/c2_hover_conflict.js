#!/usr/bin/env node
'use strict';
/* SECTION C item 3 + MOTION_SPEC §3 — hover measurements.
 *  (a) main CTA hover background must be #EFDD39 (rgb(239,221,57));
 *  (b) which interactive components carry BOTH `.reveal` (whose
 *      `.js-motion .reveal` transition is 1s easeOutExpo on
 *      opacity/transform, specificity 0,2,0) and their own hover
 *      transition rule (specificity 0,1,0) — the latter loses;
 *  (c) empirical timing of the card lift + shadow, sampled mid-hover.
 * Output: motion/c2_hover.json + motion/hover_*.png
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.resolve(__dirname, '..', 'motion');
const BASE = process.env.BASE || 'http://localhost:8137';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const out = { base: BASE, ctaHover: [], revealHoverConflicts: null, cardLiftTiming: null };

  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(500);

  /* ---- (a) yellow CTA hover ------------------------------------ */
  const ctaTargets = [
    { name: 'hero .btn-primary "Получить консультацию"', sel: '.hero .btn.btn-primary' },
    { name: 'header .header-cta', sel: '.header-cta' },
    { name: 'section .btn-primary "Посмотреть все"', sel: '.section .btn.btn-primary' }
  ];
  for (const t of ctaTargets) {
    const el = await page.$(t.sel);
    if (!el) { out.ctaHover.push({ ...t, present: false }); continue; }
    const before = await el.evaluate((e) => {
      const s = getComputedStyle(e);
      return { backgroundColor: s.backgroundColor, color: s.color };
    });
    await el.scrollIntoViewIfNeeded();
    await el.hover();
    await page.waitForTimeout(600); // > 0.2s transition
    const after = await el.evaluate((e) => {
      const s = getComputedStyle(e);
      return { backgroundColor: s.backgroundColor, color: s.color };
    });
    await el.screenshot({ path: path.join(OUT, 'hover_' + t.sel.replace(/[^a-z0-9]+/gi, '_') + '.png') });
    out.ctaHover.push({ ...t, present: true, before, after });
    // un-hover
    await page.mouse.move(0, 0);
    await page.waitForTimeout(300);
  }

  /* on-dark outline button (service pages) + text links */
  await page.goto(BASE + '/information/', { waitUntil: 'load' });
  await page.waitForTimeout(400);
  out.outlineBtn = await page.evaluate(() => {
    const e = document.querySelector('.btn-outline');
    if (!e) return { present: false };
    const s = getComputedStyle(e);
    return {
      present: true,
      cls: e.className,
      transitionProperty: s.transitionProperty,
      transitionDuration: s.transitionDuration,
      borderColorRest: s.borderColor
    };
  });
  const ob = await page.$('.btn-outline');
  if (ob) {
    await ob.scrollIntoViewIfNeeded();
    const rest = await ob.evaluate((e) => getComputedStyle(e).borderColor);
    await ob.hover();
    await page.waitForTimeout(50);
    const at50 = await ob.evaluate((e) => getComputedStyle(e).borderColor);
    await page.waitForTimeout(600);
    const settled = await ob.evaluate((e) => getComputedStyle(e).borderColor);
    out.outlineBorderSnap = { rest, at50ms: at50, settled, instant: at50 === settled };
  }

  /* ---- (b) reveal-vs-hover specificity conflicts --------------- */
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(400);
  out.revealHoverConflicts = await page.evaluate(() => {
    const hoverComponents = [
      '.service-card', '.solution-card', '.portfolio-card', '.thumb-card',
      '.thumb-bare', '.testimonial-card', '.chip', '.btn', '.vacancy-card',
      '.stat-card', '.value-card', '.contact-card'
    ];
    const res = { revealTotal: document.querySelectorAll('.reveal').length, conflicts: [] };
    hoverComponents.forEach((sel) => {
      const all = [...document.querySelectorAll(sel)];
      const withReveal = all.filter((e) => e.classList.contains('reveal'));
      if (!withReveal.length) return;
      const s = getComputedStyle(withReveal[0]);
      res.conflicts.push({
        selector: sel,
        total: all.length,
        alsoReveal: withReveal.length,
        classList: withReveal[0].className,
        computedTransitionProperty: s.transitionProperty,
        computedTransitionDuration: s.transitionDuration,
        computedTransitionTimingFunction: s.transitionTimingFunction,
        willChange: s.willChange
      });
    });
    // full census of every .reveal element's resolved transition
    const census = {};
    document.querySelectorAll('.reveal').forEach((e) => {
      const s = getComputedStyle(e);
      const key = s.transitionProperty + ' | ' + s.transitionDuration + ' | ' + s.transitionTimingFunction;
      census[key] = (census[key] || 0) + 1;
    });
    res.revealTransitionCensus = census;
    return res;
  });

  /* ---- (c) empirical card-lift timing -------------------------- */
  const card = await page.$('.service-card.reveal') || await page.$('.service-card');
  if (card) {
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1600); // let the entrance animation settle
    const samples = await page.evaluate(async () => {
      const c = document.querySelector('.service-card');
      const read = () => {
        const s = getComputedStyle(c);
        return { t: performance.now(), transform: s.transform, boxShadow: s.boxShadow };
      };
      const rect = c.getBoundingClientRect();
      const restState = read();
      // synthesize hover via :hover — needs a real mouse, so record
      // the timeline and let the caller drive the pointer
      window.__samples = [restState];
      window.__poll = setInterval(() => window.__samples.push(read()), 50);
      return { rect: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }, restState };
    });
    await page.mouse.move(samples.rect.x, samples.rect.y);
    await page.waitForTimeout(1400);
    const timeline = await page.evaluate(() => {
      clearInterval(window.__poll);
      const t0 = window.__samples[0].t;
      return window.__samples.map((s) => ({ dt: Math.round(s.t - t0), transform: s.transform, boxShadow: s.boxShadow }));
    });
    out.cardLiftTiming = { rest: samples.restState, timeline };
  }

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'c2_hover.json'), JSON.stringify(out, null, 2));
  console.log('wrote motion/c2_hover.json');
  out.ctaHover.forEach((c) => console.log(c.name, '->', c.after && c.after.backgroundColor, '/', c.after && c.after.color));
})();
