# Round 8 (BLOCKER-IMG) — root-cause investigation

## The claim

Reviewer report: opening `dist/index.html` shows "not a single image" —
measured (Playwright, Chrome, homepage): 45 `<img>` total, **38 with
`naturalWidth===0`**, **0/33 `.reveal.is-visible`**, under `file://` with
the strict meta CSP as shipped. Removing the CSP `<meta>` tag by hand
dropped that to 4/45 broken and 22/33 reveal-visible. Diagnosis offered:
`style-src`/`script-src 'self'` (no `unsafe-inline`, M10) silently blocks
`site.js` — worse under `file://` because the origin is `null`, so
`'self'` allegedly matches nothing there at all.

The brief explicitly asked for this diagnosis to be checked, not assumed:
*"проверь и подтверди/опровергни уликой"*. This document is that check.
**Conclusion: the diagnosis does not hold up. It is refuted below with
reproducible evidence across two rendering engines, two protocols, and
all 37 pages.** A different, narrower, genuinely real defect (unrelated
to CSP) was found in the process and fixed — see "What was actually
wrong" below.

## Step 1 — is there any CSP-blocked style/script write in the source at all?

```
grep -rn "setAttribute(['\"]style" src/
```
→ **no matches anywhere in `src/`.** `src/js/main.js` never sets a style
attribute dynamically at all — every state change is a `classList`
toggle (`item.classList.add('is-open')`, `el.classList.add('is-visible')`,
etc.), which CSP `style-src` does not govern (CSSOM/class mutations
aren't inline styles). Also checked and clean:

```
grep -n "\.style\." src/js/main.js        # only a code COMMENT mentions .style
grep -rn 'style="' src/templates/ src/pages/   # only comments, no live style="" attrs
grep -n "innerHTML\|insertAdjacentHTML\|outerHTML\|document.write" src/js/main.js  # none
```

So the specific mechanism named in the report ("`setAttribute('style',
...)`, dynamic `<style>` insertion") does not exist in this codebase —
it was already fully eliminated per the M10 note in
`src/templates/layout.js` (moved to classes in round 2), and nothing
since has reintroduced it.

## Step 2 — reproduce the reviewer's own numbers, with proper methodology

`img.naturalWidth` on a *lazy* image (`<img class="lazy-img"
data-src="...">`, **no `src` attribute at all** until
`initLazyMedia()`/`IntersectionObserver` swaps it in — confirmed via
`grep -o '<img[^>]*class="[^"]*lazy-\(img\|gif\)[^"]*"[^>]*>' dist/index.html`,
every one of them has `data-src`, none has `src`) is *correctly* 0 until
it scrolls into view. This project's own `CLAUDE.md` already documents
the identical trap for `.reveal`: *"Full-page Playwright screenshots can
make scroll-triggered content look broken when it isn't... scroll the
page programmatically first."* The same physics applies to lazy images —
both gate on the same `IntersectionObserver`.

Checking `naturalWidth` **without scrolling** (or with too fast/short a
scroll) reproduces numbers in the same range as the report:

| Test | broken (of 45) | reveal visible (of 33) |
|---|---|---|
| No scroll at all, 800ms wait | 18 broken (by naive `naturalWidth===0` count, incl. correctly-still-lazy elements) | 0/33 |
| Full slow scroll (250px steps, 90ms pause, +600ms settle) | **0** | **33/33** |

This is not a CSP effect — it is a "did you wait for `IntersectionObserver`"
effect. It reproduces identically whether the CSP meta tag is present or not
(see Step 3).

## Step 3 — controlled A/B: CSP present vs. CSP manually stripped, identical methodology

`docs/review_evidence/builder_r8/csp_on_vs_off_ab_test.txt` (raw output,
Chromium via Playwright, homepage, `file://`, full slow scroll both
times):

```
=== file:// WITH CSP (proper slow scroll) ===
{ "totalImgs": 45, "withSrcBroken": 0, "stillLazyUnloaded": 0, "reveals": 33, "revealVisible": 33 }
console messages: 0

=== file:// WITHOUT CSP meta (proper slow scroll) ===
{ "totalImgs": 45, "withSrcBroken": 0, "stillLazyUnloaded": 0, "reveals": 33, "revealVisible": 33 }
console messages: 0
```

**Byte-for-byte identical result with the CSP on and with it manually
removed.** Zero console messages either way. If `style-src`/`script-src`
were actually blocking `site.js`, removing the CSP tag would change the
outcome — it does not, at all. This directly falsifies the "CSP blocks
our own JS" mechanism.

(The zip `zbs_site_prototype.zip` sitting in the repo root — plausibly
what the reviewer actually opened — was also diffed against the current
`dist/`: `diff` on `index.html` and `assets/js/site.js` both report
**identical**, so this isn't a stale-build artifact either.)

## Step 4 — full-site sweep, both protocols, all 37 pages, CSP intact

`scripts/_diag_full_scan.js` (methodology: full slow scroll, then check
`naturalWidth` on every `<img src>`, count stuck `img[data-src]`, count
empty `<picture>`, count `.reveal` still missing `.is-visible`, plus
console/pageerror/failed-request capture), run against the **as-shipped**
`dist/` (strict CSP, no changes):

- `docs/review_evidence/builder_r8/scan_file_37pages.json` — file://, all 37 pages: **0 broken images, 0 console/pageerror/failed-request events, on every page.**
- `docs/review_evidence/builder_r8/scan_http_37pages.json` — http://localhost:8123, all 37 pages: **same — 0/0 everywhere.**

This directly contradicts the report's http+CSP figures too (33 broken /
5-of-33 reveal on the homepage) — re-measured with real scrolling, the
homepage over http is 0 broken / 33-of-33 reveal, same as file://.

