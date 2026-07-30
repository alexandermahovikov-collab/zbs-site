#!/usr/bin/env node
'use strict';
/**
 * BLOCKER-IMG3 (round 10): interactive-smoke coverage for the offline
 * artifact (dist-offline/), specifically under file:// — the actual
 * "double-click the zip" scenario, on both Chromium and WebKit. Content
 * visibility without JS is nojs_check.js's job (already proven 37/37);
 * this script covers the opposite question the coordinator raised: when
 * JS DOES run, do the JS-dependent interactive pieces (dropdown, vendor
 * modal, lightbox, burger menu, count-up stats, language switcher)
 * actually work under file:// + whichever CSP mode `DIST_DIR` points at?
 * Modals/menus are an accepted "requires JS" trade-off per the brief —
 * this proves that when JS is allowed to run, they're not silently dead.
 *
 * Usage:
 *   node scripts/offline_interaction_test.js                        # dist/, Chromium
 *   DIST_DIR=dist-offline node scripts/offline_interaction_test.js   # dist-offline/, Chromium
 *   DIST_DIR=dist-offline ENGINE=webkit node scripts/offline_interaction_test.js
 */
const path = require('path');
const playwright = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST_NAME = process.env.DIST_DIR || 'dist';
const ENGINE_NAME = (process.env.ENGINE || 'chromium').toLowerCase();
const DIST = path.join(ROOT, DIST_NAME);

let failures = 0;
function check(label, cond) {
  console.log(`${cond ? 'OK  ' : 'FAIL'} ${label}`);
  if (!cond) failures++;
}

(async () => {
  const engine = playwright[ENGINE_NAME];
  if (!engine) { console.error(`Unknown ENGINE "${ENGINE_NAME}"`); process.exit(2); }
  console.log(`Offline interaction smoke — dist=${DIST_NAME} engine=${ENGINE_NAME} file://`);
  const browser = await engine.launch();
  const consoleErrors = [];

  // --- Desktop: dropdown menu + burger (mobile) + count-up stats ---
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
    await page.goto('file://' + path.join(DIST, 'index.html'), { waitUntil: 'load' });
    await page.waitForTimeout(300);

    const dropdown = page.locator('.nav-item[data-dropdown]').first();
    await dropdown.locator('.nav-link').hover();
    await page.waitForTimeout(250);
    check('dropdown opens on hover', await dropdown.evaluate((el) => el.classList.contains('is-open')));

    // Count-up stats: scroll to the stats section, sample mid-animation
    // (should differ from the static SSR target), then sample after the
    // full 1500ms duration (should equal the target) — proves
    // initCounters()'s requestAnimationFrame loop actually ran, not just
    // that the static server-rendered text happens to already match.
    const statEl = page.locator('[data-count-to]').first();
    await statEl.scrollIntoViewIfNeeded();
    const target = await statEl.getAttribute('data-count-to');
    const suffix = (await statEl.getAttribute('data-suffix')) || '';
    await page.waitForTimeout(300);
    const midText = (await statEl.textContent()).trim();
    await page.waitForTimeout(1500);
    const endText = (await statEl.textContent()).trim();
    check(`count-up stat mid-animation differs from final value (${midText} vs ${target}${suffix})`, midText !== `${target}${suffix}`);
    check(`count-up stat reaches its target after full duration (${endText})`, endText === `${target}${suffix}`);

    // Burger (mobile viewport)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.header-burger').click();
    await page.waitForTimeout(300);
    check('burger opens mobile menu', await page.locator('.mobile-menu').evaluate((el) => el.classList.contains('is-open')));
    await page.locator('.mobile-menu-close').click();
    await page.waitForTimeout(300);
    check('burger closes mobile menu', !(await page.locator('.mobile-menu').evaluate((el) => el.classList.contains('is-open'))));
    await page.close();
  }

  // --- Vendor portfolio modal (information page) ---
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
    await page.goto('file://' + path.join(DIST, 'information', 'index.html'), { waitUntil: 'load' });
    await page.waitForTimeout(300);
    const trigger = page.locator('[data-modal-target^="vendor-modal-"]').first();
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    await page.waitForTimeout(300);
    const targetId = await trigger.getAttribute('data-modal-target');
    const vendorModal = page.locator(`#${targetId}`);
    check('vendor modal opens (file://)', await vendorModal.evaluate((el) => el.classList.contains('is-open')));
    await page.close();
  }

  // --- Certificate lightbox ---
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
    await page.goto('file://' + path.join(DIST, 'certificates', 'index.html'), { waitUntil: 'load' });
    await page.waitForTimeout(300);
    const firstThumb = page.locator('[data-gallery-index="0"]').first();
    await firstThumb.click();
    await page.waitForTimeout(300);
    const lightbox = page.locator('#cert-lightbox');
    check('lightbox opens (file://)', await lightbox.evaluate((el) => el.classList.contains('is-open')));
    const imgSrc = await lightbox.locator('.lightbox-image').getAttribute('src');
    check('lightbox image src populated', Boolean(imgSrc && imgSrc.length > 0));
    // Confirms the JS-on path used preventDefault() and stayed on the
    // same page (BLOCKER-IMG2's anchor-based no-JS fallback must not
    // hijack navigation when JS *is* running).
    check('page did not navigate away (still certificates/index.html)', page.url().endsWith('certificates/index.html'));
    await page.close();
  }

  // --- Language switcher round-trip ---
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
    await page.goto('file://' + path.join(DIST, 'servers', 'index.html'), { waitUntil: 'load' });
    await page.waitForTimeout(300);
    await page.locator('.lang-switch a[hreflang="kz"]').click();
    await page.waitForLoadState('load');
    check('lang switch RU->KZ lands on kz/servers/', page.url().endsWith('/kz/servers/index.html'));
    await page.locator('.lang-switch a[hreflang="en"]').click();
    await page.waitForLoadState('load');
    check('lang switch KZ->EN lands on en/servers/', page.url().endsWith('/en/servers/index.html'));
    await page.close();
  }

  console.log('console errors across all checks:', consoleErrors.length ? consoleErrors : 'none');
  check('zero console errors', consoleErrors.length === 0);

  await browser.close();
  console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL OFFLINE INTERACTION TESTS PASSED');
  process.exit(failures ? 1 : 0);
})();
