'use strict';
const { esc, escAttr } = require('../templates/util');

/**
 * The 404 page is a single file at the site root (dist/404.html) so
 * GitHub Pages can serve it automatically for any missing path. It has
 * no language context of its own, so it shows all three languages and
 * links to each language's home page directly (root, /kz/, /en/).
 */
function render(dictByLang) {
  const blocks = ['ru', 'kz', 'en'].map((lang) => {
    const p = dictByLang[lang].pages.notfound;
    const home = lang === 'ru' ? './' : `./${lang}/`;
    return `<div class="notfound-block">
        <h1>${esc(p.title)}</h1>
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
