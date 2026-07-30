#!/usr/bin/env node
'use strict';
/* SECTION C items 2 + 5 — replay-once + count-up counters.
 *
 * MOTION_SPEC §"Требования" p.4: "Анимации срабатывают один раз,
 * повторного проигрыша при обратном скролле нет".
 * MOTION_SPEC §2: counters run once on first viewport entry, ~1.5s,
 * ease-out, landing exactly on the target.
 *
 * Method: instrument transitionrun/transitionend per UNIQUE element
 * (a Map keyed by the element itself, with a per-element serial number,
 * so 5 sibling cards with identical class lists are counted
 * separately), plus a MutationObserver on each [data-count-to] node
 * recording every textContent it ever displays with a timestamp.
 * Then: scroll down -> up -> down again and see whether anything
 * re-fires.
 * Output: motion/c5_replay_counters.json
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.resolve(__dirname, '..', 'motion');
const BASE = process.env.BASE || 'http://localhost:8137';
const PAGES = ['/', '/kz/', '/en/'];

const INSTRUMENT = `
window.__t = { map: new Map(), next: 0, counts: {}, counterFrames: [], counterStart: {} };
function id(el) {
  if (!window.__t.map.has(el)) window.__t.map.set(el, 'e' + (window.__t.next++) + ':' + (el.tagName + '.' + (el.className || '')).slice(0, 60));
  return window.__t.map.get(el);
}
document.addEventListener('transitionrun', (e) => {
  if (!(e.target instanceof Element)) return;
  if (!e.target.classList.contains('reveal')) return;
  const k = id(e.target) + ' :: ' + e.propertyName;
  window.__t.counts[k] = (window.__t.counts[k] || 0) + 1;
}, true);
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-count-to]').forEach((el, i) => {
    const key = 'counter' + i + '(' + el.getAttribute('data-count-to') + el.getAttribute('data-suffix') + ')';
    window.__t.counterStart[key] = { initialText: el.textContent, target: el.getAttribute('data-count-to'), suffix: el.getAttribute('data-suffix') };
    new MutationObserver(() => {
      window.__t.counterFrames.push({ key, t: Math.round(performance.now()), text: el.textContent });
    }).observe(el, { childList: true, characterData: true, subtree: true });
  });
});
`;

async function scrollTo(page, y) {
  await page.evaluate((yy) => window.scrollTo({ top: yy, behavior: 'instant' }), y);
}

async function smoothScroll(page, from, to) {
  const dir = to > from ? 1 : -1;
  let y = from;
  while ((dir > 0 && y < to) || (dir < 0 && y > to)) {
    y += dir * 120;
    await page.evaluate((yy) => window.scrollTo({ top: yy, behavior: 'instant' }), Math.max(0, y));
    await page.waitForTimeout(45);
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const results = [];
  for (const p of PAGES) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(INSTRUMENT);
    await page.goto(BASE + p, { waitUntil: 'load' });
    await page.waitForTimeout(900);
    const h = await page.evaluate(() => document.body.scrollHeight);

    // pass 1: down
    await smoothScroll(page, 0, h);
    await page.waitForTimeout(2000);
    const afterDown = await page.evaluate(() => ({
      counts: { ...window.__t.counts },
      counterFrames: window.__t.counterFrames.slice(),
      finalTexts: [...document.querySelectorAll('[data-count-to]')].map((e) => ({
        text: e.textContent, target: e.getAttribute('data-count-to'), suffix: e.getAttribute('data-suffix'),
        label: (e.parentElement && e.parentElement.textContent || '').replace(e.textContent, '').trim().slice(0, 70)
      }))
    }));

    // pass 2: back up to the top
    await smoothScroll(page, h, 0);
    await page.waitForTimeout(1500);
    // pass 3: down again — this is the re-entry test
    await smoothScroll(page, 0, h);
    await page.waitForTimeout(2000);

    const after3 = await page.evaluate(() => ({
      counts: { ...window.__t.counts },
      counterFrames: window.__t.counterFrames.slice(),
      finalTexts: [...document.querySelectorAll('[data-count-to]')].map((e) => e.textContent),
      revealTotal: document.querySelectorAll('.reveal').length,
      revealVisible: document.querySelectorAll('.reveal.is-visible').length,
      counterStart: window.__t.counterStart
    }));

    const multi = Object.entries(after3.counts).filter(([, n]) => n > 1);
    const frames = after3.counterFrames;
    const byCounter = {};
    frames.forEach((f) => { (byCounter[f.key] = byCounter[f.key] || []).push(f); });
    const counterSummary = Object.entries(byCounter).map(([k, fr]) => ({
      counter: k,
      updates: fr.length,
      firstUpdateT: fr[0].t,
      lastUpdateT: fr[fr.length - 1].t,
      durationMs: fr[fr.length - 1].t - fr[0].t,
      firstValues: fr.slice(0, 4).map((x) => x.text),
      lastValues: fr.slice(-3).map((x) => x.text),
      finalText: fr[fr.length - 1].text,
      monotonic: fr.every((x, i, a) => i === 0 || parseInt(x.text, 10) >= parseInt(a[i - 1].text, 10)),
      updatesAfterFirstRun: fr.filter((x) => x.t > fr[0].t + 3000).length
    }));

    results.push({
      url: p,
      revealTotal: after3.revealTotal,
      revealVisible: after3.revealVisible,
      transitionRunEntries: Object.keys(after3.counts).length,
      transitionRunTotal: Object.values(after3.counts).reduce((a, b) => a + b, 0),
      elementsThatReplayed: multi,
      counterStart: after3.counterStart,
      counterSummary,
      finalTextsAfterDown: afterDown.finalTexts,
      finalTextsAfterReentry: after3.finalTexts
    });
    console.log(`${p} reveal=${after3.revealVisible}/${after3.revealTotal} transitionrun entries=${Object.keys(after3.counts).length} total=${Object.values(after3.counts).reduce((a, b) => a + b, 0)} replayed=${multi.length}`);
    counterSummary.forEach((c) => console.log(`   ${c.counter}: ${c.updates} updates over ${c.durationMs}ms -> "${c.finalText}" monotonic=${c.monotonic} lateUpdates=${c.updatesAfterFirstRun}`));
    await page.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'c5_replay_counters.json'), JSON.stringify(results, null, 2));
  console.log('wrote motion/c5_replay_counters.json');
})();
