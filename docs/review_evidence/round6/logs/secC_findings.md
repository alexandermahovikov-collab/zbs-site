# Review round 6 — секция C (Моушен). Рабочий журнал ревьюера

**Дата:** 2026-07-30. **Билд:** `dist/` как есть (не пересобирался, код не менялся).
**Сервер для замеров:** `PORT=8137 node scripts/serve.js` → `http://localhost:8137`.
**Улики:** `docs/review_evidence/round6/motion/` (JSON-замеры, скриншоты, видео),
скрипты — `docs/review_evidence/round6/scripts/c1…c13_*.js`.
Спека: `Shared/zbs_site_build/MOTION_SPEC.md`; чеклист ревью — `REVIEW_CHECKLIST.md` §C.

> Методическое замечание (важно для повторяемости): быстрый программный
> `window.scrollTo`-свип обгоняет IntersectionObserver и оставляет часть
> `.reveal` и ленивых GIF незагруженными — это артефакт харнесса, ровно
> тот, о котором предупреждает `CLAUDE.md`. Все runtime-замеры ниже сняты
> **настоящим колёсным скроллом** (`page.mouse.wheel`, 100px / 55ms).
> Доказательство артефакта: `motion/c10_lazygif_repro.json`.

---

## Вердикт по секции C

**1 blocker, 2 minor.** Остальные 9 пунктов моушен-чеклиста MOTION_SPEC — PASS.

| # | Пункт чеклиста MOTION_SPEC | Итог |
|---|---|---|
| 1 | Параметры entrance (1s, cubic-bezier(0.19,1,0.22,1), scale .9, stagger 0.1s) | PASS |
| 2 | Видео скролла — блоки появляются, не мигает и не прыгает | PASS |
| 3 | Жёлтый ховер CTA #EFDD39 | PASS |
| 3а | Ховер карточек: lift 2–4px + тень, 0.2s ease-in-out | **BLOCKER C-1** |
| 4 | Вращение hero-текстуры ~90s, углы не оголяются | PASS |
| 5 | Дропдауны открываются/закрываются плавно | PASS (minor C-2 по длительности закрытия) |
| 6 | Счётчики один раз, точно до целевых значений | PASS |
| 7 | GIF-иконки на местах и анимируются + noscript-фолбэки | PASS |
| 8 | prefers-reduced-motion глушит всё | PASS по скролл/декору, **minor C-3** по оверлеям |
| 9 | Сверка с референс-GIF `design_assets/animations/` | PASS |
| 10 | Прочее §5/§7: blink-индикатор, smooth-scroll к якорям, фикс-хедер | PASS |

---

## C-1. BLOCKER — ховер-lift карточек не срабатывает вообще: `.reveal.is-visible` перебивает `<card>:hover` по специфичности

**Основание — MOTION_SPEC §3:** «Карточки услуг: лёгкий lift (подъём 2–4px +
усиление тени), 0.2s ease-in-out».

**Механика.** В `08-motion.css` правило
`.js-motion .reveal.is-visible { opacity: 1; transform: scale(1); }` имеет
специфичность **(0,3,0)**, а `.service-card:hover { transform: translateY(-4px) }`
в `05-components.css:128` — **(0,2,0)**. Побеждает первое, независимо от порядка
в бандле. Все карточки на сайте несут класс `reveal` (он же даёт им entrance),
поэтому их `transform` при ховере **остаётся `scale(1)`** — подъёма нет.
Дополнительно `.js-motion .reveal` (0,2,0) перебивает по специфичности
`transition`-список самой карточки (0,1,0), так что `box-shadow` **вообще не
анимируется** и переключается мгновенно, а `transform` получает
`1s cubic-bezier(0.19,1,0.22,1)` вместо `0.2s ease-in-out`.

**Замер (Playwright, реальный ховер мышью, 1440×900), `motion/c3_card_lift.json`:**

