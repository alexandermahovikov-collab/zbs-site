#!/usr/bin/env node
'use strict';
/* R5: scroll the live carousel right to reveal timeline entries 5-8 and shoot their medallions. */
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('https://zbs.kz/about', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4000);
  await page.evaluate(async () => { for (let y=0;y<12000;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,120));} });
  await page.waitForTimeout(2500);
  const info = await page.evaluate(() => {
    const el = Array.from(document.querySelectorAll('*')).find(e => e.children.length===0 && (e.textContent||'').trim().startsWith('1996 г.'));
    let q = el, track = null;
    for (let i=0;i<12 && q; i++){ q=q.parentElement; if(!q) break;
      const cs = getComputedStyle(q);
      if (cs.transform && cs.transform !== 'none' && q.scrollWidth > 1400) { track = q; break; }
      if (q.scrollWidth > q.clientWidth + 100) { track = q; break; } }
    if (!track) {
      // fallback: the element whose innerText holds all 8 dates and is widest
      const D=['1996 г.','14 декабря 2016','ноябрь 2018','10 марта 2021','май 2021','ноябрь 2021','май 2023','21 июня 2023'];
      let r=el; for(let i=0;i<12&&r;i++){r=r.parentElement; if(r&&D.every(d=>(r.innerText||'').includes(d))){track=r;break;}}
    }
    if (!track) return null;
    track.setAttribute('data-r5t','1');
    // widen: let the flex track lay all children out and make the wrapper show them
    track.style.transform='none';
    let anc = track; for(let i=0;i<4&&anc;i++){ anc.style.overflow='visible'; anc.style.width='auto'; anc=anc.parentElement; }
    return { sw: track.scrollWidth, cw: track.clientWidth, tag: track.tagName, cls: (track.className||'').slice(0,80) };
  });
  console.log('track:', JSON.stringify(info));
  // shoot a wide viewport so the whole track fits
  await page.setViewportSize({ width: 3000, height: 1000 });
  await page.waitForTimeout(1200);
  const el = await page.$('[data-r5t="1"]');
  if (el) {
    const bb = await el.boundingBox();
    console.log('bbox', JSON.stringify(bb));
    await page.evaluate(y => window.scrollTo(0, y), Math.max(0,(bb?.y||0)-50));
    await page.waitForTimeout(900);
    await el.screenshot({ path: path.resolve(__dirname,'..','crops','ORIG_about_timeline_all8.png') }).catch(e=>console.log('shot fail',e.message));
    console.log('shot -> crops/ORIG_about_timeline_all8.png');
  }
  await browser.close();
})();
