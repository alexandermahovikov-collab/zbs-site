'use strict';
/**
 * UX-FIX ground truth: measure the LIVE ORIGINAL (zbs.kz) instead of ours.
 *
 * This is the companion to scripts/ux_measure.js and the source of every
 * number quoted in the round-12 CSS comments (01-tokens.css `--gutter`,
 * 03-header.css `.header-pill` / the container-query stages, 04-hero.css
 * `.hero-badges`). It exists so those numbers can be re-derived rather
 * than trusted: the original is a Tilda site and can change under us.
 *
 * The original is built from absolutely-positioned Tilda "zero blocks"
 * (`.t396__artboard` / `.t396__elem`), so there is no `.container` to
 * query — geometry has to be read off the rendered boxes. Hence the
 * shape-based heuristics below (a "circle" is a square-ish box with a
 * >=50% border radius, a "divider" is a >60px-tall box <=4px wide).
 *
 * Usage:
 *   node scripts/ux_measure_orig.js                  # default page set
 *   node scripts/ux_measure_orig.js <url> [w1,w2,..]
 *
 * Requires network access to zbs.kz. Never a build gate — a reference
 * probe, run by hand when a proportion needs re-checking.
 */
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_PAGES = [
  'https://zbs.kz/information',
  'https://zbs.kz/products/category/servernoe-oborudovanie',
  'https://zbs.kz/products/category/sistemy-xraneniya-dannyx',
  'https://zbs.kz/copy'
];
const DEFAULT_WIDTHS = [1440, 1680, 1920, 2000, 2560];

const argUrl = process.argv[2];
const argWidths = process.argv[3];
const PAGES = argUrl ? [argUrl] : DEFAULT_PAGES;
const WIDTHS = argWidths ? argWidths.split(',').map(Number) : DEFAULT_WIDTHS;
const OUT = path.join(ROOT, 'docs', 'review_evidence', 'fix_width', 'original');

