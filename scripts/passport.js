// Playwright passport script: computed styles + full-page screenshots of the live zbs.kz
// at 3 breakpoints, for every URL in CONTENT_MAP. Output: docs/css_passport.json + docs/reference/*.png
//
// M9 (review round 1): the original version picked elements with naive
// tag/class selectors (`document.querySelector('p')`, `'header,
// [class*="header"], [class*="menu"]'`, `'a[class*="btn"], button,
// [class*="button"]'`) — on Tilda's markup, the FIRST match for those
// selectors is routinely a hidden, unrelated element (a form error-box
// paragraph, a zero-height wrapper, a font-size:0 popup-close button),
// not the real visible role the passport is supposed to be measuring.
// Rewritten to pick elements by ROLE (visible + real text + plausible
// size for the role) instead of by first-DOM-match, the same approach
// the review's own recheck script (docs/review_evidence/round1/scripts/
// passport_recheck.js) used to catch the bug in the first place.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REF_DIR = path.join(ROOT, 'docs', 'reference');
fs.mkdirSync(REF_DIR, { recursive: true });

const PAGES = [
  { key: 'home', ru: 'https://zbs.kz/', kz: 'https://zbs.kz/kz' },
  { key: 'information', ru: 'https://zbs.kz/information', kz: 'https://zbs.kz/information/kz' },
  { key: 'servers', ru: 'https://zbs.kz/products/category/servernoe-oborudovanie', kz: 'https://zbs.kz/server/kz' },
  { key: 'storage', ru: 'https://zbs.kz/products/category/sistemy-xraneniya-dannyx', kz: 'https://zbs.kz/save/kz' },
  { key: 'backup', ru: 'https://zbs.kz/copy', kz: 'https://zbs.kz/copy/kz' },
  { key: 'about', ru: 'https://zbs.kz/about', kz: 'https://zbs.kz/aboutus/kz' },
  { key: 'certificates', ru: 'https://zbs.kz/certificates', kz: 'https://zbs.kz/certificate/kz' },
  { key: 'clients', ru: 'https://zbs.kz/clients', kz: 'https://zbs.kz/clients/kz' },
  { key: 'vacancies', ru: 'https://zbs.kz/vacancies', kz: 'https://zbs.kz/vacancies/kz' },
  { key: 'contacts', ru: 'https://zbs.kz/contacts', kz: 'https://zbs.kz/contactskz' },
  { key: 'policy', ru: 'https://zbs.kz/policy', kz: 'https://zbs.kz/policy/kz' },
];

const BREAKPOINTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
];

