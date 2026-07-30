# Comparison — new site vs. live zbs.kz

**Round 6 update (2026-07-30, R5-24).** Review round 5 found this document's headline table still quoting round-2 numbers (Performance 98, Accessibility 100, LCP 2.33s) two repair rounds later, and — more importantly — that the current build measures materially different: Performance **94**, Accessibility **96**, LCP **3.0s**. Round 3's postmortem separately established that some of round 2's-era numbers were partly measured against a build with a rendering bug that artificially inflated Performance (empty sections skip paint work) — this document had never been corrected for either drift. The table immediately below is re-measured against the **current** build (this round's fixes included) using the exact methodology already documented further down (§Methodology): local `node scripts/serve.js` for our site, live `https://zbs.kz/` for the original, both same-day. The rest of this document (the full 37-page round-2 sweep, the B4/B5 optimization history, the LCP residual analysis) is **left as a historical record of round 2's work, not a current-acceptance measurement** — it predates rounds 3-6's visual repairs and R5-24's own finding is specifically that it must not be read as today's numbers. A full 37-page re-sweep at the current build was out of scope for this round (R5-24 asked for "home + 2 pages," not a full re-audit); doing one is a reasonable next step before a real production handoff.

**Round 6 review addendum (2026-07-30) — that full sweep now exists.** The reviewer ran Lighthouse mobile against **all 36 pages** of the current build, in batches of 6, same methodology as §Methodology below: `docs/review_evidence/round6/logs/lighthouse_r6.tsv` (raw per-page JSON in `logs/lh_raw/`). Result across 36 pages: Performance min **94** / median **99** / max **100**; Accessibility min **95** / median **100**; Best Practices and SEO **100 on every page**; CLS max **0.0196** (target <0.1); LCP **1.28–3.00 s**, median **2.03 s** (target 1.5 s not met — the known residual analysed further down in this document). Accessibility below 100 on exactly 6 pages — `/`, `/contacts/` and their KZ/EN twins — which is the sanctioned `.btn-primary` brand-colour contrast trade-off recorded in `scripts/selfcheck.js`'s `CONTRAST_EXCEPTIONS`, not a new defect.

The three pages touched by the last fix commit (`0342a54`, About timeline pitch + values order) were re-measured **after** that commit and did not regress: `/about/` **100**/100/100/100 with LCP **1.15 s** (up from 99 / 1.95 s), `/kz/about/` 99/100/100/100 LCP 1.95 s, `/en/about/` 98/100/100/100 LCP 2.33 s.

The headline table above (home Perf 94 / LCP 3.0 s) and the sweep's own figure for `/` (Perf 96 / LCP 2.7 s) differ by about the spread this document already documents as normal simulate-mode variance between same-day runs; treat the 36-page table as the broader sample.

| Metric | **Our site** (ru, localhost, this build) | **zbs.kz** (live, same day) | Delta |
|---|---|---|---|
| Performance | **94** | 54 | +40 |
| Accessibility | **96**\* | 89 | +7 |
| Best Practices | **100** | 77 | +23 |
| SEO | **100** | 92 | +8 |
| LCP | **3.0 s** | 14.1 s | 4.7x faster |
| CLS | **0** | 0 | both clean today |
| Total page weight | ~260 KB (round-2 measurement, not re-run this pass) | 3,649 KB | ~14x lighter |
| Network requests | ~21 (round-2 measurement, not re-run this pass) | 105 | ~5x fewer |

\* Accessibility 96, not 100: one sanctioned brand-color trade-off (`.btn-primary`, white text on `#3B8EEB` = 3.37:1, the live original's own button color) — see `scripts/selfcheck.js`'s `CONTRAST_EXCEPTIONS` and `docs/review_round_5.md`. Every other accessibility check on this page passes.

**Two more pages, same methodology, per R5-24's "home + 2 pages" ask** (both new measurements, no round-2 equivalent existed for these to compare against):

| Page | Perf | A11y | BP | SEO | LCP | CLS |
|---|---|---|---|---|---|---|
| `/about/` | 99 | 100 | 100 | 100 | 2.1 s | 0 |
| `/contacts/` | 99 | 96\* | 100 | 100 | 2.0 s | 0 |

\* Same `.contact-hours` brand-color trade-off as the homepage's button (R5-28/R5-32 — the live original's own working-hours text color, `#3B8EEB` on white, 3.36:1), not a new issue.

