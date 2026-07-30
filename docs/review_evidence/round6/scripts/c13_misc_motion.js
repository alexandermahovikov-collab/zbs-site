#!/usr/bin/env node
'use strict';
/* SECTION C leftovers from the MOTION_SPEC checklist:
 *  §3  chips + outline buttons: which properties actually transition
 *      when hovered (spec: background-color, color, border-color,
 *      box-shadow @ 0.2s ease-in-out);
 *  §3  round arrow button in the card: background inversion 0.2s;
 *  §5  hero scroll cue blink 0.7s ease infinite (measured live);
 *  §7  smooth scroll to anchors; header pill stays fixed while
 *      scrolling.
 * Output: motion/c13_misc.json
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.resolve(__dirname, '..', 'motion');
const BASE = process.env.BASE || 'http://localhost:8137';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const out = {};

  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(1000);

  /* chips */
  const chip = await page.$('.chip');
  if (chip) {
    await chip.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1400);
    const before = await chip.evaluate((e) => {
      const s = getComputedStyle(e);
      return { borderColor: s.borderColor, backgroundColor: s.backgroundColor, color: s.color, boxShadow: s.boxShadow, transitionProperty: s.transitionProperty, transitionDuration: s.transitionDuration, transitionTimingFunction: s.transitionTimingFunction, isReveal: e.classList.contains('reveal') };
    });
    await chip.hover();
    const mid = await (async () => { await page.waitForTimeout(80); return chip.evaluate((e) => ({ borderColor: getComputedStyle(e).borderColor, backgroundColor: getComputedStyle(e).backgroundColor })); })();
    await page.waitForTimeout(500);
    const after = await chip.evaluate((e) => ({ borderColor: getComputedStyle(e).borderColor, backgroundColor: getComputedStyle(e).backgroundColor }));
    out.chip = { before, at80ms: mid, settled: after, animated: mid.borderColor !== before.borderColor && mid.borderColor !== after.borderColor };
    await page.mouse.move(0, 0);
  }

  /* card arrow inversion */
  const card = await page.$('.service-card');
  if (card) {
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1400);
    const arrow = await page.$('.service-card .card-arrow');
    const before = await arrow.evaluate((e) => {
      const s = getComputedStyle(e);
      return { backgroundColor: s.backgroundColor, transitionProperty: s.transitionProperty, transitionDuration: s.transitionDuration, transitionTimingFunction: s.transitionTimingFunction };
    });
    const bb = await card.boundingBox();
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
    const walk = [];
    for (let i = 0; i < 6; i++) { await page.waitForTimeout(45); walk.push(await arrow.evaluate((e) => getComputedStyle(e).backgroundColor)); }
    out.cardArrow = { before, walk };
    await page.mouse.move(0, 0);
  }

  /* scroll cue blink measured live */
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  out.scrollCue = await page.evaluate(() => {
    const cue = document.querySelector('.hero-scroll-cue');
    if (!cue) return null;
    const s = getComputedStyle(cue, '::before');
    const anims = document.getAnimations().filter((a) => a.animationName === 'scroll-blink').map((a) => ({
      name: a.animationName, timing: a.effect.getTiming(), playState: a.playState
    }));
    return { animationName: s.animationName, animationDuration: s.animationDuration, animationTimingFunction: s.animationTimingFunction, animationIterationCount: s.animationIterationCount, webAnimations: anims };
  });

  /* header pill fixed */
  out.header = await page.evaluate(() => {
    const h = document.querySelector('.site-header') || document.querySelector('.header-pill');
    const s = getComputedStyle(h);
    return { selector: h.className, position: s.position, top: s.top, zIndex: s.zIndex, rectTopAtScroll0: Math.round(h.getBoundingClientRect().top) };
  });
  await page.evaluate(() => window.scrollTo(0, 3000));
  await page.waitForTimeout(400);
  out.headerAfterScroll = await page.evaluate(() => {
    const h = document.querySelector('.site-header') || document.querySelector('.header-pill');
    return { rectTop: Math.round(h.getBoundingClientRect().top), scrollY: Math.round(window.scrollY) };
  });

  /* anchor smooth scroll — #main skip link */
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  out.anchorSmooth = await page.evaluate(async () => {
    const before = window.scrollY;
    document.querySelector('a[href="#main"]').click();
    const samples = [];
    for (let i = 0; i < 8; i++) { samples.push(Math.round(window.scrollY)); await new Promise((r) => setTimeout(r, 40)); }
    return { scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior, before, samples, animated: new Set(samples).size > 2 };
  });

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'c13_misc.json'), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 1));
  console.log('wrote motion/c13_misc.json');
})();
