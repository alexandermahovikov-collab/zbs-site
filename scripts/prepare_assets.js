#!/usr/bin/env node
'use strict';
/**
 * Copies + optimizes all design assets from the read-only source folder
 * into this repo's assets/ directory (which build.js then copies into
 * dist/assets/ verbatim). Also generates the favicon set and OG image.
 *
 * Source (read-only, never modified): design_assets/
 * Output: assets/ (repo-local, committed)
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const sharp = require('sharp');

const SRC = '/Users/alexandrmakhovikov/Claude Workspace/Cowork/Projects/zbs.kz/design_assets';
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets');

function ensureDir(p) { fs.mkdirSync(p, { recursive: true }); }
function copy(from, to) {
  ensureDir(path.dirname(to));
  // Some source assets (e.g. GillSansNova-SemiBold.woff) carry a
  // read-only (400) mode. Remove any stale destination first so a
  // re-run doesn't fail trying to overwrite a read-only file, then
  // normalize the copy to a normal 644 so it stays re-runnable.
  if (fs.existsSync(to)) fs.rmSync(to, { force: true });
  fs.copyFileSync(from, to);
  fs.chmodSync(to, 0o644);
}

async function main() {
  console.log('== prepare_assets ==');

  // --- Fonts: keep WOFF as the guaranteed-compatible fallback, and emit a
  // losslessly-recompressed WOFF2 (same glyph outlines/hinting/tables,
  // ~24% smaller container) as the primary source (BUILD_SPEC only
  // supplied .woff; WOFF2 here is a pure re-container, not a different
  // font). ---
  ensureDir(path.join(OUT, 'fonts'));
  for (const f of fs.readdirSync(path.join(SRC, 'fonts'))) {
    if (!f.endsWith('.woff')) continue;
    copy(path.join(SRC, 'fonts', f), path.join(OUT, 'fonts', f));
  }
  try {
    execFileSync('python3', [path.join(__dirname, 'woff_to_woff2.py'), path.join(OUT, 'fonts')], { stdio: 'inherit' });
  } catch (err) {
    console.warn('  WOFF2 generation skipped (fontTools not available):', err.message);
  }
  console.log('Fonts copied (+ woff2 where available).');

  // --- Brand logos ---
  ensureDir(path.join(OUT, 'brand'));
  copy(path.join(SRC, 'zerde_logo_color.svg'), path.join(OUT, 'brand', 'zerde_logo_color.svg'));
  copy(path.join(SRC, 'zerde_logo_white.svg'), path.join(OUT, 'brand', 'zerde_logo_white.svg'));
  console.log('Brand logos copied.');

  // --- Icons: animated GIFs, used ONLY as tiny (26-28px) section-label
  // markers, but supplied at 400px-wide/40-80-frame source resolution
  // (150-300KB each x 7 = ~1.5MB just for decorative labels). Re-encoded
  // at a resolution that still looks crisp at 2x/3x display density —
  // same animation, same frames, same content, just not 15x oversized.
  ensureDir(path.join(OUT, 'icons'));
  for (const f of fs.readdirSync(path.join(SRC, 'icons'))) {
    if (!f.endsWith('.gif')) continue;
    const srcPath = path.join(SRC, 'icons', f);
    const outPath = path.join(OUT, 'icons', f);
    try {
      const img = sharp(srcPath, { animated: true }).resize({ width: 64, height: 64, fit: 'inside' });
      const buf = await img.gif({ colours: 48, effort: 7 }).toBuffer();
      if (fs.existsSync(outPath)) fs.rmSync(outPath, { force: true });
      fs.writeFileSync(outPath, buf);
      fs.chmodSync(outPath, 0o644);
    } catch (err) {
      console.warn(`  icon resize failed for ${f}, falling back to original copy: ${err.message}`);
      copy(srcPath, outPath);
    }
  }
  console.log('Icons resized to display resolution (64px) + copied.');

  // --- Vendor logos (svg/png, as-is; skip partners.md) ---
  ensureDir(path.join(OUT, 'logos_vendors'));
  for (const f of fs.readdirSync(path.join(SRC, 'logos_vendors'))) {
    if (f.endsWith('.md')) continue;
    copy(path.join(SRC, 'logos_vendors', f), path.join(OUT, 'logos_vendors', f));
  }
  console.log('Vendor logos copied.');

  // --- Client logos (only the canonical client_*.png set referenced by
  // ru.json). Displayed at max-height:48px but supplied up to 917x916 —
  // resize to a sane 2x/3x-retina display size and emit a WebP primary
  // with the resized PNG kept as the <picture> fallback. ---
  ensureDir(path.join(OUT, 'logos_clients'));
  const clientFiles = ['client_mmg.png', 'client_worley.png', 'client_sberbank.png', 'client_dar.png', 'client_almaty_dc.png'];
  for (const f of clientFiles) {
    const srcPath = path.join(SRC, 'logos_clients', f);
    const pngOut = path.join(OUT, 'logos_clients', f);
    const webpOut = path.join(OUT, 'logos_clients', f.replace('.png', '.webp'));
    const resized = sharp(srcPath).resize({ height: 160, withoutEnlargement: true });
    const resizedBuf = await resized.png({ compressionLevel: 9 }).toBuffer();
    if (fs.existsSync(pngOut)) fs.rmSync(pngOut, { force: true });
    fs.writeFileSync(pngOut, resizedBuf);
    fs.chmodSync(pngOut, 0o644);
    await sharp(srcPath).resize({ height: 160, withoutEnlargement: true }).webp({ quality: 88 }).toFile(webpOut);
  }
  console.log('Client logos resized (160px) + webp variants generated.');

  // --- Patterns (keep PNG as fallback, emit WebP as primary for perf) ---
  ensureDir(path.join(OUT, 'patterns'));
  for (const f of fs.readdirSync(path.join(SRC, 'patterns'))) {
    if (!f.endsWith('.png')) continue;
    copy(path.join(SRC, 'patterns', f), path.join(OUT, 'patterns', f));
    const isWave = f === 'wave_texture.png';
    // The wave texture is used as a low-opacity (.15-.35) tiled/rotated
    // background, so a smaller raster is visually indistinguishable but
    // much lighter — this is the main first-screen weight contributor.
    await sharp(path.join(SRC, 'patterns', f))
      .resize({ width: isWave ? 360 : 900, withoutEnlargement: true })
      .webp({ quality: isWave ? 35 : 80 })
      .toFile(path.join(OUT, 'patterns', f.replace('.png', '.webp')));
  }
  console.log('Patterns copied + webp variants generated.');

  // --- Certificates: thumbs (webp, ~440w) + full (webp, ~1400w) ---
  ensureDir(path.join(OUT, 'certificates', 'thumbs'));
  ensureDir(path.join(OUT, 'certificates', 'full'));
  for (const f of fs.readdirSync(path.join(SRC, 'certificates'))) {
    if (!f.endsWith('.jpg')) continue;
    const base = f.replace('.jpg', '.webp');
    await sharp(path.join(SRC, 'certificates', f)).rotate().resize({ width: 440 }).webp({ quality: 78 })
      .toFile(path.join(OUT, 'certificates', 'thumbs', base));
    await sharp(path.join(SRC, 'certificates', f)).rotate().resize({ width: 1400 }).webp({ quality: 85 })
      .toFile(path.join(OUT, 'certificates', 'full', base));
  }
  console.log('Certificates optimized (thumbs + full, webp).');

  // --- Letters: thumbs + full ---
  ensureDir(path.join(OUT, 'letters', 'thumbs'));
  ensureDir(path.join(OUT, 'letters', 'full'));
  for (const f of fs.readdirSync(path.join(SRC, 'letters'))) {
    if (!f.endsWith('.jpg')) continue;
    const base = f.replace('.jpg', '.webp');
    await sharp(path.join(SRC, 'letters', f)).rotate().resize({ width: 440 }).webp({ quality: 78 })
      .toFile(path.join(OUT, 'letters', 'thumbs', base));
    await sharp(path.join(SRC, 'letters', f)).rotate().resize({ width: 1400 }).webp({ quality: 85 })
      .toFile(path.join(OUT, 'letters', 'full', base));
  }
  console.log('Letters optimized (thumbs + full, webp).');

  // --- Favicons ---
  await buildFavicons();

  // --- OG image ---
  await buildOgImage();

  console.log('== prepare_assets complete ==');
}

async function buildFavicons() {
  const outDir = path.join(OUT, 'favicon');
  ensureDir(outDir);
  const logoSvgPath = path.join(SRC, 'zerde_logo_color.svg');
  let svg = fs.readFileSync(logoSvgPath, 'utf8');
  // Crop the wordmark SVG down to just the square icon mark (left ~45x45 of the 185x45 viewBox).
  const markSvg = svg
    .replace('viewBox="0 0 185 45"', 'viewBox="0 0 45 45"')
    .replace('width="185" height="45"', 'width="45" height="45"');
  const markPath = path.join(outDir, '_mark.svg');
  fs.writeFileSync(markPath, markSvg);

  // favicon.svg — the mark itself, scalable.
  fs.copyFileSync(markPath, path.join(outDir, 'favicon.svg'));

  const sizes = [16, 32, 48, 180, 192, 512];
  const pngBuffers = {};
  for (const size of sizes) {
    const buf = await sharp(markPath, { density: 900 })
      .resize(size, size)
      .png()
      .toBuffer();
    pngBuffers[size] = buf;
    if (size === 180) await sharp(buf).toFile(path.join(outDir, 'apple-touch-icon.png'));
    if (size === 192) await sharp(buf).toFile(path.join(outDir, 'icon-192.png'));
    if (size === 512) await sharp(buf).toFile(path.join(outDir, 'icon-512.png'));
  }

  // favicon.ico containing 16/32/48 PNG-format icon entries (supported since Windows Vista).
  const icoBuf = buildIco([pngBuffers[16], pngBuffers[32], pngBuffers[48]], [16, 32, 48]);
  fs.writeFileSync(path.join(outDir, 'favicon.ico'), icoBuf);

  fs.unlinkSync(markPath);
  console.log('Favicons generated (svg, ico, apple-touch-icon, 192, 512).');
}

/** Minimal ICO container: ICONDIR + ICONDIRENTRY[] + raw PNG payloads. */
function buildIco(pngBuffers, sizes) {
  const count = pngBuffers.length;
  const headerSize = 6 + count * 16;
  let offset = headerSize;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(count, 4);

  const entries = [];
  for (let i = 0; i < count; i++) {
    const entry = Buffer.alloc(16);
    const size = sizes[i];
    entry.writeUInt8(size >= 256 ? 0 : size, 0); // width (0 = 256)
    entry.writeUInt8(size >= 256 ? 0 : size, 1); // height
    entry.writeUInt8(0, 2); // color palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(pngBuffers[i].length, 8); // size of image data
    entry.writeUInt32LE(offset, 12); // offset of image data
    offset += pngBuffers[i].length;
    entries.push(entry);
  }
  return Buffer.concat([header, ...entries, ...pngBuffers]);
}

