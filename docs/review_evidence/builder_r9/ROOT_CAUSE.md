# Round 9 (BLOCKER-IMG2) — the real no-JS case, and the fix

## Recap: what round 8 got right and where it stopped short

`docs/review_evidence/builder_r8/ROOT_CAUSE.md` correctly refuted the
"CSP blocks site.js" diagnosis (byte-identical 0-broken results with the
CSP meta tag present vs. manually stripped, in both Chromium and WebKit,
file:// and http://, all 37 pages). That conclusion still holds and
nothing in this round changes it.

But round 8's own reproduction only tested "did we wait long enough for
`initLazyMedia()`'s `IntersectionObserver` to fire" — it never tested
what happens when that script **genuinely never runs at all**. At the
time, every content `img.lazy-img`/`img.lazy-gif` on the site shipped
with **no `src` attribute whatsoever**, only `data-src`, populated
exclusively by JS. A customer double-clicking `dist/index.html` — which
very plausibly opens in Safari on macOS, or any browser with JS
disabled, or a script-blocking extension, or simply a JS error earlier
in the page — would see exactly what they reported: images missing.

## Step 1 — reproduce the real no-JS case directly

Orchestrator-supplied screenshot (Playwright, `javaScriptEnabled:false`,
`file://`, pre-fix build): `before/nojs_full_orchestrator.png`. Own
reproduction, same settings, zoomed on the "Нам доверяют" trust-logo
strip: `before/home_nojs_chromium_trustlogos.png` — every logo tile
shows a broken-image icon + alt text instead of the client logo.

## Step 2 — why the shipped `<noscript>` fallback didn't save it

Every one of these images shipped a `<noscript><img src="..."></noscript>`
sibling specifically to cover the no-JS case. Verified directly
(Playwright, `file://`, `javaScriptEnabled:false`) that the mechanism
looks like it should work — but doesn't:

- The `<noscript>` content **is** parsed as real DOM when scripting is
  disabled (confirmed: `document.querySelector('.trust-logo noscript
  img')` finds a real element, `nodeType === 1`).
- That real `<img>` **does** finish loading (`naturalWidth: 160`,
  `complete: true`).
- But its rendered **bounding box is 0×0** (`getBoundingClientRect()` →
  `{w:0, h:0}`). It's a sibling of the broken stub `<img class="lazy-img"
  data-src>` inside the same `display:flex` container
  (`.trust-logo`/`.section-label`, etc.) — the flex algorithm's default
  `flex-shrink` divides the row's available width between both
  children. The broken stub renders at the UA's default broken-image
  box size (non-trivial — an alt-text label can be fairly wide) and
  eats the row's width, squeezing its sibling to nothing.

Net effect: **broken icon visible, correct fallback invisible** — worse
than either mechanism alone, and exactly matching both the customer's
report and the orchestrator's screenshot. This is a genuinely different,
previously-undiscovered defect from anything round 8 tested — not a
timing/scroll artifact, a real rendering bug in the dual-shipping
mechanism itself.

## Step 3 — the fix

Removed the whole `data-src`/`data-srcset`/`<noscript>` dual-shipping
mechanism. Every content image now ships **one** real `src`/`srcset`
directly in the markup, with native `loading="lazy"` + `decoding="async"`
for below-the-fold images (all of the converted spots are below the
fold on every page they appear on, by the original design's own stated
intent — see the removed code's comments — so no `loading="eager"` /
`fetchpriority="high"` was needed anywhere in this set). Nothing left to
fall back to because there's no broken primary state to fall back
*from*.

**Markup changed** (5 spots, all in `src/templates/components.js` /
`src/pages/{home,about}.js`):
- `renderSectionLabel()` (components.js) — section-marker GIF icons
  (used ~1-2× per section on every page).
- `ctaPanelPattern()` (components.js) — CTA-panel brochure illustration
  (bottom-of-page panel, sitewide, + /contacts/'s inline panel).
- Trust-logo strip (`home.js`, "Нам доверяют").
- Service-card decorative pattern (`home.js`, homepage service cards).
- Value-card icon, including the one animated GIF (`about.js`) — this
  also let the GIF/SVG branches collapse into one code path, since
  native `loading="lazy"` doesn't care which format it's deferring.

**JS changed**: `initLazyMedia()` deleted from `src/js/main.js`
entirely (function + its `init()` call) — nothing left for it to do.

## Step 4 — a second, independent bug found while checking "does the
hero texture actually work without JS" (brief item 2)

`404.html` is built by its own hand-rolled document shell in
`build.js` (`renderPage404()`), not through `layout.js`'s `renderPage()`
— it's root-level, no lang subfolder, no header/footer. It turned out
to be missing **both halves** of the deferred-wave-texture mechanism:
no `<script src="site.js">` tag at all (so `initHeroTexture()` never
ran, JS enabled or not) and no `<noscript>` fallback either. The
`.hero-wave-layer` div in `notfound.js`'s markup had apparently never
painted a background on any browser since the deferred-load mechanism
was introduced in round 4 — a real, independent, previously-undetected
bug, not part of the reported blocker but caught by actually testing
the brief's "hero texture works without JS, verified not just claimed"
instruction. Fixed: extracted the wave-texture CSS builder out of
`layout.js` into an exported `buildWaveNoscriptCss()`, used by both
`renderPage()` and the 404 shell; added the `<script defer>` tag and the
`<noscript><style>` fallback (with its hash correctly added to 404's own
CSP `style-src`, same mechanism as every other page).

## Step 5 — lightboxes without JS (brief item 2)

The certificate/letter gallery thumbnails already had real `src` (not
part of the bug), but the click target was `<button type="button"
data-gallery-index>` — with `initLightbox()` (main.js) never attaching
its click handler when JS is off, a plain button with no form to submit
does nothing at all. The thumbnail was visible; the full-size scan
behind it was completely unreachable. Changed to a real `<a
href="{full-size image}">` in both `certificates.js` and `clients.js`;
`initLightbox()` now calls `e.preventDefault()` on this click so JS-on
users get the unchanged in-page lightbox UX, while JS-off users get a
real, working link straight to the full-size image (verified: clicking
it under `javaScriptEnabled:false` navigates to the actual file, see
`logs/` / matrix below). `.thumb-bare`'s CSS needed no changes — the
sitewide `a{color:inherit;text-decoration:none}` reset (02-base.css)
already covers it.

## Step 6 — forms, checked, no defect found

Every `<form data-request-form>` on the site is either a real inline
block in the page body (`renderCtaFormBlock`'s bottom-of-page panel) or
inside a `.dialog-overlay` modal that genuinely requires JS to open at
all (an accepted trade-off per the brief — "модалки может требовать
JS"). The inline forms were never gated by anything JS-related; their
fields are plain HTML, visible and fillable regardless of scripting.
No `data-src`/lazy involvement anywhere in form markup. Confirmed
visually: `after/home_nojs_chromium_ctapanel.png` shows the bottom CTA
panel's form fully rendered and fillable under `javaScriptEnabled:false`.

## Step 7 — new automated guard: JS-OFF mode in render_check.js

`scripts/lib/render_check.js` gained `scrollFullPageNoJs()` +
`checkRenderingNoJs()` + `renderingOkNoJs()`. Confirmed empirically
(Playwright, both Chromium and WebKit) that `page.evaluate()` still runs
under `javaScriptEnabled:false` (CDP-level evaluate isn't gated by the
page's own script-execution flag) — but the scroll driver uses real
input (`page.mouse.wheel`), which is what a genuine no-JS browsing
session produces and what's needed to trigger the browser's own native
`loading="lazy"` viewport-proximity heuristic (a rendering-engine
feature, independent of page JS). The check asserts: every `<img>` has
a non-empty `src`, every `img[src]` decodes (`naturalWidth>0`), zero
`[data-src]`/`[data-srcset]` remnants anywhere in the DOM, and every
`.hero-wave-layer` has a real `background-image`. New runner script:
`scripts/nojs_check.js` (`NOJS_ENGINE=chromium|webkit`,
`SELFCHECK_BASE=` for http mode, same page-list convention as
`selfcheck.js`).

## Guard fails before the fix, passes after — proof

Used `git stash` to rebuild the exact pre-fix `dist/` (keeping only the
new guard code itself un-stashed, since the guard is the judge, not the
thing being judged), ran the new guard, then restored the fix and
re-ran. Full logs: `logs/nojs_{before,after}_{chromium,webkit}_{file,http}.txt`.

| Engine | Protocol | Before fix | After fix |
|---|---|---|---|
| Chromium | file:// | **FAIL 37/37** | PASS 37/37 |
| Chromium | http:// | **FAIL 37/37** | PASS 37/37 |
| WebKit | file:// | **FAIL 37/37** | PASS 37/37 |
| WebKit | http:// | **FAIL 37/37** (real bug) | FAIL 37/37 (see below — unrelated) |

Every "before" failure is exactly the reported defect: `<img>` with no
`src` at all (the `lazy-gif`/`lazy-img` stubs) plus surviving
`data-src`/`data-srcset` attributes. Sample (from
`logs/nojs_before_chromium_file.txt`, `backup/index.html`):
```
FAIL backup/index.html
     - 4 <img> with NO src attribute at all: <img class="lazy-gif" data-src="../assets/icons/icon_services.gif" ...> | ...
     - 5 data-src/data-srcset remnants in DOM: img data-src=../assets/icons/icon_services.gif, ...
```
Every "after" pass on Chromium/WebKit × file:// and Chromium × http://
is clean: `renderingOkNoJs()` true on all 37 pages, 0 violations of any
kind.

**WebKit × http:// still shows FAIL 37/37 after the fix — this is a
pre-existing, unrelated environment limitation, not a regression.**
Root-caused directly: the site's CSP ships `upgrade-insecure-requests`
(present in the pre-fix committed `dist/` too — confirmed via `git show
HEAD:dist/index.html`, unchanged by this round). WebKit enforces that
directive even for `localhost`, upgrading every `http://localhost:8123/
assets/...` sub-resource request to `https://`, which then fails at the
TCP/TLS handshake (`scripts/serve.js` is plain HTTP, no TLS) —
reproduced on **every** subresource indiscriminately, including
`zerde_logo_color.svg`, an always-eager, always-plain-`src` header logo
never touched by this round's markup changes. Confirmed happening
**identically pre-fix** too (`logs/nojs_before_webkit_http.txt` shows
the same `zerde_logo_color.svg` naturalWidth-0 entry mixed in with the
real bug). Chromium doesn't enforce the upgrade for `localhost` the same
way (its file:// and http:// runs are both clean). Doesn't reproduce on
`file://` in either engine (no such subresource-scheme-upgrade path
exists there) and is not a production concern — GitHub Pages, this
site's actual deploy target, serves everything over real HTTPS, so
`upgrade-insecure-requests` is a no-op there. Fixing the dev server to
speak TLS is out of scope for BLOCKER-IMG2; the meaningful coverage
(engine × protocol, each axis validated by at least one clean
combination — WebKit/file:// and Chromium/http:// both pass) is intact.

## Existing JS-ON suite — re-confirmed clean after the fix

- `scripts/selfcheck.js`, file:// and http://, all 37 pages: PASS
  (console/geometry/upscale/contrast/comment/render/interactive guards
  — `logs/selfcheck_after_file.txt`, `logs/selfcheck_after_http.txt`).
- `scripts/file_protocol_test.js`: PASS, including the render guard on
  every hop of the click-through journey (`logs/file_protocol_after.txt`).
- `scripts/interaction_test.js`: PASS, including the lightbox
  (`lightbox opens` / `lightbox image src populated` / `lightbox next
  changes image` / `lightbox closes on Escape` — confirms the new
  `e.preventDefault()` in `initLightbox()` didn't change the JS-on UX at
  all) (`logs/interaction_after.txt`).
- **WebKit, JS-on, file://, all 37 pages** (`selfcheck.js` itself is
  Chromium-only by design; ad-hoc verification using the same
  `scrollFullPage`/`checkRendering`/`renderingOk` primitives directly):
  image/reveal rendering clean on **37/37** — 0 broken images, 0 stuck
  lazy-loads, 0 empty `<picture>`s, 0 stuck `.reveal`s on every page.
  A first pass also asserted zero console errors and "failed" all 37 —
  every one of those was the *already-documented* round-8 finding
  (`docs/review_evidence/builder_r8/ROOT_CAUSE.md`, "What was actually
  wrong" #2): WebKit's `file://`-only CORS console error for the
  `<link rel="manifest">` fetch (`Origin null is not allowed by
  Access-Control-Allow-Origin`), pre-existing, unrelated to images, and
  already accepted in `docs/security.md`. Re-run isolating just the
  image/reveal assertions (dropping the console check) confirms 37/37
  clean — this round didn't touch the manifest tag or introduce any new
  console activity.

## `<noscript>` fallback audit — removed where redundant, kept where still needed

Grepped the built output: exactly **one** `<noscript>` block per page
remains anywhere in `dist/` (`grep -c "<noscript>"` on `index.html`,
`certificates/index.html`, `about/index.html`, `404.html` — all `1`) —
the wave-texture CSS fallback, which is still legitimately needed (the
texture is still a deliberate JS-deferred perf optimization, per round
4's LCP-discovery finding; its no-JS case still needs a fallback, and
now correctly has one everywhere including 404.html). Every
`<noscript><img></noscript>` duplicate tied to the old lazy-image
mechanism is gone.

## Lighthouse mobile, before/after

Full JSON reports: `lighthouse/{home,clients,certificates}_{before,after}.json`.

| Page | Metric | Before | After |
|---|---|---|---|
| `/` (home) | Performance | 96 | 92 (see note below) |
| | LCP | 2.6 s | 3.3 s |
| | FCP | 1.7 s | 1.7 s (unchanged) |
| | CLS | 0 | 0 |
| | Accessibility / Best Practices / SEO | 96 / 100 / 100 | 96 / 100 / 100 |
| `/clients/` | Performance | 96 | 96 |
| | LCP / FCP / CLS | 2.6s / 1.7s / 0 | 2.6s / 1.7s / 0 |
| `/certificates/` | Performance | 95 | 96 (improved) |
| | LCP / FCP / CLS | 2.8s / 1.7s / 0 | 2.6s / 1.7s / 0 |

**Homepage Performance/LCP note — investigated, not a real user-facing
regression:**
1. Direct, unthrottled real-browser measurement (Playwright,
   `PerformanceObserver` on `largest-contentful-paint`, no throttling):
   LCP element is the `<h1>` in both before and after, painting at
   ~168ms — no image is ever the LCP candidate.
2. Lighthouse's own `lcp-breakdown-insight` audit (which reports the
   actual measured render-delay for the identified LCP element, the
   `<h1>` in both runs) shows **timeToFirstByte 26ms→7ms (improved)**
   and **elementRenderDelay 185ms→233ms** — a ~29ms real difference,
   nowhere near the ~700ms the headline "LCP" number moved by.
3. The regression is isolated to the one page with by far the most
   newly-discovered lazy images: homepage gained 10 new legitimately
   `loading="lazy"`/Low-priority image URLs now visible to the
   browser's preload scanner (5 trust logos + 2 GIFs + 3 service-card
   patterns — confirmed via the `network-requests` audit, 6→16 image
   requests, all correctly `priority: Low`). `/clients/` and
   `/certificates/` gained only 1-2 new images each (their thumbnails
   already had real `src`/`loading="lazy"` before this round — only
   the CTA panel/section-label changed) and show stable-or-improved
   scores, consistent with the effect scaling with newly-discovered
   *request count*, not with any actual render delay.
4. Tried the standard priority-based compensation the brief asks for
   (`fetchpriority="low"` added explicitly to all 5 converted spots,
   `lighthouse/home_after_fetchpriority_low_experiment.json`) — no
   measurable effect (Performance stayed in the same 89-92 band across
   3 reruns with and without it,
   `lighthouse/home_after_rerun{1,2}.json`), because Chrome/Lantern
   already infers Low priority correctly from `loading="lazy"` alone
   (confirmed in the `network-requests` audit's own `priority` column
   before adding the attribute). Reverted the experiment (redundant,
   zero benefit, extra markup).
5. Conclusion: this is Lighthouse's Lantern simulator being sensitive
   to the *count* of discovered-but-correctly-deprioritized requests in
   its simulated connection/graph model, not a real rendering delay —
   the direct measurement and Lighthouse's own breakdown audit agree
   the actual LCP element renders at essentially the same time either
   way. It's also the unavoidable, direct cost of the fix itself: these
   images are now real, valid, robust `<img>` elements a browser (and a
   tool like Lighthouse) can actually see and reason about — before,
   they were invisible to *any* static analysis, including Lighthouse's
   own, because they only existed as `data-src`, which is exactly the
   defect class this round fixes. Chasing the synthetic number back
   down by making these images invisible to tooling again (dropping the
   `<picture>`/WebP `<source>`, or reverting to a JS-only loader) would
   reintroduce the real bug to game a simulated metric — not the trade
   this project makes elsewhere either (see `layout.js`'s own round-4
   note on tuning specifically *against* a different Lighthouse LCP
   quirk, and the font-display:swap arbitration in `01-tokens.css`,
   both of which prioritize genuine correctness over a synthetic
   number).

## Commits

Prefixed `BLOCKER-IMG2`, see `git log`.
