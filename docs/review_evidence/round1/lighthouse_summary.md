# Lighthouse verification sweep — round 1 (independent re-run)

**Methodology**: Lighthouse 13.4.1, mobile form factor, `--throttling-method=simulate` (Lantern), `--screenEmulation.mobile=true`, categories `performance,accessibility,best-practices,seo`. Served from `node scripts/serve.js` (plain Node static server, PORT=8321, no gzip/brotli, no `Cache-Control` headers — see caveat below). Confirmed throttling profile actually applied (from `configSettings.throttling` in the raw JSON): RTT 150 ms, downlink ≈1.47 Mbps, uplink 675 kbps, CPU ×4 slowdown — Lighthouse's standard simulated "mobile slow-4G" profile, matching BUILD_SPEC §7's "Moto G / Slow 4G" instruction. All 37 pages (36 content pages × ru/kz/en + `/404.html`) ran sequentially; **0 runs failed**. Raw JSON for every run is in `docs/review_evidence/round1/lighthouse/*.json`.

**BUILD_SPEC §7 gate (verified against `Shared/zbs_site_build/BUILD_SPEC.md` lines 80-81)**: Performance/Accessibility/Best Practices/SEO ≥95 on every page of every language; LCP < 1.5 s (lab, Slow 4G); CLS < 0.1; homepage first-screen weight < 1 MB.

## Full results table

| Page | Lang | Perf | A11y | BP | SEO | LCP (ms) | CLS | Weight (KB) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| / | ru | 86 | 100 | 100 | 100 | 3905 | 0.0026 | 541.0 |
| /information/ | ru | 87 | 100 | 100 | 100 | 3678 | 0.0310 | 477.4 |
| /servers/ | ru | 89 | 100 | 100 | 100 | 3529 | 0.0256 | 487.9 |
| /storage/ | ru | **79** | 100 | 100 | 100 | 3528 | **0.2077** | 460.8 |
| /backup/ | ru | 90 | 100 | 100 | 100 | 3377 | 0.0321 | 444.1 |
| /data-protection/ | ru | 89 | 100 | 100 | 100 | 3452 | 0.0255 | 415.4 |
| /about/ | ru | 89 | 100 | 100 | 100 | 3451 | 0.0310 | 437.3 |
| /certificates/ | ru | 84 | 100 | 100 | 100 | 4278 | 0.0010 | 702.3 |
| /clients/ | ru | 85 | 100 | 100 | 100 | 4053 | 0.0014 | 583.9 |
| /contacts/ | ru | 90 | **98** | 100 | 100 | 3302 | 0.0006 | 391.6 |
| /vacancies/ | ru | 89 | **98** | 100 | 100 | 3452 | 0.0018 | 417.2 |
| /policy/ | ru | 90 | 100 | 100 | 100 | 3377 | 0.0022 | 408.8 |
| /kz/ | kz | 87 | 100 | 100 | 100 | 3754 | 0.0318 | 541.5 |
| /kz/information/ | kz | **76** | 100 | 100 | 100 | 3528 | **0.2576** | 470.4 |
| /kz/servers/ | kz | **75** | 100 | 100 | 100 | 3603 | **0.2576** | 492.0 |
| /kz/storage/ | kz | 88 | 100 | 100 | 100 | 3527 | 0.0697 | 461.5 |
| /kz/backup/ | kz | 90 | 100 | 100 | 100 | 3377 | 0.0264 | 444.6 |
| /kz/data-protection/ | kz | 90 | 100 | 100 | 100 | 3377 | 0.0297 | 415.9 |
| /kz/about/ | kz | 89 | 100 | 100 | 100 | 3527 | 0.0310 | 437.7 |
| /kz/certificates/ | kz | 84 | 100 | 100 | 100 | 4277 | 0.0007 | 702.8 |
| /kz/clients/ | kz | 85 | 100 | 100 | 100 | 4053 | 0.0013 | 584.3 |
| /kz/contacts/ | kz | 90 | **98** | 100 | 100 | 3377 | 0.0061 | 404.4 |
| /kz/vacancies/ | kz | 88 | **98** | 100 | 100 | 3526 | 0.0013 | 417.9 |
| /kz/policy/ | kz | 90 | 100 | 100 | 100 | 3376 | 0.0010 | 407.9 |
| /en/ | en | 87 | 100 | 100 | 100 | 3755 | 0.0376 | 536.9 |
| /en/information/ | en | 89 | 100 | 100 | 100 | 3527 | 0.0046 | 466.8 |
| /en/servers/ | en | 88 | 100 | 100 | 100 | 3606 | 0.0576 | 482.2 |
| /en/storage/ | en | 89 | 100 | 100 | 100 | 3528 | 0.0321 | 454.3 |
| /en/backup/ | en | 90 | 100 | 100 | 100 | 3378 | 0.0321 | 438.9 |
| /en/data-protection/ | en | 90 | 100 | 100 | 100 | 3381 | 0.0052 | 411.8 |
| /en/about/ | en | 89 | 100 | 100 | 100 | 3532 | 0.0310 | 434.0 |
| /en/certificates/ | en | 83 | 100 | 100 | 100 | 4356 | 0.0002 | 723.2 |
| /en/clients/ | en | 85 | 100 | 100 | 100 | 4053 | 0.0006 | 581.6 |
| /en/contacts/ | en | 90 | **98** | 100 | 100 | 3377 | 0.0002 | 402.4 |
| /en/vacancies/ | en | 90 | **98** | 100 | 100 | 3377 | 0.0297 | 411.4 |
| /en/policy/ | en | 90 | 100 | 100 | 100 | 3302 | 0.0006 | 399.1 |
| /404.html | — | 97 | 100 | 100 | **58** | 2251 | 0.0311 | 240.5 |

