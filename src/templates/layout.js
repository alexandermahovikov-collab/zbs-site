'use strict';
const crypto = require('crypto');
const { esc, escAttr, urlDir, linkTo, assetsRel, canonicalUrl, SITE_BASE, LANGS } = require('./util');

// NOTE: `frame-ancestors` (and `sandbox`, `report-uri`) are intentionally
// OMITTED here — per the CSP spec these directives are only honored when
// delivered via a real HTTP response header, never via <meta>. Browsers
// print a console warning and ignore the directive if it's included in a
// meta CSP, which would violate the "zero console warnings" bar (BUILD_SPEC
// §9). `frame-ancestors 'none'` is instead documented in docs/security.md
// as a required production server header (GitHub Pages cannot set custom
// response headers, so it can't be enforced from this static deploy).
//
// M10 (review round 1, round 2 follow-up): `style-src` carries no
// `unsafe-inline`. Every static `style="..."` attribute in the
// templates was moved to a class in src/styles/09-utilities.css (see
// that file's header comment). B4 (round 2) then went further and
// inlined the *entire* stylesheet into a `<style>` tag in every page
// (eliminating the render-blocking external CSS request that review
// round 1 measured at ~1300ms of lost FCP) — which would normally
// require `style-src 'unsafe-inline'` right back, defeating the M10
// fix. Since the site is fully static (the CSS text is identical and
// known at build time, not per-request/user-generated), a CSP
// hash-source is the correct tool instead: `sha256-<hash-of-the-exact-
// style-content>` allow-lists precisely this one static block and
// nothing else — an attacker-injected `<style>` or `style=""` is still
// blocked, same as with 'self' alone, while our own build output keeps
// working. This is strictly *tighter* than the 'unsafe-inline' review
// round 1 shipped with (that allowed ANY inline style; a hash allows
// exactly one, fixed, non-attacker-controllable string). Computed once
// per build in buildCSP() below (the string is identical across all
// 37 pages since they all inline the same site.css).
// `extraStyleBlocks` — perf (review round 4): the deferred-wave-texture
// <noscript><style> (see renderPage below) is a second static inline
// style block, page-specific only in its `assets/` path prefix — each
// one gets its own hash appended to style-src the same way the main
// inlined site.css does, rather than reaching for 'unsafe-inline'.
// SAFARI-FIX: `upgrade-insecure-requests` used to be the last entry of this
// list and it made the entire site dead in real Safari on any http:// origin
// (localhost, an http preview host, a corporate staging box). WebKit — unlike
// Chrome and Firefox — deliberately does NOT treat loopback as a trustworthy
// origin (WebKit bug 250776, still NEW; bug 171934), so it applies the upgrade
// to `http://localhost:8123/...` too, rewriting *every* subresource to
// `https://localhost:8123/...`, where no TLS listener exists. Result: the one
// `<script src>` and all 45 `<img src>` fail together with "A TLS error caused
// the secure connection to fail" — images gone AND all interactivity gone,
// while the inlined <style> and HTML still render, which is exactly the
// customer's report. Reproduced here, not assumed: Playwright WebKit over
// http://localhost:8123 showed 15/16 requests scheme-upgraded, 15 failed,
// 45/45 images broken, site.js never executed; Chromium on the identical
// bytes showed 0 upgraded, 0 failed. Evidence:
// docs/review_evidence/fix_safari/probe_BEFORE_http.txt.
//
// It is removed rather than made conditional because it was never doing any
// work: the directive only ever affects requests written as absolute
// `http://` URLs, and this site has none — every subresource is a relative
// path (verified by grep as a build gate, see assertNoInsecureAbsoluteUrls()
// in build.js, and re-verified on every build). On the real https:// deploy
// (GitHub Pages) its absence changes nothing, because there is nothing left
// to upgrade. So the directive bought zero security and cost the site every
// non-https origin. See docs/security.md §11.
//
// Everything else stays: on GitHub Pages a <meta> CSP is the *only* CSP that
// can be delivered at all (no custom response headers), so dropping the whole
// tag would be a real regression in XSS mitigation for the hosted artifact.
// The remaining directives are all `'self'`/hash/`'none'` sources, none of
// which carry scheme-rewriting behaviour, and all are verified clean in
// WebKit on file://, http:// and https:// — see
// docs/review_evidence/fix_safari/.
function buildCSP(cssContent, extraStyleBlocks) {
  const hash = crypto.createHash('sha256').update(cssContent, 'utf8').digest('base64');
  const extraHashes = (extraStyleBlocks || []).map((s) => `'sha256-${crypto.createHash('sha256').update(s, 'utf8').digest('base64')}'`);
  return [
    "default-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    `style-src 'self' 'sha256-${hash}' ${extraHashes.join(' ')}`.trim(),
    "script-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'"
  ].join('; ');
}

