# zbs_site

Static rebuild of the Zerde Business Solutions corporate site (zbs.kz) — 3 languages (RU/KZ/EN), 12 pages each + a shared 404, zero frameworks, zero external requests, zero runtime dependencies in `dist/`.

Built from the spec package at `/Users/alexandrmakhovikov/Claude Workspace/Shared/zbs_site_build/` (`BUILD_SPEC.md`, `CONTENT_MAP.md`, `STYLE_REFERENCE.md`, `MOTION_SPEC.md`, `ORCHESTRATION.md`) — read those first for *why* things are the way they are; this file is just the map of *what's where*.

## Layout

| Path | What it is |
|---|---|
| `src/content/{ru,kz,en}.json` | The three content dictionaries — the **only** source of page text. Same JSON key structure across all three (ru.json is the structural reference). Never hardcode copy in templates. |
| `src/content/vendors.json` | Language-independent vendor data (name, official URL, logo filename, whether the logo is a white/mono asset needing special treatment on light backgrounds). |
| `src/templates/` | `util.js` (routing/escaping helpers), `context.js` (per-page render context), `layout.js` (HTML document shell: head, CSP, hreflang, JSON-LD wrapper), `components.js` (header, footer, modal, chips, breadcrumb hero, checklists — every reusable HTML fragment). |
| `src/pages/*.js` | One renderer per page *type*: `home.js`, `service.js` (shared by information/servers/storage/backup — same shape, different content), `dataprotection.js` (the one page with no original — pure ТЗ), `about.js`, `certificates.js`, `clients.js`, `vacancies.js`, `contacts.js`, `policy.js`, `notfound.js` (the single language-agnostic 404). |
| `src/styles/0N-*.css` | Concatenated **in filename order** by `build.js` into one `dist/assets/css/site.css` (numbered prefixes control the order — tokens → base → header → hero → components → footer → modal → motion). |
| `src/js/main.js` | The entire client runtime, vanilla, no deps: header dropdowns/burger, scroll-reveal animations (IntersectionObserver), count-up stats, modal/dialog system + focus trap, phone mask, form validation (no backend — see `PROD TODO` comments), lightbox, lazy-loading for decorative media, hover/touchstart prefetch (no-ops on `file://`). |
| `build.js` | The build script. `node build.js` wipes and regenerates `dist/` from scratch: renders all 37 HTML files, bundles+minifies CSS, copies JS, copies `assets/`, writes `sitemap.xml`/`robots.txt`/`site.webmanifest`. |
| `assets/` | Repo-local copy of the design assets, already optimized (see `scripts/prepare_assets.js`) — this is what `build.js` copies into `dist/assets/`. Never edit files here by hand; regenerate via the script from the read-only source in `Cowork/Projects/zbs.kz/design_assets/`. |
| `dist/` | The build artifact. Fully static, works via `file://` and via GitHub Pages from a subpath (all paths are relative, computed per-page by `src/templates/util.js`'s `linkTo`/`assetsRel`). This is what gets deployed. |
| `docs/` | `css_passport.json` + `reference/*.png` (Playwright-captured ground truth from the live original), `raw_content/*.json` (raw scraped text per page/language, used to hand-build the content dictionaries), `improvements.md`, `security.md`, `comparison.md`, `lighthouse/*.report.json`. |
| `scripts/` | `passport.js` (style+screenshot scraper), `scrape_content.js` (text scraper), `prepare_assets.js` (image/font optimization pipeline — run this before `build.js` after any asset change), `woff_to_woff2.py`, `serve.js` (tiny static server for Lighthouse, since Lighthouse needs http:// not file://), `selfcheck.js` (opens every page headless, checks console/external-requests/a11y-basics), `interaction_test.js` (dropdowns/modals/lightbox/lang-switch/keyboard behavior). |

## Build

```bash
npm install                  # playwright, sharp, wawoff2 (dev deps only, never shipped)
node scripts/prepare_assets.js   # regenerate assets/ from design_assets/ (only needed after an asset change)
node build.js                    # regenerate dist/ from src/ + assets/
node scripts/selfcheck.js $(find dist -name index.html -o -name 404.html)   # console/a11y/external-request check, all pages
node scripts/interaction_test.js # dropdowns, modals, lightbox, lang switcher, keyboard nav (needs `node scripts/serve.js &` running first)
```

Lighthouse (needs a real HTTP server, not `file://`):
```bash
node scripts/serve.js &
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  npx lighthouse http://localhost:8123/ --form-factor=mobile --screenEmulation.mobile=true \
  --throttling-method=simulate --chrome-flags="--headless=new --no-sandbox"
```

## Non-obvious things a future editor should know

- **Never nest `<a>` inside `<a>`.** Bit us once already (service cards on the homepage): browsers silently repair invalid nested anchors by splitting the DOM, which looks like a completely unrelated rendering bug (duplicated/empty elements) rather than an HTML validity error. If a card needs both a full-card click target and independent inline links (vendor chips), give the title/arrow their own `<a>` and make the chips siblings, not children, of that link — see `.service-card-link::after` in `05-components.css` for the "stretched link" pattern used instead.
- **`<link rel="preload" as="font">` needs `crossorigin`, which breaks `file://`.** Per the Fetch spec, `font` destination requests are always CORS-mode, so a preload without `crossorigin` gets double-fetched (different cache key) — but adding `crossorigin` makes the preload fail outright under `file://` (null origin, CORS requires http/https): verified directly (Playwright), it throws a real CORS console error + failed-request event per font, which fails `scripts/selfcheck.js`/`scripts/file_protocol_test.js`. Final-pass update (n1/n4, review round 2): `font-display` was arbitraged back to `swap` (brand correctness over the Performance-score delta `optional` bought — BUILD_SPEC §4 requires Gill Sans Nova to render, and `optional` could permanently skip it on a slow first visit), and as compensation the two above-the-fold weights (Book 400, SemiBold 600) **are** now preloaded in `layout.js` — but deliberately **without** `crossorigin`, since that's the one attribute combination that doesn't break either context: no console errors on `file://` (confirmed), and a same-page Lighthouse A/B showed it's a small net win over no preload at all on http (97/1.4s FCP vs. 96/1.7s FCP) despite the browser not being able to reuse the preloaded bytes for the real fetch. `font-display: swap` still carries the load for Light 300 / Medium 500 (left unpreloaded — unused above the fold).
- **A CSS container cannot query its own size to style itself.** `container-type: inline-size` has to live on an *ancestor* of whatever you want to write `@container` rules for. Bit us on the header: `.header-pill` had `container-type` on itself while also trying to shrink its own `gap` via `@container` — the rule silently never applied (not an error, just inert), causing real horizontal overflow on narrow phones. Fixed by moving `container-type` up to `.site-header`.
- **`frame-ancestors` cannot go in a meta CSP tag** — the CSP spec only honors it via a real HTTP header; a meta delivery is ignored *and* prints a console warning, which fails BUILD_SPEC's "zero console warnings" bar for a directive that doesn't even do anything there. It's documented in `docs/security.md` as a production-server header instead (GitHub Pages can't set custom headers at all).
- **Content dictionaries are structurally identical across languages by construction.** `ru.json` is authoritative; `kz.json`/`en.json` must have the same keys, same array lengths, same nesting — only leaf string values (and the KZ/EN equivalents of vendor "modal" long-form text) differ. If you add a field to one page's content, add it to all three files.
  - **One deliberate, documented exception: `pages.servers.portfolio.items`.** `ru`/`en` have 1 item (Hewlett Packard); `kz` has 2 (Hewlett Packard + a full-text DELL modal). This is not a bug and round 4 explicitly ruled against "fixing" it into parity — verified directly against the live original (`zbs.kz/server/kz` genuinely shows two portfolio cards; `zbs.kz/server` — the RU page — genuinely shows one), so the asymmetry reproduces a real content difference on the live site, not an editorial slip on our side. First identified in round 2 (see `docs/improvements.md`'s KZ-content-asymmetries note) and reconfirmed in review round 4 (R4-9). If a future pass touches this page, leave the length mismatch as-is; the invariant above still holds for every other page/field in the three dictionaries.
- **The 404 page is the one exception to "every page has a `lang`."** It's a single file at the dist root (`dist/404.html`, required for GitHub Pages' automatic 404 handling) showing all three languages at once — see `src/pages/notfound.js` for how it keeps exactly one `<h1>` (RU) with KZ/EN as visually-identical `<h2>`s, to stay a11y-clean despite showing three languages on one page.
- **Full-page Playwright screenshots can make scroll-triggered content look broken when it isn't.** `.reveal` elements only get `.is-visible` (and thus become visible) once they've actually intersected the viewport per `IntersectionObserver`; Playwright's `fullPage` screenshot doesn't always trigger that the way a real scroll does. If a screenshot looks like whole sections are missing, scroll the page programmatically first (`window.scrollTo` in a loop with small waits) before capturing — see the pattern in `scripts/interaction_test.js`/session notes, not a real content bug.
