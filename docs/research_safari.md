# Почему сайт «мёртв» в настоящем Safari — исследование (без изменений в коде)

Дата: 2026-07-30. Роль: исследователь — код не менялся, это отчёт с гипотезами и
способами проверки. Контекст и предыдущие раунды расследования: `CLAUDE.md`
(корень репо), особенно раздел про round 8/9/10 (`BLOCKER-IMG`/`IMG2`/`IMG3`) —
там уже установлено, что под `file://` реальная причина «нет ни одной картинки»
была найдена и исправлена (round 9: сломанный dual-shipping `data-src`/`<noscript>`
механизм ленивой загрузки). Но **текущий отчёт заказчика — уже не про `file://`,
а про `http://localhost:8123`**, и именно этот сценарий проект прежде **не
проверял в настоящем Safari.app** (round 10 прямо это признаёт: «this project
has no way to drive real Safari.app under automation»). Этот документ закрывает
именно этот пробел.

## Главный вывод заранее

Симптом («не грузятся картинки И не работает весь JS, при этом CSS и разметка
видны») почти идеально описывается одной, хорошо задокументированной
Safari-специфичной особенностью: **Safari, в отличие от Chrome и Firefox,
применяет CSP-директиву `upgrade-insecure-requests` даже к `localhost`**,
апгрейдя каждый `http://localhost:8123/...`-запрос до `https://localhost:8123/...`
— а на этом порту никакого TLS-листенера нет (`scripts/serve.js` поднимает
голый `http.createServer`). Результат: **все** подресурсы страницы (скрипт,
картинки) синхронно проваливаются с ошибкой соединения, а инлайновые `<style>`
и HTML продолжают отображаться (они не являются отдельными запросами) — это
объясняет и «нет картинок», и «не работает вообще ничего из JS» одновременно,
и объясняет, почему в Chrome (который считает `localhost` доверенным
источником и не апгрейдит его) всё работает.

**Важная развилка, которую нужно закрыть первым делом (см. чек-лист ниже):**
если тот же симптом воспроизводится и на **боевом** `https://` домене (GitHub
Pages), а не только на `file://`/`http://localhost`, эта гипотеза
автоматически снимается — на `https` источнике `upgrade-insecure-requests`
не делает ничего (там нечего апгрейдить), и надо переходить к гипотезам
№2+. Судя по формулировке задачи, заказчик проверял именно локальную
раздачу — значит, гипотеза №1 подходит по всем фактам, но это стоит
подтвердить явным вопросом заказчику, а не считать доказанным.

---

## Ранжированные гипотезы

### 1. (Наиболее вероятно) CSP `upgrade-insecure-requests` апгрейдит `http://localhost` → `https://localhost`, TLS-порта нет → все подресурсы падают

**Обоснование и что видно в коде.**

`src/templates/layout.js`, функция `buildCSP()` (строки 38–52), включает
директиву безусловно в `dist/` (`emitCsp: true` для основного билда,
`build.js` строка 482):

```js
// src/templates/layout.js:41-51
return [
  "default-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  `style-src 'self' 'sha256-${hash}' ${extraHashes.join(' ')}`.trim(),
  "script-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests"
].join('; ');
```

Проверено напрямую в собранном `dist/index.html`:

```
Content-Security-Policy: default-src 'self'; img-src 'self' data:; font-src 'self';
style-src 'self' 'sha256-...' 'sha256-...'; script-src 'self'; base-uri 'self';
form-action 'self'; object-src 'none'; upgrade-insecure-requests
```

Локальный dev-сервер (`scripts/serve.js:47`) — обычный `http.createServer`,
**без TLS**, слушает `127.0.0.1:8123` только по HTTP:

```js
// scripts/serve.js:47-51
const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  ...
```

Каждая страница подключает единственный внешний ресурс —
`<script src="./assets/js/site.js" defer>` (`layout.js:233`) — плюс десятки
`<img src="./assets/...">` (подтверждено в `dist/index.html`, 45 картинок на
главной). Если Safari апгрейдит их до `https://localhost:8123/...`, TCP/TLS
до несуществующего HTTPS-листенера на 8123 не установится — картинки не
загрузятся, `site.js` не загрузится и не выполнится **синхронно и одинаково**,
что бьёт один-в-один с отчётом заказчика («не грузятся картинки И не работает
весь интерактив»).

**Внешние источники, подтверждающие именно это поведение Safari:**

