'use strict';
const { esc, escAttr, textToParagraphs } = require('./util');

/* Inline SVG icons (no external requests, no icon fonts) */
const ICONS = {
  chevron: '<svg class="chev" viewBox="0 0 12 12" fill="none"><path d="M2.5 4.5L6 8l3.5-3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  arrow: '<svg viewBox="0 0 20 20" fill="none"><path d="M5 15L15 5M15 5H7M15 5V13" stroke="#122E56" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  check: '<svg viewBox="0 0 12 12" fill="none"><path d="M2.5 6.2L4.8 8.5L9.5 3.5" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  close: '<svg viewBox="0 0 20 20" fill="none"><path d="M5 5L15 15M15 5L5 15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  burger: '<svg viewBox="0 0 20 20" fill="none"><path d="M3 6H17M3 10H17M3 14H17" stroke="#122E56" stroke-width="1.6" stroke-linecap="round"/></svg>',
  chevLeft: '<svg viewBox="0 0 20 20" fill="none"><path d="M12.5 4L6.5 10L12.5 16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chevRight: '<svg viewBox="0 0 20 20" fill="none"><path d="M7.5 4L13.5 10L7.5 16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  // NOTE: every shape below carries its own explicit fill/stroke="currentColor"
  // (never relying on inheriting a blanket CSS `fill`) — a generic
  // `svg { fill: #fff }` rule previously cascaded onto Instagram's
  // stroke-only rect/circle (which had no fill of their own), silently
  // filling them solid white and turning the outline icon into a blob.
  // `currentColor` + setting CSS `color` on the wrapper is the fix.
  linkedin: '<svg viewBox="0 0 24 24" fill="none"><path fill="currentColor" d="M4.98 3.5C4.98 4.88 3.87 6 2.5 6S0 4.88 0 3.5 1.12 1 2.5 1 4.98 2.12 4.98 3.5zM.5 8.5h4V23h-4V8.5zM8.5 8.5h3.8v2h.05c.53-1 1.83-2.06 3.77-2.06 4.03 0 4.78 2.65 4.78 6.1V23h-4v-6.8c0-1.62-.03-3.7-2.26-3.7-2.26 0-2.6 1.77-2.6 3.6V23h-4V8.5z"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" fill="none"><rect x="2" y="2" width="20" height="20" rx="5" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="4.2" stroke="currentColor" stroke-width="1.6"/><circle cx="17.3" cy="6.7" r="1.1" fill="currentColor"/></svg>',
  facebook: '<svg viewBox="0 0 24 24" fill="none"><path fill="currentColor" d="M15 8.5h2.5V4.8h-2.7C11.8 4.8 10 6.6 10 9.4v2.1H7.5v3.7H10V23h3.8v-7.8h2.9l.5-3.7h-3.4V9.6c0-.8.4-1.1 1.2-1.1z"/></svg>'
};

function activePage(ctx, key) {
  return ctx.pageKey === key ? ' aria-current="page"' : '';
}

function renderSectionLabel(ctx, text, iconFile) {
  // These GIFs are purely decorative (section-label markers) and not
  // needed for first paint, so they're loaded via IntersectionObserver
  // (src set only once the label nears the viewport) rather than eagerly
  // — the biggest single lever for first-screen byte weight on a page
  // with 5-7 of these per view. <noscript> keeps them visible with JS off.
  const url = iconFile ? `${escAttr(ctx.assets)}icons/${escAttr(iconFile)}` : '';
  const icon = iconFile
    ? `<img class="lazy-gif" data-src="${url}" alt="" width="28" height="28"><noscript><img src="${url}" alt="" width="28" height="28"></noscript>`
    : '';
  return `<div class="section-label">${icon}<span>${esc(text)}</span></div>`;
}

