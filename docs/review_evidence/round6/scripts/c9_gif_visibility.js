#!/usr/bin/env node
'use strict';
/* Follow-up to c8: six of the eight `img.lazy-gif` elements on the
 * homepage still had no `src` after a full scroll sweep. This locates
 * each one — is it a visible section label, or a copy inside the
 * hidden mobile menu / a closed modal? — and records whether it ever
 * becomes visible to the user without loading.
 * Output: motion/c9_gif_visibility.json
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.resolve(__dirname, '..', 'motion');
const BASE = process.env.BASE || 'http://localhost:8137';

(async () => {
  const browser = await chromium.launch();
  const out = { pages: [] };

  for (const [url, viewport] of [['/', { width: 1440, height: 900 }], ['/', { width: 390, height: 844 }]]) {
    const page = await browser.newPage({ viewport });
    await page.goto(BASE + url, { waitUntil: 'load' });
    await page.evaluate(async () => {
      const step = Math.round(window.innerHeight * 0.6);
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 70));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(1500);

    const rows = await page.evaluate(() => [...document.querySelectorAll('img.lazy-gif')].map((img, i) => {
      const r = img.getBoundingClientRect();
      let hiddenBy = null;
      for (let el = img; el; el = el.parentElement) {
        const s = getComputedStyle(el);
        if (s.display === 'none') { hiddenBy = 'display:none @ ' + (el.tagName + '.' + el.className).slice(0, 50); break; }
        if (s.visibility === 'hidden') { hiddenBy = 'visibility:hidden @ ' + (el.tagName + '.' + el.className).slice(0, 50); break; }
        if (parseFloat(s.opacity) === 0) { hiddenBy = 'opacity:0 @ ' + (el.tagName + '.' + el.className).slice(0, 50); break; }
      }
      const label = (img.parentElement ? img.parentElement.textContent : '').trim().slice(0, 50);
      return {
        i,
        dataSrc: img.getAttribute('data-src'),
        src: img.getAttribute('src'),
        loaded: img.complete && img.naturalWidth > 0,
        rect: { w: Math.round(r.width), h: Math.round(r.height) },
        hiddenBy,
        containerChain: (() => {
          const chain = [];
          for (let el = img.parentElement; el && chain.length < 4; el = el.parentElement) chain.push((el.tagName + '.' + el.className).slice(0, 45));
          return chain;
        })(),
        nearbyText: label
      };
    }));
    out.pages.push({ url, viewport, rows });
    console.log(`--- ${url} @ ${viewport.width}x${viewport.height}`);
    rows.forEach((r) => console.log(`  [${r.i}] ${r.dataSrc || r.src} loaded=${r.loaded} hiddenBy=${r.hiddenBy || 'VISIBLE'} in ${r.containerChain[0]} | "${r.nearbyText}"`));
    await page.close();
  }

  /* Does opening the mobile menu / the modal load them then? */
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(800);
  await page.click('.header-burger');
  await page.waitForTimeout(1200);
  out.afterBurgerOpen = await page.evaluate(() => [...document.querySelectorAll('.mobile-menu img.lazy-gif')].map((img) => ({
    dataSrc: img.getAttribute('data-src'), src: img.getAttribute('src'), loaded: img.complete && img.naturalWidth > 0
  })));
  console.log('after burger open:', JSON.stringify(out.afterBurgerOpen));
  await page.close();

  const page2 = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page2.goto(BASE + '/', { waitUntil: 'load' });
  await page2.waitForTimeout(800);
  await page2.click('[data-modal-target="request-modal"]');
  await page2.waitForTimeout(1200);
  out.afterModalOpen = await page2.evaluate(() => [...document.querySelectorAll('.dialog-overlay img.lazy-gif')].map((img) => ({
    dataSrc: img.getAttribute('data-src'), src: img.getAttribute('src'), loaded: img.complete && img.naturalWidth > 0
  })));
  console.log('after modal open:', JSON.stringify(out.afterModalOpen));
  await page2.close();

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'c9_gif_visibility.json'), JSON.stringify(out, null, 2));
  console.log('wrote motion/c9_gif_visibility.json');
})();
