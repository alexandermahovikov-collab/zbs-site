#!/usr/bin/env node
'use strict';
/** Simulates a real user opening dist/index.html by double-click (file://)
 * and clicking through several internal links, verifying each hop lands
 * on real rendered content — not a blank page / directory listing.
 * This is the literal BUILD_SPEC requirement: "сайт должен открываться
 * двойным кликом по dist/index.html... значит относительные пути везде". */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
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

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => consoleErrors.push(e.message));

  // Hop 1: double-click equivalent — open dist/index.html directly.
  await page.goto('file://' + path.join(ROOT, 'dist', 'index.html'), { waitUntil: 'load' });
  await verifyPageLoaded(page, 'hop1 (index.html direct open)');

  // Hop 2: click a nav link (services dropdown -> Information Security).
  await page.locator('.nav-item[data-dropdown]').first().locator('.nav-link').hover();
  await page.waitForTimeout(200);
  await page.locator('.nav-dropdown a').first().click();
  await page.waitForLoadState('load');
  check('hop2 url ends in information/index.html', page.url().endsWith('/information/index.html'));
  await verifyPageLoaded(page, 'hop2 (information page via nav click)');

  // Hop 3: switch language via the lang switcher.
  await page.locator('.lang-switch a[hreflang="kz"]').click();
  await page.waitForLoadState('load');
  check('hop3 url ends in kz/information/index.html', page.url().endsWith('/kz/information/index.html'));
  await verifyPageLoaded(page, 'hop3 (KZ information page via lang switch)');

  // Hop 4: home link back.
  await page.locator('.header-logo').first().click();
  await page.waitForLoadState('load');
  check('hop4 url ends in kz/index.html', page.url().endsWith('/kz/index.html'));
  await verifyPageLoaded(page, 'hop4 (KZ home via logo click)');

  // Hop 5: footer link (policy).
  await page.locator('.footer-bottom a').first().click();
  await page.waitForLoadState('load');
  check('hop5 url ends in kz/policy/index.html', page.url().endsWith('/kz/policy/index.html'));
  await verifyPageLoaded(page, 'hop5 (KZ policy via footer link)');

  console.log('console errors across all hops:', consoleErrors.length ? consoleErrors : 'none');
  check('zero console errors across the whole click-through', consoleErrors.length === 0);

  await browser.close();
  console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL FILE:// NAVIGATION TESTS PASSED');
  process.exit(failures ? 1 : 0);
})();
