'use strict';
const { urlDir, linkTo, assetsRel, LANGS } = require('./util');

/**
 * Build a per-page rendering context bundling language, routing helpers
 * and the content dictionaries needed by every template function.
 */
function makeCtx(lang, pageKey, dictByLang, vendors) {
  const dir = urlDir(lang, pageKey);
  return {
    lang,
    pageKey,
    dir,
    dict: dictByLang[lang],
    dictByLang,
    vendors,
    assets: assetsRel(dir),
    L: (targetLang, targetPageKey) => linkTo(dir, targetLang, targetPageKey),
    href: (targetPageKey) => linkTo(dir, lang, targetPageKey),
    langs: LANGS
  };
}

module.exports = { makeCtx };
