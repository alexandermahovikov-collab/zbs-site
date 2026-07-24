'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, renderSectionLabel, chip, checkList, ICONS } = require('../templates/components');

function render(ctx) {
  const p = ctx.dict.pages.home;
  const org = jsonLdOrganization(ctx);

  const statsCards = p.stats.items.map((s) => `<div class="stat-card reveal">
        <div class="stat-value" data-count-to="${s.value}" data-suffix="${escAttr(s.suffix)}">0${esc(s.suffix)}</div>
        <div class="stat-label">${esc(s.label)}</div>
      </div>`).join('\n      ');

  const whyItems = p.whyUs.items.map((i) => `<li><span class="check-icon">${ICONS.check}</span><span>${esc(i)}</span></li>`).join('\n        ');

  const trustLogos = p.trust.logos.map((l) => {
    const pngUrl = `${ctx.assets}logos_clients/${l.file}`;
    const webpUrl = `${ctx.assets}logos_clients/${l.file.replace('.png', '.webp')}`;
    return `<div class="trust-logo reveal">
        <picture>
          <source data-srcset="${escAttr(webpUrl)}" type="image/webp">
          <img class="lazy-img" data-src="${escAttr(pngUrl)}" alt="${escAttr(l.name)}" width="160" height="80">
        </picture>
        <noscript><img src="${escAttr(pngUrl)}" alt="${escAttr(l.name)}" width="160" height="80"></noscript>
      </div>`;
  }).join('\n      ');

  const serviceCards = p.services.cards.map((card) => {
    const chips = card.chips.map((vk) => chip(ctx, vk)).join('\n            ');
    const accentClass = card.accent ? ' card-accent' : '';
    const desc = card.description ? `<p class="service-card-desc">${esc(card.description)}</p>` : '';
    // NOTE: this card is a <div>, not an <a> — it holds several independent
    // vendor-chip <a> links (external), and HTML forbids nesting <a> inside
    // <a> (browsers silently split/corrupt the DOM if you do). The card
    // title and the arrow are each their own link to the service page.
    // Decorative card art only — deferred via JS (IntersectionObserver,
    // see initLazyMedia in site.js) since it contributes nothing to first
    // paint; <noscript> covers browsers with JS disabled.
    const webpPattern = card.pattern.replace('.png', '.webp');
    const pngUrl = `${ctx.assets}patterns/${card.pattern}`;
    const webpUrl = `${ctx.assets}patterns/${webpPattern}`;
    return `<div class="service-card${accentClass} reveal">
        <picture>
          <source data-srcset="${escAttr(webpUrl)}" type="image/webp">
          <img class="service-card-pattern lazy-img" data-src="${escAttr(pngUrl)}" alt="" width="260" height="260">
        </picture>
        <noscript><img class="service-card-pattern" src="${escAttr(pngUrl)}" alt="" width="260" height="260"></noscript>
        <div class="service-card-top">
          <h3><a class="service-card-link" href="${escAttr(ctx.href(card.key))}">${esc(card.title)}</a></h3>
          ${desc}
          <div class="service-card-chips">
            ${chips}
          </div>
        </div>
        <div class="service-card-bottom">
          <a class="card-arrow" href="${escAttr(ctx.href(card.key))}" aria-hidden="true" tabindex="-1">${ICONS.arrow}</a>
        </div>
      </div>`;
  }).join('\n      ');

  const partnerLogos = p.partners.logos.map((vk) => {
    const v = ctx.vendors[vk];
    if (!v) return '';
    return v.logo
      ? `<a href="${escAttr(v.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escAttr(v.name)}"><img src="${escAttr(ctx.assets)}logos_vendors/${escAttr(v.logo)}" alt="${escAttr(v.name)}" loading="lazy"></a>`
      : `<a href="${escAttr(v.url)}" target="_blank" rel="noopener noreferrer" class="logo-text">${esc(v.name)}</a>`;
  }).join('\n        ');

  const certFiles = ['cert_iso27001_ru.jpg', 'cert_iso9001_ru.jpg', 'cert_iso14001_ru.jpg', 'cert_iso45001_ru.jpg', 'cert_kzq02e079.jpg'];
  const certPreview = certFiles.map((f) => `<div class="thumb-card reveal" style="cursor:default;">
        <img src="${escAttr(ctx.assets)}certificates/thumbs/${escAttr(f.replace('.jpg', '.webp'))}" alt="" loading="lazy" width="220" height="293">
      </div>`).join('\n      ');

  const testimonials = p.testimonials.items.map((t) => `<div class="testimonial-card reveal">
        <div class="testimonial-org">${esc(t.org)}</div>
        <div class="testimonial-name">${esc(t.name)}</div>
        <p class="testimonial-excerpt">${esc(t.excerpt)}</p>
        <a class="testimonial-link" href="${escAttr(ctx.href('clients'))}">${esc(t.linkText)} →</a>
      </div>`).join('\n      ');

  const body = `${renderHeader(ctx)}
  <main id="main">
    <section class="hero">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container hero-inner">
        <div class="hero-kicker">${esc(p.hero.kicker)}</div>
        <h1>${esc(p.hero.titleParts[0])}<mark>${esc(p.hero.titleParts[1])}</mark>${esc(p.hero.titleParts[2])}</h1>
        <p class="hero-subtitle">${esc(p.hero.subtitle)}</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href="#request-modal" data-modal-target="request-modal">${esc(p.hero.cta)}</a>
        </div>
      </div>
      <div class="hero-scroll-cue" aria-hidden="true"></div>
    </section>

    <div class="wave-transition is-white wave-transition--dip">
      <section class="section">
        <div class="container">
          ${renderSectionLabel(ctx, p.stats.sectionLabel, 'icon_about.gif')}
          <h2 class="reveal">${esc(p.stats.title)}</h2>
        </div>
      </section>
    </div>

    <section class="section bg-dark section-dark-texture section--tight">
      <div class="container">
        <div class="stats-grid reveal-stagger">
          ${statsCards}
        </div>
      </div>
    </section>

    <section class="section bg-white">
      <div class="container">
        <div class="section-head reveal">
          <h2>${esc(p.whyUs.title)}</h2>
        </div>
        <ul class="check-list" style="max-width:820px;">
        ${whyItems}
        </ul>
      </div>
    </section>

    <section class="section bg-light">
      <div class="container">
        ${renderSectionLabel(ctx, p.trust.sectionLabel, 'icon_clients.gif')}
        <h2 class="reveal">${esc(p.trust.title)}</h2>
        <div class="trust-grid reveal-stagger" style="margin-top:32px;">
          ${trustLogos}
          <div class="trust-stat-card reveal">
            <div class="stat-value">${esc(p.trust.statCard.value)}</div>
            <div class="stat-label">${esc(p.trust.statCard.label)}</div>
          </div>
        </div>
      </div>
    </section>

    <section class="section bg-white" id="services">
      <div class="container">
        ${renderSectionLabel(ctx, p.services.sectionLabel, 'icon_services.gif')}
        <h2 class="reveal">${esc(p.services.title)}</h2>
        <div class="grid grid--4 reveal-stagger" style="margin-top:40px;">
          ${serviceCards}
        </div>
      </div>
    </section>

    <section class="section bg-dark section-dark-texture">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container">
        ${renderSectionLabel(ctx, p.partners.sectionLabel, 'icon_partners.gif')}
        <h2 class="reveal">${esc(p.partners.title)}</h2>
        <p class="reveal" style="max-width:760px;margin-top:16px;color:rgba(255,255,255,.65);">${esc(p.partners.text)}</p>
        <div class="partners-strip reveal">
          ${partnerLogos}
        </div>
      </div>
    </section>

    <section class="section bg-light">
      <div class="container">
        ${renderSectionLabel(ctx, p.certificatesPreview.sectionLabel, 'icon_certificates.gif')}
        <div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:16px;">
          <h2 class="reveal">${esc(p.certificatesPreview.title)}</h2>
          <a class="btn btn-outline" href="${escAttr(ctx.href('certificates'))}">${esc(p.certificatesPreview.linkText)}</a>
        </div>
        <div class="grid grid--5 reveal-stagger" style="margin-top:32px;">
          ${certPreview}
        </div>
      </div>
    </section>

    <section class="section bg-white">
      <div class="container">
        ${renderSectionLabel(ctx, p.testimonials.sectionLabel, 'icon_clients.gif')}
        <div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:16px;">
          <h2 class="reveal">${esc(p.testimonials.title)}</h2>
          <a class="btn btn-outline" href="${escAttr(ctx.href('clients'))}">${esc(p.testimonials.linkText)}</a>
        </div>
        <div class="testimonial-grid reveal-stagger" style="margin-top:32px;">
          ${testimonials}
        </div>
      </div>
    </section>

    ${renderCtaFormBlock(ctx)}
  </main>
  ${renderFooter(ctx)}
  ${renderRequestModal(ctx)}`;

  return { body, jsonLd: [org] };
}

function jsonLdOrganization(ctx) {
  const { canonicalUrl, SITE_BASE } = require('../templates/util');
  const site = ctx.dict.site;
  const f = ctx.dict.footer;
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Zerde Business Solutions',
    alternateName: 'ZBS',
    url: canonicalUrl(ctx.lang, 'home'),
    // Absolute URL (Google's structured-data guidance prefers fully-
    // qualified image URLs) — assets/ always sits at the site root
    // regardless of the current page's language subfolder.
    logo: `${SITE_BASE}/assets/brand/zerde_logo_color.svg`,
    telephone: site.phone,
    email: site.email,
    sameAs: f.social.map((s) => s.href),
    address: [
      { '@type': 'PostalAddress', streetAddress: 'пр. Назарбаева 103, 7 этаж', addressLocality: 'Алматы', addressCountry: 'KZ' },
      { '@type': 'PostalAddress', streetAddress: 'проспект Мәңгілік Ел, здание 11/1, н.п. 601', addressLocality: 'Астана', addressCountry: 'KZ' }
    ]
  };
}

module.exports = { render, jsonLdOrganization };
