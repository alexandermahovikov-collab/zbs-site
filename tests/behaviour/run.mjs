#!/usr/bin/env node
// Behaviour checks per mechanic, against the built site (and the prototype reference where a comparison means
// something). Prints PASS/FAIL per check; exit code 1 if any check fails.
//   node tests/behaviour/run.mjs <siteBaseURL> [refBaseURL] [--only=name,name]
// e.g. node tests/behaviour/run.mjs http://localhost:8814/zbs-site http://localhost:8801
// The clock is real here (no tests/lib/clock.js): played sends, glides and fades run as a visitor sees them.
import { launch } from '../lib/pw.mjs';
import { PAGES, join } from '../lib/pages.mjs';

const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const opt = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')));
const [siteBase, refBase] = args;
if (!siteBase) { console.error('usage: run.mjs <siteBaseURL> [refBaseURL]'); process.exit(2); }
const only = opt.only ? opt.only.split(',') : null;

// preflight: both servers must answer, or every check would fail for the same reason
for (const u of [siteBase.replace(/\/?$/, '/'), refBase && join(refBase, PAGES[0].ref)].filter(Boolean)) {
  try { const r = await fetch(u); if (r.status !== 200) throw new Error('HTTP ' + r.status); }
  catch (e) { console.error(`cannot reach ${u}: ${e.message}`); process.exit(2); }
}
const browser = await launch();
const results = [];
const DESK = { width: 1440, height: 900 }, PHONE = { width: 390, height: 844 };

async function open(url, viewport = DESK, extra = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, ...extra });
  const page = await ctx.newPage();
  const errors = [], requests = [];
  page.on('pageerror', e => errors.push('pageerror: ' + String(e).split('\n')[0]));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); });
  page.on('requestfailed', r => errors.push('requestfailed: ' + r.url()));
  page.on('request', r => requests.push(r.url()));
  try { await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 }); }
  catch { await page.goto(url, { waitUntil: 'load', timeout: 30000 }); }
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  return { ctx, page, errors, requests, close: () => ctx.close() };
}
const site = p => join(siteBase, p);
// click like a user: bring the element into the window by scrolling the page (in steps, as a wheel would), then click
// its centre with the mouse. Playwright's own scrollIntoView fights the pinned scroll stops («element is outside of
// the viewport» while a pinset holds the section fixed), so it is not used.
async function userClick(page, selector, index = 0) {
  for (let k = 0; k < 400; k++) {
    const r = await page.evaluate(([sel, i]) => { const e = document.querySelectorAll(sel)[i]; if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, vh: innerHeight }; }, [selector, index]);
    if (!r) throw new Error('no element ' + selector + '[' + index + ']');
    const nav = 70;
    if (r.y >= nav && r.y + r.h <= r.vh - 10) {
      // a card in a sideways row (the phone's certificates list) is brought in the way a swipe would: its row scrolls
      const vw = await page.evaluate(() => innerWidth);
      if (r.x < 0 || r.x + r.w / 2 > vw) {
        await page.evaluate(([sel, i]) => { const e = document.querySelectorAll(sel)[i]; const row = e.closest('ul,ol,div'); let s = e.parentElement; while (s && s.scrollWidth <= s.clientWidth) s = s.parentElement; if (s) s.scrollBy({ left: e.getBoundingClientRect().left - 24, behavior: 'instant' }); }, [selector, index]);
        await page.waitForTimeout(300); continue;
      }
      await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2); return;
    }
    const want = r.y - r.vh / 2;
    await page.evaluate(d => window.scrollBy(0, Math.sign(d) * Math.min(Math.abs(d), innerHeight * 0.6)), want);
    await page.waitForTimeout(60);
  }
  throw new Error('could not bring ' + selector + '[' + index + '] into the window');
}
const ref = id => refBase ? join(refBase, PAGES.find(p => p.id === id).ref) : null;