- **WebKit Bugzilla #250776** — «Content-Security-Policy
  `upgrade-insecure-requests` should not be applied to localhost», заведён в
  январе 2023, статус **NEW** (не исправлен на момент этого исследования).
  Комментарии разработчиков WebKit: команда сознательно **не считает
  localhost изначально безопасным** («handle localhost as insecure», в
  отличие от Chrome/Firefox, которые считают `http://localhost` secure
  context по умолчанию).
  https://bugs.webkit.org/show_bug.cgi?id=250776
- **WebKit Bugzilla #171934** — «Don't treat loopback addresses (127.0.0.0/8,
  ::1/128, localhost, .localhost) as mixed content», заведён в 2017, статус
  **NEW**. Обсуждение объясняет затор: часть мейнтейнеров WebKit хочет сперва
  реализовать Private Network Access, и только потом разрешать доверие к
  loopback — «courier/egg problem», фикса нет.
  https://bugs.webkit.org/show_bug.cgi?id=171934
- **WebKit Bugzilla #218627** — «Introduce preference not to treat localhost
  and .localhost as mixed content» (предлагался частичный/opt-in фикс).
  https://bugs.webkit.org/show_bug.cgi?id=218627
- **Chrome, для контраста**: у Chromium есть отдельный шипнутый intent
  «Treat `http://localhost` as a secure context» — именно поэтому в Chrome
  тот же `upgrade-insecure-requests` не трогает `localhost`.
  https://chromestatus.com/feature/6269417340010496 ,
  https://groups.google.com/a/chromium.org/g/blink-dev/c/RC9dSw-O3fE
- **Независимые репродукции той же самой картины «сайт мёртв в Safari из-за
  upgrade-insecure-requests + localhost»:**
  - Drupal.org issue #3436735 — «upgrade-insecure-requests CSP directive
    prevents site loading in Safari»:
    https://www.drupal.org/project/nuxtify/issues/3436735
  - DFINITY dev forum — «If your local development environment isn't working
    on safari» — описывает точно тот же механизм (`http://localhost`
    автоматически редиректится/апгрейдится на `https://localhost` только в
    Safari) и тот же фикс (убрать директиву для дев-окружения):
    https://forum.dfinity.org/t/if-your-local-development-environment-isnt-working-on-safari/25295
  - MDN, справочная страница по самой директиве (для контекста механизма):
    https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/upgrade-insecure-requests

**Как проверить за 1–2 минуты.**

