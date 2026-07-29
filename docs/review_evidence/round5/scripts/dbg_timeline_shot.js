#!/usr/bin/env node
'use strict';
/* R5: force the live original's /about timeline carousel to reveal all entries, then shoot it. */
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1200 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('https://zbs.kz/about', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4000);
  await page.evaluate(async () => { for (let y=0;y<12000;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,120));} });
  await page.waitForTimeout(2500);
  // locate the element holding "1996 г." and climb to the carousel track
  const box = await page.evaluate(() => {
    const el = Array.from(document.querySelectorAll('*')).find(e => e.children.length===0 && (e.textContent||'').trim().startsWith('1996 г.'));
    if (!el) return null;
    let p = el;
    for (let i=0;i<9;i++){ if(!p.parentElement) break; p = p.parentElement;
      if (p.scrollWidth > p.clientWidth + 50 || (p.style && p.style.transform)) { }
    }
    // find nearest ancestor that contains ALL 8 dates
    const DATES=['1996 г.','14 декабря 2016','ноябрь 2018','10 марта 2021','май 2021','ноябрь 2021','май 2023','21 июня 2023'];
    let q = el, holder = null;
    for (let i=0;i<12 && q;i++){ q=q.parentElement; if(!q) break;
      const t=q.innerText||''; if (DATES.every(d=>t.includes(d))) { holder=q; break; } }
    if (!holder) return null;
    holder.setAttribute('data-r5','1');
    // reveal everything inside: kill clipping + transforms on the track and its children
    holder.querySelectorAll('*').forEach(n => { const cs=getComputedStyle(n);
      if (cs.overflow!=='visible'||cs.overflowX!=='visible') { n.style.overflow='visible'; n.style.overflowX='visible'; }
      if (cs.transform && cs.transform!=='none') n.style.transform='none';
    });
    holder.style.overflow='visible'; holder.style.height='auto';
    const r = holder.getBoundingClientRect();
    return { top: Math.round(r.top+window.scrollY), h: Math.round(r.height), w: Math.round(r.width) };
  });
  console.log('timeline holder box:', JSON.stringify(box));
  if (box) {
    const el = await page.$('[data-r5="1"]');
    await page.evaluate(y => window.scrollTo(0, y-120), box.top);
    await page.waitForTimeout(1500);
    await el.screenshot({ path: path.resolve(__dirname,'..','crops','ORIG_about_timeline_full.png') });
    console.log('shot -> crops/ORIG_about_timeline_full.png');
    // also enumerate images inside the holder, in DOM order, with the date they sit next to
    const map = await page.evaluate(() => {
      const holder = document.querySelector('[data-r5="1"]');
      return Array.from(holder.querySelectorAll('img')).map(i => {
        const r = i.getBoundingClientRect();
        // nearest following text that looks like a date
        let host = i.closest('div'); for(let k=0;k<5 && host && !/\d{4}/.test(host.innerText||'');k++) host = host.parentElement;
        return { src:(i.currentSrc||i.src||'').split('/').pop().slice(0,50), screen:Math.round(r.width)+'x'+Math.round(r.height),
                 nat:i.naturalWidth+'x'+i.naturalHeight, near:(host?.innerText||'').replace(/\s+/g,' ').slice(0,60) };
      });
    });
    map.forEach(m=>console.log(' ', m.screen, 'nat',m.nat, m.src, '||', m.near));
  }
  await browser.close();
})();