| страница | элемент | `reveal`? | transform в покое | transform на ховере (30/100/200/400/900 мс) | подъём |
|---|---|---|---|---|---|
| `/` | `.service-card` | да | `matrix(1,0,0,1,0,0)` | `matrix(1,0,0,1,0,0)` ×5 | **нет** |
| `/` | `.thumb-card` | да | `matrix(1,0,0,1,0,0)` | `matrix(1,0,0,1,0,0)` ×5 | **нет** |
| `/information/` | `.solution-card` | да | `matrix(1,0,0,1,0,0)` | `matrix(1,0,0,1,0,0)` ×5 | **нет** |
| `/information/` | `.portfolio-card` | да | `matrix(1,0,0,1,0,0)` | `matrix(1,0,0,1,0,0)` ×5 | **нет** |
| `/clients/` | `.thumb-bare` (opacity .82) | да | `1` | `1` ×5 | **нет** |
| `/` | `.footer-social a` (контроль, без `reveal`) | нет | `none` | `-0.03 → -1.0 → -2 → -2 → -2` | **есть, 0.2s** |

**Замер вычисленных стилей** (`motion/c2_hover.json`, перепись всех 33 `.reveal`
на главной — 100% одинаковы):

```
computed transition-property        : opacity, transform
computed transition-duration        : 1s, 1s
computed transition-timing-function : cubic-bezier(0.19, 1, 0.22, 1)
```
Ожидалось для карточки по §3: `transform, box-shadow` / `0.2s` / `ease-in-out`.

**Тень (`motion/c2_hover.json` → `cardLiftTiming`)** — прыжок без перехода:
`rgba(18,46,86,.08) 0 10px 30px` → уже на **52 мс** `rgba(18,46,86,.14) 0 16px 44px`
и дальше без изменений 1.4 с. То есть ни 0.2 с, ни плавности.

**Косвенное подтверждение root cause:** при эмуляции `prefers-reduced-motion: reduce`
класс `js-motion` не навешивается, `.js-motion .reveal.is-visible` не применяется —
и ховер-lift **начинает работать** (`motion/c12_reduced_leftovers.json`,
`.dialog`/карточки при reduce; `motion/c11_reduced_motion.json` показывает
`revealTransitionDurations: ["0s","0.2s, 0.2s"]` — это ожившие собственные
transition карточек). Т.е. эффект жив ровно тогда, когда JS **не** работает.

**Затронуто:** `.service-card` (5 на главной + сервисные страницы),
`.solution-card`, `.portfolio-card`, `.thumb-card` (5 на главной, сертификаты),
`.thumb-bare` (клиенты, о компании) — на всех 3 языках.

**Ожидается:** развести entrance-`transform` и hover-`transform` так, чтобы они не
дрались за одно свойство на одном элементе (например, вешать `.reveal` на
обёртку карточки, а не на саму карточку; либо переводить entrance на
`@keyframes` с `animation` вместо `transition` + снимать класс после
проигрыша; либо поднимать специфичность/`!important` только у hover-состояния).
Проверять надо и `transform`, и `box-shadow`, и `opacity` (`.thumb-bare`).

---

## C-2. MINOR — закрытие дропдауна 0.2s вместо 0.15s по спеке

**Основание — MOTION_SPEC §4:** «Появление: fade + лёгкий сдвиг вниз, ~0.2s
ease-out; **закрытие — fade 0.15s**».

**Построено (`03-header.css:93`, оно же в бандле):**
`.nav-dropdown { transition: opacity .2s ease-out, transform .2s ease-out, visibility 0s linear .2s; }`
— то есть закрытие идёт тем же 0.2s, отдельного 0.15s для закрытия нет.

**Замер (`motion/c11_reduced_motion.json` → `dropdownTiming`):**
- открытие, сэмплы opacity: `0.135 → 0.591 → 0.906 → 1 → 1` (≈200 мс) — соответствует «~0.2s ease-out»;
- закрытие, сэмплы через 50 мс: `0.622 → 0.315 → 0.093 → 1.7e-7 → 0 → 0` — **≈200 мс**, ожидалось 150 мс.

Сдвиг вниз есть и верный: закрытое состояние `matrix(1,0,0,1,0,-6)` → открытое `translateY(0)`.

**Ожидается:** отдельный `transition-duration: .15s` для закрытого состояния
(или принять расхождение как санкционированное и записать в `docs/improvements.md`).

---

## C-3. MINOR — `prefers-reduced-motion: reduce` глушит не всё: модалка, лайтбокс, мобильное меню и шеврон продолжают анимироваться

**Основание — MOTION_SPEC «Требования к реализации» п.3:**
«`@media (prefers-reduced-motion: reduce)` — все анимации отключаются, контент статичен».

