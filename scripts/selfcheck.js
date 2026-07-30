#!/usr/bin/env node
'use strict';
/**
 * Self-check (BUILD_SPEC §9): open key dist/ pages via file:// in headless
 * Chrome, verify console is clean, fonts/images load, nav works, zero
 * external requests. Usage: node scripts/selfcheck.js [urls...]
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { scrollFullPage, checkRendering, checkInteractiveSmoke, renderingOk } = require('./lib/render_check');

const ROOT = path.resolve(__dirname, '..');
// BLOCKER-IMG3 (round 10): DIST_DIR=dist-offline runs every guard below
// against the CSP-meta-free offline artifact instead of dist/ — file://
// mode only (http mode doesn't reflect how the offline artifact is
// actually used). See build.js and docs/security.md.
const DIST_NAME = process.env.DIST_DIR || 'dist';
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

// 1. GEOMETRY GUARD — full-page scrollHeight, calibrated against this
// round's own reviewed-and-accepted build. A >15% deviation from that
// baseline is exactly the shape V1 broke the site in (69% inflation on
// the homepage) and is treated as a build-breaking regression rather
// than a warning. Not every page is covered (only ones with a stable,
// non-list-length-dependent height); content-length changes (e.g.
// adding a certificate) are expected to move certificates/clients and
// should update the baseline deliberately, not be silently tolerated
// by a loose threshold.
// Re-measured for review round 4: every page's height shifted from the
// round-3 numbers below because renderCtaFormBlock (used on all 12
// page types) moved off the dark/textured section onto a plain white
// one and dropped its own decorative wave layer (R4-3), and the
// homepage additionally merged two sections into one + dropped the
// wave-transition dip (R4-5/R4-17), certificates/index.html lost a
// whole duplicated heading block (R4-2), and clients/index.html's logo
// grid tiles grew to their correct size (R4-1) — all real, reviewed,
// intentional height changes, not drift.
// Re-measured again for the round-4 mini-round (R4-11/R4-14/R4-15/CLS):
// certificates/clients/contacts dropped ~100px each (.section-page-head
// 384->288, R4-14/R4-15); about grew (~230->260px value cards + ~56px
// timeline medallions, R4-11/V15); information/servers/storage/backup/
// data-protection shifted a few px from the .hero-breadcrumb min-height
// CLS fix (04-hero.css) reserving a bit more space than some pages'
// content needs at rest.
// Re-measured for review round 6: hero/footer/head padding fixes
// (R5-9, R5-16, R5-27) shift every page a few px; contacts' 3-column
// info-grid + trimmed head-to-content gap (R5-28) is the one real
// structural change (1881->1624, -14%, still content-preserving —
// same fields, just reflowed); vacancies' two-column hero (R5-33)
// also shrinks total height since the lead paragraph no longer stacks
// under the H1.
const GEOMETRY_BASELINE = {
  'index.html': 6349,
  'information/index.html': 4732,
  'servers/index.html': 4509,
  'storage/index.html': 4964,
  'backup/index.html': 4542,
  'about/index.html': 2598,
  'certificates/index.html': 3427,
  'clients/index.html': 3358,
  'contacts/index.html': 1624,
  'vacancies/index.html': 2552,
  'policy/index.html': 5550,
  'data-protection/index.html': 4343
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
// number the original itself doesn't hit either. Scoped narrowly so
// this stays a short, auditable list, not a blanket contrast-guard
// bypass — anything not on this list still fails normally, which is
// what caught the two real bugs this guard found on its first run
// (dead `.on-dark` CSS, and `.link-accent` on white).
//
// Entries are full CSS selectors (not bare class names) as of R4-3 —
// `.cta-panel .heading-accent` and `.cta-panel .section-label` needed
// scoping to specifically the CTA panel's rgb(59,142,235) background,
// not every `.heading-accent`/`.section-label` sitewide (most of those
// sit on light or navy backgrounds where the existing colors already
// clear WCAG AA fine — a bare-class exception would have silently
// blinded the guard to a real regression there). `Element.closest()`
// natively supports descendant-combinator selectors like these,
// checking the actual DOM ancestry, so no matching-logic change was
// needed beyond dropping the old code's hardcoded `'.' + cls` prefix.
const CONTRAST_EXCEPTIONS = [
  '.btn-primary', '.btn-yellow', '.card-accent', '.trust-stat-card', '.consent-row',
  // R4-3 (review round 4): the CTA panel's yellow accent word
  // ("коммерческое") and "Форма заявки" section-label both reproduce
  // the live original's exact colors on its exact gradient — measured
  // 2.41:1 (yellow, needs 3:1 at this font-size) and, if colored white
  // to match the panel's other text, 3.36:1 (needs 4.5:1) — both a
  // hair under, same class of trade-off as `.btn-primary` above on the
  // identical background color.
  '.cta-panel .heading-accent', '.cta-panel .section-label',
  // R5-28/R5-32 (review round 5): `/contacts/`'s working-hours text
  // uses --c-blue (#3B8EEB) on white, measured directly from the live
  // original (getComputedStyle on the live page's own hours text) —
  // 3.36:1, a hair under 4.5:1. Same underlying color/ratio as the
  // already-sanctioned `.btn-primary` trade-off above (3.37:1, white
  // text on this identical blue) — same class of "matches the live
  // original's exact color" exception, not a new deviation.
  '.contact-hours',
  // R5-29 (review round 5): `/policy/`'s "https://www.zbs.kz/"
  // self-links use the same --c-blue-on-white — measured directly on
  // the live original (getComputedStyle on its own zbs.kz link): same
  // rgb(59,142,235), same 3.36:1. Identical trade-off class as the two
  // exceptions above.
  '.u-mw-900 p a'
];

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
  return page.evaluate(async (tolerance) => {
    const violations = [];
    document.querySelectorAll('img').forEach((img) => {
      const rect = img.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) return; // not meaningfully rendered
      if (!img.naturalWidth || !img.naturalHeight) return; // not loaded (lazy, off-screen)
      const scaleX = rect.width / img.naturalWidth;
      const scaleY = rect.height / img.naturalHeight;
      // R4-19 fallout (review round 4): `object-fit:contain` (used for
      // every vendor-logo box on the site) letterboxes the image inside
      // its box, rendering it at the SMALLER of the two axis scales —
      // `max()` was measuring as if the image stretched to fill the
      // whole box on both axes (correct for the default `fill`/no
      // object-fit case, wrong for `contain`), which flagged every
      // logo whose box aspect ratio didn't match the logo's own aspect
      // ratio as a false-positive "upscale" the moment 05-components.css
      // switched `.portfolio-logo-box img` to `width/height:100%` to
      // fix R4-19's actual bug (an under-filled Dell logo).
      const objectFit = getComputedStyle(img).objectFit;
      const scale = objectFit === 'contain' ? Math.min(scaleX, scaleY) : Math.max(scaleX, scaleY);
      if (scale > tolerance) {
        violations.push(`<img src="${img.currentSrc || img.src}"> natural ${img.naturalWidth}x${img.naturalHeight} rendered ${Math.round(rect.width)}x${Math.round(rect.height)} (${scale.toFixed(2)}x upscale, object-fit:${objectFit})`);
      }
    });

    // R4-7 (review round 4, major — process finding): this guard was
    // written specifically because V2 (round 3) upscaled the wave
    // texture 7.9x, but it only ever walked `document.querySelectorAll
    // ('img')` — the texture is a CSS `background-image`, not an <img>,
    // so this guard could not actually have caught the bug it exists
    // for. `.hero-wave-layer.is-loaded` (04-hero.css) is the one
    // selector that ships a raster background-image on this site;
    // walked here the same way, using a scratch Image() to read the
    // resolved URL's natural size (background-image gives no natural-
    // size API of its own the way <img> does). `background-size` here
    // is always the single-value `min(1500px, 100vw)` form (width-only,
    // height follows the image's own aspect ratio) — the one case this
    // check is written for, not a general background-size solver.
    const bgLayers = document.querySelectorAll('.hero-wave-layer.is-loaded');
    for (const el of bgLayers) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 4) continue;
      const cs = getComputedStyle(el);
      const match = cs.backgroundImage.match(/url\(["']?([^"')]+)["']?\)/);
      if (!match) continue;
      const url = match[1];
      const natural = await new Promise((resolve) => {
        const im = new Image();
        im.onload = () => resolve({ w: im.naturalWidth, h: im.naturalHeight });
        im.onerror = () => resolve(null);
        im.src = url;
      });
      if (!natural || !natural.w) continue;
      const renderedWidth = Math.min(1500, window.innerWidth);
      const scale = renderedWidth / natural.w;
      if (scale > tolerance) {
        violations.push(`background-image ${url} natural width ${natural.w} rendered width ${Math.round(renderedWidth)} (${scale.toFixed(2)}x upscale)`);
      }
    }

    return violations;
  }, UPSCALE_TOLERANCE);
}

// 4. INTERNAL-COMMENT GUARD (R5-7, review round 5, major) — the built
// artifact shipped to the client is what "Просмотр кода страницы"
// shows, and REVIEW_CHECKLIST §E2 is explicit: no internal notes in
// `dist/`. Round 5 found 129 review-process HTML comments (round
// numbers, finding IDs like "R4-5"/"V14", even Alexandr's name) baked
// into every one of the 37 built pages — 136 KB total — because
// `minifyHtml()` only ever collapsed whitespace, never stripped
// comments. `build.js`'s `minifyHtml()` now strips every HTML comment
// except ones containing "PROD TODO" (BUILD_SPEC §6.5/§6.6 requires
// those to ship, as instructions for whoever wires up the real
// backend/analytics later — the one comment type that's SUPPOSED to
// be in `dist/`). This guard reads the raw built file directly (not
// through the DOM — a browser never exposes comment nodes to the
// normal accessible-content checks above, so this is the only guard
// here that has to open the file itself) and fails on any survivor
// that isn't the sanctioned exception, so a future regression in the
// build pipeline (or a comment added straight into `dist/`, or a
// non-PROD-TODO "TODO"/"NOTE" left in `src/` that leaks through) fails
// the build instead of shipping silently again.
function runCommentGuard(rel) {
  const filePath = path.join(ROOT, DIST_NAME, rel);
  const html = fs.readFileSync(filePath, 'utf8');
  const comments = html.match(/<!--[\s\S]*?-->/g) || [];
  return comments.filter((c) => !/PROD TODO/i.test(c));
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
      const exempt = exceptionClasses.some((sel) => parent.closest(sel));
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
  // R4-10 (review round 4, minor): the CLAUDE.md-documented invocation is
  // `node scripts/selfcheck.js $(find dist -name index.html -o -name
  // 404.html)`, which — because `find dist ...` naturally returns paths
  // already prefixed with `dist/` — produced `dist/dist/...` once this
  // loop unconditionally re-prepended `dist/` below, and every page
  // failed with ERR_FILE_NOT_FOUND. Rather than change the documented
  // command (its `find dist ...` phrasing is the natural/obvious way to
  // write it), each CLI arg is normalized here to strip a leading
  // `dist/` if present — DEFAULT_PAGES (used with no args) already omit
  // it and are unaffected.
  // BLOCKER-IMG3 (round 10): also strips a leading `dist-offline/`, same
  // reasoning — `find dist-offline ...` naturally returns paths already
  // prefixed with it.
  const pages = (process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_PAGES)
    .map((p) => p.replace(/^dist(-offline)?\//, ''));
  const browser = await chromium.launch();
  let anyFail = false;

  // HTTP mode (round 8, BLOCKER-IMG item 3): SELFCHECK_BASE=http://localhost:8123
  // runs every check below against the http server (scripts/serve.js)
  // instead of file://, so the exact same rendering/console/upscale/
  // contrast/comment guards run on both protocols from one script
  // instead of two divergent ones. Requests are still same-origin (the
  // "external requests" guard below only makes sense for the file://
  // "zero external requests" invariant, so it's skipped in http mode —
  // localhost:8123 requests would trivially "fail" it otherwise).
  const HTTP_BASE = process.env.SELFCHECK_BASE || null;

  for (const rel of pages) {
    const url = HTTP_BASE ? `${HTTP_BASE.replace(/\/$/, '')}/${rel}` : 'file://' + path.join(ROOT, DIST_NAME, rel);
    const page = await browser.newPage();
    const consoleErrors = [];
    const externalRequests = [];
    const failedRequests = [];

    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
    page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message));
    page.on('request', (req) => {
      if (HTTP_BASE) return; // see HTTP_BASE comment above
      const reqUrl = req.url();
      if (!reqUrl.startsWith('file://') && !reqUrl.startsWith('data:')) externalRequests.push(reqUrl);
    });
    page.on('requestfailed', (req) => {
      failedRequests.push(req.url() + ' :: ' + (req.failure() ? req.failure().errorText : 'unknown'));
    });

    try {
      await page.goto(url, { waitUntil: 'load', timeout: 20000 });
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

    // Scroll through fully before measuring geometry/upscale/contrast/
    // rendering — lazy-loaded images (data-src) and reveal-on-scroll
    // content need to actually enter the viewport at least once first,
    // or the guards would be checking placeholder/unloaded state
    // (exactly the kind of false-negative that let V1/V2 through — see
    // the CLAUDE.md note on Playwright fullPage screenshots, and
    // scripts/lib/render_check.js for how round 8/BLOCKER-IMG
    // generalized that lesson to lazy images).
    await scrollFullPage(page);
    await page.evaluate(() => window.scrollTo(0, 0));

    const geometry = await runGeometryGuard(page, rel);
    const upscaleViolations = await runUpscaleGuard(page);
    const contrastViolations = await runContrastGuard(page);
    const commentViolations = runCommentGuard(rel);
    // RENDER GUARD (round 8, BLOCKER-IMG item 5) — see
    // scripts/lib/render_check.js's header comment for the full
    // rationale. Catches: images stuck at naturalWidth 0, lazy images
    // whose data-src never got swapped in, <picture> elements that
    // resolved to nothing, and .reveal elements that never picked up
    // .is-visible — none of which any guard above actually checked
    // (the upscale guard explicitly *skips* unloaded images).
    const render = await checkRendering(page);
    const interactive = await checkInteractiveSmoke(page);

    const ok = consoleErrors.length === 0 && externalRequests.length === 0 && failedRequests.length === 0
      && h1Count === 1 && hasContent
      && (!geometry || geometry.ok)
      && upscaleViolations.length === 0
      && contrastViolations.length === 0
      && commentViolations.length === 0
      && renderingOk(render)
      && (interactive.skipped || (interactive.opened && interactive.closedAgain));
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
    if (commentViolations.length) { console.log('     INTERNAL-COMMENT GUARD violations:'); commentViolations.forEach((v) => console.log('       - ' + v.replace(/\s+/g, ' ').slice(0, 120))); anyFail = true; }
    if (!renderingOk(render)) {
      console.log('     RENDER GUARD violations:');
      if (render.brokenImgs.length) console.log(`       - ${render.brokenImgs.length} broken <img src>: ${render.brokenImgs.slice(0, 10).join(', ')}`);
      if (render.stuckLazy.length) console.log(`       - ${render.stuckLazy.length} lazy <img data-src> never loaded: ${render.stuckLazy.slice(0, 10).join(', ')}`);
      if (render.emptyPictures) console.log(`       - ${render.emptyPictures} <picture> resolved to nothing`);
      if (render.stuckReveals) console.log(`       - ${render.stuckReveals}/${render.totalReveal} .reveal never got .is-visible after full scroll`);
      anyFail = true;
    } else {
      console.log(`     render guard: ${render.totalReveal} reveal ok, all images loaded, no empty pictures`);
    }
    if (!interactive.skipped && !(interactive.opened && interactive.closedAgain)) {
      console.log(`     INTERACTIVE SMOKE violation: request-modal opened=${interactive.opened} closedAgain=${interactive.closedAgain}`);
      anyFail = true;
    }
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