// Perf (review round 4): the no-JS fallback for the deferred wave
// texture (used by every `.hero-wave-layer` on the site, including the
// 404 page's — see BLOCKER-IMG2, round 9) — built once here so the
// exact same string is both hashed into the CSP (buildCSP's
// extraStyleBlocks) and rendered into the page; the two must be
// byte-identical or the browser blocks its own inline style. Extracted
// to a standalone export (previously inlined only in renderPage()
// below) because build.js's renderPage404() needs the identical
// mechanism for the 404 page, which uses its own minimal document
// shell rather than renderPage() (root-level file, no lang subfolder,
// no header/footer) — round 9 found that page's `.hero-wave-layer` had
// NO fallback of any kind (worse: no `<script>` tag either, so the
// texture never appeared even with JS enabled) and had apparently
// never rendered since the deferred-load mechanism was introduced.
function buildWaveNoscriptCss(assets) {
  return `.hero-wave-layer{opacity:.45!important;background-image:image-set(url('${assets}patterns/wave_texture.avif') 1x,url('${assets}patterns/wave_texture.webp') 1x,url('${assets}patterns/wave_texture.png') 1x)!important}@media(max-width:900px){.hero-wave-layer{background-image:image-set(url('${assets}patterns/wave_texture_tablet.avif') 1x,url('${assets}patterns/wave_texture_tablet.webp') 1x,url('${assets}patterns/wave_texture.png') 1x)!important}}@media(max-width:560px){.hero-wave-layer{background-image:image-set(url('${assets}patterns/wave_texture_mobile.avif') 1x,url('${assets}patterns/wave_texture_mobile.webp') 1x,url('${assets}patterns/wave_texture.png') 1x)!important}}`;
}

const HREFLANG_CODE = { ru: 'ru', kz: 'kk', en: 'en' };

// The source CSS (src/styles/01-tokens.css, 04-hero.css) references
// fonts/patterns with a path relative to css/site.css's own location
// (`../fonts/...`, `../patterns/...`) — correct when the bundle is a
// real file at assets/css/site.css, but since B4 (round 2) now inlines
// that same CSS text directly into each page's <head>, those `../`
// references would resolve relative to THE PAGE instead, landing one
// directory level wrong everywhere except the site root (e.g. on
// /en/vacancies/, `../fonts/x.woff2` would look for
// dist/en/fonts/x.woff2, which doesn't exist — the real path is
// dist/assets/fonts/x.woff2). Rewriting the two fixed prefixes to the
// same page-relative `assets/` path the rest of the page already uses
// (`ctx.assets` / `assetsRel(dir)`) keeps every font/pattern request
// resolving correctly regardless of which directory depth the page
// lives at, on file:// and on GitHub Pages alike. (Fonts stay
// *external* — see the long comment on the @font-face rules in
// 01-tokens.css for why a base64 data: URI was tried and reverted;
// external files are what let font-display:optional's caching benefit
// actually apply across the 37-page site instead of every page paying
// for its own private copy.)
function rewriteCssAssetPaths(cssContent, assetsPrefix) {
  return cssContent
    .split("url('../fonts/").join(`url('${assetsPrefix}fonts/`)
    .split("url('../patterns/").join(`url('${assetsPrefix}patterns/`);
}

