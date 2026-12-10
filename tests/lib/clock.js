// Init script (runs before any page script): a virtual clock and a manual frame pump, so the site and the reference
// render show the same animation frame at a screenshot.
//  - performance.now() / Date.now() return virtual time V; V moves only when the harness pumps frames.
//  - requestAnimationFrame callbacks are queued and run only by window.__pump(n): each pumped frame adds exactly
//    1000/60 ms to V and calls the queued callbacks with V, like a perfect 60 Hz display.
//  - Math.random is a seeded PRNG (same seed on both sides).
// CSS transitions/animations and Web Animations still run on real time; before a screenshot window.__freezeCss()
// jumps every finite time-based one to its end and parks infinite ones at 0. Scroll-driven animations
// (animation-timeline: scroll()/view(), used by the prototype's stops) are left alone — Playwright's own
// animations:'disabled' finishes those too and so shows a pinned section at the wrong place; it must not be used.
// Scroll events, IntersectionObserver, ResizeObserver, timers are real.
(() => {
  const FRAME = 1000 / 60, EPOCH = 1765353600000;
  let V = 1000;
  const realRAF = window.requestAnimationFrame.bind(window);
  window.__realFrame = () => new Promise(r => realRAF(() => r()));
  performance.now = () => V;
  Date.now = () => EPOCH + V;
  let s = 0x2F6E2B1 | 0;
  Math.random = () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const q = new Map(); let id = 0;
  window.requestAnimationFrame = cb => { const i = ++id; q.set(i, cb); return i; };
  window.cancelAnimationFrame = i => { q.delete(i); };
  window.__pump = (n = 1) => {
    for (let k = 0; k < n; k++) {
      V += FRAME;
      const cbs = [...q.values()]; q.clear();
      for (const cb of cbs) { try { cb(V); } catch (e) { console.error(e); } }
    }
    return q.size;
  };
  window.__freezeCss = () => {
    let n = 0;
    for (const a of document.getAnimations()) {
      const tl = a.timeline;
      if (tl && typeof DocumentTimeline !== 'undefined' && !(tl instanceof DocumentTimeline)) continue; // scroll-driven
      try {
        const t = a.effect && a.effect.getComputedTiming();
        if (t && t.endTime === Infinity) { a.pause(); a.currentTime = 0; } else a.finish();
        n++;
      } catch { /* ignore */ }
    }
    return n;
  };
  // n frames, each followed by a real browser frame, so layout, scroll events and observers run in between
  window.__settle = async (n = 30, per = 2) => { for (let k = 0; k < n; k++) { window.__pump(per); await window.__realFrame(); } };
  // scroll from where we are to y in user-sized steps; each step is a real frame plus `per` pumped frames
  window.__scrollTo = async (y, step = 120, per = 2) => {
    const max = () => Math.max(0, document.documentElement.scrollHeight - innerHeight);
    for (let guard = 0; guard < 2000; guard++) {
      const cur = window.scrollY, tgt = Math.min(y, max());
      if (Math.abs(tgt - cur) < 1) break;
      const nx = cur + Math.sign(tgt - cur) * Math.min(step, Math.abs(tgt - cur));
      window.scrollTo(0, nx);
      await window.__realFrame();
      window.__pump(per);
      if (Math.abs(window.scrollY - cur) < 0.5 && Math.abs(window.scrollY - nx) > 1) break; // cannot move further
    }
    return window.scrollY;
  };
})();
