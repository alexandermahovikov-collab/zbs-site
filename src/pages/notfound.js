'use strict';
const { esc, escAttr } = require('../templates/util');

/**
 * The 404 page is a single file at the site root (dist/404.html) so
 * GitHub Pages can serve it automatically for any missing path. It has
 * no language context of its own, so it shows all three languages and
 * links to each language's home page directly (root, /kz/, /en/).
 */
function render(dictByLang) {
  // Exactly one <h1> on the page (a11y requirement, BUILD_SPEC §7): the
  // primary RU block is the h1, KZ/EN companion blocks use h2 — all three
  // are shown together since this file has no single language context.
  const blocks = ['ru', 'kz', 'en'].map((lang, i) => {
    const p = dictByLang[lang].pages.notfound;
    // Explicit index.html, not a bare directory — same file:// reasoning
    // as linkTo() in templates/util.js (this page doesn't use linkTo
    // itself since it has no single-language ctx, but the underlying
    // constraint is identical).
    const home = lang === 'ru' ? './index.html' : `./${lang}/index.html`;
    const heading = i === 0 ? `<h1>${esc(p.title)}</h1>` : `<h2>${esc(p.title)}</h2>`;
    return `<div class="notfound-block">
        ${heading}
        <p>${esc(p.text)}</p>
        <a class="btn btn-yellow" href="${escAttr(home)}">${esc(p.button)}</a>
      </div>`;
  }).join('\n      <hr style="border:none;border-top:1px solid var(--c-border-dark);width:80px;margin:0 auto;">\n      ');

  const body = `<main class="notfound-page">
    <div class="hero-wave-layer" aria-hidden="true"></div>
    <div class="notfound-blocks">
      <div class="notfound-logo"><img src="./assets/brand/zerde_logo_white.svg" alt="Zerde Business Solutions" width="160" height="36"></div>
      ${blocks}
    </div>
  </main>`;

  return body;
}

module.exports = { render };
