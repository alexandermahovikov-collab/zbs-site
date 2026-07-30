// Round 6 — Gate D: header overflow across widths, 200% zoom, large-font, form, focus trap, 404.
const { chromium } = require('playwright');
const OUT = 'docs/review_evidence/round6';
const BASE = 'http://localhost:8123';

async function headerState(p) {
  return p.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
    const burger = q('.burger, .header-burger, [aria-label*="еню"], [aria-controls*="menu"]');
    const nav = q('.header-nav, .site-nav, nav');
    const de = document.documentElement;
    return {
      docScrollW: de.scrollWidth, clientW: de.clientWidth,
      horizontalOverflow: de.scrollWidth > de.clientWidth + 1,
      burgerVisible: vis(burger), navVisible: vis(nav),
      headerH: q('.site-header') ? Math.round(q('.site-header').getBoundingClientRect().height) : null
    };
  });
}

(async () => {
  const b = await chromium.launch();
  const out = {};

  // 1. width sweep — burger must appear by overflow, never both/neither, never h-scroll
  out.widthSweep = [];
  for (const w of [320, 360, 390, 480, 600, 640, 720, 768, 860, 900, 1024, 1100, 1280, 1440, 1920, 2560]) {
    const p = await b.newPage({ viewport: { width: w, height: 800 } });
    await p.goto(BASE + '/about/', { waitUntil: 'load' });
    await p.waitForTimeout(250);
    const s = await headerState(p);
    out.widthSweep.push({ w, ...s });
    if ([320, 768, 900, 2560].includes(w)) await p.screenshot({ path: `${OUT}/crops/GATED_header_${w}.png`, clip: { x: 0, y: 0, width: w, height: 140 } });
    await p.close();
  }

  // 2. zoom 200% (proxy: half the CSS viewport at dpr 2) and 400%
  out.zoom = [];
  for (const [label, w, dpr] of [['200%@1280', 640, 2], ['200%@1440', 720, 2], ['400%@1280', 320, 2]]) {
    const p = await b.newPage({ viewport: { width: w, height: 700 }, deviceScaleFactor: dpr });
    await p.goto(BASE + '/about/', { waitUntil: 'load' });
    await p.waitForTimeout(250);
    out.zoom.push({ label, ...(await headerState(p)) });
    await p.screenshot({ path: `${OUT}/crops/GATED_zoom_${label.replace(/[%@]/g, '')}.png`, clip: { x: 0, y: 0, width: w, height: 160 } });
    await p.close();
  }

  // 3. large font (user font-size 200%)
  {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    await p.goto(BASE + '/about/', { waitUntil: 'load' });
    await p.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
    await p.waitForTimeout(350);
    out.largeFont = await headerState(p);
    await p.screenshot({ path: `${OUT}/crops/GATED_largefont_1280.png`, clip: { x: 0, y: 0, width: 1280, height: 200 } });
    await p.close();
  }

  // 4. form: validation, +7 mask, checkbox gate, success stub
  {
    const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
    const errs = [];
    p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });
    await p.goto(BASE + '/contacts/', { waitUntil: 'load' });
    for (let y = 0; y < 4000; y += 400) { await p.evaluate(v => scrollTo(0, v), y); await p.waitForTimeout(70); }
    const f = await p.evaluate(() => {
      const form = document.querySelector('form');
      if (!form) return { found: false };
      const fields = [...form.querySelectorAll('input,textarea,select')].map(i => ({ name: i.name || i.id || i.type, type: i.type, required: i.required }));
      return { found: true, fields, hasCheckbox: !!form.querySelector('input[type=checkbox]'), action: form.getAttribute('action'), novalidate: form.hasAttribute('novalidate') };
    });
    out.form = f;
    if (f.found) {
      // submit empty -> must not navigate, must show validation
      await p.evaluate(() => { const b = document.querySelector('form button[type=submit], form [type=submit]'); if (b) b.click(); });
      await p.waitForTimeout(400);
      out.formEmptySubmit = { url: p.url(), invalidCount: await p.evaluate(() => document.querySelectorAll('form :invalid, form .is-error, form [aria-invalid="true"]').length) };
      // phone mask
      const phoneSel = await p.evaluate(() => { const i = document.querySelector('form input[type=tel], form input[name*="phone" i], form input[name*="тел" i]'); return i ? (i.name || i.id) : null; });
      if (phoneSel) {
        await p.evaluate(() => { const i = document.querySelector('form input[type=tel], form input[name*="phone" i]'); i.focus(); });
        await p.keyboard.type('9991234567');
        out.phoneMask = await p.evaluate(() => { const i = document.querySelector('form input[type=tel], form input[name*="phone" i]'); return i.value; });
      }
      // fill everything valid and submit -> success stub, no navigation
      out.filled = await p.evaluate(() => {
        const form = document.querySelector('form');
        form.querySelectorAll('input,textarea').forEach(i => {
          if (i.type === 'checkbox') i.checked = true;
          else if (i.type === 'tel') i.value = '+7 (999) 123-45-67';
          else if (i.type === 'email') i.value = 'test@example.com';
          else if (i.type !== 'submit') i.value = 'Проверка ревьюера';
        });
        return true;
      });
      await p.evaluate(() => { const b = document.querySelector('form button[type=submit], form [type=submit]'); if (b) b.click(); });
      await p.waitForTimeout(700);
      out.formSuccess = await p.evaluate(() => {
        const s = document.querySelector('.form-success');
        const cs = s ? getComputedStyle(s) : null;
        return { exists: !!s, visible: !!s && cs.display !== 'none' && s.getBoundingClientRect().height > 0, text: s ? s.textContent.trim().slice(0, 80) : null };
      });
      out.formUrlAfter = p.url();
    }
    out.formConsoleErrors = errs;
    await p.close();
  }

  // 5. modal focus trap
  {
    const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
    await p.goto(BASE + '/information/', { waitUntil: 'load' });
    for (let y = 0; y < 6000; y += 400) { await p.evaluate(v => scrollTo(0, v), y); await p.waitForTimeout(70); }
    const opened = await p.evaluate(() => { const t = document.querySelector('[data-modal-open], .portfolio-card button, [data-modal]'); if (!t) return false; t.click(); return true; });
    await p.waitForTimeout(500);
    if (opened) {
      const trap = [];
      for (let i = 0; i < 14; i++) {
        await p.keyboard.press('Tab');
        trap.push(await p.evaluate(() => {
          const a = document.activeElement;
          const dlg = document.querySelector('.modal-overlay.is-open, [role=dialog][open], .modal.is-open, [aria-modal="true"]');
          return { tag: a ? a.tagName + (a.className ? '.' + String(a.className).split(' ')[0] : '') : null, inside: !!(dlg && a && dlg.contains(a)) };
        }));
      }
      out.focusTrap = { escaped: trap.filter(t => !t.inside).length, total: trap.length, sample: trap.slice(0, 5) };
      await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      out.modalClosesOnEscape = await p.evaluate(() => !document.querySelector('.modal-overlay.is-open, .modal.is-open, [aria-modal="true"]'));
    } else out.focusTrap = 'no modal trigger found';
    await p.close();
  }

  // 6. 404
  {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    const r = await p.goto(BASE + '/404.html', { waitUntil: 'load' });
    out.notFound = { status: r.status(), h1: await p.evaluate(() => document.querySelectorAll('h1').length), text: await p.evaluate(() => document.body.innerText.slice(0, 90).replace(/\s+/g, ' ')) };
    await p.close();
  }

  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
