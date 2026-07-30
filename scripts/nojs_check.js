#!/usr/bin/env node
'use strict';
/**
 * JS-OFF render guard (round 9, BLOCKER-IMG2). Companion to
 * selfcheck.js/file_protocol_test.js, which both run with scripting
 * enabled. This script re-opens every page with `javaScriptEnabled:
 * false` (Playwright) and asserts the brief's actual bar: every content
 * <img> has a real, decoded src, no `data-src`/`data-srcset` remnants
 * survive anywhere in the DOM, and the hero wave texture is visible —
 * see scripts/lib/render_check.js's "JS-OFF mode" section for the full
 * why (short version: round 8 proved CSP was never the cause of the
 * reported broken-image bug, but never actually tested the real no-JS
 * case, which — before this round's fix — WAS genuinely broken, in a
 * way the shipped `<noscript>` fallback didn't actually cover).
 *
 * Usage:
 *   node scripts/nojs_check.js [urls...]                       # dist/, file://, Chromium, all default pages
 *   NOJS_ENGINE=webkit node scripts/nojs_check.js [urls...]     # WebKit instead
 *   SELFCHECK_BASE=http://localhost:8123 node scripts/nojs_check.js [urls...]  # http:// instead of file://
 *   DIST_DIR=dist-offline node scripts/nojs_check.js [urls...]  # BLOCKER-IMG3 (round 10):
 *     check the offline artifact (dist-offline/, no CSP meta tag) instead
 *     of dist/ — file:// mode only makes sense for this artifact, but the
 *     flag doesn't forbid http mode, it just wouldn't reflect the real
 *     use case (nobody serves the offline zip over http).
 *
 * Same page-list convention as selfcheck.js: no args = DEFAULT_PAGES;
 * `$(find dist -name index.html -o -name 404.html)` for the full
 * 37-page sweep, with a leading `dist/`/`dist-offline/` stripped
 * automatically.
 */
const path = require('path');
const playwright = require('playwright');
const { scrollFullPageNoJs, checkRenderingNoJs, renderingOkNoJs } = require('./lib/render_check');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_PAGES = [
  'index.html',
  'kz/index.html',
  'en/index.html',
  'information/index.html',
  'certificates/index.html',
  'clients/index.html',
  'vacancies/index.html',
  'contacts/index.html',
  '404.html'
];

(async () => {
  const engineName = (process.env.NOJS_ENGINE || 'chromium').toLowerCase();
  const engine = playwright[engineName];
  if (!engine) {
    console.error(`Unknown NOJS_ENGINE "${engineName}" (expected chromium or webkit)`);
    process.exit(2);
  }
  const HTTP_BASE = process.env.SELFCHECK_BASE || null;
  const DIST_NAME = process.env.DIST_DIR || 'dist';
  const pages = (process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_PAGES)
    .map((p) => p.replace(/^dist(-offline)?\//, ''));

  console.log(`JS-OFF render guard — dist=${DIST_NAME} engine=${engineName} mode=${HTTP_BASE ? 'http (' + HTTP_BASE + ')' : 'file://'} pages=${pages.length}`);

  const browser = await engine.launch();
  let anyFail = false;

  for (const rel of pages) {
    const url = HTTP_BASE ? `${HTTP_BASE.replace(/\/$/, '')}/${rel}` : 'file://' + path.join(ROOT, DIST_NAME, rel);
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();

    try {
      await page.goto(url, { waitUntil: 'load', timeout: 20000 });
      await page.waitForTimeout(300);
    } catch (err) {
      console.log(`FAIL ${rel}: navigation error ${err.message}`);
      anyFail = true;
      await context.close();
      continue;
    }

    await scrollFullPageNoJs(page);

    const result = await checkRenderingNoJs(page);
    const ok = renderingOkNoJs(result);
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${rel}`);
    if (!ok) {
      anyFail = true;
      if (result.noSrcImgs.length) console.log(`     - ${result.noSrcImgs.length} <img> with NO src attribute at all: ${result.noSrcImgs.slice(0, 5).join(' | ')}`);
      if (result.brokenImgs.length) console.log(`     - ${result.brokenImgs.length} <img src> failed to decode (naturalWidth 0): ${result.brokenImgs.slice(0, 5).join(', ')}`);
      if (result.dataSrcRemnants.length) console.log(`     - ${result.dataSrcRemnants.length} data-src/data-srcset remnants in DOM: ${result.dataSrcRemnants.slice(0, 5).join(', ')}`);
      if (result.heroNotVisible) console.log(`     - ${result.heroNotVisible}/${result.heroLayersTotal} .hero-wave-layer with no background-image set`);
    } else {
      console.log(`     all content <img> real+decoded, no data-src remnants, hero texture ok (${result.heroLayersTotal} layer(s) checked)`);
    }

    await context.close();
  }

  await browser.close();
  if (anyFail) {
    console.log('\nJS-OFF RENDER GUARD: FAILURES FOUND');
    process.exit(1);
  } else {
    console.log('\nJS-OFF RENDER GUARD: ALL PASSED');
  }
})();
