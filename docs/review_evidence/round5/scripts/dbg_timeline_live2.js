#!/usr/bin/env node
'use strict';
/* R5: for each of the 8 live timeline dates, find the medallion image that belongs to it. */
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const DATES = ['1996 г.','14 декабря 2016 г.','ноябрь 2018 г.','10 марта 2021 г.','май 2021 г.','ноябрь 2021 г.','май 2023 г.','21 июня 2023 г.'];
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto('https://zbs.kz/about', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4000);
  await page.evaluate(async () => { for (let y=0;y<12000;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,120));} window.scrollTo(0,0); });
  await page.waitForTimeout(3000);
  const out = await page.evaluate((DATES) => {
    const res = [];
    for (const d of DATES) {
      // find the deepest element whose text is exactly/starts with the date
      const all = Array.from(document.querySelectorAll('*')).filter(e =>
        e.children.length === 0 && (e.textContent||'').trim().startsWith(d));
      if (!all.length) { res.push({ date: d, found: false }); continue; }
      const el = all[0];
      // walk up to a container that holds an <img>
      let p = el, imgs = [];
      for (let i=0;i<7 && p;i++) { p = p.parentElement; if(!p) break; imgs = Array.from(p.querySelectorAll('img')); if (imgs.length) break; }
      res.push({ date: d, found: true,
        imgs: imgs.map(i => { const r=i.getBoundingClientRect(); return {
          src:(i.currentSrc||i.src||'').split('/').slice(-1)[0].slice(0,60),
          screen: Math.round(r.width)+'x'+Math.round(r.height), nat: i.naturalWidth+'x'+i.naturalHeight }; })
      });
    }
    return res;
  }, DATES);
  fs.writeFileSync(path.resolve(__dirname,'..','logs','live_timeline2.json'), JSON.stringify(out,null,2));
  out.forEach(r => { console.log('\n'+r.date, r.found?'':'NOT FOUND');
    (r.imgs||[]).forEach(i => console.log('    ', i.screen, 'nat', i.nat, i.src)); });
  await browser.close();
})();
