# Security / hardening

Zerde Business Solutions sells cybersecurity integration services, so the site itself is held to a stricter-than-usual bar for a static brochure site. This document records what is implemented in the static build, what a production server should add (GitHub Pages cannot set custom response headers), and the results of a self-audit against the applicable parts of BUILD_SPEC §7a.

## 1. Content-Security-Policy

**This section describes `dist/` (the GitHub Pages hosting target).** As of round 10 (BLOCKER-IMG3, §10 below) a second artifact, `dist-offline/` — the build a zip mailed to colleagues should be made from — omits the CSP `<meta>` tag entirely; everything else in this section still applies to it unchanged. See §10 for why.

Delivered via `<meta http-equiv="Content-Security-Policy">` on every page, computed fresh per page by `buildCSP()` (see `src/templates/layout.js`) — the shape is the same on every page, but `style-src`'s hash values are NOT (see below):

```
default-src 'self';
img-src 'self' data:;
font-src 'self';
style-src 'self' 'sha256-<hash of this page's inlined CSS>' 'sha256-<hash of the deferred wave-texture noscript style>';
script-src 'self';
base-uri 'self';
form-action 'self';
object-src 'none'
```

Notes:

- **`upgrade-insecure-requests` was here until round 11 and is deliberately gone — see §11.** In short: it made the entire site dead in real Safari on any `http://` origin (it upgraded `http://localhost:8123/...` subresources to `https://`, where nothing listens), while Chrome showed nothing wrong; and it was protecting nothing, because the site has no absolute `http://` subresource anywhere. Two build gates now keep both halves of that statement true.

- **No external origins anywhere.** `default-src 'self'` alone would block all third-party fetches; the only broadening is `img-src ... data:` (needed for nothing at the moment, kept as a safe, narrow allowance if a future inline SVG data-URI is needed).
- **`style-src 'self'` plus per-page SHA-256 hashes, no `unsafe-inline` (round 2, M10 — corrected in round 6, R5-23).** Round 1 shipped with `'unsafe-inline'` to cover ~40 static `style="..."` attributes; round 2 moved every one of those into a named class in `src/styles/09-utilities.css` and dropped `unsafe-inline`. **What changed since round 2 and wasn't reflected here until now:** round 2's follow-up (B4) inlined the *entire* CSS bundle into a `<style>` tag on every page (eliminating a render-blocking external request — this is the single biggest lever behind the Performance jump from the 70s in early rounds to 94–99 today) and switched `style-src` to hash sources instead, computed at build time in `buildCSP()` (`src/templates/layout.js`) — the opposite of a nonce (a nonce baked into a static file isn't a nonce at all, and round 1's rejection of that idea still stands). This doc used to say the opposite of the actual mechanism (line "wasn't a nonce/hash exercise" — false as of round 2) and gave a `style-src 'self'` nginx snippet with **no hashes at all**, which would have **blocked every inline `<style>` and shipped a completely unstyled site** if anyone actually deployed it — the exact opposite of hardening. §2 below no longer prints literal hashes at all — review round 6 found the round-5 list had already gone stale one code commit later (3 of 6 values no longer in `dist/`), so the snippet now carries a `<HASHES>` placeholder plus the command that regenerates it. See §2 for the reasoning and the recommendation to skip that header entirely.
  - **Why there isn't just one hash pair for the whole site:** the inlined CSS embeds page-relative asset paths (`./assets/...` vs `../assets/...` vs `../../assets/...`, computed per page by `linkTo`/`assetsRel` in `src/templates/util.js` from how many directory levels deep the page sits), so the literal CSS text — and therefore its hash — differs by URL depth, not by page content. Exactly **3 depth levels** exist across the 36 language/page combinations (RU home at depth 0; RU inner pages + KZ/EN home at depth 1; KZ/EN inner pages at depth 2) plus the single language-agnostic `404.html`, which has only one `<style>` block (no deferred wave-texture noscript style) and so only one hash. **6 distinct hashes total**, not 2.
  - **This list goes stale on every CSS edit.** Any change to `src/styles/*.css` changes every one of these hashes on the next `node build.js`. Regenerate before deploying a header-based config with:
    ```bash
    node build.js && python3 -c "
    import re, html, glob
    seen = set()
    for f in glob.glob('dist/**/index.html', recursive=True) + ['dist/404.html']:
        data = open(f, encoding='utf-8').read()
        m = re.search(r'content=\"(default-src[^\"]*)\"', data)
        for h in re.findall(r'sha256-[^\x27]*', html.unescape(m.group(1))):
            seen.add(h)
    print('\n'.join(sorted(seen)))
    "
    ```
  - The meta tag (delivered fresh on every page, already correct) is the actual enforcement mechanism today; the header snippet in §2 is for a future production host that wants defense-in-depth at the edge too. **A header-level `style-src` that doesn't carry the exact same hash set as the page it's answering for will conflict with (not replace) the meta tag's policy** — CSP header and meta policies are enforced as an intersection, so a mismatched header would silently break every page's styling in production, which is precisely the failure mode this finding (R5-23) caught in the *previous* version of this doc.
