'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, renderLightPageHead, ICONS } = require('../templates/components');
const { breadcrumbJsonLd } = require('./service');

// V8/V9/V12/V24 + the light-hero finding (review round 3): the
// Contacts page had drifted the furthest from the original of any page
// — a dark hero the live page doesn't have, hours in low-contrast gray
// on that dark panel (V24), a self-invented 4-white-card layout instead
// of the original's plain labelled text (V9), a duplicated/wrong CTA
// heading instead of the shared one (V8), and only a bare "+7" phone
// placeholder in the form (V12, fixed via the shared
// modal.phonePlaceholder content field, not here). Rebuilt to match
// docs/review_evidence/round3/crops/contacts_orig_b00_... byte for
// byte: light page-head, "Адрес:"/"Номер телефона:"/"Почта:" labels
// (no icons — see the V10 note below), addresses as one line per city
// ("Алматы, <address>"), hours directly underneath in accent blue,
// social icons, then the one shared CTA-with-form block (no
// page-specific reimplementation of it any more).
// V10 correction: the asset-export agent's live-site check found the
// pin icon is used in the FOOTER address block only — the /contacts
// page's own content block has no field icons at all on the live
// site. Icons intentionally NOT added here; see renderFooter() in
// components.js for the pin icon on the footer addresses instead.
function render(ctx) {
  const p = ctx.dict.pages.contacts;
  const site = ctx.dict.site;
  const social = ctx.dict.footer.social;
  const socialIcon = { LinkedIn: ICONS.linkedin, Instagram: ICONS.instagram, Facebook: ICONS.facebook };

  const addressLines = p.offices.map((o) => `<div>${esc(o.city)}, ${esc(o.address)}</div>`).join('\n          ');
  const hoursLines = p.hero.hours.map((h) => `<div>${esc(h)}</div>`).join('\n          ');
  const socialLinks = social.map((s) => `<a href="${escAttr(s.href)}" target="_blank" rel="noopener noreferrer" aria-label="${escAttr(s.name)}">${socialIcon[s.name] || ''}</a>`).join('\n          ');

  const body = `${renderHeader(ctx)}
  <main id="main">
    ${renderLightPageHead(ctx, p.hero)}

    <section class="section bg-white section--tight contacts-info-section">
      <div class="container">
        <div class="contact-info reveal">
          <div class="contact-info-grid">
            <div class="contact-info-field">
              <div class="contact-field-label">${esc(p.addressLabel)}</div>
              <div class="contact-info-addresses">${addressLines}</div>
              <div class="contact-hours">${hoursLines}</div>
            </div>
            <div class="contact-info-field">
              <div class="contact-field-label">${esc(p.phoneLabel)}</div>
              <a class="contact-info-value" href="${escAttr(site.phoneHref)}">${esc(site.phone)}</a>
            </div>
            <div class="contact-info-field">
              <div class="contact-field-label">${esc(p.emailLabel)}</div>
              <a class="contact-info-value" href="mailto:${escAttr(site.email)}">${esc(site.email)}</a>
            </div>
          </div>
          <div class="contact-social">
          ${socialLinks}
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
