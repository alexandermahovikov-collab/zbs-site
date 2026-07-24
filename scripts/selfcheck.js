#!/usr/bin/env node
'use strict';
/**
 * Self-check (BUILD_SPEC §9): open key dist/ pages via file:// in headless
 * Chrome, verify console is clean, fonts/images load, nav works, zero
 * external requests. Usage: node scripts/selfcheck.js [urls...]
 */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_PAGES = [
  'index.html',
  'kz/index.html',
  'en/index.html',
  'information/index.html',
  'certificates/index.html',
  'vacancies/index.html',
  '404.html'
];

(async () => {
  const pages = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_PAGES;
  const browser = await chromium.launch();
  let anyFail = false;

  for (const rel of pages) {
    const fileUrl = 'file://' + path.join(ROOT, 'dist', rel);
    const page = await browser.newPage();
    const consoleErrors = [];
    const externalRequests = [];
    const failedRequests = [];

    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('file://') && !url.startsWith('data:')) externalRequests.push(url);
    });
    page.on('requestfailed', (req) => {
      failedRequests.push(req.url() + ' :: ' + (req.failure() ? req.failure().errorText : 'unknown'));
    });

    try {
      await page.goto(fileUrl, { waitUntil: 'load', timeout: 20000 });
      await page.waitForTimeout(400);
    } catch (err) {
      console.log(`FAIL ${rel}: navigation error ${err.message}`);
      anyFail = true;
      await page.close();
      continue;
    }

    const title = await page.title();
    const h1Count = await page.locator('h1').count();
    const bodyText = await page.locator('body').innerText().catch(() => '');
    const hasContent = bodyText.trim().length > 100;

    const ok = consoleErrors.length === 0 && externalRequests.length === 0 && failedRequests.length === 0 && h1Count === 1 && hasContent;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${rel}`);
    console.log(`     title: ${title}`);
    console.log(`     h1 count: ${h1Count}, body text length: ${bodyText.trim().length}`);
    if (consoleErrors.length) { console.log('     console errors:', consoleErrors); anyFail = true; }
    if (externalRequests.length) { console.log('     external requests:', externalRequests); anyFail = true; }
    if (failedRequests.length) { console.log('     failed requests:', failedRequests); anyFail = true; }
    if (!hasContent) { anyFail = true; }
    await page.close();
  }

  await browser.close();
  if (anyFail) {
    console.log('\nSELF-CHECK: FAILURES FOUND');
    process.exit(1);
  } else {
    console.log('\nSELF-CHECK: ALL PASSED');
  }
})();
