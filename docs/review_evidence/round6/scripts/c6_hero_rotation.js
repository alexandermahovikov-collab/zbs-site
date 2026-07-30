#!/usr/bin/env node
'use strict';
/* SECTION C item 4 — MOTION_SPEC §4a: hero wave texture rotates
 * 0->360deg, linear, seamless, recommended period 90s (range 60-120s),
 * hero/header only (static everywhere else), corners never exposed,
 * disabled under prefers-reduced-motion.
 *
 * Evidence:
 *  1. the CSS animation as the browser resolved it (name/duration/
 *     timing/iterations) via getComputedStyle AND the Web Animations
 *     API (element.getAnimations()[0].effect.getTiming());
 *  2. the live transform matrix sampled at two instants ~12s apart ->
 *     measured angular velocity -> derived period;
 *  3. screenshots of the hero at those two instants (visual diff);
 *  4. a geometric corner-exposure check: for every whole degree of
 *     rotation, are all four hero corners still inside the rotated
 *     painted-background rectangle;
 *  5. the same checks on the NON-hero dark sections, which must NOT
 *     rotate.
 * Output: motion/c6_hero_rotation.json + motion/hero_t0.png /
 *         hero_t1.png / hero_phase_*.png
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.resolve(__dirname, '..', 'motion');
const BASE = process.env.BASE || 'http://localhost:8137';

function angleOf(matrix) {
  const m = matrix.match(/matrix\(([^)]+)\)/);
  if (!m) return null;
  const [a, b] = m[1].split(',').map(Number);
  let deg = Math.atan2(b, a) * 180 / Math.PI;
  if (deg < 0) deg += 360;
  return deg;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const out = { base: BASE };

  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(2500); // .is-loaded (requestIdleCallback) must have fired

  out.cssAnimation = await page.evaluate(() => {
    const el = document.querySelector('.hero .hero-wave-layer');
    if (!el) return { present: false };
    const s = getComputedStyle(el);
    const anims = el.getAnimations().map((a) => ({
      id: a.animationName || (a.effect && a.effect.getKeyframes && 'css-anim'),
      timing: a.effect ? a.effect.getTiming() : null,
      playState: a.playState
    }));
    return {
      present: true,
      isLoaded: el.classList.contains('is-loaded'),
      animationName: s.animationName,
      animationDuration: s.animationDuration,
      animationTimingFunction: s.animationTimingFunction,
      animationIterationCount: s.animationIterationCount,
      animationPlayState: s.animationPlayState,
      willChange: s.willChange,
      transformOrigin: s.transformOrigin,
      opacity: s.opacity,
      backgroundImage: s.backgroundImage.slice(0, 200),
      backgroundSize: s.backgroundSize,
      backgroundRepeat: s.backgroundRepeat,
      webAnimations: anims
    };
  });

  const hero = await page.$('.hero');
  const t0 = Date.now();
  const m0 = await page.evaluate(() => getComputedStyle(document.querySelector('.hero .hero-wave-layer')).transform);
  await hero.screenshot({ path: path.join(OUT, 'hero_t0.png') });

  await page.waitForTimeout(12000);
  const t1 = Date.now();
  const m1 = await page.evaluate(() => getComputedStyle(document.querySelector('.hero .hero-wave-layer')).transform);
  await hero.screenshot({ path: path.join(OUT, 'hero_t1.png') });

  const a0 = angleOf(m0), a1 = angleOf(m1);
  let delta = a1 - a0; if (delta < 0) delta += 360;
  const dtSec = (t1 - t0) / 1000;
  out.rotationMeasurement = {
    t0Matrix: m0, t1Matrix: m1,
    t0AngleDeg: Math.round(a0 * 1000) / 1000,
    t1AngleDeg: Math.round(a1 * 1000) / 1000,
    elapsedSec: Math.round(dtSec * 1000) / 1000,
    deltaDeg: Math.round(delta * 1000) / 1000,
    derivedPeriodSec: Math.round((360 / (delta / dtSec)) * 100) / 100,
    matricesDiffer: m0 !== m1
  };

  // pixel diff between the two hero screenshots (raw byte compare +
  // a cheap per-pixel diff via canvas in the page)
  out.screenshotBytesDiffer = !fs.readFileSync(path.join(OUT, 'hero_t0.png'))
    .equals(fs.readFileSync(path.join(OUT, 'hero_t1.png')));

  /* --- corner exposure: geometry over a full turn ---------------- */
  out.cornerExposure = await page.evaluate(() => {
    const hero = document.querySelector('.hero');
    const layer = document.querySelector('.hero .hero-wave-layer');
    const hr = hero.getBoundingClientRect();
    const s = getComputedStyle(layer);
    // the layer's untransformed box: width/height from computed style,
    // top/left from offset parent geometry (transform excluded)
    const w = parseFloat(s.width), h = parseFloat(s.height);
    const lr = layer.getBoundingClientRect(); // includes the live rotation
    // painted background rect inside the layer (background-position:
    // center, background-size: <w> auto, no-repeat)
    const bgW = parseFloat(s.backgroundSize);
    // native aspect of the asset (1407x1435 source) -> height
    const bgH = bgW * (1435 / 1407);
    // layer centre in viewport coords is rotation-invariant
    const cx = lr.x + lr.width / 2, cy = lr.y + lr.height / 2;
    const corners = [
      [hr.x, hr.y], [hr.x + hr.width, hr.y],
      [hr.x, hr.y + hr.height], [hr.x + hr.width, hr.y + hr.height]
    ];
    let worstDeg = null, worstOutside = 0, anyOutside = false;
    const perDeg = [];
    for (let deg = 0; deg < 360; deg++) {
      const r = -deg * Math.PI / 180; // inverse-rotate the corners
      let outside = 0;
      corners.forEach(([x, y]) => {
        const dx = x - cx, dy = y - cy;
        const lx = dx * Math.cos(r) - dy * Math.sin(r);
        const ly = dx * Math.sin(r) + dy * Math.cos(r);
        if (Math.abs(lx) > bgW / 2 || Math.abs(ly) > bgH / 2) outside++;
      });
      if (outside > worstOutside) { worstOutside = outside; worstDeg = deg; }
      if (outside) anyOutside = true;
      if (deg % 45 === 0) perDeg.push({ deg, cornersOutsideTexture: outside });
    }
    return {
      heroRect: { x: hr.x, y: hr.y, w: hr.width, h: hr.height },
      layerBox: { w, h },
      backgroundSizePx: bgW, backgroundHeightPx: Math.round(bgH),
      layerCentreViewport: { cx: Math.round(cx), cy: Math.round(cy) },
      anyCornerLeavesTexture: anyOutside,
      worstAngleDeg: worstDeg, worstCornersOutside: worstOutside,
      sample: perDeg
    };
  });

  /* --- phase screenshots by seeking the animation ---------------- */
  const phases = [0, 45, 90, 180];
  for (const deg of phases) {
    await page.evaluate((d) => {
      const el = document.querySelector('.hero .hero-wave-layer');
      const a = el.getAnimations()[0];
      a.pause();
      a.currentTime = (d / 360) * 90000;
    }, deg);
    await page.waitForTimeout(250);
    await hero.screenshot({ path: path.join(OUT, `hero_phase_${deg}.png`) });
  }
  await page.evaluate(() => document.querySelector('.hero .hero-wave-layer').getAnimations()[0].play());

  /* --- non-hero dark sections must be static -------------------- */
  out.nonHeroTextures = await page.evaluate(() => {
    return [...document.querySelectorAll('.hero-wave-layer')].map((el) => {
      const s = getComputedStyle(el);
      return {
        inHero: !!el.closest('.hero'),
        parent: (el.parentElement.tagName + '.' + el.parentElement.className).slice(0, 70),
        animationName: s.animationName,
        animationDuration: s.animationDuration,
        transform: s.transform,
        opacity: s.opacity
      };
    });
  });

  /* --- inner-page hero (breadcrumb hero) also rotates? ---------- */
  await page.goto(BASE + '/information/', { waitUntil: 'load' });
  await page.waitForTimeout(2200);
  out.innerHero = await page.evaluate(() => {
    return [...document.querySelectorAll('.hero-wave-layer')].map((el) => {
      const s = getComputedStyle(el);
      return {
        inHero: !!el.closest('.hero'),
        parent: (el.parentElement.tagName + '.' + el.parentElement.className).slice(0, 70),
        animationName: s.animationName,
        animationDuration: s.animationDuration,
        opacity: s.opacity
      };
    });
  });

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'c6_hero_rotation.json'), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out.cssAnimation, null, 1));
  console.log(JSON.stringify(out.rotationMeasurement, null, 1));
  console.log('corner exposure:', JSON.stringify(out.cornerExposure.anyCornerLeavesTexture), out.cornerExposure.worstAngleDeg, out.cornerExposure.worstCornersOutside);
  console.log('wrote motion/c6_hero_rotation.json');
})();
