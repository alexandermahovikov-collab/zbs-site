// Frame-by-frame helpers for the scroll regression checks (tests/scroll/run.mjs).
// Frames come from the compositor (CDP Page.screencastFrame) with the scroll offset they were drawn at, so a part of
// the page that a script moves a frame late shows up as a frame where it stands off where the scroll puts it.
// Positions are read from small markers of a unique colour injected into the elements under test (8 × 8 px,
// absolutely placed, pointer-events none): they move with their element and change nothing around them.
import { launch, loadSharp } from '../lib/pw.mjs';
export { launch };
const sharp = loadSharp();

export const COLORS = { a: [255, 0, 255], b: [0, 255, 255], c: [255, 255, 0], d: [0, 255, 0], e: [255, 0, 0] };

/** Put a marker into each element: list of { key, sel, top?, bottom?, left? } (px, from the element's edges) */
export async function addMarkers(page, list) {
  await page.evaluate(({ list, COLORS }) => {
    for (const m of list) {
      const el = document.querySelector(m.sel); if (!el) throw new Error('no ' + m.sel);
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      const d = document.createElement('i'); d.className = 'zbs-test-marker'; d.dataset.k = m.key;
      const [r, g, b] = COLORS[m.key];
      Object.assign(d.style, { position: 'absolute', left: (m.left ?? 2) + 'px', width: '8px', height: '8px', background: `rgb(${r},${g},${b})`,
        zIndex: 2147483647, pointerEvents: 'none', display: 'block', mixBlendMode: 'normal', opacity: '1' });
      if (m.bottom != null) d.style.bottom = m.bottom + 'px'; else d.style.top = (m.top ?? 0) + 'px';
      el.appendChild(d);
    }
  }, { list, COLORS });
}

/** where each marker's top is on the screen now (layout, CSS px) */
export const markerTops = page => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.zbs-test-marker')].map(m => [m.dataset.k, m.getBoundingClientRect().top])));

/** Record compositor frames while `act` runs. Returns [{ sy, png }] */
export async function cast(ctx, page, act, settle = 400) {
  const c = await ctx.newCDPSession(page);
  const frames = [];
  c.on('Page.screencastFrame', f => {
    const png = Buffer.from(f.data, 'base64');
    // the frame's width in device px is in its PNG header (IHDR)
    frames.push({ sy: f.metadata.scrollOffsetY, pw: png.readUInt32BE(16), png });
    c.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await c.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  await page.waitForTimeout(150);
  await act();
  await page.waitForTimeout(settle);
  await c.send('Page.stopScreencast');
  await c.detach().catch(() => {});
  return frames;
}

/** Decode a frame (or only a region of it, in device px: { left, top, width, height }) to RGB */
export async function raw(png, region) {
  let s = sharp(png);
  if (region) {
    const m = await s.metadata();
    const left = Math.max(0, Math.floor(region.left || 0)), top = Math.max(0, Math.floor(region.top || 0));
    const width = Math.min(m.width - left, Math.ceil(region.width || m.width)), height = Math.min(m.height - top, Math.ceil(region.height || m.height));
    s = sharp(png).extract({ left, top, width, height });
  }
  const { data, info } = await s.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}
/** the left strip where the markers are (full height), and the frame's scale (device px per CSS px) */
export async function strip(png, cssW, cssX = 40) {
  const m = await sharp(png).metadata(), sc = m.width / cssW;
  return { img: await raw(png, { left: 0, top: 0, width: Math.ceil(cssX * sc), height: m.height }), sc };
}

/** The marker's top in a decoded frame, in CSS px (null when not on screen). xMax limits the search to the left strip */
export function findMarker(img, key, scale, xMax = 40) {
  const [R, G, B] = COLORS[key], { data, w, h } = img, xm = Math.min(w, Math.ceil(xMax * scale));
  let y0 = -1, y1 = -1, n = 0;
  for (let y = 0; y < h; y++) {
    let c = 0;
    for (let x = 0; x < xm; x++) { const i = (y * w + x) * 3; if (Math.abs(data[i] - R) < 24 && Math.abs(data[i + 1] - G) < 24 && Math.abs(data[i + 2] - B) < 24) c++; }
    if (c >= 3 * scale) { if (y0 < 0) y0 = y; y1 = y; n++; }
  }
  // whole and unclipped only: not cut by the screen's edge, all 8 rows found (a marker under the nav's frosted glass
  // loses its colour and is not found at all)
  if (y0 <= 0 || y1 >= h - 1 || n < 7 * scale) return null;
  // whole rows of the marker: its middle, less half its height
  return ((y0 + y1 + 1) / 2) / scale - 4;
}

export const frame2 = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
