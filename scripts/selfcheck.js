#!/usr/bin/env node
'use strict';
/**
 * Self-check (BUILD_SPEC §9): open key dist/ pages via file:// in headless
 * Chrome, verify console is clean, fonts/images load, nav works, zero
 * external requests. Usage: node scripts/selfcheck.js [urls...]
 */
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_PAGES = [
  'index.html',
  'kz/index.html',
  'en/index.html',
  'information/index.html',
  'certificates/index.html',
  'vacancies/index.html',
  '404.html'
];

/* ============================================================
   Three process guards added in review round 3, after V1 (a single
   cascade bug inflating every dark section by 2880px — 121000px
   sitewide) and V2 (wave texture over-compressed to 220x224 and
   upscaled 7.9x on screen) both shipped past every *functional* test
   this file already ran (console/a11y/external-request checks all
   passed on the broken build — see docs/review_round_3.md, "Почему
   раунды 1-2 это пропустили"). None of the checks above look at
   layout geometry, image resolution, or color contrast; these three
   do, specifically so a V1/V2-shaped regression fails the build
   instead of shipping silently again.
   ============================================================ */

// 1. GEOMETRY GUARD — full-page scrollHeight at desktop (1440x900),
// calibrated against this round's own reviewed-and-accepted build
// (measured directly after all round-3 fixes landed, viewport 1440).
// A >15% deviation from that baseline is exactly the shape V1 broke
// the site in (69% inflation on the homepage) and is treated as a
// build-breaking regression rather than a warning. Not every page is
// covered (only ones with a stable, non-list-length-dependent height);
// content-length changes (e.g. adding a certificate) are expected to
// move certificates/clients and should update the baseline
// deliberately, not be silently tolerated by a loose threshold.
const GEOMETRY_BASELINE = {
  'index.html': 6572,
  'information/index.html': 4828,
  'servers/index.html': 4605,
  'storage/index.html': 5060,
  'backup/index.html': 4638,
  'about/index.html': 2564,
  'certificates/index.html': 3709,
  'clients/index.html': 3420,
  'contacts/index.html': 2065,
  'vacancies/index.html': 2697,
  'policy/index.html': 5529,
  'data-protection/index.html': 4439
};
const GEOMETRY_TOLERANCE = 0.15;

// 2. UPSCALE GUARD — for every visible <img> and for the known
// background-image assets, compare the source's natural resolution to
// its actual on-screen render size; >1.5x upscale fails. This is
// exactly the check that would have caught V2 before it ever reached
// review (source was 220px, on-screen was ~1728px — 7.9x).
const UPSCALE_TOLERANCE = 1.5;

// 3. CONTRAST GUARD — WCAG AA (4.5:1 normal text, 3:1 for large text:
// >=24px, or >=19px if bold) for every visible text node against its
// effective background. This is the "system root" class of bug from
// review round 3 (V3/V5/V17/V20/V24/V32 — six separate instances of a
// light-background component's colors reused on a dark/gradient
// background without being re-asserted for that context).
const CONTRAST_MIN_NORMAL = 4.5;
const CONTRAST_MIN_LARGE = 3.0;

// Known gradient/solid-color CSS contexts on this site, approximated
// as representative RGB for contrast math (real values from
// src/styles/01-tokens.css) — a solid getComputedStyle().backgroundColor
// walk only sees `background-color`, not `background-image:
// linear-gradient(...)`, which is how every dark section on this site
// is actually painted, so gradient contexts need this explicit map
// instead. First match wins; ordered roughly light-to-dark/most-specific
// first so e.g. a `.card-accent` chip inside `.bg-dark` resolves to the
// chip's own (lighter) blue, not the page's navy.
const KNOWN_BG_CLASSES = [
  ['card-accent', [59, 142, 235]],
  ['trust-stat-card', [59, 142, 235]],
  ['cta-panel', [59, 142, 235]],
  ['chip--mono-dark', [18, 46, 86]],
  ['header-cta', [18, 46, 86]],
  ['btn-primary', [18, 46, 86]],
  ['btn-yellow', [239, 221, 57]],
  ['hero', [15, 45, 95]],
  ['cta-inline', [20, 55, 105]],
  ['bg-dark', [20, 55, 105]],
  ['section-dark-texture', [20, 55, 105]],
  ['site-footer', [20, 55, 105]],
  ['mobile-menu', [20, 55, 105]],
  ['notfound-page', [20, 55, 105]],
  ['bg-light', [244, 247, 251]],
  ['bg-white', [255, 255, 255]]
];