function renderHeader(ctx) {
  const nav = ctx.dict.nav;
  const site = ctx.dict.site;
  const isRuHome = ctx.pageKey === 'home';

  const servicesItems = nav.services.items.map((item) => {
    const active = ctx.pageKey === item.key ? ' class="is-active"' : '';
    return `<a href="${escAttr(ctx.href(item.key))}"${active}>${esc(item.label)}</a>`;
  }).join('\n            ');

  const aboutItems = nav.about.items.map((item) => {
    const active = ctx.pageKey === item.key ? ' class="is-active"' : '';
    return `<a href="${escAttr(ctx.href(item.key))}"${active}>${esc(item.label)}</a>`;
  }).join('\n            ');

  const servicesActive = nav.services.items.some((i) => i.key === ctx.pageKey);
  const aboutActive = nav.about.items.some((i) => i.key === ctx.pageKey);

  const langLinks = ctx.langs.map((l) => {
    const isActive = l === ctx.lang ? ' is-active' : '';
    return `<a href="${escAttr(ctx.L(l, ctx.pageKey))}" class="${isActive.trim()}" hreflang="${escAttr(l)}"${l === ctx.lang ? ' aria-current="true"' : ''}>${l.toUpperCase()}</a>`;
  }).join('\n          ');

  const mobileLangLinks = ctx.langs.map((l) => {
    const isActive = l === ctx.lang ? ' is-active' : '';
    return `<a href="${escAttr(ctx.L(l, ctx.pageKey))}" class="${isActive.trim()}">${l.toUpperCase()}</a>`;
  }).join('\n            ');

  return `<header class="site-header">
    <div class="header-pill">
      <a class="header-logo" href="${escAttr(ctx.href('home'))}" aria-label="${escAttr(ctx.dict.site.name)}">
        <img src="${escAttr(ctx.assets)}brand/zerde_logo_color.svg" alt="${escAttr(ctx.dict.site.name)}" width="120" height="30">
      </a>
      <nav class="header-nav" aria-label="Primary">
        <ul class="nav-list-inline">
          <li class="nav-item"><a class="nav-link"${isRuHome ? ' aria-current="page"' : ''} href="${escAttr(ctx.href('home'))}">${esc(nav.home)}</a></li>
          <li class="nav-item" data-dropdown>
            <a class="nav-link" href="${escAttr(ctx.href('information'))}" aria-expanded="false" aria-haspopup="true"${servicesActive ? ' aria-current="page"' : ''}>${esc(nav.services.label)} ${ICONS.chevron}</a>
            <div class="nav-dropdown" role="menu">
              ${servicesItems}
            </div>
          </li>
          <li class="nav-item" data-dropdown>
            <a class="nav-link" href="${escAttr(ctx.href('about'))}" aria-expanded="false" aria-haspopup="true"${aboutActive ? ' aria-current="page"' : ''}>${esc(nav.about.label)} ${ICONS.chevron}</a>
            <div class="nav-dropdown" role="menu">
              ${aboutItems}
            </div>
          </li>
          <li class="nav-item"><a class="nav-link"${activePage(ctx, 'contacts')} href="${escAttr(ctx.href('contacts'))}">${esc(nav.contacts)}</a></li>
        </ul>
      </nav>
      <a class="header-phone" href="${escAttr(site.phoneHref)}" aria-label="${escAttr(site.phone)}">
        <img src="${escAttr(ctx.assets)}icons/icon_phone_call.gif" alt="" width="26" height="26">
        <span class="phone-text" aria-hidden="true">${esc(site.phone)}</span>
      </a>
      <div class="lang-switch" aria-label="Language">
          ${langLinks}
      </div>
      <a class="header-cta" href="#request-modal" data-modal-target="request-modal">${esc(nav.ctaButton)}</a>
      <button class="header-burger" type="button" aria-expanded="false" aria-controls="mobile-menu" aria-label="Menu">${ICONS.burger}</button>
    </div>
  </header>
  <div class="header-spacer" aria-hidden="true"></div>

  <div class="mobile-menu" id="mobile-menu">
    <div class="mobile-menu-top">
      <a class="header-logo" href="${escAttr(ctx.href('home'))}">
        <img src="${escAttr(ctx.assets)}brand/zerde_logo_white.svg" alt="${escAttr(ctx.dict.site.name)}" width="120" height="30" loading="lazy">
      </a>
      <button class="mobile-menu-close" type="button" aria-label="Close menu">${ICONS.close}</button>
    </div>
    <nav class="mobile-nav" aria-label="Mobile">
      <a href="${escAttr(ctx.href('home'))}">${esc(nav.home)}</a>
      <button class="mobile-group-label mobile-group-toggle btn-reset-block" type="button" aria-expanded="false">${esc(nav.services.label)}</button>
      <div class="mobile-sub">
        ${nav.services.items.map((i) => `<a href="${escAttr(ctx.href(i.key))}">${esc(i.label)}</a>`).join('\n        ')}
      </div>
      <button class="mobile-group-label mobile-group-toggle btn-reset-block" type="button" aria-expanded="false">${esc(nav.about.label)}</button>
      <div class="mobile-sub">
        ${nav.about.items.map((i) => `<a href="${escAttr(ctx.href(i.key))}">${esc(i.label)}</a>`).join('\n        ')}
      </div>
      <a href="${escAttr(ctx.href('contacts'))}">${esc(nav.contacts)}</a>
    </nav>
    <div class="mobile-menu-bottom">
      <a class="header-phone u-color-white" href="${escAttr(site.phoneHref)}">
        <img src="${escAttr(ctx.assets)}icons/icon_phone_call.gif" alt="" width="26" height="26"> ${esc(site.phone)}
      </a>
      <div class="mobile-lang">
            ${mobileLangLinks}
      </div>
      <a class="mobile-cta" href="#request-modal" data-modal-target="request-modal">${esc(nav.ctaButton)}</a>
    </div>
  </div>`;
}

