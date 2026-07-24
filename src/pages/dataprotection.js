'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, renderSectionLabel, breadcrumbHero, checkList, ICONS } = require('../templates/components');
const { breadcrumbJsonLd } = require('./service');

function render(ctx) {
  const p = ctx.dict.pages.dataprotection;

  const bullets = p.hero.bullets.map((b) => `<span class="bullet-pill">${esc(b)}</span>`).join('\n        ');

  const riskItems = p.risks.items.map((i) => `<li><span class="check-icon" style="background:var(--c-coral);">${ICONS.close}</span><span>${esc(i)}</span></li>`).join('\n        ');

  const systemCards = p.system.cards.map((c) => `<div class="solution-card reveal">
        <h3>${esc(c.title)}</h3>
        <p class="solution-card-desc" style="margin-bottom:0;">${esc(c.description)}</p>
      </div>`).join('\n      ');

  const partnerCards = p.partners.cards.map((c) => {
    const v = ctx.vendors[c.vendor];
    const logo = v && v.logo ? `<img src="${escAttr(ctx.assets)}logos_vendors/${escAttr(v.logo)}" alt="${escAttr(v.name)}" loading="lazy" style="height:32px;max-width:160px;object-fit:contain;margin-bottom:16px;">` : `<div style="font-weight:700;font-size:20px;color:var(--c-navy);margin-bottom:16px;">${esc(v ? v.name : c.vendor)}</div>`;
    return `<div class="portfolio-card reveal" style="align-items:flex-start;">
        ${logo}
        <p style="color:var(--c-text-soft);font-size:15px;">${esc(c.description)}</p>
      </div>`;
  }).join('\n      ');

  const whyCards = p.whyUs.cards.map((c) => `<div class="solution-card reveal">
        <h3>${esc(c.title)}</h3>
        <p class="solution-card-desc" style="margin-bottom:0;">${esc(c.description)}</p>
      </div>`).join('\n      ');

  const body = `${renderHeader(ctx)}
  <main id="main">
    <section class="hero hero--inner">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container hero-inner">
        ${breadcrumbHero(ctx, p.hero)}
        <h1 style="max-width:20ch;">${esc(p.hero.h1)}</h1>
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
          <ul class="check-list" style="max-width:820px;list-style:none;">
          ${riskItems}
          </ul>
          <p class="reveal" style="margin-top:24px;font-weight:500;color:var(--c-navy);max-width:70ch;">${esc(p.risks.conclusion)}</p>
        </div>
      </section>
    </div>

    <section class="section bg-light">
      <div class="container">
        ${renderSectionLabel(ctx, p.system.sectionLabel, 'icon_services.gif')}
        <h2 class="reveal">${esc(p.system.title)}</h2>
        <p class="reveal" style="color:var(--c-text-soft);margin-top:10px;">${esc(p.system.subtitle)}</p>
        <div class="grid grid--5 reveal-stagger" style="margin-top:32px;">
          ${systemCards}
        </div>
      </div>
    </section>

    <section class="section bg-white">
      <div class="container">
        <h2 class="reveal">${esc(p.partners.title)}</h2>
        <div class="grid grid--2 reveal-stagger" style="margin-top:32px;">
          ${partnerCards}
        </div>
      </div>
    </section>

    <section class="section bg-light">
      <div class="container">
        <h2 class="reveal">${esc(p.whyUs.title)}</h2>
        <div class="grid grid--4 reveal-stagger" style="margin-top:32px;">
          ${whyCards}
        </div>
      </div>
    </section>

    <section class="section bg-dark section-dark-texture">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container">
        <h2 class="reveal">${esc(p.results.title)}</h2>
        <ul class="check-list reveal-stagger" style="max-width:900px;margin-top:24px;display:grid;grid-template-columns:1fr 1fr;gap:14px 32px;">
        ${p.results.items.map((i) => `<li><span class="check-icon">${ICONS.check}</span><span>${esc(i)}</span></li>`).join('\n        ')}
        </ul>
      </div>
    </section>

    <section class="section bg-white">
      <div class="container">
        <div class="cta-inline reveal">
          <div class="hero-wave-layer" aria-hidden="true" style="opacity:.15;"></div>
          <div style="position:relative;z-index:1;">
            <h2>${esc(p.cta.title)}</h2>
            <p>${esc(p.cta.text)}</p>
            <a class="btn btn-primary" href="#request-modal" data-modal-target="request-modal">${esc(p.cta.button)}</a>
          </div>
        </div>
      </div>
    </section>

    ${renderCtaFormBlock(ctx)}
  </main>
  ${renderFooter(ctx)}
  ${renderRequestModal(ctx)}`;

  return { body, jsonLd: [breadcrumbJsonLd(ctx, p.hero.breadcrumb)] };
}

module.exports = { render };
