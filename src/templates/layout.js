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
function buildCSP(cssContent) {
  const hash = crypto.createHash('sha256').update(cssContent, 'utf8').digest('base64');
  return [
    "default-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    `style-src 'self' 'sha256-${hash}'`,
    "script-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "upgrade-insecure-requests"
  ].join('; ');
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
 */
function renderPage(opts) {
  const { lang, pageKey, seo, bodyHtml, jsonLd } = opts;
  const dir = urlDir(lang, pageKey);
  const assets = assetsRel(dir);
  const canonical = canonicalUrl(lang, pageKey);
  const cssContent = rewriteCssAssetPaths(opts.cssContent, assets);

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
<meta http-equiv="Content-Security-Policy" content="${escAttr(buildCSP(cssContent))}">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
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
<!-- n1 (review round 2), arbitraged by Alexander: font-display reverted
     optional -> swap (see the long comment on the @font-face rules in
     01-tokens.css for the full history/rationale) puts the brand font
     back on a repaint-after-fallback path, which review round 1 (B4)
     had partly worked around by inlining CSS so @font-face is
     discovered the instant <head> is parsed instead of after a
     separate site.css fetch. As compensation, the two weights that
     actually paint above the fold on first load — Book 400 (body
     copy) and SemiBold 600 (CTA buttons) — are preloaded here so they
     start fetching in parallel with HTML parsing rather than waiting
     to be discovered inside the inlined <style> block below; Light
     300 and Medium 500 stay at ordinary priority (unused above the
     fold).
     No crossorigin attribute, deliberately: per the Fetch spec the
     "font" destination is always requested in CORS mode, so the
     textbook-correct preload carries crossorigin (single request,
     reused by the actual @font-face fetch) — tested first, and it
     does work exactly that way over http. But adding it reintroduces
     the exact dead end the previous round already found (see the
     still-relevant history in the surrounding comments): under
     file:// a crossorigin font preload is hard-blocked by CORS (null
     origin) and throws a real console error *and* a failed-request
     event for each of the two files — verified directly with
     Playwright against dist/, and it fails scripts/selfcheck.js and
     scripts/file_protocol_test.js both, which is a hard requirement
     (BUILD_SPEC: dist/ must work via file://, zero console errors).
     Dropping the attribute instead fixes that completely (verified:
     zero console errors, zero failed requests under file://) at the
     cost of the textbook optimization:
     under http the browser can't reuse the preloaded bytes for the
     real @font-face fetch (cache-key mismatch) and logs a non-fatal
     "preload not used" warning, technically re-requesting the same
     URL. Measured anyway rather than assumed: a same-page Lighthouse
     A/B (preload-no-crossorigin vs. no-preload-at-all) came out
     97/2.6s LCP/1.4s FCP vs. 96/2.6s LCP/1.7s FCP — i.e. even the
     "defeated" preload is a small net win (the hint still gets the
     fetch started early even though the follow-up @font-face request
     nominally duplicates it), never a regression. -->
<link rel="preload" href="${escAttr(assets)}fonts/GillSansNova-Book.woff2" as="font" type="font/woff2">
<link rel="preload" href="${escAttr(assets)}fonts/GillSansNova-SemiBold.woff2" as="font" type="font/woff2">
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

module.exports = { renderPage, buildCSP, rewriteCssAssetPaths };
