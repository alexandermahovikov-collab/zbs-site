# Round 10 (BLOCKER-IMG3) — pattern/brochure re-check + dist/dist-offline split

Two separate asks arrived from the coordinator this round. Both are
covered here.

## Part A — `.service-card-pattern` / CTA brochure re-check

**Claim 1:** `.service-card-pattern` under JS-off has
`getComputedStyle(...).backgroundImage === "none"` — patterns don't
appear.

**Not reproducible, and the check itself doesn't apply to this
element.** `.service-card-pattern` is a real `<img>` (round 9 converted
it from the old `data-src` stub to a plain `<img src="...">`), not a
CSS-background element — `.hero-wave-layer` is the one thing on this
site that actually uses `background-image`, and that's a different,
unrelated element. Checking `backgroundImage` on an `<img>` will always
read `"none"` regardless of whether the image is rendering correctly or
not; the image's actual content lives in `src`/`naturalWidth`, not a
background property. Verified directly on the current build
(`dist-offline/`, Chromium, `javaScriptEnabled:false`,
`patterns_brochure/computed_style_dump.json`): all 5 first-viewport
`.service-card-pattern` instances have `naturalWidth: 900`,
`complete: true`, `opacity: "0.9"`, non-zero rendered rect
(`~310x310px`), and `computedBackgroundImage: "none"` — the last one
exactly as expected for an `<img>`, not a sign of anything broken.
Screenshots, both engines: `patterns_brochure/service_cards_nojs_chromium.png`,
`patterns_brochure/service_cards_nojs_webkit_distoffline.png` — the 3D
patterns (sphere/spiral/pyramid) are clearly visible, cut off at the
card's bottom-right edge exactly per BUILD_SPEC §5.

**Claim 2:** the CTA brochure (`cta_brochure.png`) has a real `<img src>`
in the DOM but doesn't show up on a JS-off screenshot.

**Not reproducible either.** `naturalWidth: 815`, `complete: true`,
`opacity: "1"`, rendered rect `300x234px`, no ancestor with
`display:none`/`opacity:0`/`overflow:hidden`-clipping it (walked 5
levels of ancestors, all `visible`/`opacity:1` —
`patterns_brochure/computed_style_dump.json`). Confirmed on both
desktop (1280px, `patterns_brochure/cta_panel_nojs_chromium.png`,
`.../cta_panel_nojs_webkit_distoffline.png`) and mobile
(390px, `patterns_brochure/cta_panel_nojs_chromium_mobile390.png`) —
visible in every case. The system-wide automated guard
(`nojs_check.js`'s `checkRenderingNoJs`, which asserts
`naturalWidth>0` for every `<img>` on all 37 pages, both engines) has
been passing 37/37 since round 9 and would have caught either of these
if they were actually broken — it explicitly checks exactly this
condition for exactly these elements.

**Most likely explanation for the two reports:** claim 1 reads like a
check written against `.service-card-pattern`'s *class name*
("pattern" → assumed CSS background) rather than the actual DOM (an
`<img>`); claim 2's "visible before the fix, not after" description
doesn't match anything that changed in this round for that element —
`ctaPanelPattern()` (`components.js`) went from
`data-src`+`<noscript>` straight to a real `src`, never through an
intermediate broken state after round 9 landed. No code change was
needed for either claim; both are documented here with fresh,
reproducible evidence instead.

## Part B — `dist/` vs `dist-offline/` (the Safari-CSP hedge)

Coordinator relayed new first-party information: the customer opened
the broken zip in **Safari** specifically. That's consistent with
everything already found (round 9's real bug reproduced in every
browser/CSP combination tested) — it doesn't, on its own, add evidence
*for* the CSP theory round 8 already tested and found no support for
(byte-identical results with the CSP meta on vs. stripped, in both
Chromium and Playwright's WebKit, `file://` and `http://`, all 37
pages).

