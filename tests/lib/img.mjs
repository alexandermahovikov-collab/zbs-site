// Pixel comparison of two screenshots of the same viewport size.
import { loadSharp } from './pw.mjs';
const sharp = loadSharp();

const raw = async buf => {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};

// a pixel differs when any channel differs by more than TH (anti-aliasing tolerance)
export const TH = 40;

/**
 * a, b: PNG buffers. mask: [{x,y,w,h}] regions (canvases) excluded from the masked score.
 * Returns { full, masked, rows } — full/masked are % of differing pixels; rows = per-row differing counts (masked).
 */
export async function compare(a, b, mask = []) {
  const A = await raw(a), B = await raw(b);
  const w = Math.min(A.w, B.w), h = Math.min(A.h, B.h);
  const inMask = new Uint8Array(w * h);
  for (const r of mask) {
    const x0 = Math.max(0, Math.floor(r.x)), y0 = Math.max(0, Math.floor(r.y));
    const x1 = Math.min(w, Math.ceil(r.x + r.w)), y1 = Math.min(h, Math.ceil(r.y + r.h));
    for (let y = y0; y < y1; y++) inMask.fill(1, y * w + x0, y * w + x1);
  }
  const out = Buffer.alloc(w * h * 3);
  let nFull = 0, nMasked = 0, nUnmasked = 0;
  const rows = new Uint32Array(h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ia = (y * A.w + x) * 3, ib = (y * B.w + x) * 3, o = (y * w + x) * 3, m = inMask[y * w + x];
    const d = Math.max(Math.abs(A.data[ia] - B.data[ib]), Math.abs(A.data[ia + 1] - B.data[ib + 1]), Math.abs(A.data[ia + 2] - B.data[ib + 2]));
    const g = (B.data[ib] * 0.3 + B.data[ib + 1] * 0.59 + B.data[ib + 2] * 0.11) * 0.35 + 150;
    if (d > TH) {
      nFull++;
      if (!m) { nMasked++; rows[y]++; out[o] = 230; out[o + 1] = 20; out[o + 2] = 40; }
      else { out[o] = 120; out[o + 1] = 60; out[o + 2] = 200; }
    } else if (m) { out[o] = g * 0.8; out[o + 1] = g * 0.85; out[o + 2] = Math.min(255, g * 1.1); }
    else { out[o] = out[o + 1] = out[o + 2] = g; }
    if (!m) nUnmasked++;
  }
  const diff = await sharp(out, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
  // a differing size is itself a defect: note it
  return {
    full: +(100 * nFull / (w * h)).toFixed(3),
    masked: +(100 * nMasked / Math.max(1, nUnmasked)).toFixed(3),
    diff, rows: Array.from(rows), sizeA: [A.w, A.h], sizeB: [B.w, B.h],
  };
}

const label = (text, w) => Buffer.from(
  `<svg width="${w}" height="28" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#222"/>` +
  `<text x="8" y="19" font-family="DejaVu Sans, sans-serif" font-size="14" fill="#fff">${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`);

/** site | reference | diff, with a caption bar on each; returns a PNG (or JPEG if jpeg=true) buffer */
export async function sideBySide(site, ref, diff, caption, { jpeg = false, scale = 1 } = {}) {
  const parts = [site, ref, diff];
  const metas = await Promise.all(parts.map(p => sharp(p).metadata()));
  const w = Math.max(...metas.map(m => m.width)), h = Math.max(...metas.map(m => m.height));
  const gap = 8, W = w * 3 + gap * 2, H = h + 28;
  const names = [`SITE — ${caption}`, 'REFERENCE (prototype)', 'DIFF (red = differs by > 40 in a channel)'];
  const comps = [];
  parts.forEach((p, i) => {
    comps.push({ input: label(names[i], w), left: i * (w + gap), top: 0 });
    comps.push({ input: p, left: i * (w + gap), top: 28 });
  });
  let img = sharp({ create: { width: W, height: H, channels: 3, background: '#888' } }).composite(comps);
  if (scale !== 1) img = sharp(await img.png().toBuffer()).resize(Math.round(W * scale));
  return jpeg ? img.jpeg({ quality: 72 }).toBuffer() : img.png().toBuffer();
}
