// Playwright passport script: computed styles + full-page screenshots of the live zbs.kz
// at 3 breakpoints, for every URL in CONTENT_MAP. Output: docs/css_passport.json + docs/reference/*.png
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

// CSS selectors for computed-style capture (best-effort; Tilda markup varies per page)
const STYLE_TARGETS = {
  h1: 'h1',
  h2: 'h2',
  h3: 'h3',
  body: 'p',
  header: 'header, [class*="header"], [class*="menu"]',
  button: 'a[class*="btn"], button, [class*="button"]',
};

async function extractStyles(page) {
  return page.evaluate((targets) => {
    function pick(el) {
      if (!el) return null;
      const cs = getComputedStyle(el);
      return {
        tag: el.tagName,
        className: (el.className || '').toString().slice(0, 120),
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
      };
    }
    const out = {};
    for (const [name, sel] of Object.entries(targets)) {
      const el = document.querySelector(sel);
      out[name] = pick(el);
    }
    // body/root background
    out.pageBackground = getComputedStyle(document.body).backgroundColor;
    out.rootFont = getComputedStyle(document.documentElement).fontFamily;
    return out;
  }, STYLE_TARGETS);
}

(async () => {
  const browser = await chromium.launch({ headless: true });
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
          await page.waitForTimeout(800); // allow Tilda lazy content
          const shotPath = path.join(REF_DIR, `${pageDef.key}_${lang}_${bp.name}.png`);
          await page.screenshot({ path: shotPath, fullPage: true, timeout: 30000 });
          let styles = null;
          if (bp.name === 'desktop') {
            try {
              styles = await extractStyles(page);
            } catch (styleErr) {
              console.error(`  style-extract failed ${pageDef.key} ${lang}: ${styleErr.message}`);
            }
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