/**
 * Render the full HTML document shell for a page.
 * @param {Object} opts
 * @param {string} opts.lang
 * @param {string} opts.pageKey
 * @param {{title:string, description:string}} opts.seo
 * @param {string} opts.bodyHtml - pre-rendered <body> inner content (header/main/footer/dialogs)
 * @param {string} [opts.ogImage] - relative path from assets root, defaults to og-image.png
 * @param {Object} [opts.jsonLd] - array of JSON-LD objects to embed
 * @param {boolean} [opts.noindex]
 * @param {string} opts.cssContent - the full bundled+minified site.css, inlined (B4)
 * @param {boolean} [opts.emitCsp] - defaults true. BLOCKER-IMG3 (round 10):
 *   the one deliberate difference between the hosted `dist/` and the
 *   offline `dist-offline/` (see build.js) — set false to omit the CSP
 *   <meta> tag entirely for the offline artifact meant for a zip
 *   double-clicked locally. See docs/security.md for the rationale;
 *   nothing else about page rendering changes based on this flag.
 */
function renderPage(opts) {
  const { lang, pageKey, seo, bodyHtml, jsonLd } = opts;
  const emitCsp = opts.emitCsp !== false;
  const dir = urlDir(lang, pageKey);
  const assets = assetsRel(dir);
  const canonical = canonicalUrl(lang, pageKey);
  const cssContent = rewriteCssAssetPaths(opts.cssContent, assets);
  const waveNoscriptCss = buildWaveNoscriptCss(assets);

  const alternates = LANGS.map((l) => {
    return `<link rel="alternate" hreflang="${HREFLANG_CODE[l]}" href="${escAttr(canonicalUrl(l, pageKey))}">`;
  }).join('\n    ');
  const xDefault = `<link rel="alternate" hreflang="x-default" href="${escAttr(canonicalUrl('ru', pageKey))}">`;

  // M4 (review round 1): og:image/twitter:image must be an absolute URL
  // — social-media crawlers don't resolve document-relative paths
  // against the page they fetched the way a browser does, so the
  // relative form we shipped meant link previews simply never worked.
  // assets/ always sits at the site root regardless of language depth
  // (same reasoning as the JSON-LD logo URL in home.js), so this is a
  // constant off SITE_BASE rather than anything relative to `dir`.
  const ogImagePath = `${SITE_BASE}/assets/og/og-image.png`;
  const faviconBase = `${assets}favicon`;

  const jsonLdScripts = (jsonLd || [])
    .map((obj) => `<script type="application/ld+json">${JSON.stringify(obj)}</script>`)
    .join('\n    ');

  return `<!doctype html>
<html lang="${escAttr(opts.htmlLang || lang)}">
<head>
<!-- PROD TODO: аналитика — по решению заказчика. No analytics/counters
     (Yandex.Metrica or otherwise) are wired into this build by design
     (BUILD_SPEC §6.6) — nothing to opt out of, nothing tracking visitors. -->
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${emitCsp ? `<meta http-equiv="Content-Security-Policy" content="${escAttr(buildCSP(cssContent, [waveNoscriptCss]))}">\n` : ''}<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(seo.title)}</title>
<meta name="description" content="${escAttr(seo.description)}">
${opts.noindex ? '<meta name="robots" content="noindex, nofollow">' : '<meta name="robots" content="index, follow">'}
<link rel="canonical" href="${escAttr(canonical)}">
    ${alternates}
    ${xDefault}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Zerde Business Solutions">
<meta property="og:title" content="${escAttr(seo.title)}">
<meta property="og:description" content="${escAttr(seo.description)}">
<meta property="og:url" content="${escAttr(canonical)}">
<meta property="og:image" content="${escAttr(ogImagePath)}">
<meta property="og:locale" content="${escAttr(HREFLANG_CODE[lang])}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escAttr(seo.title)}">
<meta name="twitter:description" content="${escAttr(seo.description)}">
<meta name="twitter:image" content="${escAttr(ogImagePath)}">
<link rel="icon" href="${escAttr(faviconBase)}/favicon.ico" sizes="any">
<link rel="icon" href="${escAttr(faviconBase)}/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${escAttr(faviconBase)}/apple-touch-icon.png">
<link rel="manifest" href="${escAttr(assets)}site.webmanifest">
<!-- Perf (review round 4 recipe, point 1 — reverses the preload the
   round-3 LCP-discovery fix added here): preloading this asset with
   fetchpriority="high" was
   exactly why Lighthouse picked it as the LCP element on almost every
   page instead of the H1 text — the preload told the browser this was
   the single most important thing to fetch, so LCP wouldn't resolve
   until it arrived (382KB, 4.4-7.1s) even though the actual text
   painted at 1.7s. '.hero-wave-layer' no longer ships a background-
   image in its CSS at first paint at all (04-hero.css) — main.js adds
   it once the browser is idle, so there's nothing here worth
   preloading anymore; removing the hint is what lets Lighthouse's LCP
   calculation land on the text instead. The no-JS fallback below
   (texture still shows, just without the deferred fade-in) covers
   browsers that never run main.js at all. -->
<noscript><style>${waveNoscriptCss}</style></noscript>
<!-- n1 (review round 2), arbitraged by Alexander: font-display reverted
     optional -> swap (see the long comment on the @font-face rules in
     01-tokens.css for the full history/rationale) puts the brand font
     back on a repaint-after-fallback path, which review round 1 (B4)
     had partly worked around by inlining CSS so @font-face is
     discovered the instant <head> is parsed instead of after a
     separate site.css fetch.
     F1 (review round 2 final acceptance, docs/review_round_2.md): a
     font preload hint (rel=preload, as=font) for the two above-the-
     fold weights (Book 400, SemiBold 600) was added here as
     compensation, without a crossorigin attribute (adding one
     hard-fails under file:// — CORS-blocked, null origin, verified
     with Playwright: 8 console errors). But per the Fetch spec the
     "font" destination is always CORS-mode, so a preload *without*
     crossorigin gets double-fetched under http anyway (cache-key
     mismatch) — measured as ~59 KB of
     duplicate Book/SemiBold requests plus 2 "preload not used"
     console warnings, on 36 of the 37 pages. The reviewer measured
     the option neither prior round had tried — dropping preload
     entirely — and found it strictly better: 4 font requests instead
     of 6, 0 console warnings over http, 0 errors under file://, at a
     cost of only ~15ms later font-fetch discovery (the CSS is already
     inlined in <head>, per B4 below, so @font-face is still
     discovered the instant <head> is parsed regardless). Preload
     removed on that basis; font-display: swap and the metric-fallback
     tokens are unaffected and unchanged. -->
<!-- B4 (review round 1): the external <link rel="stylesheet"> that
     used to sit here was measured as a render-blocking request
     costing ~1300ms of FCP on Slow 4G (docs/review_round_1.md, B4).
     The full bundled+minified CSS (see build.js) is inlined instead —
     arrives with the HTML in the same request, no extra round trip,
     nothing left to block first paint on. dist/assets/css/site.css is
     still written as a plain reference file but no page links to it.
     See buildCSP() in this file for how style-src stays free of
     'unsafe-inline' despite this (a CSP hash pinned to this exact
     content). -->
<style>${cssContent}</style>
    ${jsonLdScripts}
</head>
<body>
<a class="skip-link" href="#main">${lang === 'ru' ? 'Перейти к содержимому' : lang === 'kz' ? 'Мазмұнға өту' : 'Skip to content'}</a>
${bodyHtml}
<script src="${escAttr(assets)}js/site.js" defer></script>
</body>
</html>`;
}

module.exports = { renderPage, buildCSP, rewriteCssAssetPaths, buildWaveNoscriptCss };
