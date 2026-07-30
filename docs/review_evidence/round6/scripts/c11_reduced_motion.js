#!/usr/bin/env node
'use strict';
/* SECTION C item 7 — MOTION_SPEC §"Требования" p.3 / checklist
 * "prefers-reduced-motion отключает всё", plus §4 dropdown timing.
 *
 * Runs every page in a context with prefers-reduced-motion: reduce
 * emulated and asserts, per page:
 *   - `js-motion` is never added to <html> (so `.reveal` keeps its
 *     no-JS "already visible" state);
 *   - every `.reveal` computes opacity 1 / transform none / transition
 *     0s BEFORE any scrolling;
 *   - document.getAnimations() is empty (nothing is running at all —
 *     hero rotation, scroll-cue blink, everything);
 *   - the hero wave layer's animation-name is `none` and it still gets
 *     its texture (deferred load is not motion);
 *   - the count-up counters never tick: a MutationObserver on each
 *     [data-count-to] records ZERO text mutations across a full scroll,
 *     and the displayed value is the final one from the first frame;
 *   - html { scroll-behavior } is `auto`, not `smooth`;
 *   - dropdown/modal/overlay transitions are `none` (0s).
 * The same page is then measured WITHOUT the emulation as a control.
 * Output: motion/c11_reduced_motion.json + motion/reduced_*.png
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.resolve(__dirname, '..', 'motion');
const BASE = process.env.BASE || 'http://localhost:8137';
const PAGES = ['/', '/information/', '/about/', '/certificates/', '/clients/', '/contacts/', '/kz/', '/en/'];

const COUNTER_WATCH = `
window.__c = { mutations: [], initial: null };
document.addEventListener('DOMContentLoaded', () => {
  window.__c.initial = [...document.querySelectorAll('[data-count-to]')].map((e) => e.textContent);
  document.querySelectorAll('[data-count-to]').forEach((el, i) => {
    new MutationObserver(() => window.__c.mutations.push({ i, t: Math.round(performance.now()), text: el.textContent }))
      .observe(el, { childList: true, characterData: true, subtree: true });
  });
});
`;

async function probe(page) {
  return page.evaluate(() => {
    const revealStates = [...document.querySelectorAll('.reveal')].map((e) => {
      const s = getComputedStyle(e);
      return { opacity: s.opacity, transform: s.transform, transitionDuration: s.transitionDuration, isVisible: e.classList.contains('is-visible') };
    });
    const uniq = (arr) => [...new Set(arr)];
    const heroLayer = document.querySelector('.hero .hero-wave-layer');
    const hl = heroLayer ? getComputedStyle(heroLayer) : null;
    const cue = document.querySelector('.hero-scroll-cue');
    const cueCS = cue ? getComputedStyle(cue, '::before') : null;
    const dd = document.querySelector('.nav-dropdown');
    const ov = document.querySelector('.dialog-overlay');
    const dlg = document.querySelector('.dialog');
    return {
      htmlClass: document.documentElement.className,
      jsMotion: document.documentElement.classList.contains('js-motion'),
      reveals: revealStates.length,
      revealOpacities: uniq(revealStates.map((r) => r.opacity)),
      revealTransforms: uniq(revealStates.map((r) => r.transform)),
      revealTransitionDurations: uniq(revealStates.map((r) => r.transitionDuration)),
      revealNotVisibleCount: revealStates.filter((r) => parseFloat(r.opacity) < 1).length,
      runningAnimations: document.getAnimations().map((a) => ({
        name: a.animationName || 'anon',
        duration: a.effect && a.effect.getTiming().duration,
        playState: a.playState
      })),
      heroLayer: hl ? {
        animationName: hl.animationName, animationDuration: hl.animationDuration,
        transitionDuration: hl.transitionDuration, opacity: hl.opacity,
        isLoaded: heroLayer.classList.contains('is-loaded'),
        hasBackground: hl.backgroundImage !== 'none'
      } : null,
      scrollCue: cueCS ? { animationName: cueCS.animationName, animationDuration: cueCS.animationDuration } : null,
      scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
      dropdownTransition: dd ? { property: getComputedStyle(dd).transitionProperty, duration: getComputedStyle(dd).transitionDuration, timing: getComputedStyle(dd).transitionTimingFunction } : null,
      overlayTransition: ov ? getComputedStyle(ov).transitionDuration : null,
      dialogTransition: dlg ? getComputedStyle(dlg).transitionDuration : null,
      counters: [...document.querySelectorAll('[data-count-to]')].map((e) => ({ text: e.textContent, target: e.getAttribute('data-count-to') + e.getAttribute('data-suffix') }))
    };
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const out = { reduced: [], control: null, dropdownTiming: null };

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  for (const url of PAGES) {
    const page = await ctx.newPage();
    await page.addInitScript(COUNTER_WATCH);
    await page.goto(BASE + url, { waitUntil: 'load' });
    await page.waitForTimeout(2500); // past requestIdleCallback / any would-be animation
    const beforeScroll = await probe(page);
    const h = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y < h; y += 200) { await page.mouse.wheel(0, 200); await page.waitForTimeout(40); }
    await page.waitForTimeout(1500);
    const afterScroll = await probe(page);
    const counterMutations = await page.evaluate(() => ({ mutations: window.__c.mutations, initial: window.__c.initial }));
    if (url === '/') await page.screenshot({ path: path.join(OUT, 'reduced_home_bottom.png') });
    out.reduced.push({ url, beforeScroll, afterScroll, counterMutations });
    console.log(`[reduce] ${url.padEnd(16)} js-motion=${afterScroll.jsMotion} reveals=${afterScroll.reveals} opacity=${JSON.stringify(afterScroll.revealOpacities)} transitionDur=${JSON.stringify(afterScroll.revealTransitionDurations)} runningAnims=${afterScroll.runningAnimations.length} heroAnim=${afterScroll.heroLayer && afterScroll.heroLayer.animationName} cueAnim=${afterScroll.scrollCue && afterScroll.scrollCue.animationName} scrollBehavior=${afterScroll.scrollBehavior} counterMutations=${counterMutations.mutations.length}`);
    await page.close();
  }
  await ctx.close();

  /* control: same page, motion allowed */
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p2 = await ctx2.newPage();
  await p2.addInitScript(COUNTER_WATCH);
  await p2.goto(BASE + '/', { waitUntil: 'load' });
  await p2.waitForTimeout(2500);
  out.control = await probe(p2);
  console.log(`[control] js-motion=${out.control.jsMotion} runningAnims=${out.control.runningAnimations.length} heroAnim=${out.control.heroLayer.animationName} cueAnim=${out.control.scrollCue.animationName} scrollBehavior=${out.control.scrollBehavior}`);

  /* dropdown open/close timing (MOTION_SPEC §4: open ~0.2s ease-out,
     close fade 0.15s) */
  const item = await p2.$('[data-dropdown]');
  if (item) {
    await item.hover();
    const openSamples = [];
    for (const dt of [0, 60, 120, 210, 400]) {
      await p2.waitForTimeout(dt === 0 ? 20 : 60);
      openSamples.push(await p2.evaluate(() => {
        const d = document.querySelector('.nav-item.is-open .nav-dropdown') || document.querySelector('.nav-dropdown');
        const s = getComputedStyle(d);
        return { opacity: s.opacity, transform: s.transform, visibility: s.visibility };
      }));
    }
    await p2.mouse.move(700, 600);
    const closeSamples = [];
    for (let i = 0; i < 6; i++) {
      await p2.waitForTimeout(50);
      closeSamples.push(await p2.evaluate(() => {
        const d = document.querySelector('.nav-dropdown');
        const s = getComputedStyle(d);
        return { opacity: s.opacity, transform: s.transform, visibility: s.visibility };
      }));
    }
    out.dropdownTiming = {
      declared: await p2.evaluate(() => {
        const d = document.querySelector('.nav-dropdown');
        const s = getComputedStyle(d);
        const open = document.querySelector('[data-dropdown]');
        return { closedState: { property: s.transitionProperty, duration: s.transitionDuration, timing: s.transitionTimingFunction, transform: s.transform } };
      }),
      openSamples, closeSamples
    };
    console.log('dropdown open samples:', JSON.stringify(openSamples.map((s) => s.opacity)));
    console.log('dropdown close samples (50ms apart):', JSON.stringify(closeSamples.map((s) => s.opacity)));
  }
  await ctx2.close();
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'c11_reduced_motion.json'), JSON.stringify(out, null, 2));
  console.log('wrote motion/c11_reduced_motion.json');
})();
