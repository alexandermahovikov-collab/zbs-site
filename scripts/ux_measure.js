'use strict';
/**
 * UX-FIX measurement + evidence harness (round 12).
 *
 * Captures the four things the customer reported, as numbers rather than
 * impressions, so "before" and "after" can be diffed mechanically:
 *   1. layout width      — .container box + h1 left edge at 5 desktop widths
 *   2. hero vendor circles — .hero-badges box vs. the hero's right column
 *   3. burger placement  — burger box vs. the header pill's right edge, swept
 *                          across the widths where it appears
 *   4. card arrow hover  — computed background/stroke/color of .card-arrow
 *                          and its <path>, idle vs. hovered
 *
 * Why a committed script and not a throwaway: every one of these four is a
 * geometry regression that no existing gate would catch (selfcheck.js checks
 * *that* things render, not *where*), and all four are trivially re-measurable
 * against the live original for comparison — see scripts/ux_measure_orig.js.
 *
 * Usage:
 *   node scripts/ux_measure.js <label> [baseUrl]
 *     label   — subdirectory name under docs/review_evidence/fix_width/
 *     baseUrl — defaults to http://localhost:8130 (NEVER 8123: that port is
 *               the customer's own live preview, see CLAUDE.md)
 *   ENGINE=chromium|webkit   (default chromium)
 *   SHOTS=1                  also write screenshots
 */
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const LABEL = process.argv[2] || 'before';
const BASE = process.argv[3] || process.env.BASE_URL || 'http://localhost:8130';
const ENGINE = process.env.ENGINE || 'chromium';
const SHOTS = process.env.SHOTS === '1';
const OUT = path.join(ROOT, 'docs', 'review_evidence', 'fix_width', LABEL);

const DESKTOP_WIDTHS = [1440, 1680, 1920, 2000, 2560];
const NARROW_WIDTHS = [390, 768];
// Screenshot subset — the widths the review asked to see side by side.
const SHOT_WIDTHS = [1440, 1920, 2000, 2560, 768, 390];
// The burger sweep: fine-grained, because "where does the burger appear"
// is itself part of the answer (BUILD_SPEC 6.8 collapses on overflow, so
// the threshold is emergent, not a hard breakpoint).
const BURGER_SWEEP = [1440, 1360, 1280, 1200, 1180, 1100, 1024, 960, 900, 768, 600, 390];

const PAGES = {
  home: '/',
  information: '/information/',
  servers: '/servers/',
  backup: '/backup/',
  clients: '/clients/'
};

function ensure(dir) { fs.mkdirSync(dir, { recursive: true }); }

