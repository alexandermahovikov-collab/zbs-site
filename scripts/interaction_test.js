#!/usr/bin/env node
'use strict';
/** Interaction smoke test: dropdown menus, mobile burger, request-form
 * modal + validation + fake-submit success state, vendor portfolio
 * modal, certificate lightbox, language switcher round-trip. */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
// BASE_URL override (round 12): the default port is often already taken by a
// server someone is actively looking at, and this script must never be the
// reason that one gets restarted or bound over. Same override as
// scripts/serve.js's PORT and full_matrix.sh's PORT.
const BASE = (process.env.BASE_URL || 'http://localhost:8123').replace(/\/$/, '');

let failures = 0;
function check(label, cond) {
  console.log(`${cond ? 'OK  ' : 'FAIL'} ${label}`);
  if (!cond) failures++;
}

(async () => {
  const browser = await chromium.launch();

  // --- Desktop: dropdown menu (MOTION_SPEC: opens on hover; the parent
  // link also has a real href and must remain click-navigable for mouse
  // users, so this is a hover test, not a click test) ---
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${BASE}/`, { waitUntil: 'load' });
    const dropdown = page.locator('.nav-item[data-dropdown]').first();
    await dropdown.locator('.nav-link').hover();
    await page.waitForTimeout(250);
    check('desktop dropdown opens on hover', await dropdown.evaluate((el) => el.classList.contains('is-open')));
    const firstItem = dropdown.locator('.nav-dropdown a').first();
    check('dropdown item visible', await firstItem.isVisible());
    await page.mouse.move(700, 400);
    await page.mouse.move(700, 401); // nudge to fire mouseleave on the dropdown
    await page.waitForTimeout(250);
    check('dropdown closes on mouse-away', !(await dropdown.evaluate((el) => el.classList.contains('is-open'))));

    // Parent link must still be a real, working link for mouse users
    // (this was the actual bug: click used to always toggle-closed).
    const href = await dropdown.locator('.nav-link').getAttribute('href');
    await page.goto(new URL(href, `${BASE}/`).toString(), { waitUntil: 'load' });
    check('dropdown parent link navigates correctly', page.url().includes('/information/'));
    await page.close();
  }

  // --- Desktop: request modal open + validation + submit ---
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${BASE}/`, { waitUntil: 'load' });
    await page.locator('.header-cta').click();
    await page.waitForTimeout(300);
    const modal = page.locator('#request-modal');
    check('request modal opens', await modal.evaluate((el) => el.classList.contains('is-open')));

    const form = modal.locator('form[data-request-form]');
    await form.locator('button[type="submit"]').click();
    await page.waitForTimeout(150);
    const nameError = await modal.locator('[data-error-for="name"]').textContent();
    check('empty-name validation error shown', Boolean(nameError && nameError.trim().length > 0));

    await form.locator('[data-field="name"]').fill('Тест Тестов');
    await form.locator('[data-field="phone"]').fill('7051234567');
    const phoneVal = await form.locator('[data-field="phone"]').inputValue();
    check('phone mask formats input', phoneVal.startsWith('+7 ('));
    await form.locator('[data-field="consent"]').check();
    await form.locator('button[type="submit"]').click();
    await page.waitForTimeout(200);
    const successVisible = await modal.locator('[data-form-success]').evaluate((el) => el.classList.contains('is-visible'));
    check('form shows success state after valid submit', successVisible);

    await modal.locator('[data-modal-close]').first().click();
    await page.waitForTimeout(300);
    check('modal closes', !(await modal.evaluate((el) => el.classList.contains('is-open'))));
    await page.close();
  }

  // --- Vendor portfolio modal (information page) ---
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${BASE}/information/`, { waitUntil: 'load' });
    const trigger = page.locator('[data-modal-target^="vendor-modal-"]').first();
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    await page.waitForTimeout(300);
    const targetId = await trigger.getAttribute('data-modal-target');
    const vendorModal = page.locator(`#${targetId}`);
    check('vendor modal opens', await vendorModal.evaluate((el) => el.classList.contains('is-open')));
    const bodyText = await vendorModal.locator('.vendor-modal-body').textContent();
    check('vendor modal has body text', Boolean(bodyText && bodyText.trim().length > 50));
    await page.close();
  }

  // --- Certificate lightbox ---
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${BASE}/certificates/`, { waitUntil: 'load' });
    const firstThumb = page.locator('[data-gallery-index="0"]').first();
    await firstThumb.click();
    await page.waitForTimeout(300);
    const lightbox = page.locator('#cert-lightbox');
    check('lightbox opens', await lightbox.evaluate((el) => el.classList.contains('is-open')));
    const imgSrc = await lightbox.locator('.lightbox-image').getAttribute('src');
    check('lightbox image src populated', Boolean(imgSrc && imgSrc.length > 0));
    await lightbox.locator('.lightbox-next').click();
    await page.waitForTimeout(150);
    const imgSrc2 = await lightbox.locator('.lightbox-image').getAttribute('src');
    check('lightbox next changes image', imgSrc2 !== imgSrc);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    check('lightbox closes on Escape', !(await lightbox.evaluate((el) => el.classList.contains('is-open'))));
    await page.close();
  }

  // --- Mobile burger menu ---
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`${BASE}/`, { waitUntil: 'load' });
    await page.waitForTimeout(200);
    const burger = page.locator('.header-burger');
    check('burger visible on mobile', await burger.isVisible());
    await burger.click();
    await page.waitForTimeout(300);
    const menu = page.locator('#mobile-menu');
    check('mobile menu opens', await menu.evaluate((el) => el.classList.contains('is-open')));
    await page.locator('.mobile-menu-close').click();
    await page.waitForTimeout(300);
    check('mobile menu closes', !(await menu.evaluate((el) => el.classList.contains('is-open'))));
    await page.close();
  }

  // --- Language switcher round-trip (RU -> KZ -> EN, same page each time) ---
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${BASE}/servers/`, { waitUntil: 'load' });
    await page.locator('.lang-switch a[hreflang="kz"]').click();
    await page.waitForLoadState('load');
    check('lang switch RU->KZ lands on /kz/servers/', page.url().endsWith('/kz/servers/index.html'));
    await page.locator('.lang-switch a[hreflang="en"]').click();
    await page.waitForLoadState('load');
    check('lang switch KZ->EN lands on /en/servers/', page.url().endsWith('/en/servers/index.html'));
    await page.close();
  }

  // --- Keyboard navigation: Tab reaches skip link + nav ---
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${BASE}/`, { waitUntil: 'load' });
    await page.keyboard.press('Tab');
    const active = await page.evaluate(() => document.activeElement.className);
    check('first Tab focuses skip-link', active.includes('skip-link'));
    await page.close();
  }

  await browser.close();
  console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL INTERACTION TESTS PASSED');
  process.exit(failures ? 1 : 0);
})();
