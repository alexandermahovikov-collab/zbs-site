#!/usr/bin/env node
'use strict';
/**
 * SAFARI-FIX — the regression test for the bug that killed the site in real
 * Safari, and the axis this project's test suite never covered.
 *
 * The gap it closes: before this file, WebKit was only ever driven over
 * `file://` (file_protocol_test.js, offline_interaction_test.js, nojs_check.js
 * with NOJS_ENGINE=webkit), and `http://` was only ever driven with Chromium
 * in mind (selfcheck.js, interaction_test.js). The failure mode lived exactly
 * in the untested cell — **WebKit x http://** — where CSP
 * `upgrade-insecure-requests` rewrote every subresource to https://localhost,
 * which has no TLS listener, so the script and every image died at once. The
 * whole suite stayed green while the site was totally dead in Safari.
 *
 * This *does* reproduce the original bug: run it against a build that still
 * carries the directive and it fails loudly (see
 * docs/review_evidence/fix_safari/probe_BEFORE_http.txt — 15/16 requests
 * upgraded, 45/45 images broken, site.js never executed). Playwright's WebKit
 * is not Safari.app, but on this specific behaviour it is not softer than it
 * either: it upgrades loopback exactly as WebKit bug 250776 describes.
 *
 * Asserts, per page, in the chosen engine over real http://:
 *   1. zero requests scheme-upgraded http -> https on the page's own host
 *   2. zero failed requests, zero console errors / pageerrors
 *   3. site.js genuinely executed (<html data-zbs-js="ready">)
 *   4. zero broken images after a real, paced scroll
 *   5. the interactive surface responds: dropdown, request modal, count-up
 *      stats, burger, vendor modal, certificate lightbox, language switcher
 *
 * Usage (needs `node scripts/serve.js &` running):
 *   node scripts/safari_http_test.js                 # WebKit (the point of the file)
 *   SAFARI_ENGINE=chromium node scripts/safari_http_test.js
 *   SAFARI_BASE=http://localhost:8123 node scripts/safari_http_test.js
 */
const playwright = require('playwright');
const { scrollFullPage, checkRendering, renderingOk } = require('./lib/render_check');

const BASE = (process.env.SAFARI_BASE || 'http://localhost:8123').replace(/\/$/, '');
const ENGINE_NAME = (process.env.SAFARI_ENGINE || 'webkit').toLowerCase();

let failures = 0;
function check(label, cond, detail) {
  console.log(`${cond ? 'OK  ' : 'FAIL'} ${label}${detail && !cond ? ' :: ' + detail : ''}`);
  if (!cond) failures++;
}

/**
 * Run one section, converting a thrown error into a reported failure instead
 * of aborting the run. This matters specifically for the bug this file
 * guards: when the site is dead, interactions don't return `false`, they
 * *time out* (nothing is clickable because nothing initialised). Without
 * this, the first dead interaction would end the run and hide the remaining
 * evidence — the opposite of what you want from a diagnostic. Verified
 * against a deliberately poisoned build, see
 * docs/review_evidence/fix_safari/gate_proof.txt.
 */
async function section(label, fn) {
  try {
    await fn();
  } catch (e) {
    failures++;
    console.log(`FAIL ${label}: threw — ${String(e.message || e).split('\n')[0]}`);
  }
}

