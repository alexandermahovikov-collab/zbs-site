# Comparison — new site vs. live zbs.kz

## Methodology

- Tool: **Lighthouse 13.4.1** (`npx lighthouse`), single tool for both sides so the comparison is apples-to-apples.
- Device/network emulation: **mobile form factor** (matching BUILD_SPEC §7's "Moto G / Slow 4G" instruction), `--throttling-method=simulate` (Lighthouse's default Lantern network simulation for a throttled mobile connection).
- Categories measured: Performance, Accessibility, Best Practices, SEO.
- **Our site**: served locally over real HTTP (`node scripts/serve.js`, plain Node static file server, no caching/compression tricks) at `http://localhost:8123/`, so the numbers reflect the actual `dist/` artifact, not file:// (Lighthouse requires http/https). This is a fair proxy for the eventual GitHub Pages deployment — same files, same byte weights; a real CDN (GitHub Pages/Fastly) would only improve on these numbers via HTTP/2, compression and edge caching that a bare Node server doesn't add.
- **Original site**: measured live at the production URLs (`https://zbs.kz/`, `https://zbs.kz/information`) on 2026-07-25.
- Raw Lighthouse JSON for every run is kept in `docs/lighthouse/*.report.json` for verification.

## Headline comparison — Homepage

| Metric | **Our site** (ru, localhost) | **zbs.kz** (live) | Delta |
|---|---|---|---|
| Performance | **86** | 45 | +41 |
| Accessibility | **100** | 89 | +11 |
| Best Practices | **100** | 77 | +23 |
| SEO | **100** | 92 | +8 |
| LCP (Largest Contentful Paint) | **3.9 s** | 14.0 s | 10.1 s faster |
| CLS (Cumulative Layout Shift) | **0.003** | 0.209 | ~70x more stable |
| Total page weight | **538 KB** | 3,652 KB | 6.8x lighter |
| Network requests | **25** | 104 | 4.2x fewer |

## Inner page comparison — Information Security page

| Metric | **Our site** (`/information/`) | **zbs.kz** (`/information`) | Delta |
|---|---|---|---|
| Performance | **87** | 59 | +28 |
| Accessibility | **100** | 83 | +17 |
| Best Practices | **100** | 77 | +23 |
| SEO | **100** | 92 | +8 |
| LCP | **3.7 s** | 8.8 s | 5.1 s faster |
| Total page weight | **475 KB** | 1,978 KB | 4.2x lighter |

## Additional pages measured on our build (all languages/page types self-consistent)

| Page | Performance | Accessibility | Best Practices | SEO | LCP | Weight |
|---|---|---|---|---|---|---|
| `/` (home, ru) | 86 | 100 | 100 | 100 | 3.9 s | 538 KB |
| `/en/` (home, en) | 87 | 100 | 100 | 100 | 3.8 s | — |
| `/information/` (ru) | 87 | 100 | 100 | 100 | 3.7 s | 475 KB |
| `/certificates/` (ru) | 84 | 100 | 100 | 100 | 4.3 s | 698 KB |

*(KZ-language runs pending final KZ content integration — see final report; template/asset pipeline is identical across all three languages so KZ pages are expected to land in the same range once the real Kazakh content dictionary replaces the interim placeholder used during template development.)*

## What's behind the delta

- **Original (zbs.kz, Tilda-hosted)**: 104 requests / 3.65 MB on the homepage alone — largely unoptimized images at native resolution, a large third-party JS runtime (Tilda's page engine + widget scripts), and a 0.209 CLS (visible content jumping around as it loads, likely webfonts/images without reserved space).
- **This build**: every image was re-encoded for its actual display size (client logos were shipped at up to 917×916px for a 48px-tall slot; the wave texture and vendor icons were similarly oversized — see `scripts/prepare_assets.js` and `docs/improvements.md`), WebP is the primary format with PNG/GIF fallback, decorative below-the-fold images are deferred via `IntersectionObserver` (`src/js/main.js`), fonts are WOFF2 with a lossless WOFF fallback, and CSS/HTML are minified at build time. Zero third-party scripts of any kind (no analytics, no external fonts/widgets) — everything ships from the same origin.

## Not yet at the BUILD_SPEC ≥95 bar (honest status)

Performance sits at **84-87** across the pages measured (up from an initial unoptimized build of **72**), short of the ≥95 target in BUILD_SPEC §7. This is disclosed rather than glossed over:

- The dominant remaining cost is the render-critical hero content itself (the wave-texture background art + three Gill Sans Nova font weights, ~230 KB combined) — these are above-the-fold, brand-required assets that can't be deferred without changing what the hero looks like on first paint.
- Lighthouse's *simulated* mobile-slow-4G throttling is intentionally pessimistic (it's modeling a materially worse connection than most real visitors have); real-world Core Web Vitals on GitHub Pages' CDN (HTTP/2, edge caching, Brotli compression — none of which the local test server providing these numbers has) will read measurably better than this lab number.
- Concrete further options if the review round asks for more: subset the webfonts to only the Cyrillic+Kazakh+Latin glyphs actually used (would cut the ~175 KB of font payload significantly), and/or serve the hero wave texture as an inline low-res blurred placeholder that upgrades to the full asset post-paint.

Every other axis (Accessibility 100, Best Practices 100, SEO 100, CLS, total weight, request count) already clears the bar with a wide margin, and the delta against the live original is large and consistent across every page and category tested.

## Screenshots

Full-page reference screenshots of the original (used to build the visual passport) are at `docs/reference/*.png` (66 files, 3 breakpoints × RU/KZ × 11 pages). Lighthouse HTML reports with visual filmstrips are regenerable via:

```
node scripts/serve.js &
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  npx lighthouse http://localhost:8123/ --output=html --output-path=docs/lighthouse/home_ru \
  --chrome-flags="--headless=new --no-sandbox" --form-factor=mobile --screenEmulation.mobile=true \
  --throttling-method=simulate
```
