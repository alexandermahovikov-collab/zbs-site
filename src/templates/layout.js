'use strict';
const { esc, escAttr, urlDir, linkTo, assetsRel, canonicalUrl, LANGS } = require('./util');

// NOTE: `frame-ancestors` (and `sandbox`, `report-uri`) are intentionally
// OMITTED here — per the CSP spec these directives are only honored when
// delivered via a real HTTP response header, never via <meta>. Browsers
// print a console warning and ignore the directive if it's included in a
// meta CSP, which would violate the "zero console warnings" bar (BUILD_SPEC
// §9). `frame-ancestors 'none'` is instead documented in docs/security.md
// as a required production server header (GitHub Pages cannot set custom
// response headers, so it can't be enforced from this static deploy).
const CSP = [
  "default-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests"
].join('; ');

const HREFLANG_CODE = { ru: 'ru', kz: 'kk', en: 'en' };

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
 */
function renderPage(opts) {
  const { lang, pageKey, seo, bodyHtml, jsonLd } = opts;
  const dir = urlDir(lang, pageKey);
  const assets = assetsRel(dir);
  const canonical = canonicalUrl(lang, pageKey);

  const alternates = LANGS.map((l) => {
    return `<link rel="alternate" hreflang="${HREFLANG_CODE[l]}" href="${escAttr(canonicalUrl(l, pageKey))}">`;
  }).join('\n    ');
  const xDefault = `<link rel="alternate" hreflang="x-default" href="${escAttr(canonicalUrl('ru', pageKey))}">`;

  const ogImagePath = `${assets}og/og-image.png`;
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
<meta http-equiv="Content-Security-Policy" content="${escAttr(CSP)}">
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
<!-- Font <link rel=preload> was tried and reverted: per the Fetch spec
     the "font" destination is always requested in CORS mode, so a
     preload WITHOUT crossorigin gets cached under a different key than
     the actual @font-face fetch and downloads the font TWICE — but
     ADDING crossorigin makes the preload fail outright under file://
     (CORS requires http/https; file:// is a "null" origin). Since
     BUILD_SPEC requires dist/ to work via file://, and there's no
     attribute combination that's correct in both contexts, the font is
     simply not preloaded — @font-face + font-display:swap already keeps
     text visible immediately with the fallback font. -->
<link rel="stylesheet" href="${escAttr(assets)}css/site.css">
    ${jsonLdScripts}
</head>
<body>
<a class="skip-link" href="#main">${lang === 'ru' ? 'Перейти к содержимому' : lang === 'kz' ? 'Мазмұнға өту' : 'Skip to content'}</a>
${bodyHtml}
<script src="${escAttr(assets)}js/site.js" defer></script>
</body>
</html>`;
}

module.exports = { renderPage, CSP };
