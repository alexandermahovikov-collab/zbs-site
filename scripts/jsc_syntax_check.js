#!/usr/bin/env node
'use strict';
/**
 * SAFARI-FIX — closes the blind spot named in docs/research_safari.md §4:
 * build.js validates the output of its hand-written minifyJs() with Node's
 * `vm.Script`, i.e. with **V8** — the same engine Chrome uses. A bundle that
 * V8 accepts but JavaScriptCore (Safari/WebKit) rejects would sail straight
 * through the build and die only in Safari.
 *
 * This script parses AND executes the shipped bundle inside real
 * JavaScriptCore (Playwright's WebKit) and reports any SyntaxError or
 * runtime throw, for:
 *   - dist/assets/js/site.js         (minified, hosted build)
 *   - dist-offline/assets/js/site.js (minified, offline build)
 *   - src/js/main.js                 (the un-minified source, as control)
 *
 * A difference between the source and the minified output is the fingerprint
 * of a minifier bug; an identical result on all three means the minifier is
 * exonerated on this engine.
 *
 * Exit code 1 if any file fails to parse/execute in JavaScriptCore.
 * Usage: node scripts/jsc_syntax_check.js
 */
const fs = require('fs');
const path = require('path');
const { webkit } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const TARGETS = [
  { label: 'src/js/main.js (unminified control)', file: path.join(ROOT, 'src/js/main.js') },
  { label: 'dist/assets/js/site.js (minified)', file: path.join(ROOT, 'dist/assets/js/site.js') },
  { label: 'dist-offline/assets/js/site.js (minified)', file: path.join(ROOT, 'dist-offline/assets/js/site.js') }
];

(async () => {
  const browser = await webkit.launch();
  const page = await browser.newPage();
  console.log(`JavaScriptCore engine: WebKit ${browser.version()}\n`);

  let failures = 0;
  for (const t of TARGETS) {
    if (!fs.existsSync(t.file)) { console.log(`SKIP (missing): ${t.label}`); continue; }
    const code = fs.readFileSync(t.file, 'utf8');

    // Stage 1 — parse only, inside JSC, without running it. `new Function`
    // hands the text to JavaScriptCore's parser; a SyntaxError here is a
    // pure parse-level disagreement with V8.
    const parse = await page.evaluate((src) => {
      try { new Function(src); return { ok: true }; }
      catch (e) { return { ok: false, name: e.name, message: e.message }; }
    }, code);

    // Stage 2 — actually execute it as a real <script> element (true
    // top-level script semantics, which `new Function` does not reproduce),
    // capturing anything that reaches window.onerror.
    await page.goto('about:blank');
    const errors = [];
    const onErr = (e) => errors.push(`${e.name || 'Error'}: ${e.message}`);
    page.on('pageerror', onErr);
    try {
      await page.addScriptTag({ content: code });
    } catch (e) {
      errors.push(`addScriptTag: ${e.message}`);
    }
    await page.waitForTimeout(200);
    page.off('pageerror', onErr);

    const bytes = Buffer.byteLength(code);
    const ok = parse.ok && errors.length === 0;
    if (!ok) failures++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${t.label}  (${bytes} bytes)`);
    console.log(`      JSC parse: ${parse.ok ? 'clean' : parse.name + ': ' + parse.message}`);
    console.log(`      JSC execute: ${errors.length === 0 ? 'clean (0 errors)' : errors.join(' | ')}`);
  }

  await browser.close();
  console.log(`\n${failures === 0 ? 'OK — JavaScriptCore accepts every bundle.' : failures + ' FAILURE(S) in JavaScriptCore.'}`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
