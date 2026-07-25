#!/usr/bin/env node
'use strict';
/* Review round 1 — file:// protocol verification. Read-only. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const DIST = path.resolve(__dirname, '../../../..', 'dist');
const OUT = path.resolve(__dirname, '..');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const report = [];
  const pages = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else if (e.name.endsWith('.html')) pages.push(p);
    }
  })(DIST);
  pages.sort();

  for (const p of pages) {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const msgs = [], errs = [], failed = [], reqs = [];
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') msgs.push(`[${m.type()}] ${m.text()}`); });
    page.on('pageerror', e => errs.push(String(e)));
    page.on('requestfailed', r => failed.push(`${r.url()} :: ${r.failure() && r.failure().errorText}`));
    page.on('request', r => reqs.push(r.url()));
    await page.goto('file://' + p, { waitUntil: 'load' });
    await page.waitForTimeout(700);
    const probe = await page.evaluate(() => {
      const cs = getComputedStyle(document.body);
      const header = document.querySelector('.site-header, header');
      const styleSheetsLoaded = [...document.styleSheets].filter(s => { try { return s.cssRules.length > 0; } catch (e) { return false; } }).length;
      return {
        bodyFont: cs.fontFamily,
        bodyBg: cs.backgroundColor,
        sheets: document.styleSheets.length,
        sheetsWithRules: styleSheetsLoaded,
        jsRan: !!document.documentElement.dataset.jsReady || !!window.__zbsReady || document.body.classList.contains('js') || !!document.querySelector('.is-visible'),
        headerH: header ? header.getBoundingClientRect().height : 0,
        imgsBroken: [...document.images].filter(i => i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src')),
        fontsLoaded: document.fonts ? document.fonts.status : 'n/a'
      };
    });
    const external = reqs.filter(u => !u.startsWith('file://'));
    report.push({ page: path.relative(DIST, p), consoleIssues: msgs, pageErrors: errs, requestFailed: failed, external, probe });
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'logs', 'file_proto_report.json'), JSON.stringify(report, null, 2));

  // summary
  let bad = 0;
  for (const r of report) {
    const issues = [];
    if (r.consoleIssues.length) issues.push(`console:${r.consoleIssues.length}`);
    if (r.pageErrors.length) issues.push(`pageerror:${r.pageErrors.length}`);
    if (r.requestFailed.length) issues.push(`reqfail:${r.requestFailed.length}`);
    if (r.external.length) issues.push(`external:${r.external.length}`);
    if (r.probe.sheetsWithRules === 0) issues.push('CSS-NOT-APPLIED');
    if (r.probe.imgsBroken.length) issues.push(`brokenimg:${r.probe.imgsBroken.length}`);
    if (issues.length) {
      bad++;
      console.log(`\n### ${r.page}  -> ${issues.join(' ')}`);
      r.consoleIssues.slice(0, 5).forEach(m => console.log('   CON ' + m.slice(0, 300)));
      r.pageErrors.slice(0, 3).forEach(m => console.log('   ERR ' + m.slice(0, 300)));
      r.requestFailed.slice(0, 5).forEach(m => console.log('   REQ ' + m.slice(0, 300)));
      r.external.slice(0, 5).forEach(m => console.log('   EXT ' + m.slice(0, 200)));
      r.probe.imgsBroken.slice(0, 5).forEach(m => console.log('   IMG ' + m));
    }
  }
  console.log(`\n=== ${report.length} pages checked, ${bad} with issues ===`);
  console.log('sample probe (index.html):', JSON.stringify(report.find(r => r.page === 'index.html').probe, null, 2));
})();
