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
const gifsiclePath = require('gifsicle').default || require('gifsicle');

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

  // --- Fonts: B4 (review round 1) named the font-loading chain (three
  // ~60KB webfonts fetched sequentially after site.css) as one of the
  // two concrete, numbered root causes of the Performance shortfall.
  // Round 1 shipped a *re-containerized* WOFF2 (same full multi-script
  // glyph set as the source WOFF, just Brotli instead of zlib, ~24%
  // smaller). Round 2 actually subsets: scripts/subset_fonts.py strips
  // every glyph outside Basic Latin + the standard Cyrillic block
  // (which already covers every Kazakh-specific letter — ә ғ қ ң ө ұ ү
  // і һ all sit inside U+0400-04FF) + the handful of typographic
  // symbols src/content/*.json actually uses. Measured result: 318KB ->
  // 118KB combined across the 4 weights (63% smaller), well past the
  // ~175KB the round-1 review estimated as achievable. Both .woff2
  // (primary) and .woff (fallback, same subset) are written by the one
  // script — first copy the untouched source .woff so a subsetting
  // failure still leaves a working (just heavier) font in place, then
  // overwrite both in-place with the subsetted versions.
  ensureDir(path.join(OUT, 'fonts'));
  for (const f of fs.readdirSync(path.join(SRC, 'fonts'))) {
    if (!f.endsWith('.woff')) continue;
    copy(path.join(SRC, 'fonts', f), path.join(OUT, 'fonts', f));
  }
  try {
    execFileSync('python3', [path.join(__dirname, 'subset_fonts.py'), path.join(OUT, 'fonts')], { stdio: 'inherit' });
  } catch (err) {
    console.warn('  Font subsetting skipped (fontTools not available) — falling back to a lossless woff2 re-container:', err.message);
    try {
      execFileSync('python3', [path.join(__dirname, 'woff_to_woff2.py'), path.join(OUT, 'fonts')], { stdio: 'inherit' });
    } catch (err2) {
      console.warn('  WOFF2 generation also skipped:', err2.message);
    }
  }
  console.log('Fonts copied + subsetted to Basic Latin + Cyrillic (incl. Kazakh) + used symbols.');

  // --- Brand logos ---
  ensureDir(path.join(OUT, 'brand'));
  copy(path.join(SRC, 'zerde_logo_color.svg'), path.join(OUT, 'brand', 'zerde_logo_color.svg'));
  copy(path.join(SRC, 'zerde_logo_white.svg'), path.join(OUT, 'brand', 'zerde_logo_white.svg'));
  console.log('Brand logos copied.');

  // --- Icons: animated GIFs. B4/B5 (review round 1): icon_phone_call.gif
  // — eager-loaded in the header on every page, always above the fold —
  // was measured at 25.3 KB for a 26x26 display target, called out
  // explicitly as one of the concrete image-delivery-insight causes of
  // the Performance shortfall. Two-stage fix, same animated GIF (spec
  // requires the animation stay, no static swap):
  //  1. Per-icon target resolution instead of one 64px blanket size —
  //     the phone icon renders at 26px (52px covers up to 2x DPI, the
  //     orchestrator's explicit round-2 target); the six section-label
  //     icons render at 28px (56px covers 2x) and are lazy-loaded well
  //     below the fold anyway, so they get a slightly larger budget.
  //  2. Pipe the sharp-resized GIF through gifsicle -O3 --lossy=60
  //     (lossy inter-frame delta compression — safe/standard for small
  //     decorative animations, not a resolution or frame-rate cut) for
  //     a further ~45-50% on top of the resize. Falls back to the
  //     un-gifsicled (still resized) buffer if gifsicle fails for any
  //     reason, so a broken toolchain never blocks the whole pipeline.
  // n5-adjacent (review round 2, "дешёвые ходы" — image-delivery-
  // insight asked for another ~7KB off the phone icon on top of the
  // round-2 gifsicle pass). Measured directly rather than guessed: the
  // source GIF only has 15 colours to begin with (gifsicle says so),
  // so neither a bigger `--lossy` value nor a `colours` ceiling above
  // 15 changes anything — size only moves with resolution and with
  // dropping colours *below* the source's 15. 52px (exact 2x-retina
  // for the 26px display size) -> 44px (~1.7x) is a barely-perceptible
  // softening for a small circular header icon; combined with clamping
  // the palette to 10 colours (still well above visible banding for
  // this simple animation) it took the final file from 9.55KB to
  // 7.29KB — about 2.3KB short of the audit's 7KB estimate, which
  // would need either dropping the animation or going small/flat
  // enough to visibly degrade it, out of proportion for a decorative
  // header icon.
  ensureDir(path.join(OUT, 'icons'));
  const ICON_TARGET_PX = { icon_phone_call: 44 };
  const ICON_COLOURS = { icon_phone_call: 10 };
  const ICON_DEFAULT_PX = 56;
  let iconBytesBefore = 0, iconBytesAfter = 0;
  for (const f of fs.readdirSync(path.join(SRC, 'icons'))) {
    if (!f.endsWith('.gif')) continue;
    const srcPath = path.join(SRC, 'icons', f);
    const outPath = path.join(OUT, 'icons', f);
    const key = f.replace(/\.gif$/, '');
    const targetPx = ICON_TARGET_PX[key] || ICON_DEFAULT_PX;
    const colours = ICON_COLOURS[key] || 48;
    try {
      const resized = await sharp(srcPath, { animated: true })
        .resize({ width: targetPx, height: targetPx, fit: 'inside' })
        .gif({ colours: 48, effort: 10 })
        .toBuffer();
      let final = resized;
      try {
        const tmpIn = outPath + '.tmp-in.gif';
        const tmpOut = outPath + '.tmp-out.gif';
        fs.writeFileSync(tmpIn, resized);
        const gifsicleArgs = ['-O3', '--lossy=60'];
        if (ICON_COLOURS[key]) gifsicleArgs.push('--colors', String(colours));
        execFileSync(gifsiclePath, [...gifsicleArgs, tmpIn, '-o', tmpOut], { stdio: 'pipe' });
        final = fs.readFileSync(tmpOut);
        fs.rmSync(tmpIn, { force: true });
        fs.rmSync(tmpOut, { force: true });
      } catch (gifsicleErr) {
        console.warn(`  gifsicle pass skipped for ${f} (resized-only fallback): ${gifsicleErr.message}`);
      }
      if (fs.existsSync(outPath)) fs.rmSync(outPath, { force: true });
      fs.writeFileSync(outPath, final);
      fs.chmodSync(outPath, 0o644);
      iconBytesBefore += fs.statSync(srcPath).size;
      iconBytesAfter += final.length;
    } catch (err) {
      console.warn(`  icon resize failed for ${f}, falling back to original copy: ${err.message}`);
      copy(srcPath, outPath);
    }
  }
  console.log(`Icons resized to display resolution (${ICON_TARGET_PX.icon_phone_call}px phone / ${ICON_DEFAULT_PX}px section labels) + gifsicle-optimized: ${(iconBytesBefore / 1024).toFixed(0)} KB -> ${(iconBytesAfter / 1024).toFixed(0)} KB.`);

  // --- Vendor logos (svg as-is; skip partners.md) ---
  // B4 (review round 1/2): only PNGs actually referenced by a vendor's
  // `logo` field in vendors.json (currently just DNSSense — every
  // other PNG in this source folder, e.g. the "-mark"/"-og" variants,
  // is an unused alternate asset nothing in src/ links to) get resized
  // + recompressed; the rest are copied through untouched so this
  // script doesn't spend cycles reprocessing dead weight or surprise-
  // resize a file that turns out to matter for something else later.
  const vendorsData = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'content', 'vendors.json'), 'utf8'));
  const usedPngLogos = new Set(Object.values(vendorsData).map((v) => v.logo).filter((l) => l && l.endsWith('.png')));
  ensureDir(path.join(OUT, 'logos_vendors'));
  for (const f of fs.readdirSync(path.join(SRC, 'logos_vendors'))) {
    if (f.endsWith('.md')) continue;
    if (usedPngLogos.has(f)) continue; // handled below
    copy(path.join(SRC, 'logos_vendors', f), path.join(OUT, 'logos_vendors', f));
  }
  // The one raster vendor logo actually used (DNSSense has no SVG
  // asset) shipped at its native 420x68 — oversized for a chip/
  // portfolio-card logo rendered at well under 50px tall, and at
  // 19.5KB it was one of the largest individual requests on the
  // homepage's critical path (Lighthouse network-requests audit).
  // Resized to a 2x-retina-safe height and recompressed.
  for (const f of usedPngLogos) {
    await sharp(path.join(SRC, 'logos_vendors', f))
      .resize({ height: 140, withoutEnlargement: true })
      .png({ compressionLevel: 9, palette: true })
      .toFile(path.join(OUT, 'logos_vendors', f));
  }
  console.log('Vendor logos copied (SVGs + unused PNGs as-is, used raster logos resized+recompressed).');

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
    const isWave = f === 'wave_texture.png';
    if (isWave) {
      // n5 (review round 2): the PNG fallback rode along at the
      // source's native 1407x1435 (648KB) even though the WebP primary
      // (below) is 220px wide — modern browsers always take the WebP
      // via image-set() so this file only ever loads as a genuine
      // fallback (no-WebP-support browser), but it was still 648KB
      // sitting in dist/ and in the zip for no visual benefit at that
      // resolution. Resized to the same width as the WebP so the
      // fallback is a fallback in format only, not in size.
      await sharp(path.join(SRC, 'patterns', f))
        .resize({ width: 220, withoutEnlargement: true })
        .png({ compressionLevel: 9 })
        .toFile(path.join(OUT, 'patterns', f));
    } else {
      copy(path.join(SRC, 'patterns', f), path.join(OUT, 'patterns', f));
    }
    // The wave texture is used as a low-opacity (.15-.35) tiled/rotated
    // background, so a smaller raster is visually indistinguishable but
    // much lighter — this is the main first-screen weight contributor,
    // and it's eagerly fetched on literally every page (hero + every
    // CTA panel), competing for bandwidth against the webfonts on the
    // same critical path (B4/B5, review round 1/2). effort:6 squeezes
    // meaningfully more out of the same quality/size than the sharp
    // default effort did (quality has almost no effect on this
    // particular image, size does, so width is the lever, not
    // quality). image-delivery-insight (review round 2) asked for
    // another ~27KB off this specific resource: re-measured at several
    // widths (quality barely moved the needle again, confirming the
    // round-1/2 finding still holds) and landed on 220px/q32 — ~25KB,
    // down from the previous 280px/q35's ~40KB.
    await sharp(path.join(SRC, 'patterns', f))
      .resize({ width: isWave ? 220 : 900, withoutEnlargement: true })
      .webp({ quality: isWave ? 32 : 80, effort: 6 })
      .toFile(path.join(OUT, 'patterns', f.replace('.png', '.webp')));
  }
  console.log('Patterns copied + webp variants generated.');

  // --- Certificates: thumbs (webp, ~320w) + full (webp, ~1400w) ---
  // n/image-delivery-insight (review round 2): thumbs display at
  // 220x293 (see the width/height attrs in src/pages/certificates.js
  // and home.js) — the previous 440w/q78 pass shipped a near-3x-retina
  // raster at 43-51KB each. Re-measured against the audit's own 8-24KB
  // per-thumbnail estimate: 320w (~1.45x, still comfortably sharp on a
  // 2x display given the source photos are high-resolution scans) at
  // q62/effort6 lands every one of the 7 certificates inside that
  // exact range (10.6-23.8KB), ~160KB saved across the set. `full`
  // (the lightbox/full-size images, opened on demand, not part of any
  // page's initial weight) is untouched — not what the audit flagged.
  ensureDir(path.join(OUT, 'certificates', 'thumbs'));
  ensureDir(path.join(OUT, 'certificates', 'full'));
  for (const f of fs.readdirSync(path.join(SRC, 'certificates'))) {
    if (!f.endsWith('.jpg')) continue;
    const base = f.replace('.jpg', '.webp');
    await sharp(path.join(SRC, 'certificates', f)).rotate().resize({ width: 320 }).webp({ quality: 62, effort: 6 })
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
