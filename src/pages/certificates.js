'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, renderLightPageHead, ICONS } = require('../templates/components');
const { breadcrumbJsonLd } = require('./service');

function render(ctx) {
  const p = ctx.dict.pages.certificates;

  const galleryData = p.items.map((it) => ({
    src: `${ctx.assets}certificates/full/${it.file.replace('.jpg', '.webp')}`,
    alt: it.name,
    caption: `${it.name} — ${it.caption}`
  }));

  // Review round 2, "дешёвые ходы" (lcp-discovery-insight): the
  // first thumbnail is the actual LCP element on this page (largest
  // above-the-fold content — the h1 sits in the light page-head above
  // it and isn't the LCP candidate). Lighthouse flagged it as
  // `priorityHinted:false, eagerlyLoaded:false` — shipped under the
  // same `loading="lazy"` as every other card in the grid, which is
  // right for cards 2+ (below the fold / later in the grid) but wrong
  // for the very first one. Textbook fix: only the first card skips
  // `loading="lazy"` and gets `fetchpriority="high"`; every other card
  // is unchanged.
  // V18a (review round 3): the reviewer's own ruling — captions stay
  // (an unlabelled 274x387 scan is unidentifiable and, for a screen
  // reader, blank; that's an accessibility improvement, not a taste
  // change), but the card "chrome" (background/radius/shadow) goes —
  // the original is a dense bare grid of thumbnails, not a grid of
  // white cards. `.thumb-bare` replaces `.thumb-card` for exactly
  // that: same button/image/caption structure, no box styling.
  //
  // BLOCKER-IMG2 (round 9): was `<button type="button">` — with JS
  // disabled, `initLightbox()` (src/js/main.js) never attaches its
  // click handler, so a plain `<button>` with no form to submit does
  // nothing at all: the thumbnail is visible (it always had a real
  // `src`) but the full-size scan behind it was completely
  // unreachable. Now a real `<a href>` straight to the full-size image
  // — with JS enabled, `initLightbox()` calls `preventDefault()` on
  // this same click and opens the on-page lightbox instead (unchanged
  // UX); without JS, the browser just navigates to the image, which is
  // exactly "показывать картинку/ссылку" per the brief. `.thumb-bare`'s
  // CSS needs no changes for this (`a{color:inherit;text-decoration:
  // none}` is already a sitewide reset, 02-base.css).
  const cards = p.items.map((it, idx) => {
    const fullSrc = `${ctx.assets}certificates/full/${it.file.replace('.jpg', '.webp')}`;
    return `<a class="thumb-bare reveal" href="${escAttr(fullSrc)}" data-gallery-index="${idx}">
        <img src="${escAttr(ctx.assets)}certificates/thumbs/${escAttr(it.file.replace('.jpg', '.webp'))}" alt="${escAttr(it.name)} — ${escAttr(it.caption)}"${idx === 0 ? ' fetchpriority="high"' : ' loading="lazy"'} width="220" height="293">
        <div class="thumb-bare-title">${esc(it.name)}</div>
        <div class="thumb-bare-caption">${esc(it.caption)}</div>
      </a>`;
  }).join('\n      ');

  const body = `${renderHeader(ctx)}
  <main id="main">
    ${renderLightPageHead(ctx, p.hero)}

    <section class="section bg-white">
      <div class="container" data-gallery='${escAttr(JSON.stringify(galleryData))}' data-gallery-target="cert-lightbox">
        <div class="thumb-grid-bare reveal-stagger">
          ${cards}
        </div>
      </div>
    </section>

    ${renderCtaFormBlock(ctx)}
  </main>
  ${renderFooter(ctx)}
  ${renderRequestModal(ctx)}
  ${renderLightbox('cert-lightbox', ctx)}`;

  return { body, jsonLd: [breadcrumbJsonLd(ctx, p.hero.breadcrumb)] };
}

// m8 (review round 1): role="dialog" aria-modal="true" with no
// accessible name — screen readers announced it as an unnamed dialog.
// aria-label is derived per-language the same way layout.js's skip-link
// text is (a UI-chrome string with no natural home in the per-page
// content dictionaries).
const LIGHTBOX_LABEL = { ru: 'Просмотр изображения', kz: 'Суретті қарау', en: 'Image viewer' };
function renderLightbox(id, ctx) {
  const label = LIGHTBOX_LABEL[ctx.lang] || LIGHTBOX_LABEL.ru;
  return `<div class="lightbox-overlay" id="${id}" role="dialog" aria-modal="true" aria-label="${escAttr(label)}">
    <button class="dialog-close lightbox-close" type="button" data-modal-close aria-label="Close">${ICONS.close}</button>
    <button class="lightbox-nav lightbox-prev" type="button" aria-label="Previous">${ICONS.chevLeft}</button>
    <img class="lightbox-image" src="" alt="">
    <button class="lightbox-nav lightbox-next" type="button" aria-label="Next">${ICONS.chevRight}</button>
    <div class="lightbox-caption"></div>
  </div>`;
}

module.exports = { render, renderLightbox };
