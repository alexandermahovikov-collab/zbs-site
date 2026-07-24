'use strict';
const { esc } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, breadcrumbHero } = require('../templates/components');
const { breadcrumbJsonLd } = require('./service');

function render(ctx) {
  const p = ctx.dict.pages.policy;

  const sections = p.sections.map((s) => `<div class="policy-section reveal">
        <h2>${esc(s.title)}</h2>
        ${s.paragraphs.map((para) => `<p>${esc(para)}</p>`).join('\n        ')}
      </div>`).join('\n      ');

  const body = `${renderHeader(ctx)}
  <main id="main">
    <section class="hero hero--inner">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container hero-inner">
        ${breadcrumbHero(ctx, p.hero)}
        <h1 style="max-width:24ch;">${esc(p.hero.title)}</h1>
      </div>
    </section>

    <div class="wave-transition is-white">
      <section class="section bg-white">
        <div class="container" style="max-width:900px;">
          <p class="reveal" style="color:var(--c-text-soft);margin-bottom:12px;">${esc(p.intro)}</p>
          ${sections}
        </div>
      </section>
    </div>

    ${renderCtaFormBlock(ctx)}
  </main>
  ${renderFooter(ctx)}
  ${renderRequestModal(ctx)}`;

  return { body, jsonLd: [breadcrumbJsonLd(ctx, p.hero.breadcrumb)] };
}

module.exports = { render };
