#!/usr/bin/env node
'use strict';
/** Simulates a real user opening dist/index.html by double-click (file://)
 * and clicking through several internal links, verifying each hop lands
 * on real rendered content — not a blank page / directory listing.
 * This is the literal BUILD_SPEC requirement: "сайт должен открываться
 * двойным кликом по dist/index.html... значит относительные пути везде". */
const path = require('path');
const { chromium } = require('playwright');
const { scrollFullPage, checkRendering, renderingOk } = require('./lib/render_check');

const ROOT = path.resolve(__dirname, '..');
// BLOCKER-IMG3 (round 10): DIST_DIR=dist-offline runs this exact
// double-click-and-click-through journey against the CSP-meta-free
// offline artifact instead of dist/ — see build.js and docs/security.md.
const DIST_NAME = process.env.DIST_DIR || 'dist';
let failures = 0;
function check(label, cond) {
  console.log(`${cond ? 'OK  ' : 'FAIL'} ${label}`);
  if (!cond) failures++;
}

async function verifyPageLoaded(page, label) {
  const h1Count = await page.locator('h1').count();
  const bodyLen = (await page.locator('body').innerText().catch(() => '')).trim().length;
  check(`${label}: exactly one h1, body has content`, h1Count === 1 && bodyLen > 50);
}

// RENDER GUARD (round 8, BLOCKER-IMG item 5) — scroll each hop's page
// fully (real user speed, not an instant jump — see
// scripts/lib/render_check.js) and assert every image actually
// rendered and every .reveal became visible. This is the file://-
// specific half of the same check selfcheck.js now runs for every page
// on both protocols; file_protocol_test.js keeps its own copy because
// it's exercising the double-click-and-click-through user journey
// specifically (real navigation between hops), not a batch of isolated
// page loads.
async function verifyRendering(page, label) {
  await scrollFullPage(page);
  const render = await checkRendering(page);
  check(`${label}: all images rendered (naturalWidth>0), no stuck lazy-loads, no empty <picture>, all .reveal visible`, renderingOk(render));
  if (!renderingOk(render)) {
    if (render.brokenImgs.length) console.log('     broken imgs:', render.brokenImgs);
    if (render.stuckLazy.length) console.log('     stuck lazy data-src:', render.stuckLazy);
    if (render.emptyPictures) console.log('     empty <picture> count:', render.emptyPictures);
    if (render.stuckReveals) console.log(`     .reveal stuck: ${render.stuckReveals}/${render.totalReveal}`);
  }
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(e.message));

  console.log(`file:// click-through journey — dist=${DIST_NAME}`);
  // Hop 1: double-click equivalent — open dist/index.html directly.
  await page.goto('file://' + path.join(ROOT, DIST_NAME, 'index.html'), { waitUntil: 'load' });
  await verifyPageLoaded(page, 'hop1 (index.html direct open)');
  await verifyRendering(page, 'hop1');

  // Interactive smoke, still on hop1 (round 8, BLOCKER-IMG item 4/5):
  // burger menu + request modal, the two most basic interactive paths,
  // both gated behind main.js actually having run under file:// with
  // the strict meta CSP in place.
  await page.setViewportSize({ width: 390, height: 844 });
  const burger = page.locator('.header-burger');
  await burger.click();
  await page.waitForTimeout(300);
  check('hop1 interactive: burger opens mobile menu on file://', await page.locator('#mobile-menu').evaluate((el) => el.classList.contains('is-open')));
  await page.locator('.mobile-menu-close').click();
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.locator('.header-cta').click();
  await page.waitForTimeout(300);
  check('hop1 interactive: request modal opens on file://', await page.locator('#request-modal').evaluate((el) => el.classList.contains('is-open')));
  await page.locator('#request-modal [data-modal-close]').first().click();
  await page.waitForTimeout(300);

  // Hop 2: click a nav link (services dropdown -> Information Security).
  await page.locator('.nav-item[data-dropdown]').first().locator('.nav-link').hover();
  await page.waitForTimeout(200);
  await page.locator('.nav-dropdown a').first().click();
  await page.waitForLoadState('load');
  check('hop2 url ends in information/index.html', page.url().endsWith('/information/index.html'));
  await verifyPageLoaded(page, 'hop2 (information page via nav click)');
  await verifyRendering(page, 'hop2');

  // Hop 3: switch language via the lang switcher.
  await page.locator('.lang-switch a[hreflang="kz"]').click();
  await page.waitForLoadState('load');
  check('hop3 url ends in kz/information/index.html', page.url().endsWith('/kz/information/index.html'));
  await verifyPageLoaded(page, 'hop3 (KZ information page via lang switch)');
  await verifyRendering(page, 'hop3');

  // Hop 4: home link back.
  await page.locator('.header-logo').first().click();
  await page.waitForLoadState('load');
  check('hop4 url ends in kz/index.html', page.url().endsWith('/kz/index.html'));
  await verifyPageLoaded(page, 'hop4 (KZ home via logo click)');
  await verifyRendering(page, 'hop4');

  // Hop 5: footer link (policy).
  await page.locator('.footer-bottom a').first().click();
  await page.waitForLoadState('load');
  check('hop5 url ends in kz/policy/index.html', page.url().endsWith('/kz/policy/index.html'));
  await verifyPageLoaded(page, 'hop5 (KZ policy via footer link)');
  await verifyRendering(page, 'hop5');

  console.log('console errors across all hops:', consoleErrors.length ? consoleErrors : 'none');
  check('zero console errors across the whole click-through', consoleErrors.length === 0);

  await browser.close();
  console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL FILE:// NAVIGATION TESTS PASSED');
  process.exit(failures ? 1 : 0);
})();
