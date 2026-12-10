// Scroll regression checks (TZ-01 §3.2 and §3.11): one command, PASS/FAIL per check, exit code 1 on any FAIL.
//
//   node tests/scroll/run.mjs <baseURL> [referenceBase]
//   e.g. node tests/scroll/run.mjs http://localhost:8811/zbs-site http://localhost:8801
//   ONLY=<regexp> runs some groups only: hero join joinpx noscript frames nav text trap ref
//
// The defects of the prototype these checks guard against (see the comment on pinset() in src/scripts/site.js):
//   (a) a line over the cubes at the join «О компании» → «Решения»;
//   (b) flicker and shake around the pinned «Решения» carousel;
//   (c) a one-frame glitch of the nav pill while scrolling;
//   (d) the text of «О компании» flickering while the carousel moves sideways.
// Plus §3.11: the home hero fills the window at every size (the canvas-only 900px override is gone).
//
// The sandbox renders without a GPU, where the prototype's flicker did not show either, so two kinds of check:
//   • construction checks — the invariants that make the defects impossible: nothing scripted holds the pinned set
//     while scrolling; the joins stay closed when a section changes height after load; no layer of the nav or the set
//     comes or goes mid-scroll;
//   • frame checks — compositor frames (CDP screencast, each with the scroll offset it was drawn at) through the hot
//     spots: every marked element where the scroll puts it in that very frame, no transient line at the join, the
//     nav and the «О компании» text pixel-still. On a machine with GPU compositing (CHROME_PATH=… on a Mac) these
//     also catch a frame of lag.
import { launch, addMarkers, markerTops, cast, raw, strip, findMarker, frame2 } from './lib.mjs';

