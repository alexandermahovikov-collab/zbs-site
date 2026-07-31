# Meta-CSP directive review — does anything else behave more strictly in Safari?

Round 11 (SAFARI-FIX). Task: having found that `upgrade-insecure-requests` kills the site in real
Safari on any `http://` origin, audit **every remaining directive** for the same class of problem,
and decide whether a `<meta>` CSP should be shipped in the hosted build at all.

## The failure class being hunted

`upgrade-insecure-requests` was uniquely dangerous because of *what kind* of directive it is. CSP
directives fall into two groups:

- **Allow/deny directives** — `default-src`, `img-src`, `script-src`, … They answer "may this
  request proceed?" against a source list. If the answer is yes, the request is made exactly as
  written.
- **Request-rewriting directives** — `upgrade-insecure-requests` and `block-all-mixed-content`.
  These change *how the URL is fetched*, not whether it is allowed. They are the only ones that can
  send the browser to a different URL than the one in the markup.

Only the second group can produce the observed symptom (every subresource fails at once, on a URL
nobody wrote). And whether they fire depends on whether the browser considers the page origin
"potentially trustworthy" — precisely the point where WebKit deliberately disagrees with Chrome
and Firefox about `http://localhost` (WebKit bugs 250776 / 171934). That disagreement is the whole
bug. **Both members of that group are now banned by a build gate**
(`assertNoSchemeUpgradeDirectives()` in `build.js`), not just the one we were bitten by.

## Directive-by-directive

| Directive | Rewrites requests? | Origin-trust dependent? | Safari risk | Verdict |
|---|---|---|---|---|
| `default-src 'self'` | no | `'self'` resolution differs on `file://` (null/opaque origin) — see below | low, and empirically nil | **keep** |
| `img-src 'self' data:` | no | same `'self'` question | low, empirically nil | **keep** |
| `font-src 'self'` | no | same | low, empirically nil | **keep** |
| `style-src 'self' 'sha256-…'` | no | no — a hash source is origin-independent, matched against the literal bytes of the inline block | none | **keep** |
| `script-src 'self'` | no | same `'self'` question | low, empirically nil | **keep** |
| `base-uri 'self'` | no | no — restricts `<base>`, and there is no `<base>` tag | none | **keep** |
| `form-action 'self'` | no | no — the one form has no backend yet (`PROD TODO`) and never leaves the origin | none | **keep** |
| `object-src 'none'` | no | no — `'none'` is absolute, no origin comparison at all | none | **keep** |
| ~~`upgrade-insecure-requests`~~ | **YES** | **YES** | **total site failure on any http origin** | **REMOVED + gated** |
| `block-all-mixed-content` | **YES** | **YES** | same class (deprecated sibling) | **never present; gated anyway** |

### The one residual question: `'self'` on a `file://` document

Under `file://` the document origin is `null`/opaque, and the spec does not define a useful
`'self'` for it — browsers have historically differed. This is *not* the same failure class (it can
only block a request, never redirect it to a URL that doesn't exist), and it has been examined
twice already:

- **Round 8** ran a controlled A/B — CSP meta present vs. manually stripped, identical methodology —
  across all 37 pages, both Chromium and WebKit, `file://` and `http://`: **byte-identical results,
  0 broken, 0 console messages** either way (`docs/review_evidence/builder_r8/ROOT_CAUSE.md`).
- **Round 10** nonetheless removed the meta tag from `dist-offline/` (the emailed-zip artifact) as a
  hedge, since that channel is the one where a locally-opened file has the least to lose.

Round 11 adds fresh evidence on top, on the fixed build: WebKit under `file://` passes
`nojs_check` (37/37, JS off) and every functional assertion of `offline_interaction_test.js`
(dropdown, count-up, burger, vendor modal, lightbox, language switch) on **both** artifacts. The
only console message is the pre-existing `<link rel="manifest">` CORS complaint ("Origin null is
not allowed by Access-Control-Allow-Origin"), which reproduces identically on `dist-offline/` —
an artifact carrying **no CSP at all** — and is therefore proven unrelated to CSP.

## Decision: keep the `<meta>` CSP in `dist/`

The task explicitly asked whether to keep it, given that (a) GitHub Pages cannot send response
headers, (b) `frame-ancestors` is ignored in meta anyway, and (c) `docs/security.md` already
documents a full header set for a real production server. Keeping it, because:

1. **On GitHub Pages the meta tag is the only CSP that can exist.** Points (a) and (c) argue *for*
   keeping it, not against: the documented header set in §2 is aspirational for a future host
   Zerde controls. Today the site is on Pages, where dropping the meta tag means shipping **no CSP
   whatsoever** — a real reduction in XSS mitigation for a company that sells cybersecurity
   integration, in exchange for nothing measurable.
2. **The directive that actually caused the outage is gone, and its entire failure class is gated.**
   Removing the remaining eight would be treating the symptom's neighbourhood rather than its cause.
3. **The remaining directives are empirically clean in the browser that was broken**, in all three
   modes, on both artifacts (matrix below). There is no evidence left to act on — and round 8's A/B
   already showed the CSP was not the `file://` culprit either.
4. **`frame-ancestors` being inert in meta (point b) is not an argument about the other eight.** It
   is already deliberately omitted from the meta tag for exactly that reason (it would log a console
   warning for a directive that does nothing) and documented as a server header instead.

`dist-offline/` keeps its round-10 no-CSP form — unchanged by this round.

## Verification (fixed build)

| engine | protocol | JS | artifact | result |
|---|---|---|---|---|
| WebKit | `http://localhost:8123` | on | dist | PASS — 0 scheme upgrades, 0 failed requests, 0 console errors, `site.js` executed, 0 broken images, full interactive sweep |
| WebKit | `http://localhost:8123` | on | dist-offline | PASS (same assertions) |
| Chromium | `http://localhost:8123` | on | dist / dist-offline | PASS |
| WebKit | `file://` | off | dist / dist-offline | PASS (37/37 pages) |
| WebKit | `file://` | on | dist / dist-offline | all functional checks PASS; only the pre-existing manifest-CORS console message |
| Chromium | `file://` | on/off | dist / dist-offline | PASS |

Full log: `matrix_after.txt`. Before/after transport measurements: `probe_BEFORE_http.txt` /
`probe_AFTER_http.txt`. Gate proofs: `gate_proof.txt`.

`https://` is covered by construction rather than by a local test: with
`upgrade-insecure-requests` gone, an https origin has nothing left to upgrade, and every remaining
directive is a source-list/hash check that does not vary by scheme. The customer checklist in the
final report covers confirming this on the live Pages URL.
