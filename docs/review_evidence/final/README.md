# Финальная приёмка — улики

Собрано ревьюером 2026-07-25, коммит `8562e68`. Код сайта не менялся.

| Путь | Что это |
|---|---|
| `../review_round_2.md` (раздел «Финальная приёмка») | вердикт |
| `scripts/*.js` | те же скрипты раундов 1/2, без изменений |
| `lighthouse/*.json.gz` | мой прогон 4 страниц (`/`, `/en/`, `/en/certificates/`, `/storage/`) |
| `logs/file_proto_report.json` | 37 страниц через file:// — всё чисто |
| `logs/interaction_review.json` | 36 проверок, единственный FAIL — предупреждения preload (F1) |
| `logs/overflow_probe.json` | 45 комбинаций, 0 overflow |
| `crops/EVID_hero_fonts_normal.png` | hero с загруженными шрифтами |
| `crops/EVID_hero_fonts_blocked.png` | hero с заблокированными woff2 — высоты H1/hero идентичны, reflow нет |

F1 воспроизводится так: `node scripts/serve.js &`, открыть любую страницу по http, посмотреть консоль —
два предупреждения о неиспользованном preload; в сети `Book.woff2` и `SemiBold.woff2` запрашиваются дважды.
