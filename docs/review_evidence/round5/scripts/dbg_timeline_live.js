#!/usr/bin/env node
'use strict';
/* R5: enumerate the live original's /about timeline medallions from the DOM,
   regardless of whether the drag-carousel exposes them in the viewport. */
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto('https://zbs.kz/about', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4000);
  await page.evaluate(async () => { for (let y=0;y<12000;y+=500){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,120));} });
  await page.waitForTimeout(2500);
  const out = await page.evaluate(() => {
    const txt = document.body.innerText;
    // find every image on the page with its size + nearby text
    const imgs = Array.from(document.querySelectorAll('img')).map(i => {
      const r = i.getBoundingClientRect();
      return { src: (i.currentSrc||i.src||'').slice(-90), w: Math.round(r.width), h: Math.round(r.height),
               nat: i.naturalWidth+'x'+i.naturalHeight, alt: i.alt||'',
               near: (i.closest('div')?.innerText||'').replace(/\s+/g,' ').slice(0,70) };
    });
    // square-ish medallion candidates
    const med = imgs.filter(i => i.w>30 && i.w<120 && Math.abs(i.w-i.h)<12);
    const dates = (txt.match(/(1996|14 декабря 2016|ноябрь 2018|10 марта 2021|май 2021|ноябрь 2021|май 2023|21 июня 2023)[^\n]{0,10}/g)||[]);
    return { totalImgs: imgs.length, medallions: med, datesFound: dates, allImgSample: imgs.slice(0,60) };
  });
  fs.writeFileSync(path.resolve(__dirname,'..','logs','live_timeline.json'), JSON.stringify(out,null,2));
  console.log('dates on live /about page:', JSON.stringify(out.datesFound));
  console.log('medallion-sized images:', out.medallions.length);
  out.medallions.forEach(m => console.log('  ', m.w+'x'+m.h, 'nat', m.nat, '|', m.src, '|', m.near.slice(0,50)));
  await browser.close();
})();
