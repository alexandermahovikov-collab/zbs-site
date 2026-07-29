'use strict';
const { esc } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, breadcrumbHero } = require('../templates/components');
const { breadcrumbJsonLd } = require('./service');

// R5-29 (review round 5, minor): two live-original typographic details
// that plain-text `esc(para)` can't carry on its own — (a) the three
// "https://www.zbs.kz/" self-references (intro, §1.1.1, §9.3) are
// live links in sitewide link-blue on the original, plain paragraph
// color here; (b) §10's six requisite lines ("Наименование: ТОО...",
// "БИН: ...") lead with an italic bold label on the original, plain
// text here. Both patterns are narrow and verified not to false-
// -positive anywhere else in the RU/KZ/EN policy text (checked: the
// "Label:" pattern matches ONLY §10's six lines in all three
// languages; the URL pattern matches only these exact 3 occurrences) —
// applied as a light post-process on the already-`esc()`-escaped
// paragraph text, not a change to the source content strings.
function formatPolicyParagraph(para) {
  let html = esc(para);
  const labelMatch = html.match(/^([^:]{2,40}):(\s)/);
  if (labelMatch) {
    html = `<strong>${labelMatch[1]}:</strong>${labelMatch[2]}${html.slice(labelMatch[0].length)}`;
  }
  html = html.replace(/https?:\/\/[^\s,)\]]*zbs\.kz[^\s,)\]]*[^\s,.)\]]/gi, (url) => `<a href="${url}">${url}</a>`);
  return html;
}

function render(ctx) {
  const p = ctx.dict.pages.policy;

  const sections = p.sections.map((s) => `<div class="policy-section reveal">
        <h2>${esc(s.title)}</h2>
        ${s.paragraphs.map((para) => `<p>${formatPolicyParagraph(para)}</p>`).join('\n        ')}
      </div>`).join('\n      ');

  const body = `${renderHeader(ctx)}
  <main id="main">
    <section class="hero hero--inner">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container hero-inner">
        ${breadcrumbHero(ctx, p.hero)}
        <h1 class="u-mw-24ch">${esc(p.hero.title)}</h1>
      </div>
    </section>

    <div class="wave-transition is-white">
      <section class="section bg-white">
        <div class="container u-mw-900">
          <p class="reveal u-color-soft u-mb-12">${formatPolicyParagraph(p.intro)}</p>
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
