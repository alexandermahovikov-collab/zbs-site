// Section A review (round 6) — dump live zbs.kz page text for verbatim comparison.
// Run from repo root: node docs/review_evidence/round6/scripts/secA_scrape_live.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'logs', 'secA_live');
fs.mkdirSync(OUT, { recursive: true });

const PAGES = [
  ['home_ru', 'https://zbs.kz/'],
  ['home_kz', 'https://zbs.kz/kz'],
  ['information_ru', 'https://zbs.kz/information'],
  ['information_kz', 'https://zbs.kz/information/kz'],
  ['servers_ru', 'https://zbs.kz/server'],
  ['servers_kz', 'https://zbs.kz/server/kz'],
  ['storage_ru', 'https://zbs.kz/save'],
  ['storage_kz', 'https://zbs.kz/save/kz'],
  ['backup_ru', 'https://zbs.kz/copy'],
  ['backup_kz', 'https://zbs.kz/copy/kz'],
  ['about_ru', 'https://zbs.kz/about'],
  ['about_kz', 'https://zbs.kz/aboutus/kz'],
  ['certificates_ru', 'https://zbs.kz/certificates'],
  ['certificates_kz', 'https://zbs.kz/certificate/kz'],
  ['clients_ru', 'https://zbs.kz/clients'],
  ['clients_kz', 'https://zbs.kz/clients/kz'],
  ['vacancies_ru', 'https://zbs.kz/vacancies'],
  ['vacancies_kz', 'https://zbs.kz/vacancies/kz'],
  ['contacts_ru', 'https://zbs.kz/contacts'],
  ['contacts_kz', 'https://zbs.kz/contactskz'],
  ['policy_ru', 'https://zbs.kz/policy'],
  ['policy_kz', 'https://zbs.kz/policy/kz'],
  ['dostyp_ru', 'https://zbs.kz/dostyp'],
  ['siem_ru', 'https://zbs.kz/siem'],
];

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const index = {};
  for (const [name, url] of PAGES) {
    try {
      const resp = await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
      // Scroll through so lazy blocks materialize
      await page.evaluate(async () => {
        const step = window.innerHeight * 0.8;
        for (let y = 0; y < document.body.scrollHeight + 2000; y += step) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 60));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(500);
      const data = await page.evaluate(() => {
        const norm = (s) => s.replace(/ /g, ' ').replace(/[ \t]+/g, ' ').trim();
        // All text nodes grouped by their nearest block, preserving order
        const blocks = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = walker.nextNode())) {
          const t = norm(n.nodeValue || '');
          if (!t) continue;
          const p = n.parentElement;
          if (!p) continue;
          const tag = p.tagName;
          if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') continue;
          blocks.push(t);
        }
        return {
          title: document.title,
          innerText: document.body.innerText.replace(/ /g, ' '),
          textNodes: blocks,
          html: document.documentElement.outerHTML,
        };
      });
      fs.writeFileSync(path.join(OUT, name + '.txt'), data.innerText, 'utf8');
      fs.writeFileSync(path.join(OUT, name + '.nodes.json'), JSON.stringify(data.textNodes, null, 1), 'utf8');
      fs.writeFileSync(path.join(OUT, name + '.html'), data.html, 'utf8');
      index[name] = { url, status: resp && resp.status(), title: data.title, bytes: data.innerText.length };
      console.log('OK  ', name, resp && resp.status(), data.innerText.length);
    } catch (e) {
      index[name] = { url, error: String(e).slice(0, 200) };
      console.log('FAIL', name, String(e).slice(0, 120));
    }
  }
  fs.writeFileSync(path.join(OUT, '_index.json'), JSON.stringify(index, null, 2), 'utf8');
  await browser.close();
})();