const BASE = (process.argv[2] || '').replace(/\/$/, '');
if (!BASE) { console.error('usage: node tests/scroll/run.mjs <baseURL>'); process.exit(2); }
const HOME = BASE + '/', ABOUT = BASE + '/about/';
const results = [];
let tLast = Date.now();
const report = (name, ok, info) => { results.push({ name, ok }); const dt = ((Date.now() - tLast) / 1000).toFixed(0); tLast = Date.now(); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}  [${dt}s]`); };

const browser = await launch();
async function open(url, w, h, dpr = 1) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.waitForTimeout(1200);
  await page.mouse.move(w / 2, h / 2);
  return { ctx, page, errs, w, h, dpr, close: () => ctx.close() };
}
const scrollTo = async (page, y) => { await page.evaluate(y => window.scrollTo(0, y), y); await frame2(page); };

// The stop of a pin set, measured from outside: s0 = page scroll where it starts, L = its length, T = where the
// focus section stands through it, top0 = the focus section's top on the page
async function stopOf(page, focusSel) {
  const g = await page.evaluate(sel => {
    const f = document.querySelector(sel), box = f.closest('[data-pinset]'), sp = box && box.querySelector('.pinset__sp');
    return { top0: f.getBoundingClientRect().top + scrollY, L: sp ? sp.offsetHeight : 0 };
  }, focusSel);
  // in the middle of the stop the section stands at T; s0 = top0 − T
  let T = 0;
  for (let k = 0; k < 3; k++) { await scrollTo(page, Math.max(0, g.top0 - T + g.L / 2)); T = await page.evaluate(sel => document.querySelector(sel).getBoundingClientRect().top, focusSel); }
  const s0 = g.top0 - T;
  return { ...g, T, s0, at: sy => sy < s0 ? g.top0 - sy : sy <= s0 + g.L ? T : g.top0 - sy + g.L };
}

// wheel from `from` down to `to` in small steps, as a trackpad does. A stop's detent ends a gesture (Chromium: the
// scripted glide swallows the rest of it; WebKit: the snap mark), so when the page stops advancing the next push is
// made a new gesture by a pause, as a person pushes again
async function wheelThrough(page, from, to, step = 24) {
  await scrollTo(page, from); await page.waitForTimeout(250);
  let y = from, still = 0;
  for (let k = 0; k < 2000 && y < to; k++) {
    await page.mouse.wheel(0, step); await page.waitForTimeout(16);
    const ny = await page.evaluate(() => scrollY);
    if (ny <= y + 0.5) { if (++still >= 4) { await page.waitForTimeout(260); still = 0; } } else still = 0;
    y = ny;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// (a) The join «О компании» → «Решения»: the overlap of the two sections is the same at every scroll position, and it
// stays the same when «О компании» changes height after the set was measured (web fonts, logos) — the cause of the
// line found in the 23.11 harness. Construction check.
async function joinGeometry(w, h, J = { url: HOME, upper: '#about-short', lower: '#solutions', focus: '#solutions', name: '«О компании» → «Решения»' }) {
  const P = await open(J.url, w, h); const { page } = P;
  const st = await stopOf(page, J.focus);
  const gap = () => page.evaluate(J => document.querySelector(J.upper).getBoundingClientRect().bottom - document.querySelector(J.lower).getBoundingClientRect().top, J);
  await scrollTo(page, 0); const g0 = await gap();
  let worst = 0;
  for (let y = Math.max(0, st.s0 - h); y <= st.s0 + st.L + h; y += 53) { await scrollTo(page, y); worst = Math.max(worst, Math.abs((await gap()) - g0)); }
  // a late change of height of the upper section (web fonts, logos), in the middle of the stop: the frame drawn next
  // must still be closed, with the focus section in its place. Read at the point the frame is painted: in a
  // ResizeObserver created now, whose callback runs after layout and after the site's own observers of this frame
  // (observers are called in the order they were made), right before paint
  await scrollTo(page, st.s0 + st.L / 2);
  const lateBy = d => page.evaluate(({ J, d }) => new Promise(res => {
    const a = document.querySelector(J.upper), s = document.querySelector(J.lower), f = document.querySelector(J.focus);
    const pb = parseFloat(getComputedStyle(a).paddingBottom);
    a.style.paddingBottom = (pb + d) + 'px';
    const ro = new ResizeObserver(() => {
      ro.disconnect();
      const r = { gap: a.getBoundingClientRect().bottom - s.getBoundingClientRect().top, top: f.getBoundingClientRect().top };
      requestAnimationFrame(() => { a.style.paddingBottom = ''; requestAnimationFrame(() => res(r)); });
    });
    ro.observe(a);
  }), { J, d });
  const up = await lateBy(4), dn = await lateBy(-4);
  const okL = l => Math.abs(l.gap - g0) < 0.05 && Math.abs(l.top - st.T) < 0.05;
  const ok = worst < 0.05 && okL(up) && okL(dn);
  report(`(a) join ${J.name} ${w}x${h}`, ok, `overlap ${g0.toFixed(2)}px, worst drift ${worst.toFixed(3)}px; upper section +4 / −4px after load: overlap ${up.gap.toFixed(2)} / ${dn.gap.toFixed(2)}px, focus at ${up.top.toFixed(2)} / ${dn.top.toFixed(2)} (stop ${st.T.toFixed(2)})`);
  await P.close();
}

// (a) pixels: compositor frames through the approach to the stop (and through the stop where the join is on screen):
// in the light cells of the band, no row at the join is darker than the paper above and below it
async function joinPixels(w, h, dpr) {
  const P = await open(HOME, w, h, dpr); const { page, ctx } = P;
  const st = await stopOf(page, '#solutions');
  const from = Math.max(0, Math.round(st.s0 - h + 80)), to = Math.round(st.s0 + (st.T > 70 ? 300 : 60));
  await scrollTo(page, from); await page.waitForTimeout(300);
  const frames = await cast(ctx, page, () => wheelThrough(page, from, to, 22));
  let checked = 0, bad = 0, worstF = '';
  for (const f of frames) {
    const y = st.at(f.sy); if (y < 70 || y > h - 12) continue;
    const sc = f.pw / w, R = Math.ceil(6 * sc), yc = Math.round(y * sc);
    const img = await raw(f.png, { left: 0, top: yc - R, width: Math.round(w * sc), height: 2 * R + 1 }), yd = R;
    const lum = (x, yy) => { const i = (yy * img.w + x) * 3; return (img.data[i] + img.data[i + 1] + img.data[i + 2]) / 3; };
    let light = 0, dark = 0;
    for (let x = 0; x < img.w; x++) {
      const a = lum(x, yd - R), b = lum(x, yd + R);
      if (a < 200 || b < 200) continue;
      light++;
      let m = 255; for (let yy = yd - R; yy <= yd + R; yy++) m = Math.min(m, lum(x, yy));
      if (m < Math.min(a, b) - 25) dark++;
    }
    if (light < 40) continue;
    checked++;
    if (dark > Math.max(24, light * 0.1)) { bad++; worstF = `scroll ${f.sy}: ${dark}/${light} columns`; }
  }
  report(`(a) no line at the join, frames ${w}x${h}@${dpr}x`, checked > 5 && !bad, `${checked} frames with the join over light cells, ${bad} with a line${worstF ? ' (' + worstF + ')' : ''}`);
  await P.close();
}

// ---------------------------------------------------------------------------------------------------------------
// (b) Nothing scripted holds the set: while the page scrolls through and past the stop, no script writes the style of
// the pinned set or its sections (and, where the browser drives the lift itself, of the heading and the row).
// Construction check: a position written from the scroll event lands a frame after the compositor drew that scroll.
async function noScriptedPin(url, focusSel, w, h, extra = []) {
  const P = await open(url, w, h); const { page } = P;
  const st = await stopOf(page, focusSel);
  await scrollTo(page, Math.max(0, st.s0 - h)); await page.waitForTimeout(200);
  await page.evaluate(({ focusSel, extra }) => {
    const f = document.querySelector(focusSel), set = f.parentElement;
    const els = new Set([set, ...set.children, f.querySelector('.scene__pin')].filter(Boolean));
    extra.forEach(s => document.querySelectorAll(s).forEach(e => els.add(e)));
    window.__muts = [];
    const mo = new MutationObserver(ms => ms.forEach(m => window.__muts.push((m.target.id || m.target.className || m.target.tagName) + ' ' + m.attributeName)));
    els.forEach(e => mo.observe(e, { attributes: true, attributeFilter: ['style', 'class'] }));
    window.__mo = mo;
  }, { focusSel, extra });
  await wheelThrough(page, Math.max(0, Math.round(st.s0 - h)), Math.round(st.s0 + st.L + h), 90);
  for (let y = Math.round(st.s0 + st.L + h); y > st.s0 - h; y -= 197) await scrollTo(page, y);   // and back up, other input
  const m = await page.evaluate(() => { window.__mo.disconnect(); return window.__muts; });
  report(`(b) no script moves the pinned set while scrolling (${url.replace(BASE, '') || '/'} ${w}x${h})`, m.length === 0, m.length ? `${m.length} writes, e.g. ${[...new Set(m)].slice(0, 4).join('; ')}` : 'set and sections untouched through the stop');
  await P.close();
}

// (b) frames: each frame, «Решения» stands exactly where that frame's scroll puts it (1:1 before and after the stop,
// still through it), «О компании» stays joined to it, and the heading stands where its lift puts it
async function framesFollowScroll(w, h, how) {
  const P = await open(HOME, w, h); const { page, ctx } = P;
  await page.addStyleTag({ content: 'canvas.glow{visibility:hidden!important}' });
  await addMarkers(page, [{ key: 'a', sel: '#solutions', top: Math.round(h * 0.45) }, { key: 'b', sel: '#about-short', bottom: 30 }, { key: 'c', sel: '#solutions .scene__head', top: 0, left: 14 }]);
  const st = await stopOf(page, '#solutions');
  // the heading's place against the section, as layout has it, every 8 px from a window before the stop to past it
  const lift = [];
  for (let y = Math.round(st.s0 - h); y <= st.s0 + 80; y += 8) { await scrollTo(page, y); const t = await markerTops(page); lift.push([y, t.c - t.a]); }
  const liftAt = sy => { if (sy <= lift[0][0]) return lift[0][1]; for (let i = 1; i < lift.length; i++) if (sy <= lift[i][0]) { const [y0, v0] = lift[i - 1], [y1, v1] = lift[i]; return v0 + (v1 - v0) * (sy - y0) / (y1 - y0); } return lift[lift.length - 1][1]; };
  await scrollTo(page, Math.round(st.s0 - h * 0.7)); await page.waitForTimeout(300);
  const t0 = await markerTops(page), sy0 = await page.evaluate(() => scrollY);
  const offA = t0.a - st.at(sy0), joinAB = t0.a - t0.b;
  const frames = await cast(ctx, page, async () => {
    if (how === 'keys') { for (let i = 0; i < 40; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(40); } }
    else await wheelThrough(page, Math.round(st.s0 - h * 0.7), Math.round(st.s0 + 400), 26);
  });
  let n = 0, badPin = 0, badJoin = 0, badHead = 0, worst = 0;
  for (const f of frames) {
    const { img, sc } = await strip(f.png, w);
    const a = findMarker(img, 'a', sc), b = findMarker(img, 'b', sc), c = findMarker(img, 'c', sc, 40);
    if (a == null) continue; n++;
    const d = Math.abs(a - (st.at(f.sy) + offA)); worst = Math.max(worst, d);
    if (d > 1) { badPin++; if (process.env.DEBUG) console.log('  frame sy', f.sy, 'marker', a.toFixed(2), 'model', (st.at(f.sy) + offA).toFixed(2), 's0', st.s0.toFixed(2)); }
    if (b != null && b > 64 && Math.abs((a - b) - joinAB) > 1) badJoin++;
    if (c != null && c > 64 && Math.abs((c - a) - liftAt(f.sy)) > 1.5) badHead++;
  }
  report(`(b) frames follow the scroll, ${w}x${h} by ${how}`, n > 10 && !badPin && !badJoin && !badHead, `${n} frames: «Решения» off its place in ${badPin} (worst ${worst.toFixed(2)}px), join open in ${badJoin}, heading off its lift in ${badHead}`);
  await P.close();
}

// ---------------------------------------------------------------------------------------------------------------
// (c) The nav pill: while the page scrolls through both ends of the stop nothing changes in the nav (no attribute,
// no node), it stays put in every frame, and no compositing layer of the nav or the pinned set comes or goes
// (canvases composite on their first paint and are left out)
async function navStable(w, h) {
  const P = await open(HOME, w, h); const { page, ctx } = P;
  await addMarkers(page, [{ key: 'd', sel: 'header.nav', top: 4, left: 2 }]);
  const st = await stopOf(page, '#solutions');
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('DOM.getDocument', { depth: -1 });
  const info = new Map(); let last = null; const changes = [];
  cdp.on('LayerTree.layerTreeDidChange', e => {
    if (!e.layers) return; e.layers.forEach(l => info.set(l.layerId, l));
    const ids = new Set(e.layers.map(l => l.layerId));
    if (last) { [...ids].filter(i => !last.has(i)).forEach(i => changes.push(['+', i])); [...last].filter(i => !ids.has(i)).forEach(i => changes.push(['-', i])); }
    last = ids;
  });
  const runs = [[st.s0 - h / 2, st.s0 + h / 2], [st.s0 + st.L - h / 2, st.s0 + st.L + h / 2]].map(r => r.map(Math.round));
  await scrollTo(page, Math.max(0, runs[0][0])); await page.waitForTimeout(300);
  await cdp.send('LayerTree.enable'); await page.waitForTimeout(300);
  await page.evaluate(() => { window.__nav = []; const n = document.querySelector('header.nav'); window.__navmo = new MutationObserver(ms => ms.forEach(m => { if (!(m.target.classList && m.target.classList.contains('zbs-test-marker'))) window.__nav.push(m.type + ' ' + (m.attributeName || '')); })); window.__navmo.observe(n, { attributes: true, childList: true, subtree: true }); });
  let frames = [];
  for (const [a, b] of runs) frames = frames.concat(await cast(ctx, page, () => wheelThrough(page, Math.max(0, a), b, 30), 300));
  const navM = await page.evaluate(() => { window.__navmo.disconnect(); return window.__nav; });
  await cdp.send('LayerTree.disable');
  // the layers that came or went: which element, and is it the nav or in the set
  const bad = [];
  for (const [sgn, id] of changes) {
    const l = info.get(id); if (!l || !l.backendNodeId) continue;
    let n; try { n = (await cdp.send('DOM.describeNode', { backendNodeId: l.backendNodeId })).node; } catch { continue; }
    if (n.nodeName === 'CANVAS') continue;
    const where = await cdp.send('DOM.resolveNode', { backendNodeId: l.backendNodeId }).then(r => cdp.send('Runtime.callFunctionOn', { objectId: r.object.objectId, functionDeclaration: 'function(){return !!(this.closest && (this.closest("header.nav") || this.closest(".pinset__set") || this.closest("[data-pinset]")))}', returnByValue: true })).then(r => r.result.value).catch(() => false);
    if (where) bad.push(sgn + n.nodeName + (n.attributes ? '.' + (n.attributes[n.attributes.indexOf('class') + 1] || '') : ''));
  }
  let prev = null, moved = 0, seen = 0;
  for (const f of frames) { const { img, sc } = await strip(f.png, w); const y = findMarker(img, 'd', sc); if (y == null) continue; seen++; if (prev != null && Math.abs(y - prev) > 0.01) moved++; prev = y; }
  report(`(c) nav pill still through the stop ends ${w}x${h}`, !navM.length && !bad.length && seen > 10 && !moved, `${seen} frames, nav moved in ${moved}; ${navM.length} nav mutations; layers of nav/set added or dropped: ${bad.length ? bad.join(', ') : 0}`);
  await P.close();
}

// ---------------------------------------------------------------------------------------------------------------
// (d) The «О компании» text that peeks out above the pinned «Решения» (a window taller than the panel) is still,
// pixel for pixel, in every frame while the carousel moves — by vertical wheel and by a sideways swipe — and the
// script does not rewrite its place
async function aboutTextStill(w, h) {
  const P = await open(HOME, w, h); const { page, ctx } = P;
  await page.addStyleTag({ content: 'canvas.glow{visibility:hidden!important}' });
  const st = await stopOf(page, '#solutions');
  if (st.T < 100) { report(`(d) «О компании» text still while the carousel moves ${w}x${h}`, false, 'window not taller than the panel: nothing peeks out'); await P.close(); return; }
  await scrollTo(page, Math.round(st.s0 + 200)); await page.waitForTimeout(300);
  await page.evaluate(() => { window.__tx = []; const t = document.querySelector('#about-short > .wrap'); window.__txmo = new MutationObserver(ms => ms.forEach(m => window.__tx.push(m.attributeName))); window.__txmo.observe(t, { attributes: true }); });
  const frames = await cast(ctx, page, async () => {
    for (let i = 0; i < 30; i++) { await page.mouse.wheel(0, 24); await page.waitForTimeout(16); }
    for (let i = 0; i < 30; i++) { await page.mouse.wheel(30, 0); await page.waitForTimeout(16); }
    for (let i = 0; i < 30; i++) { await page.mouse.wheel(-30, 0); await page.waitForTimeout(16); }
  });
  const tx = await page.evaluate(() => { window.__txmo.disconnect(); return window.__tx; });
  // rows between the nav and «Решения»: «О компании»'s lower part
  const y0 = 64, y1 = Math.floor(st.T) - 4;
  let ref = null, n = 0, diff = 0, worst = 0;
  for (const f of frames) {
    if (f.sy <= st.s0 + 2 || f.sy >= st.s0 + st.L - 2) continue;
    const sc = f.pw / w, img = await raw(f.png, { left: 0, top: Math.round(y0 * sc), width: Math.round(w * sc), height: Math.round((y1 - y0) * sc) });
    const crop = img.data;
    n++;
    if (!ref) { ref = Buffer.from(crop); continue; }
    let m = 0; for (let i = 0; i < crop.length; i++) { const d = Math.abs(crop[i] - ref[i]); if (d > m) m = d; }
    worst = Math.max(worst, m); if (m > 2) diff++;
  }
  report(`(d) «О компании» text still while the carousel moves ${w}x${h}`, n > 10 && !diff && !tx.length, `${n} frames in the stop, ${diff} differ from the first (max channel diff ${worst}); ${tx.length} writes to the text's place`);
  await P.close();
}

