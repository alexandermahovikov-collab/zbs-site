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
  // R6-1 (review round 6): content items 3/5 ("Высокий стандарт" /
  // "Гибкий подход") were swapped in src/content/{ru,kz,en}.json to
  // match the live DOM order (docs/review_evidence/builder_r6/
  // about_values_dom_pitch.json). This array is indexed positionally
  // against that same items array, so the two icons below are swapped
  // to match — star stays paired with "Высокий стандарт" (now index
  // 4) and the two-people icon stays paired with "Гибкий подход" (now
  // index 2), preserving the icon↔meaning pairing the reviewer
  // confirmed was already correct before this reorder.
  const VALUE_ICON_FILES = [
    'value_1.svg', // wallet+check — "price/quality ratio"
    'value_2.svg', // crown — "business reputation"
    'value_5.svg', // two people — "flexible approach to clients"
    'value_6.gif', // gear — "technical support" (animated)
    'value_3.svg', // star — "quality standard"
    'value_4.svg'  // thumbs-up — "reliable relationships"
  ];
  // R5-3 (review round 5): the original renders each value-card icon
  // bare on the card background, no framing square — verified against
  // the live page (docs/review_evidence/builder_r6/about_values_orig_
  // zoom.png), which shows plain yellow glyphs with nothing behind
  // them. The round-4 mini-round's `.value-icon-badge` dark square was
  // added on a claim about the original ("frames each icon in a
  // slightly-distinct square") that this evidence disproves — removed.
  // BLOCKER-IMG2 (round 9): the .gif branch used to ship as
  // `data-src` + a separate `<noscript>` fallback (the custom
  // IntersectionObserver loader's GIF path, initLazyMedia() in
  // src/js/main.js, removed this round) — permanently broken whenever
  // that script never ran (see the note on renderSectionLabel() in
  // components.js for the concrete failure mode). Native
  // `loading="lazy"` defers both SVGs and the animated GIF exactly the
  // same way without needing JS at all, so the two branches collapse
  // into one.
  const valueCards = p.values.items.map((v, i) => {
    const file = VALUE_ICON_FILES[i % VALUE_ICON_FILES.length];
    const url = `${ctx.assets}icons/${file}`;
    const icon = `<img class="value-icon u-flex-shrink-0" src="${escAttr(url)}" alt="" width="28" height="28" loading="lazy" decoding="async">`;
    return `<div class="value-card-dark reveal">
        ${icon}
        <span>${esc(v)}</span>
      </div>`;
  }).join('\n      ');

  // R5-1/R5-2 (review round 5): the round-4 mini-round's claim that
  // "the live carousel doesn't expose" the remaining 4 medallions was
  // false — the reviewer showed all 8 are listed by one DOM query
  // (docs/review_evidence/round5/logs/live_timeline2.json). Re-sourced
  // all 8 directly (sanctioned live-asset sourcing, ORCHESTRATION/A4 —
  // see docs/improvements.md), matched to milestones by on-page
  // left-position (each date and its medallion share the same x
  // coordinate in the live carousel's laid-out track — evidence in
  // docs/review_evidence/builder_r6/timeline_dom_match.json). The
  // round-4 crop also baked in the dark page background around each
  // icon (that's what made them read as dark disks, R5-1) — these
  // assets are re-cropped to the icon's own ink bounding box, no
  // background, meant to sit small and centered on the *CSS* white
  // circle (.timeline-dot), not fill it edge-to-edge — see
  // `.timeline-dot img` in 05-components.css. `timeline_iso.png` is
  // reused for both "10 марта 2021" and "21 июня 2023": the live page
  // shows the identical ISO globe logo for both dates (same source
  // URL, confirmed in the DOM dump). The synthetic hand-drawn
  // checkmark badge (`timeline_cert.svg`) is gone — no milestone needs
  // it anymore.
  const TIMELINE_ICON_FILES = [
    'timeline_1996.png',
    'timeline_2016.png',
    'timeline_2018.png',
    'timeline_iso.png',
    'timeline_may2021.png',
    'timeline_nov2021.png',
    'timeline_may2023.png',
    'timeline_iso.png'
  ];
  const timelineItems = p.timeline.items.map((t, i) => {
    const file = TIMELINE_ICON_FILES[i];
    const url = `${ctx.assets}icons/${file}`;
    return `<div class="timeline-item-dark reveal">
        <span class="timeline-dot" aria-hidden="true"><img src="${escAttr(url)}" alt="" loading="lazy"></span>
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
            ${p.hero.teamLink ? `<a class="about-team-link" href="#team">${esc(p.hero.teamLink)}<span class="about-team-link-arrow" aria-hidden="true">${ICONS.chevRight}</span></a>` : ''}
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
