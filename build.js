#!/usr/bin/env node
'use strict';
/**
 * Static site builder for zbs-site.
 * Reads src/content/{ru,kz,en}.json + src/content/vendors.json, renders
 * every page for every language via src/pages/*.js + src/templates/*.js,
 * and writes fully static HTML into dist/. Also concatenates CSS, copies
 * JS/assets, and generates sitemap.xml / robots.txt / site.webmanifest /
 * 404.html.
 *
 * Usage: node build.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
// BLOCKER-IMG3 (round 10): offline artifact — same pipeline, CSP meta
// tag omitted (see the long comment on build() below). This is what a
// zip mailed to a colleague should be built from, not `dist/`.
const DIST_OFFLINE = path.join(ROOT, 'dist-offline');
const SRC_CONTENT = path.join(ROOT, 'src', 'content');
const SRC_STYLES = path.join(ROOT, 'src', 'styles');
const SRC_JS = path.join(ROOT, 'src', 'js');
const ASSETS_SRC = path.join(ROOT, 'assets');

const { LANGS, PAGE_SLUGS, urlDir, canonicalUrl } = require('./src/templates/util');
const { renderPage, buildCSP, rewriteCssAssetPaths, buildWaveNoscriptCss } = require('./src/templates/layout');
const { makeCtx } = require('./src/templates/context');

const home = require('./src/pages/home');
const service = require('./src/pages/service');
const dataprotection = require('./src/pages/dataprotection');
const about = require('./src/pages/about');
const certificates = require('./src/pages/certificates');
const clients = require('./src/pages/clients');
const vacancies = require('./src/pages/vacancies');
const contacts = require('./src/pages/contacts');
const policy = require('./src/pages/policy');
const notfound = require('./src/pages/notfound');

const RENDERERS = {
  home,
  information: service,
  servers: service,
  storage: service,
  backup: service,
  dataprotection,
  about,
  certificates,
  clients,
  vacancies,
  contacts,
  policy
};

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function rmrf(p) {
  if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
}

// certificates_extra/ (see scripts/prepare_assets.js) is a source-only
// staging directory — raw, unoptimized exports that prepare_assets.js
// reads and turns into assets/certificates/{thumbs,full}/*.webp (what
// certificates.js actually references). Nothing in dist/ ever links to
// it directly, so shipping it would just be ~4.5MB of dead weight in
// every deploy and in the distribution zip.
const ASSET_COPY_EXCLUDE = new Set(['certificates_extra']);
// R4-21 (review round 4, minor — unreferenced dist/ weight): individual
// files (not whole directories) that are source-only inputs for
// prepare_assets.js or otherwise confirmed dead, keyed by path relative
// to assets/. Kept alongside their derived output (unlike
// certificates_extra, these live inside a directory that's otherwise
// real/shipped) so this list has to name them one by one.
const ASSET_FILE_EXCLUDE = new Set([
  'logos_clients/testimonial_russky_registr.jpg', // superseded by testimonial_russky_registr.png — see prepare_assets.js
  'icons/icon_pin.svg' // path data was inlined into components.js's ICONS.pin; the file itself is never referenced
]);
function copyDir(from, to, isRoot, relBase) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (entry.name === '.DS_Store') continue;
    if (isRoot && ASSET_COPY_EXCLUDE.has(entry.name)) continue;
    const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (!entry.isDirectory() && ASSET_FILE_EXCLUDE.has(relPath)) continue;
    const fromPath = path.join(from, entry.name);
    const toPath = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(fromPath, toPath, false, relPath);
    else fs.copyFileSync(fromPath, toPath);
  }
}

function writeFile(outPath, content) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, content);
}

// BLOCKER-IMG3 (round 10): two artifacts, one build function. `dist/`
// (hosted target, GitHub Pages) keeps the strict meta CSP exactly as
// before. `dist-offline/` (source for the zip a colleague double-clicks
// locally) omits the CSP <meta> tag entirely — see docs/security.md for
// the full rationale; short version: GitHub Pages can't set custom HTTP
// headers at all, so the meta-CSP was always a `file://`/no-server
// compromise in the first place, and different browsers are known to
// treat a `file://` document's CSP differently around its `null` origin
// (verified files: docs/review_evidence/builder_r8/ROOT_CAUSE.md,
// docs/review_evidence/builder_r9/ROOT_CAUSE.md — Chromium and Playwright's
// WebKit build both run `site.js` identically whether the CSP meta is
// present or stripped, but neither of those is literally Safari.app,
// which this project has no way to drive under automation; dropping the
// meta tag for the emailed-zip artifact removes that whole axis of
// uncertainty for a low-stakes, already-zero-external-requests static
// page instead of relying on an unverifiable claim about one specific
// browser's exact behavior). `outDir`/`emitCsp`/`label` are the only
// knobs — everything else in this function runs unchanged for both
// calls at the bottom of the file, so there is exactly one rendering
// pipeline, not two.
function build(opts) {
  const dist = (opts && opts.outDir) || DIST;
  const emitCsp = !opts || opts.emitCsp !== false;
  const label = (opts && opts.label) || path.basename(dist);
  /* NOINDEX mode (`NOINDEX=1 node build.js`) — for publishing a private
     demo to GitHub Pages that colleagues can open by link but search
     engines will not list.

     Why the meta tag and NOT `robots.txt: Disallow: /`, which is the
     usual first instinct: Disallow blocks the *fetch*, so a crawler
     never reads the page and therefore never sees a noindex
     instruction. Google's documented behaviour is that a disallowed
     URL can still be listed (URL only, no snippet) when it is linked
     from anywhere else — precisely the failure mode being avoided
     here. `noindex` requires the crawler to be ALLOWED in so it can
     read the directive and then drop the page. So: robots.txt stays
     permissive, every page carries noindex+nofollow, and the sitemap
     reference is dropped (nothing left worth advertising).

     Expect Lighthouse SEO to fall from 100 to ~70-90 in this mode —
     it correctly reports "page is blocked from indexing". That is the
     mode working, not a regression. Build the public version later
     with a plain `node build.js`. */
  const noindex = !!(opts && opts.noindex);
  console.log(`== zbs-site build (${label}, CSP meta: ${emitCsp ? 'on' : 'OFF'}, indexing: ${noindex ? 'BLOCKED (noindex)' : 'allowed'}) ==`);
  rmrf(dist);
  fs.mkdirSync(dist, { recursive: true });

  // --- Load content ---
  const dictByLang = {
    ru: readJson(path.join(SRC_CONTENT, 'ru.json')),
    kz: readJson(path.join(SRC_CONTENT, 'kz.json')),
    en: readJson(path.join(SRC_CONTENT, 'en.json'))
  };
  const vendors = readJson(path.join(SRC_CONTENT, 'vendors.json'));

  // --- CSS: concatenate in numeric order, then minify (safe regex pass:
  // strip comments + collapse whitespace; CSS has no string-escaping
  // ambiguity that would make this risky the way JS minification is).
  // B4 (review round 1): bundled BEFORE page rendering (moved up from
  // its old spot after the page loop) because every page now inlines
  // this exact string into a <style> tag instead of linking an
  // external stylesheet — see renderPage()'s cssContent param below.
  // n3 (review round 2): this used to also be written to dist/assets/
  // css/site.css as a "plain reference artifact" — but nothing links
  // to it (every page inlines its own copy), so it was just 33-36KB of
  // dead weight riding along in dist/ and in the zip for no reader
  // other than a human doing `diff`. Kept in memory only; not written.
  const cssFiles = fs.readdirSync(SRC_STYLES).filter((f) => f.endsWith('.css')).sort();
  const css = cssFiles.map((f) => fs.readFileSync(path.join(SRC_STYLES, f), 'utf8')).join('\n\n');
  const cssMin = minifyCss(css);
  console.log(`Bundled CSS from ${cssFiles.length} files (${(css.length / 1024).toFixed(1)} KB -> ${(cssMin.length / 1024).toFixed(1)} KB minified, inlined per-page, not written standalone).`);

  // --- Render pages ---
  let pageCount = 0;
  for (const lang of LANGS) {
    for (const pageKey of Object.keys(PAGE_SLUGS)) {
      const renderer = RENDERERS[pageKey];
      if (!renderer) continue;
      const ctx = makeCtx(lang, pageKey, dictByLang, vendors);
      const { body, jsonLd } = renderer.render(ctx);
      const seo = ctx.dict.pages[pageKey].seo;
      const html = renderPage({
        lang,
        htmlLang: dictByLang[lang].htmlLang,
        pageKey,
        seo,
        bodyHtml: body,
        jsonLd,
        cssContent: cssMin,
        emitCsp,
        noindex
      });
      const dir = urlDir(lang, pageKey);
      const outPath = path.join(dist, dir.replace(/^\//, ''), 'index.html');
      writeFile(outPath, minifyHtml(html));
      pageCount++;
    }
  }
  console.log(`Rendered ${pageCount} pages (${LANGS.length} languages x ${Object.keys(PAGE_SLUGS).length} pages).`);

  // --- 404 page (site root, language-agnostic) ---
  const notfoundBody = notfound.render(dictByLang);
  const notfoundHtml = renderPage404(notfoundBody, dictByLang, cssMin, emitCsp);
  writeFile(path.join(dist, '404.html'), minifyHtml(notfoundHtml));
  console.log('Rendered 404.html');

  // --- JS: minify (n7, review round 2 — unminified-javascript audit,
  // ~3 KiB). No bundler/dependency added for this (single vanilla
  // file, and CLAUDE.md's п.3 arbitration boundary keeps this pass
  // off the network beyond reading live sites) — see minifyJs() below
  // for the safety approach. ---
  const js = fs.readFileSync(path.join(SRC_JS, 'main.js'), 'utf8');
  const jsMin = minifyJs(js);
  // Safety net for the hand-written minifier above: confirm the output
  // is still syntactically valid JS before it ships (catches a
  // tokenizer mistake as a loud build failure instead of a silent
  // broken site.js). Doesn't execute the code, just parses it.
  try {
    new (require('vm').Script)(jsMin, { filename: `${label}/assets/js/site.js (minified)` });
  } catch (err) {
    throw new Error(`minifyJs() produced invalid JS — aborting build: ${err.message}`);
  }
  writeFile(path.join(dist, 'assets', 'js', 'site.js'), jsMin);
  console.log(`Copied + minified JS (${(js.length / 1024).toFixed(1)} KB -> ${(jsMin.length / 1024).toFixed(1)} KB, syntax-checked).`);

  // --- Static assets (fonts, patterns, icons, logos, certificates, letters, brand, favicons, og) ---
  if (fs.existsSync(ASSETS_SRC)) {
    copyDir(ASSETS_SRC, path.join(dist, 'assets'), true);
    console.log('Copied assets/.');
  } else {
    console.warn('WARNING: assets/ not found — run scripts/prepare_assets.js first.');
  }

  // --- sitemap.xml ---
  writeFile(path.join(dist, 'sitemap.xml'), buildSitemap());
  console.log('Wrote sitemap.xml');

  // --- robots.txt ---
  writeFile(path.join(dist, 'robots.txt'), buildRobots(noindex));
  console.log('Wrote robots.txt');

  // --- site.webmanifest ---
  writeFile(path.join(dist, 'assets', 'site.webmanifest'), buildManifest());
  console.log('Wrote site.webmanifest');

  // --- .nojekyll (GitHub Pages deploy marker) ---
  // Round-3 fix: this file was previously added by hand directly into
  // dist/ (8562e68) rather than generated here — since `node build.js`
  // wipes and regenerates dist/ from scratch on every run (per
  // CLAUDE.md), it was silently deleted by every subsequent build and
  // had to be re-added by hand each time, or (worse) simply forgotten
  // before a deploy. Writing it here means it survives every build
  // automatically. Harmless (ignored) in dist-offline/ too.
  writeFile(path.join(dist, '.nojekyll'), '');
  console.log('Wrote .nojekyll');

  // --- SAFARI-FIX gates: refuse to ship the two things that together
  // killed the site in real Safari (see docs/security.md §11). Cheap,
  // deterministic, and they run on every single build for BOTH artifacts,
  // so no one has to remember to run a separate checker. ---
  assertNoSchemeUpgradeDirectives(dist, label);
  assertNoInsecureAbsoluteUrls(dist, label);

  console.log(`== build complete (${label}) ==`);
}

/** Collect every file under `dir` matching `ext`. */
function walkFiles(dir, ext, acc) {
  acc = acc || [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(p, ext, acc);
    else if (p.endsWith(ext)) acc.push(p);
  }
  return acc;
}

/**
 * SAFARI-FIX gate 1 — no scheme-upgrading CSP directive may ship in a
 * <meta> tag, ever.
 *
 * `upgrade-insecure-requests` (and its sibling `block-all-mixed-content`)
 * are the only CSP directives that change *how a URL is fetched* rather
 * than *whether it is allowed*. WebKit applies them to http://localhost as
 * well, because it deliberately does not trust loopback (WebKit bug 250776
 * / 171934) — so the directive silently rewrote every subresource to an
 * https:// URL with no listener behind it and took the whole site down in
 * Safari, on localhost and on any other http origin, while Chrome showed
 * nothing wrong. That asymmetry is exactly why it survived every automated
 * check the project had: they all effectively spoke for Chrome.
 *
 * This gate is deliberately a *static string check on the built artifact*
 * rather than a unit test of buildCSP(): it fails even if someone
 * reintroduces the directive by a different route (hand-edited template,
 * a second CSP tag, a copy-pasted snippet).
 */
function assertNoSchemeUpgradeDirectives(dist, label) {
  const BANNED = ['upgrade-insecure-requests', 'block-all-mixed-content'];
  const offenders = [];
  for (const file of walkFiles(dist, '.html')) {
    const html = fs.readFileSync(file, 'utf8');
    for (const directive of BANNED) {
      if (html.includes(directive)) offenders.push(`${path.relative(ROOT, file)}: ${directive}`);
    }
  }
  if (offenders.length) {
    throw new Error(
      `SAFARI-FIX gate: scheme-upgrading CSP directive found in ${offenders.length} built file(s) — this breaks the site in real Safari on every http:// origin (see docs/security.md §11):\n  ` +
      offenders.slice(0, 10).join('\n  ')
    );
  }
  console.log(`Gate OK (${label}): no upgrade-insecure-requests / block-all-mixed-content in any built HTML.`);
}

/**
 * SAFARI-FIX gate 2 — the standing justification for gate 1.
 *
 * Removing `upgrade-insecure-requests` is only free because this site has
 * no absolute `http://` subresource for it to have protected: every image,
 * script, style, font and manifest is a relative path. If someone ever
 * pastes in an `http://` CDN URL, that premise breaks and the mixed-content
 * problem becomes real — so the build fails here and forces the choice to
 * be made consciously (use https, or vendor the asset locally).
 *
 * Scope note: only *fetched subresource* attributes are checked. Plain
 * navigational `<a href>` to an external site is a different thing
 * entirely — it is not a subresource, is not mixed content, and is not
 * affected by the directive. (All of this site's outbound vendor links are
 * https anyway.)
 */
function assertNoInsecureAbsoluteUrls(dist, label) {
  // src=, srcset=, poster=, data-src= anywhere; href= only on the tags
  // where it denotes a fetched subresource (<link>), never on <a>.
  const PATTERNS = [
    /\b(?:src|srcset|poster|data-src|data-srcset)\s*=\s*["'][^"']*http:\/\//gi,
    /<link\b[^>]*\bhref\s*=\s*["'][^"']*http:\/\//gi,
    /url\(\s*["']?http:\/\//gi
  ];
  const offenders = [];
  for (const file of walkFiles(dist, '.html').concat(walkFiles(dist, '.css'))) {
    const text = fs.readFileSync(file, 'utf8');
    for (const re of PATTERNS) {
      re.lastIndex = 0;
      const m = re.exec(text);
      if (m) offenders.push(`${path.relative(ROOT, file)}: ${m[0].slice(0, 90)}`);
    }
  }
  if (offenders.length) {
    throw new Error(
      `SAFARI-FIX gate: absolute http:// subresource URL(s) found in ${offenders.length} built file(s). ` +
      `The site's CSP no longer carries upgrade-insecure-requests (it broke Safari — docs/security.md §11), ` +
      `so these would ship as real mixed content. Use https:// or a local relative path:\n  ` +
      offenders.slice(0, 10).join('\n  ')
    );
  }
  console.log(`Gate OK (${label}): no absolute http:// subresource URLs in any built HTML/CSS.`);
}

function buildSitemap() {
  const { SITE_BASE } = require('./src/templates/util');
  const urls = [];
  for (const lang of LANGS) {
    for (const pageKey of Object.keys(PAGE_SLUGS)) {
      urls.push({ lang, pageKey });
    }
  }
  const body = urls.map(({ lang, pageKey }) => {
    const loc = canonicalUrl(lang, pageKey);
    const alts = LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${l === 'kz' ? 'kk' : l}" href="${canonicalUrl(l, pageKey)}"/>`).join('\n');
    return `  <url>\n    <loc>${loc}</loc>\n${alts}\n  </url>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${body}\n</urlset>\n`;
}

function buildRobots(noindex) {
  const { SITE_BASE } = require('./src/templates/util');
  if (noindex) {
    /* Deliberately still `Allow: /` — see the NOINDEX comment in build().
       A crawler has to be let in to read the per-page noindex directive;
       Disallow would block the read and leave the URL eligible for a
       bare listing. The Sitemap line is dropped: there is nothing to
       advertise when every page is marked noindex. */
    return `User-agent: *\nAllow: /\n`;
  }
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE_BASE}/sitemap.xml\n`;
}

/** Safe, conservative CSS minifier: strip /* comments *&#47;, collapse
 * whitespace, trim redundant space around punctuation. No renaming, no
 * structural changes — output is byte-different, never behavior-different.
 */
function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,>])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

/** Strip HTML comments, then collapse whitespace between tags (safe:
 * never touches text inside tags, attribute values; <pre>/<script>/
 * <style> content is untouched since we only collapse runs of
 * whitespace that sit strictly between '>' and '<').
 *
 * R5-7 (review round 5, major): every internal review-process comment
 * (round numbers, finding IDs like "R4-5"/"V14", commit-message-style
 * notes) was shipping to `dist/` verbatim — 136 KB across 37 files,
 * visible to anyone via view-source, which REVIEW_CHECKLIST E2
 * explicitly forbids ("нет ... внутренних заметок"). `src/` is where
 * that history belongs; the built artifact isn't the place for it.
 * The one exception is BUILD_SPEC §6.6's "PROD TODO" markers, which
 * are *supposed* to ship (they're instructions for whoever wires up
 * the real backend/analytics later) — those survive by name, same
 * exception minifyJs() now applies to JS comments below. */
function minifyHtml(html) {
  const stripped = html.replace(/<!--([\s\S]*?)-->/g, (whole, text) => (/PROD TODO/i.test(text) ? whole : ''));
  return stripped.replace(/>\s+</g, '><');
}

/** Conservative JS minifier (n7, review round 2): no bundler/dependency
 * pulled in for this (see build() comment above the call site) — a
 * small hand-written tokenizer instead, deliberately far more
 * cautious than the CSS one above because JS has real ambiguity a
 * regex pass can't safely resolve (is `/` division or a regex
 * literal? does a comment marker sit inside a string?). This walks
 * the source exactly once, character by character, tracking which of
 * four states it's in — string ('...'/"..."), regex literal (/.../),
 * comment (//... or /*...*​/), or plain code — and only ever touches
 * bytes in the "plain code" state:
 *   - strings and regex literals are copied through completely
 *     verbatim (escapes and all), never scanned for whitespace/
 *     comment-looking content, so a URL or escape sequence inside a
 *     string can never be misread as a comment;
 *   - comments are dropped entirely;
 *   - runs of whitespace in code are collapsed to a single space (or
 *     a single '\n' if the run contained a newline, which preserves
 *     every statement boundary ASI could ever depend on — this never
 *     joins two tokens that need a separator, it only ever shortens
 *     the separator down to one character).
 * A last pass drops now-blank lines (left behind by removed
 * comment-only lines) and trims residual line edges. No renaming, no
 * statement restructuring — output is behavior-identical, just
 * leaner. Whether `/` opens a regex is decided the standard way (by
 * what significant character came right before it): after a value
 * (identifier, number, `)`, `]`, a closing quote) `/` is division;
 * otherwise it opens a regex. Verified by hand against every regex
 * literal and the one division in src/js/main.js, and re-checked
 * after every edit by running the built dist/assets/js/site.js
 * through Node's own parser (see the build-time syntax self-check
 * right after this function is called, further down). */
function minifyJs(src) {
  const VALUE_END = /[)\]\w$'"]/;
  let out = '';
  let i = 0;
  const n = src.length;
  let prevSig = '';

  while (i < n) {
    const c = src[i];
    const c2 = i + 1 < n ? src[i + 1] : '';

    // Line comment. R5-7 (review round 5): BUILD_SPEC §6.5 requires
    // "PROD TODO" markers to survive into the shipped bundle (they're
    // the one comment type meant for whoever wires up the real
    // backend later) — everything else gets dropped as before. Kept
    // comments are emitted as their own line so they can't fuse with
    // surrounding code.
    if (c === '/' && c2 === '/') {
      const start = i;
      while (i < n && src[i] !== '\n') i++;
      const text = src.slice(start, i);
      if (/PROD TODO/i.test(text)) { out += '\n' + text + '\n'; }
      continue;
    }
    // Block comment — same PROD TODO exception as the line-comment case.
    if (c === '/' && c2 === '*') {
      const start = i;
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      const text = src.slice(start, i);
      if (/PROD TODO/i.test(text)) { out += '\n' + text + '\n'; }
      continue;
    }
    // String literal — copied verbatim, untouched.
    if (c === '\'' || c === '"') {
      const quote = c;
      out += c; i++;
      while (i < n && src[i] !== quote) {
        if (src[i] === '\\' && i + 1 < n) { out += src[i] + src[i + 1]; i += 2; continue; }
        out += src[i]; i++;
      }
      if (i < n) { out += src[i]; i++; }
      prevSig = quote;
      continue;
    }
    // Possible regex literal — copied verbatim, untouched, only if the
    // division heuristic says '/' isn't division here.
    if (c === '/' && !VALUE_END.test(prevSig)) {
      let j = i + 1;
      let inClass = false;
      let body = c;
      let closed = false;
      while (j < n && src[j] !== '\n') {
        if (src[j] === '\\' && j + 1 < n) { body += src[j] + src[j + 1]; j += 2; continue; }
        if (src[j] === '[') inClass = true;
        else if (src[j] === ']') inClass = false;
        else if (src[j] === '/' && !inClass) { body += '/'; j++; closed = true; break; }
        body += src[j]; j++;
      }
      if (closed) {
        while (j < n && /[a-z]/i.test(src[j])) { body += src[j]; j++; }
        out += body;
        i = j;
        prevSig = '/';
        continue;
      }
      // Not actually a regex (no closing '/' before end of line) —
      // fall through and treat '/' as a plain character.
    }
    // Whitespace run -> single space, or single '\n' if it spanned one.
    if (c === ' ' || c === '\t' || c === '\r' || c === '\n') {
      let hasNewline = false;
      while (i < n && (src[i] === ' ' || src[i] === '\t' || src[i] === '\r' || src[i] === '\n')) {
        if (src[i] === '\n') hasNewline = true;
        i++;
      }
      out += hasNewline ? '\n' : ' ';
      continue;
    }
    out += c;
    prevSig = c;
    i++;
  }

  return out.split('\n').map((line) => line.trim()).filter((line) => line.length > 0).join('\n');
}

function buildManifest() {
  return JSON.stringify({
    name: 'Zerde Business Solutions',
    short_name: 'ZBS',
    start_url: '../',
    display: 'standalone',
    background_color: '#122E56',
    theme_color: '#122E56',
    icons: [
      { src: 'favicon/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'favicon/icon-512.png', sizes: '512x512', type: 'image/png' }
    ]
  }, null, 2);
}

function renderPage404(bodyHtml, dictByLang, cssContent, emitCsp) {
  // Minimal standalone shell (root-level, no lang subfolder assumptions).
  const seoTitles = ['ru', 'kz', 'en'].map((l) => dictByLang[l].pages.notfound.seo.title).join(' / ');
  // m1 (review round 1): the 404 page had no <meta name="description">
  // at all, which is what dragged its Lighthouse SEO score down to 58
  // (the page is intentionally noindex,nofollow, so this doesn't
  // affect indexing — it's purely an audit-cleanliness / genuinely
  // helpful-for-anyone-who-lands-here fix). One combined RU/KZ/EN
  // description, same reasoning as the combined <title> above.
  const seoDescriptions = ['ru', 'kz', 'en'].map((l) => dictByLang[l].pages.notfound.seo.description).join(' / ');
  // 404.html lives at the dist/ root, same depth as the homepage, so
  // its asset prefix is './assets/' — same rewrite as renderPage()
  // needs (see rewriteCssAssetPaths's doc comment in layout.js).
  const pageCss = rewriteCssAssetPaths(cssContent, './assets/');
  // BLOCKER-IMG2 (round 9): this hand-rolled shell (404.html doesn't
  // go through renderPage() — it's root-level with no lang subfolder
  // or header/footer) was missing BOTH halves of the wave-texture
  // mechanism every other page has: no `<script src="site.js">` at
  // all (so `initHeroTexture()` never ran even with JS enabled — the
  // `.hero-wave-layer` div in notfound.js's markup had genuinely never
  // painted anything, on any browser, since the deferred-load
  // mechanism was introduced in round 4) and no `<noscript>` fallback
  // for when it doesn't. Fixed with the same two pieces renderPage()
  // uses: buildWaveNoscriptCss(assets) fed into both the CSP hash
  // allowlist (buildCSP's second arg) and the <noscript><style> block
  // itself (byte-identical, same reasoning as layout.js), plus the
  // `<script defer>` tag so JS-on visitors get the normal deferred
  // fade-in instead of nothing.
  const waveNoscriptCss = buildWaveNoscriptCss('./assets/');
  // BLOCKER-IMG3 (round 10): same emitCsp flag as renderPage() (layout.js)
  // — the offline artifact (dist-offline/, see build()) omits this meta
  // tag entirely, everything else about the shell is identical.
  const cspMeta = emitCsp
    ? `<meta http-equiv="Content-Security-Policy" content="${buildCSP(pageCss, [waveNoscriptCss]).replace(/"/g, '&quot;')}">\n`
    : '';
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${cspMeta}<title>404 — ${seoTitles}</title>
<meta name="description" content="${seoDescriptions.replace(/"/g, '&quot;')}">
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="./assets/favicon/favicon.ico" sizes="any">
<noscript><style>${waveNoscriptCss}</style></noscript>
<style>${pageCss}</style>
</head>
<body>
${bodyHtml}
<script src="./assets/js/site.js" defer></script>
</body>
</html>`;
}

/* `NOINDEX=1 node build.js` marks every page noindex,nofollow — used for
   the private GitHub Pages demo. Applies to both artifacts so the zip and
   the hosted copy can never disagree about it. */
const NOINDEX = process.env.NOINDEX === '1' || process.env.NOINDEX === 'true';
build({ outDir: DIST, emitCsp: true, label: 'dist', noindex: NOINDEX });
build({ outDir: DIST_OFFLINE, emitCsp: false, label: 'dist-offline', noindex: NOINDEX });
if (NOINDEX) {
  console.log('\n!! NOINDEX BUILD: every page carries <meta name="robots" content="noindex, nofollow">.');
  console.log('   Rebuild with a plain `node build.js` before any public launch.');
}
