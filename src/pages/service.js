'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, renderSectionLabel, breadcrumbHero, chip, checkList, twoToneHeading, ICONS } = require('../templates/components');

// A-R6-3 (review round 6, blocker): vendor-modal `item.modal` strings are
// plain text split on blank lines into `<p>` tags — fine for running prose,
// but the live THALES modal genuinely has three 24px sub-headings (one
// two-tone, "Что это значит для бизнеса?") plus a real numbered `<ol>`,
// which the old renderer flattened into more prose paragraphs, losing the
// structure entirely. Two opt-in markers let a `modal` block ask for real
// markup without turning the whole field into raw HTML (which `esc()`
// would mangle): a block starting with `@H3@` becomes a heading — three
// pipe-separated parts (`before|accent|after`) render as a two-tone heading
// matching `twoToneParts()` elsewhere, anything else renders as a plain
// heading; a block starting with `@OL@` (each line already numbered
// "N. ...") becomes a real `<ol>`. Everything else keeps the existing plain
// `<p>` treatment, including the established em-dash bullet-line convention
// for simple lists (`.vendor-modal-body` is `white-space: pre-line`, see
// docs/improvements.md #20).
function renderModalBlock(para) {
  if (para.startsWith('@H3@')) {
    const parts = para.slice(4).split('|');
    if (parts.length === 3) {
      return `<h3 class="vendor-modal-heading">${esc(parts[0])}<span class="heading-accent">${esc(parts[1])}</span>${esc(parts[2])}</h3>`;
    }
    return `<h3 class="vendor-modal-heading">${esc(para.slice(4))}</h3>`;
  }
  if (para.startsWith('@OL@')) {
    const liItems = para.slice(4).split('\n').map((line) => line.replace(/^\d+\.\s*/, ''));
    return `<ol class="vendor-modal-list">${liItems.map((i) => `<li>${esc(i)}</li>`).join('')}</ol>`;
  }
  return `<p>${esc(para)}</p>`;
}

