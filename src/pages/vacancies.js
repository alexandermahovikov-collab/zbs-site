'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, renderSectionLabel, breadcrumbHero, checkList, twoToneParts, ICONS } = require('../templates/components');
const { breadcrumbJsonLd } = require('./service');

function render(ctx) {
  const p = ctx.dict.pages.vacancies;

  // V16 (round 3): "Узнать больше" was a thin-border ghost button; the
  // original fills it solid yellow.
  // Round-3 finding (координатор): vacancy-card meta values had no
  // labels at all ("г. Алматы1–3 года" with no indication which
  // number means what) — restored "Требуемый опыт:"/"Тип занятости:"/
  // "Образование:" (or, for the one vacancy with no education field,
  // "Знание: AutoCAD" — its own defining requirement, from
  // job.metaExtra) as explicit field labels.
  const jobCards = p.items.map((job, idx) => {
    const modalId = `job-modal-${idx}`;
    // R5-31 (review round 5, minor): `metaExtra` ("Знание: AutoCAD")
    // was dropped in whole into an item with an EMPTY label span —
    // this vacancy's third meta line rendered as one plain gray
    // sentence while its two siblings (and the other two vacancies'
    // third line) show the blue-caps label + value pairing. The
    // string already carries its own "Label: value" split (same
    // shape across ru/kz/en) — split on the first ": " instead of
    // adding a new dedicated content field just for this one vacancy.
    let eduLine = '';
    if (job.education) {
      eduLine = `<div class="vacancy-meta-item"><span class="vacancy-meta-label">${esc(p.educationLabel)}</span>${esc(job.education)}</div>`;
    } else if (job.metaExtra) {
      const sep = job.metaExtra.indexOf(': ');
      const label = sep === -1 ? job.metaExtra : job.metaExtra.slice(0, sep + 1);
      const value = sep === -1 ? '' : job.metaExtra.slice(sep + 2);
      eduLine = `<div class="vacancy-meta-item"><span class="vacancy-meta-label">${esc(label)}</span>${esc(value)}</div>`;
    }
    return `<div class="vacancy-card reveal">
        <div>
          <div class="vacancy-title">${esc(job.title)} — ${esc(job.city)}</div>
          <div class="vacancy-meta">
            <div class="vacancy-meta-item"><span class="vacancy-meta-label">${esc(p.experienceLabel)}</span>${esc(job.experience)}</div>
            <div class="vacancy-meta-item"><span class="vacancy-meta-label">${esc(p.employmentLabel)}</span>${esc(job.employment)}</div>
            ${eduLine}
          </div>
        </div>
        <button type="button" class="btn btn-yellow" data-modal-target="${escAttr(modalId)}">${esc(p.moreButton)}</button>
      </div>`;
  }).join('\n      ');

  const jobModals = p.items.map((job, idx) => {
    const modalId = `job-modal-${idx}`;
    return `<div class="dialog-overlay" id="${escAttr(modalId)}" role="dialog" aria-modal="true" aria-labelledby="${escAttr(modalId)}-title">
      <div class="dialog dialog--wide">
        <button class="dialog-close" type="button" data-modal-close aria-label="Close">${ICONS.close}</button>
        <h2 class="dialog-title" id="${escAttr(modalId)}-title">${esc(job.title)}</h2>
        <p class="dialog-subtitle">${esc(job.city)} · ${esc(job.experience)} · ${esc(job.employment)}${job.education ? ` · ${esc(job.education)}` : ''}</p>
        <dl class="job-detail">
          <dt>${esc(ctx.dict.pages.vacancies.responsibilitiesLabel || 'Обязанности')}</dt>
          <dd>${checkList(job.responsibilities)}</dd>
          <dt>${esc(ctx.dict.pages.vacancies.requirementsLabel || 'Требования')}</dt>
          <dd>${checkList(job.requirements)}</dd>
          <dt>${esc(ctx.dict.pages.vacancies.conditionsLabel || 'Условия')}</dt>
          <dd>${checkList(job.conditions)}</dd>
          <dt>${esc(ctx.dict.pages.vacancies.skillsLabel || 'Ключевые навыки')}</dt>
          <dd><div class="skill-tags">${job.skills.map((s) => `<span class="chip">${esc(s)}</span>`).join('')}</div></dd>
        </dl>
        <div class="u-mt-28">
          <a class="btn btn-primary btn-block" href="mailto:${escAttr(p.intro.email)}?subject=${escAttr(encodeURIComponent(job.title))}">${esc(p.applyButton)}</a>
        </div>
      </div>
    </div>`;
  }).join('\n  ');

  const body = `${renderHeader(ctx)}
  <main id="main">
    <section class="hero hero--inner">
      <div class="hero-wave-layer" aria-hidden="true"></div>
      <div class="container hero-inner">
        ${breadcrumbHero(ctx, p.hero)}
        <!-- R5-33 (review round 5, minor): the live original runs this
             hero as the same two-column [H1 | lead] layout every other
             service-style dark hero already uses (see .hero-grid in
             src/pages/service.js/about.js) — H1 and subtitle were
             stacked in one column here instead, leaving the right half
             of the hero empty. Reused the existing shared pattern
             rather than inventing a vacancies-specific one. -->
        <div class="hero-grid">
          <h1>${esc(p.hero.title)}</h1>
          <div class="hero-lead">
            <p>${esc(p.hero.subtitle)}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- Round-3 live fact-check corrected the structure here: the
         "Хотите присоединиться" invite, "Кого мы ищем" and "Что мы
         предлагаем" are one 3-column row on the original (email-invite
         | who | offer), all plain text — no card/box styling on any of
         the three, and the invite is NOT a separate centered block
         below the other two like the previous version had it.
         R4-20 (review round 4, minor): at tablet width the original
         reflows to 2 columns with the invite spanning the FULL row on
         its own (docs/review_evidence/round4/shots_orig/
         vacancies_ru_tablet.webp) and "Кого мы ищем"/"Что мы предлагаем"
         as an even 2-column row below it — ours just let the 3-item
         grid wrap normally, which put the invite beside "who" and
         stranded "offer" alone on its own row with empty space beside
         it. '.vacancies-intro-row > :first-child' spans both tablet
         columns (05-components.css) to reproduce that. Also restored
         "who"/"offer" as real two-tone H2s (matching the original's
         type scale) instead of the small-caps '.benefits-title' label
         used for the *service*-page benefit lists — that label styling
         is correct there but was never this page's actual heading
         style; "offer" gets the accent color on its last word like the
         original, "who" stays a plain heading (no accent there). -->
    <div class="wave-transition is-white">
      <section class="section bg-white">
        <div class="container">
          <div class="vacancies-intro-row reveal-stagger">
            <div class="reveal">
              <!-- M12 (review round 1): was <h3> directly under <h1>
                   with no <h2> in between; heading--h3-size keeps the
                   same small visual size on the correct semantic level
                   (the CTA-form-block heading further down is also
                   <h2>). -->
              <h2 class="heading--h3-size">${p.intro.titleParts ? twoToneParts(p.intro.titleParts) : esc(p.intro.title)}</h2>
              <p class="vacancies-intro-text">${esc(p.intro.text)}<br><a href="mailto:${escAttr(p.intro.email)}" class="link-accent">${esc(p.intro.email)}</a></p>
            </div>
            <div class="reveal">
              <h2 class="heading--h3-size">${esc(p.intro.whoTitle)}</h2>
              ${checkList(p.intro.who)}
            </div>
            <div class="reveal">
              <h2 class="heading--h3-size">${p.intro.offerTitleParts ? twoToneParts(p.intro.offerTitleParts) : esc(p.intro.offerTitle)}</h2>
              ${checkList(p.intro.offer)}
            </div>
          </div>
        </div>
      </section>
    </div>

    <section class="section bg-light">
      <div class="container">
        ${renderSectionLabel(ctx, p.hero.title, 'icon_services.gif')}
        <div class="vacancy-list reveal-stagger">
          ${jobCards}
        </div>
      </div>
    </section>

    ${renderCtaFormBlock(ctx)}
  </main>
  ${renderFooter(ctx)}
  ${renderRequestModal(ctx)}
  ${jobModals}`;

  return { body, jsonLd: [breadcrumbJsonLd(ctx, p.hero.breadcrumb)] };
}

module.exports = { render };
