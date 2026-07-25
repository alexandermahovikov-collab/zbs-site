# Review round 2 — evidence index

Собрано ревьюером 2026-07-25 поверх коммита `8e94826`. Код сайта не менялся.

| Путь | Что это |
|---|---|
| `../review_round_2.md` | главный отчёт раунда 2 (0 blocker / 0 major / 7 minor + остаток LCP) |
| `scripts/*.js` | те же скрипты, что и в раунде 1 (скопированы без изменений), чтобы сравнение было честным: `static_audit`, `file_proto_check`, `interaction_review`, `overflow_probe`, `passport_recheck` |
| `scripts/plain_server.js` | несжимающий статический сервер — базовая линия для замера вклада gzip |
| `lighthouse/*_compressed.json` | 10 прогонов на дев-сервере строителя (gzip, как в его отчёте) |
| `lighthouse/*_plain.json` | те же 10 страниц без сжатия — для отделения вклада сервера от вклада артефакта |
| `lighthouse_summary.md` | сводная таблица обоих прогонов + дельта |
| `logs/file_proto_report.json` | 37 страниц через file://: консоль, внешние запросы, шрифты |
| `logs/interaction_review.json` | 36 интеракционных/моушен-проверок (все PASS) |
| `logs/overflow_probe.json` | 45 комбинаций страница×вьюпорт (0 overflow) |
| `logs/passport_recheck.json` | перезамер типографики живого zbs.kz и сборки одним скриптом |
| `logs/static_audit.json` | ссылки, meta, hreflang, alt, JSON-LD |
| `crops/EVID_*` | пиксельные улики: скруглённый переход, hero desktop/mobile |
| `crops/cmp_hero_ref_vs_ours.png` | hero: референс оригинала слева, наша сборка справа |
