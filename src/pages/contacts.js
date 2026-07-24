'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderSectionLabel, breadcrumbHero, renderInlineRequestForm } = require('../templates/components');
const { breadcrumbJsonLd } = require('./service');

function render(ctx) {
  const p = ctx.dict.pages.contacts;
  const site = ctx.dict.site;
  const m = ctx.dict.modal;

  const officeCards = p.offices.map((o) => `<div class="contact-card reveal">
        <h3>${esc(o.city)}</h3>
        <div class="contact-field">
          <div class="contact-field-label">${esc(p.addressLabel)}</div>
          <div>${esc(o.address)}</div>
        </div>
      </div>`).join('\n      ');

  const body = `${renderHeader(ctx)}
  <main id="main">
    <section class="hero hero--inner">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container hero-inner">
        ${breadcrumbHero(ctx, p.hero)}
        <h1>${esc(p.hero.title)}</h1>
        <div class="hero-lead" style="border:none;padding:0;">
          <div class="contact-hours">
            ${p.hero.hours.map((h) => `<div>${esc(h)}</div>`).join('\n            ')}
          </div>
        </div>
      </div>
    </section>

    <div class="wave-transition is-white">
      <section class="section bg-white">
        <div class="container">
          <div class="contact-grid reveal-stagger">
            ${officeCards}
          </div>
          <div class="grid grid--2" style="margin-top:20px;">
            <div class="contact-card reveal">
              <div class="contact-field">
                <div class="contact-field-label">${esc(p.phoneLabel)}</div>
                <a href="${escAttr(site.phoneHref)}">${esc(site.phone)}</a>
              </div>
            </div>
            <div class="contact-card reveal">
              <div class="contact-field">
                <div class="contact-field-label">${esc(p.emailLabel)}</div>
                <a href="mailto:${escAttr(site.email)}">${esc(site.email)}</a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>

    <section class="section bg-dark section-dark-texture">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container reveal">
        ${renderSectionLabel(ctx, ctx.dict.ctaBlock.sectionLabel, 'icon_form.gif')}
        <div class="cta-panel">
          <div class="cta-panel-grid">
            <h2>${esc(m.title)}</h2>
            <div>${renderInlineRequestForm(ctx, 'contacts')}</div>
          </div>
        </div>
      </div>
    </section>
  </main>
  ${renderFooter(ctx)}
  ${renderRequestModal(ctx)}`;

  return { body, jsonLd: [breadcrumbJsonLd(ctx, p.hero.breadcrumb)] };
}

module.exports = { render };