/** Serialized geometry of one element, in document coordinates. */
const PROBE = function () {
  const abs = (el) => {
    const r = el.getBoundingClientRect();
    return {
      l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width),
      t: Math.round(r.top + window.scrollY), h: Math.round(r.height)
    };
  };
  const one = (sel, root) => {
    const el = (root || document).querySelector(sel);
    return el ? abs(el) : null;
  };
  const visible = (el) => {
    if (!el) return false;
    const c = getComputedStyle(el);
    if (c.display === 'none' || c.visibility === 'hidden' || parseFloat(c.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  const out = { vw: window.innerWidth, docW: document.documentElement.scrollWidth };
  out.hasHorizontalOverflow = document.documentElement.scrollWidth > window.innerWidth + 1;

  const container = document.querySelector('main .container') || document.querySelector('.container');
  if (container) {
    const cs = getComputedStyle(container);
    out.container = Object.assign(abs(container), {
      padLeft: cs.paddingLeft, padRight: cs.paddingRight, maxWidth: cs.maxWidth
    });
    // the true content box (inside the padding) is what must match the
    // original's 3.75%/92.5% artboard, not the border box
    const b = out.container;
    out.contentLeft = Math.round(b.l + parseFloat(cs.paddingLeft));
    out.contentRight = Math.round(b.r - parseFloat(cs.paddingRight));
    out.contentWidth = out.contentRight - out.contentLeft;
    out.sidePadPct = +(100 * out.contentLeft / window.innerWidth).toFixed(2);
  }

  const h1 = document.querySelector('h1');
  if (h1) {
    const cs = getComputedStyle(h1);
    out.h1 = Object.assign(abs(h1), { fontSize: cs.fontSize, lineHeight: cs.lineHeight,
      text: h1.textContent.trim().slice(0, 34) });
    out.h1LeftPct = +(100 * out.h1.l / window.innerWidth).toFixed(2);
  }

  out.heroBadges = one('.hero-badges');
  const badgeEls = Array.from(document.querySelectorAll('.hero-badge'));
  out.badges = badgeEls.map(abs);
  out.heroLead = one('.hero-lead');
  out.heroGrid = one('.hero-grid');
  const lead = document.querySelector('.hero-lead');
  out.heroLeadP = lead ? one('p', lead) : null;

  // header pill + burger
  const pill = document.querySelector('.header-pill');
  out.pill = pill ? abs(pill) : null;
  const burger = document.querySelector('.header-burger');
  out.burgerVisible = visible(burger);
  out.burger = burger ? abs(burger) : null;
  if (out.pill && out.burger && out.burgerVisible) {
    out.burgerInsetFromPillRight = out.pill.r - out.burger.r;
    out.burgerIsRightmost = !Array.from(pill.children).some((c) => {
      if (c === burger || !visible(c)) return false;
      return c.getBoundingClientRect().right > burger.getBoundingClientRect().right + 0.5;
    });
  }
  // what else is still visible in the pill (to characterize the collapse)
  out.pillChildren = pill ? Array.from(pill.children).filter(visible).map((c) => ({
    cls: (c.className || '').toString().slice(0, 40), ...abs(c)
  })) : [];

  out.footer = one('.site-footer .footer-inner') || one('.site-footer');
  const grid = document.querySelector('.grid--3, .grid--2, .portfolio-grid');
  out.grid = grid ? abs(grid) : null;
  const firstCard = grid ? grid.firstElementChild : null;
  out.gridCard = firstCard ? abs(firstCard) : null;
  return out;
};

async function scrollThrough(page) {
  await page.evaluate(async () => {
    const step = Math.round(window.innerHeight * 0.8);
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 70));
    }
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 150));
  });
}

