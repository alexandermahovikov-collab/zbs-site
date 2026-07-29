#!/usr/bin/env node
'use strict';
/* Real painted contrast: for each VISIBLE text element, sample its own box in
   the full-page screenshot, take the modal (most frequent) colour as the real
   background, and compare against the computed text colour. */
const { chromium } = require('playwright');
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');
const TMP = path.join(__dirname, '..', 'logs', '_shot2.png');

const lum = ([r, g, b]) => { const c = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b); };
const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1]; return (hi + 0.05) / (lo + 0.05); };

async function modalBg(buf, meta, rect) {
  const left = Math.max(0, Math.round(rect.x)), top = Math.max(0, Math.round(rect.y));
  const width = Math.min(Math.round(rect.width), meta.width - left), height = Math.min(Math.round(rect.height), meta.height - top);
  if (width < 3 || height < 3) return null;
  const { data, info } = await sharp(buf).extract({ left, top, width, height }).raw().toBuffer({ resolveWithObject: true });
  const counts = new Map();
  for (let i = 0; i < data.length; i += info.channels) {
    const k = (data[i] >> 2) + ',' + (data[i + 1] >> 2) + ',' + (data[i + 2] >> 2);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  let best = null, bn = 0;
  for (const [k, n] of counts) if (n > bn) { bn = n; best = k; }
  return best.split(',').map(v => (+v << 2) + 2);
}

(async () => {
  const br = await chromium.launch({ channel: 'chrome', headless: true });
  const rows = [];
  const CASES = [['/', 1440, 900, 'desktop'], ['/', 768, 1024, 'tablet'], ['/certificates/', 768, 1024, 'tablet'], ['/servers/', 768, 1024, 'tablet'], ['/contacts/', 1440, 900, 'desktop'], ['/about/', 1440, 900, 'desktop']];
  for (const [url, w, h, bp] of CASES) {
    const ctx = await br.newContext({ viewport: { width: w, height: h } });
    const p = await ctx.newPage();
    await p.goto('http://localhost:8123' + url, { waitUntil: 'load' });
    await p.evaluate(async () => { let y = 0; for (let i = 0; i < 150; i++) { if (y > document.documentElement.scrollHeight) break; window.scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); y += 500; } window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 500)); });
    const buf = await p.screenshot({ fullPage: true });
    const meta = await sharp(buf).metadata();
    const targets = await p.evaluate(() => {
      const out = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(n) {
          if (!n.nodeValue || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          const el = n.parentElement; if (!el) return NodeFilter.FILTER_REJECT;
          if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'OPTION'].includes(el.tagName)) return NodeFilter.FILTER_REJECT;
          if (el.closest('.visually-hidden,[hidden],dialog:not([open]),.mobile-menu,.dropdown-panel,.header-dropdown,[aria-hidden="true"]')) return NodeFilter.FILTER_REJECT;
          if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') return NodeFilter.FILTER_REJECT;
          const cs = getComputedStyle(el);
          if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return NodeFilter.FILTER_REJECT;
          const r = el.getBoundingClientRect(); if (r.width < 8 || r.height < 8) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      let n; const seen = new Set();
      while ((n = walker.nextNode())) {
        const el = n.parentElement; if (seen.has(el)) continue; seen.add(el);
        const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
        out.push({ text: n.nodeValue.trim().slice(0, 45), tag: el.tagName, cls: (el.className || '').toString().slice(0, 46), color: cs.color, fs: parseFloat(cs.fontSize), fw: parseInt(cs.fontWeight) || 400, rect: { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height } });
      }
      return out;
    });
    for (const t of targets) {
      const m = (t.color.match(/[\d.]+/g) || []).map(Number);
      const bg = await modalBg(buf, meta, t.rect);
      if (!bg) continue;
      const rr = ratio([m[0], m[1], m[2]], bg);
      const large = t.fs >= 24 || (t.fs >= 18.66 && t.fw >= 700);
      const need = large ? 3 : 4.5;
      if (rr < need) rows.push({ url, bp, ...t, bg, ratio: +rr.toFixed(2), need });
    }
    await ctx.close();
  }
  await br.close();
  fs.writeFileSync(path.join(__dirname, '..', 'logs', 'contrast_real2.json'), JSON.stringify(rows, null, 2));
  rows.forEach(r => console.log(`${r.bp.padEnd(8)}${r.url.padEnd(16)}${String(r.ratio).padStart(5)}:1 (need ${r.need})  <${r.tag.toLowerCase()} class="${r.cls}"> ${r.color} on rgb(${r.bg})  "${r.text}"`));
  console.log('\ntotal below AA:', rows.length);
  try { fs.unlinkSync(TMP); } catch (e) { }
})();