**What this round does NOT claim:** that CSP was the cause, or that
removing it "fixes" anything provably broken. Playwright cannot drive
real Safari.app — only its WebKit engine, which is the same
rendering/JS engine but not a byte-identical stand-in for the full
app (Safari layers extra OS-level behavior: sandboxing, Gatekeeper/
quarantine flags on downloaded files, Safari's own local-file
restrictions). There is no tool available in this environment to
launch and drive actual Safari.app, so "real Safari is stricter about
meta CSP on `file://` than Playwright's WebKit" is a claim this round
can neither confirm nor refute directly — full stop, stated plainly
rather than papered over.

**What this round does instead: removes the untestable variable for
the one artifact where the stakes are lowest.** Two build outputs,
one pipeline:

- `dist/` (GitHub Pages) — **unchanged.** Verified byte-identical to
  the pre-round-10 committed state: `git diff --stat -- dist/` is
  empty after a full rebuild. Nothing about the hosted site changed
  this round.
- `dist-offline/` (source for any future zip) — same everything,
  **CSP `<meta>` tag omitted.** Verified programmatically that the two
  artifacts differ by exactly that one tag and nothing else: stripping
  the CSP meta substring out of `dist/`'s HTML with a regex produces a
  string byte-equal to `dist-offline/`'s, checked on the homepage,
  404, and 3 other page/language combinations.

`build.js`'s `build()` now takes `{outDir, emitCsp, label}` and runs
twice at the bottom of the file; `renderPage()` (`layout.js`) and
`renderPage404()` (`build.js`) each gained one `emitCsp` boolean gating
exactly the CSP `<meta>` line. No duplicated pipeline — one code path,
run twice with different output directories.

### Verification matrix — `dist-offline/`, all 37 pages unless noted

| Check | Chromium | WebKit |
|---|---|---|
| `nojs_check.js` (content visibility, JS-off, file://) | 37/37 PASS (`logs/nojs_offline_chromium_file.txt`) | 37/37 PASS (`logs/nojs_offline_webkit_file.txt`) |
| `selfcheck.js` (console/geometry/upscale/contrast/comment/render/interactive, JS-on, file://) | 37/37 PASS (`logs/selfcheck_offline_37.txt`) | not run (selfcheck.js is Chromium-only by design, same as rounds 8-9) |
| `file_protocol_test.js` (5-hop click-through + burger/modal smoke, JS-on, file://) | PASS (`logs/file_protocol_distoffline_chromium.txt`) | not run (Chromium-only by design) |
| `offline_interaction_test.js` (new — dropdown/counters/burger/vendor-modal/lightbox/lang-switch, JS-on, file://) | 11/11 functional checks PASS, 0 console errors (`logs/offline_interaction_distoffline_chromium.txt`) | 11/11 functional checks PASS; console-error check fails, but it's the pre-existing round-8 `<link rel="manifest">` CORS message — confirmed to reproduce **identically on `dist/`** too (`logs/offline_interaction_dist_webkit.txt` vs. `logs/offline_interaction_distoffline_webkit.txt` — same error text, same count, CSP on or off), i.e. proven unrelated to this round |

`offline_interaction_test.js`'s count-up-stat check specifically proves
`initCounters()` actually executes (not just that the static SSR value
happens to already match): sampled mid-animation (differs from the
target, e.g. "18+" vs. final "25+"), then after the full 1.5s duration
(matches the target) — on every engine/artifact combination tested.

### `dist/` (hosted) confirmed unaffected

- Byte-identical rebuild (`git diff --stat -- dist/` empty).
- `selfcheck.js`, Chromium, file://, all 37 pages: PASS
  (`logs/selfcheck_dist_37_recheck.txt`).
- Lighthouse mobile spot-check, homepage: Performance 92, LCP 3.3s,
  FCP 1.5s (`lighthouse/home_dist_spotcheck.json`) — within the same
  range documented in round 9's evidence for this exact page (Lantern's
  request-count sensitivity to the now-native-lazy images, already
  investigated and explained there, unrelated to this round's change).
  Given the artifact is provably byte-identical, this number could not
  have moved for a code reason; the spot-check is confirmatory, not
  diagnostic.

Full logs: `logs/`. Lighthouse: `lighthouse/`. Pattern/brochure
screenshots + computed-style dump: `patterns_brochure/`.