/** Runs in-page. Picks elements by visible role instead of first-DOM-match. */
function extractStylesInPage() {
  function isVisible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') return false;
    if (parseFloat(cs.fontSize) === 0) return false;
    return true;
  }
  function pick(el) {
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      tag: el.tagName,
      className: (el.className || '').toString().slice(0, 120),
      text: (el.textContent || '').trim().slice(0, 60),
      fontFamily: cs.fontFamily,
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
      lineHeight: cs.lineHeight,
      letterSpacing: cs.letterSpacing,
      color: cs.color,
      backgroundColor: cs.backgroundColor,
      backgroundImage: cs.backgroundImage && cs.backgroundImage.slice(0, 200),
      borderRadius: cs.borderRadius,
      boxShadow: cs.boxShadow,
      padding: cs.padding,
      margin: cs.margin,
      textTransform: cs.textTransform,
      width: Math.round(r.width),
      height: Math.round(r.height),
      x: Math.round(r.x),
      y: Math.round(r.y)
    };
  }

  const out = {};

  // h1: the page's real, visible h1 (there's normally exactly one).
  out.h1 = pick([...document.querySelectorAll('h1')].find(isVisible));

  // h2: first VISIBLE h2 with real heading-sized text (filters out
  // small/decorative h2-tagged labels).
  out.h2 = pick([...document.querySelectorAll('h2')]
    .find((e) => isVisible(e) && e.textContent.trim().length > 3 && parseFloat(getComputedStyle(e).fontSize) > 18));

  // h3: same idea, one size tier down; not every page has a real h3,
  // null is an honest result here rather than grabbing a decoy.
  out.h3 = pick([...document.querySelectorAll('h3')]
    .find((e) => isVisible(e) && e.textContent.trim().length > 3 && parseFloat(getComputedStyle(e).fontSize) > 12));

  // body: dominant paragraph style — histogram every visible leaf
  // text node over 60 chars by its exact style, take the most common
  // combination (matches how the review's own recheck script found
  // the real body-copy style: 16px/20px/300 on the live site, not
  // whatever `document.querySelector('p')` happens to hit first).
  const leaves = [...document.querySelectorAll('p, div, span')]
    .filter((e) => isVisible(e) && e.children.length === 0 && e.textContent.trim().length > 60);
  const histogram = {};
  leaves.forEach((e) => {
    const cs = getComputedStyle(e);
    const key = `${cs.fontSize}/${cs.lineHeight}/${cs.fontWeight}`;
    histogram[key] = (histogram[key] || 0) + 1;
  });
  const topEntries = Object.entries(histogram).sort((a, b) => b[1] - a[1]).slice(0, 5);
  out.bodyTextHistogram = topEntries;
  const longestOfDominantStyle = leaves
    .filter((e) => {
      const cs = getComputedStyle(e);
      return topEntries[0] && `${cs.fontSize}/${cs.lineHeight}/${cs.fontWeight}` === topEntries[0][0];
    })
    .sort((a, b) => b.textContent.length - a.textContent.length)[0];
  out.body = pick(longestOfDominantStyle) || pick(leaves.sort((a, b) => b.textContent.length - a.textContent.length)[0]);

  // header: the widest fixed/sticky element near the top of the
  // viewport that looks pill/card-shaped (has a real border-radius),
  // not the first element merely classed/tagged "header".
  const headerCandidates = [...document.querySelectorAll('div,header,nav')].filter((e) => {
    if (!isVisible(e)) return false;
    const cs = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    if (r.y > 200 || r.y < -20 || r.width < 300 || r.height > 140 || r.height < 30) return false;
    return cs.position === 'fixed' || cs.position === 'sticky' || parseFloat(cs.borderRadius) > 15;
  });
  headerCandidates.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width);
  out.header = pick(headerCandidates[0]);

  // button: a real, visible CTA — matched by common CTA copy rather
  // than a class-name guess (Tilda's own class names are opaque/
  // generated and vary per block).
  const byText = (re) => [...document.querySelectorAll('a,button')].find((e) => isVisible(e) && re.test(e.textContent.trim()));
  out.button = pick(byText(/оставить заявку|получить консультацию|отправить|подробнее/i));

  // hero: the ancestor of h1 with a real background (color or image) —
  // used for the hero gradient/texture.
  out.hero = (() => {
    let el = [...document.querySelectorAll('h1')].find(isVisible);
    while (el && el.parentElement) {
      const cs = getComputedStyle(el);
      const bg = cs.backgroundColor;
      const bi = cs.backgroundImage;
      if ((bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') || (bi && bi !== 'none')) return pick(el);
      el = el.parentElement;
    }
    return null;
  })();

  out.pageBackground = getComputedStyle(document.body).backgroundColor;
  out.rootFont = getComputedStyle(document.documentElement).fontFamily;
  return out;
}

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const passport = {};

  for (const pageDef of PAGES) {
    passport[pageDef.key] = {};
    for (const lang of ['ru', 'kz']) {
      const url = pageDef[lang];
      if (!url) continue;
      passport[pageDef.key][lang] = { url, breakpoints: {} };
      for (const bp of BREAKPOINTS) {
        const context = await browser.newContext({ viewport: { width: bp.width, height: bp.height } });
        const page = await context.newPage();
        try {
          await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });
          await page.waitForTimeout(1200); // allow Tilda lazy content + animations to settle
          const shotPath = path.join(REF_DIR, `${pageDef.key}_${lang}_${bp.name}.png`);
          await page.screenshot({ path: shotPath, fullPage: true, timeout: 30000 });
          let styles = null;
          try {
            styles = await page.evaluate(extractStylesInPage);
          } catch (styleErr) {
            console.error(`  style-extract failed ${pageDef.key} ${lang} ${bp.name}: ${styleErr.message}`);
          }
          passport[pageDef.key][lang].breakpoints[bp.name] = {
            screenshot: path.relative(ROOT, shotPath),
            viewport: { width: bp.width, height: bp.height },
            styles,
            httpStatus: 'ok',
          };
          console.log(`OK ${pageDef.key} ${lang} ${bp.name}`);
        } catch (err) {
          console.error(`FAIL ${pageDef.key} ${lang} ${bp.name}: ${err.message}`);
          passport[pageDef.key][lang].breakpoints[bp.name] = { error: err.message };
        } finally {
          await context.close();
        }
      }
    }
  }

  await browser.close();
  fs.writeFileSync(path.join(ROOT, 'docs', 'css_passport.json'), JSON.stringify(passport, null, 2));
  console.log('Passport written to docs/css_passport.json');
})();
