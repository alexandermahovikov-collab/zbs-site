'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, renderSectionLabel, breadcrumbHero, chip, checkList, ICONS } = require('../templates/components');

/** Generic renderer shared by information / servers / storage / backup pages. */
function render(ctx) {
  const p = ctx.dict.pages[ctx.pageKey];

  const badges = p.hero.partnerBadges.map((vk) => {
    const v = ctx.vendors[vk];
    if (!v) return '';
    return `<div class="hero-badge" title="${escAttr(v.name)}">${v.logo ? `<img src="${escAttr(ctx.assets)}logos_vendors/${escAttr(v.logo)}" alt="${escAttr(v.name)}" loading="lazy">` : `<span style="font-size:11px;font-weight:700;color:var(--c-navy);">${esc(v.name)}</span>`}</div>`;
  }).join('\n        ');

  const solutionCards = p.solutions.cards.map((c) => {
    const accentClass = c.accent ? ' card-accent' : '';
    return `<div class="solution-card${accentClass} reveal">
        <h3>${esc(c.title)}</h3>
        <p class="solution-card-desc">${esc(c.description)}</p>
        <div class="benefits-title">${esc(p.solutions.benefitsTitle)}</div>
        ${checkList(c.benefits)}
      </div>`;
  }).join('\n      ');

  const portfolioCards = p.portfolio.items.map((item, idx) => {
    const v = ctx.vendors[item.vendor];
    const logoInner = v && v.logo
      ? `<img src="${escAttr(ctx.assets)}logos_vendors/${escAttr(v.logo)}" alt="${escAttr(item.name)}" loading="lazy">`
      : `<span class="logo-text">${esc(item.name)}</span>`;
    const modalId = `vendor-modal-${ctx.pageKey}-${idx}`;
    const trigger = item.modal
      ? `<button type="button" class="btn btn-outline" data-modal-target="${escAttr(modalId)}" style="margin-top:auto;">${esc(p.portfolio.moreButton)}</button>`
      : '';
    return `<div class="portfolio-card reveal">
        <div class="portfolio-logo">${logoInner}</div>
        <div>
          <div class="portfolio-name">${esc(item.name)}</div>
          <div class="portfolio-caption">${esc(item.caption)}</div>
        </div>
        ${trigger}
      </div>`;
  }).join('\n      ');

  const portfolioModals = p.portfolio.items.map((item, idx) => {
    if (!item.modal) return '';
    const v = ctx.vendors[item.vendor];
    const modalId = `vendor-modal-${ctx.pageKey}-${idx}`;
    const logoImg = v && v.logo ? `<img src="${escAttr(ctx.assets)}logos_vendors/${escAttr(v.logo)}" alt="${escAttr(item.name)}">` : '';
    const paragraphs = item.modal.split('\n\n').map((para) => `<p>${esc(para)}</p>`).join('\n');
    return `<div class="dialog-overlay" id="${escAttr(modalId)}" role="dialog" aria-modal="true" aria-labelledby="${escAttr(modalId)}-title">
      <div class="dialog dialog--wide">
        <button class="dialog-close" type="button" data-modal-close aria-label="Close">${ICONS.close}</button>
        <div class="vendor-modal-header">
          ${logoImg}
          <h2 class="dialog-title" id="${escAttr(modalId)}-title" style="margin:0;font-size:22px;">${esc(item.name)}</h2>
        </div>
        <div class="vendor-modal-body">${paragraphs}</div>
      </div>
    </div>`;
  }).join('\n  ');

  const expertiseItems = p.expertise.items.map((i) => `<li><span class="check-icon">${ICONS.check}</span><span>${esc(i)}</span></li>`).join('\n        ');

  const leadExtra = p.hero.leadExtra ? `<p>${esc(p.hero.leadExtra)}</p>` : '';

  const body = `${renderHeader(ctx)}
  <main id="main">
    <section class="hero hero--inner">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container hero-inner">
        ${breadcrumbHero(ctx, p.hero)}
        <div class="hero-grid">
          <h1>${esc(p.hero.h1)}</h1>
          <div class="hero-lead">
            <p>${esc(p.hero.subtitle)}</p>
            ${leadExtra}
          </div>
        </div>
        <div class="hero-badges reveal">
        ${badges}
        </div>
      </div>
    </section>

    <div class="wave-transition is-white">
      <section class="section bg-white">
        <div class="container">
          ${renderSectionLabel(ctx, p.solutions.sectionLabel, 'icon_services.gif')}
          <h2 class="reveal">${esc(p.solutions.title)}</h2>
          <div class="grid grid--2 reveal-stagger" style="margin-top:36px;">
            ${solutionCards}
          </div>
        </div>
      </section>
    </div>

    <section class="section bg-light">
      <div class="container">
        ${renderSectionLabel(ctx, p.portfolio.sectionLabel, 'icon_partners.gif')}
        <h2 class="reveal">${esc(p.portfolio.title)}</h2>
        <div class="portfolio-grid reveal-stagger" style="margin-top:32px;">
          ${portfolioCards}
        </div>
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

    <section class="section bg-light">
      <div class="container">
        <h2 class="reveal" style="max-width:26ch;">${esc(p.expertise.title)}</h2>
        <ul class="check-list" style="max-width:820px;margin-top:28px;">
        ${expertiseItems}
        </ul>
      </div>
    </section>

    ${renderCtaFormBlock(ctx)}
  </main>
  ${renderFooter(ctx)}
  ${renderRequestModal(ctx)}
  ${portfolioModals}`;

  const jsonLd = [breadcrumbJsonLd(ctx, p.hero.breadcrumb)];
  return { body, jsonLd };
}

function breadcrumbJsonLd(ctx, crumbs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((name, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name
    }))
  };
}

module.exports = { render, breadcrumbJsonLd };
