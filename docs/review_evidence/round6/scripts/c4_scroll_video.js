#!/usr/bin/env node
'use strict';
/* SECTION C item 2 — "Playwright: запись видео скролла каждой страницы
 * — блоки появляются, ничего не «мигает» и не прыгает".
 *
 * Two layers of evidence:
 *  1. VIDEO: real wheel-driven scroll top->bottom, recorded to webm
 *     (motion/video/<page>.webm) for the pages listed in VIDEO_PAGES.
 *  2. NUMBERS for every page: layout-shift entries observed during the
 *     scroll (jump/jank), rAF frame deltas (dropped frames), the count
 *     of `.reveal` elements still hidden at the bottom (content that
 *     never appeared), and transitionrun counts per element (a >1 count
 *     per property = the animation replayed = "мигает").
 * Output: motion/c4_scroll.json (+ motion/video/*.webm)
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.resolve(__dirname, '..', 'motion');
const VIDEO_DIR = path.join(OUT, 'video');
const BASE = process.env.BASE || 'http://localhost:8137';

const PAGES = [
  '/', '/information/', '/servers/', '/storage/', '/backup/', '/data-protection/',
  '/about/', '/certificates/', '/clients/', '/vacancies/', '/contacts/', '/policy/',
  '/kz/', '/en/', '/kz/about/', '/en/information/'
];
const VIDEO_PAGES = ['/', '/about/', '/information/'];

const INSTRUMENT = `
window.__m = { shifts: [], frames: [], transitions: {}, longTasks: [] };
new PerformanceObserver((l) => {
  l.getEntries().forEach((e) => {
    if (e.hadRecentInput) return;
    window.__m.shifts.push({
      value: e.value, startTime: Math.round(e.startTime),
      sources: (e.sources || []).map((s) => ({
        node: s.node ? (s.node.nodeName + '.' + (s.node.className || '')).slice(0, 90) : null,
        prev: s.previousRect ? [s.previousRect.x, s.previousRect.y, s.previousRect.width, s.previousRect.height] : null,
        curr: s.currentRect ? [s.currentRect.x, s.currentRect.y, s.currentRect.width, s.currentRect.height] : null
      }))
    });
  });
}).observe({ type: 'layout-shift', buffered: true });
try {
  new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__m.longTasks.push({ start: Math.round(e.startTime), dur: Math.round(e.duration) })))
    .observe({ type: 'longtask', buffered: true });
} catch (e) {}
document.addEventListener('transitionrun', (e) => {
  if (!(e.target instanceof Element)) return;
  const key = (e.target.tagName + '.' + (e.target.className || '')).slice(0, 70) + ' :: ' + e.propertyName;
  window.__m.transitions[key] = (window.__m.transitions[key] || 0) + 1;
}, true);
(function frameLoop() {
  let last = performance.now();
  function tick(now) {
    window.__m.frames.push(Math.round((now - last) * 10) / 10);
    last = now;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
`;

async function run(browser, url, withVideo) {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: withVideo ? { dir: VIDEO_DIR, size: { width: 1440, height: 900 } } : undefined
  });
  const page = await ctx.newPage();
  await page.addInitScript(INSTRUMENT);
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleErrors.push(m.type() + ': ' + m.text()); });
  await page.goto(BASE + url, { waitUntil: 'load' });
  await page.waitForTimeout(1200); // let hero texture + first reveals settle

  const height = await page.evaluate(() => document.body.scrollHeight);
  // realistic wheel scroll: 100px steps, ~60ms apart (~1.7s per viewport)
  let y = 0;
  while (y < height) {
    await page.mouse.wheel(0, 100);
    y += 100;
    await page.waitForTimeout(55);
  }
  await page.waitForTimeout(1600); // let the last entrance finish on screen

  const m = await page.evaluate(() => {
    const frames = window.__m.frames.slice(5);
    const sorted = [...frames].sort((a, b) => a - b);
    const stuck = [...document.querySelectorAll('.reveal:not(.is-visible)')].map((e) => (e.tagName + '.' + e.className).slice(0, 80));
    const partiallyHidden = [...document.querySelectorAll('.reveal')]
      .filter((e) => parseFloat(getComputedStyle(e).opacity) < 0.999)
      .map((e) => ({ el: (e.tagName + '.' + e.className).slice(0, 80), opacity: getComputedStyle(e).opacity }));
    const replays = Object.entries(window.__m.transitions).filter(([, n]) => n > 1);
    return {
      scrollHeight: document.body.scrollHeight,
      finalScrollY: Math.round(window.scrollY),
      revealTotal: document.querySelectorAll('.reveal').length,
      revealVisible: document.querySelectorAll('.reveal.is-visible').length,
      stuckHidden: stuck,
      partiallyHidden,
      cls: Math.round(window.__m.shifts.reduce((a, s) => a + s.value, 0) * 10000) / 10000,
      shiftEntries: window.__m.shifts,
      longTasks: window.__m.longTasks,
      frameStats: {
        n: frames.length,
        median: sorted[Math.floor(sorted.length / 2)],
        p95: sorted[Math.floor(sorted.length * 0.95)],
        max: sorted[sorted.length - 1],
        over50ms: frames.filter((f) => f > 50).length,
        over100ms: frames.filter((f) => f > 100).length
      },
      transitionReplays: replays,
      transitionRunTotal: Object.values(window.__m.transitions).reduce((a, b) => a + b, 0)
    };
  });
  m.url = url;
  m.consoleMessages = consoleErrors;
  let video = null;
  if (withVideo) video = await page.video().path();
  await ctx.close();
  if (video) {
    const target = path.join(VIDEO_DIR, 'scroll' + (url === '/' ? '_home' : url.replace(/\//g, '_').replace(/_$/, '')) + '.webm');
    fs.renameSync(video, target);
    m.video = path.relative(path.resolve(__dirname, '..', '..', '..', '..'), target);
  }
  return m;
}

(async () => {
  fs.mkdirSync(VIDEO_DIR, { recursive: true });
  const browser = await chromium.launch();
  const results = [];
  for (const p of PAGES) {
    const r = await run(browser, p, VIDEO_PAGES.includes(p));
    results.push(r);
    console.log(`${p.padEnd(22)} CLS=${r.cls} reveal=${r.revealVisible}/${r.revealTotal} stuck=${r.stuckHidden.length} maxFrame=${r.frameStats.max}ms >50ms=${r.frameStats.over50ms} replays=${r.transitionReplays.length} console=${r.consoleMessages.length}${r.video ? ' video=' + path.basename(r.video) : ''}`);
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'c4_scroll.json'), JSON.stringify(results, null, 2));
  console.log('wrote motion/c4_scroll.json');
})();