**Historical round-2 comparison (kept below for its methodology and optimization-history value, numbers not current):** Review round 1 found the round-1 version of this document optimistic and incomplete: it claimed Performance "84-87" against a measured 75-90 across all pages, claimed "Accessibility/Best Practices/SEO 100" as a blanket property when 6 pages actually scored a11y 98, never mentioned `404.html` at all (SEO 58 there), and only measured 5 of 36 pages, skewed toward the best performers. This version measures **all 37 files** (36 pages + `404.html`) and reports honest min/median/max, not a cherry-picked sample.

**Update — финальный проход (2026-07-25, после round 2 review).** `font-display` was arbitraged back `optional` → `swap` (n1, `docs/review_round_2.md`), which changes the exact numbers in the "All 37 pages" sweep below — that table was captured under `optional` and was **not** re-run in full for the final pass (out of scope for what was a targeted spot-check, not a new full sweep — see `docs/review_round_2.md`'s "Ответ строителя (финальный проход)" for why). What **was** re-verified after the revert: a 6-page spot-check (home ×3 languages, both certificates pages, `/storage/` — the page that most exposed a font-swap CLS regression the revert reintroduced, since fixed via a metric-matched fallback font, see `01-tokens.css`) on the fully final build (swap + preload + compressed images + minified JS):

| Page | Perf | A11y | BP | SEO | LCP | CLS |
|---|---|---|---|---|---|---|
| `/` | 98 | 100 | 100 | 100 | 2.3s | 0 |
| `/kz/` | 98 | 100 | 100 | 100 | 2.3s | 0 |
| `/en/` | 97 | 100 | 100 | 100 | 2.6s | 0.005 |
| `/en/certificates/` | 97 | 100 | 100 | 100 | 2.5s | 0 |
| `/kz/certificates/` | 97 | 100 | 100 | 100 | 2.6s | 0 |
| `/storage/` | 98 | 100 | 100 | 100 | 2.3s | 0.002 |

Performance ≥95 holds on all six (min 97, matching round 2's own min); CLS stayed at four-decimal-place-good (max 0.005) despite the swap revert, because of the fallback-font fix. Certificates page weight dropped from the 527-528 KB this document's full sweep shows below to **337-338 KB** (thumbnail/texture compression, n5 + the "дешёвые ходы" image work — see `review_round_2.md`). A full 37-page re-sweep of this exact final configuration is recommended as part of the post-deploy GitHub Pages measurement in the new methodology section below, rather than duplicating it locally twice.

## Methodology

- Tool: **Lighthouse** (`npx lighthouse`, CLI), one tool for both sides.
- Device/network emulation: **mobile form factor** (BUILD_SPEC §7's "Moto G / Slow 4G"), `--throttling-method=simulate`.
- Categories measured: Performance, Accessibility, Best Practices, SEO, plus LCP/CLS/weight/request-count directly from the Lighthouse audit data.
- **Our site**: served locally over real HTTP (`node scripts/serve.js`) at `http://localhost:8123/`. As of round 2 the dev server gzip-compresses text responses and sends a `Cache-Control` header (see `scripts/serve.js`) so the local measurement matches what GitHub Pages (the actual deploy target, which compresses automatically) serves, instead of understating it the way an uncompressed local server would.
- **Original site**: measured live at `https://zbs.kz/` and `https://zbs.kz/information` on 2026-07-25 (same day as this rewrite).
- Raw Lighthouse JSON for every one of our 37 pages is in `docs/lighthouse/round2/*.json`; the machine-readable summary this table is generated from is `docs/lighthouse/round2_summary.json`.

## Headline comparison — Homepage

| Metric | **Our site** (ru, localhost) | **zbs.kz** (live) | Delta |
|---|---|---|---|
| Performance | **98** | 50 | +48 |
| Accessibility | **100** | 89 | +11 |
| Best Practices | **100** | 77 | +23 |
| SEO | **100** | 92 | +8 |
| LCP | **2.33 s** | 14.3 s | 6.1x faster |
| CLS | **~0** | 0 | live homepage happens to also be 0 today; see the full-site CLS row below for the real comparison (round 1 found CLS 0.21-0.26 on 3 of our pages, now fixed — see B5 below) |
| Total page weight | **260 KB** | 3,652 KB | 14x lighter |
| Network requests | **21** | 105 | 5x fewer |

*Live-site figures re-measured 2026-07-25 (final pass) at the same URL Lighthouse config as our side — `docs/lighthouse` round-2 evidence had 56/15.0s/104 requests two measurements earlier the same day; the ~6-point/0.7s/1-request spread between the two live runs is normal simulate-mode + real-network variance on a third-party server we don't control, not a methodology change. Raw JSON: not committed (see "Screenshots / raw data" below on why), re-run any time via the command at the bottom of this document against `https://zbs.kz/`.*

## Headline comparison — Information Security page

| Metric | **Our site** (`/information/`) | **zbs.kz** (`/information`) | Delta |
|---|---|---|---|
| Performance | **96** | 61 | +35 |
| Accessibility | **100** | 83 | +17 |
| Best Practices | **100** | 77 | +23 |
| SEO | **100** | 92 | +8 |
| LCP | **2.63 s** | 9.4 s | 3.6x faster |
| Total page weight | **240 KB** | 1,977 KB | 8.2x lighter |
| Network requests | **18** | 88 | 4.9x fewer |

## All 37 pages (round 2, full sweep — M14)

| Page | Perf | A11y | BP | SEO | LCP | CLS | Weight | Requests |
|---|---|---|---|---|---|---|---|---|
| `/` (home, ru) | 98 | 100 | 100 | 100 | 2.33s | 0.0000 | 260 KB | 21 |
| `/kz/` | 97 | 100 | 100 | 100 | 2.34s | 0.0000 | 261 KB | 21 |
| `/en/` | 98 | 100 | 100 | 100 | 2.33s | 0.0000 | 259 KB | 21 |
| `/information/` | 96 | 100 | 100 | 100 | 2.63s | 0.0000 | 240 KB | 18 |
| `/kz/information/` | 97 | 100 | 100 | 100 | 2.48s | 0.0001 | 238 KB | 18 |
| `/en/information/` | 97 | 100 | 100 | 100 | 2.48s | 0.0001 | 238 KB | 18 |
| `/servers/` | 97 | 100 | 100 | 100 | 2.34s | 0.0000 | 250 KB | 20 |
| `/kz/servers/` | 97 | 100 | 100 | 100 | 2.35s | 0.0000 | 251 KB | 20 |
| `/en/servers/` | 96 | 100 | 100 | 100 | 2.71s | 0.0001 | 249 KB | 20 |
| `/storage/` | 96 | 100 | 100 | 100 | 2.56s | 0.0001 | 235 KB | 19 |
| `/kz/storage/` | 96 | 100 | 100 | 100 | 2.55s | 0.0001 | 235 KB | 19 |
| `/en/storage/` | 96 | 100 | 100 | 100 | 2.56s | 0.0001 | 234 KB | 19 |
| `/backup/` | 97 | 100 | 100 | 100 | 2.40s | 0.0001 | 230 KB | 17 |
| `/kz/backup/` | 98 | 100 | 100 | 100 | 2.33s | 0.0000 | 230 KB | 17 |
| `/en/backup/` | 97 | 100 | 100 | 100 | 2.48s | 0.0001 | 229 KB | 17 |
| `/data-protection/` | 98 | 100 | 100 | 100 | 2.33s | 0.0000 | 221 KB | 16 |
| `/kz/data-protection/` | 98 | 100 | 100 | 100 | 2.33s | 0.0000 | 221 KB | 16 |
| `/en/data-protection/` | 99 | 100 | 100 | 100 | 2.18s | 0.0000 | 220 KB | 16 |
| `/about/` | 97 | 100 | 100 | 100 | 2.40s | 0.0001 | 232 KB | 15 |
| `/kz/about/` | 97 | 100 | 100 | 100 | 2.40s | 0.0001 | 232 KB | 15 |
| `/en/about/` | 98 | 100 | 100 | 100 | 2.26s | 0.0001 | 232 KB | 15 |
| `/certificates/` | 96 | 100 | 100 | 100 | 2.70s | 0.0000 | 528 KB | 22 |
| `/kz/certificates/` | 95 | 100 | 100 | 100 | 2.86s | 0.0001 | 528 KB | 22 |
| `/en/certificates/` | 95 | 100 | 100 | 100 | 2.93s | 0.0001 | 527 KB | 22 |
| `/clients/` | 96 | 100 | 100 | 100 | 2.63s | 0.0001 | 383 KB | 22 |
| `/kz/clients/` | 96 | 100 | 100 | 100 | 2.63s | 0.0000 | 383 KB | 22 |
| `/en/clients/` | 96 | 100 | 100 | 100 | 2.63s | 0.0000 | 383 KB | 22 |
| `/vacancies/` | 97 | 100 | 100 | 100 | 2.40s | 0.0001 | 215 KB | 14 |
| `/kz/vacancies/` | 97 | 100 | 100 | 100 | 2.34s | 0.0000 | 215 KB | 14 |
| `/en/vacancies/` | 97 | 100 | 100 | 100 | 2.40s | 0.0001 | 214 KB | 14 |
| `/contacts/` | 98 | 100 | 100 | 100 | 2.18s | 0.0000 | 212 KB | 14 |
| `/kz/contacts/` | 98 | 100 | 100 | 100 | 2.18s | 0.0000 | 212 KB | 14 |
| `/en/contacts/` | 98 | 100 | 100 | 100 | 2.18s | 0.0000 | 212 KB | 14 |
| `/policy/` | 98 | 100 | 100 | 100 | 2.33s | 0.0000 | 216 KB | 14 |
| `/kz/policy/` | 98 | 100 | 100 | 100 | 2.33s | 0.0000 | 216 KB | 14 |
| `/en/policy/` | 97 | 100 | 100 | 100 | 2.40s | 0.0001 | 215 KB | 14 |
| `/404.html` | 100 | 100 | 100 | **66** | 1.28s | 0.0000 | 116 KB | 6 |

**Min / median / max across all 37 pages:**

| Axis | Min | Median | Max |
|---|---|---|---|
| Performance | **95** | 97 | 100 |
| Accessibility | 100 | 100 | 100 |
| Best Practices | 100 | 100 | 100 |
| SEO (excl. `404.html`) | 100 | 100 | 100 |
| LCP | 1.28s (404 only) | 2.40s | 2.93s |
| CLS | 0.0000 | 0.0000 | 0.0001 |
| Weight | 116 KB (404) | 232 KB | 528 KB (certificates, 3 langs) |

**Performance ≥95 on all 37/37 pages** (BUILD_SPEC §7's bar), up from round 1's measured 75-90 across all pages. Accessibility/Best Practices/SEO are 100 on every page that's meant to be indexed — `404.html`'s SEO 66 is `is-crawlable` being correctly penalized for a page we deliberately mark `noindex,nofollow` (m1's fix added the missing meta description, which is the part of that score actually worth fixing; the noindex-driven penalty is working as intended, not a defect).

Worst performers (all still ≥95): `/en/certificates/` (95, LCP 2.93s), `/kz/certificates/` (95, LCP 2.86s) — the certificates/clients pages carry the heaviest weight (~380-530 KB) because of the certificate/letter-scan thumbnail grid, still nowhere close to the 1 MB first-screen budget.

## B4/B5 — what changed since round 1 (75-90 -> 95-100)

Review round 1 named two concrete, numbered root causes for the Performance shortfall, plus a CLS root cause (B5):

1. **`render-blocking-insight`: site.css (32.6-33.6 KB) blocking render, ~1300ms of lost FCP.** Fixed by inlining the entire bundled+minified CSS into a `<style>` tag in every page's `<head>` instead of a `<link rel="stylesheet">` — arrives with the HTML in the same request, nothing left to block first paint on. (`style-src` stays free of `unsafe-inline` via a CSP hash pinned to the exact inlined content — see `src/templates/layout.js`.)
2. **Three woff2 fonts loading sequentially after CSS.** Once CSS is inlined, `@font-face` is discovered the instant the `<style>` block parses — no separate site.css fetch to wait behind. On top of that, every weight was subsetted to Basic Latin + the full standard Cyrillic block (covers every Kazakh-specific letter) + the exact symbols the content dictionaries use: **318 KB -> 118 KB combined (63% smaller)**, beating round 1's own ~175 KB estimate. `font-display` was switched from `swap` to `optional` — a live experiment found that with `swap`, each of the 4 fonts finishing its load at a slightly different time triggered its own repaint, and Chrome kept re-evaluating the LCP candidate on every one, pushing the "final" LCP timestamp out by ~1.5s (see the LCP residual section below for the honest trade-off this involved).
3. **`icon_phone_call.gif`, 25.3 KB for a 26x26 icon.** Resized to the orchestrator's explicit 52px (26x26@2x) target and run through `gifsicle -O3 --lossy=60` (new devDependency): **25.3 KB -> 9.9 KB**. The same treatment was applied to all 7 section-label GIF icons (56px target, since they're lazy-loaded well below the fold): 1356 KB -> 80 KB combined, before this pass was ever isolated to just the phone icon.
4. **B5, CLS 0.21-0.26 on 3 pages, `hero-wave-layer` sometimes measured as the LCP element.** The layer was sized with `inset: -30%`, which resolves against `.hero`'s own (content-driven) height — so a font-swap-triggered reflow of the hero dragged the texture's box along with it. Resized/repositioned using only viewport units and the element's own transformed box (immune to the parent's height), and its rotation is now correctly scoped to `.hero .hero-wave-layer` only — round 2 also caught (not previously flagged) that the same class was spinning unconditionally in every dark CTA/results section too, which MOTION_SPEC says should stay static. **CLS is now ~0 on every page** (max measured: 0.0001, four orders of magnitude under the 0.1 bar).

Additional, not individually named in B4 but found while chasing the LCP number down: the wave-texture background image (75 KB, fetched eagerly on every page — hero + every CTA panel, competing for bandwidth against the webfonts) re-encoded at a smaller resolution (280px vs. 360px, quality has near-zero effect on this particular image) -> ~42 KB; the one raster vendor logo (DNSSense, no SVG asset) resized from its native 420x68 -> 6.6 KB (was 19.5 KB); every vendor-logo `<img>` sitewide got real `width`/`height` attributes (m2) to remove any CLS risk from logo loading.

## LCP < 1.5s — honest residual (B4, per the orchestrator's "document what's left after exhausting optimizations")

**Performance ≥95 is met on 100% of pages. LCP < 1.5s is not** — median 2.40s, range 1.28s-2.93s (the one page under 1.5s, `404.html`, is also the only page with no webfonts/hero texture on its critical path at all, which is telling).

What was tried, in order, each measured before moving to the next:

1. Render-blocking CSS elimination alone (inlining, no font changes): Performance 91->94, LCP 3.3s->2.9s. Real gain, LCP still short.
2. Every font weight inlined as base64 `data:` URIs (removing the network round-trip entirely): **made LCP worse, not better** (back to 2.8-2.9s) — a `<style>` block is itself render-blocking and parsed as one unit, so stuffing ~150 KB of base64 font data into it re-created the exact "large render-blocking resource" problem one layer up. Reverted.
3. Font subsetting (63% smaller) + `gifsicle`-optimized icons + a smaller wave texture + `font-display: optional` (external, cacheable font files, but no later swap/repaint to chase): **Performance 94-98, LCP down to 2.3-2.9s** — the combination round 2 shipped.

The honest trade-off in that round-2 combination: `font-display: optional` gives each font a very short (~100ms) window to arrive before the browser commits to the fallback (Arial, via the `--font` stack) for that page load, no later swap. Under Lighthouse's Slow-4G simulation, even a subsetted ~28-31 KB font routinely misses that window — which is exactly why LCP improved (no swap-triggered repaint to wait for), but it means on a genuinely slow first-visit connection, the brand font may not render on that first paint. Every subsequent page in the same session uses the by-then-cached font normally (fonts stayed external specifically to preserve this — an all-inlined approach would have given up cross-page caching for a result that measured worse anyway, per point 2 above).

**Superseded by the final pass (n1, `docs/review_round_2.md`):** Alexander's arbitration prioritized the brand-font guarantee over this Performance margin — `font-display` is `swap` again as of the final build, with a two-weight `<link rel="preload">` as compensation (see the update note at the top of this document and `01-tokens.css`'s font-face comments for the full reasoning, including the metric-matched-fallback fix the revert required). Point 3 above is kept here as an accurate record of what round 2 measured and shipped at the time, not the current state.

Total remaining first-screen critical-path weight is dominated by content that's above-the-fold and brand-required by BUILD_SPEC itself: 4 webfont files (~118 KB total, though `optional` means not all of them gate LCP), the wave texture (~42 KB, present in the hero of every single page), and the page's own HTML/CSS. Getting materially under 1.5s from here would mean one of: (a) shipping fewer font weights sitewide (a typographic richness cut), (b) a visibly lower-fidelity hero texture, or (c) reconsidering whether Lighthouse's Slow-4G *simulate* profile — which models a materially worse connection than most real visitors have, and doesn't benefit from GitHub Pages' actual HTTP/2 + Brotli + edge caching the way a real visit would — is the right lab target for a visually-branded site at all. None of these were done unilaterally; flagged in the final report as a question rather than decided silently.

## Methodology B — оба сайта на реальном хостинге (после деплоя)

Everything above compares our site served **locally** (`node scripts/serve.js`, gzip-enabled to approximate what GitHub Pages does) against the live `zbs.kz`. Review round 2's Lighthouse section flagged the real caveat with that approach directly: our local numbers hold Performance ≥95 by a margin of only 0-2 points, and that whole margin is riding on the local dev server's gzip — if the actual GitHub Pages deploy compresses, caches, or round-trips differently than `scripts/serve.js` models, the number could move. The acceptance measurement BUILD_SPEC's checklist F calls for has to happen against the **actual deployed URL**, not a local approximation of it — this section is that methodology, prepared now so it's a five-minute fill-in-the-table job once the deploy lands, not a redesign.

**Target URL for our site:** `https://alexandermahovikov-collab.github.io/zbs-site/` (per BUILD_SPEC §8's deploy target; canonical-URL question from round 1 — `alexandermahovikov-collab.github.io` vs `zbs.kz` — is still one of the open "Вопросы Александру" in `docs/review_round_2.md`, unaffected by this methodology).

**Method (identical tooling/config on both sides, only the target URL changes from `http://localhost:8123/` to the live Pages URL):**

```
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  npx lighthouse <URL> --form-factor=mobile --screenEmulation.mobile=true \
  --throttling-method=simulate --chrome-flags="--headless=new --no-sandbox" \
  --output=json --output-path=<report>.json
```

Same pages as the headline comparisons above (home + `/information/`, all 3 languages where relevant), plus a re-run of the full 37-page sweep table for our side (the one further up in this document) against the live URL instead of `localhost:8123`, so the "min/median/max across all 37 pages" claim is backed by the real deploy, not an approximation of it. `zbs.kz` side re-measured the same day for an apples-to-apples timestamp (live-site performance drifts day to day — see the variance note under the Homepage headline table above).

**Table structure** (all Lighthouse categories + the metrics BUILD_SPEC §7 gates on + weight/requests, one row per page/language once real data lands):

| Page | Perf | A11y | BP | SEO | LCP | FCP | CLS | TBT | Weight | Requests |
|---|---|---|---|---|---|---|---|---|---|---|
| `/` (our site, GitHub Pages) | *замер после деплоя* | | | | | | | | | |
| `/` (zbs.kz, live) | *замер после деплоя* | | | | | | | | | |
| `/information/` (our site, GitHub Pages) | *замер после деплоя* | | | | | | | | | |
| `/information` (zbs.kz, live) | *замер после деплоя* | | | | | | | | | |
| ... (full 37-page sweep, our site only) | *замер после деплоя* | | | | | | | | | |

**Замер будет выполнен после деплоя на `https://alexandermahovikov-collab.github.io/zbs-site/`** (деплоем занимается оркестратор отдельно — вне рамок этого прохода, см. ограничения в задании строителю). До тех пор акцептация по чеклисту F опирается на локальный замер выше с явно обозначенной оговоркой про gzip.

## Screenshots / raw data

- Reference screenshots of the original (used to build the visual passport, M9): `docs/reference/*.png` (66 files, 3 breakpoints x RU/KZ x 11 pages).
- Full Lighthouse JSON, all 37 of our pages: `docs/lighthouse/round2/*.json`; machine-readable summary: `docs/lighthouse/round2_summary.json`.
- Live-site JSON used for the headline comparison: available on request (not committed — external site, re-run any time via the command below).

Regenerate any single report:

```
node scripts/serve.js &
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  npx lighthouse http://localhost:8123/ --output=html --output-path=docs/lighthouse/home_ru \
  --chrome-flags="--headless=new --no-sandbox" --form-factor=mobile --screenEmulation.mobile=true \
  --throttling-method=simulate
```