Скролл-энтрансы, вращение hero-текстуры, blink-индикатор, count-up и smooth-scroll
заглушены полностью (см. PASS ниже). Но четыре перехода на пользовательских
оверлеях reduced-motion-блоками **не покрыты** — при том, что соседние элементы
в тех же файлах покрыты (`.dialog-overlay` — да, `.dialog` — нет;
`.nav-dropdown` — да, `.mobile-menu` и `.chev` — нет), то есть это недосмотр,
а не решение.

**Замеры при эмулированном `reduce` (`motion/c12_reduced_leftovers.json`), сэмплы каждые 35 мс:**

| элемент | объявлено | поведение при `reduce` | поведение при `no-preference` |
|---|---|---|---|
| `.dialog` (`07-modal.css:38`) | `transform .2s ease-out` | `scale .96 → .965 → .975 → .984 → .991 → .998 → 1` | практически идентично |
| `.lightbox-overlay` (`07-modal.css:133`) | `opacity .2s ease-out` | `0 → .26 → .49 → .68 → .84 → .99 → 1` | идентично |
| `.mobile-menu` (`03-header.css:226`) | `opacity .25s ease` | `0 → .16 → .45 → .69 → .84 → .96 → .99` | идентично |
| `.nav-link .chev` (`03-header.css:78`) | `transform .2s ease` | плавный поворот 0°→180° за ~200 мс | идентично |
| `.dialog-overlay` (покрыт) | `transition:none` | мгновенно | 0.2s fade |
| `.nav-dropdown` (покрыт) | `transition:none` | opacity сразу `1` | 0.2s fade |

**Ожидается:** добавить `.dialog`, `.lightbox-overlay`, `.mobile-menu`,
`.nav-link .chev` в существующие `@media (prefers-reduced-motion: reduce)` блоки
(либо аргументированно отклонить как «не вестибулярная, инициируемая пользователем
анимация» и записать в `docs/improvements.md`).

---

# Проверенные пункты — PASS (с замерами)

## 1. Параметры entrance в коде — PASS

Улика: `motion/c1_entrance.json` (выдержки из **собранного** CSS в
`dist/index.html` + вычисленные стили живой страницы).

| MOTION_SPEC | Значение в спеке | Значение в сборке | Где |
|---|---|---|---|
| §1 эффект | `opacity 0 → 1`, `transform scale(0.9) → scale(1)` | `.js-motion .reveal{opacity:0;transform:scale(.9)}` → `.js-motion .reveal.is-visible{opacity:1;transform:scale(1)}`; вычислено на скрытом элементе: `opacity "0"`, `transform "matrix(0.9, 0, 0, 0.9, 0, 0)"` | `08-motion.css:13–24` |
| §1 длительность | **1s** | токен `--dur-entrance: 1s`; вычислено `transition-duration: "1s, 1s"` | `01-tokens.css:253` |
| §1 easing | **cubic-bezier(0.19, 1, 0.22, 1)** | токен `--ease-entrance: cubic-bezier(0.19,1,0.22,1)`; вычислено `"cubic-bezier(0.19, 1, 0.22, 1), cubic-bezier(0.19, 1, 0.22, 1)"` | `01-tokens.css:252` |
| §1 триггер | IntersectionObserver, threshold ~0.15, один раз | `new IntersectionObserver(..., { threshold: 0.15 })` + `io.unobserve(entry.target)` | `src/js/main.js:139–147` |
| §1 каскад | шаг **+0.1s**, до 0.9s | `nth-child(2)…(9)` = `.1s….8s`, `nth-child(n+10)` = `.9s` | `08-motion.css:27–36` |
| §Треб. п.1 | только `opacity`/`transform` | `transition-property: "opacity, transform"` на всех 33 `.reveal` (перепись 100% однородна) | `motion/c2_hover.json` → `revealTransitionCensus` |
| §Треб. п.2 | без JS контент виден | `.reveal{opacity:1;transform:none}` — базовое правило, `js-motion` навешивается только скриптом | `08-motion.css:8–11`, `main.js:134` |
| §Треб. п.5 | без внешних библиотек | чистый CSS + `dist/assets/js/site.js` (13 354 байта, без зависимостей) | — |