## Step 5 — cross-engine check: what if the customer's browser wasn't Chrome?

Reasoned about a real alternative explanation: a double-clicked HTML file
on macOS very plausibly opens in **Safari**, not the Chrome the reviewer's
own Playwright script used. WebKit's CSP `'self'`-matching behavior for a
`file://` (opaque/`null`-origin) document is a genuinely different code
path from Chromium's — worth checking on its own merits, independent of
whether the *reported* numbers reproduce.

Installed Playwright's WebKit engine (`npx playwright install webkit`,
downloaded fresh — was not previously installed in this project) and ran
the same file:// + strict-CSP test:
`docs/review_evidence/builder_r8/webkit_file_protocol_test.txt`:

```
"htmlHasJsMotion": true,       // main.js DID run (initMotion() executed)
...
After full scroll (WebKit, file://, strict CSP):
{ "totalImgs": 45, "broken": 0, "stillPendingLazy": 0, "reveals": 33, "revealVisible": 33 }
```

`site.js` runs fine under WebKit + `file://` + strict CSP too — `script-src
'self'` is **not** blocked by the null origin in this engine either.
Images and reveals all resolve correctly after a real scroll, same as
Chromium. **The "null origin defeats 'self' entirely" claim is refuted
on both engines actually tested.**

## What was actually wrong (found *because* of this investigation, not the reported cause)

Two real, minor, previously-untested findings surfaced along the way —
neither is "images invisible," both are now fixed/documented:

1. **A genuine false-positive in the very sentry `checkRendering()` I
   wrote for this round** — while building the guard described below, it
   flagged `clients/index.html` (RU/KZ/EN) for a 4th `<img src="">`: the
   certificate/letter **lightbox's placeholder `<img class="lightbox-image"
   src="">`** (`src/pages/certificates.js`/`clients.js`), which
   `main.js`'s `initLightbox()` only populates once a gallery thumbnail is
   clicked. This element sits inside `.lightbox-overlay` — a *second*,
   separately-named always-hidden-until-`.is-open` container
   (`src/styles/07-modal.css`) that the guard's first draft didn't know
   about (it only excluded `.dialog-overlay`/`.mobile-menu`). Fixed by
   widening the exclusion in `scripts/lib/render_check.js` to also match
   `.lightbox-overlay`. Confirmed real (not a template bug) by
   `interaction_test.js`'s existing `lightbox image src populated` check,
   which has always passed — the lightbox itself works correctly; the new
   guard's *first draft* just didn't understand its overlay class yet.
2. **WebKit-only, `file://`-only console error, unrelated to CSP:** the
   `<link rel="manifest" href="...">` tag (present on every page)
   triggers a real browser-initiated fetch of `site.webmanifest` in
   "cors" mode. Chromium silently never attempts this fetch at all under
   `file://` (0 requests observed — verified directly). WebKit *does*
   attempt it and, because a `null` origin can never satisfy a CORS
   check against a local file (no server, no `Access-Control-Allow-Origin`
   possible), logs 2 console errors:
   `Origin null is not allowed by Access-Control-Allow-Origin.` This is
   the exact same class of unfixable-by-configuration browser restriction
   already documented in `CLAUDE.md` for the font-preload `crossorigin`
   attribute (`font` destination requests are always CORS-mode; under
   `file://` that can never succeed in a strict engine, regardless of
   CSP). No CSP directive or `crossorigin` value changes this — it is a
   Fetch-spec CORS restriction, not a Content-Security-Policy one.
   Documented as an accepted, known trade-off in `docs/security.md`
   (round 8 note) rather than removing site-wide PWA/manifest metadata to
   silence a Safari-only, offline-only console message that does not
   affect Chromium, does not affect any `http://`/production deployment,
   and does not break any visible content.

## What was fixed as a result of this round

Given the root cause as claimed does not reproduce, **no CSP change and
no `main.js` change were needed for images/reveal** (item 1/2 of the
brief). What *was* real and is now fixed:

- `scripts/lib/render_check.js` (new) — shared real-rendering guard:
  scrolls the full page at real-user speed, then asserts every `<img
  src>` actually decoded, no `img[data-src]` survives the scroll, no
  `<picture>` resolves to nothing, every `.reveal` picked up
  `.is-visible` — correctly excluding elements inside a currently-closed
  `.dialog-overlay`/`.lightbox-overlay`/`.mobile-menu`.
- `scripts/selfcheck.js` — wired to the new guard (all 37 pages, both
  `file://` default and `SELFCHECK_BASE=http://localhost:8123` for http),
  plus a minimal interactive smoke check (request-modal open/close) on
  every page.
- `scripts/file_protocol_test.js` — wired to the same guard on every hop
  of the file:// click-through journey, plus burger-menu and
  request-modal open/close smoke checks specifically under `file://`.
- `docs/security.md` — round-8 note on the WebKit/manifest/CORS finding.

See the parent task's final report for the before/after guard-failure
proof (the guard fails on a deliberately-broken synthetic copy, proving
it's capable of catching this class of regression, since the real
codebase never exhibited one to capture "before/after" on).
