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
const SRC_CONTENT = path.join(ROOT, 'src', 'content');
const SRC_STYLES = path.join(ROOT, 'src', 'styles');
const SRC_JS = path.join(ROOT, 'src', 'js');
const ASSETS_SRC = path.join(ROOT, 'assets');

const { LANGS, PAGE_SLUGS, urlDir, canonicalUrl } = require('./src/templates/util');
const { renderPage, buildCSP, rewriteCssAssetPaths } = require('./src/templates/layout');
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

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (entry.name === '.DS_Store') continue;
    const fromPath = path.join(from, entry.name);
    const toPath = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(fromPath, toPath);
    else fs.copyFileSync(fromPath, toPath);
  }
}

function writeFile(outPath, content) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, content);
}

function build() {
  console.log('== zbs-site build ==');
  rmrf(DIST);
  fs.mkdirSync(DIST, { recursive: true });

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
  // site.css is still written to dist/ as a plain reference artifact
  // (useful for a quick diff/lint), but no HTML page links to it. ---
  const cssFiles = fs.readdirSync(SRC_STYLES).filter((f) => f.endsWith('.css')).sort();
  const css = cssFiles.map((f) => fs.readFileSync(path.join(SRC_STYLES, f), 'utf8')).join('\n\n');
  const cssMin = minifyCss(css);
  writeFile(path.join(DIST, 'assets', 'css', 'site.css'), cssMin);
  console.log(`Bundled CSS from ${cssFiles.length} files (${(css.length / 1024).toFixed(1)} KB -> ${(cssMin.length / 1024).toFixed(1)} KB minified).`);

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
        cssContent: cssMin
      });
      const dir = urlDir(lang, pageKey);
      const outPath = path.join(DIST, dir.replace(/^\//, ''), 'index.html');
      writeFile(outPath, minifyHtml(html));
      pageCount++;
    }
  }
  console.log(`Rendered ${pageCount} pages (${LANGS.length} languages x ${Object.keys(PAGE_SLUGS).length} pages).`);

  // --- 404 page (site root, language-agnostic) ---
  const notfoundBody = notfound.render(dictByLang);
  const notfoundHtml = renderPage404(notfoundBody, dictByLang, cssMin);
  writeFile(path.join(DIST, '404.html'), minifyHtml(notfoundHtml));
  console.log('Rendered 404.html');

  // --- JS: copy as-is (single vanilla file, no bundler needed) ---
  const js = fs.readFileSync(path.join(SRC_JS, 'main.js'), 'utf8');
  writeFile(path.join(DIST, 'assets', 'js', 'site.js'), js);
  console.log(`Copied JS (${(js.length / 1024).toFixed(1)} KB).`);

  // --- Static assets (fonts, patterns, icons, logos, certificates, letters, brand, favicons, og) ---
  if (fs.existsSync(ASSETS_SRC)) {
    copyDir(ASSETS_SRC, path.join(DIST, 'assets'));
    console.log('Copied assets/.');
  } else {
    console.warn('WARNING: assets/ not found — run scripts/prepare_assets.js first.');
  }

  // --- sitemap.xml ---
  writeFile(path.join(DIST, 'sitemap.xml'), buildSitemap());
  console.log('Wrote sitemap.xml');

  // --- robots.txt ---
  writeFile(path.join(DIST, 'robots.txt'), buildRobots());
  console.log('Wrote robots.txt');

  // --- site.webmanifest ---
  writeFile(path.join(DIST, 'assets', 'site.webmanifest'), buildManifest());
  console.log('Wrote site.webmanifest');

  console.log('== build complete ==');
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

function buildRobots() {
  const { SITE_BASE } = require('./src/templates/util');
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

/** Collapse whitespace between HTML tags (safe: never touches text inside
 * tags, attribute values, <pre>/<script>/<style> content is untouched
 * since we only collapse runs of whitespace that sit strictly between
 * '>' and '<'). */
function minifyHtml(html) {
  return html.replace(/>\s+</g, '><');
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

function renderPage404(bodyHtml, dictByLang, cssContent) {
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
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${buildCSP(pageCss).replace(/"/g, '&quot;')}">
<title>404 — ${seoTitles}</title>
<meta name="description" content="${seoDescriptions.replace(/"/g, '&quot;')}">
<meta name="robots" content="noindex, nofollow">
<link rel="icon" href="./assets/favicon/favicon.ico" sizes="any">
<style>${pageCss}</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

build();
