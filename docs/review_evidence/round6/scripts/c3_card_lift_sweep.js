#!/usr/bin/env node
'use strict';
/* SECTION C / MOTION_SPEC §3 "Карточки услуг: лёгкий lift (подъём 2–4px
 * + усиление тени), 0.2s ease-in-out".
 *
 * Every `:hover` rule in the build that changes `transform` or
 * `opacity` is hovered for real and the computed value is read before
 * and after, plus mid-transition samples. Elements that also carry
 * `.reveal` are called out, because `.js-motion .reveal.is-visible`
 * (specificity 0,3,0) sets `transform: scale(1)` / `opacity: 1` and
 * outranks `<component>:hover` (0,2,0).
 * Output: motion/c3_card_lift.json + before/after crops.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.resolve(__dirname, '..', 'motion');
const BASE = process.env.BASE || 'http://localhost:8137';

const CASES = [
  { page: '/', sel: '.service-card', prop: 'transform', expect: 'translateY(-4px)' },
  { page: '/', sel: '.thumb-card', prop: 'transform', expect: 'translateY(-3px)' },
  { page: '/', sel: '.footer-social a', prop: 'transform', expect: 'translateY(-2px)' },
  { page: '/information/', sel: '.solution-card', prop: 'transform', expect: 'translateY(-4px)' },
  { page: '/information/', sel: '.portfolio-card', prop: 'transform', expect: 'translateY(-3px)' },
  { page: '/certificates/', sel: '.thumb-card', prop: 'transform', expect: 'translateY(-3px)' },
  { page: '/clients/', sel: '.thumb-bare', prop: 'opacity', expect: '0.82' },
  { page: '/about/', sel: '.thumb-bare', prop: 'opacity', expect: '0.82' },
  { page: '/information/', sel: '.chip', prop: 'borderColor', expect: 'blue border' }
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const results = [];

  for (const c of CASES) {
    await page.goto(BASE + c.page, { waitUntil: 'load' });
    await page.waitForTimeout(300);
    // reveal everything first (scroll sweep) so .is-visible is settled
    await page.evaluate(async () => {
      const step = Math.round(window.innerHeight * 0.6);
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 60));
      }
    });
    await page.waitForTimeout(1400);

    const el = await page.$(c.sel);
    if (!el) { results.push({ ...c, present: false }); continue; }
    await el.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1300);

    const info = await el.evaluate((e, prop) => {
      const s = getComputedStyle(e);
      return {
        classList: e.className,
        hasReveal: e.classList.contains('reveal'),
        hasIsVisible: e.classList.contains('is-visible'),
        rest: s[prop],
        transitionProperty: s.transitionProperty,
        transitionDuration: s.transitionDuration,
        transitionTimingFunction: s.transitionTimingFunction,
        boxShadowRest: s.boxShadow
      };
    }, c.prop);

    const box = await el.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const samples = [];
    for (const dt of [30, 100, 200, 400, 900]) {
      await page.waitForTimeout(dt === 30 ? 30 : dt - samples[samples.length - 1].dt);
      samples.push({
        dt,
        value: await el.evaluate((e, prop) => getComputedStyle(e)[prop], c.prop),
        boxShadow: await el.evaluate((e) => getComputedStyle(e).boxShadow)
      });
    }
    await page.mouse.move(0, 0);
    results.push({
      ...c,
      present: true,
      ...info,
      hoverSamples: samples,
      liftHappened: samples[samples.length - 1].value !== info.rest,
      shadowChanged: samples[samples.length - 1].boxShadow !== info.boxShadowRest,
      shadowInstant: samples[0].boxShadow === samples[samples.length - 1].boxShadow &&
                     samples[0].boxShadow !== info.boxShadowRest
    });
    console.log(`${c.page} ${c.sel} [${c.prop}] reveal=${info.hasReveal} rest=${info.rest} -> hover=${samples[samples.length - 1].value} liftHappened=${samples[samples.length - 1].value !== info.rest}`);
  }

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'c3_card_lift.json'), JSON.stringify(results, null, 2));
  console.log('wrote motion/c3_card_lift.json');
})();