(async () => {
  const { chromium, webkit } = require(path.join(ROOT, 'node_modules', 'playwright'));
  const browser = await (ENGINE === 'webkit' ? webkit : chromium).launch();
  ensure(OUT);
  const report = { label: LABEL, base: BASE, engine: ENGINE, when: new Date().toISOString(), pages: {}, burgerSweep: [], hover: null };

  for (const [key, url] of Object.entries(PAGES)) {
    report.pages[key] = {};
    for (const w of DESKTOP_WIDTHS.concat(NARROW_WIDTHS)) {
      const page = await browser.newPage({ viewport: { width: w, height: 1000 }, deviceScaleFactor: 1 });
      await page.goto(BASE + url, { waitUntil: 'load', timeout: 60000 });
      await scrollThrough(page);
      const m = await page.evaluate(PROBE);
      report.pages[key][w] = m;
      if (SHOTS && SHOT_WIDTHS.includes(w)) {
        await page.screenshot({ path: path.join(OUT, `${ENGINE}_${key}_${w}_top.png`) });
      }
      await page.close();
    }
  }

  // burger sweep on the homepage
  for (const w of BURGER_SWEEP) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
    await page.goto(BASE + '/', { waitUntil: 'load', timeout: 60000 });
    await page.waitForTimeout(350);
    const m = await page.evaluate(PROBE);
    report.burgerSweep.push({
      w, burgerVisible: m.burgerVisible, pill: m.pill, burger: m.burger,
      inset: m.burgerInsetFromPillRight, rightmost: m.burgerIsRightmost,
      overflow: m.hasHorizontalOverflow,
      pillChildren: m.pillChildren.map((c) => c.cls + '@' + c.l + '-' + c.r)
    });
    if (SHOTS && (w === 1180 || w === 1024 || w === 768)) {
      await page.screenshot({ path: path.join(OUT, `${ENGINE}_burger_${w}.png`),
        clip: { x: 0, y: 0, width: w, height: 160 } });
    }
    await page.close();
  }

  // card arrow hover, homepage service cards
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
    await page.goto(BASE + '/', { waitUntil: 'load', timeout: 60000 });
    await scrollThrough(page);
    const probeArrow = () => {
      const res = [];
      for (const sel of ['.service-card:not(.card-accent)', '.service-card.card-accent']) {
        const card = document.querySelector(sel);
        if (!card) { res.push({ sel, missing: true }); continue; }
        const arrow = card.querySelector('.card-arrow');
        if (!arrow) { res.push({ sel, noArrow: true }); continue; }
        const svg = arrow.querySelector('svg');
        const p = arrow.querySelector('path');
        const ac = getComputedStyle(arrow);
        const sc = getComputedStyle(svg);
        const pc = getComputedStyle(p);
        res.push({
          sel,
          arrowBg: ac.backgroundColor, arrowColor: ac.color,
          svgStroke: sc.stroke, pathStroke: pc.stroke,
          pathStrokeAttr: p.getAttribute('stroke'),
          pathFill: pc.fill
        });
      }
      return res;
    };
    const idle = await page.evaluate(probeArrow);
    // hover the first service card
    const card = page.locator('.service-card:not(.card-accent)').first();
    await card.scrollIntoViewIfNeeded();
    if (SHOTS) await card.screenshot({ path: path.join(OUT, `${ENGINE}_card_idle.png`) });
    await card.hover();
    await page.waitForTimeout(450);
    const hovered = await page.evaluate(probeArrow);
    if (SHOTS) await card.screenshot({ path: path.join(OUT, `${ENGINE}_card_hover.png`) });

    const accent = page.locator('.service-card.card-accent').first();
    let accentIdle = null, accentHover = null;
    if (await accent.count()) {
      await accent.scrollIntoViewIfNeeded();
      if (SHOTS) await accent.screenshot({ path: path.join(OUT, `${ENGINE}_cardaccent_idle.png`) });
      accentIdle = (await page.evaluate(probeArrow))[1];
      await accent.hover();
      await page.waitForTimeout(450);
      accentHover = (await page.evaluate(probeArrow))[1];
      if (SHOTS) await accent.screenshot({ path: path.join(OUT, `${ENGINE}_cardaccent_hover.png`) });
    }
    report.hover = { idle, hovered, accentIdle, accentHover };
    await page.close();
  }

  await browser.close();
  const file = path.join(OUT, `measure_${ENGINE}.json`);
  fs.writeFileSync(file, JSON.stringify(report, null, 1));
  console.log('wrote ' + path.relative(ROOT, file));

  // human-readable digest
  const lines = [];
  lines.push(`# ${LABEL} / ${ENGINE} / ${BASE}`);
  for (const [key, byW] of Object.entries(report.pages)) {
    lines.push(`\n## ${key}`);
    for (const [w, m] of Object.entries(byW)) {
      const c = m.container;
      lines.push(`  vw=${String(w).padStart(4)} contentL=${String(m.contentLeft).padStart(4)} (${String(m.sidePadPct).padStart(5)}%) contentW=${String(m.contentWidth).padStart(4)} maxW=${c ? c.maxWidth : '-'} h1L=${m.h1 ? m.h1.l : '-'} h1fs=${m.h1 ? m.h1.fontSize : '-'} overflow=${m.hasHorizontalOverflow}` +
        (m.heroBadges ? ` badges=[l=${m.heroBadges.l} t=${m.heroBadges.t} w=${m.heroBadges.w}]` : '') +
        (m.heroLeadP ? ` leadP=[l=${m.heroLeadP.l} t=${m.heroLeadP.t} w=${m.heroLeadP.w}]` : ''));
    }
  }
  lines.push('\n## burger sweep (homepage)');
  for (const b of report.burgerSweep) {
    lines.push(`  vw=${String(b.w).padStart(4)} visible=${b.burgerVisible} pill=${b.pill ? b.pill.l + '..' + b.pill.r : '-'} burger=${b.burger ? b.burger.l + '..' + b.burger.r : '-'} insetFromPillRight=${b.inset} rightmost=${b.rightmost} overflow=${b.overflow}`);
  }
  lines.push('\n## card arrow hover');
  lines.push('  idle:    ' + JSON.stringify(report.hover.idle));
  lines.push('  hovered: ' + JSON.stringify(report.hover.hovered));
  lines.push('  accentIdle:  ' + JSON.stringify(report.hover.accentIdle));
  lines.push('  accentHover: ' + JSON.stringify(report.hover.accentHover));
  const txt = path.join(OUT, `digest_${ENGINE}.txt`);
  fs.writeFileSync(txt, lines.join('\n') + '\n');
  console.log(lines.join('\n'));
})();
