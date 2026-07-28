'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, renderSectionLabel, renderLightPageHead } = require('../templates/components');
const { breadcrumbJsonLd } = require('./service');
const { renderLightbox } = require('./certificates');

function render(ctx) {
  const p = ctx.dict.pages.clients;

  // V23 (review round 3, blocker — biggest content loss on the site):
  // the live /clients page opens with a bright 5x5 grid of 25 client
  // logos directly under the H1, before the thank-you-letter section;
  // ours had no equivalent block at all. `clientLogos` is populated
  // from the sanctioned live-site asset export (docs/review_round_3.md
  // addendum, A4) — see docs/improvements.md for provenance once that
  // export lands; rendered defensively (skips cleanly if the array is
  // still empty) so a partial export never breaks the build.
  const logoItems = (p.clientLogos || []).map((l) => `<div class="client-logo-tile reveal">
        <img src="${escAttr(ctx.assets)}logos_clients_grid/${escAttr(l.file)}" alt="${escAttr(l.name)}" loading="lazy" width="140" height="80">
      </div>`).join('\n        ');
  const logoGrid = (p.clientLogos && p.clientLogos.length)
    ? `<div class="client-logo-grid reveal-stagger u-mt-32">
        ${logoItems}
      </div>`
    : '';

  const galleryData = p.letters.items.map((it) => ({
    src: `${ctx.assets}letters/full/${it.file.replace('.jpg', '.webp')}`,
    alt: it.org,
    caption: it.org
  }));

  // V18a's ruling (round 3) applies here too — captions stay, card
  // chrome goes; see the identical comment in src/pages/certificates.js.
  const cards = p.letters.items.map((it, idx) => `<button type="button" class="thumb-bare reveal" data-gallery-index="${idx}">
        <img src="${escAttr(ctx.assets)}letters/thumbs/${escAttr(it.file.replace('.jpg', '.webp'))}" alt="${escAttr(it.org)}" loading="lazy" width="220" height="293">
        <div class="thumb-bare-title">${esc(it.org)}</div>
      </button>`).join('\n      ');

  const body = `${renderHeader(ctx)}
  <main id="main">
    ${renderLightPageHead(ctx, { ...p.hero, intro: p.hero.subtitle, variant: 'gray' })}
    ${logoGrid ? `<section class="section bg-white section--tight"><div class="container">${logoGrid}</div></section>` : ''}

    <section class="section bg-white">
      <div class="container">
        ${renderSectionLabel(ctx, p.letters.title, 'icon_clients.gif')}
        <h2 class="reveal">${esc(p.letters.title)}</h2>
        <div class="letters-grid reveal-stagger u-mt-32" data-gallery='${escAttr(JSON.stringify(galleryData))}' data-gallery-target="letters-lightbox">
          ${cards}
        </div>
      </div>
    </section>

    ${renderCtaFormBlock(ctx)}
  </main>
  ${renderFooter(ctx)}
  ${renderRequestModal(ctx)}
  ${renderLightbox('letters-lightbox', ctx)}`;

  return { body, jsonLd: [breadcrumbJsonLd(ctx, p.hero.breadcrumb)] };
}

module.exports = { render };
