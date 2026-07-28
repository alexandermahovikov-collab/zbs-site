#!/usr/bin/env node
'use strict';
/* Round 3 visual audit — capture full-page screenshots of OUR build.
   Uses reduced-motion so every .reveal element is painted (otherwise
   fullPage capture starves the IntersectionObserver and blanks sections). */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const OUT = path.resolve(__dirname, '..', 'shots_ours');
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:8123';

const PAGES = {
  home: '', information: 'information/', servers: 'servers/', storage: 'storage/',
  backup: 'backup/', 'data-protection': 'data-protection/', about: 'about/',
  certificates: 'certificates/', clients: 'clients/', contacts: 'contacts/',
  vacancies: 'vacancies/', policy: 'policy/'
};
const LANGS = { ru: '/', kz: '/kz/', en: '/en/' };
const BPS = { desktop: [1440, 900], tablet: [768, 1024], mobile: [390, 844] };

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const rows = [];
  for (const [bp, [w, h]] of Object.entries(BPS)) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    for (const [lang, prefix] of Object.entries(LANGS)) {
      for (const [name, seg] of Object.entries(PAGES)) {
        const url = BASE + prefix + seg;
        try {
          await page.goto(url, { waitUntil: 'load', timeout: 30000 });
          await page.evaluate(async () => {
            const H = document.body.scrollHeight;
            for (let y = 0; y < H; y += 600) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); }
            window.scrollTo(0, 0);
            await new Promise(r => setTimeout(r, 400));
          });
          await page.waitForTimeout(400);
          const file = path.join(OUT, `${name}_${lang}_${bp}.png`);
          await page.screenshot({ path: file, fullPage: true });
          const dims = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.body.scrollHeight }));
          rows.push({ name, lang, bp, url, ...dims, kb: Math.round(fs.statSync(file).size / 1024) });
          console.log(`${name}_${lang}_${bp}`.padEnd(34), `${dims.w}x${dims.h}`.padEnd(12), rows[rows.length - 1].kb + 'KB');
        } catch (e) {
          console.log(`FAIL ${name}_${lang}_${bp}: ${e.message.slice(0, 80)}`);
          rows.push({ name, lang, bp, url, error: e.message.slice(0, 80) });
        }
      }
    }
    await ctx.close();
  }
  // 404
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(BASE + '/404.html', { waitUntil: 'load' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, '404_ru_desktop.png'), fullPage: true });
  await ctx.close();
  await browser.close();
  fs.writeFileSync(path.resolve(__dirname, '..', 'logs', 'shots_ours.json'), JSON.stringify(rows, null, 2));
  console.log('\ncaptured', rows.filter(r => !r.error).length, 'of', rows.length);
})();
