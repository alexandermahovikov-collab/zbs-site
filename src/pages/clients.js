'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, renderSectionLabel, breadcrumbHero } = require('../templates/components');
const { breadcrumbJsonLd } = require('./service');
const { renderLightbox } = require('./certificates');

function render(ctx) {
  const p = ctx.dict.pages.clients;

  const galleryData = p.letters.items.map((it) => ({
    src: `${ctx.assets}letters/full/${it.file.replace('.jpg', '.webp')}`,
    alt: it.org,
    caption: it.org
  }));

  const cards = p.letters.items.map((it, idx) => `<button type="button" class="thumb-card reveal" data-gallery-index="${idx}">
        <img src="${escAttr(ctx.assets)}letters/thumbs/${escAttr(it.file.replace('.jpg', '.webp'))}" alt="${escAttr(it.org)}" loading="lazy" width="220" height="293">
        <div class="thumb-card-title">${esc(it.org)}</div>
      </button>`).join('\n      ');

  const body = `${renderHeader(ctx)}
  <main id="main">
    <section class="hero hero--inner">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container hero-inner">
        ${breadcrumbHero(ctx, p.hero)}
        <h1>${esc(p.hero.title)}</h1>
        <p class="hero-subtitle">${esc(p.hero.subtitle)}</p>
      </div>
    </section>

    <div class="wave-transition is-white">
      <section class="section bg-white">
        <div class="container">
          ${renderSectionLabel(ctx, p.letters.title, 'icon_clients.gif')}
          <h2 class="reveal">${esc(p.letters.title)}</h2>
          <div class="grid grid--4 reveal-stagger" style="margin-top:32px;" data-gallery='${escAttr(JSON.stringify(galleryData))}' data-gallery-target="letters-lightbox">
            ${cards}
          </div>
        </div>
      </section>
    </div>

    ${renderCtaFormBlock(ctx)}
  </main>
  ${renderFooter(ctx)}
  ${renderRequestModal(ctx)}
  ${renderLightbox('letters-lightbox')}`;

  return { body, jsonLd: [breadcrumbJsonLd(ctx, p.hero.breadcrumb)] };
}

module.exports = { render };