Живые задержки каскада на главной (вычислено, все 5 сеток) —
`motion/c1_entrance.json` → `allStaggerDelays`:
```
stats-grid        : 0s, .1s, .2s
trust-grid        : 0s, .1s, .2s, .3s, .4s, .5s
grid grid--3      : 0s, .1s, .2s, .3s, .4s
grid grid--5      : 0s, .1s, .2s, .3s, .4s
testimonial-grid  : 0s, .1s, .2s, .3s
```
Первый элемент получает 0s (спека перечисляет 0.1…0.9 — там же оговорено, что
на оригинале это сделано через dur 1.1–1.9s; шаг +0.1s соблюдён, расхождением
не считаю).

## 2. Видео скролла + отсутствие дёрганий — PASS

Улика: `motion/video/scroll_home.webm`, `scroll_about.webm`,
`scroll_information.webm` (1440×900, 25 fps, реальный колёсный скролл),
контакт-листы кадров `motion/video/contact_sheet_*.png`,
числовые метрики по **16 страницам** — `motion/c4_scroll.json`.

Наблюдения по кадрам: блоки появляются каскадом снизу вверх, счётчики
проходят промежуточные значения (`12+ / 460+` → `23+ / 927+ / 23+`) и
доезжают до финальных, «пустых» (`opacity:0`) блоков в кадре нет,
хедер-пилюля остаётся на месте, wave-переход не дёргается.

Метрики (все 16 страниц):

| страница | CLS во время скролла | `.reveal` показано | застряло скрытыми | max кадр | кадров >50 мс | console |
|---|---|---|---|---|---|---|
| `/` | 0.001 | 33/33 | 0 | 33.4 мс | 0 | 0 |
| `/information/` | 0.0004 | 15/15 | 0 | 33.3 мс | 0 | 0 |
| `/servers/` | 0.0005 | 11/11 | 0 | 18.6 мс | 0 | 0 |
| `/storage/` | 0.0006 | 14/14 | 0 | 18.6 мс | 0 | 0 |
| `/backup/` | 0.0083 | 12/12 | 0 | 33.3 мс | 0 | 0 |
| `/data-protection/` | 0.0005 | 20/20 | 0 | 33.3 мс | 0 | 0 |
| `/about/` | 0.0007 | 17/17 | 0 | 18.6 мс | 0 | 0 |
| `/certificates/` | 0 | 17/17 | 0 | 18.6 мс | 0 | 0 |
| `/clients/` | 0.0002 | 35/35 | 0 | 18.7 мс | 0 | 0 |
| `/vacancies/` | 0.0002 | 7/7 | 0 | 33.3 мс | 0 | 0 |
| `/contacts/` | 0.0004 | 2/2 | 0 | 18.6 мс | 0 | 0 |
| `/policy/` | 0.0004 | 12/12 | 0 | 33.4 мс | 0 | 0 |
| `/kz/` | 0.074 | 33/33 | 0 | 33.5 мс | 0 | 0 |
| `/en/` | 0.0157 | 33/33 | 0 | 35 мс | 0 | 0 |
| `/kz/about/` | 0.0003 | 17/17 | 0 | 18.7 мс | 0 | 0 |
| `/en/information/` | 0.0002 | 15/15 | 0 | 18.7 мс | 0 | 0 |

Ни одного `longtask`, ни одного кадра длиннее 35 мс, ноль «залипших» скрытых
блоков. CLS на `/kz/` (0.074) — **единственная** запись сдвига, снята на
**31-й мс загрузки**, источники — текстовые узлы и `NAV.header-nav` (подмена
шрифта `font-display: swap`), к скроллу и к моушену отношения не имеет; порог
BUILD_SPEC (<0.1) выдержан. Передаю как наблюдение в секцию E, не как находку C.

**Повторный проигрыш при обратном скролле — нет** (MOTION_SPEC §Треб. п.4).
Улика `motion/c5_replay_counters.json`: инструментирован `transitionrun` с
**уникальным ключом на элемент** (не на класс), сценарий вниз → вверх → вниз:

```
/     : 33 .reveal × 2 свойства = 66 событий transitionrun, повторов 0
/kz/  : 66 событий, повторов 0
/en/  : 66 событий, повторов 0
```

Устойчивость к резкому «флику» (колесо 2000px × 8 шагов): сразу после флика
6/8 GIF и 23/33 `.reveal` не догружены, **но ни одного скрытого `.reveal` нет в
видимой области** (страховочный `sweepReveals` из `main.js:160–174` отрабатывает),
а после возврата вверх — 33/33 и 8/8. Самовосстановление подтверждено.

