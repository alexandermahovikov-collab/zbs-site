# Security / hardening

Zerde Business Solutions sells cybersecurity integration services, so the site itself is held to a stricter-than-usual bar for a static brochure site. This document records what is implemented in the static build, what a production server should add (GitHub Pages cannot set custom response headers), and the results of a self-audit against the applicable parts of BUILD_SPEC §7a.

## 1. Content-Security-Policy

Delivered via `<meta http-equiv="Content-Security-Policy">` on every page (see `src/templates/layout.js`):

```
default-src 'self';
img-src 'self' data:;
font-src 'self';
style-src 'self';
script-src 'self';
base-uri 'self';
form-action 'self';
object-src 'none';
upgrade-insecure-requests
```

Notes:

- **No external origins anywhere.** `default-src 'self'` alone would block all third-party fetches; the only broadening is `img-src ... data:` (needed for nothing at the moment, kept as a safe, narrow allowance if a future inline SVG data-URI is needed).
- **`style-src 'self'`, no `unsafe-inline` (tightened in review round 2, M10)**: round 1 shipped with `style-src 'self' 'unsafe-inline'` to cover ~40 static `style="..."` attributes scattered across the templates (one-off spacing/max-width/color tweaks). Review round 1 correctly pointed out that on a security vendor's own site, "we could remove it but didn't bother" is exactly the gap between an A and an A+ — so every one of those 40 declarations was moved into a named utility class in `src/styles/09-utilities.css` (loaded last in the CSS bundle so a single-purpose class reliably wins the cascade), and the directive was tightened. This wasn't a nonce/hash exercise (still correctly rejected — a nonce baked into a static file isn't a nonce) — it was simply moving static values from `style=""` to `class=""`, something that's always possible for values that don't depend on runtime data (which none of them did). Runtime JS (`src/js/main.js`) still uses `element.style.property = value` in a couple of places (the mobile nav-group toggle now uses `classList.toggle()` instead, but e.g. the request form's error-state styling is class-driven too) — none of that goes through the CSSOM in a way `style-src` restricts; the directive only governs `style` *attributes* parsed from markup and `<style>` elements, not individual property assignment via the CSSOM API.
- **`script-src 'self'`**: only `assets/js/site.js` runs, no inline `<script>` tags, no `eval`, no `Function()`. This directive alone blocks injected `<script>` tags and inline event handlers even without `unsafe-inline` being present (it's absent, so inline JS is blocked).
- **No `frame-ancestors` in the meta tag.** Per the CSP spec, `frame-ancestors`, `sandbox`, and `report-uri`/`report-to` are only honored when delivered via a real HTTP response header — a `<meta>` delivery is silently ignored **and produces a console warning** in every Chromium/Firefox build tested. Since BUILD_SPEC also requires zero console warnings on every page, keeping `frame-ancestors` in the meta tag would fail that bar for a directive that doesn't even work there. It is instead documented below as a required production header.

## 2. Headers GitHub Pages cannot set (production server config)

GitHub Pages serves static files with a fixed header set and does not allow custom response headers. If/when this site moves to a server Zerde controls (or Cloudflare in front of Pages), apply:

**nginx**
```nginx
add_header X-Frame-Options "DENY" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "geolocation=(), microphone=(), camera=(), payment=()" always;
add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
add_header Content-Security-Policy "default-src 'self'; img-src 'self' data:; font-src 'self'; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests" always;
```

**Cloudflare (Transform Rules / Workers)** — same header set as above, added as response headers; Cloudflare in front of GitHub Pages is the simplest path to get `frame-ancestors`/HSTS/X-Frame-Options live without leaving Pages.

**TLS**: GitHub Pages already serves over TLS 1.3 with a modern cipher suite by default (Fastly edge). For a future dedicated host: TLS 1.3 only (disable 1.0/1.1/1.2 if the vendor's device support allows), HSTS with `preload` submitted to hstspreload.org, and modern AEAD cipher suites only (no CBC/RC4).

## 3. XSS review

`src/js/main.js` was written and re-checked with a single rule: **never assign to `innerHTML`/`outerHTML`, never call `eval()`/`new Function()`/`setTimeout(string)`**. Verified:

```
grep -n "innerHTML\|outerHTML\|eval(\|new Function\|document.write" src/js/main.js
```
→ no matches.

Where the JS does inject dynamic-looking content, it always uses safe DOM APIs:
- Lightbox image swap: `imgEl.src = item.src` (a URL string baked into a build-time `data-gallery` JSON attribute, not user input) and `captionEl.textContent = item.caption` — `textContent`, not `innerHTML`.
- Counters: `el.textContent = value + suffix` — text node only.
- Form errors: `errorEl.textContent = message` — text node only.
- The request form **never reflects the value the user typed anywhere in the DOM** — on successful "submission" it only reveals a static, build-time success message (`data-form-success` block whose text comes from the content dictionary, not from the form). The name/phone values are read only to validate them client-side and are discarded; nothing is stored, logged, or sent anywhere (`// PROD TODO: подключить бэкенд формы`).
- No `postMessage` listeners, no `document.domain` use, no dynamic `<script>` injection.

All template-generated HTML (`src/templates/*.js`, `src/pages/*.js`) escapes every text value through `esc()`/`escAttr()` (`&`, `<`, `>`, `"`, `'`) before interpolating into the HTML string — including every string sourced from the content JSON dictionaries. The one exception is vendor "modal" long-form text, which is still passed through `esc()` per-paragraph (see `checkList`/`textToParagraphs` usage) — never raw-interpolated.

## 4. Sensitive-data exposure check (dist/ and the zip)

Checked for anything that shouldn't ship:

- `grep -r` for `.git`, `.env`, `node_modules`, source maps (`*.map`), and internal file-system paths inside `dist/` → none present; `build.js` writes only `assets/`, `*.html`, `sitemap.xml`, `robots.txt`, and `assets/site.webmanifest`.
- No source maps are generated (no bundler/minifier in the pipeline that would emit one).
- No commented-out secrets, API keys, or internal notes in any shipped file — the only code comments in `dist/` output are the two explicit `PROD TODO` markers required by BUILD_SPEC §6.5/§6.6 (form backend, analytics), which are intentionally informational for whoever picks up the production build.
- `docs/`, `scripts/`, `src/`, `design_assets` references, and this file itself are **not** copied into `dist/` — only `build.js`'s explicit copy list ends up there.
- `npm audit --omit=dev` (production dependencies only) → **0 vulnerabilities**. `npm audit` (including devDependencies) reports 17 in transitive dependencies of `gifsicle` (round 2's icon-optimization tool, `scripts/prepare_assets.js` only — a ReDoS in a version-string regex and a bounds check in a UUID helper, both several layers deep in `gifsicle`'s own tooling). None of this ships: `node_modules/` is never copied into `dist/` (previous bullet), and none of it runs at request time on the deployed site — it's a build-time-only CLI dependency, same category as the already-accepted Playwright dev-dependency (BUILD_SPEC §9 explicitly allows dev-only tooling deps).

## 5. Clickjacking / frame-ancestors self-test

Since `frame-ancestors` cannot be enforced from this static deploy (see §1), the mitigating control today is that GitHub Pages does not, by itself, invite framing — but that's not a real defense. This is flagged as a **known gap that must be closed at the production-hosting stage** (§2 above) before this is a real production deployment for a security vendor's own site. No J S-based frame-busting was added (`if (window.top !== window.self) ...`) because frame-busting scripts are an unreliable, deprecated anti-pattern (bypassable, breaks legitimate embedding) — the correct fix is the header, not client-side JS, so it is documented rather than faked.

## 6. External links

Every link to a third-party domain (vendor official sites in chips/portfolio cards/partner strip, social media icons in the footer) carries `target="_blank" rel="noopener noreferrer"` — verified via:

```
grep -o 'target="_blank"[^>]*' dist/index.html | grep -v 'rel="noopener noreferrer"'
```
→ no matches (every `target="_blank"` has the `rel` attribute alongside it).

`noopener` prevents the opened page from getting a `window.opener` handle back into this site (reverse-tabnabbing); `noreferrer` additionally suppresses the `Referer` header to the destination.

## 7. Summary — self-audit result

| Check | Status |
|---|---|
| Strict CSP (script/style/img/font/base/form/object locked to `'self'`) | Implemented via meta, documented gap for `frame-ancestors` |
| CSP uses **zero** `unsafe-*` keywords (round 2: `style-src 'unsafe-inline'` removed, M10) | Pass |
| No `object`/embed sources, no JSONP-style callback endpoints | Pass (`object-src 'none'`, no server, no callbacks) |
| XSS: no `innerHTML`/`eval` on dynamic data anywhere in the client JS | Pass |
| Form input never reflected back into the page as HTML | Pass |
| `rel="noopener noreferrer"` on all `target="_blank"` links | Pass |
| No secrets / source maps / `.git` / dev config in `dist/` or the zip | Pass |
| Headers GitHub Pages can't set (HSTS, X-Frame-Options, nosniff, Permissions-Policy, `frame-ancestors`) | Documented for prod server (§2), not enforceable from this host |
| TLS | GitHub Pages: TLS 1.3 out of the box. Future dedicated host: recommendation documented (§2) |

Overall: this is an **"A" on securityheaders.com-style scoring today** (every header achievable from a static host without custom headers is present and correct), short of the small number of directives (`frame-ancestors`, HSTS, X-Frame-Options, `Permissions-Policy`) that fundamentally require a real HTTP response header GitHub Pages does not provide. Fronting the Pages deployment with Cloudflare (free tier, Transform Rules) using the config in §2 closes that gap entirely and would bring it to the "A+" equivalent BUILD_SPEC asks for — recommended as the immediate next step once this moves off the review/demo GitHub Pages URL to whatever Zerde treats as production.

## 8. Предпубликационная проверка (финальный проход, 2026-07-25)

Перед подготовкой `zbs_site_prototype.zip` и репозитория к публикации — отдельный прогон именно по вопросу «ничего лишнего/секретного не утечёт наружу». Оркестратор публикацию не делает (только я готовлю), поэтому здесь фиксирую результат, а не действие.

**1. `.gitignore` закрывает то, что должен:**
```
node_modules/
.DS_Store
*.log
npm-debug.log*
.env
*.zip
```
`*.zip` добавлен в рамках этого прохода (правило задачи — архив прототипа не коммитить). Проверено: `git ls-files | grep node_modules` → пусто (node_modules никогда не попадал в индекс); `find . -name ".env*"` (вне node_modules) → ничего не найдено — секретов на уровне переменных окружения в репозитории нет и не было.

**2. Grep по типовым паттернам секретов** (`token`, `secret`, `key`, `password`, `ghp_`, `api_`) по всему репозиторию (кроме `node_modules/`, `.git/`):
- Широкий грep по этим словам как подстрокам даёт только шум — `token`/`tokens` встречается исключительно как термин **CSS design tokens** (`01-tokens.css`, слой в `CLAUDE.md`) и **JS-лексер токены** (комментарии к `minifyJs()` в `build.js`, n7). Ни один реальный секрет под эти слова не подворачивается.
- Прицельный grep по формам, которыми реальный секрет действительно выглядит — `ghp_[20+ символов]`, `sk-[20+]`, `AKIA[16 символов]` (AWS), `api_key: "..."`, `password: "..."`, `secret: "..."` (с реальным значением после `:`/`=`) — **ноль совпадений** во всём репозитории.
- Результат: секретов, токенов и паролей в репозитории нет — ни закоммиченных, ни в рабочем дереве.

**3. `dist/` не содержит служебных/внутренних файлов:**
- `find dist -name ".*"` → пусто (ни `.git`, ни любых dotfile-артефактов).
- `find dist -iname "*.map"` → пусто (в пайплайне нет бандлера/минификатора, который порождал бы sourcemap — ни у CSS/HTML-минификации в `build.js`, ни у нового `minifyJs()`, все три — однопроходные конвертеры текста, не транспайлеры).
- `find dist -iname "*.md"` → пусто — `docs/`, `scripts/`, `src/`, ссылки на `design_assets` в `dist/` не копируются; `build.js`'s явный список копирования — единственный источник того, что попадает в `dist/`.
- Разбивка `dist/` по расширениям файлов: `html, gif, ico, js, png, svg, txt, webmanifest, webp, woff, woff2, xml` — ровно ожидаемый набор для статического сайта, никаких посторонних типов.
- Единственные комментарии внутри `dist/*.html` — рабочие пометки самого билда (`PROD TODO`, ссылки на номера m/n-правок review) — по построению не содержат секретов (это статические строки шаблонов, а не данные окружения).

**4. Свежий `npm audit --omit=dev`** (после добавления `terser`-независимого пути для n7 — минификатор JS написан руками, никакой новой зависимости не добавлено): **0 vulnerabilities**. Совпадает с §4 выше; вывод не изменился с прошлой проверки.

**Итог: репозиторий и `dist/` чисты для публикации.** Единственное, что осознанно не публикуется — `zbs_site_prototype.zip` (см. `.gitignore`) и содержимое `node_modules/` (dev-only тулинг, никогда не коммитился).
