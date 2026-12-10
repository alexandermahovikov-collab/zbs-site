import { DCLogic } from './dc.js';

export class Component extends DCLogic {
  // (30.11, Alexandr: «the reaction to the scroll must be thought through anew; remove all springs and easings for now,
  // I will look at how it reacts and we go from there») One switch for every eased reaction to the scroll: the
  // solutions scene's spring and its sideways run-in / run-out around the stop, the stop's slow-in / slow-out (pinset
  // E), and in «Наш путь» the cards' spring, the smoothing of the wheel and the eased stop. Off: the rows follow the
  // scroll 1:1 and the stops start and end at once. The eased code stays, behind this switch
  get ease() { return false; }
  // (30.11, Alexandr: «the moment the vertical page scroll turns into the carousel's sideways scroll: the page stops
  // dead and the carousel flies off — very disorienting»; he chose variant 1 of three: «a turn instead of a stop»)
  // The motion turns a corner instead of stopping: over 2·E px of scroll on the way into the solutions stop the set's
  // vertical speed falls linearly from 1 to 0 while the row's sideways speed rises from 0 to 1 by the same amount, so
  // the two always add up to the finger's speed; the mirror on the way out. One curve drives both (pinset's G: the set
  // moves by G(raw), the row by raw − G(raw)), so they cannot drift apart; no spring — the row follows the finger.
  // The row moves 1 px per 1 px of scroll (was 0.87). Only the solutions scene; «Наш путь» keeps ease off
  // (30.11, later, Alexandr: «I don't like it. Put it back as it was and we go from there again») Off: back to the
  // plain stop of 30.11 (no springs, no easings, the row 0.87 px per px of scroll); the code stays behind this switch
  get turn() { return false; }
  // (30.11, Alexandr: «Safari works great; in the built-in browser it flies on — fix it») Chromium (Chrome, Edge, the
  // Claude app's built-in browser) does not hold a scroll-snap-stop mark against a wheel or trackpad gesture, so there
  // the solutions stop's detents are scripted (scene: glide), and the snap marks are not set. WebKit and Firefox keep
  // the browser's own marks
  get chromium() {
    const b = navigator.userAgentData && navigator.userAgentData.brands;
    return !!(b && b.some(x => /Chromium/.test(x.brand))) || /Chrome\/|Chromium\//.test(navigator.userAgent);
  }
  componentDidMount() {
    this.fx = []; this.off = []; this.raf = 0; this.dead = false; this.tms = [];
    this.wire();
    this.go(0);
  }
  componentWillUnmount() {
    this.dead = true; clearTimeout(this.tm); cancelAnimationFrame(this.raf); (this.tms || []).forEach(t => clearTimeout(t));
    this.fx.forEach(f => f.destroy()); this.off.forEach(f => f());
  }
  on(t, ev, fn, o) { t.addEventListener(ev, fn, o); this.off.push(() => t.removeEventListener(ev, fn, o)); }
  later(fn, ms) { const t = setTimeout(() => { if (!this.dead) fn(); }, ms); this.tms.push(t); return t; }
  form(reduce) {
    // (20.11, Alexandr) the canvas «Обсудим вашу задачу Emil», artboard «один столбец». Reward early, punish late: an
    // error appears when a field is left (or after a failed send) and goes on the very keystroke that fixes it; the
    // passed field gets a quiet tick. «Задача» and «Телефон» are optional. Sending is played in the prototype:
    // busy → done → the confirmation in the same cell; «Отправить ещё одну» brings the empty form back.
    document.querySelectorAll('[data-stage]').forEach(stage => {
      const f = stage.querySelector('form[data-form]'), done = stage.querySelector('[data-done]');
      if (!f || !done) return;
      const send = f.querySelector('[data-send]'), st = f.querySelector('[data-form-status]');
      const req = Array.from(f.querySelectorAll('[data-req]'));
      const ta = f.querySelector('textarea');
      let tried = false, busy = false;
      const wrapOf = inp => inp.closest('.field');
      const isBad = inp => {
        const v = inp.value.trim();
        if (!v) return true;
        return inp.type === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);
      };
      const errOf = inp => document.getElementById(inp.getAttribute('aria-describedby'));
      const show = inp => {
        const bad = isBad(inp), w = wrapOf(inp), err = errOf(inp), empty = !inp.value.trim();
        inp.setAttribute('aria-invalid', bad ? 'true' : 'false');
        w.classList.toggle('is-bad', bad); w.classList.toggle('is-ok', !bad);
        // the text stays while the row closes, so the words do not vanish before the row has gone
        if (err && bad) err.textContent = (!empty && inp.getAttribute('data-bad')) || inp.getAttribute('data-req');
        else if (err) this.later(() => { if (!w.classList.contains('is-bad')) err.textContent = ''; }, 240);
        return bad;
      };
      const clear = inp => { const w = wrapOf(inp), err = errOf(inp); inp.removeAttribute('aria-invalid'); w.classList.remove('is-bad', 'is-ok'); if (err) err.textContent = ''; };
      req.forEach(inp => {
        this.on(inp, 'blur', () => { if (tried || inp.value.trim()) show(inp); });
        this.on(inp, 'input', () => {
          const w = wrapOf(inp);
          if (w.classList.contains('is-bad')) show(inp);
          else if (w.classList.contains('is-ok') && isBad(inp)) w.classList.remove('is-ok');
        });
      });
      // the task field grows with the text instead of scrolling inside itself
      if (ta) this.on(ta, 'input', () => { ta.style.height = 'auto'; ta.style.height = Math.max(132, ta.scrollHeight + 2) + 'px'; });
      this.on(f, 'submit', e => {
        // prototype: nothing is sent anywhere; the states below stand for the real request
        e.preventDefault();
        if (busy) return;
        tried = true;
        let first = null;
        req.forEach(inp => { if (show(inp) && !first) first = inp; });
        if (first) {
          first.focus({ preventScroll: false });
          if (st) st.textContent = 'Проверьте поля, отмеченные красным.';
          // a short shake of the first wrong field says «here», once; no movement for reduced motion
          if (!reduce && first.animate) first.animate(
            [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(-2px)' }, { transform: 'translateX(0)' }],
            { duration: 280, easing: 'cubic-bezier(.23,1,.32,1)' });
          return;
        }
        busy = true;
        if (st) st.textContent = 'Отправляем заявку.';
        send.setAttribute('data-state', 'busy'); send.setAttribute('aria-disabled', 'true');
        this.later(() => {
          send.setAttribute('data-state', 'done');
          this.later(() => {
            const name = f.elements.name.value.trim().split(/\s+/)[0], mail = f.elements.email.value.trim();
            done.querySelector('[data-done-hi]').textContent = name ? 'Спасибо, ' + name + '.' : 'Спасибо.';
            done.querySelector('[data-done-mail]').textContent = mail ? 'на ' + mail : 'вам';
            stage.setAttribute('data-state', 'sent');
            f.setAttribute('inert', ''); done.removeAttribute('aria-hidden');
            if (st) st.textContent = 'Заявка отправлена.';
            const again = done.querySelector('[data-again]');
            this.later(() => again.focus({ preventScroll: true }), 140);
          }, 520);
        }, 1100);
      });
      this.on(done.querySelector('[data-again]'), 'click', () => {
        f.reset(); req.forEach(clear); tried = false; busy = false;
        if (ta) ta.style.height = '';
        if (st) st.textContent = '';
        send.setAttribute('data-state', 'idle'); send.removeAttribute('aria-disabled');
        f.removeAttribute('inert'); done.setAttribute('aria-hidden', 'true');
        stage.setAttribute('data-state', 'form');
        f.elements.task.focus({ preventScroll: true });
      });
    });
  }
  enter(reduce) {
    // the section arrives once, when it is first seen: heading, fields and contacts rise 10px in a short cascade.
    // Additive: the content is visible by default, the entrance only plays over it and never blocks typing
    const sec = document.getElementById('cta');
    if (!sec || reduce || !window.IntersectionObserver || !sec.animate) return;
    const items = Array.from(sec.querySelectorAll('[data-in]'));
    const io = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return;
      io.disconnect();
      items.forEach((el, i) => el.animate(
        [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 420, delay: i * 45, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' }));
    }, { rootMargin: '0px 0px -120px 0px' });
    io.observe(sec);
    this.off.push(() => io.disconnect());
  }
  themes() {
    // P17: the effects in P3's colours (blueprint: white line, brand-yellow activity; tracing sheet: ink line,
    // brand-blue activity), through P3's theme layer; text inside the effects is the site font (10.11: no monospace; 10.12: Alegreya Sans)
    const mono = '"Alegreya Sans", "Segoe UI", Calibri, sans-serif';
    const bp = { ink:'#EAF2F8', hot:'#EEBA44', ground:null, paper:'#0A4677', paper2:'#0E5285', paper3:'#155F98', inkGain:1.3, hotGain:1, weight:1.15, dot:1, mono };
    const deep = { ink:'#EAF2F8', hot:'#EEBA44', ground:null, paper:'#06345B', paper2:'#0A4272', paper3:'#105087', inkGain:1.35, hotGain:1, weight:1.15, dot:1, mono };
    const sheet = { ink:'#0D2131', hot:'#055D9E', ground:null, paper:'#EDF1F3', paper2:'#E2E8EC', paper3:'#CFD9E0', inkGain:1.05, hotGain:1, weight:1.1, dot:1, mono };
    // the square bands between a tracing-sheet section and a blueprint one: blueprint squares, yellow flashes
    const seam = { ink:'#0A4677', hot:'#EEBA44', ground:'#EDF1F3', paper:'#EDF1F3', paper2:'#E2E8EC', paper3:'#CFD9E0', inkGain:1, hotGain:1, weight:1, dot:1, mono };
    return { bp, deep, sheet, seam, night:bp, card:bp, live:bp, paper:sheet, seamDark:seam };
  }
  go(n) {
    if (this.dead) return;
    const boxes = document.querySelectorAll('[data-fx]');
    if (!window.ZbsFx) { if (n < 200) this.tm = setTimeout(() => this.go(n + 1), 50); return; }
    const TH = this.themes();
    boxes.forEach(b => {
      const o = JSON.parse(b.getAttribute('data-opts') || '{}');
      if (typeof o.theme === 'string') o.theme = TH[o.theme];
      const tid = b.getAttribute('data-fx-text');
      let textEl = tid ? document.getElementById(tid) : null;
      // (22.11) the solution heroes: on a wide screen the effect is laid out beside the text block (fx.js text mode),
      // on a narrow one it fills the field (decor) as before
      const side = b.getAttribute('data-fx-side');
      if (side && window.innerWidth >= 1024) { textEl = document.getElementById(side); if (textEl) o.decor = false; }
      // (10.11) the home hero's sphere: big, its top running off the screen. (19.11) Its bottom no longer follows the
      // button: it sits on the hero's last line of content — the bottom of the vendor row — so it keeps the same
      // inset from the hero's bottom edge as the content does
      if (b.getAttribute('data-fx') === 'sphere' && b.closest('.hero')) {
        const hero = b.closest('.hero'), last = hero.querySelector('.vend__view');
        const topIn = el => { let y = 0; while (el && el !== hero) { y += el.offsetTop; el = el.offsetParent; } return y; };
        const vend = hero.querySelector('.vend'), text = hero.querySelector('.hero__text'), hw = hero.querySelector(':scope > .wrap');
        o.place = (W, H) => {
          // the visible sphere shows 70% of its height above that line, so its top runs well off the screen.
          // The effect draws in perspective (camera at 3.2 radii): its outline is 1/sqrt(1-1/3.2²) ≈ 1.053 × R
          const bottom = last ? Math.min(H, topIn(last) + last.offsetHeight) : H;
          // on a narrow screen the same rule would make the sphere a dot field wider than two phones: there it is
          // held at 1.6 screen widths across: its top tucks under the bar, its sides run off the screen
          const Rv1 = Math.min(bottom / (2 * 0.70), W * 0.8), cy1 = bottom - Rv1;
          // (20.11, Alexandr: «when the page is taller than it is wide it looks bad; while it is wider, keep everything
          // as it is; when it is taller, work out a logical change of size and position») On a landscape screen the
          // sphere is as wide as the screen allows and its top runs off the screen, the text standing on its lower part.
          // On a portrait screen it becomes a whole globe instead: no wider than 92% of the screen (its sides in view,
          // as on a landscape screen), between the bar and the title — centred in that space, the title overlapping
          // at most its lower quarter (on a short phone more: the globe keeps at least 60% of the width). Between square and 1.3 times taller than wide the one turns into the other
          // smoothly (no jump while a window is resized); wider than tall nothing changes. The hero's height here is
          // the content's (the hero runs on under the cube band below it)
          const Hc = vend ? topIn(vend) + vend.offsetHeight : bottom, a = Hc / Math.max(1, W);
          if (a <= 1 || !text) return { cx: W / 2, cy: cy1, R: Rv1 / 1.053 };
          const yTop = hw ? parseFloat(getComputedStyle(hw).paddingTop) || 0 : 0, tTop = topIn(text);
          const A = Math.max(1, tTop - yTop), D = Math.min(0.92 * W, Math.max(A / 0.75, 0.6 * W)); // on a short phone the title may cover more of it, the globe stays at least 60% of the width
          const top = yTop + Math.max(0, A - 0.75 * D) / 2, Rv2 = D / 2;
          // (20.11, Alexandr: «when the page gets really narrow and tall, at some point it is more logical to centre the
          // globe between the title and the top bar, not on the screen») Once the whole globe fits between the bar and
          // the title with room to spare, its centre moves to the middle of that gap: from a gap 1.05 times the globe's
          // diameter (the 820×1180 tablet stays as it is) to 1.35 times, smoothly
          const nav = document.querySelector('header.nav'), barB = nav ? nav.offsetHeight : yTop, G = tTop - barB;
          let u = Math.min(1, Math.max(0, (G / D - 1.05) / 0.3)); u = u * u * (3 - 2 * u);
          const cy2 = (top + Rv2) * (1 - u) + (barB + G / 2) * u;
          let t = Math.min(1, (a - 1) / 0.3); t = t * t * (3 - 2 * t);
          let Rv = Rv1 + (Rv2 - Rv1) * t, cy = cy1 + (cy2 - cy1) * t;
          // (22.11, Alexandr: «on the phone the sphere on the home page is too small, make it bigger») On a phone the
          // globe held inside the screen came out 60–83% of its width (60% on a short phone, where the title leaves it
          // little room). There it is now 1.2 screen widths across, its sides running off the screen as on a wide
          // screen, its top just under the bar; the title stands on its lower part. From 440px wide down it is fully
          // this, up to 560px it eases back into the rule above (tablets unchanged)
          let ph = Math.min(1, Math.max(0, (560 - W) / 120)) * t; ph = ph * ph * (3 - 2 * ph);
          if (ph > 0) { const R3 = 0.6 * W, cy3 = barB + 12 + R3; Rv += (R3 - Rv) * ph; cy += (cy3 - cy) * ph; }
          return { cx: W / 2, cy, R: Rv / 1.053 };
        };
      }
      if (b.classList.contains('band--ground')) o.light = b.__light || (b.__light = document.createElement('canvas'));
      const ac = b.getAttribute('data-anchors');
      if (ac) {
        o.anchors = () => {
          const r = b.getBoundingClientRect(), cols = [], [colSel, tgtSel] = ac.split('|');
          document.querySelectorAll(colSel).forEach(el => { const q = el.getBoundingClientRect(); cols.push(q.left - r.left + 6); });
          const t = document.querySelector(tgtSel); const tq = t ? t.getBoundingClientRect() : r;
          return { cols, target: tq.left - r.left + 6 };
        };
      }
      try { this.fx.push(window.ZbsFx.mount(b, b.querySelector('canvas'), textEl, b.getAttribute('data-fx'), o)); } catch (e) { console.error(e); }
    });
    this.scene();
    this.history();
    this.clSide();
    this.msFloat();
  }
  wire() {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    // (21.11, night, Alexandr: «look at the whole site from a phone, find the problems and update the resizing logic»)
    // A display heading never runs past its box: when its longest word does not fit (on a phone «Телекоммуникационное»
    // in the hero ran 160px past the screen), its size steps down 5% at a time, to ~half at most, until it fits —
    // headings are never hyphenated. Again on resize and once the fonts are in
    const fitEls = [...document.querySelectorAll('.hx, .h1, .h2, .statement')];
    const fit = () => fitEls.forEach(el => {
      el.style.fontSize = '';
      for (let k = 0, f = 0; k < 14 && el.scrollWidth > el.clientWidth + 1; k++) {
        f = (f || parseFloat(getComputedStyle(el).fontSize)) * 0.95; el.style.fontSize = f.toFixed(2) + 'px';
      }
    });
    fit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!this.dead) fit(); });
    let fitT = 0; this.on(window, 'resize', () => { clearTimeout(fitT); fitT = setTimeout(fit, 120); });
    // (28.11, Alexandr) the solution header's dark gradient (css .hero--sol::before), centred on the title's top-left
    // corner. It is a flat pad with a soft rim, not a fade from a point: the whole content — the title's and the lead's
    // lines, the button and each vendor logo — lies on its flat part (inside RG_F of the radius), and it fades out over
    // the last part beyond. The ellipse keeps the content's proportions (W × H, from the corner to the content's
    // farthest right and lowest edges) and is scaled until the farthest content corner sits at RG_F
    const RG_F = 0.5625; // (28.11) .72 → .5625: the solid part as before, the rim twice as long
    const rgSize = () => document.querySelectorAll('.hero--sol').forEach(h => {
      const hb = h.getBoundingClientRect(), t = h.querySelector('#h1'); if (!t) return;
      const g = document.createRange(); g.selectNodeContents(t);
      const q0 = g.getClientRects()[0] || t.getBoundingClientRect(), x0 = q0.left - hb.left, y0 = q0.top - hb.top;
      // (28.11, Alexandr: «it goes too far right — drop the 20% increase») the solid part reaches right exactly to the
      // right edge of the widest piece of text (the title's and the lead's lines, the button; the vendor logos left out,
      // as asked at first) and down to the lowest content (the logos included); the rim fades beyond both
      let wR = 0, hB = 0;
      const lines = el => { if (!el) return; const r = document.createRange(); r.selectNodeContents(el); for (const q of r.getClientRects()) { wR = Math.max(wR, q.right); hB = Math.max(hB, q.bottom); } };
      h.querySelectorAll('#h1, .hx-lead').forEach(lines);
      h.querySelectorAll('.actions > *').forEach(el => { const q = el.getBoundingClientRect(); wR = Math.max(wR, q.right); hB = Math.max(hB, q.bottom); });
      h.querySelectorAll('.hvend li').forEach(el => { const q = el.getBoundingClientRect(); if (q.height) hB = Math.max(hB, q.bottom); });
      const W = Math.max(wR - hb.left - x0, 1), H = Math.max(hB - hb.top - y0, 1);
      h.style.setProperty('--rg-x', Math.round(x0) + 'px'); h.style.setProperty('--rg-y', Math.round(y0) + 'px');
      // the rim must have faded out by the header's bottom, or the pad would stop there in a hard step
      h.style.setProperty('--rg-w', Math.round(W / RG_F) + 'px'); h.style.setProperty('--rg-h', Math.round(Math.min(H / RG_F, hb.height - y0)) + 'px');
    });
    rgSize(); setTimeout(() => { if (!this.dead) rgSize(); }, 1400); // again once the text has risen into place (.enter)
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!this.dead) rgSize(); });
    let rgT = 0; this.on(window, 'resize', () => { clearTimeout(rgT); rgT = setTimeout(rgSize, 100); });
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => rgSize()); document.querySelectorAll('.hero--sol').forEach(h => ro.observe(h)); this.off.push(() => ro.disconnect()); }
    // (28.11) Safari on a phone shows :active (the menus' press) only on a page that listens to touches
    this.on(document, 'touchstart', () => {}, { passive: true });
    // (20.11) the menu under the toggle (below 1240px): it opens out of the bar over the solutions menu's scrim;
    // the scrim, Esc, a link or growing the window past the toggle close it
    const tg = document.querySelector('.nav__toggle'), mnav = document.getElementById('mnav'), mScrim = document.querySelector('.scrim');
    // (21.11) one glass for bar and menu: the bar's backdrop layer grows by the open menu's height (css --drop)
    const navEl = document.querySelector('header.nav');
    const drop = el => { if (!navEl) return; const inn = el && el.firstElementChild; const h = inn ? Math.min(inn.scrollHeight, window.innerHeight - navEl.offsetHeight) : 0; navEl.style.setProperty('--drop', Math.max(0, Math.round(h)) + 'px'); };
    const menuOpen = () => document.documentElement.classList.contains('nav-open');
    const setMenu = open => {
      document.documentElement.classList.toggle('nav-open', open);
      if (mScrim) mScrim.classList.toggle('is-open', open);
      if (tg) { tg.setAttribute('aria-expanded', open ? 'true' : 'false'); tg.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню'); }
      if (mnav) { if (open) mnav.removeAttribute('inert'); else mnav.setAttribute('inert', ''); if (open) { const i = mnav.querySelector('.mnav__in'); if (i) i.scrollTop = 0; } }
      drop(open ? mnav : null);
    };
    if (mnav) mnav.setAttribute('inert', '');
    if (tg) this.on(tg, 'click', () => setMenu(!menuOpen()));
    if (mScrim) this.on(mScrim, 'click', () => { if (menuOpen()) setMenu(false); });
    if (mnav) mnav.querySelectorAll('a').forEach(a => this.on(a, 'click', () => setMenu(false)));
    this.on(document, 'keydown', e => { if (e.key === 'Escape' && menuOpen()) { setMenu(false); if (tg) tg.focus(); } });
    const wideMq = matchMedia('(min-width:1240px)');
    const wideOff = () => { if (wideMq.matches && menuOpen()) setMenu(false); };
    this.on(window, 'resize', () => { if (menuOpen()) drop(mnav); });
    if (wideMq.addEventListener) { wideMq.addEventListener('change', wideOff); this.off.push(() => wideMq.removeEventListener('change', wideOff)); }
    const solBtn = document.querySelector('.nav__sol'), fly = document.getElementById('flyout'), scrim = document.querySelector('.scrim'), bar = document.querySelector('.nav');
    if (solBtn && fly && scrim && bar) {
      let openedAt = 0;
      const set = open => {
        [fly, solBtn].forEach(el => el.classList.toggle('is-open', open));
        bar.classList.toggle('is-fly', open);
        if (!menuOpen()) drop(open ? fly : null);
        if (!menuOpen()) scrim.classList.toggle('is-open', open);
        solBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      };
      const isOpen = () => fly.classList.contains('is-open');
      // the one column starts under the word «Решения»
      // (21.11) measured from the menu's own left edge (on «Главная Wide» the bar is a pill, not the screen's width)
      const place = () => fly.style.setProperty('--fly-x', Math.round(solBtn.getBoundingClientRect().left - fly.getBoundingClientRect().left) + 'px');
      const open = () => { if (!isOpen()) { openedAt = Date.now(); place(); set(true); } };
      this.on(solBtn, 'mouseenter', open);
      this.on(fly, 'mouseenter', open);
      // a tap fires mouseenter and click together: the click right after an open must not close it again
      this.on(solBtn, 'click', () => { if (isOpen() && Date.now() - openedAt < 350) return; place(); set(!isOpen()); if (isOpen()) openedAt = Date.now(); });
      this.on(bar, 'mouseleave', () => set(false));
      this.on(scrim, 'click', () => { if (isOpen()) set(false); });
      fly.querySelectorAll('a').forEach(x => this.on(x, 'click', () => set(false)));
    }
    // language switch: RU is the only text so far; the buttons only show the state
    document.querySelectorAll('.lang').forEach(g => g.querySelectorAll('button').forEach(bt => this.on(bt, 'click', () => {
      document.querySelectorAll('.lang button').forEach(x => x.setAttribute('aria-pressed', x.textContent === bt.textContent ? 'true' : 'false'));
    })));
    // the form «Обсудим вашу задачу» (20.11: the «один столбец» artboard of «Обсудим вашу задачу Emil»)
    this.form(reduce); this.enter(reduce);
    // hero (10.11): the text lets the pointer through to the effect; over the button and the link the moves are
    // handed on to the effect too, so it answers the hand everywhere in the section
    document.querySelectorAll('.hero').forEach(h => {
      const host = h.querySelector('.fx-host');
      if (!host) return;
      h.querySelectorAll('.hero__text a, .hero__text button').forEach(el => this.on(el, 'pointermove', e => {
        host.dispatchEvent(new PointerEvent('pointermove', { clientX:e.clientX, clientY:e.clientY, pointerId:e.pointerId, pointerType:e.pointerType, bubbles:false }));
      }));
    });
    // the moving ground on every blue and light-blue section (P17 10.11), see glow() below
    const glow = this.glow(reduce);
    // (19.11, Alexandr: «a seam in the noise» between the cubes and the scene) the grain tiles are laid in page
    // coordinates: each layer's tiles are shifted by its own top, so neighbouring sections share one lattice and
    // join without a seam. The pinned scene panel is measured by its unpinned wrapper
    {
      const anchor = document.querySelector('.page-main') || document.body;
      const grains = Array.from(document.querySelectorAll('.grain'));
      const align = () => {
        const a = anchor.getBoundingClientRect().top;
        grains.forEach(gr => {
          // the layer's own top (a layer may start below its section's top); the pinned panel's from its wrapper
          const h = gr.parentElement, s = h.classList.contains('scene__pin') ? h.parentElement : gr;
          gr.style.setProperty('--gy', (a - s.getBoundingClientRect().top).toFixed(2) + 'px');
        });
      };
      align();
      if (window.ResizeObserver) { const ro = new ResizeObserver(align); ro.observe(anchor); this.off.push(() => ro.disconnect()); }
      this.on(window, 'resize', align);
    }
    // letters assemble
    const stm = Array.from(document.querySelectorAll('[data-letters]'));
    // (19.11) the vendor carousel in the home hero. It only drifts left, very slowly, by itself, and eases to a stop
    // while the mouse is over it. It cannot be scrolled or dragged (19.11, Alexandr: «никак нельзя скроллить»); the
    // whole row is one link to «Партнёры». Two copies of the row make the loop seamless.
    const VAUTO = 14;
    // (23.11, Alexandr: «in the vendor carousel on the home page let exactly one Thales logo always be in view — one, no
    // fewer and no more; it must adapt to the page's width») The row is rebuilt for the width it has: Thales recurs every
    // P px, P = the visible stretch + Thales's own width, so that whenever one Thales leaves the visible stretch the next
    // one is just entering it — never none, never two. «Visible» is where the row's edge fades are at least half opaque:
    // 4%…96% of the view (the fades run 0–8% and 92–100%). Between two Thales logos stands a chunk of the other vendors in
    // the site's order (Huawei first): as many chunks as keep the gaps nearest the design gap (72px; 40px on phones), the
    // vendors shared out by width, each chunk's gaps evened out so it is exactly P long. One cycle shows every vendor once
    // and Thales once per chunk; two cycles make the loop seamless. Rebuilt when the logos load and when the width changes
    const vd = Array.from(document.querySelectorAll('[data-vend]')).map(el => {
      const view = el.querySelector('.vend__view'), tr = el.querySelector('.vend__track');
      const set0 = tr.querySelector('.vend__set');
      const g0 = parseFloat(getComputedStyle(set0).columnGap) || 72;
      const tpl = Array.from(set0.children), th = tpl.find(li => li.dataset.k === 'v_thales'), others = tpl.filter(li => li !== th);
      const s = { view, tr, x:0, auto:reduce ? 0 : VAUTO, hover:false, half:0, W:0, built:false };
      const build = () => {
        const W = view.clientWidth; if (!W || !th) return;
        // measure every logo once, laid out off-screen
        const ms = document.createElement('ul'); ms.className = 'vend__set'; ms.setAttribute('aria-hidden', 'true');
        ms.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;gap:0;padding:0';
        tpl.forEach(li => ms.appendChild(li.cloneNode(true))); tr.appendChild(ms);
        const wid = Array.from(ms.children).map(li => li.getBoundingClientRect().width); ms.remove();
        const wT = wid[tpl.indexOf(th)], ow = others.map(li => wid[tpl.indexOf(li)]), N = ow.length, O = ow.reduce((a, b) => a + b, 0);
        const P = 0.92 * W + wT + 1, gmin = g0 * 0.55;   // +1: layout rounds each chunk to the pixel; a hair long rather than a hair short, so never two
        // how many chunks, and which vendors in each: for every count, the vendors (in order) are cut into consecutive
        // chunks so that each chunk's own even gap (P − Thales − its logos, over its gaps) stays as near the design gap
        // as it can (least squares, by dynamic programming), none under gmin; the count with the best fit wins. No gap
        // is ever clamped, so every chunk is exactly P long
        const pre = [0]; ow.forEach(w => pre.push(pre[pre.length - 1] + w));
        const gapOf = (i, j) => (P - wT - (pre[j] - pre[i])) / (j - i + 1);   // vendors i..j-1 in one chunk
        let best = null;
        for (let c = 1; c <= N; c++) {
          const C = Array.from({ length:c + 1 }, () => new Array(N + 1).fill(Infinity)), F = Array.from({ length:c + 1 }, () => new Array(N + 1).fill(-1));
          C[0][0] = 0;
          for (let m = 1; m <= c; m++) for (let j = m; j <= N; j++) for (let i = m - 1; i < j; i++) {
            if (C[m - 1][i] === Infinity) continue; const g = gapOf(i, j); if (g < gmin) continue;
            const v = C[m - 1][i] + (g - g0) * (g - g0); if (v < C[m][j]) { C[m][j] = v; F[m][j] = i; }
          }
          if (C[c][N] === Infinity) continue;
          const score = C[c][N] / c; if (!best || score < best.score) { const cuts = []; for (let m = c, j = N; m > 0; j = F[m][j], m--) cuts.unshift([F[m][j], j]); best = { score, cuts }; }
        }
        const groups = best ? best.cuts.map(([i, j]) => Array.from({ length:j - i }, (_, q) => i + q)) : ow.map((_, i) => [i]);
        const mk = (dup) => {
          const ul = document.createElement('ul'); ul.className = 'vend__set'; ul.style.gap = '0'; ul.style.padding = '0';
          if (dup) ul.setAttribute('aria-hidden', 'true');
          groups.forEach((gi, j) => {
            const sum = gi.reduce((a, i) => a + ow[i], 0), gap = (P - wT - sum) / (gi.length + 1);
            const t = th.cloneNode(true); t.style.marginRight = gap + 'px';
            if (dup || j) { t.setAttribute('aria-hidden', 'true'); t.querySelector('img').alt = ''; }
            ul.appendChild(t);
            gi.forEach(i => { const li = others[i].cloneNode(true); li.style.marginRight = gap + 'px'; if (dup) li.querySelector('img').alt = ''; ul.appendChild(li); });
          });
          return ul;
        };
        const frac = s.half ? ((s.x % s.half) + s.half) % s.half / s.half : null;
        tr.replaceChildren(mk(false), mk(true));
        s.half = tr.scrollWidth / 2; s.W = W; s.P = P;
        // Thales comes first: the row starts with it just inside the left fade; after a resize the row keeps its phase
        s.x = frac == null ? W * 0.09 - s.half : frac * s.half - s.half;
        s.built = true;
      };
      let q = 0; const later = () => { if (!q) q = requestAnimationFrame(() => { q = 0; build(); }); };
      tpl.forEach(li => { const im = li.querySelector('img'); if (im && !im.complete) this.on(im, 'load', later); });
      if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (view.clientWidth !== s.W) later(); }); ro.observe(view); this.off.push(() => ro.disconnect()); }
      build();
      this.on(view, 'pointerenter', e => { if (e.pointerType === 'mouse') s.hover = true; });
      this.on(view, 'pointerleave', e => { if (e.pointerType === 'mouse') s.hover = false; });
      return s;
    });
    // (20.11, Alexandr: «the text starts too close to the section above and ends too close to the one below… let it move
    // not quite with the page but stay in the middle between the cubes») «О компании» lies between two cube bands: the
    // hero's band at its top (its white rises from the bottom up) and the scene's band under it (its navy rises from
    // the bottom up). Each band reports where the section below has come to for a given place on the screen
    // (host.__frontAt, fx.js — straight from the scroll position, without the bands' own easing: «rigid, no springs, no
    // catching up»); the text block is moved each frame so that its middle is halfway between the lower edge of the
    // blue above and the upper edge of the blue below
    const mid = (() => {
      const sec = document.getElementById('about-short');
      const top = sec && sec.querySelector('.band--dark[data-fx]'), bot = document.querySelector('#sc-pin .band--in[data-fx]');
      const box = sec && sec.querySelector(':scope > .wrap');
      return top && bot && box && !reduce ? { sec, top, bot, box, y:null } : null;
    })();
    let lastY = window.scrollY, last = performance.now();
    const tick = now => {
      if (this.dead) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const y = window.scrollY, dy = y - lastY; lastY = y;
      const vh = window.innerHeight || 900;
      glow(now, dt);
      stm.forEach(s => {
        const r = s.getBoundingClientRect();
        const p = reduce ? 1 : clamp((vh * 0.98 - r.top) / (vh * 0.48), 0, 1);
        s.style.setProperty('--p', p.toFixed(3));
      });
      if (mid) {
        const rt = mid.top.getBoundingClientRect(), rb = mid.bot.getBoundingClientRect();
        const at = (el, r) => { const f = el.__frontAt ? el.__frontAt(r.top, vh) : null; return f == null ? r.bottom : r.top + f; };
        if (rb.top > -vh && rt.top < vh * 2) {
          const ft = at(mid.top, rt), fb = at(mid.bot, rb);
          // (21.11, Alexandr: while the carousel ran, the text peeking out under the bar flickered) the block's resting
          // middle came from its own transformed box, so each frame fed the last shift back in and, with the page
          // still, the shift swung between two sub-pixel values (−70.9 / −71.0) — the text re-rasterised every frame.
          // Now the resting middle is read from layout (section top + the block's offset, no transform in it) and the
          // shift is a whole pixel, set only when it changes
          const sr = mid.sec.getBoundingClientRect(), c0 = sr.top + mid.box.offsetTop + mid.box.offsetHeight / 2;
          const yy = Math.round((ft + fb) / 2 - c0);
          if (yy !== mid.y) { mid.y = yy; mid.box.style.transform = `translate3d(0,${yy}px,0)`; }
        }
      }
      vd.forEach(s => {
        const want = reduce || s.hover ? 0 : VAUTO;
        s.auto += (want - s.auto) * (1 - Math.exp(-dt / 0.5));
        s.x -= s.auto * dt;
        if (s.half > 0) { s.x %= s.half; if (s.x > 0) s.x -= s.half; }
        s.tr.style.transform = `translate3d(${s.x.toFixed(2)}px,0,0)`;
      });
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
  glow(reduce) {
    // P17 10.11 — the moving ground. Each blue or light-blue ground holds a <canvas class="glow">, a few pixels per
    // 12-14 CSS px, stretched by the browser, so the field is soft by construction and cheap to compute.
    // The pattern: two families of wide folds, bent by a slow domain warp — silk rather than a spot. Crests go to a
    // lighter blue (white on the light-blue sheet), troughs to a deeper tone, a thin sheen rides the crests.
    // It is computed in page coordinates, so two neighbouring sections of one ground join without a seam.
    // Scroll: the field travels at 70% of the page (parallax), the folds flow on with the distance scrolled, and a
    // fast scroll briefly deepens the warp. Pointer: no light under the cursor — it stirs. A vortex trails the
    // pointer with inertia, its turn follows the direction of the hand on a spring (it overshoots and unwinds when
    // the hand stops), and speed pinches the folds toward the wake.
    const cvs = Array.from(document.querySelectorAll('canvas.glow'));
    if (!cvs.length) return () => {};
    const TONE = {
      dark:  { hi:[150, 200, 238], ha:0.32, lo:[3, 30, 56], la:0.38, sh:0.14 },
      light: { hi:[255, 255, 255], ha:0.95, lo:[196, 220, 240], la:0.56, sh:0.30 }
    };
    const anchor = document.querySelector('.page-main') || document.body;
    // how far the page has scrolled — less the scroll spent while the solutions scene is pinned (20.11, Alexandr: «the
    // gradient reacts only to vertical scrolling, not to the horizontal one»). That stretch moves the cards sideways,
    // so the field holds still through it: no parallax, no flow, no warp. Every canvas uses the same measure, so the
    // field stays one piece across all sections before, inside and after the scene
    // (20.11) the scroll taken by a pin set (pinset()) — the page itself stands still meanwhile
    const pinned = () => (this.pins || []).reduce((a, P) => a + P.d(), 0);
    const off = () => -anchor.getBoundingClientRect().top - pinned();
    const G = cvs.map(cv => {
      const host = cv.closest('.band--ground') || cv.closest('section') || cv.parentElement;
      // (19.11) a band with the ground under it (.band--ground) continues the field: no fade toward it
      const band = el => el && el.classList && el.classList.contains('band') && !el.classList.contains('band--ground') ? el : null;
      // (19.11, Alexandr: «the white of the cubes must feel part of the white section») a ground band also gets the
      // light section's field, laid over the paper, on an offscreen canvas; its pixel effect paints the light cells
      // from it (opts.light in fx.js), so the light cells carry the same gradient as the section above
      const light = host.classList && host.classList.contains('band--ground') ? (host.__light || (host.__light = document.createElement('canvas'))) : null;
      return { cv, ctx: cv.getContext('2d'), tone: TONE[cv.getAttribute('data-glow')] || TONE.dark, cols:0, rows:0, img:null,
               light, lctx: light && light.getContext('2d'), limg:null,
               // (20.11, later) every ground band's light cells carry the light section's field; the band from the hero
               // (.band--dark) shows the hero itself through its dark cells (fx.js opts.see)
               lt: TONE.light, lb: [237, 241, 243], lsh: null,
               above: band(host.previousElementSibling), below: band(host.nextElementSibling),
               // (24.11, Alexandr: «each card's gradient reacts to the cursor only while the cursor is over that card; the
               // others ignore it») a card's field (the «Наш путь» cards) feels the pointer only from inside its own card;
               // own eases 0 → 1 as the pointer comes in and back as it leaves, so the stir fades rather than snaps
               card: !!cv.closest('.ms'), own: cv.closest('.ms') ? 0 : 1 };
    });
    // (12.11, Alexandr: «stronger on hover and scroll») — parallax, flow, stir and pinch all raised
    const U = 270, PAR = reduce ? 0 : 0.42;
    const P = { has:false, x:0, y:0, ax:0, ay:0, cx:-50, cy:-50, vx:0, vy:0, sw:0, sv:0, push:0 };
    let lastOff = off(), sv = 0, flow = 0, t = 0;
    // the pointer is kept in viewport coordinates; its place on the page is worked out each frame,
    // so a still hand over a scrolling page also moves through the field
    this.on(window, 'pointermove', e => {
      if (P.has) { P.ax += e.clientX - P.x; P.ay += e.clientY - P.y; } else { P.cx = e.clientX / U; P.cy = (e.clientY + off()) / U; }
      P.x = e.clientX; P.y = e.clientY; P.has = true;
    }, { passive:true });
    const exp = Math.exp, sin = Math.sin, cos = Math.cos;
    return (now, dt) => {
      const o = off(), dso = o - lastOff; lastOff = o;
      if (!reduce) {
        t += dt;
        sv += ((dt > 0 ? dso / dt : 0) - sv) * (1 - exp(-dt * 6));       // smoothed scroll speed, px/s
        flow += dso * 0.0022;
        // the pointer: speed, a lagging centre, a sprung turn
        const k = 1 - exp(-dt * 7);
        P.vx += ((dt > 0 ? P.ax / dt : 0) - P.vx) * k; P.vy += ((dt > 0 ? P.ay / dt : 0) - P.vy) * k; P.ax = 0; P.ay = 0;
        if (P.has) { const f = 1 - exp(-dt * 3.2); P.cx += (P.x / U - P.cx) * f; P.cy += ((P.y + o) / U - P.cy) * f; }
        const spd = Math.hypot(P.vx, P.vy);
        const turn = Math.max(-2.8, Math.min(2.8, (P.vx - 0.35 * P.vy) * 0.0026)) + (P.has ? 0.45 : 0);
        P.sv += ((turn - P.sw) * 16 - P.sv * 4.2) * dt; P.sw += P.sv * dt;
        P.push += (Math.min(0.7, spd * 0.0006) - P.push) * (1 - exp(-dt * 3));
      }
      const warp = 0.55 + Math.min(0.75, Math.abs(sv) * 0.0007);
      const vh = window.innerHeight || 900, sw = P.sw, push = P.push;
      const T = t * 0.06 + flow;
      for (const g of G) {
        const r = g.cv.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh || r.width < 2) continue;
        const cell = r.width > 1100 ? 14 : 12;
        const cols = Math.max(2, Math.ceil(r.width / cell)), rows = Math.max(2, Math.ceil(r.height / cell));
        if (cols !== g.cols || rows !== g.rows) {
          g.cols = g.cv.width = cols; g.rows = g.cv.height = rows; g.img = g.ctx.createImageData(cols, rows);
          if (g.light) { g.light.width = cols; g.light.height = rows; g.limg = g.lctx.createImageData(cols, rows); }
        }
        const L = g.limg && g.limg.data, lt = g.lt, lb0 = g.lb && g.lb[0], lb1 = g.lb && g.lb[1], lb2 = g.lb && g.lb[2], lsh = g.lsh;
        const sx = r.width / cols, sy = r.height / rows, top = r.top + o, left = r.left;
        const j0 = Math.max(0, Math.floor(-r.top / sy) - 1), j1 = Math.min(rows, Math.ceil((vh - r.top) / sy) + 1);
        const ab = g.above ? g.above.getBoundingClientRect().bottom + o : null, be = g.below ? g.below.getBoundingClientRect().top + o : null;
        const tn = g.tone, D = g.img.data;
        if (g.card) {
          const inside = P.has && P.x >= r.left && P.x <= r.right && P.y >= r.top && P.y <= r.bottom;
          g.own += ((inside ? 1 : 0) - g.own) * (1 - exp(-dt * 8)); if (g.own < 0.001) g.own = 0;
        }
        const own = g.own;
        // the pointer centre, moved into the field's own frame (the field rides at 70% of the page)
        const pcx = P.cx, pcy = P.cy - o * PAR / U;
        for (let j = j0; j < j1; j++) {
          const dy0 = top + (j + 0.5) * sy;
          let edge = 1;
          if (ab !== null) edge = Math.min(edge, Math.max(0, Math.min(1, (dy0 - ab) / 220)));
          if (be !== null) edge = Math.min(edge, Math.max(0, Math.min(1, (be - dy0) / 220)));
          const Y0 = (dy0 - o * PAR) / U;
          let p = (j * cols) * 4;
          for (let i = 0; i < cols; i++, p += 4) {
            let X = (left + (i + 0.5) * sx) / U, Y = Y0;
            // stir: turn the field around the trailing pointer, pinch it with speed
            const dx = X - pcx, dy = Y - pcy, q = own ? own * exp(-(dx * dx + dy * dy) * 0.9) : 0;
            if (q > 0.002) {
              const a = sw * q, c = cos(a), s = sin(a), m = 1 - push * q;
              X = pcx + (dx * c - dy * s) * m; Y = pcy + (dx * s + dy * c) * m;
            }
            // slow domain warp
            const wx = X + warp * sin(Y * 1.35 + T * 1.7) + 0.22 * sin(Y * 2.9 - X * 1.2 + T * 1.1);
            const wy = Y + warp * cos(X * 1.05 - T * 1.3) + 0.22 * cos(X * 2.4 + Y * 1.3 + T * 0.8);
            // two fold families and a sheen on the crests
            const f = 0.62 * sin(wx * 1.2 + wy * 0.75 + T) + 0.38 * sin(-wx * 0.6 + wy * 1.3 - T * 0.7 + 1.7);
            const env = 0.72 + 0.28 * sin(X * 0.37 + Y * 0.29 + 0.9);
            let v = f * env * edge, R, Gc, B, A;
            if (v > 0) {
              const sheen = v > 0.72 ? (v - 0.72) * 3.6 : 0;
              const a = tn.ha * (v * v * (3 - 2 * v)) + tn.sh * sheen * sheen;
              R = tn.hi[0]; Gc = tn.hi[1]; B = tn.hi[2]; A = a;
            } else {
              const w = -v; R = tn.lo[0]; Gc = tn.lo[1]; B = tn.lo[2]; A = tn.la * (w * w * (3 - 2 * w));
            }
            D[p] = R; D[p + 1] = Gc; D[p + 2] = B; D[p + 3] = A > 1 ? 255 : A * 255;
            if (L) {
              // the light tone of the same field, composited over the paper (#EDF1F3): opaque
              let lr, lg, lb, la;
              if (v > 0) { const sheen = v > 0.72 ? (v - 0.72) * 3.6 : 0; la = lt.ha * (v * v * (3 - 2 * v)) + lt.sh * sheen * sheen; lr = lt.hi[0]; lg = lt.hi[1]; lb = lt.hi[2]; }
              else { const w = -v; la = lt.la * (w * w * (3 - 2 * w)); lr = lt.lo[0]; lg = lt.lo[1]; lb = lt.lo[2]; }
              if (la > 1) la = 1;
              let o0 = lb0 + (lr - lb0) * la, o1 = lb1 + (lg - lb1) * la, o2 = lb2 + (lb - lb2) * la;
              if (lsh) { const k = lsh[3]; o0 += (lsh[0] - o0) * k; o1 += (lsh[1] - o1) * k; o2 += (lsh[2] - o2) * k; }
              L[p] = o0; L[p + 1] = o1; L[p + 2] = o2; L[p + 3] = 255;
            }
          }
        }
        if (j1 > j0) { g.ctx.putImageData(g.img, 0, 0, 0, j0, cols, j1 - j0); if (L) g.lctx.putImageData(g.limg, 0, 0, 0, j0, cols, j1 - j0); }
      }
    };
  }
  histAxis() {
    // «Наш путь»'s time axis (24.11; css .hist__axis): built from where the cards stand, so it follows the layout at any
    // width. A card's dot stands under its year (the card's left padding); between two dots time runs evenly, so each
    // New Year between two steps gets a tick and its year at its place in time
    const track = document.getElementById('hist-track'), ax = track && track.querySelector('.hist__axis');
    if (!ax) return;
    const build = () => {
      const cards = Array.from(track.querySelectorAll('.ms')); if (!cards.length) return;
      const pts = cards.map(c => ({ x:c.offsetLeft + (parseFloat(getComputedStyle(c).paddingLeft) || 0), t:parseFloat(c.getAttribute('data-t')), brk:c.getAttribute('data-break'), bot:c.offsetTop + c.offsetHeight }));
      const axTop = ax.offsetTop;
      let h = '';
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (i) {
          const a = pts[i - 1];
          if (p.brk) h += `<div class="ha__brk" style="left:${a.x}px;width:${p.x - a.x}px"><span>${p.brk} лет</span></div>`;
          else {
            h += `<div class="ha__line" style="left:${a.x}px;width:${p.x - a.x}px"></div>`;
            for (let y = Math.floor(a.t) + 1; y < p.t; y++) {
              const x = a.x + (y - a.t) / (p.t - a.t) * (p.x - a.x);
              // the year stands to the right of its tick; a tick almost on a step's dot keeps no year (it would collide with the dot)
              const near = Math.min(x - a.x, p.x - x) < 24;
              h += `<div class="ha__tick" style="left:${x.toFixed(1)}px"></div>` + (near ? '' : `<div class="ha__y" style="left:${x.toFixed(1)}px">${y}</div>`);
            }
          }
        }
        h += `<div class="ha__stem" style="left:${p.x}px;height:${Math.max(0, axTop - p.bot)}px"></div><div class="ha__dot" style="left:${p.x}px"></div>`;
      }
      ax.innerHTML = h;
    };
    build();
    let rt = 0; const later = () => { clearTimeout(rt); rt = setTimeout(build, 120); };
    this.on(window, 'resize', later, { passive:true });
    if (window.ResizeObserver) { const ro = new ResizeObserver(later); ro.observe(track); this.off.push(() => ro.disconnect()); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!this.dead) build(); });
    this.off.push(() => clearTimeout(rt));
  }
  msFloat() {
    // (24.11, Alexandr) «Наш путь»'s cards float a little above the page. Under the cursor a card tilts toward the page —
    // the point under the cursor goes down — and settles a little closer to it; its shadow follows the tilt and the
    // light on its rim slides to the edge the tilt raises. With a mouse only (hover + fine pointer); the card under the
    // pointer is found each frame from the pointer's place, so it stays right while the row slides under a still cursor.
    // The numbers follow from the tilt allowed: at most 5° sideways and 4° up/down, the edges of a 360 × 452 card rise
    // or sink by up to ~16px (180·sin 5°, 226·sin 4°); so the card floats 24px above the page at rest and 18px under the
    // cursor — its lowest edge never reaches the page — and the shadow is cast from that height (offset h/2, blur 1.5h),
    // moved by half the edge's rise toward the raised side
    const cards = Array.from(document.querySelectorAll('#hist-track .ms'));
    if (!cards.length || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const TX = 4, TY = 5, H0 = 24, H1 = 18, PERSP = 1100;
    const S = cards.map(el => ({ el, rx:0, ry:0, h:H0, vrx:0, vry:0, vh:0 }));
    const ptr = { x:-1e5, y:-1e5 };
    let raf = 0, lt = 0;
    // a soft spring (response 0.35 s, damping 0.75): the tilt follows the hand without lag and settles without wobble
    const w = 2 * Math.PI / 0.35, K = w * w, C = 2 * 0.75 * w;
    const paint = s => {
      const R = Math.PI / 180, ex = 180 * Math.sin(s.ry * R), ey = 226 * Math.sin(s.rx * R);
      const h = s.h, sx = -ex * 0.5, sy = h * 0.5 + ey * 0.5, bl = h * 1.5 + (Math.abs(ex) + Math.abs(ey)) * 0.3;
      s.el.style.transform = (Math.abs(s.rx) + Math.abs(s.ry) < 0.01 && Math.abs(h - H0) < 0.05) ? '' : `perspective(${PERSP}px) translateZ(${(h - H0).toFixed(2)}px) rotateX(${s.rx.toFixed(3)}deg) rotateY(${s.ry.toFixed(3)}deg)`;
      s.el.style.setProperty('--ms-sh', `0 1px 2px rgba(13,33,49,.10),${sx.toFixed(1)}px ${sy.toFixed(1)}px ${bl.toFixed(1)}px ${(-h / 4).toFixed(1)}px rgba(13,33,49,.22)`);
      // the glint: at rest a faint spot on the top edge, left of centre; tilted, it moves to the raised edge and brightens
      // the raised edge lies opposite the cursor: (−ry/TY, rx/TX); its point on the rim is 62% out from the centre
      const dx = -s.ry / TY, dy = s.rx / TX, m = Math.min(1, Math.hypot(dx, dy));
      const gx = 24 * (1 - m) + (50 + 62 * dx) * m, gy = -4 * (1 - m) + (50 + 62 * dy) * m;
      s.el.style.setProperty('--gx', `${Math.max(-12, Math.min(112, gx)).toFixed(1)}%`);
      s.el.style.setProperty('--gy', `${Math.max(-6, Math.min(106, gy)).toFixed(1)}%`);
      s.el.style.setProperty('--ga', (0.34 + 0.5 * m).toFixed(3));
    };
    const frame = now => {
      raf = 0; if (this.dead) return;
      const dt = lt ? Math.min(0.05, (now - lt) / 1000) : 1 / 60; lt = now;
      let busy = false;
      for (const s of S) {
        const r = s.el.getBoundingClientRect();
        const on = ptr.x >= r.left && ptr.x <= r.right && ptr.y >= r.top && ptr.y <= r.bottom;
        const nx = on ? Math.max(-1, Math.min(1, (ptr.x - (r.left + r.right) / 2) / (r.width / 2))) : 0;
        const ny = on ? Math.max(-1, Math.min(1, (ptr.y - (r.top + r.bottom) / 2) / (r.height / 2))) : 0;
        // the point under the cursor goes down: right of centre → rotateY(+), below centre → rotateX(−)
        const trx = -ny * TX, try_ = nx * TY, th = on ? H1 : H0;
        if (reduce) { s.rx = 0; s.ry = 0; s.h = H0; }
        else for (let t = dt; t > 1e-6; t -= 1 / 120) {
          const k = Math.min(t, 1 / 120);
          s.vrx += (K * (trx - s.rx) - C * s.vrx) * k; s.rx += s.vrx * k;
          s.vry += (K * (try_ - s.ry) - C * s.vry) * k; s.ry += s.vry * k;
          s.vh += (K * (th - s.h) - C * s.vh) * k; s.h += s.vh * k;
        }
        paint(s);
        if (on || Math.abs(s.rx) + Math.abs(s.ry) > 0.01 || Math.abs(s.vrx) + Math.abs(s.vry) > 0.05 || Math.abs(s.h - H0) > 0.05) busy = true;
      }
      if (busy) raf = requestAnimationFrame(frame); else lt = 0;
    };
    const kick = () => { if (!raf) { lt = 0; raf = requestAnimationFrame(frame); } };
    this.on(window, 'pointermove', e => { if (e.pointerType && e.pointerType !== 'mouse') return; ptr.x = e.clientX; ptr.y = e.clientY; kick(); }, { passive:true });
    this.on(document, 'scroll', kick, { capture:true, passive:true });
    this.on(document.documentElement, 'pointerleave', () => { ptr.x = ptr.y = -1e5; kick(); });
    this.on(window, 'blur', () => { ptr.x = ptr.y = -1e5; kick(); });
    S.forEach(paint);
    this.off.push(() => cancelAnimationFrame(raf));
  }
  scene() {
    // «Сцена решений» (FINAL item 11): the section pins, the nine solutions slide right to left with the scroll.
    // (20.11, Alexandr) All cards on one line (their centres on one axis; the staircase is gone). A card arriving at
    // the right edge of the screen is at 80% of its size and grows to 100% by the middle of the screen. The gaps are
    // not fixed: they shrink as the cards grow, so the row is laid out card by card each frame — each card's size
    // follows from where it stands, the next card starts after it and its gap. The row ends with the last card 80% of
    // the page margin from the right edge. Under 760px a plain column.
    // (21.11, Alexandr: «not 20% but 15%», on every version) The first card starts 15% into the content width
    // (20.11, later: it was 20%) (0% and 100% = the left and right edges of the
    // content box of the page's .wrap; Alexandr named them by «Решения» and the old two-column form, which has been
    // the one-column form since 20.11 — the edges stay where they were).
    // The titles of all cards stand on one line: each card is scaled from its top left corner and lowered so that
    // the baseline of its title's first line stays where a full-size card has it.
    const wrap = document.getElementById('sc-wrap'), pin = document.getElementById('sc-pin'), track = document.getElementById('sc-track');
    if (!wrap || !pin || !track) return;
    const slots = Array.from(track.querySelectorAll('.slot'));
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const S = { on:false, startX:0, endX:0, cur:0, tgt:0, h:0, raf:0, pad:0, w:0, pw:0, start:0, base:0, lift:0, lr:1, ea:0, ht:0, v:null, end:0, vel:0, lt:0, ma:0, mb:0 };
    const head = pin.querySelector('.scene__head');
    // the size at a centre position c, and the gap after a card of size s (both on the pin's width)
    const sizeAt = c => 0.8 + 0.2 * clamp((S.pw - c) / (S.pw * 0.5), 0, 1);
    const gapFor = s => S.w * (0.12 + 0.2 * (1 - s) / 0.2);
    // lay out the row for a scroll offset: x = left edge of each card on screen, s = its size
    const lay = cur => {
      const out = []; let x = S.start + cur;
      for (let i = 0; i < slots.length; i++) {
        let s = 1; for (let k = 0; k < 4; k++) s = sizeAt(x + S.w * s * 0.5);
        out.push([x, s]);
        let s2 = s; for (let k = 0; k < 3; k++) s2 = sizeAt(x + S.w * s + gapFor((s + s2) * 0.5) + S.w * s2 * 0.5);
        x += S.w * s + gapFor((s + s2) * 0.5);
      }
      return out;
    };
    // (20.11, Alexandr) The page stops when the panel is in the middle of the window, the row travels, then the page goes
    // on — see pinset(). Without a pin set around the scene the old way: the panel pins at the top of the screen
    const PS = this.pinset(document.getElementById('solutions'));
    // (21.11, Alexandr: on a screen taller than the panel, «when the cubes have filled and the section is in the middle of
    // the page, the space from the top of the blue to the section and from the section to the bottom of the blue looks
    // awkward — let the carousel with its heading scroll on up to the middle of the blue, and only then sideways») The
    // pinned travel starts with S.lift px in which the heading and the row go on up with the scroll, 1:1 and rigid, until
    // their middle is the panel's middle; the sideways travel follows. The lift fades in between a window as tall as the
    // panel (none: there the panel is the window and its layout stays as it was) and 120px taller
    const lifted = v => { v = Math.round(v); if (v === S.v) return; S.v = v; const t = v ? `translate3d(0,${-v}px,0)` : ''; if (head) head.style.transform = t; track.style.transform = t; };
    // the row's progress through the sideways travel at page scroll raw: with the turn (30.11) the share of the scroll
    // the set does not take, (raw − G(raw)) / L; otherwise the earlier straight mapping with its run-in / run-out
    const prog = raw => {
      if (!S.ht) return 0;
      if (PS && this.turn && !this.ease) return clamp((raw - PS.G(raw)) / PS.travel, 0, 1);
      return clamp((raw + S.ea) / (S.ht + S.ea + S.eb), 0, 1);
    };
    // the stretch of page scroll over which the row moves: from its first px to its last
    const ends = () => this.turn && !this.ease ? [-PS.E(), PS.travel + PS.E()] : [-S.ea, S.ht + S.eb];
    // the page scroll (raw) within the stop at which the scroll alone puts the row at x
    const rawAt = x => {
      const [A, B] = ends(), run = S.startX - S.endX, q = run > 0 ? clamp((S.startX - x) / run, 0, 1) : 0;
      let lo = A, hi = B;
      for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (prog(m) < q) lo = m; else hi = m; }
      return (lo + hi) / 2;
    };
    // the page has entered the stop with the row moved by a swipe: from below, the row stands at startX + ma; from
    // above, at endX + mb. Put the page where the scroll puts the row there; clear both offsets
    const resync = raw => {
      const [A, B] = ends(), fromAbove = S.prev !== undefined && S.prev > B + 1;
      const x = fromAbove ? S.endX + S.mb : S.startX + S.ma;
      S.ma = S.mb = 0;
      const r = rawAt(x); S.prev = r;
      window.scrollTo(0, window.scrollY + (r - raw));
      S.tgt = S.startX - (S.startX - S.endX) * prog(r);
    };
    const target = () => {
      if (!S.on) return;
      if (PS) {
        // (21.11, later: «let it start moving a bit earlier, so that when it reaches the middle of the screen it is
        // already in the middle and ready to go sideways») the lift is spread over the last S.lr px of the approach,
        // before the set sticks: the content rises a little faster than the page and arrives centred
        const raw = PS.raw(); lifted(S.lift * clamp((raw + S.lr) / S.lr, 0, 1));
        // (21.11, later: «let the carousel start sideways a little before its time, so the turn from vertical to
        // horizontal is less pushy») the sideways travel starts S.ea px before the set sticks, while the page still
        // rises, and ends where it ended
        // (21.11, later: «and now the same gentle turn from horizontal back to vertical») it also runs on S.ea px after
        // the set lets go, while the page already moves on
        // (21.11, night: «let the carousel go further sideways before the page goes down; at the start let it turn to
        // sideways a bit later, at the end turn back to vertical a bit later») the overlaps are shorter and no longer
        // equal: S.ea before the stick (was min(360, .35·vh)), S.eb after the release (was the same as before it)
        // (30.11) a sideways swipe made outside the stop moves the row by itself: S.ma before the stop, S.mb after it
        // (see onWheel below). (30.11, later, Alexandr: after swiping the row to its end, «scrolling down I have to go a
        // long way before the page moves … then up and down past the carousel it goes completely wrong») The row's
        // place used to be blended from both ends through the whole stop, so a row swiped to its end stood still for
        // the stop's full length, and the two offsets outlived the stop. Now through the stop the row's place is the
        // page scroll's alone; outside it, the offset of that side. When the page enters the stop with an offset, it is
        // moved — invisibly, the set stands still through the stop — to the point of the stop where the scroll puts the
        // row where the row already is, and the offsets are cleared: one state, no matter which gesture moved the row
        const [A, B] = ends();
        // (a pixel's slack at either end: a glide or a snap lands on the end within a fraction of a pixel)
        if (raw >= A - 1 && raw <= B + 1 && (S.ma || S.mb)) { resync(raw); return; }
        S.prev = raw;
        S.tgt = raw < A - 1 ? S.startX + S.ma : raw > B + 1 ? S.endX + S.mb : S.startX - (S.startX - S.endX) * prog(raw); return;
      }
      const r = wrap.getBoundingClientRect(), max = Math.max(1, wrap.offsetHeight - S.h); S.tgt = S.startX - (S.startX - S.endX) * clamp(-r.top / max, 0, 1);
    };
    const measure = () => {
      S.on = matchMedia('(min-width: 760px)').matches;
      lifted(0);
      if (!S.on) { wrap.style.height = ''; if (PS) PS.clear(); slots.forEach(el => { el.style.transform = ''; }); return; }
      S.pw = pin.clientWidth; S.w = slots[0].offsetWidth; S.pad = slots[0].offsetLeft; S.h = pin.offsetHeight;
      const wr = pin.querySelector('.scene__head .wrap'), pr = pin.getBoundingClientRect();
      if (wr) { const b = wr.getBoundingClientRect(), cs = getComputedStyle(wr), L = b.left - pr.left + parseFloat(cs.paddingLeft), R = b.right - pr.left - parseFloat(cs.paddingRight); S.start = L + 0.15 * (R - L); S.end = R - 0.15 * (R - L); }
      else { S.start = S.pad; S.end = S.pw - S.pad; }
      // (21.11, later: «before the turn back to vertical, let the same 15% show between Техническая поддержка and the
      // right edge») the row ends with the last card's right edge 15% of the content width in from the right, the
      // mirror of the start (it ended 0.8 page margin from the screen edge)
      // the baseline of the first card's title, measured on the card at full size
      const s0 = slots[0], keep = s0.style.transform; s0.style.transform = 'none';
      const bl = s0.querySelector('.slot__bl'); S.base = bl ? bl.getBoundingClientRect().top - s0.getBoundingClientRect().top : s0.offsetHeight;
      s0.style.transform = keep;
      // the end: the last card's right edge as far from the right edge of the screen as the first card starts
      let lo = -S.w * slots.length * 2, hi = 0;
      for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2, L = lay(mid)[slots.length - 1]; if (L[0] + S.w * L[1] > S.end) hi = mid; else lo = mid; }
      S.startX = 0; S.endX = Math.min(0, (lo + hi) / 2);
      S.ma = clamp(S.ma, S.endX - S.startX, 0); S.mb = clamp(S.mb, 0, S.startX - S.endX);
      const travel = Math.round(Math.max(1, S.startX - S.endX) * (this.turn && !this.ease ? 1 : 1.15));
      S.ht = travel; S.lift = 0;
      let T = null;
      if (PS) {
        // the content's visible top and bottom in the panel: the heading's letters, the lowest caption's last line
        // (cards at full size)
        const keepT = slots.map(e => e.style.transform); slots.forEach(e => { e.style.transform = 'none'; });
        const ink = (el, edge) => {
          const rg = document.createRange(); rg.selectNodeContents(el); const r = rg.getBoundingClientRect(), cs = getComputedStyle(el);
          const fs = parseFloat(cs.fontSize) || 16, lh = parseFloat(cs.lineHeight) || fs * 1.2, pad = (lh - fs) / 2 + 0.18 * fs;
          return edge === 'top' ? r.top + pad : r.bottom - pad;
        };
        const h2 = head && head.querySelector('h2'), pt = pr.top;
        const cTop = h2 ? ink(h2, 'top') - pt : 0;
        // the cards in view when the row stands at its start, at the size they have there (scaled from the top left
        // corner, lowered by (1 − s)·base)
        const row0 = lay(S.startX);
        let cBot = 0, sTop = Infinity;
        slots.forEach((e, i) => {
          const [x, s] = row0[i]; if (x >= S.pw) return;
          const t0 = e.getBoundingClientRect().top - pt, c = e.querySelector('.slot__cap p') || e.querySelector('.slot__cap') || e;
          const top = t0 + (1 - s) * S.base;
          cBot = Math.max(cBot, top + s * (ink(c, 'bot') - pt - t0)); sTop = Math.min(sTop, top);
        });
        if (!isFinite(sTop)) sTop = 0;
        slots.forEach((e, i) => { e.style.transform = keepT[i]; });
        const vh = window.innerHeight, nav = (document.querySelector('header.nav') || {}).offsetHeight || 0;
        // (21.11, later: «now the whole section is centred between the edges of the blue; let the carousel itself stand
        // right in the middle of the blue, the heading just above it as now») the cards — from their top to the lowest
        // caption — are centred, up or down; the heading keeps its place above them
        if (vh > S.h) S.lift = Math.round(((sTop + cBot) / 2 - S.h / 2) * clamp((vh - S.h) / 120, 0, 1));
        // (21.11, Alexandr: on a very wide but low screen «let the heading go off the top edge too; anything lower than
        // that may go to hell») When the window is no taller than the panel and the cards would be cut at the bottom,
        // the panel sticks higher, just enough to show the cards whole with 24px under them; never so high that the
        // cards' top goes under the bar (lower still, the bottom is cut, as before)
        else if (cBot + 24 > vh) T = Math.min(0, Math.max(vh - 24 - cBot, nav - sTop));
      }
      S.lr = Math.max(1, Math.min(window.innerHeight * 0.5, Math.max(200, Math.abs(S.lift) * 6)));
      S.ea = this.ease ? Math.round(Math.min(240, window.innerHeight * 0.25)) : 0; S.eb = this.ease ? Math.round(Math.min(140, window.innerHeight * 0.15)) : 0;
      if (PS) { wrap.style.height = ''; PS.set(travel, { T }); } else wrap.style.height = (S.h + travel) + 'px';
      target(); S.cur = S.tgt; S.vel = 0;
    };
    // (23.11, Alexandr: «when the solutions carousel starts scrolling, give it the natural physics of the start and the
    // end of a scroll, as in Apple's interfaces») The row no longer chases the scroll with a plain lag (14% of the gap
    // per frame — it set off at once at full speed and stopped dead): it hangs on a spring, as UIKit's spring animations
    // do (response 0.42 s, damping ratio 0.6). It picks up speed when the sideways travel begins, follows the scroll
    // with a little less lag than before (≈ 0.07 s), and where the travel ends it runs on past the end — some 9 px
    // after a slow scroll, 16 px after a brisk one — and settles back — the same at the start when scrolling back. Integrated in 1/120 s steps, so it is the same at any
    // frame rate
    const SPR = (() => { const w = 2 * Math.PI / 0.42, z = 0.6; return { k:w * w, c:2 * z * w }; })();
    const render = () => {
      S.raf = 0; if (this.dead || !S.on) return;
      const now = performance.now(), dt = S.lt ? Math.min(0.05, (now - S.lt) / 1000) : 1 / 60; S.lt = now;
      if (reduce || !this.ease) { S.cur = S.tgt; S.vel = 0; }
      else for (let t = dt; t > 1e-6; t -= 1 / 120) { const h = Math.min(t, 1 / 120); S.vel += (SPR.k * (S.tgt - S.cur) - SPR.c * S.vel) * h; S.cur += S.vel * h; }
      const row = lay(S.cur);
      slots.forEach((el, i) => {
        const [x, s] = row[i];
        // scaled from the top left corner, then lowered so the title's baseline stays on the common line
        el.style.transform = `translate3d(${(x - el.offsetLeft).toFixed(2)}px,${((1 - s) * S.base).toFixed(2)}px,0) scale(${s.toFixed(4)})`;
      });
      if (Math.abs(S.cur - S.tgt) > 0.2 || Math.abs(S.vel) > 3) S.raf = requestAnimationFrame(render);
      else { S.cur = S.tgt; S.vel = 0; S.lt = 0; }
    };
    const kick = () => { target(); if (!S.raf) { S.lt = 0; S.raf = requestAnimationFrame(render); } };
    let rt = 0; const onResize = () => { clearTimeout(rt); rt = setTimeout(() => { measure(); kick(); }, 150); };
    this.on(document, 'scroll', kick, { capture:true, passive:true });
    this.on(window, 'resize', onResize, { passive:true });
    // (23.11, Alexandr: «the line on the cubes shows again») The set was measured once, at load and on a window resize.
    // Where the web fonts or the logos arrive after that, «О компании» and the clients change height, but through the
    // stop the three sections are placed from those first measures (fixed tops, the box's pinned height) — the section
    // above then ended short of the scene and the scene's navy ground showed between them as a line over the cubes.
    // Now any change in a section's own height measures the set again (switching fixed on and off keeps the sizes, so it
    // does not trigger this)
    if (PS && window.ResizeObserver) {
      const hs = new Map();
      const ro = new ResizeObserver(es => {
        let ch = false;
        es.forEach(e => { const h = Math.round(e.target.getBoundingClientRect().height * 100); if (hs.has(e.target) && hs.get(e.target) !== h) ch = true; hs.set(e.target, h); });
        if (ch) onResize();
      });
      PS.els.forEach(e => ro.observe(e)); this.off.push(() => ro.disconnect());
    }
    if (PS && document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!this.dead) onResize(); });
    // (30.11, Alexandr: «let the solutions carousel on the home page also answer the sideways scroll gesture») A sideways
    // swipe on a trackpad (or a sideways wheel) over the solutions section turns the row. Mostly vertical gestures are
    // not touched.
    //   • through the stop the swipe is turned into the page scroll that would move the row by the same distance;
    //   • (30.11, later: «before the scroll over the carousel has begun it does not answer the sideways gesture; it must
    //     answer it from the very moment the carousel barely shows on the screen») before the stop — from the moment
    //     any of the section shows — the swipe moves the row itself and the page stays: the row's start end moves
    //     (S.ma, from 0 to the whole run), and through the stop the row then goes on from where it was left. After the
    //     stop, the same with the far end (S.mb), so the row can be swiped back while the section is still in view.
    // At either end of the row the swipe is left to the browser (Safari's back/forward swipe)
    if (PS) {
      const solSec = document.getElementById('solutions');
      const onWheel = e => {
        if (!S.on || !PS.on || !solSec || e.ctrlKey) return;
        const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerWidth : 1, dx = e.deltaX * k, dy = e.deltaY * k;
        if (!dx || Math.abs(dx) <= Math.abs(dy)) return;
        const r = solSec.getBoundingClientRect(), vh = window.innerHeight;
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < Math.max(0, r.top) || e.clientY > Math.min(vh, r.bottom)) return;
        const run = S.startX - S.endX;
        if (!S.ht || run <= 0) return;
        S.hz = performance.now();                                    // (Chromium) a sideways swipe ends any vertical gesture
        let raw = PS.raw();
        const [a, b] = ends();
        if (raw >= a - 1 && raw <= b + 1 && (S.ma || S.mb)) { resync(raw); raw = PS.raw(); }
        if (raw < a - 1 || raw > b + 1) {
          // outside the stop: the row on this side moves, the page does not
          const key = raw < a - 1 ? 'ma' : 'mb', lo = key === 'ma' ? -run : 0, hi = key === 'ma' ? 0 : run;
          const v = clamp(S[key] - dx, lo, hi);
          if (v === S[key]) return;
          e.preventDefault(); S[key] = v; kick(); return;
        }
        // in the stop, its two ends included: the row moves by the page scroll; at an end, outwards, the browser has it
        const p = prog(raw);
        if ((p <= 0 && dx < 0) || (p >= 1 && dx > 0)) return;
        e.preventDefault();
        const to = rawAt(S.startX - run * p - dx);
        window.scrollBy(0, to - raw);
      };
      this.on(window, 'wheel', onWheel, { passive:false });
      // (30.11, Alexandr: «in the built-in browser it flies on — fix it») Chromium only (see get chromium). Chromium lets a
      // script cancel a wheel gesture only at its first event, and it ignores the snap marks, so on the home page the
      // script takes every vertical wheel gesture from its first event and scrolls the page itself: a trackpad's deltas
      // 1:1 (the system has already smoothed them), a mouse wheel's notches as a short ease-out (140 ms), as the browser
      // would. Each gesture (events with no pause of 180 ms, no turn of direction, no fresh push well above the dying
      // momentum) has one detent ahead of where it started — the start or the end of the solutions stop. When what is
      // left to it is no more than the gesture can still carry (its speed over the last 80 ms × 330 ms, a trackpad
      // momentum's reach), the page glides into the detent at constant deceleration from the gesture's own speed to
      // zero, as Safari does into a snap mark; the rest of the gesture is swallowed. The next gesture goes on.
      // Not taken: ctrl (zoom), sideways swipes (onWheel), wheels over a box that can still scroll itself, the open menu
      if (this.chromium) {
        const W = { g:null, raf:0, set:null, tgt:null, prevT:0 };
        const stopAnim = () => { if (W.raf) cancelAnimationFrame(W.raf); W.raf = 0; W.tgt = null; };
        const maxY = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const put = y => { y = clamp(y, 0, maxY()); W.set = y; window.scrollTo(0, y); };
        // y(t) from y0 to y1 over T ms, ease-out; quad: constant deceleration (the glide), cubic: the notch
        const animate = (y0, y1, T, quad, then) => {
          stopAnim(); W.tgt = y1; W.set = y0; const t0 = performance.now();
          const f = () => {
            W.raf = 0; if (this.dead) return;
            if (W.set !== null && Math.abs(window.scrollY - W.set) > 2) { W.tgt = null; return; }  // the scrollbar, a key: let go
            const t = Math.min(1, (performance.now() - t0) / T), e = quad ? 1 - (1 - t) * (1 - t) : 1 - Math.pow(1 - t, 3);
            put(y0 + (y1 - y0) * e);
            if (t < 1) W.raf = requestAnimationFrame(f); else { W.tgt = null; if (then) then(); }
          };
          W.raf = requestAnimationFrame(f);
        };
        const scrollable = (el, dir) => {
          for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
            const cs = getComputedStyle(el);
            if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1 &&
                (dir > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0)) return true;
          }
          return false;
        };
        const onGlide = e => {
          if (!S.on || !PS.on || e.ctrlKey || document.documentElement.classList.contains('nav-open')) return;
          const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1, dy = e.deltaY * k, dx = e.deltaX * k;
          if (!dy || Math.abs(dx) >= Math.abs(dy)) return;
          const now = performance.now(), dir = dy > 0 ? 1 : -1;
          if (scrollable(e.target, dir)) return;
          let g = W.g;
          const fresh = !g || now - g.t > 180 || dir !== g.dir || (S.hz && S.hz > g.t) || (g.done && Math.abs(dy) > Math.max(12, 2.2 * g.last));
          const gapPrev = now - W.prevT; W.prevT = now;
          e.preventDefault();
          if (fresh) {
            if (g && g.done) stopAnim();
            const y = W.tgt !== null ? W.tgt : window.scrollY, ys = window.scrollY - PS.raw();
            const ds = [ys, ys + PS.travel].filter(D => (D - y) * dir > 1);
            g = W.g = { dir, t:now, last:Math.abs(dy), D: ds.length ? (dir > 0 ? Math.min(...ds) : Math.max(...ds)) : null, done:false, h:[] };
          }
          g.t = now; g.last = Math.abs(dy);
          if (g.done) return;                                           // the rest of a gesture that has met its detent
          g.h.push([now, Math.abs(dy)]); while (g.h.length > 1 && now - g.h[0][0] > 80) g.h.shift();
          const notch = e.deltaMode !== 0 || (Math.abs(dy) >= 50 && (fresh || gapPrev > 50));
          const y = W.tgt !== null ? W.tgt : window.scrollY;
          if (g.D !== null) {
            const dist = (g.D - y) * dir;
            // a notch has no momentum: it reaches as far as itself, at its own animation's speed; a trackpad's speed is
            // read over the last 80 ms (at least 48, so a gesture's first event does not count as a flick)
            const span = Math.max(48, now - g.h[0][0]), v = notch ? Math.abs(dy) / 140 : Math.max(0.05, g.h.reduce((a, x) => a + x[1], 0) / span);
            if (dist <= (notch ? Math.abs(dy) : Math.max(Math.abs(dy), v * 330))) {
              // it would carry past: glide into the detent from this speed, decelerating evenly to zero there
              g.done = true;
              const y0 = window.scrollY, rest = (g.D - y0) * dir;
              animate(y0, g.D, clamp(2 * Math.max(0, rest) / v, 120, 700), true);
              return;
            }
          }
          if (notch) animate(window.scrollY, y + dy, 140, false);
          else { stopAnim(); put(y + dy); }
        };
        this.on(window, 'wheel', onGlide, { passive:false });
        this.off.push(stopAnim);
      }
    }
    measure(); kick();
    this.off.push(() => { cancelAnimationFrame(S.raf); clearTimeout(rt); });
  }
  pinset(focus) {
    // (20.11, Alexandr: «the page's vertical scroll must stop when the carousel is in the middle of the window, then the
    // sideways scroll, and only then on down»; and earlier, for big screens: «don't stretch the panel, let the sections
    // above and below show») The carousel's section and its two neighbours sit in one flex column, .pinset, ended by a
    // spacer as tall as the carousel's travel. The set stops with the carousel's section in the middle of the window
    // (top T = (window − section) / 2; 0 when the section fills the window) while the spacer goes by, then goes on. The
    // travel progress is read from the box's own place on the page (the box itself never moves). In the canvas overview
    // (a frame 3× taller than wide) nothing stops.
    // (23.11, Alexandr: «let the vertical scroll stop and start not abruptly but with a smooth acceleration») The page's
    // own scroll cannot be eased, so the set is: what you see follows G(raw), raw being the scroll past the stop point —
    // the smooth version of clamp(raw, 0, L) (L = the travel): within E px of either end (a quarter of the window, at
    // most 220 px, at most half the travel) a parabola joins a slope of 1 to a slope of 0 over 2E, so the set slows into
    // the stop and picks up speed out of it.
    // (23.11, latest — cancels the sticky set of 20.11–23.11) Alexandr: «the whole section wobbles slightly during the
    // sideways scroll, most visibly at the top blue edge … there must be a way that works in every browser, with nothing
    // shaking or flickering». History: sticky let the browser hold the set, but a sticky box's place is the page scroll
    // plus an offset that cancels it, each rounded on its own; in a scaled view (the canvas Fit, browser zoom, a
    // fractional pixel ratio) a scroll step is a fraction of a device pixel and the two roundings disagree by a pixel —
    // the wobble. Switching sticky ↔ fixed in the middle of the stop (21.11) and shifting the whole page (23.11) both
    // made the nav pill's backdrop blur redraw from rebuilt layers for a frame — the flicker. Now, with no sticky at all:
    //   • through the still middle of the stop (E ≤ raw ≤ L − E) the three sections are position:fixed at a fixed top:
    //     their place no longer depends on the scroll at all, so nothing can wobble, in any browser;
    //   • everywhere else they stay in the flow and are shifted by translate = raw − G(raw) (0 before, L after, the eased
    //     difference within E of the stop points).
    // (23.11, later: «almost ideal… the blue part that fills with cubes flashes white for a couple of frames») A script
    // learns of the scroll a frame after the browser has drawn it, so a shift written from the scroll event lands one
    // frame late: each scroll step the browser first moved the set with the page, then the script pulled it back — at
    // the stop's top edge the white of «О компании» showed for that frame. Where the browser can do it (scroll-driven
    // animations, see SDA) the shift is now an animation the browser computes from the scroll of the very frame it
    // draws; the script only switches fixed on and off in the flat middle, where both ways agree whatever frame it is.
    // Older browsers keep the scripted shift (fixed from raw = 0 to L, where the two ways lag alike).
    //   • the three sections keep their own compositing layer (will-change) the whole time the set is on, so the switch
    //     only re-parents a layer that is already drawn — no rebuild for the pill's blur to catch; the box keeps its
    //     height, so nothing around it reflows.
    const box = focus && focus.parentElement;
    if (!box || !box.hasAttribute('data-pinset')) return null;
    const sp = box.querySelector(':scope > .pinset__sp');
    const prev = focus.previousElementSibling, nx = focus.nextElementSibling, next = nx && nx !== sp ? nx : null;
    const els = [prev, focus, next].filter(Boolean);
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const P = { on:false, T:0, off:0, travel:0, mode:null, k:'', els };
    P.E = () => reduceMotion ? 0 : this.ease ? Math.min(220, window.innerHeight * 0.25, P.travel / 2) : this.turn ? Math.min(150, window.innerHeight * 0.2, P.travel / 4) : 0;
    const nat = () => box.getBoundingClientRect().top;
    // G(raw): where the set is, as the scroll it has followed (raw before the stop, raw − L after, eased between)
    P.G = raw => {
      const E = P.E(), L = P.travel;
      if (!E) return Math.min(raw, 0) + Math.max(raw - L, 0);
      const smin = r => r <= -E ? r : r >= E ? 0 : -(r - E) * (r - E) / (4 * E);
      const smax = u => u <= -E ? 0 : u >= E ? u : (u + E) * (u + E) / (4 * E);
      return smin(raw) + smax(raw - L);
    };
    const px = v => Math.round(v * 100) / 100 + 'px';
    // (23.11, later) Where the browser can drive an animation from the scroll itself (scroll-driven animations: Chrome
    // 115, Safari 26, Firefox 159 — Baseline since October 2026), the eased stretches are not shifted by this script
    // at all: see P.set. Otherwise (older browsers) the script does it, as below.
    const SDA = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('animation-timeline: --a') && CSS.supports('view-timeline-name: --a');
    const fixOn = i => { const st = els[i].style; Object.assign(st, { position:'fixed', left:P.x + 'px', width:P.w + 'px', margin:'0' }); };
    const fixOff = i => { const st = els[i].style; st.position = st.left = st.width = st.margin = st.top = ''; };
    P.place = () => {
      if (!P.on) return;
      const raw = P.T - (nat() + P.off), L = P.travel;
      if (P.name) {
        // the browser moves the set through the eased stretches; the script only holds it — fixed, the animation off —
        // through the still middle (E ≤ raw ≤ L − E, where the curve is flat), and lets go of it at both ends of that.
        // Switching there costs nothing: a frame drawn a little ahead of the script still finds the set where the
        // curve wants it (flat on the one side, the animation computing from that same frame's scroll on the other)
        const E = P.E(), fixed = L - 2 * E > 0.5 && raw >= E && raw <= L - E;
        if (P.mode === (fixed ? 'f' : 'a')) return;
        P.mode = fixed ? 'f' : 'a';
        els.forEach((e, i) => { const st = e.style;
          if (fixed) { fixOn(i); st.top = px(P.T + P.o[i]); st.animationName = 'none'; st.translate = '0 0px'; }
          else { fixOff(i); st.translate = ''; st.animationName = P.name; } });
        return;
      }
      const G = P.G(raw), fixed = raw >= 0 && raw <= L;
      // only what changed is written: in the middle of the stop nothing is, frame after frame
      const k = fixed ? 'f' + px(-G) : 't' + px(raw - G);
      if (k === P.k) return; P.k = k;
      if (fixed !== (P.mode === 'f')) { P.mode = fixed ? 'f' : 't'; els.forEach((e, i) => fixed ? fixOn(i) : fixOff(i)); }
      if (fixed) els.forEach((e, i) => { e.style.top = px(P.T + P.o[i] - G); e.style.translate = '0 0px'; });
      else { const d = px(raw - G); els.forEach(e => { e.style.translate = `0 ${d}`; }); }
    };
    this.on(window, 'scroll', () => P.place(), { passive:true });
    P.clear = () => {
      els.forEach(e => { const st = e.style; st.position = st.left = st.width = st.margin = st.top = st.translate = st.willChange = '';
        st.animationName = st.animationTimeline = st.animationDuration = st.animationTimingFunction = st.animationFillMode = ''; });
      box.style.height = box.style.viewTimelineName = box.style.viewTimelineAxis = box.style.viewTimelineInset = ''; if (sp) sp.style.height = '';
      if (P.css) { P.css.remove(); P.css = null; } P.name = '';
      if (P.marks) { P.marks.forEach(m => m.remove()); P.marks = null; } document.documentElement.classList.remove('snap-y'); box.style.position = '';
      P.on = false; P.travel = 0; P.mode = null; P.k = '';
    };
    P.set = (travel, o) => {
      P.clear();
      const vh = window.innerHeight, vw = window.innerWidth;
      if (!travel || vh > vw * 3) return;
      if (sp) sp.style.height = travel + 'px';
      const bt = box.getBoundingClientRect().top, rf = focus.getBoundingClientRect();
      // T whole pixels, so the set rests on whole pixels; o: each section's top against the focus section's, measured in
      // the flow (border boxes, so margins need no handling once fixed)
      P.T = Math.round(o && o.T != null ? o.T : Math.max(0, (vh - rf.height) / 2));
      P.off = rf.top - bt; P.travel = travel;
      P.o = els.map(e => e.getBoundingClientRect().top - rf.top);
      P.x = rf.left; P.w = rf.width;
      const Hb = box.getBoundingClientRect().height;
      box.style.height = Hb + 'px';
      els.forEach(e => { e.style.willChange = 'transform'; e.style.translate = '0 0px'; });
      if (SDA) {
        // The set's sections keep the flow and get one animation, driven by the box's own passage through the window (a
        // view timeline on the box, which itself never moves): translate = raw − G(raw) — 0 before, L after, the eased
        // difference near the stop points, raw (holding still) in the middle. The browser computes it from the scroll of
        // the very frame it draws, on its compositor, so the eased stretches neither lag nor shake. The timeline's
        // progress runs over the box's whole passage — from its top at the window's bottom (raw0) to its bottom at the
        // window's top, span = window + box — so raw = raw0 + progress · span; the parabolas are laid in as 24 straight
        // pieces each (off the curve by under 0.1 px)
        const vp = document.documentElement.clientHeight || vh, span = vp + Hb, raw0 = P.T - P.off - vp, E = P.E(), L = travel;
        const name = 'ps' + Math.random().toString(36).slice(2, 8), pts = new Map();
        const add = r => { r = Math.max(raw0, Math.min(raw0 + span, r)); pts.set(((r - raw0) / span * 100).toFixed(4), r - P.G(r)); };
        add(raw0); add(raw0 + span);
        const zone = (a, b) => { for (let k = 0; k <= 24; k++) add(a + (b - a) * k / 24); };
        if (E) { zone(-E, E); zone(L - E, L + E); } else { add(0); add(L); }
        const kf = [...pts].sort((x, y) => x[0] - y[0]).map(([f, v]) => `${f}%{translate:0 ${v.toFixed(2)}px}`).join('');
        P.css = document.createElement('style'); P.css.textContent = `@keyframes ${name}{${kf}}`; document.head.appendChild(P.css);
        box.style.viewTimelineName = '--' + name; box.style.viewTimelineAxis = 'block'; box.style.viewTimelineInset = '0px'; // not the root's scroll-padding (the nav)
        const dur = CSS.supports('animation-duration: auto') ? 'auto' : '1ms';
        els.forEach(e => { Object.assign(e.style, { translate:'', animationTimeline:'--' + name, animationDuration:dur, animationTimingFunction:'linear', animationFillMode:'both', animationName:name }); });
        P.name = name;
      }
      // (30.11, Alexandr: «each time the scroll is braked it must pause softly, now it stops dead as against a wall»;
      // «scrolling the carousel back, at the stop the page rises a little and springs back — must not be») Cancels the
      // scripted detent (onDetent, 30.11): a wheel gesture can only be cancelled at its start, so mid-gesture the
      // browser's own momentum and the script fought — the wall and the bounce. The two detents — where the stop
      // begins (raw = 0) and where it ends (raw = L) — are now the browser's own: two invisible marks in the box,
      // scroll-snap-align start + scroll-snap-stop always, under scroll-snap-type y proximity on the page while the set
      // is on. The browser brakes its momentum into a mark with its own physics and does not let one gesture carry the
      // page past it; the next gesture goes on. A mark's top = the page scroll of its detent + the root's scroll-padding
      // (the nav), measured from the box's top (the box never moves)
      const spt = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      if (!this.chromium) {
      if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
      // Proximity snapping also pulls a page that comes to rest anywhere near a mark (Chrome: within a third of the
      // window; WebKit even farther) — the row would jump back to its start after a short scroll. So between the
      // marks, and a window's height either side of them, a fine grid of ordinary snap points (every 16 px, snap-stop
      // normal): the page always rests within 8 px of a snap point and is never pulled far; only the two marks stop it
      const mk = (r, cls) => {
        const m = document.createElement('div'); m.className = cls; m.setAttribute('aria-hidden', 'true');
        m.style.top = Math.round(P.off - P.T + spt + r) + 'px'; box.appendChild(m); return m;
      };
      P.marks = [mk(0, 'pinset__snap'), mk(travel, 'pinset__snap')];
      const GS = 16, ext = Math.round(window.innerHeight);
      for (let r = -ext + GS; r < travel + ext; r += GS) if (r !== 0 && r !== travel) P.marks.push(mk(r, 'pinset__snap pinset__snap--grid'));
      document.documentElement.classList.add('snap-y');
      }
      P.on = true; P.place();
    };
    // how far the page has scrolled since the set stopped (0…travel), and the same as a share of the travel
    P.raw = () => P.on ? P.T - (nat() + P.off) : -1e9;
    P.d = () => P.on ? Math.max(0, Math.min(P.travel, P.T - (nat() + P.off))) : 0;
    P.p = () => P.travel ? P.d() / P.travel : 0;
    (this.pins || (this.pins = [])).push(P);
    return P;
  }

  clSide() {
    // (28.11, Alexandr) «Нам доверяют» from 1920px: the heading + filter column follows the page under the bar while the
    // logo grid goes by (as the css sticky did), and stops at the section's end. Played here, not by css sticky: the
    // section is held still by the solutions scene's stop (pinset, a transform), which sticky cannot see — it took the
    // layout's place and pushed the column to the section's bottom. Here the column is placed from where the section
    // and the grid really stand on screen
    const side = document.querySelector('#clients .cl-side'), grid = document.querySelector('#clients .cg');
    if (!side || !grid) return;
    const mq = matchMedia('(min-width: 1920px)');
    let raf = 0;
    const put = () => {
      raf = 0;
      if (!mq.matches) { side.style.transform = ''; return; }
      const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav')) || 60;
      const top = nav + 40, g = grid.getBoundingClientRect();
      const base = side.getBoundingClientRect().top - (parseFloat(side.dataset.y) || 0);
      const max = Math.max(0, g.bottom - (base + side.offsetHeight));
      const y = Math.max(0, Math.min(max, top - base));
      side.dataset.y = y; side.style.transform = y ? `translate3d(0,${y.toFixed(1)}px,0)` : '';
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(put); };
    this.on(window, 'scroll', ask, { passive:true });
    this.on(window, 'resize', ask, { passive:true });
    if (mq.addEventListener) mq.addEventListener('change', ask);
    put();
    this.off.push(() => { cancelAnimationFrame(raf); if (mq.removeEventListener) mq.removeEventListener('change', ask); });
  }
  history() {
    // «Наш путь» (02.12, Alexandr: «now the same behaviour in the «Наш путь» carousel on the «О нас» page»; asked about
    // his 23.11 rule — the page stops for the row only while the cursor is on it — he chose «as in «Решения»»). Cancels
    // the played stop of 23.11–28.11 (the wheel taken over mid-gesture into a virtual scroll u, page placed from it, the
    // cursor rule). Now the very engine of «Решения»:
    //   • pinset(): «Наш путь» and the section under it («Наши клиенты») sit in one .pinset box with a spacer as long as
    //     the row's travel (1.15× the row's distance); the page stops with the row's block (#hist-wrap) in the middle of
    //     the window — never above the page's top: on a tall window the stop begins at the top of the page (28.11);
    //   • through the stop the row's place is the page scroll's alone, 1:1 (no spring, no easing, 30.11);
    //   • the two detents — the start and the end of the stop — are the browser's own scroll-snap marks in Safari and
    //     Firefox, and a scripted glide in Chromium (detentGlide below), as in «Решения»;
    //   • a sideways swipe over the row: in the stop (its ends included) it moves the page scroll; outside it, while the
    //     row's block is in view, it moves the row by itself (S.ma before the stop, S.mb after it); entering the stop
    //     with such an offset, the page is set — invisibly, the set stands still — where the scroll puts the row where it
    //     already is, and the offsets are cleared (30.11, the fix of the «Решения» desync).
    // Under 1024 px, and on touch screens, the row is swiped by hand (CSS), as before
    const sec = document.getElementById('history'), blk = document.getElementById('hist-wrap'), track = document.getElementById('hist-track');
    if (!sec || !blk || !track) return;
    const PS = this.pinset(sec);
    if (!PS) return;
    const mq = matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)');
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const S = { on:false, run:0, ma:0, mb:0, prev:undefined, x:null, hz:0 };
    const paint = x => { if (S.x === x) return; S.x = x; track.style.transform = x ? `translate3d(${x.toFixed(2)}px,0,0)` : ''; };
    const ends = () => { const E = PS.E(); return [-E, PS.travel + E]; };
    const prog = raw => PS.travel ? clamp((raw - PS.G(raw)) / PS.travel, 0, 1) : 0;
    const rawAt = x => {
      const [A, B] = ends(), q = S.run > 0 ? clamp(-x / S.run, 0, 1) : 0;
      let lo = A, hi = B;
      for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (prog(m) < q) lo = m; else hi = m; }
      return (lo + hi) / 2;
    };
    const resync = raw => {
      const [, B] = ends(), x = S.prev !== undefined && S.prev > B + 1 ? -S.run + S.mb : S.ma;
      S.ma = S.mb = 0;
      const r = rawAt(x); S.prev = r;
      window.scrollTo(0, window.scrollY + (r - raw));
      paint(-S.run * prog(r));
    };
    const target = () => {
      if (!S.on || !PS.on) return;
      const raw = PS.raw(), [A, B] = ends();
      if (raw >= A - 1 && raw <= B + 1 && (S.ma || S.mb)) { resync(raw); return; }
      S.prev = raw;
      paint(raw < A - 1 ? S.ma : raw > B + 1 ? -S.run + S.mb : -S.run * prog(raw));
    };
    const measure = () => {
      S.on = mq.matches; PS.clear(); S.x = null; paint(0);
      if (!S.on) { S.ma = S.mb = 0; return; }
      S.run = Math.max(0, track.scrollWidth - track.parentElement.clientWidth);
      if (!S.run) return;
      S.ma = clamp(S.ma, -S.run, 0); S.mb = clamp(S.mb, 0, S.run);
      // the row's block in the middle of the window; never a stop the page cannot reach (above its top)
      const vh = window.innerHeight, rs = sec.getBoundingClientRect(), rb = blk.getBoundingClientRect();
      // (taller than the window: its top at the window's top, as the played stop had it — Tm, 28.11)
      const T = Math.min(Math.max(0, (vh - rb.height) / 2) - (rb.top - rs.top), rs.top + window.scrollY);
      PS.set(Math.round(S.run * 1.15), { T });
      target();
    };
    this.on(window, 'scroll', target, { passive:true });
    const onSwipe = e => {
      if (!S.on || !PS.on || !S.run || e.ctrlKey) return;
      const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerWidth : 1, dx = e.deltaX * k, dy = e.deltaY * k;
      if (!dx || Math.abs(dx) <= Math.abs(dy)) return;
      const r = blk.getBoundingClientRect(), vh = window.innerHeight;
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < Math.max(0, r.top) || e.clientY > Math.min(vh, r.bottom)) return;
      S.hz = performance.now();
      let raw = PS.raw();
      const [a, b] = ends();
      if (raw >= a - 1 && raw <= b + 1 && (S.ma || S.mb)) { resync(raw); raw = PS.raw(); }
      if (raw < a - 1 || raw > b + 1) {
        const key = raw < a - 1 ? 'ma' : 'mb', lo = key === 'ma' ? -S.run : 0, hi = key === 'ma' ? 0 : S.run;
        const v = clamp(S[key] - dx, lo, hi);
        if (v === S[key]) return;
        e.preventDefault(); S[key] = v; target(); return;
      }
      const p = prog(raw);
      if ((p <= 0 && dx < 0) || (p >= 1 && dx > 0)) return;
      e.preventDefault();
      window.scrollBy(0, rawAt(-S.run * p - dx) - raw);
    };
    this.on(window, 'wheel', onSwipe, { passive:false });
    if (this.chromium) this.detentGlide(PS, () => S.on && PS.on, () => S.hz);
    let rt = 0; const onResize = () => { clearTimeout(rt); rt = setTimeout(measure, 150); };
    this.on(window, 'resize', onResize, { passive:true });
    if (mq.addEventListener) mq.addEventListener('change', measure);
    measure();
    this.off.push(() => { clearTimeout(rt); if (mq.removeEventListener) mq.removeEventListener('change', measure); PS.clear(); });
  }
  // (02.12) the Chromium detents of a pinset stop, for «Наш путь»: the same as the inline handler in scene() for
  // «Решения» (30.11 — see there): every vertical wheel gesture is taken from its first event and scrolled by the
  // script (trackpad 1:1, a mouse notch as a 140 ms ease-out); a gesture that would carry past the start or the end of
  // the stop glides into it at constant deceleration from its own speed and stops; the next gesture goes on. active()
  // says whether the stop is on; hz() is the time of the last sideways swipe, which ends a vertical gesture
  detentGlide(PS, active, hz) {
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const W = { g:null, raf:0, set:null, tgt:null, prevT:0 };
    const stopAnim = () => { if (W.raf) cancelAnimationFrame(W.raf); W.raf = 0; W.tgt = null; };
    const maxY = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const put = y => { y = clamp(y, 0, maxY()); W.set = y; window.scrollTo(0, y); };
    const animate = (y0, y1, T, quad) => {
      stopAnim(); W.tgt = y1; W.set = y0; const t0 = performance.now();
      const f = () => {
        W.raf = 0; if (this.dead) return;
        if (W.set !== null && Math.abs(window.scrollY - W.set) > 2) { W.tgt = null; return; }
        const t = Math.min(1, (performance.now() - t0) / T), e = quad ? 1 - (1 - t) * (1 - t) : 1 - Math.pow(1 - t, 3);
        put(y0 + (y1 - y0) * e);
        if (t < 1) W.raf = requestAnimationFrame(f); else W.tgt = null;
      };
      W.raf = requestAnimationFrame(f);
    };
    const scrollable = (el, dir) => {
      for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        const cs = getComputedStyle(el);
        if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1 &&
            (dir > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0)) return true;
      }
      return false;
    };
    const onGlide = e => {
      if (!active() || e.ctrlKey || document.documentElement.classList.contains('nav-open')) return;
      const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1, dy = e.deltaY * k, dx = e.deltaX * k;
      if (!dy || Math.abs(dx) >= Math.abs(dy)) return;
      const now = performance.now(), dir = dy > 0 ? 1 : -1;
      if (scrollable(e.target, dir)) return;
      let g = W.g;
      const fresh = !g || now - g.t > 180 || dir !== g.dir || (hz() > g.t) || (g.done && Math.abs(dy) > Math.max(12, 2.2 * g.last));
      const gapPrev = now - W.prevT; W.prevT = now;
      e.preventDefault();
      if (fresh) {
        if (g && g.done) stopAnim();
        const y = W.tgt !== null ? W.tgt : window.scrollY, ys = window.scrollY - PS.raw();
        const ds = [ys, ys + PS.travel].filter(D => (D - y) * dir > 1);
        g = W.g = { dir, t:now, last:Math.abs(dy), D: ds.length ? (dir > 0 ? Math.min(...ds) : Math.max(...ds)) : null, done:false, h:[] };
      }
      g.t = now; g.last = Math.abs(dy);
      if (g.done) return;
      g.h.push([now, Math.abs(dy)]); while (g.h.length > 1 && now - g.h[0][0] > 80) g.h.shift();
      const notch = e.deltaMode !== 0 || (Math.abs(dy) >= 50 && (fresh || gapPrev > 50));
      const y = W.tgt !== null ? W.tgt : window.scrollY;
      if (g.D !== null) {
        const dist = (g.D - y) * dir;
        const span = Math.max(48, now - g.h[0][0]), v = notch ? Math.abs(dy) / 140 : Math.max(0.05, g.h.reduce((a, x) => a + x[1], 0) / span);
        if (dist <= (notch ? Math.abs(dy) : Math.max(Math.abs(dy), v * 330))) {
          g.done = true;
          const y0 = window.scrollY, rest = (g.D - y0) * dir;
          animate(y0, g.D, clamp(2 * Math.max(0, rest) / v, 120, 700), true);
          return;
        }
      }
      if (notch) animate(window.scrollY, y + dy, 140, false);
      else { stopAnim(); put(y + dy); }
    };
    this.on(window, 'wheel', onGlide, { passive:false });
    this.off.push(stopAnim);
  }
  renderVals() { return {}; }
}
