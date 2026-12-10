import { A } from './dc.js';

export default function (Component) {
(function () {
  const KEYS = ['all', 'fin', 'gov', 'edu', 'ext', 'prv'];
  const base = Component.prototype.renderVals;
  Component.prototype.renderVals = function () {
    const v = base ? base.call(this) : {};
    const f = (this.state && this.state.cf) || 'all';
    const o = { cf: f };
    KEYS.forEach(k => { o['on_' + k] = f === k ? 'true' : 'false'; o['pick_' + k] = () => this.setState({ cf: k }); });
    return Object.assign({}, v, o);
  };
})();


(function () {
  // (28.11) «Сертификаты»: which document the right column shows (cs), which of its versions (cv), and which scans
  // have been asked for (ld): a scan loads when it is first shown, not with the page
  const D = {"c0": {"n": 4, "u": [A("assets/certs/cert-c0-0.jpg"), A("assets/certs/cert-c0-1.jpg"), A("assets/certs/cert-c0-2.jpg"), A("assets/certs/cert-c0-3.jpg")]}, "c1": {"n": 4, "u": [A("assets/certs/cert-c1-0.jpg"), A("assets/certs/cert-c1-1.jpg"), A("assets/certs/cert-c1-2.jpg"), A("assets/certs/cert-c1-3.jpg")]}, "c2": {"n": 4, "u": [A("assets/certs/cert-c2-0.jpg"), A("assets/certs/cert-c2-1.jpg"), A("assets/certs/cert-c2-2.jpg"), A("assets/certs/cert-c2-3.jpg")]}, "c3": {"n": 4, "u": [A("assets/certs/cert-c3-0.jpg"), A("assets/certs/cert-c3-1.jpg"), A("assets/certs/cert-c3-2.jpg"), A("assets/certs/cert-c3-3.jpg")]}, "c4": {"n": 2, "u": [A("assets/certs/cert-c4-0.jpg"), A("assets/certs/cert-c4-1.jpg")]}, "c5": {"n": 2, "u": [A("assets/certs/cert-c5-0.jpg"), A("assets/certs/cert-c5-1.jpg")]}, "c6": {"n": 2, "u": [A("assets/certs/cert-c6-0.jpg"), A("assets/certs/cert-c6-1.jpg")]}, "c7": {"n": 1, "u": [A("assets/certs/cert-c7-0.jpg")]}, "c8": {"n": 3, "u": [A("assets/certs/cert-c8-0.jpg"), A("assets/certs/cert-c8-1.jpg"), A("assets/certs/cert-c8-2.jpg")]}, "c9": {"n": 3, "u": [A("assets/certs/cert-c9-0.jpg"), A("assets/certs/cert-c9-1.jpg"), A("assets/certs/cert-c9-2.jpg")]}};
  const KEYS = Object.keys(D);
  const phone = () => window.matchMedia('(max-width:639px)').matches;
  // the window's height; in the canvas overview (one very tall frame, 3:1 and taller) a laptop's 900px, as the CSS
  const vph = () => { const w = window.innerWidth, h = document.documentElement.clientHeight || window.innerHeight; return (w >= 700 && h >= 3 * w) ? 900 : h; };
  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cur = self => (self.state && self.state.cs) || 'c0';
  const ver = self => (self.state && self.state.cv) || 0;
  const choose = (self, k, n, tap) => {
    if (cur(self) === k && ver(self) === n) return;
    const ld = Object.assign({}, (self.state && self.state.ld) || {}); ld[cur(self) + ':' + ver(self)] = true; ld[k + ':' + n] = true;
    if (tap && cur(self) !== k) self._cvTap = true;
    self.setState({ cs: k, cv: n, ld });
  };
  const base = Component.prototype.renderVals;
  Component.prototype.renderVals = function () {
    const v = base ? base.call(this) : {};
    const c = cur(this), n = ver(this), ld = (this.state && this.state.ld) || {}, ph = phone();
    const o = { cs: c, cv: String(n), cs_n: KEYS.indexOf(c) + 1 };
    KEYS.forEach(k => {
      const on = k === c;
      o['on_' + k] = on ? 'true' : 'false';
      o['pick_' + k] = () => choose(this, k, 0, true);
      const shown = on ? n : 0;
      for (let i = 0; i < D[k].n; i++) {
        o['on_' + k + '_' + i] = i === shown ? 'true' : 'false';
        o['pv_' + k + '_' + i] = (j => () => choose(this, k, j, true))(i);
        o['s_' + k + '_' + i] = (ld[k + ':' + i] || (on && i === n) || (ph && i === 0)) ? D[k].u[i] : null;
      }
    });
    return Object.assign({}, v, o);
  };

  const parts = () => {
    const cv = document.querySelector('.cv'); if (!cv) return null;
    const view = cv.querySelector('.cv__view'), stage = cv.querySelector('.cv__stage'), list = cv.querySelector('.cv__list');
    return { cv, view, stage, list, sec: cv.closest('.cv-sec'), win: cv.querySelector('.cv__win'), figs: Array.from(stage.children), cards: Array.from(list.querySelectorAll('li')), caps: Array.from(cv.querySelectorAll('.cv__cap')) };
  };
  // the scan's height: the window less the bar, 24px above and below and the tallest caption (so the scan keeps one
  // size whichever document or version is shown); not below 320px; never wider than the column (A4: × 1.4145)
  const size = P => {
    if (phone()) { P.cv.style.removeProperty('--cv-h'); return; }
    let cap = 0; P.caps.forEach(c => { const cs = getComputedStyle(c); cap = Math.max(cap, c.offsetHeight + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom)); });
    const vp = vph();
    const nav = parseFloat(getComputedStyle(P.cv).getPropertyValue('--nav')) || 60;
    const h = Math.max(320, Math.min(vp - nav - 80 - cap, P.view.clientWidth * 1.4145));
    P.cv.style.setProperty('--cv-h', Math.floor(h) + 'px');
  };
  const step = P => P.figs.length > 1 ? P.figs[1].offsetLeft - P.figs[0].offsetLeft : P.stage.clientWidth;
  const showCard = (P, i, smooth) => {
    const li = P.cards[i]; if (!li) return;
    const lr = P.list.getBoundingClientRect(), r = li.getBoundingClientRect(), pad = parseFloat(getComputedStyle(P.list).paddingLeft) || 0;
    let d = 0;
    if (r.left < lr.left + pad) d = r.left - lr.left - pad;
    else if (r.right > lr.right - pad) d = r.right - lr.right + pad;
    if (Math.abs(d) > 1) P.list.scrollBy({ left: d, behavior: smooth && !reduce() ? 'smooth' : 'auto' });
  };
  const goStage = (self, P, i, smooth) => {
    const left = i * step(P);
    if (Math.abs(P.stage.scrollLeft - left) < 2) return;
    self._cvGo = { i, until: performance.now() + 1200 };
    P.stage.scrollTo({ left, behavior: smooth && !reduce() ? 'smooth' : 'auto' });
  };
  const dm = Component.prototype.componentDidMount, du = Component.prototype.componentDidUpdate, wu = Component.prototype.componentWillUnmount;
  Component.prototype.componentDidMount = function () {
    if (dm) dm.call(this);
    const P = parts(); if (!P) return;
    const offs = [];
    // (30.11) the section is one window tall plus however far the list runs; while it stands on the screen the
    // page's scroll moves the list, one pixel for one pixel
    let run = 0, praf = 0;
    const place = () => {
      praf = 0;
      if (phone() || !P.sec) { P.list.style.transform = ''; return; }
      const top = P.sec.getBoundingClientRect().top;
      const y = run > 0 ? Math.min(run, Math.max(0, -top)) : 0;
      P.list.style.transform = 'translate3d(0,' + (-y) + 'px,0)';
    };
    const pin = () => {
      if (!P.sec) return;
      if (phone()) { P.sec.style.height = ''; run = 0; place(); return; }
      const vp = vph();
      run = Math.max(0, Math.ceil(P.list.scrollHeight - P.win.clientHeight));
      P.sec.style.height = (vp + run) + 'px';
      place();
    };
    const onPageScroll = () => { if (!praf) praf = requestAnimationFrame(place); };
    window.addEventListener('scroll', onPageScroll, { passive: true, capture: true });
    offs.push(() => { window.removeEventListener('scroll', onPageScroll, { capture: true }); cancelAnimationFrame(praf); });
    // keyboard: a focused card out of the window brings the page (and with it the list) to it
    const onFocus = e => {
      if (phone() || !e.target.closest || !e.target.closest('.cv__b')) return;
      const r = e.target.getBoundingClientRect(), w = P.win.getBoundingClientRect();
      let d = 0;
      if (r.top < w.top + 24) d = r.top - w.top - 24; else if (r.bottom > w.bottom - 56) d = r.bottom - w.bottom + 56;
      if (d) window.scrollBy({ top: d, behavior: reduce() ? 'auto' : 'smooth' });
    };
    P.list.addEventListener('focusin', onFocus); offs.push(() => P.list.removeEventListener('focusin', onFocus));
    const resize = () => { size(P); pin(); };
    // (30.11) a scan's frame shows the loading glint until its image has arrived
    const mark = img => { const a = img.closest('.cv__pg'); if (a) a.setAttribute('data-ready', ''); };
    const ready = () => P.stage.querySelectorAll('.cv__pg img').forEach(img => { if (img.getAttribute('src') && img.complete && img.naturalWidth) mark(img); });
    const onImg = e => { if (e.target && e.target.tagName === 'IMG') mark(e.target); };
    P.stage.addEventListener('load', onImg, true); P.stage.addEventListener('error', onImg, true);
    offs.push(() => { P.stage.removeEventListener('load', onImg, true); P.stage.removeEventListener('error', onImg, true); });
    ready();
    this._cvReady = ready;
    resize();
    window.addEventListener('resize', resize, { passive: true }); offs.push(() => window.removeEventListener('resize', resize));
    if (window.ResizeObserver) { const ro = new ResizeObserver(resize); ro.observe(P.view); ro.observe(P.list); ro.observe(P.win); P.caps.forEach(c => ro.observe(c)); offs.push(() => ro.disconnect()); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
    let raf = 0;
    const onScroll = () => {
      if (!phone() || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const i = Math.min(P.figs.length - 1, Math.max(0, Math.round(P.stage.scrollLeft / step(P))));
        const go = this._cvGo;
        if (go) { if (i !== go.i && performance.now() < go.until) return; this._cvGo = null; }
        choose(this, KEYS[i], 0, false);
      });
    };
    P.stage.addEventListener('scroll', onScroll, { passive: true }); offs.push(() => { P.stage.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); });
    const mq = window.matchMedia('(max-width:639px)');
    const onMq = () => { this.forceUpdate(); resize(); if (mq.matches) { const i = KEYS.indexOf(cur(this)); goStage(this, P, i, false); showCard(P, i, false); } };
    if (mq.addEventListener) { mq.addEventListener('change', onMq); offs.push(() => mq.removeEventListener('change', onMq)); }
    this._cvOff = () => offs.forEach(f => f());
  };
  Component.prototype.componentDidUpdate = function (pp, ps) {
    if (du) du.call(this, pp, ps);
    if (this._cvReady) this._cvReady();
    const was = (ps && ps.cs) || 'c0', now = cur(this);
    if (was === now) return;
    const tap = this._cvTap; this._cvTap = false;
    if (!phone()) return;
    const P = parts(); if (!P) return;
    const i = KEYS.indexOf(now);
    if (tap) goStage(this, P, i, true);
    showCard(P, i, true);
  };
  Component.prototype.componentWillUnmount = function () {
    if (this._cvOff) { this._cvOff(); this._cvOff = null; }
    if (wu) wu.call(this);
  };
})();
}