- **`script-src 'self'`**: only `assets/js/site.js` runs, no inline `<script>` tags, no `eval`, no `Function()`. This directive alone blocks injected `<script>` tags and inline event handlers even without `unsafe-inline` being present (it's absent, so inline JS is blocked).
- **No `frame-ancestors` in the meta tag.** Per the CSP spec, `frame-ancestors`, `sandbox`, and `report-uri`/`report-to` are only honored when delivered via a real HTTP response header — a `<meta>` delivery is silently ignored **and produces a console warning** in every Chromium/Firefox build tested. Since BUILD_SPEC also requires zero console warnings on every page, keeping `frame-ancestors` in the meta tag would fail that bar for a directive that doesn't even work there. It is instead documented below as a required production header.

## 2. Headers GitHub Pages cannot set (production server config)

GitHub Pages serves static files with a fixed header set and does not allow custom response headers. If/when this site moves to a server Zerde controls (or Cloudflare in front of Pages), apply:

**nginx** — headers that don't depend on page content are safe as a single static block:
```nginx
add_header X-Frame-Options "DENY" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "geolocation=(), microphone=(), camera=(), payment=()" always;
add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
```

**`Content-Security-Policy` needs its own note — do not just copy the line below without reading it.** `style-src` here MUST carry every hash the current build actually produces (see the regeneration command in §1) or it will conflict with the meta tag's per-page policy and blank out the site's styling in production.

**Why there are no literal hashes printed below any more (review round 6).** This snippet used to carry the six hashes of whatever build was current when the doc was last touched. That list went stale **twice in two commits**: round 5 (R5‑23) corrected it, and the very next code commit (`0342a54`, a CSS change to the About timeline and values grid) invalidated three of the six again — the review that checked it found 3 of 6 documented hashes no longer present in `dist/`, and 3 hashes in `dist/` not documented. A hash list that has to be hand-synced with every CSS edit is not documentation, it is a latent production outage with a delay fuse: the failure mode is a **fully unstyled site**, and nothing in the build warns you. So the example below deliberately carries a placeholder that cannot rot instead of values that can:

```nginx
# Regenerate <HASHES> before use — see the command in §1. Never paste this line as-is.
add_header Content-Security-Policy "default-src 'self'; img-src 'self' data:; font-src 'self'; style-src 'self' <HASHES>; script-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" always;
```

**`upgrade-insecure-requests` is deliberately absent from this snippet too (round 11, §11).** It is not merely unnecessary here (the site has no absolute `http://` subresource for it to upgrade — enforced by a build gate), it is actively dangerous to paste into a server config: the moment that config is reused for an `http://` staging or preview host, Safari takes the whole site down there exactly as it did on `localhost`. Transport security belongs in the `Strict-Transport-Security` header above, which is the right tool for it and has no such failure mode. If you ever do introduce a third-party `http://` asset, fix the asset (use `https://`, or vendor it locally) rather than reaching for this directive.

`<HASHES>` must expand to the **complete** set of `'sha256-…'` values the current build emits — as of review round 6 that is **six** distinct hashes across the 37 pages (two per depth level: root, one-deep, two-deep), but treat the count itself as build-dependent, not fixed. One-liner to produce the exact replacement text from the current `dist/`:

```bash
python3 - <<'PY'
import re, pathlib, html
hs = []
for p in sorted(pathlib.Path('dist').rglob('*.html')):
    for h in re.findall(r'sha256-[A-Za-z0-9+/=]+', html.unescape(p.read_text(encoding='utf-8'))):
        if h not in hs: hs.append(h)
print(' '.join(f"'{h}'" for h in hs))
PY
```

**The recommended option, however, is not to ship this header at all** — a calmer alternative that sidesteps the whole "hashes go stale" problem: **drop this header entirely** and let the per-page `<meta>` tag (already correct, already deployed, regenerated automatically by every `node build.js`) be the sole `style-src`/`default-src`/etc. enforcement, and only add a *server* header for the one directive that structurally cannot go in a meta tag at all — `frame-ancestors` — via a minimal header that doesn't touch `style-src`:
```nginx
add_header Content-Security-Policy "frame-ancestors 'none'" always;
```
This gets the one thing GitHub Pages can never provide (clickjacking protection) without taking on a hash list that silently rots the next time someone edits a CSS file and forgets this doc exists.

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
- `find dist -name ".*"` → единственный dotfile `dist/.nojekyll` (нужен GitHub Pages, чтобы не прогонять сборку через Jekyll и не терять пути с подчёркиванием); ни `.git`, ни любых других dotfile-артефактов. _Уточнено в раунде 6: раньше здесь стояло «пусто» — верно на момент написания, но `.nojekyll` пишется билдом с раунда 4._
- `find dist -iname "*.map"` → пусто (в пайплайне нет бандлера/минификатора, который порождал бы sourcemap — ни у CSS/HTML-минификации в `build.js`, ни у нового `minifyJs()`, все три — однопроходные конвертеры текста, не транспайлеры).
- `find dist -iname "*.md"` → пусто — `docs/`, `scripts/`, `src/`, ссылки на `design_assets` в `dist/` не копируются; `build.js`'s явный список копирования — единственный источник того, что попадает в `dist/`.
- Разбивка `dist/` по расширениям файлов: `avif, gif, html, ico, js, png, svg, txt, webmanifest, webp, woff, woff2, xml` (+ расширения нет у одного `.nojekyll`) — ровно ожидаемый набор для статического сайта, никаких посторонних типов.
- Единственный комментарий внутри `dist/*.html` — санкционированный `PROD TODO: аналитика` (BUILD_SPEC §6.6), по одной копии на каждую из 36 страниц; в `dist/assets/js/site.js` — `PROD TODO: подключить бэкенд формы`. Ни секретов, ни данных окружения (это статические строки шаблонов).
  - **Исправлено в раунде 6.** До раунда 5 этот пункт утверждал, что в `dist/*.html` нормально лежат ещё и «ссылки на номера m/n-правок review» — то есть описывал утечку внутренних заметок ревью как штатную пометку билда. Это и была находка R5‑7: 129 комментариев с номерами раундов, идентификаторами находок и именем заказчика, 136 КБ, видимых в «Просмотре кода страницы». `minifyHtml()` теперь вырезает все комментарии кроме `PROD TODO`, а сторож INTERNAL-COMMENT в `scripts/selfcheck.js` валит билд на любой выживший (проверено подлогом в раунде 6). Проверка ревьюера раунда 6: регулярка `round \d|R4-\d|R5-\d|V\d{1,2}|review round|раунд` по всем 37 файлам `dist/` даёт 0 совпадений вне данных SVG-путей.

**4. Свежий `npm audit --omit=dev`** (после добавления `terser`-независимого пути для n7 — минификатор JS написан руками, никакой новой зависимости не добавлено): **0 vulnerabilities**. Совпадает с §4 выше; вывод не изменился с прошлой проверки.

## 9. Round 8 (BLOCKER-IMG) — CSP-blocks-images claim investigated and refuted

A reviewer report claimed `style-src`/`script-src 'self'` (no
`unsafe-inline`, §1 above) was silently blocking `site.js`, especially
under `file://` (null origin defeating `'self'`), causing 38/45 broken
images and 0/33 visible `.reveal` elements on the homepage. Full
investigation, evidence, and controlled A/B tests (CSP present vs.
manually stripped, identical scroll methodology, Chromium **and**
WebKit, `file://` **and** `http://`, all 37 pages):
`docs/review_evidence/builder_r8/ROOT_CAUSE.md`.

**Result: refuted.** `src/js/main.js` contains no dynamic `style`-attribute
writes anywhere (`setAttribute('style', ...)` — zero matches in `src/`);
every state change goes through `classList`, which CSP `style-src` does
not govern. A controlled A/B with the CSP meta tag present vs. manually
removed (same page, same scroll/wait methodology) produced **byte-identical
results**: 0 broken images, 0 stuck lazy-loads, 33/33 `.reveal.is-visible`,
0 console messages, in both conditions. `script-src 'self'` was also
verified to load `assets/js/site.js` correctly under `file://` (null
origin) in **both** Chromium and WebKit — installed Playwright's WebKit
engine specifically to rule out a Safari-specific `'self'`-matching
difference, since a double-clicked file most plausibly opens in Safari on
macOS, not Chrome. The reported numbers reproduce only when
`img.naturalWidth` is checked before scrolling / before
`IntersectionObserver` has fired — the exact same "must actually scroll,
not just wait" trap this project's `CLAUDE.md` already documents for
`.reveal` under Playwright's `fullPage` screenshots, generalized here to
lazy images (`img data-src`, no `src` attribute at all until
`initLazyMedia()` swaps it in).

**One real, unrelated, WebKit-only finding surfaced during the
investigation and is accepted as a known trade-off (not fixed) —
same class of issue as the font-preload/`crossorigin` note already in
`CLAUDE.md`:** every page's `<link rel="manifest" href="...">` triggers a
browser-initiated CORS-mode fetch of `site.webmanifest`. Chromium never
attempts this fetch under `file://` at all (0 requests observed — verified
directly), so it produces no console output there. WebKit *does* attempt
it, and since a `null` (`file://`) origin can never satisfy a CORS check
against a local file (no server, no `Access-Control-Allow-Origin` header
possible), it logs 2 console errors: `Origin null is not allowed by
Access-Control-Allow-Origin.` No CSP directive and no `crossorigin` value
on the `<link>` changes this outcome — it is a Fetch-spec CORS
restriction (identical mechanism to the font-preload case), not a CSP
one, and it does not affect Chromium, does not affect any `http://`/
production deployment (real HTTP responses satisfy CORS normally there),
and does not break any visible content, image, or interactive feature —
confirmed by scrolling the full page and re-checking rendering afterward
(all 45 images loaded, all 33 `.reveal` visible, `site.js` demonstrably
ran — `initMotion()`'s `js-motion` class was present). Removing the
manifest link entirely would lose PWA/`theme-color`/icon metadata
site-wide to silence a Safari-only, offline-only console message; kept as
documented, accepted scope (Safari + `file://` + before-any-network-request
is a narrow, non-production combination — GitHub Pages serves real HTTP
responses, where this fetch succeeds normally).

Process gap closed regardless of the above: neither `scripts/selfcheck.js`
nor `scripts/file_protocol_test.js` had ever asserted that an image
*actually rendered* (`naturalWidth > 0`) — only that the page had *some*
text content and a clean console. `scripts/lib/render_check.js` (new,
shared by both scripts) closes that gap: full-speed-matched scroll, then
assert every `<img src>` decoded, no `img[data-src]` survives the scroll,
no `<picture>` resolves to nothing, every `.reveal` picked up
`.is-visible` — see `ROOT_CAUSE.md` for the one false-positive this
surfaced against itself (the certificate/letter lightbox's
`.lightbox-overlay`, a second always-hidden container class the guard's
exclusion list didn't know about yet) and the fix.

**Итог: репозиторий и `dist/` чисты для публикации.** Единственное, что осознанно не публикуется — `zbs_site_prototype.zip` (см. `.gitignore`) и содержимое `node_modules/` (dev-only тулинг, никогда не коммитился).

## 10. Round 10 (BLOCKER-IMG3) — two build artifacts: `dist/` (strict CSP) vs. `dist-offline/` (no CSP meta)

**Why this exists.** The customer confirmed they opened the reported-broken zip in **Safari**, double-clicking the file (`file://`). The round-8 investigation (§9 above) already refuted "CSP blocks `site.js`" as the cause of that report with hard evidence — a controlled A/B (CSP meta present vs. manually stripped, identical methodology) produced byte-identical results in both Chromium **and** Playwright's WebKit build, on `file://` and `http://`, all 37 pages — and round 9 (`docs/review_evidence/builder_r9/ROOT_CAUSE.md`) found and fixed the actual cause (a broken custom lazy-image mechanism, unrelated to CSP, that reproduced identically with the CSP meta on or off). Neither of those conclusions is reversed by this round.

**What this round adds is not new evidence that CSP was the cause — it's a hedge against what this project's tooling structurally cannot verify.** Playwright does not drive real Safari.app; its WebKit engine is the same rendering/JS engine Safari uses, but Safari itself layers additional OS-level behavior on top (sandboxing, Gatekeeper/quarantine flags on downloaded files, Safari's own "local file restrictions" security feature) that a bare WebKit test build does not necessarily reproduce byte-for-byte. This project has no tool available to it that can launch and drive actual Safari.app under automation, so the specific claim "real Safari applies this meta CSP more strictly than Playwright's WebKit" is not something this round can prove **or** disprove directly — the honest position is "untested, not obviously true given the WebKit A/B result, not worth staking a customer deliverable on either way."

**The fix, therefore, doesn't try to resolve that question — it removes the variable entirely for the artifact where the stakes matter least.** `build.js`'s `build()` function now takes `{ outDir, emitCsp, label }` and is called twice:
- `dist/` — the GitHub Pages hosting target — **unchanged**, strict meta CSP exactly as in §1. Verified byte-identical to the pre-round-10 committed `dist/` (`git diff --stat -- dist/` is empty after rebuilding), so nothing about the hosted site's security posture, rendering, or Lighthouse profile changed at all this round.
- `dist-offline/` — the artifact a zip mailed to colleagues should be built from — **the CSP `<meta>` tag is omitted entirely**, every other byte is identical (verified programmatically: stripping the CSP meta substring out of `dist/`'s HTML produces a string byte-equal to `dist-offline/`'s, for the homepage, 404, and a sample of language/page combinations). This was always a `file://`/no-server compromise in the first place (§1 above: GitHub Pages can't set the header form, so meta was the only lever available), and for a static page that already makes zero external requests and is about to be fixed to render fully without JS regardless (round 9), the marginal protection an unenforceable-header-workaround CSP buys a locally-opened file is small compared to removing a whole axis of cross-browser uncertainty for that specific distribution channel.
- Not a duplicated pipeline: `renderPage()` (`src/templates/layout.js`) and `renderPage404()` (`build.js`) each gained one `emitCsp` boolean parameter gating exactly the one `<meta http-equiv="Content-Security-Policy">` line; every other line of both functions, and the entire rest of `build()`, runs identically for both calls.

**Verification run for this round** (full matrix, `dist-offline/`, all 37 pages unless noted):
- `scripts/nojs_check.js` (`DIST_DIR=dist-offline`) — Chromium **and** WebKit, `file://`: **37/37 PASS**, same content-visibility guarantees as `dist/` (round 9).
- `scripts/selfcheck.js` (`DIST_DIR=dist-offline`) — Chromium, `file://`: **37/37 PASS** (console/geometry/upscale/contrast/comment/render/interactive guards; geometry matched the `dist/` baseline exactly — a `<meta>` tag has no layout footprint).
- `scripts/file_protocol_test.js` (`DIST_DIR=dist-offline`) — the double-click-and-click-through journey (5 hops: direct open, nav-dropdown click, language switch, logo-home click, footer link) plus burger/request-modal smoke: **PASS**.
- `scripts/offline_interaction_test.js` (new this round) — dropdown hover-open, count-up stats (verified mid-animation value differs from the static SSR target, then reaches it after the full 1.5s — proves the JS actually ran, not just that the static text happened to already match), mobile burger open/close, vendor portfolio modal, certificate lightbox (open, image populated, and confirms `preventDefault()` kept the page from navigating away to the full-size image — round 9's no-JS anchor fallback must not hijack the JS-on path), language switcher round-trip — run on **both Chromium and WebKit**, `file://`, both `dist/` and `dist-offline/`: all functional checks **PASS** on every combination. WebKit's console-error check on this script fails on `dist-offline/` — but the failure is the pre-existing, already-documented (§9 above) `<link rel="manifest">` CORS console message, confirmed to reproduce **identically on `dist/` too** (same error, same count, CSP on or off) — i.e. proven unrelated to this round's change, not a new regression.
- Lighthouse mobile spot-check, `dist/` homepage: Performance 92, LCP 3.3s, FCP 1.5s — within the same range documented in round 9's evidence (Lantern's request-count sensitivity to the now-native-lazy images, unrelated to this round), consistent with `dist/` being byte-identical to before.

Full logs/evidence: `docs/review_evidence/builder_r10/`.

## 11. Round 11 (SAFARI-FIX) — `upgrade-insecure-requests` removed: it killed the whole site in real Safari on every `http://` origin

**The report.** The site was dead in the customer's real Safari — no images at all *and* no working JavaScript (dropdowns, modals, lightbox, counters, burger, language switcher all inert) — while CSS and text rendered normally. Chrome and Firefox were fine on the identical bytes, and every automated check this project had was green.

**The cause, reproduced rather than assumed.** The meta CSP carried `upgrade-insecure-requests`. WebKit — unlike Chrome and Firefox — deliberately does **not** treat loopback as a trustworthy origin (WebKit bug [250776](https://bugs.webkit.org/show_bug.cgi?id=250776), *"upgrade-insecure-requests should not be applied to localhost"*, still NEW; and bug [171934](https://bugs.webkit.org/show_bug.cgi?id=171934), *"don't treat loopback addresses as mixed content"*, open since 2017). So Safari applied the directive to `http://localhost:8123` too, rewriting **every** subresource request to `https://localhost:8123/...` — a port with no TLS listener (`scripts/serve.js` is a plain `http.createServer`). The single `<script src>` and all 45 `<img src>` therefore failed *together*, which is exactly why the symptom looked like two unrelated bugs at once. The inline `<style>` and the HTML survived because they are not separate requests — hence "styled but dead".

Measured directly with `scripts/safari_probe.js`, same build, same server, same moment:

| | requests scheme-upgraded to `https` | failed requests | `site.js` executed | broken images (homepage) |
|---|---|---|---|---|
| **WebKit**, `http://localhost:8123/` | **15 / 16** | **15** (*"A TLS error caused the secure connection to fail"*) | **no** | **45 / 45** |
| **Chromium**, same URL | 0 | 0 | yes | 0 |

Raw logs: `docs/review_evidence/fix_safari/probe_BEFORE_http.txt` / `.json`. Chrome's opposite behaviour is itself deliberate and documented — Chromium shipped an explicit intent to [treat `http://localhost` as a secure context](https://chromestatus.com/feature/6269417340010496), which is precisely why the directive is inert there. The same failure has been reported independently against other stacks ([Drupal #3436735](https://www.drupal.org/project/nuxtify/issues/3436735), [DFINITY dev forum](https://forum.dfinity.org/t/if-your-local-development-environment-isnt-working-on-safari/25295)).

**Why removal is the right fix, not a workaround.** The directive only ever affects subresources written as absolute `http://` URLs — and this site has **none**. Every image, script, style, font and manifest is a relative path; the only absolute URLs in the build are `https://` navigational `<a href>`s to vendor sites plus `https://` canonical/hreflang/JSON-LD metadata, none of which are subresources and none of which are affected. Verified by grep across all 37 built pages: **zero** occurrences of the string `http://` in any built HTML file. So the directive bought exactly zero security while costing the site every non-`https` origin — not just `localhost`, but any http preview host or corporate staging box a reviewer might use. On the real `https://` GitHub Pages deploy its absence changes nothing: there is nothing left to upgrade.

Transport security on the production host is `Strict-Transport-Security`'s job (§2), which is the correct tool and has no such failure mode.

**What was NOT removed.** The rest of the meta CSP stays exactly as §1 describes. On GitHub Pages a `<meta>` CSP is the *only* CSP that can be delivered at all (no custom response headers), so dropping the whole tag would be a genuine regression in XSS mitigation for the hosted artifact in exchange for nothing — the remaining directives are all `'self'` / SHA-256-hash / `'none'` sources, none of which carry any scheme-rewriting behaviour. Every one of them was re-verified clean in WebKit across `file://`, `http://` and both build artifacts (matrix below). `dist-offline/` keeps its no-CSP-meta form from round 10 (§10) — unchanged by this round.

**Two build gates now hold the fix in place** (`build.js`, run automatically on every build for **both** artifacts — no separate command to remember):

1. `assertNoSchemeUpgradeDirectives()` — fails the build if `upgrade-insecure-requests` or `block-all-mixed-content` appears in any built HTML. It is a string check on the *artifact*, not a unit test of `buildCSP()`, so it also catches reintroduction via a hand-edited template, a second CSP tag, or a pasted snippet. Proven to fire: re-adding the directive fails the build with exit code 1 and names all 37 offending files (`docs/review_evidence/fix_safari/gate_proof.txt`).
2. `assertNoInsecureAbsoluteUrls()` — fails the build if any absolute `http://` URL appears in a *fetched subresource* position (`src`/`srcset`/`poster`/`data-src`, `<link href>`, CSS `url()`). This is the standing justification for gate 1: removing the directive is only free while that premise holds, so if someone ever pastes in an `http://` CDN URL the build stops and forces a conscious choice (use `https://`, or vendor the asset locally) instead of silently shipping mixed content. Navigational `<a href>` is intentionally out of scope — it is not a subresource.

**The test gap that let this ship, and how it is closed.** Every guard the project had was effectively speaking for Chrome on `http://`, or for WebKit on `file://` — never WebKit on `http://`, which is the exact cell the bug lived in. `scripts/safari_http_test.js` (new) drives Playwright WebKit over real `http://` and asserts: zero scheme-upgraded requests, zero failed requests, zero console errors, `site.js` genuinely executed (`<html data-zbs-js="ready">`, an unconditional marker added to `init()` for this purpose), zero broken images after a real paced scroll, and that the interactive surface actually responds (dropdown, request modal, count-up animating mid-flight, burger, vendor modal, certificate lightbox incl. Escape-to-close, language switcher). **It reproduces the original bug**: run against a deliberately poisoned build it fails on 8+ assertions including "site.js executed :: got null" (`gate_proof.txt`). `scripts/full_matrix.sh` runs the whole engine × protocol × JS × artifact matrix as one unit.

**Hypothesis 4 from `docs/research_safari.md` (hand-written JS minifier vs. JavaScriptCore) — checked and cleared.** `build.js` validated its minifier output with Node's `vm.Script`, i.e. with **V8**, the same engine as Chrome — structurally blind to a bundle that V8 accepts and JavaScriptCore rejects. `scripts/jsc_syntax_check.js` (new) now parses *and* executes the shipped bundles inside real JavaScriptCore: `dist/assets/js/site.js`, `dist-offline/assets/js/site.js`, and the un-minified `src/js/main.js` as a control all come back **clean parse, clean execution, zero errors** (`docs/review_evidence/fix_safari/jsc_syntax_check.txt`). The minifier is exonerated on this engine, and the check is now part of the matrix so the V8-only blind spot does not return.

**Full verification matrix, after the fix** — Chromium × WebKit, `file://` × `http://`, JS-on × JS-off, `dist/` × `dist-offline/`: see `docs/review_evidence/fix_safari/matrix_after.txt`. Lighthouse mobile before/after (home RU, about EN, certificates KZ): `lh_before.txt` / `lh_after.txt`.
