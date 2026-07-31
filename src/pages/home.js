'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, renderSectionLabel, chip, checkList, twoToneHeading, twoToneParts, ICONS } = require('../templates/components');

function render(ctx) {
  const p = ctx.dict.pages.home;
  const org = jsonLdOrganization(ctx);

  // M5 (review round 1): the markup must show the real final value —
  // "0+" baked into the HTML was wrong content for anyone who never
  // runs the script (no-JS, a crawler, a reader mid-fetch). JS still
  // animates from zero: initCounters()'s first requestAnimationFrame
  // tick computes easeOutExpo(0) === 0, so it overwrites this to "0"
  // and counts up from there — the initial HTML value only matters for
  // the no-JS/pre-hydration case, exactly the MOTION_SPEC §"без JS
  // контент полностью виден" requirement.
  const statsCards = p.stats.items.map((s) => `<div class="stat-card reveal">
        <div class="stat-value" data-count-to="${s.value}" data-suffix="${escAttr(s.suffix)}">${esc(s.value)}${esc(s.suffix)}</div>
        <div class="stat-label">${esc(s.label)}</div>
      </div>`).join('\n      ');

  const whyItems = p.whyUs.items.map((i) => `<li><span class="check-icon">${ICONS.check}</span><span>${esc(i)}</span></li>`).join('\n        ');

  // R5-17 (review round 5, minor): same optical-sizing issue as the
  // partner-logo strip above, one tier down — "Мангистаумунайгаз"
  // (a compact circular crest, near-square) and "Центр развития
  // города Алматы" (a portrait-oriented mark) hit this tile's 48px
  // height cap using only a third of the tile's width, while the wide
  // wordmarks (WorleyParsons/Sberbank/DAR) use nearly all of it —
  // same root cause as HPE above (emblem-shaped marks vs. wordmarks,
  // not a cropping defect in either asset). Given the same small
  // manual scale bump.
  // BLOCKER-IMG2 (round 9): was `<picture><source data-srcset>` +
  // `<img class="lazy-img" data-src>` + a separate `<noscript>`
  // fallback — the fallback only fired once initLazyMedia() (src/js/
  // main.js, removed this round) ran. See the note on
  // renderSectionLabel() in components.js for the concrete failure
  // mode this produced without JS. Native srcset/src + `loading="lazy"`
  // now do the same deferral without requiring a script to run first;
  // this section is below the fold, so lazy is still correct here.
  const TRUST_LOGO_SCALE_CLASS = { mmg: 'trust-logo-img--boost-lg', almaty_dc: 'trust-logo-img--boost-md' };
  const trustLogos = p.trust.logos.map((l) => {
    const pngUrl = `${ctx.assets}logos_clients/${l.file}`;
    const webpUrl = `${ctx.assets}logos_clients/${l.file.replace('.png', '.webp')}`;
    const classAttr = TRUST_LOGO_SCALE_CLASS[l.key] ? ` class="${TRUST_LOGO_SCALE_CLASS[l.key]}"` : '';
    return `<div class="trust-logo reveal">
        <picture>
          <source srcset="${escAttr(webpUrl)}" type="image/webp">
          <img${classAttr} src="${escAttr(pngUrl)}" alt="${escAttr(l.name)}" width="160" height="80" loading="lazy" decoding="async">
        </picture>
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
    // Decorative card art only, below the fold — native `loading="lazy"`
    // defers the fetch (BLOCKER-IMG2, round 9: replaces the old
    // `data-src`/IntersectionObserver + <noscript> pair, which left this
    // permanently broken whenever initLazyMedia() never ran — see the
    // note on renderSectionLabel() in components.js).
    const webpPattern = card.pattern.replace('.png', '.webp');
    const pngUrl = `${ctx.assets}patterns/${card.pattern}`;
    const webpUrl = `${ctx.assets}patterns/${webpPattern}`;
    return `<div class="service-card${accentClass} reveal">
        <picture>
          <source srcset="${escAttr(webpUrl)}" type="image/webp">
          <img class="service-card-pattern" src="${escAttr(pngUrl)}" alt="" width="260" height="260" loading="lazy" decoding="async">
        </picture>
        <div class="service-card-top">
          <h3><a class="service-card-link" href="${escAttr(ctx.href(card.key))}">${esc(card.title)}</a></h3>
          ${desc}
          <div class="service-card-chips">
            ${chips}
          </div>
        </div>
        <div class="service-card-bottom">
          <a class="card-arrow" href="${escAttr(ctx.href(card.key))}" aria-hidden="true" tabindex="-1">${ICONS.chevRight}</a>
        </div>
      </div>`;
  }).join('\n      ');

  // R5-17 (review round 5, minor): every logo in this strip is
  // rendered at the same fixed height, which optically favors bold,
  // wide wordmarks (Huawei, NetApp, Veeam) over HPE's own mark — a
  // compact, comparatively thin "Hewlett Packard Enterprise" lockup
  // that has real ink covering its own SVG canvas edge-to-edge (no
  // baked-in padding to trim, confirmed by rasterizing+trimming the
  // source), it's just a visually lighter mark than its neighbors at
  // the same box height. A uniform crop-box can't fix a difference
  // that's inherent to the two brands' actual logo designs — the
  // common professional fix for exactly this ("optical sizing" in a
  // multi-brand logo bar) is a small manual scale bump on the
  // lighter-weight mark, not a universal rule change that would then
  // throw off every other logo's already-correct size.
  // CSP note: `style-src` has no `unsafe-inline` (see layout.js) — a
  // per-logo `style=""` attribute would be silently dropped by the
  // browser, not applied. Scale bump goes through a dedicated class
  // (05-components.css) instead, same convention as every other
  // one-off visual tweak on this site (see 09-utilities.css's header).
  const LOGO_SCALE_CLASS = { hpe: 'partner-logo--boost' };
  const partnerLogos = p.partners.logos.map((vk) => {
    const v = ctx.vendors[vk];
    if (!v) return '';
    const classAttr = LOGO_SCALE_CLASS[vk] ? ` class="${LOGO_SCALE_CLASS[vk]}"` : '';
    return v.logo
      ? `<a href="${escAttr(v.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escAttr(v.name)}"><img${classAttr} src="${escAttr(ctx.assets)}logos_vendors/${escAttr(v.logo)}" alt="${escAttr(v.name)}" width="${v.w}" height="${v.h}" loading="lazy"></a>`
      : `<a href="${escAttr(v.url)}" target="_blank" rel="noopener noreferrer" class="logo-text">${esc(v.name)}</a>`;
  }).join('\n        ');

  const certFiles = ['cert_iso27001_ru.jpg', 'cert_iso9001_ru.jpg', 'cert_iso14001_ru.jpg', 'cert_iso45001_ru.jpg', 'cert_kzq02e079.jpg'];
  const certPreview = certFiles.map((f) => `<div class="thumb-card reveal u-cursor-default">
        <img src="${escAttr(ctx.assets)}certificates/thumbs/${escAttr(f.replace('.jpg', '.webp'))}" alt="" loading="lazy" width="220" height="293">
      </div>`).join('\n      ');

  // V27 (review round 3/4, major — round 4 confirmed the round-3 fix
  // never actually landed): the original's testimonial cards lead with
  // the client's logo next to the name/org, not a standalone caption
  // above it (docs/review_evidence/round4/crops/ORIG_home_testimonials.png).
  // The 4 logo assets were exported and sitting unused in
  // assets/logos_clients/testimonial_*.png (0 references anywhere in
  // dist/ per the round-4 grep) — wired up here as a `.testimonial-
  // header` row (logo + stacked name/org) ahead of the excerpt.
  const testimonials = p.testimonials.items.map((t) => {
    const logo = t.logo ? `<picture>
          <source srcset="${escAttr(ctx.assets)}logos_clients/${escAttr(t.logo.replace('.png', '.webp'))}" type="image/webp">
          <img class="testimonial-logo" src="${escAttr(ctx.assets)}logos_clients/${escAttr(t.logo)}" alt="" loading="lazy" width="40" height="40">
        </picture>` : '';
    return `<div class="testimonial-card reveal">
        <div class="testimonial-header">
          ${logo}
          <div>
            <div class="testimonial-name">${esc(t.name)}</div>
            <div class="testimonial-org">${esc(t.org)}</div>
          </div>
        </div>
        <p class="testimonial-excerpt">${esc(t.excerpt)}</p>
        <a class="testimonial-link" href="${escAttr(ctx.href('clients'))}">${esc(t.linkText)} →</a>
      </div>`;
  }).join('\n      ');

  const body = `${renderHeader(ctx)}
  <main id="main">
    <section class="hero">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container hero-inner">
        <!-- m4 (review round 1): the "ZERDE BUSINESS SOLUTIONS" kicker
             above the H1 was invented — it exists neither in the
             original hero nor in CONTENT_MAP's hero spec (H1 + subtext
             + CTA only). Removed rather than kept as an unsourced
             addition (BUILD_SPEC §9); p.hero.kicker stays in the
             content dictionaries as inert, unrendered data rather than
             being ripped out of the JSON schema wholesale, in case a
             kicker is wanted deliberately later. -->
        <h1>${esc(p.hero.titleParts[0])}<mark>${esc(p.hero.titleParts[1])}</mark>${esc(p.hero.titleParts[2])}</h1>
        <p class="hero-subtitle">${esc(p.hero.subtitle)}</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href="#request-modal" data-modal-target="request-modal">${esc(p.hero.cta)}</a>
        </div>
      </div>
      <div class="hero-scroll-cue" aria-hidden="true"></div>
    </section>

    <!-- R4-5 (review round 4, major): '.wave-transition--dip' cut an
         elliptical notch out of the white cap's top-center via a CSS
         mask — the live original has no such notch anywhere, just the
         same plain rounded-rectangle cap every other page uses
         (docs/review_evidence/round4/crops/ORIG_home_wavedivider.png
         vs. OURS_..., which shows the dark hero peeking through a bite
         taken out of the corner). Dropped the '--dip' modifier
         entirely — homepage now uses the exact same '.wave-transition'
         as every inner page, which was the actual original bug this
         modifier was trying (incorrectly) to fix in round 3.
         R4-17 (review round 4, minor): the "Мы в цифрах" label+heading
         used to render in their own plain white section here, with the
         stat cards immediately below in a SEPARATE dark section — a
         hard white/dark seam splitting one visual block in two. Both
         now live in the one dark section together. -->
    <div class="wave-transition is-white">
      <section class="section bg-dark section-dark-texture section--tight">
        <div class="container">
          ${renderSectionLabel(ctx, p.stats.sectionLabel, 'icon_about.gif')}
          <h2 class="reveal">${esc(p.stats.title)}</h2>
          <div class="stats-grid reveal-stagger u-mt-28">
            ${statsCards}
          </div>
        </div>
      </section>
    </div>

    <section class="section bg-white">
      <div class="container">
        <!-- R5-19 (review round 5): every other section on this page
             (О компании/Клиенты/Услуги/Партнёры/Сертификаты/Форма
             заявки) carries the small icon+label eyebrow above its H2
             — this one didn't, even though p.whyUs.sectionLabel
             ("Почему ZBS") was already sitting unused in the content
             dictionary. Wired in for rhythm consistency with the rest
             of the page. -->
        ${renderSectionLabel(ctx, p.whyUs.sectionLabel, 'icon_about.gif')}
        <div class="section-head reveal">
          <h2>${esc(p.whyUs.title)}</h2>
        </div>
        <ul class="check-list u-mw-820">
        ${whyItems}
        </ul>
      </div>
    </section>

    <section class="section bg-light">
      <div class="container">
        ${renderSectionLabel(ctx, p.trust.sectionLabel, 'icon_clients.gif')}
        <h2 class="reveal">${esc(p.trust.title)}</h2>
        <div class="trust-grid reveal-stagger u-mt-32">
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
        <!-- V33 (round 3, corrected per live fact-check): accent is the
             key noun "продукты", not "и услуги" too — twoToneParts()
             takes an explicit [before, accent, after] split rather
             than the generic "everything after the first space"
             heuristic, which would have wrongly colored "и услуги". -->
        <h2 class="reveal">${p.services.titleParts ? twoToneParts(p.services.titleParts) : esc(p.services.title)}</h2>
        <!-- V6 (review round 3): a 4-column grid holding exactly 5
             cards (our reduced 5-category scope vs. the original's
             11+) always leaves an orphan row with 3 empty slots — the
             original doesn't hit this since it has enough cards to
             fill full rows either way. 3 columns turns 5 into 3+2 (one
             gap instead of three, reads as intentional) and, as a
             side effect, gives each card ~35% more width, addressing
             the same finding's "cards read smaller than the
             original's" half. -->
        <div class="grid grid--3 services-grid reveal-stagger u-mt-40">
          ${serviceCards}
        </div>
      </div>
    </section>

    <section class="section bg-dark section-dark-texture">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container">
        ${renderSectionLabel(ctx, p.partners.sectionLabel, 'icon_partners.gif')}
        <h2 class="reveal">${esc(p.partners.title)}</h2>
        <p class="reveal u-mw-760 u-mt-16 u-color-dim-on-dark">${esc(p.partners.text)}</p>
        <div class="partners-strip reveal">
          ${partnerLogos}
        </div>
      </div>
    </section>

    <section class="section bg-light">
      <div class="container">
        ${renderSectionLabel(ctx, p.certificatesPreview.sectionLabel, 'icon_certificates.gif')}
        <div class="row-between-wrap">
          <h2 class="reveal">${twoToneHeading(p.certificatesPreview.title)}</h2>
          <a class="btn btn-primary" href="${escAttr(ctx.href('certificates'))}">${esc(p.certificatesPreview.linkText)}</a>
        </div>
        <div class="grid grid--5 reveal-stagger u-mt-32">
          ${certPreview}
        </div>
      </div>
    </section>

    <section class="section bg-white">
      <div class="container">
        ${renderSectionLabel(ctx, p.testimonials.sectionLabel, 'icon_clients.gif')}
        <div class="row-between-wrap">
          <h2 class="reveal">${p.testimonials.titleParts ? twoToneParts(p.testimonials.titleParts) : esc(p.testimonials.title)}</h2>
          <a class="btn btn-primary" href="${escAttr(ctx.href('clients'))}">${esc(p.testimonials.linkText)}</a>
        </div>
        <div class="testimonial-grid reveal-stagger u-mt-32">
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
  // M3 (review round 1): these used to be hardcoded Russian literals,
  // so the EN/KZ pages' structured data claimed a Russian address even
  // though correctly-translated strings already exist per language —
  // src/content/{lang}.json -> pages.contacts.offices (the same data
  // the Contacts page itself renders). Pull from there instead so
  // JSON-LD always matches the page's own language.
  const offices = ctx.dict.pages.contacts.offices;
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
    address: offices.map((o) => ({ '@type': 'PostalAddress', streetAddress: o.address, addressLocality: o.city, addressCountry: 'KZ' }))
  };
}

module.exports = { render, jsonLdOrganization };