// ---------------------------------------------------------------------------------------------------------------
// §3.11 The home hero fills the window: its screen-tall part (the hero less the band under «О компании») is the
// window's height at every size — also on a frame three times taller than wide, where the prototype's canvas-only
// rule fixed it at 900px
async function heroFills(w, h) {
  const P = await open(HOME, w, h); const { page } = P;
  const r = await page.evaluate(() => {
    const hero = document.querySelector('.hero--home'), band = parseFloat(getComputedStyle(hero).marginBottom) * -1;
    return { vh: window.innerHeight, top: hero.getBoundingClientRect().top, screen: hero.getBoundingClientRect().height - band };
  });
  const ok = Math.abs(r.top) < 0.5 && Math.abs(r.screen - r.vh) < 1;
  report(`§3.11 home hero fills the window ${w}x${h}`, ok, `window ${r.vh}px, hero's screen part ${r.screen.toFixed(1)}px`);
  await P.close();
}

// ---------------------------------------------------------------------------------------------------------------
// Mechanics against the prototype's reference render (optional second argument: the reference base, e.g.
// http://localhost:8801 serving Main.html / about.html): with nothing fixed but the defects, the home page's sections,
// heading and cards stand where the reference has them at every sampled scroll point (the stop, the lift, the
// carousel's travel); on «О нас» the stop's length and the row's travel are the reference's (its section heights
// differ with the font, so its absolute places are not compared)
const REF = (process.argv[3] || '').replace(/\/$/, '');
async function sample(url, w, h, ys) {
  const P = await open(url, w, h); const out = [];
  for (const y of ys) {
    await scrollTo(P.page, y); await frame2(P.page);
    out.push(await P.page.evaluate(() => {
      const R = (s, k) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return +r[k].toFixed(1); };
      return { sy: Math.round(scrollY), about: R('#about-short', 'top'), sol: R('#solutions', 'top'), cl: R('#clients', 'top'), head: R('#solutions h2', 'top'), s0: R('#sc-track .slot', 'left'), s8: R('#sc-track .slot:last-child', 'left'),
        sp: (document.querySelector('.pinset__sp') || {}).offsetHeight, ht: R('#hist-track li', 'left') };
    }));
  }
  await P.close(); return out;
}
async function mechanics(w, h, ys) {
  const A = await sample(REF + '/Main.html', w, h, ys), B = await sample(HOME, w, h, ys);
  let worst = 0, at = '';
  A.forEach((a, i) => { for (const k of ['about', 'sol', 'cl', 'head', 's0', 's8']) { if (a[k] == null || B[i][k] == null) continue; const d = Math.abs(a[k] - B[i][k]); if (d > worst) { worst = d; at = `${k} at scroll ${a.sy}: ${a[k]} vs ${B[i][k]}`; } } });
  report(`mechanics = reference, home ${w}x${h}`, worst <= 0.6, `${ys.length} scroll points, worst ${worst.toFixed(1)}px${at ? ' (' + at + ')' : ''}`);
}
async function mechanicsAbout(w, h) {
  const ys = [0, 400, 800, 1200, 1600, 2000, 2400, 3000];
  const A = await sample(REF + '/about.html', w, h, ys), B = await sample(ABOUT, w, h, ys);
  const endA = Math.min(...A.map(a => a.ht)), endB = Math.min(...B.map(b => b.ht));
  report(`mechanics = reference, «Наш путь» ${w}x${h}`, A[0].sp === B[0].sp && Math.abs(endA - endB) <= 0.6, `stop length ${A[0].sp} / ${B[0].sp}px, row's end ${endA} / ${endB}px`);
}

