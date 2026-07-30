// Round 6 — screenshots of our build: full pages + targeted crops.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = 'http://localhost:8123';
const OUT = path.join(__dirname, '..');
const VP = { desktop: { width: 1440, height: 900 }, tablet: { width: 768, height: 1024 }, mobile: { width: 390, height: 844 } };

const PAGES = process.env.PAGES ? JSON.parse(process.env.PAGES) : [
  ['home', '/'], ['about', '/about/'], ['contacts', '/contacts/'], ['policy', '/policy/'],
  ['vacancies', '/vacancies/'], ['certificates', '/certificates/'], ['clients', '/clients/'],
  ['information', '/information/'], ['servers', '/servers/'], ['storage', '/storage/'], ['backup', '/backup/'],
  ['data-protection', '/data-protection/']
];
const VPS = process.env.VPS ? process.env.VPS.split(',') : ['desktop', 'tablet', 'mobile'];

(async () => {
  const browser = await chromium.launch();
  for (const vp of VPS) {
    const ctx = await browser.newContext({ viewport: VP[vp], deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    const errors = [];
    p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(vp + ' ' + m.type() + ': ' + m.text()); });
    p.on('requestfailed', r => errors.push(vp + ' REQFAIL ' + r.url()));
    for (const [name, url] of PAGES) {
      await p.goto(BASE + url, { waitUntil: 'networkidle' });
      await p.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 25)); }
        window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 400));
      });
      await p.screenshot({ path: `${OUT}/shots_ours/${name}_ru_${vp}.png`, fullPage: true });
    }
    fs.appendFileSync(`${OUT}/logs/shoot_console.log`, errors.join('\n') + '\n');
    await ctx.close();
  }
  await browser.close();
  console.log('done');
})();
