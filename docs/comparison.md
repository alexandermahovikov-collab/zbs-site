# Comparison — new site vs. live zbs.kz

**Round 2 rewrite (M14/M15).** Review round 1 found the round-1 version of this document optimistic and incomplete: it claimed Performance "84-87" against a measured 75-90 across all pages, claimed "Accessibility/Best Practices/SEO 100" as a blanket property when 6 pages actually scored a11y 98, never mentioned `404.html` at all (SEO 58 there), and only measured 5 of 36 pages, skewed toward the best performers. This version measures **all 37 files** (36 pages + `404.html`) and reports honest min/median/max, not a cherry-picked sample.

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
| Performance | **98** | 56 | +42 |
| Accessibility | **100** | 89 | +11 |
| Best Practices | **100** | 77 | +23 |
| SEO | **100** | 92 | +8 |
| LCP | **2.33 s** | 15.0 s | 6.4x faster |
| CLS | **~0** | 0 | live homepage happens to also be 0 today; see the full-site CLS row below for the real comparison (round 1 found CLS 0.21-0.26 on 3 of our pages, now fixed — see B5 below) |
| Total page weight | **260 KB** | 3,651 KB | 14x lighter |
| Network requests | **21** | 104 | 5x fewer |

## Headline comparison — Information Security page

| Metric | **Our site** (`/information/`) | **zbs.kz** (`/information`) | Delta |
|---|---|---|---|
| Performance | **96** | 62 | +34 |
| Accessibility | **100** | 83 | +17 |
| Best Practices | **100** | 77 | +23 |
| SEO | **100** | 92 | +8 |
| LCP | **2.63 s** | 9.0 s | 3.4x faster |
| Total page weight | **240 KB** | 1,978 KB | 8.2x lighter |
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
3. Font subsetting (63% smaller) + `gifsicle`-optimized icons + a smaller wave texture + `font-display: optional` (external, cacheable font files, but no later swap/repaint to chase): **Performance 94-98, LCP down to 2.3-2.9s** — the combination that shipped.

The honest trade-off in the shipped combination: `font-display: optional` gives each font a very short (~100ms) window to arrive before the browser commits to the fallback (Arial, via the `--font` stack) for that page load, no later swap. Under Lighthouse's Slow-4G simulation, even a subsetted ~28-31 KB font routinely misses that window — which is exactly why LCP improved (no swap-triggered repaint to wait for), but it means on a genuinely slow first-visit connection, the brand font may not render on that first paint. Every subsequent page in the same session uses the by-then-cached font normally (fonts stayed external specifically to preserve this — an all-inlined approach would have given up cross-page caching for a result that measured worse anyway, per point 2 above).

Total remaining first-screen critical-path weight is dominated by content that's above-the-fold and brand-required by BUILD_SPEC itself: 4 webfont files (~118 KB total, though `optional` means not all of them gate LCP), the wave texture (~42 KB, present in the hero of every single page), and the page's own HTML/CSS. Getting materially under 1.5s from here would mean one of: (a) shipping fewer font weights sitewide (a typographic richness cut), (b) a visibly lower-fidelity hero texture, or (c) reconsidering whether Lighthouse's Slow-4G *simulate* profile — which models a materially worse connection than most real visitors have, and doesn't benefit from GitHub Pages' actual HTTP/2 + Brotli + edge caching the way a real visit would — is the right lab target for a visually-branded site at all. None of these were done unilaterally; flagged in the final report as a question rather than decided silently.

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