async function check(name, fn) {
  if (only && !only.some(o => name.startsWith(o))) return;
  const notes = [];
  const t0 = Date.now();
  try {
    const failures = [];
    await fn({ expect: (ok, msg) => { if (!ok) failures.push(msg); }, note: m => notes.push(m) });
    results.push({ name, ok: failures.length === 0, failures, notes });
  } catch (e) {
    results.push({ name, ok: false, failures: ['threw: ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' | ')], notes });
  }
  const r = results[results.length - 1];
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${name}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  for (const f of r.failures) console.log('      - ' + f);
  for (const n of r.notes) console.log('      · ' + n);
}

// ---------------------------------------------------------------- nav flyout «Решения» (desktop)
async function flyout(url) {
  const s = await open(url);
  const p = s.page, st = () => p.evaluate(() => ({
    open: document.getElementById('flyout').classList.contains('is-open'),
    exp: document.querySelector('.nav__sol').getAttribute('aria-expanded'),
    scrim: !!document.querySelector('.scrim.is-open'),
    links: [...document.querySelectorAll('#flyout a')].filter(a => a.getBoundingClientRect().height > 0).length,
  }));
  const before = await st();
  await p.hover('.nav__sol'); await p.waitForTimeout(500);
  const hovered = await st();
  await p.mouse.move(720, 880); await p.waitForTimeout(500);
  const left = await st();
  await p.click('.nav__sol'); await p.waitForTimeout(500);
  const clicked = await st();
  await p.keyboard.press('Escape'); await p.mouse.move(720, 880); await p.waitForTimeout(500);
  const closed = await st();
  await s.close();
  return { before, hovered, left, clicked, closed, errors: s.errors };
}
await check('nav: flyout «Решения» opens on hover/click and closes on leave', async ({ expect, note }) => {
  const r = await flyout(site('/'));
  expect(!r.before.open && r.before.exp === 'false', 'flyout open before any interaction');
  expect(r.hovered.open && r.hovered.exp === 'true' && r.hovered.scrim, `hover: ${JSON.stringify(r.hovered)}`);
  expect(r.hovered.links === 9, `flyout shows ${r.hovered.links} solution links, expected 9`);
  expect(!r.left.open && r.left.exp === 'false', `leaving the bar does not close it: ${JSON.stringify(r.left)}`);
  expect(r.clicked.open, 'click does not open it');
  expect(!r.closed.open, 'does not close after leaving the bar');
  if (refBase) {
    const q = await flyout(ref('home'));
    for (const k of ['hovered', 'left', 'clicked', 'closed']) expect(JSON.stringify(q[k]) === JSON.stringify(r[k]), `${k}: site ${JSON.stringify(r[k])} vs ref ${JSON.stringify(q[k])}`);
  }
});

// ---------------------------------------------------------------- mobile menu (390)
async function menu(url) {
  const s = await open(url, PHONE, { hasTouch: true }); // no isMobile: the reference renders have no viewport meta and would lay out at 980px
  const p = s.page, st = () => p.evaluate(() => {
    const tg = document.querySelector('.nav__toggle'), m = document.getElementById('mnav');
    return { toggleVisible: tg.getBoundingClientRect().width > 0 && getComputedStyle(tg).display !== 'none',
      navOpen: document.documentElement.classList.contains('nav-open'), exp: tg.getAttribute('aria-expanded'),
      inert: m.hasAttribute('inert'),
      links: [...m.querySelectorAll('a')].filter(a => { const r = a.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight; }).length };
  });
  const before = await st();
  await p.tap('.nav__toggle'); await p.waitForTimeout(700);
  const opened = await st();
  await p.keyboard.press('Escape'); await p.waitForTimeout(700);
  const esc = await st();
  await s.close();
  return { before, opened, esc };
}
await check('nav: mobile menu opens at 390px and closes on Escape', async ({ expect }) => {
  const r = await menu(site('/'));
  expect(r.before.toggleVisible, 'menu toggle not visible at 390px');
  expect(!r.before.navOpen && r.before.inert, 'menu open/not inert before tap');
  expect(r.opened.navOpen && r.opened.exp === 'true' && !r.opened.inert, `tap: ${JSON.stringify(r.opened)}`);
  expect(r.opened.links >= 10, `only ${r.opened.links} menu links visible`);
  expect(!r.esc.navOpen && r.esc.inert, `Escape: ${JSON.stringify(r.esc)}`);
  if (refBase) {
    const q = await menu(ref('home'));
    expect(JSON.stringify(q.opened) === JSON.stringify(r.opened), `opened: site ${JSON.stringify(r.opened)} vs ref ${JSON.stringify(q.opened)}`);
  }
});

// ---------------------------------------------------------------- form «Обсудим вашу задачу»
await check('form: validation, played send busy→done, «Отправить ещё одну», no network request', async ({ expect, note }) => {
  for (const path of ['/solutions/storage/', '/', '/about/', '/partners/']) {
    const s = await open(site(path));
    const p = s.page;
    await p.locator('#cta').scrollIntoViewIfNeeded(); await p.waitForTimeout(600);
    const f = 'form[data-form]';
    const stOf = () => p.evaluate(f => {
      const form = document.querySelector(f), stage = form.closest('[data-stage]');
      const req = [...form.querySelectorAll('[data-req]')];
      return { stage: stage.getAttribute('data-state'), send: form.querySelector('[data-send]').getAttribute('data-state'),
        bad: req.filter(i => i.closest('.field').classList.contains('is-bad')).map(i => i.name),
        invalid: req.filter(i => i.getAttribute('aria-invalid') === 'true').map(i => i.name),
        errs: req.map(i => (document.getElementById(i.getAttribute('aria-describedby')) || {}).textContent || ''),
        status: (form.querySelector('[data-form-status]') || {}).textContent || '',
        values: [...form.elements].filter(e => e.name).map(e => e.value).join(''),
        doneHidden: stage.querySelector('[data-done]').getAttribute('aria-hidden'), focus: document.activeElement && document.activeElement.name };
    }, f);
    const reqBefore = s.requests.length;
    await p.click(`${f} [data-send]`); await p.waitForTimeout(400);
    const empty = await stOf();
    expect(empty.bad.length === 3 && empty.invalid.length === 3, `${path}: empty submit marks ${empty.bad.join(',') || 'nothing'} (expected name, company, email)`);
    expect(empty.errs.every(e => e.trim()), `${path}: empty submit leaves an error text empty: ${JSON.stringify(empty.errs)}`);
    expect(empty.stage === 'form' && empty.send === 'idle', `${path}: empty submit changed state ${empty.stage}/${empty.send}`);
    expect(empty.focus === 'name', `${path}: focus after failed send on ${empty.focus}, expected the first wrong field (name)`);
    await p.fill(`${f} [name=name]`, 'Иван Петров');
    await p.fill(`${f} [name=company]`, 'ТОО Тест');
    await p.fill(`${f} [name=email]`, 'ivan@test');
    await p.locator(`${f} [name=email]`).blur(); await p.waitForTimeout(300);
    const badMail = await stOf();
    expect(badMail.bad.join() === 'email' && /Проверьте адрес/.test(badMail.errs[2]), `${path}: bad e-mail «ivan@test»: ${JSON.stringify(badMail)}`);
    await p.fill(`${f} [name=email]`, 'ivan@test.kz'); await p.waitForTimeout(300);
    const okMail = await stOf();
    expect(okMail.bad.length === 0, `${path}: valid e-mail still marked bad: ${okMail.bad}`);
    await p.click(`${f} [data-send]`); await p.waitForTimeout(300);
    const busy = await stOf();
    expect(busy.send === 'busy', `${path}: send state after valid submit «${busy.send}», expected busy`);
    await p.waitForTimeout(1100);
    const done1 = await stOf();
    expect(done1.send === 'done', `${path}: send state ~1.4s after submit «${done1.send}», expected done`);
    await p.waitForTimeout(800);
    const sent = await stOf();
    expect(sent.stage === 'sent' && sent.doneHidden === null, `${path}: stage «${sent.stage}», done aria-hidden ${sent.doneHidden}`);
    const hi = await p.locator('[data-done-hi]').first().textContent(), mail = await p.locator('[data-done-mail]').first().textContent();
    expect(hi === 'Спасибо, Иван.' && mail === 'на ivan@test.kz', `${path}: confirmation «${hi}» «${mail}»`);
    const netDuringSend = s.requests.slice(reqBefore).filter(u => !/\/assets\/(certs|img|logos)\//.test(u));
    expect(netDuringSend.length === 0, `${path}: requests during the form flow: ${netDuringSend.slice(0, 5).join(', ')}`);
    await p.click('[data-again]'); await p.waitForTimeout(500);
    const again = await stOf();
    expect(again.stage === 'form' && again.send === 'idle' && again.values === '' && again.bad.length === 0 && again.doneHidden === 'true',
      `${path}: after «Отправить ещё одну»: ${JSON.stringify(again)}`);
    expect(again.focus === 'task', `${path}: focus after reset on ${again.focus}, expected task`);
    await s.close();
  }
});

// ---------------------------------------------------------------- home / about clients filter
async function clients(url) {
  const s = await open(url);
  const p = s.page;
  const out = [];
  const n = await p.locator('[data-client-filter] .cf__b').count();
  for (let i = 0; i < n; i++) {
    await userClick(p, '[data-client-filter] .cf__b', i); await p.waitForTimeout(600);
    out.push(await p.evaluate(i => {
      const bs = [...document.querySelectorAll('[data-client-filter] .cf__b')], g = document.querySelector('[data-client-grid]');
      const lis = [...g.children];
      const lit = lis.filter(li => { const im = li.querySelector('img'); return im && getComputedStyle(im).opacity === '1'; }).length;
      return { label: bs[i].textContent.trim(), pressed: bs.map(b => b.getAttribute('aria-pressed')).join(''), f: g.getAttribute('data-f'), lit, total: lis.length };
    }, i));
  }
  await s.close();
  return { out, errors: s.errors };
}
for (const [id, path] of [['home', '/'], ['about', '/about/']]) {
  await check(`clients filter (${id}): aria-pressed and grid state follow the pick`, async ({ expect }) => {
    const r = await clients(site(path));
    expect(r.out.length >= 5, `only ${r.out.length} filter buttons`);
    r.out.forEach((o, i) => {
      expect(o.pressed === r.out.map((_, j) => j === i ? 'true' : 'false').join(''), `pick «${o.label}»: aria-pressed ${o.pressed}`);
    });
    const all = r.out[0];
    expect(all.f === 'all' && all.lit === all.total, `«Все»: data-f ${all.f}, lit ${all.lit}/${all.total}`);
    r.out.slice(1).forEach(o => expect(o.f !== 'all' && o.lit > 0 && o.lit < o.total, `«${o.label}»: data-f ${o.f}, lit ${o.lit}/${o.total}`));
    if (refBase) {
      const q = await clients(ref(id));
      expect(JSON.stringify(q.out) === JSON.stringify(r.out), `site ${JSON.stringify(r.out)}\n        ref  ${JSON.stringify(q.out)}`);
    }
  });
}

// ---------------------------------------------------------------- partners direction filter
async function partners(url) {
  const s = await open(url);
  const p = s.page;
  const out = [];
  const n = await p.locator('#vendors .cf__b').count();
  const keys = await p.evaluate(() => [...document.querySelectorAll('#vendors .cf__b')].map((b, i) => ((b.getAttribute('data-dc') || b.getAttribute('onclick') || '').match(/pick_(\w+)/) || [])[1] || ['all', 'sto', 'sec', 'srv', 'tel', 'dc'][i]));
  for (const i of [...Array(n).keys()].slice(1).concat([0])) {
    // from further down the page, so the pick has to glide back up to the section
    await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(300);
    await p.evaluate(() => window.scrollBy(0, -innerHeight * 1.5)); await p.waitForTimeout(300);
    await userClick(p, '#vendors .cf__b', i);
    // settled: the list shows the pick at full opacity (glide + 140 ms out + 240 ms in), at most 5 s
    await p.waitForFunction(k => { const tl = document.querySelector('#vendors .tl'); return tl.getAttribute('data-f') === k && getComputedStyle(tl).opacity === '1'; }, keys[i], { timeout: 5000 }).catch(() => {});
    await p.waitForTimeout(200);
    out.push(await p.evaluate(i => {
      const bs = [...document.querySelectorAll('#vendors .cf__b')], tl = document.querySelector('#vendors .tl');
      const top = Math.round(document.getElementById('vendors').getBoundingClientRect().top);
      return { label: bs[i].textContent.trim(), pressed: bs.map(b => b.getAttribute('aria-pressed')).join(''), f: tl.getAttribute('data-f'),
        shown: [...tl.children].filter(li => getComputedStyle(li).display !== 'none').length, total: tl.children.length,
        rows: tl.style.getPropertyValue('--tl-rows'), opacity: getComputedStyle(tl).opacity, sectionTop: top };
    }, i));
  }
  await s.close();
  return { out };
}
await check('partners: direction filter marks the pick, glides to the section, filters the list', async ({ expect }) => {
  const r = await partners(site('/partners/'));
  expect(r.out.length >= 6, `only ${r.out.length} direction buttons`);
  r.out.forEach(o => {
    expect(o.pressed.split('true').length === 2, `«${o.label}»: aria-pressed ${o.pressed}`);
    expect(o.f !== null && o.shown > 0 && o.opacity === '1', `«${o.label}»: ${JSON.stringify(o)}`);
    expect(Math.abs(o.sectionTop) <= 2, `«${o.label}»: page not glided to the section top (top ${o.sectionTop})`);
  });
  const all = r.out[r.out.length - 1];
  expect(all.f === 'all' && all.shown === all.total, `«Все»: ${all.shown}/${all.total}`);
  if (refBase) {
    const q = await partners(ref('partners'));
    expect(JSON.stringify(q.out) === JSON.stringify(r.out), `site ${JSON.stringify(r.out)}\n        ref  ${JSON.stringify(q.out)}`);
  }
});

// ---------------------------------------------------------------- about certificates viewer
async function certs(url, expect, note, isRef = false) {
  // isRef: the reference names its assets by hash (a/<md5>.jpg) and binds clicks through the shim, so only the
  // asset-independent outcomes are checked there
  for (const vp of (isRef ? [DESK] : [DESK, PHONE])) {
    const s = await open(url, vp);
    const p = s.page;
    const certReq = () => s.requests.filter(u => /cert-c\d-\d/.test(u)).map(u => u.match(/cert-c\d-\d/)[0]);
    const atLoad = [...new Set(certReq())];
    const srcs = () => p.evaluate(() => [...document.querySelectorAll('.cv__stage img')].filter(i => i.getAttribute('src')).map(i => i.getAttribute('src')));
    const s0 = await srcs();
    const bad = s0.filter(x => !/assets\/certs\/cert-c\d-\d/.test(x));
    if (!isRef) expect(bad.length === 0, `${vp.width}: scan <img> with a non-asset src at load: ${bad.join(', ')}`);
    if (vp === DESK && !isRef) expect(atLoad.length <= 1, `${vp.width}: scans requested at load: ${atLoad.join(', ')} (expected only the first)`);
    const nDocs = await p.locator('.cv__b').count();
    expect(nDocs === 10, `${nDocs} document buttons, expected 10`);
    await userClick(p, '.cv__b', 2); await p.waitForTimeout(900);
    const st = await p.evaluate(() => {
      const n = (document.querySelector('.cv__n').textContent.match(/\d+/) || [''])[0];
      const pressed = [...document.querySelectorAll('.cv__b')].map(b => b.getAttribute('aria-pressed')).join(',');
      const fig = document.querySelector('.cv__f[data-c="c2"]'), im = fig && fig.querySelector('img');
      const r = fig && fig.getBoundingClientRect();
      return { n, pressed, figVisible: !!r && r.width > 0 && r.height > 0 && getComputedStyle(fig).visibility !== 'hidden' && getComputedStyle(fig).opacity !== '0',
        src: im && im.getAttribute('src'), loaded: !!im && im.complete && im.naturalWidth > 0,
        docH: document.documentElement.scrollHeight };
    });
    expect(st.n === '3', `${vp.width}: counter «${st.n}» after picking the 3rd document`);
    expect(st.pressed.split(',')[2] === 'true' && st.pressed.split('true').length === 2, `${vp.width}: aria-pressed ${st.pressed}`);
    expect(st.figVisible && st.loaded && (isRef || /cert-c2-0/.test(st.src || '')), `${vp.width}: 3rd document's scan: ${JSON.stringify(st)}`);
    if (!isRef) expect(certReq().includes('cert-c2-0'), `${vp.width}: cert-c2-0 never requested`);
    expect(st.docH < 20000, `${vp.width}: page is ${st.docH}px tall with the viewer open (reference ~7–9k)`);
    // the version buttons of the shown document
    const vbi = await p.evaluate(() => [...document.querySelectorAll('.cv__vb')].findIndex(b => /pv_c2_1/.test(b.getAttribute('data-dc') || b.getAttribute('onclick') || '')));
    const vb = p.locator('.cv__vb').nth(Math.max(0, vbi));
    if (isRef) { /* version switch: not checked on the reference */ }
    else if (vbi >= 0) {
      if (await vb.isVisible()) {
        try { await userClick(p, '.cv__vb', await p.evaluate(() => [...document.querySelectorAll('.cv__vb')].findIndex(b => /pv_c2_1/.test(b.getAttribute('data-dc') || b.getAttribute('onclick') || '')))); }
        catch (e) { expect(false, `${vp.width}: ${e.message}`); }
        await p.waitForTimeout(900);
        const v = await p.evaluate(() => ({ pressed: [...document.querySelectorAll('.cv__vb')].find(b => /pv_c2_1/.test(b.getAttribute('data-dc') || b.getAttribute('onclick') || '')).getAttribute('aria-pressed'),
          src: [...document.querySelectorAll('.cv__f[data-c="c2"] img')].map(i => i.getAttribute('src') || '').join(' ') }));
        expect(v.pressed === 'true' && /cert-c2-1/.test(v.src), `${vp.width}: version 2 of doc 3: ${JSON.stringify(v)}`);
      } else note(`${vp.width}: version button of doc 3 not visible, version switch not exercised`);
    } else expect(false, `${vp.width}: no version button for document 3 (pv_c2_1)`);
    if (!isRef) expect(s.errors.length === 0, `${vp.width}: errors: ${s.errors.slice(0, 4).join(' | ')}`);
    await s.close();
  }
}
await check('about: certificates viewer switches document/version, loads scans on first show', async ({ expect, note }) => {
  await certs(site('/about/'), expect, note);
  if (refBase) { // the same script against the prototype: its failures are only notes (they say what the prototype does)
    const rf = [];
    await certs(ref('about'), (ok, m) => { if (!ok) rf.push(m); }, () => {}, true);
    note(rf.length ? `reference fails too: ${rf.join(' | ')}` : 'reference passes the same script');
  }
});

// ---------------------------------------------------------------- scroll stops measured from the final layout
// A visitor's page must be laid out the same whether or not the window was resized after load (fonts, images and
// logos arriving late must not leave a stop measured from the earlier layout). Real clock, real load; the page is
// scrolled into the stop in steps, the heading's place read, then a resize event forces a re-measure.
async function stopPlace(url, sel, frac, vp) {
  const s = await open(url, vp);
  const p = s.page;
  await p.waitForTimeout(1200);
  const y = await p.evaluate(([sel, frac]) => {
    const el = document.querySelector(sel), sp = el.closest('[data-pinset]').querySelector(':scope > .pinset__sp');
    const r = el.getBoundingClientRect();
    return Math.round(r.top + scrollY - Math.max(0, (innerHeight - r.height) / 2) + frac * sp.getBoundingClientRect().height);
  }, [sel, frac]);
  for (let k = 0; k < 200; k++) { const cur = await p.evaluate(() => scrollY); if (Math.abs(cur - y) < 1) break; await p.evaluate(([c, y]) => scrollTo(0, c + Math.sign(y - c) * Math.min(120, Math.abs(y - c))), [cur, y]); await p.waitForTimeout(30); }
  await p.waitForTimeout(800);
  const read = () => p.evaluate(sel => { const h = document.querySelector(sel).querySelector('h2'); return Math.round(h.getBoundingClientRect().top * 10) / 10; }, sel);
  const before = await read();
  await p.evaluate(() => window.dispatchEvent(new Event('resize'))); await p.waitForTimeout(800);
  const after = await read();
  await s.close();
  return { y, before, after };
}
await check('stops: «Решения» and «Наш путь» stand where they stand after a resize (measured from the final layout)', async ({ expect, note }) => {
  for (const vp of [DESK, { width: 1024, height: 768 }, PHONE])
    for (const [id, path, sel] of [['home', '/', '#solutions'], ['about', '/about/', '#history']]) {
      const r = await stopPlace(site(path), sel, 0.5, vp);
      expect(Math.abs(r.before - r.after) < 0.6, `${path} @${vp.width} y=${r.y}: ${sel} heading at ${r.before}px after load, ${r.after}px after a resize`);
      if (refBase) { const q = await stopPlace(ref(id), sel, 0.5, vp); note(`${path} @${vp.width}: site ${r.before}→${r.after}, reference ${q.before}→${q.after}`); }
    }
});

// ---------------------------------------------------------------- language switcher
await check('lang: RU active, KZ/EN visible but inactive (not links, aria-disabled)', async ({ expect }) => {
  const s = await open(site('/'));
  const r = await s.page.evaluate(() => [...document.querySelectorAll('.lang > *')].map(e => ({ t: e.textContent.trim(), tag: e.tagName,
    href: e.getAttribute('href'), dis: e.getAttribute('aria-disabled'), pressed: e.getAttribute('aria-pressed'),
    visible: e.getBoundingClientRect().width > 0 })));
  expect(r.map(x => x.t).join() === 'RU,KZ,EN', `languages ${r.map(x => x.t)}`);
  for (const x of r) {
    expect(x.visible, `${x.t} not visible`);
    expect(x.tag !== 'A' && !x.href, `${x.t} is a link (${x.href})`);
    if (x.t !== 'RU') expect(x.dis === 'true', `${x.t}: aria-disabled ${x.dis}`);
  }
  expect(r[0].pressed === 'true', 'RU not marked current');
  await s.page.locator('.lang > *', { hasText: 'KZ' }).click({ force: true }).catch(() => {});
  await s.page.waitForTimeout(200);
  const after = await s.page.evaluate(() => ({ url: location.pathname, ru: document.querySelector('.lang > *').getAttribute('aria-pressed') }));
  expect(after.ru === 'true' && /\/$/.test(after.url), `clicking KZ changed something: ${JSON.stringify(after)}`);
  await s.close();
});

// ---------------------------------------------------------------- links + console, every page
await check('links: every internal <a href> resolves (200), every #hash has a target; 404 page exists', async ({ expect, note }) => {
  const base = new URL(siteBase.replace(/\/?$/, '/'));
  const seen = new Map(); // url -> [from]
  const hashes = [];
  for (const pg of PAGES) {
    const s = await open(site(pg.path));
    const links = await s.page.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => ({ raw: a.getAttribute('href'), abs: a.href })));
    const ids = await s.page.evaluate(() => [...document.querySelectorAll('[id]')].map(e => e.id));
    for (const l of links) {
      if (/^(mailto|tel|javascript):/.test(l.raw)) continue;
      const u = new URL(l.abs);
      if (u.origin !== base.origin) continue;
      if (!u.pathname.startsWith(base.pathname)) { expect(false, `${pg.path}: link outside the base path: ${l.raw}`); continue; }
      if (l.raw.startsWith('#')) {
        if (l.raw.length > 1 && !ids.includes(decodeURIComponent(l.raw.slice(1)))) {
          let inRef = '';
          if (refBase) { const html = await (await fetch(join(refBase, pg.ref))).text(); inRef = html.includes(`id="${l.raw.slice(1)}"`) ? ' (the prototype has this target)' : ' (the prototype has the same dead link)'; }
          hashes.push(`${pg.path} ${l.raw}${inRef}`);
        }
        continue;
      }
      const key = u.origin + u.pathname;
      if (!seen.has(key)) seen.set(key, []);
      seen.get(key).push(pg.path);
    }
    await s.close();
  }
  const ctx = await browser.newContext();
  let ok = 0;
  for (const [u, from] of seen) {
    const r = await ctx.request.get(u, { maxRedirects: 0 }).catch(e => ({ status: () => 'ERR ' + e.message }));
    if (r.status() === 200) ok++; else expect(false, `${r.status()} ${u} (from ${[...new Set(from)].slice(0, 3).join(', ')})`);
  }
  const nf = await ctx.request.get(join(siteBase, '/404.html'));
  expect(nf.status() === 200, `404 page: ${join(siteBase, '/404.html')} → ${nf.status()}`);
  const miss = await ctx.request.get(join(siteBase, '/no-such-page/'));
  note(`missing page /no-such-page/ → ${miss.status()} (the static test server cannot serve 404.html itself; GitHub Pages does)`);
  await ctx.close();
  expect(hashes.length === 0, `#links without a target: ${[...new Set(hashes)].join('; ')}`);
  note(`${seen.size} distinct internal URLs, ${ok} answered 200`);
});

await check('console: no errors, no failed requests, no third-party requests on any page (1440 and 390, scrolled to the end)', async ({ expect }) => {
  const origin = new URL(siteBase).origin;
  for (const pg of PAGES) for (const vp of [DESK, PHONE]) {
    const s = await open(site(pg.path), vp);
    await s.page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 300) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); } });
    await s.page.waitForTimeout(800);
    const third = [...new Set(s.requests.filter(u => !u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:')))];
    expect(s.errors.length === 0, `${pg.path} @${vp.width}: ${[...new Set(s.errors)].slice(0, 4).join(' | ')}`);
    expect(third.length === 0, `${pg.path} @${vp.width}: third-party requests ${third.slice(0, 3).join(', ')}`);
    await s.close();
  }
});

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