## 3. Жёлтый ховер CTA #EFDD39 — PASS

`#EFDD39` = **`rgb(239, 221, 57)`**. Улика `motion/c2_hover.json`,
скриншоты `motion/hover_*.png`, токен `--c-yellow: #EFDD39` (`01-tokens.css:164`).

| CTA | фон в покое | фон при ховере (замер) | цвет текста при ховере |
|---|---|---|---|
| hero `.btn-primary` «Получить консультацию» | `rgb(59, 142, 235)` | **`rgb(239, 221, 57)`** ✓ | `rgb(18, 46, 86)` (navy `--c-navy`) ✓ |
| хедер `.header-cta` «Оставить заявку» | `rgb(18, 46, 86)` | **`rgb(239, 221, 57)`** ✓ | `rgb(18, 46, 86)` ✓ |
| секционный `.btn-primary` «Посмотреть все» | `rgb(18, 46, 86)` | **`rgb(239, 221, 57)`** ✓ | `rgb(18, 46, 86)` ✓ |

Тайминг ховера кнопок: `transition-property: background-color, color, box-shadow, transform`,
`0.2s`, `ease-in-out` — соответствует §3 «0.2s ease-in-out».
Референс-GIF подтверждает характер: `motion/refgif/ref_hover_sheet.png`
(кадры 1–4 — «Оставить заявку» в хедере и hero-CTA переходят в жёлтый).

Примечание: `border-color` в списке `transition` у `.btn` нет (спека §3
перечисляет его), но **ни один** ховер кнопки его не меняет: `.btn-outline`
в разметке не используется вовсе — 0 вхождений `class="…btn-outline"` во всех
37 HTML вне `<style>` (только мёртвые CSS-правила). Функционального расхождения
нет, находку не выставляю.

Чипы (`§3` «кнопки и чипы»): `transition-property: border-color, background-color`,
`0.2s ease-in-out`, ховер меняет только фон (`rgba(9,26,51,.55) → .75`) —
плавно, `motion/c13_misc.json`.
Круглая кнопка-стрелка (§3): инверсия фона за 0.2s подтверждена пошагово —
`rgb(224,228,233) → rgb(137,151,171) → rgb(48,73,108) → rgb(18,46,86)`
(`motion/c13_misc.json` → `cardArrow.walk`).

## 4. Вращение hero-текстуры ~90s — PASS

Улика `motion/c6_hero_rotation.json`, кадры `motion/hero_t0.png` / `hero_t1.png`
(интервал 12.3 с) и `motion/hero_phase_{0,45,90,180}.png`.

| MOTION_SPEC §4a | Значение в спеке | Значение в сборке |
|---|---|---|
| поворот | `rotate(0deg) → rotate(360deg)` | `@keyframes hero-rotate{from{…rotate(0deg)}to{…rotate(360deg)}}` |
| период | **90s** (диапазон 60–120s) | `animation: hero-rotate 90s linear infinite` → вычислено `animation-duration: "90s"`, Web Animations API `duration: 90000, easing: "linear", iterations: null (∞)` |
| непрерывность/linear | linear, бесшовный цикл | `animation-timing-function: linear`, `iteration-count: infinite`, `playState: "running"` |
| `will-change` | требуется | `will-change: transform` ✓ |
| `transform-origin` | center | `transform-origin: 1440px 1440px` = центр слоя 2880×2880 ✓ |
| только hero | в остальных тёмных секциях статична | второй `.hero-wave-layer` (в `SECTION.section bg-dark section-dark-texture`): `animation-name: "none"`, transform без поворота; на `/information/` `.cta-inline` — тоже `none` |
| отключается reduced-motion | да | при `reduce`: `animation-name: "none"`, `document.getAnimations().length === 0` |

**Два кадра с интервалом (прямой замер угла из матрицы):**
```
t0: matrix(0.984809, 0.173643, -0.173643, 0.984809, -1440, -1008)  → 10.000°
t1: matrix(0.511074, 0.859537, -0.859537, 0.511074, -1440, -1008)  → 59.265°
Δt = 12.308 c, Δугол = 49.265°  →  выведенный период = 360 / (49.265/12.308) = 89.94 c
```
Кадры различаются и попиксельно (`screenshotBytesDiffer: true`).
Ожидание по спеке 90 с — расхождение 0.07 %.

