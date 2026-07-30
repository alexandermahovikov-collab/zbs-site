'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, renderLightPageHead } = require('../templates/components');
const { breadcrumbJsonLd } = require('./service');
const { renderLightbox } = require('./certificates');

function render(ctx) {
  const p = ctx.dict.pages.clients;

  // V23 (review round 3, blocker — biggest content loss on the site):
  // the live /clients page opens with a bright 5x5 grid of 25 client
  // logos directly under the H1, before the thank-you-letter section;
  // ours had no equivalent block at all. `clientLogos` is populated
  // from the sanctioned live-site asset export (docs/review_round_3.md
  // addendum, A4) — see docs/improvements.md for provenance.
  //
  // R4-1 (review round 4, blocker — regression introduced by the V23
  // fix itself): the 25 exported files are whole-tile screenshots of
  // the live site (557x318, white card background baked in, logo mark
  // occupying maybe 60% of the frame) — NOT bare logo cutouts. Wrapping
  // that inside our own smaller grey tile (padding + a `max-height:48px`
  // <img>) shrank the visible mark to roughly a third of its needed
  // size and printed the source's white background as a mismatched
  // rectangle on top of our grey tile.
  // Fix (the reviewer's own suggested option 2, confirmed against
  // docs/review_evidence/round4/crops/ORIG_clients_logos.png — the
  // original's tiles there are exactly this: a white rounded-rect card
  // sized to the same ~1.75:1 aspect ratio as our exported PNGs): stop
  // adding a second layer of chrome around the export. The image IS
  // the tile — `.client-logo-tile` now just gives it rounded corners
  // (`aspect-ratio` matched to the source's own 557:318, `object-fit:
  // cover` so nothing is redundantly padded twice) and the section
  // background switches to the light grey gutter color the original
  // uses behind these white cards (see the CSS + section class below).
  // <picture>/webp wired up here too — R4-8 (review round 4, perf):
  // the 25-logo WebP set was already sitting in assets/logos_clients_grid
  // unused (612KB of PNG shipped where 308KB of WebP was available,
  // /clients' single biggest perf cost).
  const logoItems = (p.clientLogos || []).map((l) => {
    const webp = l.file.replace('.png', '.webp');
    return `<div class="client-logo-tile reveal">
        <picture>
          <source srcset="${escAttr(ctx.assets)}logos_clients_grid/${escAttr(webp)}" type="image/webp">
          <img src="${escAttr(ctx.assets)}logos_clients_grid/${escAttr(l.file)}" alt="${escAttr(l.name)}" loading="lazy" width="557" height="318">
        </picture>
      </div>`;
  }).join('\n        ');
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
  // BLOCKER-IMG2 (round 9): real `<a href>` to the full-size scan
  // instead of an inert `<button type="button">` — see the matching
  // comment in src/pages/certificates.js for why.
  const cards = p.letters.items.map((it, idx) => {
    const fullSrc = `${ctx.assets}letters/full/${it.file.replace('.jpg', '.webp')}`;
    return `<a class="thumb-bare reveal" href="${escAttr(fullSrc)}" data-gallery-index="${idx}">
        <img src="${escAttr(ctx.assets)}letters/thumbs/${escAttr(it.file.replace('.jpg', '.webp'))}" alt="${escAttr(it.org)}" loading="lazy" width="220" height="293">
        <div class="thumb-bare-title">${esc(it.org)}</div>
      </a>`;
  }).join('\n      ');

  const body = `${renderHeader(ctx)}
  <main id="main">
    ${renderLightPageHead(ctx, { ...p.hero, intro: p.hero.subtitle, variant: 'gray' })}
    ${logoGrid ? `<section class="section bg-light section--tight"><div class="container">${logoGrid}</div></section>` : ''}

    <section class="section bg-white">
      <div class="container">
        <!-- R5-11 (review round 5): the eyebrow label above this H2 used
             p.letters.title for BOTH the small-caps label and the heading
             itself, so "БЛАГОДАРСТВЕННЫЕ ПИСЬМА" printed immediately
             above "Благодарственные письма" — the same text twice. The
             live original has no eyebrow above this heading at all
             (confirmed directly: the string "Благодарственные письма"
             appears exactly once in the live page's full text, and the
             heading's own containing block is sized for just the H2,
             no icon+label row above it) — dropped rather than inventing
             a distinct label the source doesn't have. -->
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
