'use strict';
const { esc, escAttr, textToParagraphs } = require('./util');

/* Inline SVG icons (no external requests, no icon fonts) */
const ICONS = {
  chevron: '<svg class="chev" viewBox="0 0 12 12" fill="none"><path d="M2.5 4.5L6 8l3.5-3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  arrow: '<svg viewBox="0 0 20 20" fill="none"><path d="M5 15L15 5M15 5H7M15 5V13" stroke="#122E56" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  check: '<svg viewBox="0 0 12 12" fill="none"><path d="M2.5 6.2L4.8 8.5L9.5 3.5" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  close: '<svg viewBox="0 0 20 20" fill="none"><path d="M5 5L15 15M15 5L5 15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  // V11 (review round 3): stroke was hardcoded navy for a navy-on-white
  // pill button — matches the original's white-on-navy burger only if
  // the *button* is also recolored (see .header-burger in
  // 03-header.css); `currentColor` here lets that CSS control it.
  burger: '<svg viewBox="0 0 20 20" fill="none"><path d="M3 6H17M3 10H17M3 14H17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  chevLeft: '<svg viewBox="0 0 20 20" fill="none"><path d="M12.5 4L6.5 10L12.5 16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chevRight: '<svg viewBox="0 0 20 20" fill="none"><path d="M7.5 4L13.5 10L7.5 16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  // V10 (review round 3): footer address pin icon — sourced 1:1 live
  // (sanctioned, ORCHESTRATION/A4 — see docs/improvements.md), NOT
  // hand-drawn: the asset-export agent confirmed this exact icon is
  // what the original uses next to its footer address lines (and that
  // the /contacts page's own content block has no field icons at all
  // on the live site — see the note in contacts.js, nothing added
  // there). Original path data from assets/icons/icon_pin.svg,
  // hardcoded fill swapped for currentColor so CSS controls its color
  // like every other icon here.
  pin: '<svg viewBox="0 0 10 12" fill="none"><path fill-rule="evenodd" clip-rule="evenodd" d="M4.72106 11.9126C4.73937 11.923 4.75375 11.931 4.76394 11.9366L4.78087 11.9458C4.91594 12.0183 5.08349 12.0177 5.21869 11.946L5.23606 11.9366C5.24625 11.931 5.26063 11.923 5.27894 11.9126C5.31555 11.8918 5.36786 11.8616 5.43364 11.822C5.56513 11.7428 5.75076 11.6261 5.97249 11.4729C6.41521 11.1671 7.00591 10.7133 7.59791 10.1206C8.77617 8.94098 10 7.16861 10 4.88924C10 2.18899 7.76142 0 5 0C2.23858 0 0 2.18899 0 4.88924C0 7.16861 1.22383 8.94098 2.40209 10.1206C2.99409 10.7133 3.58479 11.1671 4.02751 11.4729C4.24924 11.6261 4.43487 11.7428 4.56636 11.822C4.63214 11.8616 4.68445 11.8918 4.72106 11.9126ZM5 6.66714C6.00415 6.66714 6.81818 5.87115 6.81818 4.88924C6.81818 3.90733 6.00415 3.11133 5 3.11133C3.99585 3.11133 3.18182 3.90733 3.18182 4.88924C3.18182 5.87115 3.99585 6.66714 5 6.66714Z" fill="currentColor"/></svg>',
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
  // These GIFs are purely decorative (section-label markers), always
  // below the first screen (see BLOCKER-IMG2 note below) — native
  // `loading="lazy"` defers the fetch the same way the old custom
  // IntersectionObserver loader did, but the browser handles it itself
  // instead of requiring `data-src` + JS to ever run first.
  //
  // BLOCKER-IMG2 (round 9): this used to ship as `<img class="lazy-gif"
  // data-src="...">` (NO `src` at all) plus a separate `<noscript><img
  // src="..."></noscript>` fallback, populated only by
  // `initLazyMedia()` (src/js/main.js, removed this round). Any
  // pathway where that script didn't run — JS disabled, blocked, or
  // erroring before it reached this call — left the primary `<img>`
  // permanently broken (no src to decode, browser renders its "missing
  // image" box). The `<noscript>` sibling was meant to cover exactly
  // that case but turned out not to: verified directly (Playwright,
  // file://, javaScriptEnabled:false, see
  // docs/review_evidence/builder_r9/before/) that its `<img>` DOES get
  // parsed as real DOM and DOES finish loading (`naturalWidth` > 0),
  // but renders at a 0x0 box — the two `<img>`s are siblings inside a
  // `display:flex` parent (`.section-label`), and the flex algorithm's
  // default `flex-shrink` divides the row's width between both
  // children; the broken stub (rendered at the UA's default
  // broken-image intrinsic size) ate the available space and squeezed
  // its sibling to 0. So the two mechanisms didn't just duplicate
  // effort, they visually fought each other: broken icon shown, real
  // fallback invisible. A single native-loading `<img src>` — no
  // sibling to collide with — can't reproduce that class of bug at
  // all. See docs/review_evidence/builder_r9/ for the full evidence
  // trail and ROOT_CAUSE.md (round 8) for why CSP was never the cause.
  const url = iconFile ? `${escAttr(ctx.assets)}icons/${escAttr(iconFile)}` : '';
  const icon = iconFile
    ? `<img src="${url}" alt="" width="28" height="28" loading="lazy" decoding="async">`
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
        <!-- R5-21 (review round 5): below 480px (the same threshold the
             header already uses to drop the phone-number text, see
             improvements.md) the full lockup's "BUSINESS SOLUTIONS"
             subtitle shrinks to ~4px and turns into illegible fuzz —
             the live original simply doesn't show a subtitle at that
             width at all. zerde_logo_color_wordmark.svg is the same
             source file with only the 17 subtitle paths removed (the
             "ZERDE" wordmark + diamond mark paths are untouched, same
             viewBox/position), so swapping to it is a straight crop,
             not a redraw. -->
        <picture>
          <source media="(max-width: 480px)" srcset="${escAttr(ctx.assets)}brand/zerde_logo_color_wordmark.svg">
          <img src="${escAttr(ctx.assets)}brand/zerde_logo_color.svg" alt="${escAttr(ctx.dict.site.name)}" width="120" height="30">
        </picture>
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

  // V10: pin icon next to each footer address (see the ICONS.pin
  // comment above for provenance).
  const addresses = f.addresses.map((a) => `<div class="footer-address"><span class="footer-address-icon">${ICONS.pin}</span><span><strong>${esc(a.city)}</strong>${esc(a.text)}</span></div>`).join('\n        ');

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
        <div class="footer-col-title">${esc(f.menuTitle)}</div>
        <div class="footer-links footer-links--menu">
        ${menuLinks}
        </div>
      </div>
      <div>
        <div class="footer-col-title">${esc(f.servicesTitle)}</div>
        <div class="footer-links">
        ${serviceLinks}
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

// m10 (review round 1) / V19 (review round 3): the original's
// CTA-with-form panel carries a decorative "Коммерческое предложение"
// open-brochure 3D illustration in its top-right corner; ours reused
// pattern_spiral as a stand-in because the real asset wasn't available
// yet. Now sourced 1:1 from the live original (sanctioned per
// ORCHESTRATION/A4 — see docs/improvements.md for provenance) —
// assets/patterns/cta_brochure.png, natural size 815x636. Shared
// helper so both renderCtaFormBlock (the common bottom-of-page panel,
// now used sitewide including the homepage — V19) and the Contacts
// page's own inline panel get the same decoration.
//
// BLOCKER-IMG2 (round 9): native `<picture><source srcset>...<img
// src loading="lazy">` replaces the old `data-srcset`/`data-src` +
// `<noscript>` pair that only worked once `initLazyMedia()` (src/js/
// main.js, removed this round) had run — see the long note on
// renderSectionLabel() above for the concrete failure mode (verified
// with Playwright, javaScriptEnabled:false: the noscript fallback DID
// load but rendered at 0x0, squeezed out by its broken sibling in the
// shared flex row). This block is below the fold on every page it
// appears on (bottom-of-page CTA panel, or mid-page on /contacts/), so
// `loading="lazy"` is correct here, same as the original intent.
function ctaPanelPattern(ctx) {
  const pngUrl = `${ctx.assets}patterns/cta_brochure.png`;
  const webpUrl = `${ctx.assets}patterns/cta_brochure.webp`;
  return `<picture>
          <source srcset="${escAttr(webpUrl)}" type="image/webp">
          <img class="cta-panel-pattern" src="${escAttr(pngUrl)}" alt="" width="815" height="636" loading="lazy" decoding="async">
        </picture>`;
}

// R4-3 (review round 4, major): five separate drifts from the live
// original in this one block, all fixed here together
// (docs/review_evidence/round4/crops/ORIG_home_cta.png vs.
// OURS_home_cta.png):
//  1. Title was all-white — the original colors "коммерческое" (and
//     each language's equivalent word) yellow, same twoToneParts
//     pattern used elsewhere (V33) — see ctaBlock.titleParts.
//  2. `.cta-panel h2`'s `max-width:18ch` was too narrow (wrapped the
//     RU title into 5 short lines with ~3/4 of the panel empty) —
//     widened in 05-components.css so it wraps the same 3 lines as
//     the original.
//  3. The "ФОРМА ЗАЯВКИ" section-label used to sit OUTSIDE
//     `.cta-panel`, floating on the dark texture behind it — the
//     original has it inside the panel, top-left. Moved inside
//     `.cta-panel-grid` here (the `.cta-panel .section-label` dark-on-
//     blue color rule already existed in 02-base.css but had nothing
//     to target until now).
//  4. The brochure illustration was clipped by `.cta-panel`'s
//     `overflow:hidden` (needed to round the gradient's own corners,
//     but also ate the part of the brochure meant to poke out above
//     the top edge) — see the overflow fix in 05-components.css.
//  5. The whole section sat on the dark wave-texture background; the
//     original places this panel on a plain WHITE section on every
//     page. Section classes changed from `bg-dark section-dark-
//     texture` to `bg-white`, and the section's own decorative
//     `.hero-wave-layer` (a second, separate texture from the
//     brochure pattern) is dropped along with it.
function renderCtaFormBlock(ctx, idAttr) {
  const c = ctx.dict.ctaBlock;
  const id = idAttr ? ` id="${escAttr(idAttr)}"` : '';
  const title = c.titleParts ? twoToneParts(c.titleParts) : esc(c.title);
  return `<section class="section bg-white"${id}>
    <div class="container reveal">
      <div class="cta-panel">
        ${ctaPanelPattern(ctx)}
        <div class="cta-panel-grid">
          ${renderSectionLabel(ctx, c.sectionLabel, 'icon_form.gif')}
          <h2>${title}</h2>
          <div>${renderInlineRequestForm(ctx, 'main')}</div>
        </div>
      </div>
    </div>
  </section>`;
}

// V7 (review round 4, major — round 3's V7 fix went the wrong
// direction): the live original's vendor chips are ALL one type —
// plain light-gray text pills, no vendor logos at all
// (docs/review_evidence/round4/crops/ORIG_home_services.png). Round 3
// had chips render each vendor's logo when one existed, which produced
// three visibly different chip styles in the same card (white
// logo-chip / dark mono-logo-chip / plain text-chip) — the opposite of
// "unify". Simplified to always render the vendor's name as plain
// text; `.chip`'s single style (05-components.css) now covers every
// case, light/mono/text modifier classes removed as dead code.
function chip(ctx, vendorKey, label) {
  const v = ctx.vendors[vendorKey];
  const text = v ? v.name : (label || vendorKey);
  if (!v) return `<span class="chip">${esc(text)}</span>`;
  return `<a class="chip" href="${escAttr(v.url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
}

// V29 (review round 3, major): /clients and /certificates (and, per a
// direct look at docs/review_evidence/round3/crops/contacts_orig_*,
// /contacts too) render their page-head as a plain LIGHT section —
// breadcrumb + H1 directly on the white page background, no dark
// navy panel, no wave texture — unlike every other inner page, which
// uses the dark `.hero`/`.hero--inner`. The template only had the dark
// variant; this is the light one, reusing `breadcrumbHero()`'s crumb
// markup but under `.section-page-head`, which recolors it for a
// light background instead of relying on `.hero-breadcrumb`'s
// dark-context colors.
function renderLightPageHead(ctx, opts) {
  const title = opts.titleParts ? twoToneParts(opts.titleParts) : esc(opts.title);
  return `<section class="section-page-head${opts.variant ? ' section-page-head--' + opts.variant : ''}">
      <div class="container${opts.intro ? ' section-page-head-grid' : ''}">
        <div>
          ${breadcrumbHero(ctx, opts)}
          <h1>${title}</h1>
        </div>
        ${opts.intro ? `<p class="section-page-head-intro">${esc(opts.intro)}</p>` : ''}
      </div>
    </section>`;
}

function breadcrumbHero(ctx, opts) {
  const crumbs = opts.breadcrumb || [];
  const home = ctx.dict.breadcrumb.home;
  const parts = crumbs.map((c, i) => {
    const isLast = i === crumbs.length - 1;
    // V30 (review round 3, major): the last crumb (current page) had no
    // aria-current — flagged specifically on /policy but this is the
    // one shared breadcrumb renderer every inner page uses, so it was
    // missing everywhere, not just there.
    if (isLast) return `<span class="current" aria-current="page">${esc(c)}</span>`;
    const href = i === 0 ? ctx.href('home') : '#';
    return `<a href="${escAttr(href)}">${esc(c)}</a><span class="sep">/</span>`;
  }).join(' ');
  return `<div class="hero-breadcrumb">${parts}</div>`;
}

// V33 (review round 3, minor): the original renders a handful of section
// headings ("Наш портфель", "Наши сертификаты") with the first word in
// the normal heading color and the rest in the blue accent — confirmed
// directly (docs/review_evidence/round3/crops/information_orig_b01_...).
// Splits on the first space; the first word keeps the ambient heading
// color (no wrapper needed), the remainder gets the accent span. Only
// applied at specific call sites that were actually confirmed against
// the live original — not blanket-applied to every h2, since most
// headings on the site are single-color by design.
function twoToneHeading(text) {
  const idx = text.indexOf(' ');
  if (idx === -1) return esc(text);
  return `${esc(text.slice(0, idx))} <span class="heading-accent">${esc(text.slice(idx + 1))}</span>`;
}

// Same idea as twoToneHeading(), but for headings where the accent
// word isn't simply "everything after the first space" (round-3 live
// fact-check: e.g. "Наши ПРОДУКТЫ и услуги" highlights only the key
// noun, not "и услуги" too) — content dictionaries supply the exact
// [before, accent, after] split as `*Parts` arrays (same pattern as
// the homepage hero's titleParts / About's h1Parts).
function twoToneParts(parts) {
  return `${esc(parts[0])}<span class="heading-accent">${esc(parts[1])}</span>${esc(parts[2] || '')}`;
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
  renderLightPageHead,
  checkList,
  twoToneHeading,
  twoToneParts,
  textToParagraphs
};