const PROBE = function () {
  const abs = (el) => {
    const r = el.getBoundingClientRect();
    return { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width),
             t: Math.round(r.top + window.scrollY), h: Math.round(r.height) };
  };
  const visible = (el) => {
    const c = getComputedStyle(el);
    if (c.display === 'none' || c.visibility === 'hidden' || parseFloat(c.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const out = { vw: window.innerWidth, docW: document.documentElement.scrollWidth };

  const h1 = document.querySelector('h1');
  if (h1) {
    const cs = getComputedStyle(h1);
    out.h1 = Object.assign(abs(h1), { fontSize: cs.fontSize, lineHeight: cs.lineHeight,
      text: h1.textContent.trim().slice(0, 36) });
    // THE headline number: the original's side padding as a share of the
    // viewport. Constant 3.75% from 1440 to 3840 — see 01-tokens.css.
    out.sidePadPct = +(100 * out.h1.l / window.innerWidth).toFixed(2);
  }

  const boards = Array.from(document.querySelectorAll('.t396__artboard'));
  // The header pill is the widest element sitting at the very top of the
  // first artboard.
  const hdr = boards[0];
  if (hdr) {
    let pill = null;
    for (const e of hdr.querySelectorAll('.t396__elem')) {
      const r = e.getBoundingClientRect();
      if (r.top >= 0 && r.top < 40 && r.width > 400 && (!pill || r.width > pill.w)) pill = abs(e);
    }
    out.pill = pill;
    if (pill) out.pillWidthPct = +(100 * pill.w / window.innerWidth).toFixed(2);
    out.hdrElems = Array.from(hdr.querySelectorAll('.t396__elem')).filter(visible).map((e) => {
      const a = abs(e);
      const img = e.querySelector('img');
      return { ...a, img: img ? (img.getAttribute('src') || '').split('/').pop().slice(0, 26) : '',
               txt: (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24) };
    }).sort((a, b) => a.l - b.l);
  }
  // Tilda does not `display:none` the burger on desktop — it parks the
  // element far above the viewport (measured top ~ -780px at 2000px
  // wide). So a plain width/height visibility test reports it as shown
  // at every width; the on-screen test is what actually distinguishes
  // the collapsed header. This is how the ≤1199px threshold in
  // 03-header.css was bisected (absent at 1200, present at 1199).
  const burgers = Array.from(document.querySelectorAll('img'))
    .filter((i) => (i.getAttribute('src') || '').includes('burger') && visible(i) &&
                   i.getBoundingClientRect().top > -50).map(abs);
  out.burgerVisible = burgers.length > 0;
  out.burgers = burgers;

  // hero artboard = the one holding the h1
  const hero = h1 ? h1.closest('.t396__artboard') : boards[1];
  if (hero) {
    const els = Array.from(hero.querySelectorAll('.t396__elem')).filter(visible);
    out.circles = els.filter((e) => {
      const a = abs(e);
      const inner = e.firstElementChild ? getComputedStyle(e.firstElementChild) : getComputedStyle(e);
      const br = parseFloat(inner.borderRadius) || 0;
      return Math.abs(a.w - a.h) <= 3 && a.w > 25 && a.w < 140 && br >= a.w * 0.3;
    }).map((e) => {
      const inner = e.firstElementChild;
      const ic = inner ? getComputedStyle(inner) : getComputedStyle(e);
      return Object.assign(abs(e), { bg: ic.backgroundColor, border: ic.border, shadow: ic.boxShadow });
    }).sort((a, b) => a.l - b.l);
    if (out.circles.length > 1) {
      // pitch/diameter < 1 means the circles overlap; the original is 0.853
      out.circlePitch = out.circles[1].l - out.circles[0].l;
      out.circleOverlapRatio = +(1 - out.circlePitch / out.circles[0].w).toFixed(3);
    }
    out.dividers = els.filter((e) => { const a = abs(e); return a.w <= 4 && a.h > 60; }).map(abs);
    out.heroRightText = els.filter((e) => {
      const a = abs(e);
      return a.l > window.innerWidth * 0.5 && a.w > 200 && (e.textContent || '').trim().length > 60;
    }).map((e) => Object.assign(abs(e), {
      txt: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 44) }));
  }
  return out;
};

(async () => {
  const { chromium } = require(path.join(ROOT, 'node_modules', 'playwright'));
  const browser = await chromium.launch();
  fs.mkdirSync(OUT, { recursive: true });
  const report = { when: new Date().toISOString(), pages: {} };
  const lines = ['# live original (zbs.kz) — UX-FIX reference measurements', ''];

  for (const url of PAGES) {
    report.pages[url] = {};
    lines.push('## ' + url);
    for (const w of WIDTHS) {
      const page = await browser.newPage({ viewport: { width: w, height: 1000 }, deviceScaleFactor: 1 });
      await page.goto(url, { waitUntil: 'networkidle', timeout: 120000 }).catch(() => {});
      await page.waitForTimeout(2200);
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 700) {
          window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 50));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(600);
      const m = await page.evaluate(PROBE);
      report.pages[url][w] = m;
      lines.push(`  vw=${String(w).padStart(4)} h1L=${m.h1 ? String(m.h1.l).padStart(4) : '   -'}` +
        ` (${m.sidePadPct}%) h1fs=${m.h1 ? m.h1.fontSize : '-'}` +
        ` pill=${m.pill ? m.pill.l + '..' + m.pill.r + ' (' + m.pillWidthPct + '%)' : '-'}` +
        ` burger=${m.burgerVisible}` +
        ` circles=${(m.circles || []).length}${m.circlePitch ? ' pitch=' + m.circlePitch + ' overlap=' + m.circleOverlapRatio : ''}` +
        (m.circles && m.circles.length ? ` circleL=${m.circles[0].l} circleT=${m.circles[0].t}` : '') +
        (m.heroRightText && m.heroRightText.length ? ` introL=${m.heroRightText[0].l} introT=${m.heroRightText[0].t}` : ''));
      await page.close();
    }
    lines.push('');
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'original_measurements.json'), JSON.stringify(report, null, 1));
  fs.writeFileSync(path.join(OUT, 'original_measurements.txt'), lines.join('\n') + '\n');
  console.log(lines.join('\n'));
  console.log('wrote ' + path.relative(ROOT, OUT));
})();