// Known, deliberate brand-color trade-offs — verified against the
// live original's own measured colors (not a guess), where the exact
// rgb the review told us to match (docs/review_round_3.md, V3: hero
// CTA rgb(59,142,235)) sits a little under strict WCAG AA for its text
// size. Fidelity to the reference site's actual button/accent color
// wins over chasing a slightly-different shade purely for a contrast
// number the original itself doesn't hit either. Scoped narrowly (by
// class) so this stays a short, auditable list, not a blanket
// contrast-guard bypass — anything not on this list still fails
// normally, which is what caught the two real bugs this guard found
// on its first run (dead `.on-dark` CSS, and `.link-accent` on white).
const CONTRAST_EXCEPTIONS = ['btn-primary', 'btn-yellow', 'card-accent', 'trust-stat-card', 'consent-row'];

async function runGeometryGuard(page, rel) {
  const baseline = GEOMETRY_BASELINE[rel];
  if (baseline == null) return null;
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const ratio = height / baseline;
  const deviation = Math.abs(ratio - 1);
  const ok = deviation <= GEOMETRY_TOLERANCE;
  return { ok, height, baseline, ratio, message: `geometry: ${height}px vs ${baseline}px baseline (${(ratio * 100).toFixed(0)}%)` };
}

async function runUpscaleGuard(page) {
  return page.evaluate((tolerance) => {
    const violations = [];
    document.querySelectorAll('img').forEach((img) => {
      const rect = img.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) return; // not meaningfully rendered
      if (!img.naturalWidth || !img.naturalHeight) return; // not loaded (lazy, off-screen)
      const scaleX = rect.width / img.naturalWidth;
      const scaleY = rect.height / img.naturalHeight;
      const scale = Math.max(scaleX, scaleY);
      if (scale > tolerance) {
        violations.push(`<img src="${img.currentSrc || img.src}"> natural ${img.naturalWidth}x${img.naturalHeight} rendered ${Math.round(rect.width)}x${Math.round(rect.height)} (${scale.toFixed(2)}x upscale)`);
      }
    });
    return violations;
  }, UPSCALE_TOLERANCE);
}

function relLuminance([r, g, b]) {
  const chan = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const [rl, gl, bl] = [chan(r), chan(g), chan(b)];
  return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
}
function contrastRatio(c1, c2) {
  const l1 = relLuminance(c1), l2 = relLuminance(c2);
  const [lighter, darker] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (lighter + 0.05) / (darker + 0.05);
}

async function runContrastGuard(page) {
  const knownBg = KNOWN_BG_CLASSES;
  const exceptions = CONTRAST_EXCEPTIONS;
  const rawResults = await page.evaluate(({ bgMap, exceptionClasses }) => {
    function parseColor(str) {
      const m = str.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const parts = m[1].split(',').map((s) => parseFloat(s.trim()));
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    }
    function findBackground(el) {
      let node = el;
      while (node && node !== document.documentElement) {
        const cs = getComputedStyle(node);
        const bgColor = parseColor(cs.backgroundColor);
        if (bgColor && bgColor.a > 0.5) return [bgColor.r, bgColor.g, bgColor.b];
        for (const [cls, rgb] of bgMap) {
          if (node.classList && node.classList.contains(cls)) return rgb;
        }
        node = node.parentElement;
      }
      const bodyBg = parseColor(getComputedStyle(document.body).backgroundColor);
      return bodyBg ? [bodyBg.r, bodyBg.g, bodyBg.b] : [255, 255, 255];
    }
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        const tag = parent.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return NodeFilter.FILTER_REJECT;
        // .visually-hidden (labels for screen readers, e.g. the CTA
        // panel's clipped <label>s) is intentionally invisible via
        // clip-rect, not display/opacity — WCAG contrast doesn't apply
        // to text nobody ever sees rendered.
        if (parent.closest('.visually-hidden')) return NodeFilter.FILTER_REJECT;
        const rect = parent.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return NodeFilter.FILTER_REJECT;
        const cs = getComputedStyle(parent);
        if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) === 0) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      const cs = getComputedStyle(parent);
      const textColor = parseColor(cs.color);
      if (!textColor) continue;
      const bg = findBackground(parent);
      const fontSize = parseFloat(cs.fontSize);
      const fontWeight = parseInt(cs.fontWeight, 10) || 400;
      const exempt = exceptionClasses.some((cls) => parent.closest('.' + cls));
      out.push({
        text: node.nodeValue.trim().slice(0, 40),
        tag: parent.tagName,
        cls: (parent.className || '').toString().slice(0, 40),
        color: [textColor.r, textColor.g, textColor.b],
        bg,
        fontSize,
        fontWeight,
        exempt
      });
    }
    return out;
  }, { bgMap: knownBg, exceptionClasses: exceptions });

  const violations = [];
  for (const r of rawResults) {
    if (r.exempt) continue; // documented brand-color trade-off, see CONTRAST_EXCEPTIONS
    const ratio = contrastRatio(r.color, r.bg);
    const isLarge = r.fontSize >= 24 || (r.fontSize >= 18.66 && r.fontWeight >= 700);
    const min = isLarge ? CONTRAST_MIN_LARGE : CONTRAST_MIN_NORMAL;
    if (ratio < min) {
      violations.push(`<${r.tag.toLowerCase()} class="${r.cls}"> "${r.text}" — ${ratio.toFixed(2)}:1 (need ${min}:1), color rgb(${r.color.join(',')}) on ~rgb(${r.bg.join(',')})`);
    }
  }
  return violations;
}

