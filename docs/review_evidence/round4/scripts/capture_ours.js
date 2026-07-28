#!/usr/bin/env node
'use strict';
/* Round 4 verification — FULL re-shoot of OUR build.
   Motion is left ON (no reducedMotion) — we scroll the whole page slowly so the
   IntersectionObserver actually fires and .reveal elements get .is-visible,
   then scroll back to top and wait for transitions to settle before capture.
   This is closer to what a human sees than round 3's reducedMotion shortcut. */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const OUT = path.resolve(__dirname, '..', 'shots_ours');
const LOGS = path.resolve(__dirname, '..', 'logs');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(LOGS, { recursive: true });
const BASE = 'http://localhost:8123';

const PAGES = {
  home: '', information: 'information/', servers: 'servers/', storage: 'storage/',
  backup: 'backup/', 'data-protection': 'data-protection/', about: 'about/',
  certificates: 'certificates/', clients: 'clients/', contacts: 'contacts/',
  vacancies: 'vacancies/', policy: 'policy/'
};
const ALL = Object.keys(PAGES);
// RU: everything. KZ/EN: a sample of 3 page types each (per mandate).
const SAMPLE = ['home', 'about', 'clients'];
const LANGS = { ru: { prefix: '/', pages: ALL }, kz: { prefix: '/kz/', pages: SAMPLE }, en: { prefix: '/en/', pages: SAMPLE } };
const BPS = { desktop: [1440, 900], tablet: [768, 1024], mobile: [390, 844] };

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const rows = [];
  const consoleIssues = [];
  for (const [bp, [w, h]] of Object.entries(BPS)) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') consoleIssues.push({ bp, url: page.url(), type: m.type(), text: m.text().slice(0, 200) }); });
    page.on('requestfailed', r => consoleIssues.push({ bp, url: page.url(), type: 'requestfailed', text: r.url().slice(0, 200) }));
    for (const [lang, cfg] of Object.entries(LANGS)) {
      for (const name of cfg.pages) {
        const url = BASE + cfg.prefix + PAGES[name];
        try {
          await page.goto(url, { waitUntil: 'load', timeout: 30000 });
          await page.waitForTimeout(500);
          await page.evaluate(async () => {
            const step = Math.round(window.innerHeight * 0.6);
            let y = 0;
            for (let i = 0; i < 200; i++) {
              const H = document.documentElement.scrollHeight;
              if (y > H) break;
              window.scrollTo(0, y);
              await new Promise(r => setTimeout(r, 150));
              y += step;
            }
            window.scrollTo(0, document.documentElement.scrollHeight);
            await new Promise(r => setTimeout(r, 500));
            window.scrollTo(0, 0);
            await new Promise(r => setTimeout(r, 700));
          });
          await page.waitForTimeout(700);
          const file = path.join(OUT, `${name}_${lang}_${bp}.png`);
          await page.screenshot({ path: file, fullPage: true });
          const m = await page.evaluate(() => {
            const hidden = Array.from(document.querySelectorAll('.reveal')).filter(e => !e.classList.contains('is-visible')).length;
            const broken = Array.from(document.images).filter(i => i.complete && i.naturalWidth === 0).map(i => i.currentSrc || i.src);
            return {
              w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight,
              iw: window.innerWidth, revealHidden: hidden, brokenImgs: broken.length, brokenList: broken.slice(0, 5)
            };
          });
          rows.push({ name, lang, bp, url, ...m, kb: Math.round(fs.statSync(file).size / 1024) });
          console.log(`${name}_${lang}_${bp}`.padEnd(32), `${m.w}x${m.h}`.padEnd(12),
            (m.w > m.iw ? 'HSCROLL! ' : '') + (m.revealHidden ? `revealHidden=${m.revealHidden} ` : '') + (m.brokenImgs ? `BROKENIMG=${m.brokenImgs}` : ''));
        } catch (e) {
          console.log(`FAIL ${name}_${lang}_${bp}: ${e.message.slice(0, 90)}`);
          rows.push({ name, lang, bp, url, error: e.message.slice(0, 90) });
        }
      }
    }
    await ctx.close();
  }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(BASE + '/404.html', { waitUntil: 'load' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, '404_ru_desktop.png'), fullPage: true });
  await ctx.close();
  await browser.close();
  fs.writeFileSync(path.join(LOGS, 'shots_ours.json'), JSON.stringify(rows, null, 2));
  fs.writeFileSync(path.join(LOGS, 'console_issues.json'), JSON.stringify(consoleIssues, null, 2));
  console.log('\ncaptured', rows.filter(r => !r.error).length, 'of', rows.length, '| console/network issues:', consoleIssues.length);
})();