function renderFooter(ctx) {
  const f = ctx.dict.footer;
  const site = ctx.dict.site;
  const socialIcon = { LinkedIn: ICONS.linkedin, Instagram: ICONS.instagram, Facebook: ICONS.facebook };

  const menuLinks = f.menu.map((m) => `<a href="${escAttr(ctx.dir === '/' && m.href === '' ? ctx.href('home') : (m.href ? resolveFooterHref(ctx, m.href) : ctx.href('home')))}">${esc(m.label)}</a>`).join('\n        ');

  const serviceLinks = ctx.dict.nav.services.items.map((i) => `<a href="${escAttr(ctx.href(i.key))}">${esc(i.label)}</a>`).join('\n        ');

  const addresses = f.addresses.map((a) => `<div class="footer-address"><strong>${esc(a.city)}</strong>${esc(a.text)}</div>`).join('\n        ');

  const social = f.social.map((s) => `<a href="${escAttr(s.href)}" target="_blank" rel="noopener noreferrer" aria-label="${escAttr(s.name)}">${socialIcon[s.name] || ''}</a>`).join('\n        ');

  return `<footer class="site-footer section-dark-texture">
    <div class="container footer-grid">
      <div class="footer-brand">
        <img src="${escAttr(ctx.assets)}brand/zerde_logo_white.svg" alt="${escAttr(site.name)}" width="140" height="32" loading="lazy">
        <p class="footer-tagline">${esc(f.tagline)}</p>
        <div class="footer-social">
        ${social}
        </div>
      </div>
      <div>
        <div class="footer-col-title">${esc(f.servicesTitle)}</div>
        <div class="footer-links">
        ${serviceLinks}
        </div>
      </div>
      <div>
        <div class="footer-col-title">${esc(f.menuTitle)}</div>
        <div class="footer-links">
        ${menuLinks}
        </div>
      </div>
      <div>
        <div class="footer-col-title">${esc(f.contactsTitle)}</div>
        <div class="footer-contacts">
          <a href="${escAttr(site.phoneHref)}">${esc(site.phone)}</a>
          <a href="mailto:${escAttr(site.email)}">${esc(site.email)}</a>
        ${addresses}
        </div>
      </div>
    </div>
    <div class="container footer-bottom">
      <a href="${escAttr(ctx.href('policy'))}">${esc(f.policyLinkText)}</a>
      <span>${esc(f.copyright)}</span>
    </div>
  </footer>`;
}

function resolveFooterHref(ctx, slug) {
  // footer.menu hrefs in content dicts are plain slugs like "certificates/" —
  // map them back to a pageKey via reverse lookup against nav data.
  const clean = slug.replace(/\/$/, '');
  const map = {
    '': 'home', 'information': 'information', 'certificates': 'certificates',
    'about': 'about', 'clients': 'clients', 'contacts': 'contacts', 'vacancies': 'vacancies'
  };
  return ctx.href(map[clean] || 'home');
}