**Углы не оголяются — PASS.** Геометрическая модель (`c6`, «прямоугольник
картинки против углов секции») формально даёт «угол за границей растра» на части
фаз, но это модель, а не наблюдение. Прямой пиксельный замер
(`motion/c7_hero_corners.json`, скрипт `c7_hero_corners.js`): для 10 фаз
поворота считается средняя |разница| пикселей против эталона «текстура выключена»
(`corner_baseline_no_texture.png`) в пяти областях. Ни в одной фазе ни один угол
не падает в 0, т.е. голого угла не возникает:

```
фаза   topLeft  topRight  botLeft  botRight   centre
   0    11.232     3.447    6.123     0.881    0.653
  31    10.545     5.417    4.964     1.693    0.639
  45     9.478     5.412    4.414     2.155    0.631
  90     7.918     8.662    4.131     4.419    0.672
 180     6.035     5.804    5.145     5.724    0.784
 315     6.969     1.015    4.801     0.578    0.304
```
Разброс отражает неравномерность самой иллюстрации (в центре текстура так же
«слабая», 0.3–0.8), а не срез прямоугольника. Визуально подтверждено кропами
`motion/crop_botright_{31,45,135}.png` и `crop_topleft_*.png` — волны идут до
самого угла, прямого шва нет.

## 5. Счётчики — PASS

Улика `motion/c5_replay_counters.json`. Сценарий: вниз → вверх → вниз (повторный вход).

| язык | счётчик | обновлений | длительность | траектория | финал | целевое (из словаря) |
|---|---|---|---|---|---|---|
| ru | 25+ «лет опыта» | 91 | **1500 мс** | `0+ → 2+ → 4+ → 5+ … 25+` | **`25+`** | `value:25, suffix:"+"` ✓ |
| ru | 1000+ «успешно реализованных проектов» | 91 | 1500 мс | `0+ → 74+ → 143+ → 206+ … 999+ → 1000+` | **`1000+`** | `value:1000, suffix:"+"` ✓ |
| ru | 25+ «партнёрств с ведущими мировыми IT-вендорами» | 91 | 1500 мс | как первый | **`25+`** | ✓ |
| kz | те же три | 92 | 1517 мс | монотонно | `25+ / 1000+ / 25+` | `жыл тәжірибе / жоба / серіктестік` ✓ |
| en | те же три | 91 | 1500 мс | монотонно | `25+ / 1000+ / 25+` | `years / projects / partnerships` ✓ |

- §2 «~1.5s»: замерено 1500–1517 мс ✓.
- §2 «ease-out, числа замедляются к финалу»: `easeOutExpo` в `main.js:256`;
  видно по траектории (`74 → 143 → 206` на первых кадрах, к концу `999 → 1000`) ✓.
- §2 «первый вход, один раз»: `updatesAfterFirstRun = 0` для всех трёх счётчиков
  **после полного цикла вниз-вверх-вниз**; `io.unobserve` в `main.js:277` ✓.
- «доходят точно до целевых»: финальная запись — присвоение `target + suffix`
  (`main.js:263`), поэтому это ровно строка из словаря, а не результат округления ✓.
- Без JS отображается уже финальное значение (серверный рендер `25+/1000+/25+`,
  `counterStart.initialText`) — деградация корректная ✓.
- Расположение блока «Мы в цифрах» — главная, как задано `CONTENT_MAP.md:38`
  («анимированные счётчики как на оригинале»). MOTION_SPEC §2 говорит «страница
  О компании», но там же перечисляет значения «в новом сайте: 25+ / 1000+ / 25+» —
  расхождение только в заголовке раздела спеки, не в реализации.

## 6. GIF-иконки — PASS

Улика `motion/c8_gif_icons.json`, кадры `motion/gif_*_a.png` / `_b.png`.

**Файлы (все 7 из MOTION_SPEC §6 на месте, все многокадровые и зациклены):**

| файл | размер | кадров | цикл (NETSCAPE2.0) | длина петли |
|---|---|---|---|---|
| `icon_phone_call.gif` | 44×44 | 41 | да | 5230 мс |
| `icon_services.gif` | 56×56 | 41 | да | 2930 мс |
| `icon_partners.gif` | 56×56 | 41 | да | 2930 мс |
| `icon_certificates.gif` | 56×56 | 41 | да | 2930 мс |
| `icon_about.gif` | 56×56 | 82 | да | 4960 мс |
| `icon_clients.gif` | 56×56 | 51 | да | 3230 мс |
| `icon_form.gif` | 56×56 | 41 | да | 2930 мс |