/** Attach the recorders that make the upgrade fingerprint visible. */
function instrument(page, pageUrl) {
  // A dead page fails by timing out, not by returning false — keep that
  // fast so the report is readable rather than a 30s-per-action crawl.
  page.setDefaultTimeout(10000);
  const rec = { upgraded: [], failed: [], consoleErrors: [] };
  const origin = new URL(pageUrl);
  page.on('request', (r) => {
    try {
      const u = new URL(r.url());
      if (origin.protocol === 'http:' && u.protocol === 'https:' && u.hostname === origin.hostname) rec.upgraded.push(r.url());
    } catch (_) { /* non-URL scheme, ignore */ }
  });
  page.on('requestfailed', (r) => {
    const err = ((r.failure() || {}).errorText) || '';
    // An *aborted* request is a cancellation, not a load failure, and it is
    // never a symptom of the bug this file guards (that one shows up as
    // "A TLS error caused the secure connection to fail" plus a scheme
    // upgrade, both still caught below). Chromium reports one abort per
    // language-switch click because main.js's initPrefetch() starts a
    // <link rel=prefetch> for the link under the cursor and the real
    // navigation to that same URL then supersedes it — i.e. this abort is
    // evidence the prefetch feature works, not that anything is broken.
    // Verified: resourceType "other" (the prefetch link), same URL as the
    // navigation that replaced it.
    if (/ERR_ABORTED|NS_BINDING_ABORTED/i.test(err)) return;
    rec.failed.push(`${r.url()} :: ${err}`);
  });
  page.on('console', (m) => { if (m.type() === 'error') rec.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => rec.consoleErrors.push('pageerror: ' + e.message));
  return rec;
}

/** The three assertions that are meaningful on every single page. */
function assertTransportClean(label, rec) {
  check(`${label}: 0 requests scheme-upgraded to https`, rec.upgraded.length === 0, rec.upgraded.slice(0, 3).join(', '));
  check(`${label}: 0 failed requests`, rec.failed.length === 0, rec.failed.slice(0, 3).join(', '));
  check(`${label}: 0 console errors`, rec.consoleErrors.length === 0, rec.consoleErrors.slice(0, 3).join(', '));
}

(async () => {
  const engine = playwright[ENGINE_NAME];
  if (!engine) { console.error(`Unknown SAFARI_ENGINE "${ENGINE_NAME}"`); process.exit(2); }

  const browser = await engine.launch();
  console.log(`SAFARI-FIX http regression test — engine=${ENGINE_NAME} ${browser.version()} base=${BASE}\n`);

  // === 1. Homepage: transport, JS execution, images, dropdown, modal, counters, burger ===
  await section('home', async () => {
    const url = `${BASE}/`;
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const rec = instrument(page, url);
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(400);

    assertTransportClean('home', rec);

    // The single most important assertion in this file: the bundle ran.
    const jsReady = await page.evaluate(() => document.documentElement.getAttribute('data-zbs-js'));
    check('home: site.js executed (html[data-zbs-js="ready"])', jsReady === 'ready', `got ${JSON.stringify(jsReady)}`);

    // Dropdown (hover-capable branch of initHeader).
    const dropdown = page.locator('.nav-item[data-dropdown]').first();
    await dropdown.locator('.nav-link').hover();
    await page.waitForTimeout(250);
    check('home: dropdown opens on hover', await dropdown.evaluate((el) => el.classList.contains('is-open')));

    // Count-up stats — sampled mid-flight and at rest, so a static SSR
    // value that merely happens to match the target cannot pass this.
    const statEl = page.locator('[data-count-to]').first();
    await statEl.scrollIntoViewIfNeeded();
    const target = await statEl.getAttribute('data-count-to');
    const suffix = (await statEl.getAttribute('data-suffix')) || '';
    await page.waitForTimeout(300);
    const midText = (await statEl.textContent()).trim();
    await page.waitForTimeout(1500);
    const endText = (await statEl.textContent()).trim();
    check(`home: count-up animates (mid ${midText} != ${target}${suffix})`, midText !== `${target}${suffix}`);
    check(`home: count-up reaches target (${endText})`, endText === `${target}${suffix}`);

    // Request modal via the header CTA (shared openDialog/focus-trap path).
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    await page.locator('.header-cta').first().click();
    await page.waitForTimeout(300);
    check('home: request modal opens', await page.locator('#request-modal').evaluate((el) => el.classList.contains('is-open')));
    await page.locator('#request-modal [data-modal-close]').first().click();
    await page.waitForTimeout(300);
    check('home: request modal closes', !(await page.locator('#request-modal').evaluate((el) => el.classList.contains('is-open'))));

    // Every image decoded, after a real paced scroll (native loading="lazy"
    // means an unscrolled page legitimately has undecoded images).
    await scrollFullPage(page);
    const render = await checkRendering(page);
    check(`home: all images decoded after scroll (${render.brokenImgs.length} broken, ${render.stuckReveals}/${render.totalReveal} reveals stuck)`,
      renderingOk(render), JSON.stringify({ broken: render.brokenImgs.slice(0, 3), stuckLazy: render.stuckLazy.slice(0, 3) }));

    // Burger, at a phone viewport.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    await page.locator('.header-burger').click();
    await page.waitForTimeout(300);
    check('home: burger opens mobile menu', await page.locator('.mobile-menu').evaluate((el) => el.classList.contains('is-open')));
    await page.locator('.mobile-menu-close').click();
    await page.waitForTimeout(300);
    check('home: burger closes mobile menu', !(await page.locator('.mobile-menu').evaluate((el) => el.classList.contains('is-open'))));
    await page.close();
  });

  // === 2. Vendor modal (information page) ===
  await section('information', async () => {
    const url = `${BASE}/information/`;
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const rec = instrument(page, url);
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(400);
    assertTransportClean('information', rec);
    check('information: site.js executed', (await page.evaluate(() => document.documentElement.getAttribute('data-zbs-js'))) === 'ready');

    const trigger = page.locator('[data-modal-target^="vendor-modal-"]').first();
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    await page.waitForTimeout(350);
    const targetId = await trigger.getAttribute('data-modal-target');
    check('information: vendor modal opens', await page.locator(`#${targetId}`).evaluate((el) => el.classList.contains('is-open')));

    // Close it before the render sweep below. An open dialog sets
    // `body{overflow:hidden}` (the scroll lock), which stops scrollFullPage()
    // from moving the page at all — so the `.reveal` IntersectionObserver
    // never fires for below-the-fold sections and the sweep reports phantom
    // "stuck reveals" that say nothing about rendering. Measured: 2/15 stuck
    // with the modal open, 0/15 with it closed, identical build.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    check('information: vendor modal closes on Escape', !(await page.locator(`#${targetId}`).evaluate((el) => el.classList.contains('is-open'))));

    await scrollFullPage(page);
    const render = await checkRendering(page);
    check(`information: all images decoded (${render.brokenImgs.length} broken)`, renderingOk(render), JSON.stringify(render.brokenImgs.slice(0, 3)));
    await page.close();
  });

  // === 3. Certificate lightbox ===
  await section('certificates', async () => {
    const url = `${BASE}/certificates/`;
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const rec = instrument(page, url);
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(400);
    assertTransportClean('certificates', rec);
    check('certificates: site.js executed', (await page.evaluate(() => document.documentElement.getAttribute('data-zbs-js'))) === 'ready');

    await page.locator('[data-gallery-index="0"]').first().click();
    await page.waitForTimeout(350);
    const lightbox = page.locator('#cert-lightbox');
    check('certificates: lightbox opens', await lightbox.evaluate((el) => el.classList.contains('is-open')));
    const imgSrc = await lightbox.locator('.lightbox-image').getAttribute('src');
    check('certificates: lightbox image src populated', Boolean(imgSrc && imgSrc.length));
    check('certificates: did not navigate away', page.url().replace(/\/$/, '').endsWith('/certificates'));

    // The lightbox image is the one image fetched *after* load, by JS —
    // the exact resource class the upgrade directive also killed.
    const lightboxDecoded = await lightbox.locator('.lightbox-image').evaluate((img) => img.complete && img.naturalWidth > 0);
    check('certificates: lightbox image actually decoded', lightboxDecoded);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    check('certificates: lightbox closes on Escape', !(await lightbox.evaluate((el) => el.classList.contains('is-open'))));

    await scrollFullPage(page);
    const render = await checkRendering(page);
    check(`certificates: all images decoded (${render.brokenImgs.length} broken)`, renderingOk(render), JSON.stringify(render.brokenImgs.slice(0, 3)));
    await page.close();
  });

  // === 4. Language switcher round-trip ===
  await section('lang-switch', async () => {
    const url = `${BASE}/servers/`;
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const rec = instrument(page, url);
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(300);
    // NB: the lang-switch hrefs are `../kz/servers/index.html`, spelled with
    // an explicit `index.html` so they also work under file:// (where there
    // is no server to resolve a bare directory). So the landed URL is
    // `/kz/servers/index.html` over http too — assert on the directory and
    // tolerate either spelling rather than pinning the exact string.
    const landedOn = (u, dir) => u.replace(/index\.html$/, '').replace(/\/$/, '').endsWith(dir);
    await page.locator('.lang-switch a[hreflang="kz"]').click();
    await page.waitForLoadState('load');
    check(`lang switch RU->KZ lands on /kz/servers/ (${page.url()})`, landedOn(page.url(), '/kz/servers'));
    await page.locator('.lang-switch a[hreflang="en"]').click();
    await page.waitForLoadState('load');
    check(`lang switch KZ->EN lands on /en/servers/ (${page.url()})`, landedOn(page.url(), '/en/servers'));
    check('lang switch: site.js executed on the landed page', (await page.evaluate(() => document.documentElement.getAttribute('data-zbs-js'))) === 'ready');
    assertTransportClean('lang-switch journey', rec);
    await page.close();
  });

  // === 5. 404 page (own document shell, own CSP emission path in build.js) ===
  await section('404', async () => {
    const url = `${BASE}/404.html`;
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const rec = instrument(page, url);
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(400);
    assertTransportClean('404', rec);
    check('404: site.js executed', (await page.evaluate(() => document.documentElement.getAttribute('data-zbs-js'))) === 'ready');
    await page.close();
  });

  await browser.close();
  console.log(failures ? `\n${failures} FAILURE(S) — engine=${ENGINE_NAME}` : `\nALL SAFARI HTTP TESTS PASSED — engine=${ENGINE_NAME}`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