function renderRequestModal(ctx, idSuffix) {
  const m = ctx.dict.modal;
  const id = idSuffix ? `request-modal-${idSuffix}` : 'request-modal';
  return `<div class="dialog-overlay" id="${escAttr(id)}" role="dialog" aria-modal="true" aria-labelledby="${escAttr(id)}-title">
    <div class="dialog">
      <button class="dialog-close" type="button" data-modal-close aria-label="Close">${ICONS.close}</button>
      <h2 class="dialog-title" id="${escAttr(id)}-title">${esc(m.title)}</h2>
      <p class="dialog-subtitle">${esc(m.subtitle)}</p>
      <form class="request-form" data-request-form novalidate>
        <div class="field">
          <label for="${escAttr(id)}-name">${esc(m.nameLabel)}</label>
          <input type="text" id="${escAttr(id)}-name" name="name" data-field="name" data-error-required="${escAttr(m.errorRequired)}" autocomplete="name">
          <div class="field-error" data-error-for="name"></div>
        </div>
        <div class="field">
          <label for="${escAttr(id)}-phone">${esc(m.phonePlaceholder)}</label>
          <input type="tel" id="${escAttr(id)}-phone" name="phone" data-field="phone" data-phone-mask data-error-phone="${escAttr(m.errorPhone)}" autocomplete="tel" inputmode="tel">
          <div class="field-error" data-error-for="phone"></div>
        </div>
        <div class="consent-row">
          <input type="checkbox" id="${escAttr(id)}-consent" name="consent" data-field="consent" data-error-consent="${escAttr(m.errorConsent)}">
          <label for="${escAttr(id)}-consent">${esc(m.consentPrefix)} <a href="${escAttr(ctx.href('policy'))}">${esc(m.consentLinkText)}</a></label>
        </div>
        <div class="field-error" data-error-for="consent"></div>
        <button type="submit" class="btn btn-yellow btn-block">${esc(m.submitButton)}</button>
      </form>
      <div class="form-success" data-form-success>
        <svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="1.6"/><path d="M7.5 12.5l3 3 6-6.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <h3>${esc(m.successTitle)}</h3>
        <p>${esc(m.successText)}</p>
      </div>
    </div>
  </div>`;
}

function renderInlineRequestForm(ctx, idSuffix) {
  const m = ctx.dict.modal;
  const id = `inline-form-${idSuffix}`;
  return `<form class="request-form" data-request-form novalidate>
      <div class="field">
        <label for="${escAttr(id)}-name" class="visually-hidden">${esc(m.nameLabel)}</label>
        <input type="text" id="${escAttr(id)}-name" placeholder="${escAttr(m.nameLabel)}" name="name" data-field="name" data-error-required="${escAttr(m.errorRequired)}" autocomplete="name">
        <div class="field-error" data-error-for="name"></div>
      </div>
      <div class="field">
        <label for="${escAttr(id)}-phone" class="visually-hidden">${esc(m.phonePlaceholder)}</label>
        <input type="tel" id="${escAttr(id)}-phone" placeholder="${escAttr(m.phonePlaceholder)}" name="phone" data-field="phone" data-phone-mask data-error-phone="${escAttr(m.errorPhone)}" autocomplete="tel" inputmode="tel">
        <div class="field-error" data-error-for="phone"></div>
      </div>
      <button type="submit" class="btn btn-yellow btn-block">${esc(m.submitButton)}</button>
      <div class="consent-row">
        <input type="checkbox" id="${escAttr(id)}-consent" name="consent" data-field="consent" data-error-consent="${escAttr(m.errorConsent)}">
        <label for="${escAttr(id)}-consent">${esc(m.consentPrefix)} <a href="${escAttr(ctx.href('policy'))}">${esc(m.consentLinkText)}</a></label>
      </div>
      <div class="field-error" data-error-for="consent"></div>
    </form>
    <div class="form-success" data-form-success>
      <svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="1.6"/><path d="M7.5 12.5l3 3 6-6.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <h3>${esc(m.successTitle)}</h3>
      <p>${esc(m.successText)}</p>
    </div>`;
}

