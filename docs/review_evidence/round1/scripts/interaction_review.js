#!/usr/bin/env node
'use strict';
/* Review round 1 — independent interaction / motion / a11y verification.
   Usage: node interaction_review.js [baseUrl]   (default http://localhost:8400) */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.argv[2] || 'http://localhost:8400';
const OUT = path.resolve(__dirname, '..');
const SHOTS = path.join(OUT, 'screenshots');
const results = [];
const rec = (name, pass, detail) => { results.push({ name, pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  ${detail || ''}`); };

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });

  /* ---------- 1. Desktop: dropdown, CTA hover colour, counters ---------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
    await page.goto(BASE + '/', { waitUntil: 'load' });

    // dropdown opens on hover
    const dd = page.locator('[data-dropdown]').first();
    const panelVisibleBefore = await dd.locator('.dropdown-panel, .nav-dropdown, ul').first().isVisible().catch(() => false);
    await dd.hover();
    await page.waitForTimeout(400);
    const isOpen = await dd.evaluate(el => el.classList.contains('is-open'));
    const aria = await dd.locator('.nav-link').first().getAttribute('aria-expanded');
    const panelOpacity = await dd.locator('.dropdown-panel, .nav-dropdown').first().evaluate(el => getComputedStyle(el).opacity).catch(() => 'n/a');
    rec('dropdown opens on hover', isOpen && aria === 'true', `is-open=${isOpen} aria-expanded=${aria} panelOpacity=${panelOpacity} visibleBefore=${panelVisibleBefore}`);
    await page.screenshot({ path: path.join(SHOTS, 'desktop_dropdown_open.png'), clip: { x: 0, y: 0, width: 1440, height: 500 } });

    // dropdown closes on mouseleave
    await page.mouse.move(700, 700);
    await page.waitForTimeout(300);
    const closed = await dd.evaluate(el => !el.classList.contains('is-open'));
    rec('dropdown closes on mouseleave', closed, '');

    // CTA hover -> yellow
    const cta = page.locator('.btn-primary, .header-cta, [data-modal-target="request-modal"]').first();
    const before = await cta.evaluate(el => getComputedStyle(el).backgroundColor);
    await cta.hover();
    await page.waitForTimeout(400);
    const after = await cta.evaluate(el => getComputedStyle(el).backgroundColor);
    const afterColor = await cta.evaluate(el => getComputedStyle(el).color);
    rec('CTA hover turns yellow #EFDD39', after === 'rgb(239, 221, 57)', `before=${before} after=${after} text=${afterColor}`);
    await page.screenshot({ path: path.join(SHOTS, 'desktop_cta_hover.png'), clip: { x: 700, y: 0, width: 740, height: 200 } });

    // counters
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForTimeout(2600);
    const stats = await page.$$eval('[data-count-to]', els => els.map(e => ({ text: e.textContent, to: e.getAttribute('data-count-to'), suffix: e.getAttribute('data-suffix') })));
    const statsOk = stats.length > 0 && stats.every(s => s.text === s.to + (s.suffix || ''));
    rec('counters reach exact target values', statsOk, JSON.stringify(stats));

    // no-JS content check for counters: initial HTML text
    const rawHtml = await (await fetch(BASE + '/')).text();
    const rawStats = [...rawHtml.matchAll(/data-count-to="(\d+)"[^>]*data-suffix="([^"]*)"[^>]*>([^<]*)</g)].map(m => ({ to: m[1], suffix: m[2], initial: m[3] }));
    const nojsOk = rawStats.length > 0 && rawStats.every(s => s.initial === s.to + s.suffix);
    rec('counters show real value without JS (server HTML)', nojsOk, JSON.stringify(rawStats));

    // hero texture rotation: two samples
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    const wave = page.locator('.hero-wave-layer').first();
    const hasWave = await wave.count() > 0;
    let t1 = null, t2 = null, animInfo = null;
    if (hasWave) {
      animInfo = await wave.evaluate(el => { const cs = getComputedStyle(el); return { animationName: cs.animationName, animationDuration: cs.animationDuration, animationTimingFunction: cs.animationTimingFunction, animationIterationCount: cs.animationIterationCount, width: el.getBoundingClientRect().width, height: el.getBoundingClientRect().height }; });
      t1 = await wave.evaluate(el => getComputedStyle(el).transform);
      await page.waitForTimeout(5000);
      t2 = await wave.evaluate(el => getComputedStyle(el).transform);
    }
    rec('hero wave layer exists and rotates', hasWave && t1 !== t2, `anim=${JSON.stringify(animInfo)} t1=${t1} t2=${t2}`);

    // hero corners not exposed during rotation: layer must exceed section diagonal
    if (hasWave) {
      const geo = await page.evaluate(() => {
        const hero = document.querySelector('.hero, .hero-section, section.bg-dark');
        const layer = document.querySelector('.hero-wave-layer');
        const hr = hero.getBoundingClientRect(), lr = layer.getBoundingClientRect();
        return { heroW: hr.width, heroH: hr.height, layerW: lr.width, layerH: lr.height, diag: Math.sqrt(hr.width ** 2 + hr.height ** 2) };
      });
      rec('wave layer covers rotation diagonal', geo.layerW >= geo.diag && geo.layerH >= geo.diag, JSON.stringify(geo));
    }

    // entrance animation params from CSS custom props
    const motion = await page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement);
      const el = document.querySelector('.reveal');
      const ecs = el ? getComputedStyle(el) : null;
      return { durToken: cs.getPropertyValue('--dur-entrance').trim(), easeToken: cs.getPropertyValue('--ease-entrance').trim(), sample: ecs ? { dur: ecs.transitionDuration, tf: ecs.transitionTimingFunction } : null, jsMotion: document.documentElement.classList.contains('js-motion') };
    });
    rec('entrance params = 1s cubic-bezier(0.19,1,0.22,1)', motion.durToken === '1s' && /0\.19,\s*1,\s*0\.22,\s*1/.test(motion.easeToken), JSON.stringify(motion));

    rec('no console errors/warnings on homepage (http)', errs.length === 0, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }

  /* ---------- 2. Modal: open, focus trap, escape, repeated open ---------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    // instrument addEventListener to count keydown handlers on the overlay
    await page.evaluate(() => {
      window.__kd = 0;
      const overlay = document.getElementById('request-modal');
      const orig = overlay.addEventListener.bind(overlay);
      overlay.addEventListener = function (t, f, o) { if (t === 'keydown') window.__kd++; return orig(t, f, o); };
    });
    const trigger = page.locator('[data-modal-target="request-modal"]').first();
    for (let i = 0; i < 4; i++) {
      await trigger.click();
      await page.waitForTimeout(200);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
    }
    const kd = await page.evaluate(() => window.__kd);
    rec('focus-trap listener not duplicated per open', kd <= 1, `keydown listeners added over 4 open/close cycles = ${kd} (each openDialog calls trapFocus which addEventListener's a new handler that is never removed)`);

    await trigger.click();
    await page.waitForTimeout(300);
    const open = await page.locator('#request-modal').evaluate(el => el.classList.contains('is-open'));
    const focusInside = await page.evaluate(() => document.getElementById('request-modal').contains(document.activeElement));
    rec('request modal opens and moves focus inside', open && focusInside, `open=${open} focusInside=${focusInside}`);
    await page.screenshot({ path: path.join(SHOTS, 'desktop_request_modal.png') });

    // tab cycle stays inside
    let outside = 0;
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(() => document.getElementById('request-modal').contains(document.activeElement));
      if (!inside) outside++;
    }
    rec('focus stays trapped in modal over 14 tabs', outside === 0, `escapes=${outside}`);

    // form validation
    await page.locator('#request-modal form button[type="submit"], #request-modal form .btn').first().click();
    await page.waitForTimeout(300);
    const errsShown = await page.$$eval('#request-modal [data-error-for]', els => els.map(e => e.textContent.trim()).filter(Boolean));
    rec('empty submit shows validation errors', errsShown.length >= 2, JSON.stringify(errsShown));
    await page.screenshot({ path: path.join(SHOTS, 'desktop_form_validation.png') });

    // phone mask
    const phone = page.locator('#request-modal [data-field="phone"]').first();
    await phone.click();
    await phone.type('7011234567');
    const phoneVal = await phone.inputValue();
    rec('phone mask formats +7 (XXX) XXX-XX-XX', /^\+7 \(\d{3}\) \d{3}-\d{2}-\d{2}$/.test(phoneVal), phoneVal);

    // success path
    await page.locator('#request-modal [data-field="name"]').first().fill('Тест');
    const consent = page.locator('#request-modal [data-field="consent"]').first();
    await consent.check();
    await page.locator('#request-modal form button[type="submit"], #request-modal form .btn').first().click();
    await page.waitForTimeout(400);
    const success = await page.locator('#request-modal [data-form-success]').first().evaluate(el => ({ vis: el.classList.contains('is-visible'), text: el.textContent.trim().slice(0, 120), displayed: getComputedStyle(el).display }));
    rec('form success stub shown', success.vis, JSON.stringify(success));
    await page.screenshot({ path: path.join(SHOTS, 'desktop_form_success.png') });
    await ctx.close();
  }

  /* ---------- 3. Lightbox ---------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(BASE + '/certificates/', { waitUntil: 'load' });
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(600);
    await page.locator('[data-gallery-index]').first().click();
    await page.waitForTimeout(500);
    const lb = await page.locator('#cert-lightbox').evaluate(el => ({ open: el.classList.contains('is-open'), src: el.querySelector('.lightbox-image').getAttribute('src'), cap: el.querySelector('.lightbox-caption').textContent }));
    rec('certificate lightbox opens with image + caption', lb.open && !!lb.src, JSON.stringify(lb));
    await page.screenshot({ path: path.join(SHOTS, 'desktop_lightbox.png') });
    await page.locator('#cert-lightbox .lightbox-next').first().click();
    await page.waitForTimeout(300);
    const lb2 = await page.locator('#cert-lightbox').evaluate(el => el.querySelector('.lightbox-image').getAttribute('src'));
    rec('lightbox next advances', lb2 !== lb.src, `${lb.src} -> ${lb2}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const closed = await page.locator('#cert-lightbox').evaluate(el => !el.classList.contains('is-open'));
    rec('lightbox closes on Escape', closed, '');

    // clients page letters
    await page.goto(BASE + '/clients/', { waitUntil: 'load' });
    await page.evaluate(() => window.scrollTo(0, 800));
    await page.waitForTimeout(600);
    const trig = page.locator('[data-gallery-index]').first();
    await trig.click();
    await page.waitForTimeout(500);
    const lbc = await page.evaluate(() => { const o = document.querySelector('.lightbox-overlay'); return { id: o.id, open: o.classList.contains('is-open'), src: o.querySelector('.lightbox-image').getAttribute('src') }; });
    rec('clients letters lightbox opens', lbc.open && !!lbc.src, JSON.stringify(lbc));
    await page.screenshot({ path: path.join(SHOTS, 'desktop_letters_lightbox.png') });
    await ctx.close();
  }

  /* ---------- 4. Mobile / burger / zoom / narrow ---------- */
  for (const vp of [{ w: 390, h: 844, n: 'mobile390' }, { w: 320, h: 700, n: 'narrow320' }, { w: 768, h: 1024, n: 'tablet768' }, { w: 1024, h: 800, n: 'lap1024' }, { w: 1280, h: 800, n: 'desk1280' }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h } });
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForTimeout(500);
    const info = await page.evaluate(() => {
      const burger = document.querySelector('.header-burger');
      const nav = document.querySelector('.header-nav, nav.main-nav');
      const logo = document.querySelector('.header-logo, .site-header img');
      const doc = document.documentElement;
      return {
        burgerVisible: burger ? getComputedStyle(burger).display !== 'none' && burger.getBoundingClientRect().width > 0 : false,
        navVisible: nav ? getComputedStyle(nav).display !== 'none' && nav.getBoundingClientRect().width > 0 : false,
        logoVisible: logo ? logo.getBoundingClientRect().width > 0 : false,
        overflowX: doc.scrollWidth > doc.clientWidth ? doc.scrollWidth - doc.clientWidth : 0
      };
    });
    rec(`header @${vp.n}: no horizontal overflow`, info.overflowX === 0, JSON.stringify(info));
    await page.screenshot({ path: path.join(SHOTS, `header_${vp.n}.png`), clip: { x: 0, y: 0, width: vp.w, height: Math.min(240, vp.h) } });
    if (vp.n === 'mobile390') {
      rec('burger present on mobile', info.burgerVisible, JSON.stringify(info));
      const burger = page.locator('.header-burger').first();
      await burger.click();
      await page.waitForTimeout(500);
      const menuOpen = await page.locator('.mobile-menu').evaluate(el => el.classList.contains('is-open'));
      const ariaExp = await burger.getAttribute('aria-expanded');
      rec('mobile menu opens', menuOpen && ariaExp === 'true', `open=${menuOpen} aria=${ariaExp}`);
      const focusInMenu = await page.evaluate(() => document.querySelector('.mobile-menu').contains(document.activeElement));
      rec('mobile menu moves focus into panel', focusInMenu, `activeElement=${await page.evaluate(() => document.activeElement.className || document.activeElement.tagName)}`);
      await page.screenshot({ path: path.join(SHOTS, 'mobile_menu_open.png') });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      const menuClosed = await page.locator('.mobile-menu').evaluate(el => !el.classList.contains('is-open'));
      rec('mobile menu closes on Escape', menuClosed, '');
    }
    await ctx.close();
  }

  /* ---------- 5. Zoom 200% + large font ---------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.evaluate(() => { document.body.style.zoom = '2'; });
    await page.waitForTimeout(600);
    const zoomInfo = await page.evaluate(() => ({ overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth, burger: (() => { const b = document.querySelector('.header-burger'); return b ? getComputedStyle(b).display !== 'none' : false; })() }));
    rec('zoom 200%: no horizontal overflow', zoomInfo.overflowX <= 0, JSON.stringify(zoomInfo));
    await page.screenshot({ path: path.join(SHOTS, 'zoom200.png'), clip: { x: 0, y: 0, width: 1280, height: 400 } });

    // large root font
    await page.evaluate(() => { document.body.style.zoom = ''; document.documentElement.style.fontSize = '24px'; });
    await page.waitForTimeout(600);
    const bigFont = await page.evaluate(() => ({ overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth, burger: (() => { const b = document.querySelector('.header-burger'); return b ? getComputedStyle(b).display !== 'none' : false; })(), nav: (() => { const n = document.querySelector('.header-nav'); return n ? getComputedStyle(n).display !== 'none' : false; })() }));
    rec('root font 24px: header degrades without overflow', bigFont.overflowX <= 0, JSON.stringify(bigFont));
    await page.screenshot({ path: path.join(SHOTS, 'bigfont24.png'), clip: { x: 0, y: 0, width: 1280, height: 400 } });
    await ctx.close();
  }

  /* ---------- 6. reduced motion ---------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForTimeout(800);
    const rm = await page.evaluate(() => {
      const wave = document.querySelector('.hero-wave-layer');
      const rev = document.querySelector('.reveal');
      const cue = document.querySelector('.hero-scroll-cue');
      return {
        jsMotion: document.documentElement.classList.contains('js-motion'),
        revealOpacity: rev ? getComputedStyle(rev).opacity : null,
        waveAnim: wave ? getComputedStyle(wave).animationName : null,
        cueAnim: cue ? getComputedStyle(cue, '::before').animationName : null,
        anyAnimating: [...document.querySelectorAll('*')].filter(e => getComputedStyle(e).animationName !== 'none').map(e => e.className + ':' + getComputedStyle(e).animationName).slice(0, 10)
      };
    });
    rec('prefers-reduced-motion disables animations', rm.revealOpacity === '1' && (rm.waveAnim === 'none' || rm.waveAnim === null) && rm.anyAnimating.length === 0, JSON.stringify(rm));
    // counters under reduced motion
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForTimeout(800);
    const stats = await page.$$eval('[data-count-to]', els => els.map(e => e.textContent));
    rec('counters show final values under reduced motion', stats.every(s => !/^0/.test(s)), JSON.stringify(stats));
    await ctx.close();
  }

  /* ---------- 7. Prefetch over http ---------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const reqs = [];
    page.on('request', r => reqs.push(r.url() + ' [' + r.resourceType() + ']'));
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForTimeout(500);
    const before = reqs.length;
    await page.locator('a[href*="information"]').first().hover();
    await page.waitForTimeout(1200);
    const newReqs = reqs.slice(before);
    rec('prefetch fires on hover (http)', newReqs.some(u => /information/.test(u)), JSON.stringify(newReqs.slice(0, 5)));
    await ctx.close();
  }

  /* ---------- 8. file:// click-through navigation ---------- */
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
    page.on('pageerror', e => errs.push('PAGEERROR ' + e));
    const start = 'file://' + path.resolve(__dirname, '../../../..', 'dist', 'index.html');
    await page.goto(start, { waitUntil: 'load' });
    const hops = [];
    const selectors = ['a[href*="information"]', 'a[href*="about"]', 'a[href*="certificates"]', 'a[href*="clients"]', 'a[href*="contacts"]', 'a[href*="vacancies"]'];
    for (const sel of selectors) {
      const link = page.locator(sel).first();
      if (await link.count() === 0) { hops.push(`${sel}: NOT FOUND`); continue; }
      await link.click({ force: true });
      await page.waitForTimeout(700);
      const u = page.url();
      const h1 = await page.locator('h1').first().textContent().catch(() => '(no h1)');
      const cssOk = await page.evaluate(() => getComputedStyle(document.body).fontFamily.includes('Gill'));
      hops.push(`${sel} -> ${u.split('/dist/')[1]} h1="${(h1 || '').trim().slice(0, 40)}" css=${cssOk}`);
    }
    rec('file:// multi-hop navigation works', hops.every(h => !/NOT FOUND|css=false/.test(h)), hops.join(' || '));
    // language switch on file://
    const kz = page.locator('.lang-switch a[href*="kz"]').first();
    if (await kz.count()) {
      await kz.click({ force: true });
      await page.waitForTimeout(700);
      const lang = await page.evaluate(() => document.documentElement.lang);
      rec('file:// language switch works', lang === 'kk' || lang === 'kz', `url=${page.url().split('/dist/')[1]} lang=${lang}`);
    }
    rec('file:// no console errors during click-through', errs.length === 0, errs.slice(0, 3).join(' | '));
    await ctx.close();
  }

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'logs', 'interaction_review.json'), JSON.stringify(results, null, 2));
  const failed = results.filter(r => !r.pass);
  console.log(`\n===== ${results.length} checks, ${failed.length} FAILED =====`);
  failed.forEach(f => console.log(' FAIL: ' + f.name + ' :: ' + f.detail));
})();
