#!/usr/bin/env node
'use strict';
/* Review round 1 — locate elements causing horizontal overflow. */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const BASE = process.argv[2] || 'http://localhost:8400';
const SHOTS = path.resolve(__dirname, '..', 'screenshots');

const PAGES = ['/', '/information/', '/servers/', '/storage/', '/backup/', '/data-protection/', '/about/', '/certificates/', '/clients/', '/contacts/', '/vacancies/', '/policy/', '/kz/', '/en/', '/404.html'];
const VPS = [{ w: 390, h: 844 }, { w: 768, h: 1024 }, { w: 1440, h: 900 }];

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const out = [];
  for (const vp of VPS) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h } });
    const page = await ctx.newPage();
    for (const p of PAGES) {
      await page.goto(BASE + p, { waitUntil: 'load' });
      // scroll through to trigger reveals/lazy load
      await page.evaluate(async () => {
        const h = document.body.scrollHeight;
        for (let y = 0; y < h; y += 600) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); }
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(500);
      const res = await page.evaluate((vpw) => {
        const de = document.documentElement;
        const overflow = de.scrollWidth - de.clientWidth;
        const offenders = [];
        if (overflow > 0) {
          const all = document.querySelectorAll('*');
          for (const el of all) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) continue;
            if (r.right > de.clientWidth + 1 || r.left < -1) {
              const cs = getComputedStyle(el);
              offenders.push({
                tag: el.tagName.toLowerCase(),
                cls: (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || '').toString().slice(0, 60),
                left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width),
                pos: cs.position, overflowParent: (() => { let a = el.parentElement, chain = []; while (a && chain.length < 4) { chain.push(a.tagName.toLowerCase() + '.' + ((a.className && a.className.baseVal !== undefined ? a.className.baseVal : a.className) || '').toString().split(' ')[0] + '[' + getComputedStyle(a).overflowX + ']'); a = a.parentElement; } return chain.join(' < '); })()
              });
            }
          }
        }
        return { overflow, clientWidth: de.clientWidth, scrollWidth: de.scrollWidth, offenders: offenders.slice(0, 12), offenderCount: offenders.length };
      }, vp.w);
      out.push({ vp: `${vp.w}x${vp.h}`, page: p, ...res });
      if (res.overflow > 0) {
        console.log(`\n### ${p} @${vp.w}: overflow ${res.overflow}px (scrollWidth ${res.scrollWidth} vs client ${res.clientWidth}), ${res.offenderCount} offending boxes`);
        res.offenders.slice(0, 6).forEach(o => console.log(`   <${o.tag} class="${o.cls}"> left=${o.left} right=${o.right} w=${o.w} pos=${o.pos} | parents: ${o.overflowParent}`));
      } else {
        console.log(`ok  ${p} @${vp.w}`);
      }
    }
    // evidence screenshot of the worst case
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForTimeout(400);
    await page.evaluate(() => window.scrollTo(document.documentElement.scrollWidth, 0));
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, `overflow_home_${vp.w}_scrolled_right.png`) });
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.resolve(__dirname, '..', 'logs', 'overflow_probe.json'), JSON.stringify(out, null, 2));
  const bad = out.filter(o => o.overflow > 0);
  console.log(`\n===== ${out.length} page/viewport combos, ${bad.length} with horizontal overflow =====`);
  console.log(bad.map(b => `${b.page} @${b.vp}: +${b.overflow}px`).join('\n'));
})();
