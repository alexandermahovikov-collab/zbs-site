'use strict';
const { esc, escAttr } = require('../templates/util');
const { renderHeader, renderFooter, renderRequestModal, renderCtaFormBlock, renderSectionLabel, breadcrumbHero, checkList, ICONS } = require('../templates/components');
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
    const eduLine = job.education
      ? `<div class="vacancy-meta-item"><span class="vacancy-meta-label">${esc(p.educationLabel)}</span>${esc(job.education)}</div>`
      : (job.metaExtra ? `<div class="vacancy-meta-item"><span class="vacancy-meta-label"></span>${esc(job.metaExtra)}</div>` : '');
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
        <h1>${esc(p.hero.title)}</h1>
        <p class="hero-subtitle">${esc(p.hero.subtitle)}</p>
      </div>
    </section>

    <!-- Round-3 live fact-check corrected the structure here: the
         "Хотите присоединиться" invite, "Кого мы ищем" and "Что мы
         предлагаем" are one 3-column row on the original (email-invite
         | who | offer), all plain text — no card/box styling on any of
         the three, and the invite is NOT a separate centered block
         below the other two like the previous version had it. -->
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
              <h2 class="heading--h3-size">${esc(p.intro.title)}</h2>
              <p class="vacancies-intro-text">${esc(p.intro.text)}<br><a href="mailto:${escAttr(p.intro.email)}" class="link-accent">${esc(p.intro.email)}</a></p>
            </div>
            <div class="reveal">
              <div class="benefits-title">${esc(p.intro.whoTitle)}</div>
              ${checkList(p.intro.who)}
            </div>
            <div class="reveal">
              <div class="benefits-title">${esc(p.intro.offerTitle)}</div>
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
