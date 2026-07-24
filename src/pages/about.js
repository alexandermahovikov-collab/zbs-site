'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, renderSectionLabel, breadcrumbHero, ICONS } = require('../templates/components');
const { breadcrumbJsonLd } = require('./service');

function render(ctx) {
  const p = ctx.dict.pages.about;

  const valueCards = p.values.items.map((v) => `<div class="value-card reveal">
        <span class="check-icon" style="flex:0 0 auto;">${ICONS.check}</span>
        <span>${esc(v)}</span>
      </div>`).join('\n      ');

  const timelineItems = p.timeline.items.map((t) => `<div class="timeline-item reveal">
        <div class="timeline-date">${esc(t.date)}</div>
        <div class="timeline-text">${esc(t.text)}</div>
      </div>`).join('\n      ');

  const body = `${renderHeader(ctx)}
  <main id="main">
    <section class="hero hero--inner">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container hero-inner">
        ${breadcrumbHero(ctx, p.hero)}
        <div class="hero-grid">
          <h1>${esc(p.hero.h1)}</h1>
          <div class="hero-lead">
            <p>${esc(p.hero.intro)}</p>
          </div>
        </div>
      </div>
    </section>

    <div class="wave-transition is-white">
      <section class="section bg-white">
        <div class="container">
          ${renderSectionLabel(ctx, p.values.sectionLabel, 'icon_about.gif')}
          <div class="values-grid reveal-stagger">
            ${valueCards}
          </div>
        </div>
      </section>
    </div>

    <section class="section bg-light">
      <div class="container">
        ${renderSectionLabel(ctx, p.timeline.sectionLabel, 'icon_about.gif')}
        <h2 class="reveal">${esc(p.timeline.title)}</h2>
        <div class="timeline reveal-stagger" style="margin-top:24px;background:var(--c-card);border-radius:var(--r-card-lg);padding:8px 32px;box-shadow:var(--shadow-card);">
          ${timelineItems}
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