## Aggregate stats (36 content pages, excludes /404.html)

- **Performance**: min 75 (`/kz/servers/`), max 90, median 89. Sorted: 75, 76, 79, 83, 84, 84, 85, 85, 85, 86, 87, 87, 87, 88, 88, 88, 89×8, 90×12.
- **Accessibility**: min 98, max 100 — all still clear the ≥95 gate, but 6/36 pages are NOT 100 as the builder claims.
- **Best Practices**: 100 on all 36/36 (and on /404.html).
- **SEO**: 100 on all 36/36 content pages; /404.html scores 58.
- **LCP**: min 3302 ms, median 3527 ms, max 4356 ms.
- **CLS**: 3 pages ≥0.1 (fail); 2 more (`/kz/storage/` 0.0697, `/en/servers/` 0.0576) are near-miss.

## BUILD_SPEC gate — pass/fail

**Performance ≥95: 36/36 content pages FAIL** (every single page, range 75-90; even /404.html at 97 is not part of the required page set). This is a hard, universal fail of the primary gate.

**LCP <1.5s: 36/36 content pages FAIL** (range 3.30s–4.36s, i.e. 2.2×–2.9× over budget; even /404.html at 2.25s fails). Zero pages meet this requirement.

**CLS <0.1: 3/36 pages FAIL** — `/storage/` (ru, 0.2077), `/kz/information/` (0.2576), `/kz/servers/` (0.2576). Root cause identified below.

**Accessibility ≥95: 36/36 PASS** the numeric gate (98 or 100), but 6 pages are not the "100" the builder claims (see discrepancy section).

**Best Practices ≥95: 36/36 PASS**, genuinely 100 everywhere.

**SEO ≥95: 36/36 content pages PASS** at 100. `/404.html` (58) fails but is outside the "12×3 language" page set BUILD_SPEC literally specifies — still worth flagging since the review scope included it.

## Root causes of the Performance deficit (with numbers)

Lighthouse 13's performance score is computed **only** from 5 weighted metrics (confirmed via `categories.performance.auditRefs` weights in the raw JSON): LCP 25%, TBT 30%, CLS 25%, FCP 10%, Speed Index 10%. All "opportunity"/insight audits (render-blocking, cache, image-delivery, unused-CSS, etc.) carry **weight 0** — they are diagnostic, not directly scored, but they explain *why* LCP/FCP/SI land where they do.