**Разметка (весь билд, 37 HTML):** 96 `img.lazy-gif[data-src]`,
**0** без `<noscript>`-фолбэка, **0** с несовпадающим `src` в фолбэке
(`missingNoscript: 0`, `mismatchedNoscript: 0`). Телефон в хедере отдан
не лениво, а обычным `<img src="./assets/icons/icon_phone_call.gif">` —
он выше сгиба и анимируется сразу.

**Загрузка при реальном скролле:** `/` 8/8, `/about/` 4/4, `/certificates/` 1/1,
`/clients/` 1/1, `/contacts/` 1/1; у каждого `naturalWidth > 0` и рядом `<noscript>`.

**Анимируются на странице** (две съёмки элемента с интервалом 700 мс,
средняя |разница| пикселей):
```
icon_phone_call.gif   23.698   ✓
icon_about.gif         1.299 / 5.363  ✓
icon_clients.gif      10.254 / 10.898 ✓
icon_services.gif      0 в одной паре кадров → переснято 8 сэмплами за 2.6 с: max 26.729 ✓
icon_partners.gif     11.976  ✓
icon_certificates.gif 28.810  ✓
icon_form.gif         29.874  ✓
```
(Нулевая разница у `icon_services` в первой паре — совпадение одинаковых кадров
петли, а не отсутствие анимации; переснято.)

## 7. prefers-reduced-motion — PASS по всему скролл/декор-моушену (остаток см. C-3)

Улика `motion/c11_reduced_motion.json`, 8 страниц (`/`, `/information/`, `/about/`,
`/certificates/`, `/clients/`, `/contacts/`, `/kz/`, `/en/`) при эмулированном
`reducedMotion: 'reduce'`, каждая — до и после полного скролла, плюс контроль без эмуляции.

| проверка | при `reduce` | контроль (без) |
|---|---|---|
| класс `js-motion` на `<html>` | **не навешивается** (`false` на всех 8) | `true` |
| `.reveal` opacity | **`["1"]`** — единственное значение на всех страницах, ещё **до** скролла | 0 → 1 по мере входа |
| `.reveal` невидимых | **0** | — |
| `document.getAnimations()` | **`[]`** (0 анимаций) | 2: `hero-rotate` (90000 мс), `scroll-blink` (700 мс) |
| hero-текстура | `animation-name: "none"`, `transition-duration: 0s`, при этом `opacity .45` и картинка на месте | `hero-rotate 90s` |
| индикатор-мышка `::before` | `animation-name: "none"` | `scroll-blink 0.7s` |
| `html { scroll-behavior }` | **`auto`** | `smooth` |
| `.nav-dropdown` | `transition: none`, opacity скачком в 1 | 0.2s fade |
| `.dialog-overlay` | `transition-duration: 0s` | 0.2s |
| счётчики | значение сразу финальное; MutationObserver зафиксировал ровно **3** записи (по одной на счётчик, текст `25+` / `1000+` / `25+` = целевой), промежуточных тиков нет | 91 обновление за 1.5 с |

Ветка кода: `main.js:17` читает `matchMedia('(prefers-reduced-motion: reduce)')`,
`initMotion()` выходит до навешивания `js-motion` (`main.js:133`), `animate()`
в счётчиках сразу пишет финал (`main.js:265`).

Остаток (модалка/лайтбокс/мобильное меню/шеврон) — см. **C-3**.

## 8. Дропдауны открываются/закрываются плавно — PASS (см. C-2 по длительности)

Открытие по hover (`main.js:48–51`, ветка `matchMedia('(hover: hover) and (pointer: fine)')`),
белая панель со скруглением 18px и тенью, `translateY(-6px) → translateY(0)` +
fade, `ease-out`. Замеры opacity см. C-2. `aria-expanded` переключается.

## 9. Сверка с референсами `design_assets/animations/*.gif` — PASS

