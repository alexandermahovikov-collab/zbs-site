'use strict';
// Shared build-time utilities: HTML escaping and site-relative routing.

/** Escape text for safe insertion into HTML text nodes. */
function esc(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Escape text for safe insertion into an HTML attribute value. */
function escAttr(str) {
  return esc(str);
}

/** Convert plain text with \n\n paragraph breaks into <p> tags (escaped). */
function textToParagraphs(str) {
  if (!str) return '';
  return String(str)
    .split(/\n\n+/)
    .map((para) => `<p>${esc(para).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
}

const PAGE_SLUGS = {
  home: '',
  information: 'information',
  servers: 'servers',
  storage: 'storage',
  backup: 'backup',
  dataprotection: 'data-protection',
  about: 'about',
  certificates: 'certificates',
  clients: 'clients',
  vacancies: 'vacancies',
  contacts: 'contacts',
  policy: 'policy'
};

const LANG_PREFIX = { ru: '', kz: 'kz', en: 'en' };
const LANGS = ['ru', 'kz', 'en'];

/** Site-root-relative URL directory for a given lang+page, e.g. '/kz/information/' */
function urlDir(lang, pageKey) {
  const langPart = LANG_PREFIX[lang] ? LANG_PREFIX[lang] + '/' : '';
  const pagePart = PAGE_SLUGS[pageKey] ? PAGE_SLUGS[pageKey] + '/' : '';
  return '/' + langPart + pagePart;
}

function depthOf(dir) {
  return dir.split('/').filter(Boolean).length;
}

/** Relative path prefix from a page directory back to the site root. */
function rootRel(dir) {
  const d = depthOf(dir);
  return d === 0 ? './' : '../'.repeat(d);
}

/** Build a relative link from the current page dir to another lang/page. */
function linkTo(fromDir, lang, pageKey) {
  const target = urlDir(lang, pageKey);
  return rootRel(fromDir) + target.slice(1);
}

/** Relative path to the shared assets/ directory from the current page dir. */
function assetsRel(fromDir) {
  return rootRel(fromDir) + 'assets/';
}

/** Absolute canonical URL for sitemap/hreflang (fixed GitHub Pages base). */
const SITE_BASE = 'https://alexandermahovikov-collab.github.io/zbs-site';
function canonicalUrl(lang, pageKey) {
  return SITE_BASE + urlDir(lang, pageKey);
}

module.exports = {
  esc,
  escAttr,
  textToParagraphs,
  PAGE_SLUGS,
  LANG_PREFIX,
  LANGS,
  urlDir,
  depthOf,
  rootRel,
  linkTo,
  assetsRel,
  SITE_BASE,
  canonicalUrl
};
