#!/usr/bin/env node
'use strict';
/* Measure REAL contrast of the elements the contrast guard exempts, by
   sampling the actually-painted background pixels from a screenshot
   instead of trusting getComputedStyle(). */
const { chromium } = require('playwright');
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');
const TMP = path.join(__dirname, '..', 'logs', '_shot.png');

const lum = ([r, g, b]) => { const c = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b); };
const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1]; return (hi + 0.05) / (lo + 0.05); };

async function bgAt(shot, rect) {
  // sample a strip just BELOW the text baseline area but inside the element box
  const left = Math.max(0, Math.round(rect.x));
  const top = Math.max(0, Math.round(rect.y + rect.height + 2));
  const { data, info } = await sharp(shot).extract({ left, top: Math.max(0, top), width: Math.max(4, Math.round(Math.min(rect.width, 200))), height: 4 }).raw().toBuffer({ resolveWithObject: true });
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += info.channels) { r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
}

(async () => {
  const br = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  for (const [url, bpName, w, h] of [['/', 'desktop', 1440, 900], ['/certificates/', 'tablet', 768, 1024], ['/', 'tablet', 768, 1024]]) {
    const ctx = await br.newContext({ viewport: { width: w, height: h } });
    const p = await ctx.newPage();
    await p.goto('http://localhost:8123' + url, { waitUntil: 'load' });
    await p.evaluate(async () => { let y = 0; for (let i = 0; i < 120; i++) { if (y > document.documentElement.scrollHeight) break; window.scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); y += 500; } window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 400)); });
    await p.screenshot({ path: TMP, fullPage: true });
    const targets = await p.evaluate(() => {
      const pick = [];
      const add = (sel, label) => document.querySelectorAll(sel).forEach(e => {
        const r = e.getBoundingClientRect();
        if (r.width < 5 || r.height < 5) return;
        pick.push({ label, sel, color: getComputedStyle(e).color, fs: parseFloat(getComputedStyle(e).fontSize), fw: getComputedStyle(e).fontWeight, text: e.textContent.trim().slice(0, 50), rect: { x: r.x + window.scrollX, y: r.y + window.scrollY, width: r.width, height: r.height } });
      });
      add('.consent-row, .consent-row *', 'consent');
      add('.trust-stat-card .stat-label, .trust-stat-card p, .trust-stat-card span', 'stat-label');
      add('.hero-subtitle', 'hero-subtitle');
      add('.breadcrumb a, .breadcrumb span, nav[aria-label] a', 'breadcrumb');
      return pick;
    });
    for (const t of targets) {
      const m = t.color.match(/\d+/g).map(Number);
      const bg = await bgAt(TMP, t.rect);
      const rr = ratio([m[0], m[1], m[2]], bg);
      const large = t.fs >= 24 || (t.fs >= 18.66 && +t.fw >= 700);
      results.push({ url, bpName, ...t, bgSampled: bg, ratio: +rr.toFixed(2), need: large ? 3 : 4.5, pass: rr >= (large ? 3 : 4.5) });
    }
    await ctx.close();
  }
  await br.close();
  fs.writeFileSync(path.join(__dirname, '..', 'logs', 'contrast_real.json'), JSON.stringify(results, null, 2));
  results.filter(r => r.text).forEach(r => console.log(`${r.pass ? 'ok  ' : 'FAIL'} ${r.bpName} ${r.url} [${r.label}] ${r.ratio}:1 need ${r.need} | ${r.color} on rgb(${r.bgSampled}) | "${r.text.slice(0, 40)}"`));
  try { fs.unlinkSync(TMP); } catch (e) { }
})();
