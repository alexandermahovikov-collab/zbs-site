// Content scraper: dumps full rendered text + vendor-popup texts + links + meta
// for every RU/KZ URL in CONTENT_MAP, into docs/raw_content/<key>_<lang>.json
// This is a RAW dump for the builder to read and hand-curate into src/content/*.json.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'docs', 'raw_content');
fs.mkdirSync(OUT_DIR, { recursive: true });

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

async function extractPage(page) {
  return page.evaluate(() => {
    function clean(s) {
      return (s || '').replace(/ /g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
    }
    const meta = {
      title: document.title,
      description: (document.querySelector('meta[name="description"]') || {}).content || null,
      canonical: (document.querySelector('link[rel="canonical"]') || {}).href || null,
      ogTitle: (document.querySelector('meta[property="og:title"]') || {}).content || null,
      ogDescription: (document.querySelector('meta[property="og:description"]') || {}).content || null,
      ogImage: (document.querySelector('meta[property="og:image"]') || {}).content || null,
      h1: Array.from(document.querySelectorAll('h1')).map((e) => clean(e.innerText)),
      h2: Array.from(document.querySelectorAll('h2')).map((e) => clean(e.innerText)),
      h3: Array.from(document.querySelectorAll('h3')).map((e) => clean(e.innerText)),
    };

    // Full body text, records in order (Tilda splits page into .t-rec blocks)
    const records = Array.from(document.querySelectorAll('.t-rec')).map((rec) => ({
      id: rec.id,
      text: clean(rec.innerText),
    })).filter((r) => r.text && r.text.length > 0);

    // Vendor / product popup blocks (Tilda t786 "Zero block" gallery products)
    const productPopups = Array.from(document.querySelectorAll('[id^="t786__product-"]')).map((el) => ({
      id: el.id,
      title: clean((el.querySelector('.t786__title') || {}).innerText),
      descr: clean((el.querySelector('.t786__descr') || {}).innerText),
    }));

    // All links with visible text (for footer, menu, CTA, vendor official sites)
    const links = Array.from(document.querySelectorAll('a[href]')).map((a) => ({
      href: a.getAttribute('href'),
      text: clean(a.innerText).slice(0, 150),
    })).filter((l) => l.text || (l.href && !l.href.startsWith('#')));

    // Dedup links
    const seen = new Set();
    const dedupLinks = links.filter((l) => {
      const k = l.href + '|' + l.text;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

    // All images with alt text (for vendor logos / content images)
    const images = Array.from(document.querySelectorAll('img[alt]')).map((img) => ({
      alt: clean(img.alt),
      src: img.getAttribute('data-original') || img.src,
    })).filter((im) => im.alt);

    const bodyText = clean(document.body.innerText);

    return { meta, records, productPopups, links: dedupLinks, images, bodyText };
  });
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });

  for (const pageDef of PAGES) {
    for (const lang of ['ru', 'kz']) {
      const url = pageDef[lang];
      if (!url) continue;
      const page = await context.newPage();
      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });
        await page.waitForTimeout(600);
        const data = await extractPage(page);
        data.sourceUrl = url;
        const outPath = path.join(OUT_DIR, `${pageDef.key}_${lang}.json`);
        fs.writeFileSync(outPath, JSON.stringify(data, null, 2));
        console.log(`OK ${pageDef.key} ${lang} -> ${data.bodyText.length} chars, ${data.records.length} records, ${data.productPopups.length} popups`);
      } catch (err) {
        console.error(`FAIL ${pageDef.key} ${lang}: ${err.message}`);
      } finally {
        await page.close();
      }
    }
  }

  await context.close();
  await browser.close();
  console.log('Content scrape complete -> docs/raw_content/');
})();