Самый быстрый тест — сравнить с `dist-offline/`, который уже **не** содержит
`<meta http-equiv="Content-Security-Policy">` вообще (см. `build.js`,
`build({ outDir: DIST_OFFLINE, emitCsp: false, ... })`, строка 483, и
`layout.js`'s `emitCsp` флаг). Если раздать `dist-offline/` тем же
`scripts/serve.js` (или просто открыть `dist-offline/index.html` двойным
кликом) в том же Safari — и сайт заработает — это прямое подтверждение.
Либо, не трогая код репозитория: попросить заказчика открыть
Safari → Develop → Show Web Inspector → вкладка Network на
`http://localhost:8123/` и посмотреть, есть ли там запросы к
**`https://localhost:8123/...`** (обратите внимание на схему — это и есть
апгрейд) со статусом ошибки/отменён. Ещё проще — вкладка Console обычно прямо
пишет что-то вроде `Failed to load resource: The certificate for this server
is invalid` или `A server with the specified hostname could not be found` /
`could not connect to the server` для апгрейженного https-URL.

**Как чинить (не делал — только предложение).**

- Для локальной раздачи/ревью — не эмитить `upgrade-insecure-requests` (или
  вообще CSP `<meta>`) точно так же, как уже сделано для `dist-offline/`:
  можно завести третий режим сборки специально «для http-ревью» с
  `emitCsp:false`, либо просто использовать уже существующий `dist-offline/`
  для локальных проверок вместо `dist/`.
- На боевом GitHub Pages (`https://...`) эта директива **безвредна и не
  нужна к удалению** — там всё уже `https`, апгрейдить нечего, проблема
  чисто дев-серверная. Так что фикс точечный: не трогать `dist/`, только
  локальный workflow.
- Долгосрочная альтернатива — поднять локальный dev-сервер по настоящему
  HTTPS с самоподписанным сертификатом (сложнее, не обязательно для
  диагностики).

---

### 2. (Средне-низко) Устаревшая версия Safari не поддерживает `@container`/`image-set()` без префикса — но это НЕ объясняет полную смерть сайта

`src/styles/03-header.css` использует `container-type: inline-size` (строка
26) и `@container (max-width: ...)` (строки 215/219/222) для адаптивности
шапки. `04-hero.css` использует непрефиксованный `image-set()` (строки 139,
143, 148, 442) без `-webkit-image-set()`-фолбэка.

- `@container` — поддержка в Safari с версии **16** (сентябрь 2022).
- Непрефиксованный `image-set()` в фоновых изображениях — Safari **16.4**
  (март 2023); до этого нужен `-webkit-image-set()`. Источник:
  caniuse `background-image: image-set()` https://caniuse.com/mdn-css_properties_background-image_image-set
- `requestIdleCallback` (используется в `main.js:223-224` и `468`) появился в
  Safari только в **17.4** (март 2024) — но код уже защищён проверкой
  `'requestIdleCallback' in window` (см. код ниже), так что при отсутствии
  API просто используется `setTimeout` — это НЕ может уронить скрипт целиком.

```js
// src/js/main.js:223-227
if ('requestIdleCallback' in window) {
  window.requestIdleCallback(reveal, { timeout: 1500 });
} else {
  window.setTimeout(reveal, 200);
}
```

**Почему рейтинг ниже, чем у гипотезы №1:** ни одна из этих CSS-фич не
объясняет «нет картинок» (эти правила касаются только фонового узора-волны в
hero, декоративного, а не 45 content-`<img>`) и уж тем более не объясняет
«не работает НИ ОДИН JS-интерактив» — при неподдерживаемом свойстве браузер
просто игнорирует конкретное правило CSS, остальной стиль и весь JS
продолжают работать штатно. Это может дать локальные визуальные дефекты
(шапка не подстраивается на узких экранах, волна-текстура не рисуется), но
не «мёртвый сайт целиком». Также сам код `main.js` заметно аккуратен: везде,
где используется API с неполной поддержкой (`requestIdleCallback`,
`IntersectionObserver`), стоит `feature-detection`-гвард — не найдено ни
одного необёрнутого использования `?.`, `??`, `Array.at`, `Object.hasOwn`,
`structuredClone`, `URL.canParse`, `dialog.showModal()` (модалки на сайте —
обычные `<div class="dialog-overlay">`, не нативный `<dialog>`).

**Как проверить:** попросить у заказчика версию Safari/macOS (Safari → О
Safari). Если версия достаточно новая (Safari 16.4+/17.4+), эта гипотеза
снимается автоматически.

**Как чинить, если подтвердится:** добавить `-webkit-image-set()` как
фолбэк перед непрефиксованным `image-set()` в `04-hero.css` (безопасно,
браузер использует последнее валидное объявление, которое понимает); для
`@container` фолбэк сложнее (потребует `@supports not (container-type:
inline-size)` с альтернативной адаптивной раскладкой шапки на медиа-запросах).

---

### 3. (Средне-низко) Расширения/настройки приватности Safari блокируют весь скрипт как «трекер»

Safari (особенно с Intelligent Tracking Prevention и популярными
приватность-расширениями вроде 1Blocker/AdGuard/Wipr) иногда полностью рвёт
исполнение скриптов на странице по эвристике, если, например, в системе
включена жёсткая политика контент-блокировки или стоит корпоративный MDM-
профиль с ограничениями. Сайт не делает внешних запросов (`script-src
'self'`, `img-src 'self' data:'`), так что классическая причина
(блокировка стороннего трекера) тут неприменима — но полный контент-блокер
или включённый Lockdown Mode иногда блокирует `defer`-скрипты пессимистично.
Это не подтверждено внешними источниками применительно именно к этому
случаю — включено как гипотеза-чеклист, а не как основная версия.

**Как проверить:** попросить заказчика открыть тот же URL в Safari **Private
Window** (Cmd+Shift+N) — приватные окна по умолчанию отключают многие
расширения — или временно выключить расширения через Safari → Settings →
Extensions. Также проверить, не включён ли **Lockdown Mode** (Settings →
Privacy & Security) — при этой урезанной модели браузер сознательно
отключает часть Web API.

---

### 4. (Низкая) JavaScriptCore иначе парсит хендмейд-минифицированный `site.js`, чем V8, и падает с `SyntaxError` в самом начале файла

`build.js`'s `minifyJs()` (строки 325–411) — собственный посимвольный
токенизатор без сторонних библиотек. Билд-скрипт **проверяет только
синтаксическую валидность через Node's `vm.Script`** (строки 198–202):

```js
// build.js:198-202
try {
  new (require('vm').Script)(jsMin, { filename: `${label}/assets/js/site.js (minified)` });
} catch (err) {
  throw new Error(`minifyJs() produced invalid JS — aborting build: ${err.message}`);
}
```

Node использует **V8** — тот же движок, что в Chrome/Chromium. Значит, эта
проверка **никогда не поймает** код, который валиден в V8, но невалиден (или
ведёт себя иначе) в **JavaScriptCore** (движок Safari). Общих
задокументированных публично «списков расхождений синтаксического парсинга
JSC vs V8 на минифицированном, но валидном ES коде» не нашлось — расхождения
между движками в основном касаются производительности/lazy-parsing, а не
поддержки синтаксиса (оба реализуют актуальный ECMAScript и для стандартного
синтаксиса ведут себя идентично). Ручной аудит `minifyJs()` и его вывода
(`dist/assets/js/site.js`) не выявил типичных ASI-ловушек:

- построчный collapse whitespace **сохраняет** символ `\n`, если исходный
  прогон whitespace содержал перевод строки (строки 396–404 в `build.js`) —
  то есть все точки, где ASI могла сработать в исходнике, сохраняют свой
  разделитель;
  - строки/регексы копируются посимвольно verbatim, не сканируются на
    комментарии — не может «съесть» URL внутри строки как комментарий;
  - в `main.js` не используются `` ` `` (template literals) вне комментариев,
    нет стрелочных функций, `let`/`const` используется по минимуму (1 `let` на
    весь файл) — код написан в подчёркнуто консервативном ES5-стиле, что снижает
    шанс парсер-специфичных сюрпризов.

**Рейтинг низкий**, потому что: (а) гипотеза №1 полностью и куда более
экономно объясняет оба симптома сразу; (б) ручной аудит минификатора и его
вывода не выявил ничего подозрительного; (в) нет прямых внешних источников,
подтверждающих именно такой класс расхождений на обычном ES5/ES2015-коде.
Не исключается полностью — если гипотеза №1 будет опровергнута, эта
поднимается по приоритету.

**Как проверить:** в Safari Web Inspector → Console — если это причина, там
будет конкретный `SyntaxError` с номером строки/столбца прямо на верхнем
уровне, ещё до любого лога от `init()`. Так же можно взять
`dist/assets/js/site.js` и вставить его текст прямо в консоль Safari
(`Develop → Show JavaScript Console`, вставить код, Enter) — если он
воспроизводимо бросает ошибку там же, где не бросает в консоли Chrome,
гипотеза подтверждена напрямую.

**Как чинить, если подтвердится:** для конкретной находки — точечно
патчить `minifyJs()` под этот кейс; в целом — рассмотреть замену
самописного минификатора на `esbuild`/`terser` (широко протестированы против
обоих движков), либо вообще не минифицировать JS (файл маленький, ~14 KB
до минификации).

---

### 5. (Очень низкая) CSP `style-src` sha256-хеш не совпадает под Safari → блокируется инлайновый `<style>`

`buildCSP()` вычисляет `sha256` от **точного** текста CSS (`layout.js:39`,
`crypto.createHash('sha256').update(cssContent, 'utf8')`) и вставляет как
`'sha256-...'` источник в `style-src`. Спецификация CSP3 требует, чтобы хеш
вычислялся браузером по **байт-в-байт идентичному** содержимому тега
(включая пробелы/переводы строк) — это единый алгоритм, одинаковый во всех
браузерах (не Safari-специфичный шаг). Раз HTML генерируется одним и тем же
`build.js` для всех браузеров и в файле нет per-request рандомизации,
несовпадение хеша маловероятно и, если бы оно было, ломало бы CSS
одинаково и в Chrome — а Chrome работает штатно. Кроме того, даже если бы
`style-src` заблокировал инлайн-стиль, это никак не объясняет, почему падает
`script-src`/`img-src` — это независимые директивы. **Практически исключено**
как объяснение текущего симптома, оставлено в отчёте только потому, что было
явно запрошено к проверке.

**Как проверить:** Safari Web Inspector → Console — при реальном hash-
mismatch там будет характерное сообщение вида «Refused to apply inline
style because it violates the following Content Security Policy directive:
style-src ...». Если такого сообщения нет — гипотеза снята.

---

### 6. (Историческая, уже закрыта проектом) Разное поведение `<meta>` CSP `'self'` на `file://` (null origin) в Safari

Именно это подозревалось в раунде 8 расследования (см. `CLAUDE.md`,
абзац «Round 8 (BLOCKER-IMG)») — и было **опровергнуто** там же
контролируемым A/B-тестом (CSP-мета то есть, то вручную вырезана — на
Chromium и Playwright-WebKit результат байт-в-байт идентичен, 0 отличий).
Настоящая причина «нет картинок под `file://`» оказалась не в CSP, а в
устройстве lazy-loading (round 9), которое к текущему моменту уже
исправлено (`data-src`/`<noscript>`-механизм полностью удалён, все `<img>`
получают реальный `src` + нативный `loading="lazy"` прямо в разметке). Этот
пункт оставлен только для полноты картины — раз симптом воспроизводится и
под `http://localhost`, а не только под `file://`, он не объясняется этой
уже закрытой линией расследования; реальный подозреваемый для http-кейса —
гипотеза №1 (тоже CSP, но другой механизм: `upgrade-insecure-requests`, не
`'self'`-резолюция для null origin).

---

## Итоговая таблица

| # | Гипотеза | Вероятность | Объясняет ОБА симптома сразу? | Подтверждена внешне? |
|---|---|---|---|---|
| 1 | `upgrade-insecure-requests` апгрейдит `http://localhost` → `https`, TLS нет | **Высокая** | Да | Да (WebKit Bugzilla ×3, Chrome intent, 2 независимые репродукции) |
| 2 | Старая версия Safari не тянет `@container`/`image-set()` | Средне-низкая | Нет (частичная деградация, не смерть) | Да (caniuse), но не по симптому целиком |
| 3 | Расширение/Lockdown Mode блокирует скрипты | Средне-низкая | Да, если сработает | Нет прямых источников под этот кейс |
| 4 | JavaScriptCore иначе парсит минифицированный `site.js` | Низкая | Да, если сработает | Нет прямых источников; ручной аудит кода ничего не нашёл |
| 5 | `style-src` sha256-хеш не совпадает в Safari | Очень низкая | Нет (не объясняет JS/img) | Нет (алгоритм браузер-агностичен) |
| 6 | `'self'` на `file://` null origin (round 8) | Уже опровергнута проектом | — | — (собственные A/B-данные проекта) |

---

## Что уже видно прямо в коде (цитаты)

- `src/templates/layout.js:50` — `"upgrade-insecure-requests"` включена
  безусловно для `dist/` (главная зацепка гипотезы №1).
- `build.js:482-483` — `dist/` собирается с `emitCsp: true`, `dist-offline/`
  — с `emitCsp: false`; последний уже сейчас не содержит директиву и годится
  как быстрый A/B-тест.
- `scripts/serve.js:47` — dev-сервер поднят как голый `http.createServer`,
  TLS отсутствует физически, апгрейженный `https://localhost:8123` запрос
  гарантированно ни во что не попадёт.
- `src/templates/layout.js:233` — единственный `<script>`-тег на странице,
  `defer`, тот самый ресурс, что первым падает при апгрейде схемы.
- `src/js/main.js:223-227` и `:253-257` — `requestIdleCallback`/
  `IntersectionObserver` уже защищены `feature-detection`, не могут уронить
  скрипт в старом Safari сами по себе.
- `src/styles/04-hero.css:139,143,148,442` — непрефиксованный `image-set()`
  без `-webkit-`-фолбэка (гипотеза №2, декоративный элемент, не критично).
- `build.js:198-202` — синтаксическая проверка минифицированного JS идёт
  через V8 (Node `vm.Script`), не через JavaScriptCore — слепая зона для
  гипотезы №4.

---

## Чек-лист для заказчика (3–5 шагов, ~1 минуту)

Чтобы получить точный текст ошибки прямо из консоли Safari — без
скринкастов, без второго Мака, без ничего лишнего:

1. **Включить меню разработчика** (один раз): Safari → Settings (⌘,) →
   вкладка **Advanced** → включить **«Show features for web developers»**
   (в Safari до 16.4 пункт называется «Show Develop menu in menu bar»).
2. Открыть проблемную страницу (`http://localhost:8123/` или боевой URL).
3. В новом верхнем меню **Develop** выбрать **Show JavaScript Console**
   (или ⌥⌘C) — откроется Web Inspector сразу на вкладке Console.
4. Обновить страницу (⌘R) при открытом Инспекторе — так видно ошибки
   именно первой загрузки, а не только те, что случились после.
5. Прислать скриншот или текст (можно выделить всё в панели Console и
   скопировать) — особенно важно, если там упоминается **`https://
   localhost`** (без вашего ведома, с «s») в любой строке — это прямое
   подтверждение гипотезы №1. Также стоит заглянуть на вкладку **Network**
   рядом с Console: отфильтровать по `site.js`, посмотреть колонку "URL" —
   если там `https://`, а открывали вы `http://`, вопрос закрыт.

Если пункт 1 недоступен (управляемый/MDM Mac) — можно включить те же флаги
из терминала (`safaridriver --enable`, может потребовать пароль
администратора при первом запуске) и это включит Develop-меню как побочный
эффект, согласно официальной документации Apple
(https://developer.apple.com/documentation/safari-developer-tools/macos-enabling-webdriver).

---

## Источники (полный список)

- WebKit Bugzilla #250776 — CSP `upgrade-insecure-requests` should not apply
  to localhost: https://bugs.webkit.org/show_bug.cgi?id=250776
- WebKit Bugzilla #171934 — Don't treat loopback addresses as mixed content:
  https://bugs.webkit.org/show_bug.cgi?id=171934
- WebKit Bugzilla #218627 — preference not to treat localhost as mixed
  content: https://bugs.webkit.org/show_bug.cgi?id=218627
- Chrome Platform Status — Treat `http://localhost` as a secure context:
  https://chromestatus.com/feature/6269417340010496
- Chromium blink-dev intent thread (то же самое):
  https://groups.google.com/a/chromium.org/g/blink-dev/c/RC9dSw-O3fE/m/E3_0XaT0BAAJ
- Drupal.org #3436735 — upgrade-insecure-requests prevents site loading in
  Safari: https://www.drupal.org/project/nuxtify/issues/3436735
- DFINITY forum — local dev environment not working on Safari:
  https://forum.dfinity.org/t/if-your-local-development-environment-isnt-working-on-safari/25295
- MDN — CSP `upgrade-insecure-requests` directive:
  https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/upgrade-insecure-requests
- caniuse — `background-image: image-set()`:
  https://caniuse.com/mdn-css_properties_background-image_image-set
- caniuse — `requestIdleCallback`: https://caniuse.com/requestidlecallback
  (плюс MDN browser-compat-data issue о фактическом статусе в Safari 17.4:
  https://github.com/mdn/browser-compat-data/issues/24573)
- caniuse — `fetchpriority` (не используется в этом проекте, проверено —
  0 вхождений в `dist/index.html`, оставлено для полноты):
  https://caniuse.com/mdn-html_elements_img_fetchpriority
- Apple Developer Docs — WebDriver / включение Develop-меню:
  https://developer.apple.com/documentation/safari-developer-tools/webdriver
  https://developer.apple.com/documentation/safari-developer-tools/macos-enabling-webdriver
  https://support.apple.com/guide/safari/use-the-developer-tools-in-the-develop-menu-sfri20948/mac
- content-security-policy.com — CSP hash whitespace-sensitivity (справочно
  для гипотезы №5): https://content-security-policy.com/hash/

---

## Что делать дальше (не выполнено, только рекомендация)

1. Задать заказчику ОДИН уточняющий вопрос до дальнейшей отладки:
   воспроизводится ли то же самое на боевом `https://`-адресе (не на
   `file://`/`localhost`)? Ответ сразу подтверждает или снимает гипотезу №1.
2. Параллельно — получить у заказчика: (a) точную версию Safari/macOS,
   (b) текст из Console по чек-листу выше. Этого обычно достаточно, чтобы
   закрыть вопрос без дальнейших догадок.
3. Если гипотеза №1 подтвердится — почти наверняка это не «баг сайта» в
   смысле продакшена, а артефакт локального ревью-воркфлоу; фикс — не
   отдавать `upgrade-insecure-requests` (или всю CSP `<meta>`) при локальной
   раздаче, аналогично уже существующему `dist-offline/`.
