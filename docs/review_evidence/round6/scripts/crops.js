// Round 6 — targeted element crops for each builder claim.
const { chromium } = require('playwright');
const path = require('path');
const BASE = 'http://localhost:8123';
const OUT = path.join(__dirname, '..', 'crops');
const VP = { desktop: { width: 1440, height: 900 }, tablet: { width: 768, height: 1024 }, mobile: { width: 390, height: 844 } };

async function settle(p) {
  await p.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 25)); }
    window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 400));
  });
}
async function shotEl(p, sel, file, pad = 0) {
  const el = await p.$(sel);
  if (!el) { console.log('MISSING', sel, file); return; }
  await el.scrollIntoViewIfNeeded();
  await p.waitForTimeout(350);
  if (pad) {
    const b = await el.boundingBox();
    await p.screenshot({ path: `${OUT}/${file}.png`, clip: { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad), width: b.width + pad * 2, height: b.height + pad * 2 } });
  } else {
    await el.screenshot({ path: `${OUT}/${file}.png` });
  }
}

(async () => {
  const browser = await chromium.launch();

  // ---- ABOUT desktop: timeline (rest + scrolled), values, team link ----
  {
    const ctx = await browser.newContext({ viewport: VP.desktop, deviceScaleFactor: 3 });
    const p = await ctx.newPage();
    await p.goto(BASE + '/about/', { waitUntil: 'networkidle' }); await settle(p);
    await shotEl(p, '.timeline-dark', 'OURS_about_timeline_rest');
    await p.evaluate(() => { const t = document.querySelector('.timeline-dark'); t.scrollLeft = t.scrollWidth; });
    await p.waitForTimeout(600);
    await shotEl(p, '.timeline-dark', 'OURS_about_timeline_scrolled');
    await p.evaluate(() => { const t = document.querySelector('.timeline-dark'); t.scrollLeft = 0; });
    await p.waitForTimeout(500);
    // medallion strip zoom: crop the row of dots at rest
    const box = await p.evaluate(() => {
      const dots = [...document.querySelectorAll('.timeline-dot')];
      const rs = dots.map(d => d.getBoundingClientRect());
      const l = Math.min(...rs.map(r => r.left)), t = Math.min(...rs.map(r => r.top));
      const r = Math.max(...rs.map(x => x.right)), b = Math.max(...rs.map(x => x.bottom));
      return { x: l - 8, y: t - 8, width: Math.min(r - l + 16, innerWidth - l), height: b - t + 16 };
    });
    await p.screenshot({ path: `${OUT}/OURS_tl_medallions_zoom.png`, clip: box });
    await shotEl(p, '.values-grid-dark', 'OURS_about_values');
    await shotEl(p, '.about-team-link', 'OURS_teamlink_zoom', 14);
    await ctx.close();
  }

  // ---- HOME: accent card at 3 viewports, hero mobile cue, partners strip ----
  for (const vp of ['desktop', 'tablet', 'mobile']) {
    const ctx = await browser.newContext({ viewport: VP[vp], deviceScaleFactor: 3 });
    const p = await ctx.newPage();
    await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await settle(p);
    await shotEl(p, '.service-card.card-accent', `OURS_accentcard_${vp}`);
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: VP.mobile, deviceScaleFactor: 3 });
    const p = await ctx.newPage();
    await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    await p.screenshot({ path: `${OUT}/OURS_home_mobile_cue.png`, clip: { x: 0, y: 560, width: 390, height: 284 } });
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: VP.desktop, deviceScaleFactor: 3 });
    const p = await ctx.newPage();
    await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await settle(p);
    for (const sel of ['.partners-strip', '.partners', '.logo-strip']) { if (await p.$(sel)) { await shotEl(p, sel, 'OURS_home_partners'); break; } }
    await ctx.close();
  }

  // ---- FOOTER at tablet + mobile ----
  for (const vp of ['tablet', 'mobile']) {
    const ctx = await browser.newContext({ viewport: VP[vp], deviceScaleFactor: 3 });
    const p = await ctx.newPage();
    await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await settle(p);
    await shotEl(p, '.footer-bottom', `OURS_footerbottom_${vp}`, 6);
    await ctx.close();
  }

  // ---- CONTACTS top, 3 viewports ----
  for (const vp of ['desktop', 'tablet', 'mobile']) {
    const ctx = await browser.newContext({ viewport: VP[vp], deviceScaleFactor: 3 });
    const p = await ctx.newPage();
    await p.goto(BASE + '/contacts/', { waitUntil: 'networkidle' }); await settle(p);
    await p.screenshot({ path: `${OUT}/OURS_contacts_top_${vp}.png`, clip: { x: 0, y: 0, width: VP[vp].width, height: Math.min(VP[vp].height, 760) } });
    await ctx.close();
  }

  // ---- VENDOR LOGOS: backup + information portfolio ----
  for (const [name, url] of [['backup', '/backup/'], ['information', '/information/']]) {
    const ctx = await browser.newContext({ viewport: VP.desktop, deviceScaleFactor: 3 });
    const p = await ctx.newPage();
    await p.goto(BASE + url, { waitUntil: 'networkidle' }); await settle(p);
    for (const sel of ['.portfolio-grid', '.portfolio', '.vendor-grid']) { if (await p.$(sel)) { await shotEl(p, sel, `OURS_${name}_portfolio`); break; } }
    await ctx.close();
  }

  // ---- POLICY / VACANCIES hero boundary ----
  for (const [name, url] of [['policy', '/policy/'], ['vacancies', '/vacancies/']]) {
    const ctx = await browser.newContext({ viewport: VP.desktop, deviceScaleFactor: 3 });
    const p = await ctx.newPage();
    await p.goto(BASE + url, { waitUntil: 'networkidle' }); await settle(p);
    const y = await p.evaluate(() => { const h = document.querySelector('.hero'); return h.getBoundingClientRect().bottom + scrollY; });
    await p.screenshot({ path: `${OUT}/OURS_heroclip_${name}.png`, clip: { x: 0, y: Math.max(0, y - 190), width: 1440, height: 250 } });
    await ctx.close();
  }
  await browser.close();
  console.log('crops done');
})();