- **TBT = 0.0 ms on every single page** — not a contributing factor at all; main-thread work is trivial (`mainthread-work-breakdown` 0.2–0.8s, `bootup-time` 0.0–0.1s).
- **LCP is the dominant drag** (25% weight, 3.3–4.4s vs. a 2.5s "good" Lighthouse threshold and BUILD_SPEC's 1.5s requirement). Diagnosed causes, from the homepage report (`home_ru.json`), reproduced on the two other worst pages:
  - `render-blocking-insight`: **`assets/css/site.css` (32.6-33.6 KB) is render-blocking**, estimated FCP savings of **1,300–1,350 ms** if deferred/inlined-critical-path.
  - `network-dependency-tree-insight`: the critical request chain is **HTML → site.css → 3× woff2 font files** (GillSansNova-Medium 57.7KB, SemiBold 60.3KB, Book 60.7KB) chained **serially after the CSS**, not fetched in parallel — under the simulated 150ms-RTT/1.47Mbps/CPU×4 profile this chain alone accounts for a large share of the pre-LCP time.
  - `cache-insight`: flagged "Est savings of 399-430 KiB" / ~1.8s repeat-visit savings — **this is a local-server test artifact**: `scripts/serve.js` sends no `Cache-Control` header at all (verified by reading the source — no header-setting code beyond `Content-Type`) and no compression. This does not affect the *scored* first-load LCP (weight 0, and it's a repeat-visit metric), and would very likely not reproduce on GitHub Pages, which serves gzip/brotli + cache headers by default. Flagging for completeness per the task brief, not as a scored deficiency.
  - `document-latency-insight`: score 0.5, "No compression applied" — again a `serve.js` artifact (confirmed: no gzip/deflate/br anywhere in `scripts/serve.js`), not a `dist/` defect.
  - `image-delivery-insight`: "Est savings of 97-123 KiB" — mostly the two eager-loaded header GIF icons (`icon_phone_call.gif` 25.3 KB for a 26×26px icon; on the homepage `icon_about.gif` also ships at 39.4 KB) and PNG vendor logos that could be modern-format/better-compressed.
  - `unused-css-rules`: "Est savings of 14-17 KiB" per page — expected, since `site.css` is one shared stylesheet across all 12 templates and each page only uses a subset of its rules.
- **CLS (25% weight)** is near-zero (0.0002–0.038) on most pages but spikes to **0.21–0.26 on 3 pages**. Root cause, confirmed via `cls-culprits-insight`/`layout-shifts` audits on all three: the shifting element is **`body > main#main > section.hero > div.hero-wave-layer`** — the decorative rotating background layer. Its CSS (`dist/assets/css/site.css`): `.hero-wave-layer{position:absolute;inset:-30%;background:url(...wave_texture...)...}` — because it's sized with a **percentage `inset:-30%` relative to its parent `.hero`**, any change in the hero's rendered height (most plausibly a font-swap reflow when `Gill Sans Nova` replaces the fallback font and the `<h1>`/`<p class="hero-subtitle">` text re-wraps) drags the wave layer's box along, producing a shift proportional to how much the hero's height changes. This explains why the *same* element is flagged as a (smaller, sub-threshold) culprit on 23 of the 36 pages but only crosses 0.1 on 3 — it scales with per-page/per-language hero text length. Two more pages (`/kz/storage/` 0.0697, `/en/servers/` 0.0576) are close behind and would likely tip over 0.1 with minor content or viewport changes, so this reads as a systemic, not isolated, defect.
  - Notably, on `/kz/information/`, Lighthouse's `lcp-breakdown-insight` audit identifies **the LCP element itself as `div.hero-wave-layer`** — i.e., on that page the "largest contentful paint" is being measured against the decorative background layer rather than real text/content, which is itself a signal that something is off with how that layer paints/lays out.
- **FCP and Speed Index are both ≈2.1s uniformly** (10% weight each) — downstream of the same render-blocking-CSS + serial-font-chain issue above.

## LCP < 1.5s and CLS < 0.1 — do they hold?

**No, on both counts, unambiguously:**
- **LCP < 1.5s: fails on all 37/37 pages tested**, including `/404.html`. Best case measured is 2.25s (`/404.html`); worst case is 4.36s (`/en/certificates/`). Every content page is 2.2×–2.9× over the 1.5s budget. This is not a marginal miss — no page comes remotely close.
- **CLS < 0.1: fails on 3/36 pages** (`/storage/` ru 0.2077, `/kz/information/` 0.2576, `/kz/servers/` 0.2576), each 2×–2.6× over budget, from a single identified systemic cause (see above). The remaining 33/36 pages do meet the CLS bar.

## Homepage first-screen weight (BUILD_SPEC: must be <1 MB)

From `network-requests` audit on `home_ru.json` (25 total requests, 541.0 KB transferred / 536.7 KB uncompressed):

| Bucket | Transfer size |
|---|---:|
| HTML (`/`) | 40.5 KB |
| CSS (`site.css`, render-blocking) | 32.8 KB |
| JS (`site.js`, `defer`) | 17.4 KB |
| Fonts (3× woff2 actually requested on this page: Book, SemiBold, Medium — Light is not requested here) | 174.5 KB |
| Hero background image (`wave_texture.webp`, via `.hero-wave-layer`) | 73.4 KB |
| **Core first-paint subset subtotal** | **338.6 KB** |
| + header logo (`zerde_logo_color.svg`, eager, above-fold) | 13.1 KB |
| + header phone icon (`icon_phone_call.gif`, eager, above-fold, 26×26px displayed for 25.3 KB) | 25.3 KB |
| **Inclusive above-fold total** | **377.0 KB** |
| **Whole-page total (all 25 requests, incl. lazy-loaded assets)** | **541.0 KB** |

**Verdict: PASSES comfortably.** Even the whole-page weight (541.0 KB) is under the 1 MB cap; the strict first-screen subset is 338.6–377.0 KB, i.e. ~37% of budget. This is the one BUILD_SPEC §7 axis that clears with real margin. Note: `icon_about.gif` (39.4 KB) is excluded from the first-screen count — it's genuinely lazy-loaded (`class="lazy-gif" data-src=...`), confirmed by reading `dist/index.html`, even though it still shows up in the full network-requests list because Lighthouse's page-settle wait let it load before the trace ended.

## Discrepancies vs. `docs/comparison.md`

**Homepage headline claim (86/100/100/100) — reproduces exactly.** Measured: perf 86, a11y 100, bp 100, seo 100, LCP 3905ms (claimed 3.9s ✓), weight 541.0KB (claimed 538KB, within noise ✓).

**Other spot-checked claims reproduce well:**
- `/information/`: claimed 87/100/100/100, LCP 3.7s, 475KB → measured 87/100/100/100, LCP 3.678s, 477.4KB. Matches.
- `/certificates/`: claimed 84/100/100/100, LCP 4.3s, 698KB → measured 84/100/100/100, LCP 4.278s, 702.3KB. Matches.
- `/kz/` (claimed 86): measured 87 (1-point Lantern run-to-run variance, immaterial).
- `/en/` (claimed 87): measured 87. Matches.

**But the "84-87" / "84-88" performance range claimed in comparison.md is not the true range — it understates how bad the worst pages are.** The builder's comparison.md table only sampled 5 of the 36 pages (home×3 + `/information/` + `/certificates/`, all ru or a single language each) and happened to sample pages that are near the middle/high end of the actual distribution. The true range across all 36 pages is **75–90**, with three pages (`/kz/servers/` 75, `/kz/information/` 76, `/storage/` 79) sitting well below the claimed floor of 84. These same three pages are also exactly the ones with the CLS blow-up (0.21–0.26) described above — the two defects are the same root cause showing up in two metrics.

**"Accessibility 100 / Best Practices 100 / SEO 100" is not true for the full page×language matrix — call-out as instructed:**
- **Accessibility: 6 of 36 pages score 98, not 100** — `/contacts/`, `/vacancies/` in all three languages (ru/kz/en). Cause: `heading-order` audit fails on all six with an identical, reproducible template-level bug — an `<h3>` appears immediately after `<h1>` with no intervening `<h2>`. Confirmed by reading the source: on `/contacts/`, the heading sequence is `h1 "Контакты" → h3 "Алматы" → h3 "Астана" → h2 "Оставьте заявку"`; on `/vacancies/`, `h1 "Вакансии" → h3 "Хотите присоединиться к нашей команде?" → h2 "Получите индивидуальное КП..."`. This is a genuine, reproducible WCAG heading-hierarchy defect present in the shared page template/content structure (same shape in all 3 languages), not a fluke. Note: 98 still clears the ≥95 BUILD_SPEC bar, so this doesn't fail the numeric gate — but it does contradict the explicit "100" claim.
- **Best Practices: genuinely 100 on all 37/37 pages tested.** No discrepancy here.
- **SEO: genuinely 100 on all 36/36 content pages.** No discrepancy on the pages BUILD_SPEC actually requires. However, **`/404.html` scores 58/100**, which the review brief explicitly asked to be called out. Two failing audits: `is-crawlable` (0) — flags the page's `<meta name="robots" content="noindex, nofollow">`, which is arguably *correct*, intentional behavior for a 404 page (Lighthouse's SEO category doesn't special-case error pages) — and `meta-description` (0) — `/404.html` genuinely has no `<meta name="description">` tag at all (confirmed by reading `dist/404.html`'s `<head>`), which is a real, fixable gap regardless of the noindex nuance.

## Bottom line

Of the four BUILD_SPEC axes, only **Best Practices (100/100/100/100 clean)**, **SEO on the 36 required pages (100 clean)**, and **homepage first-screen weight (541KB / 377KB core, both <1MB)** hold up under independent re-verification. **Performance (36/36 pages fail ≥95, true range 75-90) and LCP (37/37 pages fail <1.5s, range 2.25s-4.36s) fail universally** — the builder's own comparison.md already discloses the Performance/LCP miss honestly (states "not yet at the ≥95 bar," discloses 3.9s LCP), so that part is not a surprise, but the claimed 84-88 floor is optimistic by a full 13 points versus the true 75 minimum. **CLS additionally fails outright on 3/36 pages** (not disclosed anywhere in comparison.md) due to one identified, systemic template bug (`.hero-wave-layer` percentage-inset sizing reacting to hero-height reflow). **Accessibility is not literally 100 everywhere as claimed** (6/36 pages at 98, one reproducible heading-order bug), though it still clears the ≥95 gate. **`/404.html`'s SEO score of 58** was not mentioned in comparison.md at all.