// (10.12, found in WebKit on the live site) The snap path of Safari and Firefox — a grid of proximity snap points
// around the pinned set — must not trap a slow wheel: 40px steps with a pause after each reach the very bottom (the
// form and the footer) and come back to the very top. Run in Chromium with a Safari user agent, which takes the same
// snap path (Chromium snaps a wheel scroll that comes to rest just as WebKit does).
const SAFARI_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
async function slowWheelFree(url, w, h, name) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, userAgent: SAFARI_UA });
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'userAgentData', { get: () => undefined }));
  const page = await ctx.newPage();
  try {
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts && document.fonts.ready);
    await page.waitForTimeout(1200);
    await page.mouse.move(w / 2, h / 2);
    const max = await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight);
    const snap = await page.evaluate(() => document.documentElement.classList.contains('snap-y'));
    const go = async dir => {
      let last = dir > 0 ? -1 : 1e9, still = 0;
      for (let i = 0; i < 600; i++) {
        await page.mouse.wheel(0, 40 * dir); await page.waitForTimeout(220);
        const y = await page.evaluate(() => scrollY);
        if (dir > 0 ? y >= max - 1 : y <= 0) return { ok: true, y };
        if (dir > 0 ? y <= last : y >= last) { if (++still > 4) return { ok: false, y }; } else still = 0;
        last = y;
      }
      return { ok: false, y: last };
    };
    const down = await go(1), up = await go(-1);
    report(`slow wheel is never trapped by the snap grid, ${name} ${w}x${h}`, snap && down.ok && up.ok,
      `snap path ${snap ? 'on' : 'OFF'}; down ${down.ok ? 'reached ' + max : 'stuck at ' + down.y}; up ${up.ok ? 'reached 0' : 'stuck at ' + up.y}`);
  } finally { await ctx.close(); }
}

