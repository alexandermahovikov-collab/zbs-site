#!/usr/bin/env node
'use strict';
/* SECTION C item 7, second pass — c11 proves every *scroll-driven and
 * decorative* animation is off under prefers-reduced-motion. This one
 * hunts for what is LEFT: transitions attached to user-toggled UI
 * state, which the reduced-motion block in the stylesheets does not
 * cover. Each is driven for real (open the modal / the lightbox / the
 * burger menu / a dropdown) with the media feature emulated, and the
 * animated property is sampled every ~35ms.
 * A value that walks between samples = motion still running.
 * Output: motion/c12_reduced_leftovers.json
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.resolve(__dirname, '..', 'motion');
const BASE = process.env.BASE || 'http://localhost:8137';

async function sample(page, sel, prop, n = 8, gap = 35) {
  const vals = [];
  for (let i = 0; i < n; i++) {
    vals.push(await page.evaluate(([s, p]) => {
      const e = document.querySelector(s);
      return e ? getComputedStyle(e)[p] : null;
    }, [sel, prop]));
    await page.waitForTimeout(gap);
  }
  return vals;
}

(async () => {
  const browser = await chromium.launch();
  const out = {};

  for (const mode of ['reduce', 'no-preference']) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: mode === 'reduce' ? 'reduce' : 'no-preference' });
    const res = {};

    // 1. request modal: .dialog transform scale(.96) -> scale(1)
    let page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    res.dialogDeclared = await page.evaluate(() => {
      const d = document.querySelector('.dialog');
      const s = getComputedStyle(d);
      return { transitionProperty: s.transitionProperty, transitionDuration: s.transitionDuration, transformClosed: s.transform };
    });
    await page.click('[data-modal-target="request-modal"]');
    res.dialogTransformSamples = await sample(page, '.dialog-overlay.is-open .dialog', 'transform');
    res.overlayOpacitySamples = await sample(page, '.dialog-overlay', 'opacity', 6);
    await page.close();

    // 2. lightbox overlay (certificates page)
    page = await ctx.newPage();
    await page.goto(BASE + '/certificates/', { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    res.lightboxDeclared = await page.evaluate(() => {
      const d = document.querySelector('.lightbox-overlay');
      if (!d) return null;
      const s = getComputedStyle(d);
      return { transitionProperty: s.transitionProperty, transitionDuration: s.transitionDuration };
    });
    const trig = await page.$('[data-gallery-index]');
    if (trig) {
      await trig.scrollIntoViewIfNeeded();
      await trig.click();
      res.lightboxOpacitySamples = await sample(page, '.lightbox-overlay', 'opacity');
    }
    await page.close();

    // 3. mobile burger menu (390px)
    const ctxM = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: mode === 'reduce' ? 'reduce' : 'no-preference' });
    page = await ctxM.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    res.mobileMenuDeclared = await page.evaluate(() => {
      const d = document.querySelector('.mobile-menu');
      const s = getComputedStyle(d);
      return { transitionProperty: s.transitionProperty, transitionDuration: s.transitionDuration };
    });
    await page.click('.header-burger');
    res.mobileMenuOpacitySamples = await sample(page, '.mobile-menu', 'opacity');
    await page.close();
    await ctxM.close();

    // 4. dropdown chevron rotation
    page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    res.chevDeclared = await page.evaluate(() => {
      const c = document.querySelector('.nav-link .chev');
      if (!c) return null;
      const s = getComputedStyle(c);
      return { transitionProperty: s.transitionProperty, transitionDuration: s.transitionDuration, transform: s.transform };
    });
    const dd = await page.$('[data-dropdown]');
    if (dd) {
      await dd.hover();
      res.chevTransformSamples = await sample(page, '.nav-item.is-open .nav-link .chev', 'transform');
      res.dropdownOpacitySamples = await sample(page, '.nav-item.is-open .nav-dropdown', 'opacity', 5);
    }
    await page.close();
    await ctx.close();

    out[mode] = res;
    console.log(`=== prefers-reduced-motion: ${mode}`);
    console.log('  .dialog declared      :', JSON.stringify(res.dialogDeclared));
    console.log('  .dialog transform     :', JSON.stringify(res.dialogTransformSamples));
    console.log('  .lightbox declared    :', JSON.stringify(res.lightboxDeclared));
    console.log('  .lightbox opacity     :', JSON.stringify(res.lightboxOpacitySamples));
    console.log('  .mobile-menu declared :', JSON.stringify(res.mobileMenuDeclared));
    console.log('  .mobile-menu opacity  :', JSON.stringify(res.mobileMenuOpacitySamples));
    console.log('  .chev declared        :', JSON.stringify(res.chevDeclared));
    console.log('  .chev transform       :', JSON.stringify(res.chevTransformSamples));
    console.log('  dropdown opacity      :', JSON.stringify(res.dropdownOpacitySamples));
  }

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'c12_reduced_leftovers.json'), JSON.stringify(out, null, 2));
  console.log('wrote motion/c12_reduced_leftovers.json');
})();