// m10 (review round 1): the original's CTA-with-form panel carries a
// decorative 3D illustration in its top-right corner; ours had none.
// We don't have the original's exact "papers/brochure" asset (§4/§9:
// use only the shipped design_assets patterns, never invent new art),
// so this reuses pattern_spiral — the one card pattern that otherwise
// only appears once (storage) — as the closest available "3D
// illustration in a blue accent panel" per STYLE_REFERENCE's
// card-pattern role. Same lazy-load + <noscript> treatment as every
// other decorative pattern on the site. Shared helper so both
// renderCtaFormBlock (the common bottom-of-page panel) and the
// Contacts page's own inline .cta-panel (which renders its own form
// heading instead of the shared one) get the same decoration.
function ctaPanelPattern(ctx) {
  const pngUrl = `${ctx.assets}patterns/pattern_spiral.png`;
  const webpUrl = `${ctx.assets}patterns/pattern_spiral.webp`;
  return `<picture>
          <source data-srcset="${escAttr(webpUrl)}" type="image/webp">
          <img class="cta-panel-pattern lazy-img" data-src="${escAttr(pngUrl)}" alt="" width="220" height="220">
        </picture>
        <noscript><img class="cta-panel-pattern" src="${escAttr(pngUrl)}" alt="" width="220" height="220"></noscript>`;
}

function renderCtaFormBlock(ctx) {
  const c = ctx.dict.ctaBlock;
  return `<section class="section bg-dark section-dark-texture">
    <div class="hero-wave-layer" aria-hidden="true"></div>
    <div class="container reveal">
      ${renderSectionLabel(ctx, c.sectionLabel, 'icon_form.gif')}
      <div class="cta-panel">
        ${ctaPanelPattern(ctx)}
        <div class="cta-panel-grid">
          <h2>${esc(c.title)}</h2>
          <div>${renderInlineRequestForm(ctx, 'main')}</div>
        </div>
      </div>
    </div>
  </section>`;
}

function chip(ctx, vendorKey, label) {
  const v = ctx.vendors[vendorKey];
  if (!v) return `<span class="chip chip--text">${esc(label || vendorKey)}</span>`;
  const useLogo = v.logo;
  // m2 (review round 1): every vendor logo <img> in the CONTENT_MAP
  // asset list has a real intrinsic size on file (src/content/
  // vendors.json's w/h, read off the actual shipped asset) — width/
  // height attributes let the browser compute an aspect-ratio and
  // reserve the correct box before the image loads, even though the
  // CSS only fixes one axis (`.chip img{height:14px;width:auto}`) and
  // every vendor's logo has a different aspect ratio.
  const inner = useLogo
    ? `<img src="${escAttr(ctx.assets)}logos_vendors/${escAttr(v.logo)}" alt="${escAttr(v.name)}" width="${v.w}" height="${v.h}" loading="lazy">`
    : `<span>${esc(v.name)}</span>`;
  const monoClass = v.mono && useLogo ? ' chip--mono-dark' : (!useLogo ? ' chip--text' : '');
  return `<a class="chip${monoClass}" href="${escAttr(v.url)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
}

function breadcrumbHero(ctx, opts) {
  const crumbs = opts.breadcrumb || [];
  const home = ctx.dict.breadcrumb.home;
  const parts = crumbs.map((c, i) => {
    const isLast = i === crumbs.length - 1;
    if (isLast) return `<span class="current">${esc(c)}</span>`;
    const href = i === 0 ? ctx.href('home') : '#';
    return `<a href="${escAttr(href)}">${esc(c)}</a><span class="sep">/</span>`;
  }).join(' ');
  return `<div class="hero-breadcrumb">${parts}</div>`;
}

function checkList(items) {
  return `<ul class="check-list">
    ${items.map((i) => `<li><span class="check-icon">${ICONS.check}</span><span>${esc(i)}</span></li>`).join('\n        ')}
  </ul>`;
}

module.exports = {
  ICONS,
  renderSectionLabel,
  renderHeader,
  renderFooter,
  renderRequestModal,
  renderInlineRequestForm,
  renderCtaFormBlock,
  ctaPanelPattern,
  chip,
  breadcrumbHero,
  checkList,
  textToParagraphs
};