/** Generic renderer shared by information / servers / storage / backup pages. */
function render(ctx) {
  const p = ctx.dict.pages[ctx.pageKey];

  // V20 (review round 3, major): white/mono vendor logos (xFusion,
  // H3C) on the white `.hero-badge` circle rendered white-on-white.
  // H3C already has a `logoColor` asset (assets/logos_vendors/
  // h3c-color.svg) — preferred here when present. xFusion now has a
  // real compact mark (see badgeMark below) so it no longer needs the
  // dark-circle fallback; that fallback stays available for any future
  // mono vendor with neither a color variant nor a badge mark.
  //
  // R4-6 (review round 4, major): the round-3 badges used each
  // vendor's full wordmark logo squashed into a 32px-wide circle —
  // measured render height 4-6px for wide wordmarks (paloalto,
  // sentinelone, fortinet, thales, dell), unreadable. The live
  // original uses compact icon-only marks in these circles, not
  // wordmarks. Fix, in priority order per vendor:
  //  1. `badgeMark` — a real compact icon-mark asset (cropped from the
  //     vendor's own logo where one exists — paloalto/sentinelone/
  //     dnssense — or a pre-existing unused "-mark" asset that was
  //     sourced live but never wired up — hpe/xfusion/veeam/commvault,
  //     see docs/improvements.md). Rendered at its own intrinsic size.
  //  2. `badgeText` — vendors whose logo is a pure wordmark with no
  //     separable icon anywhere (fortinet, thales, dell) fall back to
  //     the same bold-text treatment already used for vendors with no
  //     logo asset at all, rather than shipping an illegibly squashed
  //     image.
  //  3. Otherwise unchanged: logoColor||logo, still fine for the
  //     short/blocky wordmarks that read okay at this size (huawei,
  //     h3c).
  //
  // R5-13 (review round 5, minor): netapp was assumed short/blocky
  // enough for case 3 above but its actual wordmark SVG is 1008x182
  // (AR 5.54, same ballpark as the wide wordmarks case 2 already
  // covers) — squeezed into this badge's ~32px content box it comes
  // out under 6px tall, same "unreadable blob" defect as the vendors
  // already moved to `badgeText`. Same fix, same reasoning: no
  // separable icon-only mark exists for NetApp, so it now falls back
  // to the bold-text treatment (vendors.json's `badgeText: true`)
  // instead of shipping the illegibly squashed wordmark image.
  const badges = p.hero.partnerBadges.map((vk) => {
    const v = ctx.vendors[vk];
    if (!v) return '';
    let inner;
    if (v.badgeMark) {
      inner = `<img src="${escAttr(ctx.assets)}logos_vendors/${escAttr(v.badgeMark)}" alt="${escAttr(v.name)}" width="${v.badgeW}" height="${v.badgeH}" loading="lazy">`;
    } else if (v.badgeText) {
      inner = `<span class="hero-badge-fallback-text">${esc(v.name)}</span>`;
    } else {
      const logoFile = v.logoColor || v.logo;
      inner = logoFile ? `<img src="${escAttr(ctx.assets)}logos_vendors/${escAttr(logoFile)}" alt="${escAttr(v.name)}" width="${v.w}" height="${v.h}" loading="lazy">` : `<span class="hero-badge-fallback-text">${esc(v.name)}</span>`;
    }
    const needsDarkBadge = !v.badgeMark && v.mono && !v.logoColor;
    const badgeClass = needsDarkBadge ? ' hero-badge--dark' : '';
    return `<div class="hero-badge${badgeClass}" title="${escAttr(v.name)}">${inner}</div>`;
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

  // R5-13 (review round 5, minor): DELL's own wordmark ("DELL
  // Technologies") is a noticeably lighter/thinner-set logotype than
  // its portfolio-box neighbors (Infortrend, HPE, Veeam, Commvault —
  // all bold, blocky marks) — at the same `object-fit: contain` scale
  // it reads visibly smaller even though the box math is identical.
  // Same manual optical-scale correction as R5-17 (HPE/mmg/almaty_dc)
  // — a class, never a `style=""` attribute (site CSP has no
  // `style-src unsafe-inline`, see components.js's header-logo note).
  const PORTFOLIO_LOGO_SCALE_CLASS = { dell: 'portfolio-logo--boost' };
  const portfolioCards = p.portfolio.items.map((item, idx) => {
    const v = ctx.vendors[item.vendor];
    const portfolioLogoFile = v && (v.logoColor || v.logo);
    const scaleClass = PORTFOLIO_LOGO_SCALE_CLASS[item.vendor] ? ` class="${PORTFOLIO_LOGO_SCALE_CLASS[item.vendor]}"` : '';
    const logoInner = portfolioLogoFile
      ? `<img${scaleClass} src="${escAttr(ctx.assets)}logos_vendors/${escAttr(portfolioLogoFile)}" alt="${escAttr(item.name)}" width="${v.w}" height="${v.h}" loading="lazy">`
      : `<span class="logo-text">${esc(item.name)}</span>`;
    const modalId = `vendor-modal-${ctx.pageKey}-${idx}`;
    // V16/V21 (review round 3): the original's "Подробнее" is a
    // full-width FILLED navy pill, not the thin-bordered ghost/outline
    // button we shipped (same ghost-button pattern found sitewide —
    // vacancies' "Узнать больше", certificates/clients "Посмотреть
    // все" — all switched to filled buttons in this pass).
    const trigger = item.modal
      ? `<button type="button" class="btn btn-primary btn-block" data-modal-target="${escAttr(modalId)}">${esc(p.portfolio.moreButton)}</button>`
      : '';
    // M1 (review round 1): the original's category pages (servers/
    // storage/backup) never show a caption under the portfolio-card
    // name — only /information does. We had invented captions
    // ("Серверное оборудование" etc.) for every card on every page;
    // caption is now optional per item so category pages can omit it
    // (see the content-dictionary fix in src/content/*.json).
    const caption = item.caption ? `<div class="portfolio-caption">${esc(item.caption)}</div>` : '';
    // V21 (review round 3, blocker for SentinelOne/Fortinet): the old
    // markup ran the logo and the name/caption text as one tight flex
    // column with a negative top margin on the caption — for vendors
    // with no logo file (text-fallback wordmark instead of an <img>)
    // that negative margin pulled the caption straight onto the name,
    // rendering them stacked on top of each other. The logo (or its
    // text fallback) now always sits in its own fixed-height boxed
    // area first, with a normal positive gap before the name/caption
    // stack — no more overlap regardless of whether there's a real
    // logo image or a text fallback.
    return `<div class="portfolio-card reveal">
        <div class="portfolio-logo-box">${logoInner}</div>
        <div>
          <div class="portfolio-name">${esc(item.name)}</div>
          ${caption}
        </div>
        ${trigger}
      </div>`;
  }).join('\n      ');

  const portfolioModals = p.portfolio.items.map((item, idx) => {
    if (!item.modal) return '';
    const v = ctx.vendors[item.vendor];
    const modalId = `vendor-modal-${ctx.pageKey}-${idx}`;
    const logoImg = v && v.logo ? `<img src="${escAttr(ctx.assets)}logos_vendors/${escAttr(v.logo)}" alt="${escAttr(item.name)}" width="${v.w}" height="${v.h}">` : '';
    const paragraphs = item.modal.split('\n\n').map(renderModalBlock).join('\n');
    return `<div class="dialog-overlay" id="${escAttr(modalId)}" role="dialog" aria-modal="true" aria-labelledby="${escAttr(modalId)}-title">
      <div class="dialog dialog--wide">
        <button class="dialog-close" type="button" data-modal-close aria-label="Close">${ICONS.close}</button>
        <div class="vendor-modal-header">
          ${logoImg}
          <h2 class="dialog-title dialog-title--sm" id="${escAttr(modalId)}-title">${esc(item.name)}</h2>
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
            <!-- UX-FIX (round 12, customer report #2): the badge row used
                 to be a sibling of .hero-grid, i.e. a full-container-width
                 strip UNDER the h1 (measured on /information at 2000px:
                 left=432, top=478, width=1136). On the live original the
                 circles are a compact cluster at the TOP OF THE RIGHT
                 COLUMN, above the intro paragraph and sharing its vertical
                 divider — /information at 2000px: circles left=1194
                 top=298, intro paragraph left=1194 top=435, divider x=1134
                 spanning top=298..538, i.e. one rule covering both. Moving
                 the markup inside .hero-lead (which already draws that
                 divider as its border-left) reproduces the grouping
                 structurally instead of re-positioning it by hand. -->
            <div class="hero-badges reveal">
            ${badges}
            </div>
            <p>${esc(p.hero.subtitle)}</p>
            ${leadExtra}
          </div>
        </div>
      </div>
    </section>

    <div class="wave-transition is-white">
      <section class="section bg-white">
        <div class="container">
          ${renderSectionLabel(ctx, p.solutions.sectionLabel, 'icon_services.gif')}
          <h2 class="reveal">${esc(p.solutions.title)}</h2>
          <div class="grid grid--2 reveal-stagger u-mt-36">
            ${solutionCards}
          </div>
        </div>
      </section>
    </div>

    <section class="section bg-light">
      <div class="container">
        ${renderSectionLabel(ctx, p.portfolio.sectionLabel, 'icon_partners.gif')}
        <h2 class="reveal">${twoToneHeading(p.portfolio.title)}</h2>
        <div class="portfolio-grid reveal-stagger u-mt-32">
          ${portfolioCards}
        </div>
      </div>
    </section>

    <section class="section bg-white">
      <div class="container">
        <div class="cta-inline reveal">
          <div class="hero-wave-layer hero-wave-layer--faint" aria-hidden="true"></div>
          <div class="stack-above-decor">
            <h2>${esc(p.cta.title)}</h2>
            <p>${esc(p.cta.text)}</p>
            <a class="btn btn-primary" href="#request-modal" data-modal-target="request-modal">${esc(p.cta.button)}</a>
          </div>
        </div>
      </div>
    </section>

    <section class="section bg-light">
      <div class="container">
        <h2 class="reveal u-mw-26ch">${esc(p.expertise.title)}</h2>
        <ul class="check-list u-mw-820 u-mt-28">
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
