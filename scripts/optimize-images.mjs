#!/usr/bin/env node
// Image pipeline for public/assets. Works on the files in the repo, in place, and is idempotent: a second run finds
// nothing to do (or only re-checks that every derived file exists). Run from the repo root:
//   node scripts/optimize-images.mjs            # do the work
//   node scripts/optimize-images.mjs --dry      # only report what would change
//   node scripts/optimize-images.mjs --force    # rebuild every derived file
// sharp comes with Astro (node_modules/sharp); svgo too (node_modules/svgo).
//
// What it does (decisions in docs/tz/01 — perf report):
//  1. Certificate scans (assets/certs/cert-*.jpg, 2480×3508 or 1680×2375, shown in the about page's viewer and loaded
//     on first show by ext-about.js): a viewer copy cert-*.webp, 1600px wide (covers the viewer's largest practical
//     size, ~800 css px wide on a 2560×1440 window, at 2× DPR), WebP q78. The JPEG stays: it is the full-resolution
//     document the «Открыть в полном размере» link opens.
//  2. Letters of thanks (assets/logos/logo-pismo-*.jpg, 1100px wide, shown as cards ≤ 330 css px wide): card copies
//     -400.webp and -700.webp for srcset. The JPEG stays as the full-size link target.
//  3. Viewer list thumbnails (assets/img/img*.jpg, 128×181, shown ≤ 52 css px wide): WebP q82 at the same size; the
//     JPEG is removed.
//  4. Award badges (logo-iso / -lider-goda-2018 / -russkii-registr / -samruk-kazyna .png, 160×160, shown at 34–44px):
//     lossless WebP (pixel-identical, verified) as <name>-badge.webp; the PNG is removed.
//  5. Lossless recompression in place, kept only when smaller AND pixel-identical (decoded RGBA compared byte for
//     byte): every other PNG (logos, grain textures) and every lossless (VP8L) WebP logo. Lossy WebP logos are left
//     alone: re-encoding them would only lose quality.
//  6. SVG logos through svgo (preset-default, viewBox kept); kept only when smaller and the rasterised result (librsvg,
//     4× size) differs from the original by no more than anti-aliasing noise.
// Logos are never resized: their rendered size is set by figure area in CSS (invariant 4), and their pixels stay.
import { readdir, readFile, writeFile, stat, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A = path.join(ROOT, 'public', 'assets');
const DRY = process.argv.includes('--dry');
const FORCE = process.argv.includes('--force');
const log = (...a) => console.log(...a);
const kb = n => (n / 1024).toFixed(1) + ' KB';
let saved = 0;

const ls = async (dir, re) => (await readdir(path.join(A, dir))).filter(f => re.test(f)).sort().map(f => path.join(A, dir, f));
const size = async f => (await stat(f)).size;
const rgba = async input => sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const samePixels = async (a, b) => {
  const [x, y] = await Promise.all([rgba(a), rgba(b)]);
  return x.info.width === y.info.width && x.info.height === y.info.height && x.data.equals(y.data);
};
const write = async (file, buf, note) => {
  log(`  ${DRY ? 'would write' : 'write'} ${path.relative(ROOT, file)}  ${kb(buf.length)}${note ? '  ' + note : ''}`);
  if (!DRY) await writeFile(file, buf);
};
const remove = async file => {
  log(`  ${DRY ? 'would remove' : 'remove'} ${path.relative(ROOT, file)}`);
  if (!DRY) await unlink(file);
};
const need = async (out, src) => FORCE || !existsSync(out) || (src && (await stat(out)).mtimeMs < (await stat(src)).mtimeMs);

// 1. certificate scans → viewer copies
log('certs: viewer copies (1600w WebP q78)');
for (const jpg of await ls('certs', /^cert-.*\.jpg$/)) {
  const out = jpg.replace(/\.jpg$/, '.webp');
  if (!(await need(out, jpg))) continue;
  const buf = await sharp(jpg).resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 78, effort: 6 }).toBuffer();
  await write(out, buf, `(from ${kb(await size(jpg))} JPEG ${(await sharp(jpg).metadata()).width}w)`);
}

// 2. letters of thanks → card copies for srcset
log('letters: card copies (400w / 700w WebP q80)');
for (const jpg of await ls('logos', /^logo-pismo-.*\.jpg$/)) {
  for (const w of [400, 700]) {
    const out = jpg.replace(/\.jpg$/, `-${w}.webp`);
    if (!(await need(out, jpg))) continue;
    await write(out, await sharp(jpg).resize({ width: w, withoutEnlargement: true }).webp({ quality: 80, effort: 6 }).toBuffer());
  }
}