async function buildOgImage() {
  const outDir = path.join(OUT, 'og');
  ensureDir(outDir);
  const W = 1200, H = 630;

  const logoWhitePath = path.join(SRC, 'zerde_logo_white.svg');
  const logoBuf = await sharp(logoWhitePath, { density: 600 }).resize({ width: 420 }).png().toBuffer();

  const wavePath = path.join(SRC, 'patterns', 'wave_texture.png');
  const waveBuf = await sharp(wavePath).resize(W, H, { fit: 'cover' }).ensureAlpha(0.16).png().toBuffer();

  const bgSvg = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#122E56"/>
        <stop offset="45%" stop-color="#16408A"/>
        <stop offset="100%" stop-color="#2158C8"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#g)"/>
  </svg>`);

  const taglineSvg = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <text x="${W / 2}" y="420" font-family="Arial, sans-serif" font-size="30" fill="#EFDD39" text-anchor="middle" font-weight="600" letter-spacing="1">Zerde Business Solutions</text>
    <text x="${W / 2}" y="465" font-family="Arial, sans-serif" font-size="22" fill="#ffffff" fill-opacity="0.85" text-anchor="middle">Системная интеграция и внедрение проектных IT решений</text>
  </svg>`);

  await sharp(bgSvg)
    .composite([
      { input: waveBuf, blend: 'over' },
      { input: logoBuf, top: 150, left: Math.round((W - 420) / 2) },
      { input: taglineSvg, top: 0, left: 0 }
    ])
    .png()
    .toFile(path.join(outDir, 'og-image.png'));

  console.log('OG image generated (1200x630).');
}

main().catch((err) => { console.error(err); process.exit(1); });
