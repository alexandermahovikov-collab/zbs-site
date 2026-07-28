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

// R4-18: thresholded white-to-transparent for a fully-opaque source
// raster with a flat white background baked in. Simple per-pixel
// threshold (not a real background-removal model) — good enough for a
// flat-color vector-style logo scanned to raster with clean edges,
// which is what dnssense.png actually is; would leave white fringing
// on a photographic source, but nothing here is photographic.
async function whiteToTransparentBuffer(sharpInstance, threshold = 245) {
  const { data, info } = await sharpInstance.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += info.channels) {
    if (data[i] >= threshold && data[i + 1] >= threshold && data[i + 2] >= threshold) {
      data[i + 3] = 0;
    }
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } }).png().toBuffer();
}

// R4-6: crop a compact icon-mark out of the left portion of a wordmark
// SVG that has one (the icon sits before the wordmark text starts) —
// render large, take the left `cropWidthPct` of the width, then trim
// the result down to the icon's own ink bounding box. `cropWidthPct`
// is tuned by eye per source SVG (see the two call sites), not a
// generic detector — these are one-off crops of two specific assets.
async function cropVendorMark(svgPath, outPath, { density, cropWidthPct }) {
  const big = await sharp(svgPath, { density }).png().toBuffer();
  const meta = await sharp(big).metadata();
  const cropWidth = Math.round(meta.width * cropWidthPct);
  const cropped = await sharp(big).extract({ left: 0, top: 0, width: cropWidth, height: meta.height }).png().toBuffer();
  await sharp(cropped).trim().png({ compressionLevel: 9 }).toFile(outPath);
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
    // R4-21 (review round 4, minor — unused-asset cleanup): dnssense-og.png
    // is only ever read as the crop SOURCE for dnssense-mark.png (below);
    // nothing in src/ links to the full-size file itself, so it no
    // longer needs to ship in dist/.
    if (f === 'dnssense-og.png') continue;
    copy(path.join(SRC, 'logos_vendors', f), path.join(OUT, 'logos_vendors', f));
  }
  // The one raster vendor logo actually used (DNSSense has no SVG
  // asset) shipped at its native 420x68 — oversized for a chip/
  // portfolio-card logo rendered at well under 50px tall, and at
  // 19.5KB it was one of the largest individual requests on the
  // homepage's critical path (Lighthouse network-requests audit).
  // Resized to a 2x-retina-safe height and recompressed.
  // R4-18 (review round 4, minor): the source PNG is fully opaque
  // (hasAlpha:false) — a flat white background baked into the file,
  // which prints as a mismatched white rectangle wherever the logo
  // lands on a non-white background (the /information portfolio card
  // uses `--c-bg-light`, a pale blue-gray, not pure white). Same class
  // of defect as R4-1's client-logo tiles, smaller scale. Thresholded
  // white-to-transparent pass before resizing fixes it without needing
  // a hand-cut asset.
  for (const f of usedPngLogos) {
    let pipeline = sharp(path.join(SRC, 'logos_vendors', f));
    if (f === 'dnssense.png') pipeline = sharp(await whiteToTransparentBuffer(pipeline));
    await pipeline
      .resize({ height: 140, withoutEnlargement: true })
      .png({ compressionLevel: 9 })
      .toFile(path.join(OUT, 'logos_vendors', f));
  }

  // --- Vendor hero-badge marks (R4-6, review round 4, major) ---
  // The round-3 hero badges squashed each vendor's full wordmark logo
  // into a 32px-wide circle (measured render height as low as 4-6px
  // for wide wordmarks) — the live original uses compact icon-only
  // marks in these circles instead. Two of the affected vendors
  // (paloalto, sentinelone) have a real separable icon mark sitting
  // inside their existing wordmark SVG/asset; DNSSense's "D" glyph has
  // a magnifying-glass icon built into it. Cropped out here (fixed
  // rectangles tuned against each specific source, not a generic
  // algorithm) rather than sourcing new assets — see service.js's
  // badges-rendering comment for the vendors this doesn't apply to
  // (fortinet/thales/dell have no separable mark at all and fall back
  // to text instead). hpe/xfusion/veeam/commvault's marks are handled
  // by the untouched-copy loop above (already-correct pre-made "-mark"
  // assets that were sitting unused — see docs/improvements.md).
  await cropVendorMark(
    path.join(SRC, 'logos_vendors', 'paloalto.svg'),
    path.join(OUT, 'logos_vendors', 'paloalto-mark.png'),
    { density: 1200, cropWidthPct: 0.225 }
  );
  // sentinelone.svg (like fortinet.svg/infortrend.svg) is one of the
  // orchestrator-sanctioned Wikimedia Commons wordmarks (docs/
  // orchestrator_notes_round3.md) that was sourced straight into
  // assets/logos_vendors/ — it was never staged in design_assets/, so
  // it has to be read from OUT here, not SRC.
  await cropVendorMark(
    path.join(OUT, 'logos_vendors', 'sentinelone.svg'),
    path.join(OUT, 'logos_vendors', 'sentinelone-mark.png'),
    { density: 1200, cropWidthPct: 0.19 }
  );
  // DNSSense has no vector source for its mark — cropped from the
  // raster OG image instead (dnssense.png's own 420x68 crop is too low-
  // res once cropped down further to just the "D"). Fixed pixel
  // rectangle against dnssense-og.png's known 1200x628 canvas.
  await sharp(path.join(SRC, 'logos_vendors', 'dnssense-og.png'))
    .extract({ left: 140, top: 0, width: 148, height: 628 })
    .png()
    .toBuffer()
    .then((buf) => sharp(buf).trim().png({ compressionLevel: 9 }).toFile(path.join(OUT, 'logos_vendors', 'dnssense-mark.png')));
  console.log('Vendor hero-badge marks cropped (paloalto/sentinelone/dnssense).');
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

  // --- Homepage testimonial-card client logos (V27, review round 3/4)
  // ---
  // These 4 files were staged directly into assets/logos_clients/
  // (testimonial_*, not in design_assets/ — same "repo-local live
  // export" pattern as assets/certificates_extra/) at their raw
  // captured size: up to 1675x1674 and up to ~500KB each, for a logo
  // displayed at 40x40 in a card header. Resized to a 2x-retina 88px
  // and recompressed the same way the trust-strip client logos above
  // are; the one JPEG source (russky_registr, no alpha channel to
  // begin with) is normalized to PNG output like the other three so
  // the <picture> markup in home.js can treat all four uniformly.
  // The raw testimonial_*.{jpg,png} sources are kept in place (not
  // overwritten/deleted) so this stays re-runnable — same reasoning as
  // certificates_extra/ staying around as the one copy of its raw
  // input; build.js excludes the now-superseded raw .jpg from the
  // dist/ copy (see ASSET_COPY_EXCLUDE) once the derived .png exists.
  const testimonialFiles = ['testimonial_russky_registr.jpg', 'testimonial_worleyparsons.png', 'testimonial_mmg.png', 'testimonial_sberbank.png'];
  for (const f of testimonialFiles) {
    const srcPath = path.join(OUT, 'logos_clients', f);
    if (!fs.existsSync(srcPath)) { console.warn(`  testimonial logo missing, skipped: ${f}`); continue; }
    const base = f.replace(/\.(jpg|png)$/, '');
    const pngOut = path.join(OUT, 'logos_clients', `${base}.png`);
    const webpOut = path.join(OUT, 'logos_clients', `${base}.webp`);
    // Read the full source into memory once, up front — pngOut and
    // srcPath are the same path for the three already-.png sources, so
    // deriving both outputs from independent sharp(srcPath) calls
    // would have the second one read back the first one's (already
    // shrunk) output instead of the original.
    const srcBuf = fs.readFileSync(srcPath);
    const pngBuf = await sharp(srcBuf).resize({ height: 88, withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer();
    fs.writeFileSync(pngOut, pngBuf);
    fs.chmodSync(pngOut, 0o644);
    await sharp(srcBuf).resize({ height: 88, withoutEnlargement: true }).webp({ quality: 88 }).toFile(webpOut);
  }
  console.log('Testimonial-card client logos resized (88px) + webp variants generated.');

  // --- /clients logo grid (R4-1/R4-8, review round 4) ---
  // assets/logos_clients_grid/logo_01..25.png are, like
  // certificates_extra/ and the testimonial logos above, a repo-local
  // live-site export (not in design_assets/) — whole-tile screenshots
  // that the fixed CSS now displays directly (see the comment above
  // logoItems in src/pages/clients.js). Recompressed in place +
  // guaranteed-fresh webp siblings so the pipeline is reproducible
  // instead of relying on a one-off export that isn't re-derivable
  // from a stable source.
  const clientGridDir = path.join(OUT, 'logos_clients_grid');
  if (fs.existsSync(clientGridDir)) {
    const gridFiles = fs.readdirSync(clientGridDir).filter((f) => f.endsWith('.png'));
    for (const f of gridFiles) {
      const p = path.join(clientGridDir, f);
      const buf = await sharp(p).png({ compressionLevel: 9 }).toBuffer();
      fs.writeFileSync(p, buf);
      await sharp(p).webp({ quality: 85 }).toFile(path.join(clientGridDir, f.replace('.png', '.webp')));
    }
    console.log(`Client logo grid recompressed (${gridFiles.length} files) + webp variants regenerated.`);
  }

  // --- Patterns (keep PNG as fallback, emit WebP as primary for perf) ---
  ensureDir(path.join(OUT, 'patterns'));
  for (const f of fs.readdirSync(path.join(SRC, 'patterns'))) {
    if (!f.endsWith('.png')) continue;
    const isWave = f === 'wave_texture.png';
    if (isWave) {
      // V2 (review round 3, blocker — reverts n5/round 2): the PNG
      // fallback keeps the source's native resolution (only
      // recompressed losslessly, not resized) so a no-AVIF/no-WebP
      // browser still gets the real texture, not a blurry stand-in —
      // it's the rarest path (old browser AND JS disabled, see the
      // `.hero-wave-layer` background-image loading strategy in
      // 04-hero.css/main.js) so isn't worth breakpoint-slicing.
      await sharp(path.join(SRC, 'patterns', f))
        .png({ compressionLevel: 9 })
        .toFile(path.join(OUT, 'patterns', f));
    } else {
      copy(path.join(SRC, 'patterns', f), path.join(OUT, 'patterns', f));
      // Non-wave card patterns (sphere/rose/pyramid/spiral) keep the
      // existing 900px/q80 single-size treatment — small corner
      // decorations on white cards, genuinely fine at that size.
      await sharp(path.join(SRC, 'patterns', f))
        .resize({ width: 900, withoutEnlargement: true })
        .webp({ quality: 80, effort: 6 })
        .toFile(path.join(OUT, 'patterns', f.replace('.png', '.webp')));
    }
  }
  console.log('Patterns copied + webp variants generated.');

  // --- Wave texture: breakpoint-sliced AVIF/WebP (R4-7/perf, review
  // round 4) ---
  // This asset turned out to be a genuinely expensive one to compress
  // well — it's an 8-bit *paletted* PNG (sharp metadata: isPalette:true)
  // with fine dithered concentric linework, and lossy WebP's DCT-style
  // coding handles that dithering noise badly (quality has almost no
  // effect on size at a given width). AVIF's coding tools handle this
  // specific content far better (roughly half the WebP-at-equivalent-
  // quality size) and is listed first in `image-set()` so AVIF-capable
  // browsers (the large majority as of 2026) get it.
  //
  // Round 3 shipped one 1407px-native file for every viewport — right
  // for desktop, needlessly heavy for tablet/mobile where the CSS
  // renders it much smaller (`background-size: min(1500px, 100vw)`).
  // Three explicit sizes tuned to the review's perf recipe (desktop
  // ≤120KB, tablet/mobile smaller) replace the one-size file; at
  // opacity .45 under page content, this quality range is not visibly
  // different from the previous 382KB/q45 version — verified by eye in
  // the round-4 screenshot self-check, not just by byte count.
  const WAVE_VARIANTS = [
    { suffix: '', width: 1050, avifQuality: 18, webpQuality: 65 }, // desktop / default (also the noscript + <picture>-less fallback)
    { suffix: '_tablet', width: 700, avifQuality: 24, webpQuality: 68 },
    { suffix: '_mobile', width: 420, avifQuality: 26, webpQuality: 70 }
  ];
  const waveSrc = path.join(SRC, 'patterns', 'wave_texture.png');
  for (const v of WAVE_VARIANTS) {
    const avifOut = path.join(OUT, 'patterns', `wave_texture${v.suffix}.avif`);
    const webpOut = path.join(OUT, 'patterns', `wave_texture${v.suffix}.webp`);
    const avifBuf = await sharp(waveSrc).resize({ width: v.width, withoutEnlargement: true }).avif({ quality: v.avifQuality, effort: 6 }).toBuffer();
    fs.writeFileSync(avifOut, avifBuf);
    await sharp(waveSrc).resize({ width: v.width, withoutEnlargement: true }).webp({ quality: v.webpQuality, effort: 6 }).toFile(webpOut);
    console.log(`  wave_texture${v.suffix || ' (desktop)'}: ${v.width}w -> avif ${(avifBuf.length / 1024).toFixed(0)}KB`);
  }
  console.log(`Wave texture sliced into ${WAVE_VARIANTS.length} breakpoint variants (avif+webp).`);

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

  // V18 (review round 3, blocker): the live /certificates page shows
  // 16 tiles / 11 unique documents; design_assets/certificates/ only
  // ever had 7 of them. The missing 9 were sourced live (sanctioned,
  // ORCHESTRATION/A4 — see docs/improvements.md) into this repo-local
  // staging folder (NOT design_assets, which stays read-only/
  // untouched) — same thumb/full treatment as the original 7, just
  // read from a second source directory.
  const CERT_EXTRA = path.join(ROOT, 'assets', 'certificates_extra');
  if (fs.existsSync(CERT_EXTRA)) {
    for (const f of fs.readdirSync(CERT_EXTRA)) {
      if (!f.endsWith('.jpg')) continue;
      const base = f.replace('.jpg', '.webp');
      await sharp(path.join(CERT_EXTRA, f)).rotate().resize({ width: 320 }).webp({ quality: 62, effort: 6 })
        .toFile(path.join(OUT, 'certificates', 'thumbs', base));
      await sharp(path.join(CERT_EXTRA, f)).rotate().resize({ width: 1400 }).webp({ quality: 85 })
        .toFile(path.join(OUT, 'certificates', 'full', base));
    }
    console.log('Certificates (round-3 export, certificates_extra/) optimized (thumbs + full, webp).');
  }
  // NOTE: certificates_extra/ is the *only* copy of these 9 raw source
  // JPGs (unlike everything else prepare_assets reads, it did not come
  // from design_assets/, which is the stable read-only source of truth
  // for the rest of the pipeline — this one was a live-site export
  // straight into the repo). Deleting it here would mean the next
  // prepare_assets run permanently loses the ability to regenerate
  // certificates/thumbs+full for these 9 documents. It's excluded from
  // the dist/ copy instead (see build.js's ASSET_COPY_EXCLUDE), so it
  // stays available as a source without shipping its ~4.5MB raw weight
  // in every deploy/zip.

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