// 3. viewer list thumbnails → WebP, JPEG removed
log('viewer thumbnails: WebP q82, same size');
for (const jpg of await ls('img', /^img(-\d+)?\.jpg$/)) {
  const out = jpg.replace(/\.jpg$/, '.webp');
  if (await need(out)) await write(out, await sharp(jpg).webp({ quality: 82, effort: 6 }).toBuffer(), `(was ${kb(await size(jpg))})`);
  if (DRY || existsSync(out)) { saved += Math.max(0, (await size(jpg)) - (DRY ? 0 : await size(out))); await remove(jpg); }
}

// 4. award badges → lossless WebP, PNG removed
log('badges: lossless WebP');
for (const name of ['logo-iso', 'logo-lider-goda-2018', 'logo-russkii-registr', 'logo-samruk-kazyna']) {
  const png = path.join(A, 'logos', name + '.png'), out = path.join(A, 'logos', name + '-badge.webp');
  if (!existsSync(png)) continue;
  const buf = await sharp(png).webp({ lossless: true, effort: 6, exact: true }).toBuffer();
  if (!(await samePixels(png, buf))) { log(`  SKIP ${name}: lossless WebP is not pixel-identical`); continue; }
  saved += (await size(png)) - buf.length;
  await write(out, buf, `(PNG ${kb(await size(png))})`);
  await remove(png);
}

// 5. lossless recompression in place
log('lossless recompression (PNG, VP8L WebP)');
const pngs = [...await ls('logos', /\.png$/), ...await ls('img', /\.png$/)];
const webps = [];
for (const f of await ls('logos', /\.webp$/)) {
  if (/-badge\.webp$|^logo-pismo-/.test(path.basename(f))) continue;
  const head = await readFile(f);
  // a lossless WebP holds a VP8L chunk (alone, or after VP8X); a lossy one a 'VP8 ' chunk
  if (head.includes(Buffer.from('VP8L')) && !head.includes(Buffer.from('VP8 '))) webps.push(f);
}
for (const f of [...pngs, ...webps]) {
  const before = await size(f), isPng = f.endsWith('.png');
  const buf = isPng
    ? await sharp(f).png({ compressionLevel: 9, effort: 10, adaptiveFiltering: true, palette: false }).toBuffer()
    : await sharp(f).webp({ lossless: true, effort: 6, exact: true }).toBuffer();
  if (buf.length >= before - 64) continue;                     // not worth a changed file
  if (!(await samePixels(f, buf))) { log(`  SKIP ${path.basename(f)}: not pixel-identical`); continue; }
  saved += before - buf.length;
  await write(f, buf, `(was ${kb(before)})`);
}

// 6. SVG logos through svgo, verified by rasterising
log('svgo (SVG logos)');
const { optimize } = await import('svgo');
for (const f of await ls('logos', /\.svg$/)) {
  const src = await readFile(f, 'utf8');
  const out = optimize(src, { path: f, multipass: true, plugins: [{ name: 'preset-default' }] }).data;
  if (out.length >= src.length - 64) continue;
  if (!/viewBox=/.test(out) && /viewBox=/.test(src)) { log(`  SKIP ${path.basename(f)}: viewBox lost`); continue; }
  const meta = await sharp(Buffer.from(src)).metadata();
  const density = Math.min(4 * 72, Math.floor(72 * 2400 / Math.max(meta.width, meta.height)));   // ~4×, ≤ 2400px
  const r = async s => sharp(Buffer.from(s), { density }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [a, b] = await Promise.all([r(src), r(out)]);
  let diff = a.info.width === b.info.width && a.info.height === b.info.height ? 0 : Infinity, big = 0;
  if (diff === 0) { for (let i = 0; i < a.data.length; i++) { const d = Math.abs(a.data[i] - b.data[i]); diff += d; if (d > 48) big++; } diff /= a.data.length; }
  // anti-aliasing noise from coordinate rounding: a mean under 0.02/255 and at most 32 edge pixels at 4×
  if (!(diff < 0.02 && big <= 32)) { log(`  SKIP ${path.basename(f)}: render differs (mean ${diff.toFixed(3)}, ${big} px)`); continue; }
  saved += src.length - out.length;
  await write(f, Buffer.from(out), `(was ${kb(src.length)}, render diff mean ${diff.toFixed(3)}, ${big} edge px)`);
}

log(`\nsaved on replaced/recompressed files: ${kb(saved)}${DRY ? ' (dry run)' : ''}`);