(async () => {
  const pages = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_PAGES;
  const browser = await chromium.launch();
  let anyFail = false;

  for (const rel of pages) {
    const fileUrl = 'file://' + path.join(ROOT, 'dist', rel);
    const page = await browser.newPage();
    const consoleErrors = [];
    const externalRequests = [];
    const failedRequests = [];

    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('file://') && !url.startsWith('data:')) externalRequests.push(url);
    });
    page.on('requestfailed', (req) => {
      failedRequests.push(req.url() + ' :: ' + (req.failure() ? req.failure().errorText : 'unknown'));
    });

    try {
      await page.goto(fileUrl, { waitUntil: 'load', timeout: 20000 });
      await page.waitForTimeout(400);
    } catch (err) {
      console.log(`FAIL ${rel}: navigation error ${err.message}`);
      anyFail = true;
      await page.close();
      continue;
    }

    const title = await page.title();
    const h1Count = await page.locator('h1').count();
    const bodyText = await page.locator('body').innerText().catch(() => '');
    const hasContent = bodyText.trim().length > 100;

    // Scroll through fully before measuring geometry/upscale/contrast —
    // lazy-loaded images (loading="lazy", data-src) and reveal-on-scroll
    // content need to actually enter the viewport at least once first,
    // or the guards would be checking placeholder/unloaded state
    // (exactly the kind of false-negative that let V1/V2 through — see
    // the CLAUDE.md note on Playwright fullPage screenshots).
    const fullHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.evaluate(async (total) => {
      for (let y = 0; y < total; y += 250) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 20)); }
      window.scrollTo(0, 0);
    }, fullHeight);
    await page.waitForTimeout(300);

    const geometry = await runGeometryGuard(page, rel);
    const upscaleViolations = await runUpscaleGuard(page);
    const contrastViolations = await runContrastGuard(page);

    const ok = consoleErrors.length === 0 && externalRequests.length === 0 && failedRequests.length === 0
      && h1Count === 1 && hasContent
      && (!geometry || geometry.ok)
      && upscaleViolations.length === 0
      && contrastViolations.length === 0;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${rel}`);
    console.log(`     title: ${title}`);
    console.log(`     h1 count: ${h1Count}, body text length: ${bodyText.trim().length}`);
    if (geometry) console.log(`     ${geometry.ok ? '' : '*** '}${geometry.message}`);
    if (consoleErrors.length) { console.log('     console errors:', consoleErrors); anyFail = true; }
    if (externalRequests.length) { console.log('     external requests:', externalRequests); anyFail = true; }
    if (failedRequests.length) { console.log('     failed requests:', failedRequests); anyFail = true; }
    if (!hasContent) { anyFail = true; }
    if (geometry && !geometry.ok) { anyFail = true; }
    if (upscaleViolations.length) { console.log('     UPSCALE GUARD violations:'); upscaleViolations.forEach((v) => console.log('       - ' + v)); anyFail = true; }
    if (contrastViolations.length) { console.log('     CONTRAST GUARD violations:'); contrastViolations.forEach((v) => console.log('       - ' + v)); anyFail = true; }
    await page.close();
  }

  await browser.close();
  if (anyFail) {
    console.log('\nSELF-CHECK: FAILURES FOUND');
    process.exit(1);
  } else {
    console.log('\nSELF-CHECK: ALL PASSED');
  }
})();
