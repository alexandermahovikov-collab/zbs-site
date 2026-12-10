import { A } from './dc.js';

export default function (Component) {
(function () {
  // (25.11) the direction filter of «Вендоры, с которыми мы работаем». ROWS: half the vendors shown, rounded up,
  // so the two columns of a giant screen split the filtered list evenly
  const ROWS = {"all": 13, "sto": 2, "sec": 6, "srv": 4, "tel": 2, "dc": 1};
  const KEYS = Object.keys(ROWS);
  // (25.11, Alexandr: «whenever I change the direction the page goes up to the very top of the light section»; then
  // «no throw down and back up»; then «a smooth scroll, only without the jump when the page changes height»;
  // (26.11): «still a jerk while the heading is fully on screen — scroll me where I need to be first, and only then
  // change the page's height») A pick marks its button at once, glides the page up to the top of the section with the
  // old list still in place, and filters the list only once the page has arrived — so nothing changes height under
  // the reader (the sticky heading, held by the list's height, no longer jumps either). Arrival is watched frame by
  // frame, not with «scrollend», which Safari lacks: within a pixel of the top, or the page has stopped moving. The
  // browser's scroll anchoring is off while the list changes. Already at the top, or reduced motion: no glide
  // (26.11, Alexandr: «now make the logos change with a fade») On arrival the list fades out (140 ms), changes, and
  // fades back in (240 ms); the heading and the direction buttons stay as they are. Picking the direction already
  // shown, or reduced motion: no fade
  let job = 0, fx = [];
  const stopFx = () => { fx.forEach(a => a.cancel()); fx = []; };
  const pick = (c, k) => {
    const sec = document.getElementById('vendors');
    const root = document.documentElement;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    cancelAnimationFrame(job);
    stopFx();
    const swap = () => {
      root.style.overflowAnchor = 'none';
      c.setState({ vsel: k, vf: k });
      requestAnimationFrame(() => requestAnimationFrame(() => { root.style.overflowAnchor = ''; }));
    };
    const apply = () => {
      const list = sec && sec.querySelector('.tl');
      const same = ((c.state && c.state.vf) || 'all') === k;
      if (same || reduce || !list || !list.animate) { swap(); return; }
      const out = list.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-in', fill: 'forwards' });
      fx = [out];
      out.onfinish = () => {
        swap();
        requestAnimationFrame(() => {
          const inn = list.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
          out.cancel();                                // the fade-in holds the list at 0 from here
          fx = [inn];
          inn.onfinish = () => { fx = []; };
        });
      };
    };
    if (!sec) { swap(); return; }
    const top = Math.max(0, Math.round(sec.getBoundingClientRect().top + window.scrollY));
    if (Math.abs(window.scrollY - top) <= 1) { apply(); return; }
    if (reduce) { window.scrollTo({ top, behavior: 'instant' }); apply(); return; }
    c.setState({ vsel: k });
    window.scrollTo({ top, behavior: 'smooth' });
    const t0 = performance.now();
    let last = window.scrollY, still = 0, moved = false;
    const watch = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) >= 0.5) moved = true;
      // «stopped» counts only once the glide has begun (or 300 ms on): the first frames may not move yet
      still = Math.abs(y - last) < 0.5 && (moved || performance.now() - t0 > 300) ? still + 1 : 0; last = y;
      if (Math.abs(y - top) <= 1 || still >= 8 || performance.now() - t0 > 2000) { job = 0; apply(); return; }
      job = requestAnimationFrame(watch);
    };
    job = requestAnimationFrame(watch);
  };
  const base = Component.prototype.renderVals;
  Component.prototype.renderVals = function () {
    const v = base ? base.call(this) : {};
    const f = (this.state && this.state.vf) || 'all';
    const sel = (this.state && this.state.vsel) || f;
    const o = { vf: f, tl_rows: ROWS[f] };
    KEYS.forEach(k => { o['on_' + k] = sel === k ? 'true' : 'false'; o['pick_' + k] = () => pick(this, k); });
    return Object.assign({}, v, o);
  };
})();
}