const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const run = async (id, fn) => { if (only && !only.test(id)) return; try { await fn(); } catch (e) { report(id, false, 'error: ' + (e && e.message || e)); } };

await run('hero', async () => { for (const [w, h] of [[1440, 900], [1440, 1300], [390, 844], [1024, 768], [800, 2600]]) await heroFills(w, h); });
await run('join', async () => {
  for (const [w, h] of [[1440, 900], [1440, 1300], [1160, 1350]]) await joinGeometry(w, h);
  for (const [w, h] of [[1440, 900], [2560, 1440]]) await joinGeometry(w, h, { url: ABOUT, upper: '#history', lower: '#clients', focus: '#history', name: '«Наш путь» → «Наши клиенты»' });
});
await run('joinpx', async () => { await joinPixels(1440, 900, 1); await joinPixels(1440, 900, 2); await joinPixels(1160, 1350, 1.25); });
await run('noscript', async () => {
  await noScriptedPin(HOME, '#solutions', 1440, 900);
  await noScriptedPin(HOME, '#solutions', 1440, 1300, ['#solutions .scene__head', '#sc-track']);
  await noScriptedPin(ABOUT, '#history', 1440, 900);
});
await run('frames', async () => { await framesFollowScroll(1440, 1300, 'wheel'); await framesFollowScroll(1440, 1300, 'keys'); });
await run('nav', async () => { await navStable(1440, 900); await navStable(1920, 1080); });
await run('text', async () => { await aboutTextStill(1160, 1350); });
await run('trap', async () => { await slowWheelFree(HOME, 1440, 900, 'home'); await slowWheelFree(HOME, 1024, 768, 'home'); await slowWheelFree(ABOUT, 1440, 900, 'about'); });

if (REF) await run('ref', async () => {
  await mechanics(1440, 900, [0, 600, 1200, 1389, 1500, 2500, 3500, 4533, 4700, 5200]);
  await mechanics(1440, 1300, [0, 900, 1385, 1500, 1650, 1691, 2500, 4835, 5000]);
  await mechanics(2560, 1440, [0, 1000, 1500, 2000, 3000, 4000, 5000]);
  await mechanicsAbout(1440, 900);
});

await browser.close();
const failed = results.filter(r => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
