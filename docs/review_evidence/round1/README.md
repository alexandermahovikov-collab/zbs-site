# Review round 1 — evidence index

Собрано ревьюером 2026-07-25. Код сайта не менялся.

| Путь | Что это |
|---|---|
| `../review_round_1.md` | главный отчёт (38 замечаний: 6 blocker / 18 major / 14 minor) |
| `scripts/static_audit.js` | статический аудит dist: ссылки, meta, hreflang, alt, JSON-LD, target=_blank |
| `scripts/file_proto_check.js` | все 37 страниц через file://: консоль, внешние запросы, CSS/шрифты |
| `scripts/interaction_review.js` | 36 независимых проверок: дропдауны, модалки, фокус, форма, лайтбокс, бургер, зум, prefetch, моушен, reduced-motion |
| `scripts/overflow_probe.js` | поиск горизонтального overflow и обрезанного контента по страницам/вьюпортам |
| `scripts/passport_recheck.js` | перезамер типографики/цветов на живом zbs.kz и на сборке (по ролям, а не по классам Tilda) |
| `scripts/compare_ru_en.js`, `scripts/scan_cyrillic.js` | структурная сверка ru/en словарей и поиск кириллицы в EN |
| `logs/*.json` | сырые результаты перечисленных прогонов |
| `logs/{ru,kz}_live_*.txt` | текст живых страниц оригинала, снятый сегодня (база для диффов контента) |
| `lighthouse/*.json.gz` | 37 отчётов Lighthouse 13.4.1 (mobile, simulate); распаковка: `gunzip -k file.json.gz` |
| `lighthouse_summary.md` | таблица по всем страницам + разбор причин дефицита Performance/CLS |
| `kz_review_findings.md` | подробная вычитка казахской версии против живых KZ-страниц |
| `crops/EVID_*`, `crops/z2_*`, `crops/cmp*` | улики-кропы и сравнения «оригинал ↔ наша сборка» |
| `screenshots/ours_*.webp` | полностраничные скриншоты сборки, 12 страниц × 3 брейкпоинта (сняты с reduced-motion, чтобы reveal-элементы были видны) |
