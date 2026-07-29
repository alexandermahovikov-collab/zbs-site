#!/usr/bin/env node
'use strict';
/* Round 4 — re-shoot the LIVE original https://zbs.kz for fresh pairs. */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const OUT_DIR = path.join(__dirname, '..', 'shots_orig');
const BASE = 'https://zbs.kz';
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
];
const PAGES = [
  { path: '/', name: 'home_ru' },
  { path: '/information', name: 'information_ru' },
  { path: '/products/category/servernoe-oborudovanie', name: 'servers_ru' },
  { path: '/products/category/sistemy-xraneniya-dannyx', name: 'storage_ru' },
  { path: '/copy', name: 'backup_ru' },
  { path: '/about', name: 'about_ru' },
  { path: '/certificates', name: 'certificates_ru' },
  { path: '/clients', name: 'clients_ru' },
  { path: '/contacts', name: 'contacts_ru' },
  { path: '/vacancies', name: 'vacancies_ru' },
  { path: '/policy', name: 'policy_ru' },
  { path: '/kz', name: 'home_kz' },
  { path: '/aboutus/kz', name: 'about_kz' },
  { path: '/clients/kz', name: 'clients_kz' },
];

async function autoScroll(page) {
  await page.evaluate(async () => {
    let y = 0;
    for (let i = 0; i < 300; i++) {
      const H = document.body.scrollHeight;
      if (y > H) break;
      window.scrollTo(0, y);
      await new Promise(r => setTimeout(r, 200));
      y += 600;
    }
  });
}

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  for (const pd of PAGES) {
    for (const vp of VIEWPORTS) {
      const file = path.join(OUT_DIR, `${pd.name}_${vp.name}.png`);
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      try {
        const resp = await page.goto(BASE + pd.path, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForTimeout(3500);
        await autoScroll(page);
        await page.waitForTimeout(600);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(1200);
        const buf = await page.screenshot({ fullPage: true });
        fs.writeFileSync(file, buf);
        const d = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight }));
        results.push({ name: pd.name, bp: vp.name, status: resp && resp.status(), ...d, kb: Math.round(buf.length / 1024) });
        console.log(`[ok] ${pd.name}_${vp.name} ${d.w}x${d.h} ${Math.round(buf.length / 1024)}KB`);
      } catch (e) {
        results.push({ name: pd.name, bp: vp.name, error: e.message.slice(0, 90) });
        console.log(`[FAIL] ${pd.name}_${vp.name} ${e.message.slice(0, 90)}`);
      } finally { await ctx.close(); }
    }
  }
  await browser.close();
  fs.mkdirSync(path.join(__dirname, '..', 'logs'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '..', 'logs', 'shots_orig.json'), JSON.stringify(results, null, 2));
  console.log('\ndone', results.filter(r => !r.error).length, '/', results.length);
})();
