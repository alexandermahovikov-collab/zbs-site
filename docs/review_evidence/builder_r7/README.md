# Builder round 7 — evidence for section A/C repairs

Backs the "original does X" claims in `docs/improvements.md`'s "Round 7" section
and the fixes for `docs/review_evidence/round6/logs/secA_findings.md` /
`secC_findings.md`. All extracted from the round-6 live re-scrape
(`docs/review_evidence/round6/logs/secA_live/*.html`, scraped 2026-07-30),
never re-fetched — same source the reviewer's findings cite.

- `thales_ru_live_raw.html` — the full, un-normalized Tilda popup HTML for the
  THALES vendor-modal on `/information` (RU), extracted from
  `secA_live/information_ru.html`. Backs A-R6-1/2/3: shows the three real
  24px sub-headings (`<strong style="font-size: 24px">`), the two-tone
  "Что это значит / для бизнеса" span (`color: rgb(59, 142, 235)` = `--c-blue`
  `#3B8EEB`), the real `<ol data-list="ordered">` (3 items), and confirms the
  invented bridge sentence ("При этом важно учитывать сопутствующие
  сложности:") does not exist anywhere in the live markup — after "...по
  шифрованию персональных данных." the live HTML goes straight to
  `<br><br><ul>`.
- `vacancies_kz_popup1_almaty_raw.html` / `vacancies_kz_popup2_astana_raw.html`
  / `vacancies_kz_popup3_astana_video_raw.html` — the three live `/vacancies/kz`
  Tilda popup blocks (`rec728144346/347/348`), extracted from
  `secA_live/vacancies_kz.html`. Backs A-R6-6: popups 1 and 2 are genuinely
  Kazakh (now reproduced verbatim in `src/content/kz.json`'s `pages.vacancies
  .items[0]`/`[1]`); popup 3's own body text is Russian ("Тип занятости:
  Полная занятость, полный день.", "Требуемый опыт работы: 3–6 года" etc. —
  only the `aria-label`/title is Kazakh), confirming the live site itself
  never translated this specific vacancy — the reason `items[2]` was
  deliberately **not** overwritten with verbatim (Russian) text, per the note
  in `docs/improvements.md`.
- `vacancies_kz_popups_extracted.json` — the same three popups normalized to
  plain text (`{id, title, descr}`), written into
  `docs/raw_content/vacancies_kz.json`'s previously-empty `productPopups`
  array so the source is on record.
