#!/usr/bin/env node
'use strict';
/* SECTION C item 1 — entrance parameters in the code vs MOTION_SPEC.
 * Reads the BUILT CSS (inlined <style> in dist/index.html) and the
 * live computed styles of real .reveal / .reveal-stagger / hover
 * elements, so the report quotes what the browser actually resolves,
 * not just what the source file says.
 * Output: motion/c1_entrance.json
 * READ-ONLY with respect to src/ dist/ assets/ scripts/ build.js.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const OUT = path.resolve(__dirname, '..', 'motion');
const BASE = process.env.BASE || 'http://localhost:8137';

function builtCss() {
  const html = fs.readFileSync(path.join(ROOT, 'dist', 'index.html'), 'utf8');
  const blocks = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
  // biggest block is the real bundle (the small one is the <noscript> override)
  return blocks.sort((a, b) => b.length - a.length)[0];
}

function grab(css, needle, len) {
  const i = css.indexOf(needle);
  return i < 0 ? null : css.slice(i, i + len);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const css = builtCss();
  const out = { base: BASE, builtCssExcerpts: {}, computed: {} };

  out.builtCssExcerpts.tokens = grab(css, '--ease-entrance', 120);
  out.builtCssExcerpts.reveal = grab(css, '.js-motion .reveal{', 260);
  out.builtCssExcerpts.revealVisible = grab(css, '.js-motion .reveal.is-visible{', 70);
  out.builtCssExcerpts.stagger = grab(css, '.js-motion .reveal-stagger>*{', 620);
  out.builtCssExcerpts.heroRotate = grab(css, '.hero .hero-wave-layer{', 240);
  out.builtCssExcerpts.heroRotateKeyframes = grab(css, '@keyframes hero-rotate{', 150);
  out.builtCssExcerpts.scrollBlink = grab(css, 'animation:scroll-blink', 120);
  out.builtCssExcerpts.reducedMotion = grab(css, '@media (prefers-reduced-motion:reduce){.js-motion .reveal{', 220);
  out.builtCssExcerpts.btn = grab(css, '.btn{', 420);
  out.builtCssExcerpts.chip = grab(css, '.chip{', 400);
  out.builtCssExcerpts.navDropdown = grab(css, '.nav-dropdown{', 400);
  out.builtCssExcerpts.serviceCardHover = grab(css, '.service-card:hover{', 90);
  out.builtCssExcerpts.cardArrow = grab(css, '.card-arrow{', 300);
  out.builtCssExcerpts.smoothScroll = grab(css, 'scroll-behavior', 60);

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(400);

  out.computed = await page.evaluate(() => {
    const res = {};
    res.htmlClass = document.documentElement.className;
    const cs = getComputedStyle(document.documentElement);
    res.tokens = {
      '--dur-entrance': cs.getPropertyValue('--dur-entrance').trim(),
      '--ease-entrance': cs.getPropertyValue('--ease-entrance').trim(),
      '--dur-hover': cs.getPropertyValue('--dur-hover').trim(),
      '--dur-link': cs.getPropertyValue('--dur-link').trim()
    };
    res.revealCount = document.querySelectorAll('.reveal').length;
    res.staggerContainers = document.querySelectorAll('.reveal-stagger').length;

    // a reveal element that is still hidden (below the fold) so we read
    // the "from" state, not the settled one
    const hidden = [...document.querySelectorAll('.reveal:not(.is-visible)')];
    const el = hidden[hidden.length - 1] || document.querySelector('.reveal');
    if (el) {
      const s = getComputedStyle(el);
      res.revealSample = {
        selector: el.className,
        opacity: s.opacity,
        transform: s.transform,
        transitionProperty: s.transitionProperty,
        transitionDuration: s.transitionDuration,
        transitionTimingFunction: s.transitionTimingFunction,
        willChange: s.willChange,
        isVisible: el.classList.contains('is-visible')
      };
    }
    const sc = document.querySelector('.reveal-stagger');
    if (sc) {
      res.staggerSample = {
        container: sc.className,
        childCount: sc.children.length,
        delays: [...sc.children].map((c) => getComputedStyle(c).transitionDelay),
        durations: [...sc.children].map((c) => getComputedStyle(c).transitionDuration),
        easings: [...sc.children].map((c) => getComputedStyle(c).transitionTimingFunction)
      };
    }
    // all stagger containers, delays only (proves the +0.1s step everywhere)
    res.allStaggerDelays = [...document.querySelectorAll('.reveal-stagger')].map((c) => ({
      cls: c.className,
      delays: [...c.children].map((x) => getComputedStyle(x).transitionDelay)
    }));

    function tr(sel) {
      const e = document.querySelector(sel);
      if (!e) return null;
      const s = getComputedStyle(e);
      return {
        transitionProperty: s.transitionProperty,
        transitionDuration: s.transitionDuration,
        transitionTimingFunction: s.transitionTimingFunction
      };
    }
    res.hover = {
      '.btn.btn-primary': tr('.btn.btn-primary'),
      '.chip': tr('.chip'),
      '.header-cta': tr('.header-cta'),
      '.service-card': tr('.service-card'),
      '.card-arrow': tr('.card-arrow'),
      '.nav-dropdown': tr('.nav-dropdown'),
      '.footer-links a': tr('.footer-links a'),
      '.hero-breadcrumb a': tr('.hero-breadcrumb a')
    };
    res.scrollBehavior = getComputedStyle(document.documentElement).scrollBehavior;
    const cue = document.querySelector('.hero-scroll-cue');
    if (cue) {
      const s = getComputedStyle(cue, '::before');
      res.scrollCue = {
        animationName: s.animationName,
        animationDuration: s.animationDuration,
        animationTimingFunction: s.animationTimingFunction,
        animationIterationCount: s.animationIterationCount
      };
    }
    return res;
  });

  // .btn-outline lives on service pages — measure it there
  await page.goto(BASE + '/information/', { waitUntil: 'load' });
  await page.waitForTimeout(300);
  out.computedBtnOutline = await page.evaluate(() => {
    const e = document.querySelector('.btn-outline');
    if (!e) return null;
    const s = getComputedStyle(e);
    return {
      transitionProperty: s.transitionProperty,
      transitionDuration: s.transitionDuration,
      borderColorRest: s.borderColor
    };
  });

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'c1_entrance.json'), JSON.stringify(out, null, 2));
  console.log('wrote motion/c1_entrance.json');
  console.log(JSON.stringify(out.computed.tokens));
  console.log(JSON.stringify(out.computed.revealSample));
})();
