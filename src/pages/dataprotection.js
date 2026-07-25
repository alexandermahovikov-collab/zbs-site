'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, renderSectionLabel, breadcrumbHero, checkList, ICONS } = require('../templates/components');
const { breadcrumbJsonLd } = require('./service');

function render(ctx) {
  const p = ctx.dict.pages.dataprotection;

  const bullets = p.hero.bullets.map((b) => `<span class="bullet-pill">${esc(b)}</span>`).join('\n        ');

  const riskItems = p.risks.items.map((i) => `<li><span class="check-icon check-icon--warn">${ICONS.close}</span><span>${esc(i)}</span></li>`).join('\n        ');

  const systemCards = p.system.cards.map((c) => `<div class="solution-card reveal">
        <h3>${esc(c.title)}</h3>
        <p class="solution-card-desc u-mb-0">${esc(c.description)}</p>
      </div>`).join('\n      ');

  const partnerCards = p.partners.cards.map((c) => {
    const v = ctx.vendors[c.vendor];
    const logo = v && v.logo ? `<img src="${escAttr(ctx.assets)}logos_vendors/${escAttr(v.logo)}" alt="${escAttr(v.name)}" width="${v.w}" height="${v.h}" loading="lazy" class="partner-logo-sm">` : `<div class="partner-logo-fallback">${esc(v ? v.name : c.vendor)}</div>`;
    return `<div class="portfolio-card reveal u-align-start">
        ${logo}
        <p class="u-color-soft u-fs-15">${esc(c.description)}</p>
      </div>`;
  }).join('\n      ');

  const whyCards = p.whyUs.cards.map((c) => `<div class="solution-card reveal">
        <h3>${esc(c.title)}</h3>
        <p class="solution-card-desc u-mb-0">${esc(c.description)}</p>
      </div>`).join('\n      ');

  const body = `${renderHeader(ctx)}
  <main id="main">
    <section class="hero hero--inner">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container hero-inner">
        ${breadcrumbHero(ctx, p.hero)}
        <h1>${esc(p.hero.h1)}</h1>
        <p class="hero-subtitle">${esc(p.hero.subtitle)}</p>
        <div class="bullet-row reveal">
        ${bullets}
        </div>
      </div>
    </section>

    <div class="wave-transition is-white">
      <section class="section bg-white">
        <div class="container">
          <div class="section-head reveal">
            <h2>${esc(p.risks.title)}</h2>
          </div>
          <ul class="check-list u-mw-820">
          ${riskItems}
          </ul>
          <p class="reveal risks-conclusion">${esc(p.risks.conclusion)}</p>
        </div>
      </section>
    </div>

    <section class="section bg-light">
      <div class="container">
        ${renderSectionLabel(ctx, p.system.sectionLabel, 'icon_services.gif')}
        <h2 class="reveal">${esc(p.system.title)}</h2>
        <p class="reveal u-color-soft u-mt-10">${esc(p.system.subtitle)}</p>
        <div class="grid grid--5 reveal-stagger u-mt-32">
          ${systemCards}
        </div>
      </div>
    </section>

    <section class="section bg-white">
      <div class="container">
        <h2 class="reveal">${esc(p.partners.title)}</h2>
        <div class="grid grid--2 reveal-stagger u-mt-32">
          ${partnerCards}
        </div>
      </div>
    </section>

    <section class="section bg-light">
      <div class="container">
        <h2 class="reveal">${esc(p.whyUs.title)}</h2>
        <div class="grid grid--4 reveal-stagger u-mt-32">
          ${whyCards}
        </div>
      </div>
    </section>

    <section class="section bg-dark section-dark-texture">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container">
        <h2 class="reveal">${esc(p.results.title)}</h2>
        <ul class="check-list reveal-stagger results-grid-2col">
        ${p.results.items.map((i) => `<li><span class="check-icon">${ICONS.check}</span><span>${esc(i)}</span></li>`).join('\n        ')}
        </ul>
      </div>
    </section>

    ${renderCtaFormBlock(ctx)}
  </main>
  ${renderFooter(ctx)}
  ${renderRequestModal(ctx)}`;

  return { body, jsonLd: [breadcrumbJsonLd(ctx, p.hero.breadcrumb)] };
}

module.exports = { render };
