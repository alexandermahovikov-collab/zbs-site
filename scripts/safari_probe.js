#!/usr/bin/env node
'use strict';
/**
 * SAFARI-FIX probe — the diagnostic that round 10 said this project could not
 * run ("no way to drive real Safari.app under automation"). It cannot drive
 * Safari.app either, but it CAN drive Playwright's WebKit over **http://**,
 * which is the axis every previous round missed: `selfcheck.js` runs http but
 * only ever with Chromium's defaults in mind, `file_protocol_test.js` /
 * `offline_interaction_test.js` run WebKit but only over `file://`.
 *
 * It reports, per (engine x origin):
 *   - every request URL whose **scheme was upgraded** relative to the page
 *     origin (the `upgrade-insecure-requests` fingerprint: you asked for
 *     http://localhost:8123/x, the engine fetched https://localhost:8123/x),
 *   - failed requests,
 *   - console errors,
 *   - whether site.js actually executed (`<html data-zbs-js="ready">`),
 *   - how many <img> failed to decode (naturalWidth === 0).
 *
 * Usage:
 *   node scripts/safari_probe.js                       # http://localhost:8123
 *   PROBE_BASE=http://localhost:8123 node scripts/safari_probe.js
 *   PROBE_ENGINES=webkit node scripts/safari_probe.js
 *   PROBE_JSON=/path/out.json node scripts/safari_probe.js
 *
 * Exit code is always 0 — this is a *reporter*, not a gate. The gate is
 * scripts/safari_http_test.js.
 */
const fs = require('fs');
const playwright = require('playwright');

const BASE = process.env.PROBE_BASE || 'http://localhost:8123';
const ENGINES = (process.env.PROBE_ENGINES || 'webkit,chromium').split(',').map((s) => s.trim()).filter(Boolean);
const PATHS = (process.env.PROBE_PATHS || '/,/en/about/,/kz/certificates/').split(',');

async function probe(engineName, url) {
  const browser = await playwright[engineName].launch();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();

  const requests = [];
  const failed = [];
  const consoleErrors = [];

  page.on('request', (r) => requests.push(r.url()));
  page.on('requestfailed', (r) => failed.push({ url: r.url(), error: (r.failure() || {}).errorText }));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleErrors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => consoleErrors.push(`[pageerror] ${e.message}`));

  let navError = null;
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 20000 });
  } catch (e) {
    navError = e.message;
  }
  await page.waitForTimeout(1200);

  const pageOrigin = new URL(url);
  // The upgrade fingerprint: a request to the SAME host:port as the page but
  // over https when the page itself was loaded over http.
  const upgraded = requests.filter((u) => {
    try {
      const p = new URL(u);
      return pageOrigin.protocol === 'http:' && p.protocol === 'https:' && p.hostname === pageOrigin.hostname;
    } catch (_) { return false; }
  });

  const dom = await page.evaluate(() => ({
    jsReady: document.documentElement.getAttribute('data-zbs-js'),
    jsMotion: document.documentElement.classList.contains('js-motion'),
    imgTotal: document.querySelectorAll('img').length,
    imgBroken: Array.prototype.filter.call(document.querySelectorAll('img'), function (i) { return !i.complete || i.naturalWidth === 0; }).length,
    hasCspMeta: !!document.querySelector('meta[http-equiv="Content-Security-Policy"]'),
    cspContent: (document.querySelector('meta[http-equiv="Content-Security-Policy"]') || {}).content || null,
    scriptTags: document.querySelectorAll('script[src]').length
  })).catch((e) => ({ evalError: e.message }));

  await browser.close();
  return { engine: engineName, url, navError, upgraded, failed, consoleErrors, dom, requestCount: requests.length };
}

(async () => {
  const results = [];
  for (const engine of ENGINES) {
    for (const p of PATHS) {
      const url = BASE.replace(/\/$/, '') + p;
      const r = await probe(engine, url);
      results.push(r);
      console.log(`\n=== ${engine} :: ${url} ===`);
      console.log(`  requests: ${r.requestCount}   scheme-upgraded (http->https, same host): ${r.upgraded.length}`);
      if (r.upgraded.length) r.upgraded.slice(0, 5).forEach((u) => console.log(`    UPGRADED -> ${u}`));
      console.log(`  failed requests: ${r.failed.length}`);
      r.failed.slice(0, 5).forEach((f) => console.log(`    FAIL ${f.url} :: ${f.error}`));
      console.log(`  console errors/warnings: ${r.consoleErrors.length}`);
      r.consoleErrors.slice(0, 8).forEach((c) => console.log(`    ${c}`));
      if (r.navError) console.log(`  NAV ERROR: ${r.navError}`);
      console.log(`  CSP meta present: ${r.dom.hasCspMeta}`);
      if (r.dom.cspContent) console.log(`    csp: ${r.dom.cspContent}`);
      console.log(`  site.js executed (data-zbs-js): ${r.dom.jsReady === 'ready' ? 'YES' : 'NO (' + r.dom.jsReady + ')'}   js-motion class: ${r.dom.jsMotion}`);
      console.log(`  images: ${r.dom.imgBroken} broken / ${r.dom.imgTotal} total`);
    }
  }
  if (process.env.PROBE_JSON) {
    fs.writeFileSync(process.env.PROBE_JSON, JSON.stringify(results, null, 2));
    console.log(`\nJSON written to ${process.env.PROBE_JSON}`);
  }
})();