`motion/refgif/ref_hover_sheet.png` — контакт-лист 12 кадров
`zbs_hover_menu_interactions.gif` (1316×915, 8.6 с). Совпадает: жёлтый
ховер обеих CTA («Оставить заявку» в хедере и в hero), белая дропдаун-панель
со скруглением и тенью, подсветка карточки услуг под курсором. Референс
`zbs_scroll_entrances.gif` — характер входа (масштаб + проявление снизу) совпадает
с записями `motion/video/scroll_*.webm`.

## 10. Прочее §5 / §7 — PASS

Улика `motion/c13_misc.json`.

| MOTION_SPEC | Спека | Сборка |
|---|---|---|
| §5 индикатор-мышка | `blink 0.7s ease infinite` | `animation: scroll-blink .7s ease infinite`; вычислено `duration "0.7s"`, `timing "ease"`, `iteration-count "infinite"`, Web Animations `duration: 700, playState: "running"` ✓ |
| §7 плавный скролл к якорям | `scroll-behavior: smooth` либо JS | вычислено `scroll-behavior: "smooth"`; клик по `a[href="#main"]` даёт траекторию `860 → 620 → 497 → 359 → 287 → 201 → 156 → 119` (анимировано, не скачком) ✓ |
| §7 хедер-«пилюля» fixed | остаётся при скролле, без схлопывания | `.site-header { position: fixed; top: 12px; z-index: 500 }`; `rect.top = 12` и при `scrollY = 0`, и при `scrollY = 2494` ✓ |

---

# Наблюдения вне статуса (для сведения строителю и другим секциям)

1. **`will-change: opacity, transform` остаётся на всех 33 `.reveal` навсегда** —
   `08-motion.css:18` не снимается после `.is-visible`. Это 33 постоянных
   композитных слоя на главной. Секция E (перф) уже зелёная, поэтому статус не
   выставляю, но снимать `will-change` после проигрыша — дешёвая оптимизация.
2. **Утечка CSS-комментария в собранный стиль (не моушен, но найдено рядом с ним).**
   `minifyCss()` в `build.js` рвёт комментарий из `09-utilities.css` на
   последовательности `*attributes*/` (внутри комментария есть `*/`), из-за чего
   в бандл после моушен-блока попадает сырой текст:
   `` …animation:none !important}}`<style>` elements parsed from markup,not the CSSOM property-setter API. ====== */ .u-mt-10{margin-top:10px}… ``
   Парсер CSS съедает этот мусор вместе со следующим правилом как прелюдию
   селектора — **правило `.u-mt-10{margin-top:10px}` теряется**. Проверяется:
   поиск строки `parsed from markup` в `dist/index.html`. Это секция B/E,
   передаю как наблюдение.
3. **CLS на `/kz/` = 0.074** — единственная запись, t = 31 мс, источник
   `font-display: swap` (текстовые узлы + `NAV.header-nav`). Порог <0.1 выдержан,
   но это наибольший показатель по сайту; в секцию E.
4. **`.btn-outline` — мёртвый CSS:** 0 вхождений в разметке всех 37 HTML.
5. **Под `prefers-reduced-motion` ховер-lift карточек начинает работать** —
   побочный эффект C-1. После починки C-1 стоит перепроверить, что при `reduce`
   подъём либо остаётся (он не вестибулярный), либо осознанно глушится.

---

# Как воспроизвести

```bash
cd "/Users/alexandrmakhovikov/Claude Workspace/Coding Projects/zbs_site"
PORT=8137 node scripts/serve.js &
node docs/review_evidence/round6/scripts/c1_entrance_static.js
node docs/review_evidence/round6/scripts/c2_hover_conflict.js
node docs/review_evidence/round6/scripts/c3_card_lift_sweep.js
node docs/review_evidence/round6/scripts/c4_scroll_video.js
node docs/review_evidence/round6/scripts/c5_replay_counters.js
node docs/review_evidence/round6/scripts/c6_hero_rotation.js
node docs/review_evidence/round6/scripts/c7_hero_corners.js
node docs/review_evidence/round6/scripts/c8_gif_icons.js
node docs/review_evidence/round6/scripts/c9_gif_visibility.js
node docs/review_evidence/round6/scripts/c10_lazygif_repro.js
node docs/review_evidence/round6/scripts/c11_reduced_motion.js
node docs/review_evidence/round6/scripts/c12_reduced_leftovers.js
node docs/review_evidence/round6/scripts/c13_misc_motion.js
```
Все скрипты только читают `dist/` и пишут в `docs/review_evidence/round6/motion/`.
