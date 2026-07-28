'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, renderSectionLabel, breadcrumbHero, ICONS } = require('../templates/components');
const { breadcrumbJsonLd } = require('./service');

// V14/V15/V22 (review round 3): the original's About page is ONE
// continuous dark navy section running from the hero straight through
// the values cards and the history timeline (docs/review_evidence/
// round3/crops/about_orig_b00/b01_...) — ours had chopped that into
// hero (dark) + values (white card-chrome) + timeline (light-gray
// card-chrome), three visually disconnected blocks. Also restores the
// "Ознакомиться с нашей командой" link (V14, present on the live page,
// missing from ours entirely) and replaces the flattened single-row
// timeline (V15 — 8 items squeezed into one unscrollable row) with a
// horizontally-scrollable strip (all breakpoints) plus a 3-column wrap
// at tablet width, matching the original's carousel-like presentation
// without requiring hand-built prev/next controls.
function render(ctx) {
  const p = ctx.dict.pages.about;

  const h1 = p.hero.h1Parts
    ? `${esc(p.hero.h1Parts[0])}<span class="heading-accent">${esc(p.hero.h1Parts[1])}</span>${esc(p.hero.h1Parts[2])}`
    : esc(p.hero.h1);

  // Icons sourced live (sanctioned, ORCHESTRATION/A4 — see
  // docs/improvements.md) from the original's own 6 value-card icons,
  // matched to our content array by MEANING (our array's item order
  // doesn't match the live page's DOM order, so a positional 1:1 copy
  // would have mismatched icons/text) — assets/icons/value_1..5.svg
  // (yellow outline, static) + value_6 (gear, animated GIF, same
  // lazy-load treatment as every other decorative icon on the site).
  const VALUE_ICON_FILES = [
    'value_1.svg', // wallet+check — "price/quality ratio"
    'value_2.svg', // crown — "business reputation"
    'value_3.svg', // star — "quality standard"
    'value_6.gif', // gear — "technical support" (animated)
    'value_5.svg', // two people — "flexible approach to clients"
    'value_4.svg'  // thumbs-up — "reliable relationships"
  ];
  const valueCards = p.values.items.map((v, i) => {
    const file = VALUE_ICON_FILES[i % VALUE_ICON_FILES.length];
    const isGif = file.endsWith('.gif');
    const url = `${ctx.assets}icons/${file}`;
    const icon = isGif
      ? `<img class="value-icon lazy-gif" data-src="${escAttr(url)}" alt="" width="28" height="28"><noscript><img class="value-icon" src="${escAttr(url)}" alt="" width="28" height="28"></noscript>`
      : `<img class="value-icon" src="${escAttr(url)}" alt="" width="28" height="28" loading="lazy">`;
    return `<div class="value-card-dark reveal">
        <span class="value-icon-badge u-flex-shrink-0">${icon}</span>
        <span>${esc(v)}</span>
      </div>`;
  }).join('\n      ');

  // R4-11/V15 (review round 4 mini-round): the original marks each
  // timeline entry with a white ~56px medallion holding a small icon —
  // ours had empty 18-24px dots. The first 4 of our 8 entries share
  // their exact dates with the live original (1996 / 14 дек 2016 /
  // ноябрь 2018 / 10 марта 2021), so those 4 medallions were cropped
  // directly from the live page (sanctioned live-asset sourcing,
  // ORCHESTRATION/A4 — see docs/improvements.md), circle-masked to
  // assets/icons/timeline_{1996,2016,2018,iso}.png. Our remaining 4
  // entries (May/Nov 2021, May/Jun 2023) are additional milestones the
  // live carousel doesn't expose within reach (drag-scroll, not a
  // native scrollable element — see the round-4 mini-round session
  // notes) — rather than fabricate a specific look-alike badge for
  // content we can't verify against a real source, they share one
  // plain, original (not traced from any brand) checkmark-medallion
  // that matches the same "certification milestone" theme every one of
  // those 4 entries' own text is actually about.
  const TIMELINE_ICON_FILES = ['timeline_1996.png', 'timeline_2016.png', 'timeline_2018.png', 'timeline_iso.png'];
  const timelineItems = p.timeline.items.map((t, i) => {
    const file = TIMELINE_ICON_FILES[i] || 'timeline_cert.svg';
    const url = `${ctx.assets}icons/${file}`;
    return `<div class="timeline-item-dark reveal">
        <span class="timeline-dot" aria-hidden="true"><img src="${escAttr(url)}" alt="" width="56" height="56" loading="lazy"></span>
        <div class="timeline-date">${esc(t.date)}</div>
        <div class="timeline-text">${esc(t.text)}</div>
      </div>`;
  }).join('\n      ');

  const body = `${renderHeader(ctx)}
  <main id="main">
    <section class="hero hero--inner about-hero-continuous">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container hero-inner">
        ${breadcrumbHero(ctx, p.hero)}
        <div class="hero-grid">
          <h1>${h1}</h1>
          <div class="hero-lead">
            <p>${esc(p.hero.intro)}</p>
            <!-- V14, corrected per live fact-check: the original's
                 "Ознакомиться с нашей командой" is a plain anchor link
                 to #team, which lands on the CTA/form section near the
                 bottom of the page — there is no dedicated team-roster
                 section anywhere on the live site, and no icon was
                 found next to the link either. Reproduced exactly as
                 that (real link + real anchor target, see
                 renderCtaFormBlock(ctx, 'team') below), not invented. -->
            ${p.hero.teamLink ? `<a class="about-team-link" href="#team">${esc(p.hero.teamLink)}</a>` : ''}
          </div>
        </div>
      </div>

      <div class="container u-mt-40">
        ${renderSectionLabel(ctx, p.values.sectionLabel, 'icon_about.gif')}
        <div class="values-grid-dark reveal-stagger">
          ${valueCards}
        </div>
      </div>

      <div class="container u-mt-40">
        ${renderSectionLabel(ctx, p.timeline.sectionLabel, 'icon_about.gif')}
        <h2 class="reveal">${esc(p.timeline.title)}</h2>
        <p class="timeline-scroll-hint reveal">${esc(p.timeline.scrollHint || '')}</p>
        <div class="timeline-dark reveal-stagger">
          ${timelineItems}
        </div>
      </div>
    </section>

    ${renderCtaFormBlock(ctx, 'team')}
  </main>
  ${renderFooter(ctx)}
  ${renderRequestModal(ctx)}`;

  return { body, jsonLd: [breadcrumbJsonLd(ctx, p.hero.breadcrumb)] };
}

module.exports = { render };
