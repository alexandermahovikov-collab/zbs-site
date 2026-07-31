# Round 12 (UX-FIX) — four customer-reported defects

Customer reviewed the site in Safari after the round-11 CSP fix restored it and
reported four things. All four are reproduced with numbers here, fixed, and
re-measured. Every figure below is from Playwright against the live original
(`scripts/ux_measure_orig.js`) and against our own build
(`scripts/ux_measure.js`), not from inspection by eye.

## How to re-derive any number in this document

```bash
node scripts/serve.js &                                  # PORT=8130 if 8123 is taken
node scripts/ux_measure_orig.js                          # live zbs.kz reference
SHOTS=1 ENGINE=chromium node scripts/ux_measure.js after http://localhost:8130
SHOTS=1 ENGINE=webkit   node scripts/ux_measure.js after http://localhost:8130
node scripts/ux_shots_orig.js                            # original screenshots
```

Layout of this directory:

| Path | What |
|---|---|
| `original/` | Live zbs.kz — `original_measurements.{json,txt}` + `orig_*.png` |
| `before/` | Our build at commit `9c7aa23` (pre-UX-FIX), both engines |
| `after/` | Our build after this round, both engines |

`before/` was produced by serving the pre-change `dist/` extracted straight out
of git (`git archive 9c7aa23 dist`) on a second port, so before and after were
measured by the *same* harness in the *same* session — the comparison is not
against remembered numbers.

The `measure_<engine>.json` / `digest_<engine>.txt` in each directory are the
complete captures — every page at every width, nothing pruned. The **screenshots**
are a kept subset (home / information / servers, plus the burger and card-hover
crops) and were re-encoded as palette PNGs, 84MB → 15MB; re-run the commands
above with `SHOTS=1` to regenerate the full set losslessly.

---

## #1 — "сайт не занимает всю ширину экрана" (the main one)

**Root cause.** `--container: 1240px` + `--gutter: 52px` in `01-tokens.css`.
Past ~1344px viewport the content box stopped growing entirely and every extra
pixel became margin.

**The original's rule, measured.** `h1`'s left edge on `https://zbs.kz/information`:

| viewport | 1440 | 1680 | 1920 | 2000 | 2560 | 3200 | 3840 |
|---|---|---|---|---|---|---|---|
| original h1 left | 54 | 63 | 72 | 75 | 96 | 120 | 144 |
| as % of viewport | 3.75 | 3.75 | 3.75 | 3.75 | 3.75 | 3.75 | 3.75 |
| original h1 font-size | 46px | 46px | 46px | 46px | 46px | 46px | 46px |

Flat 3.75% at every width, so the content box is a constant **92.5%** of the
viewport — and the type does **not** scale with it. "Fluid box, fixed type".

**Is there a ceiling?** No. Checked out to 3840px (4K); the ratio holds to the
pixel. So no cap was introduced — any cap would recreate this exact complaint at
whatever width was chosen. Long-form text is protected independently and always
was (`.section-head` 720px, `.u-mw-900` on the policy/legal body, `.cta-inline p`
56ch, `.service-card-desc` 32ch), so removing the ceiling cannot produce
full-width unreadable paragraphs. Verified visually at 2560 —
`after/chromium_home_2560_top.png`.

**Ours, before vs after** (content box left edge / width, `/information`):

| viewport | before left | before width | after left | after width | original left |
|---|---|---|---|---|---|
| 1440 | 152 (10.6%) | 1136 | **54 (3.75%)** | 1332 | 54 |
| 1680 | 272 (16.2%) | 1136 | **63 (3.75%)** | 1554 | 63 |
| 1920 | 392 (20.4%) | 1136 | **72 (3.75%)** | 1776 | 72 |
| 2000 | 432 (21.6%) | 1136 | **75 (3.75%)** | 1850 | 75 |
| 2560 | 712 (27.8%) | 1136 | **96 (3.75%)** | 2368 | 96 |

Exact match with the original at all five widths, both engines.

The header pill obeys the same rule on the original and now does for us too
(1440: `54..1386`, 2000: `75..1925` — 92.5% in both).

**Mobile floor.** `max(24px, 3.75%)` crosses over at exactly 640px
(0.075 × 640 = 48 = 2 × 24), which is also where the live original switches to
its own fixed 24px mobile gutters — the floor lands on the original's real
breakpoint, not an invented one. At 390px our pill measures `24..366`, the
original's measures `24..366`.

Files: `src/styles/01-tokens.css`, `src/styles/02-base.css`,
`src/styles/03-header.css`.

---

## #2 — vendor circles in the hero are in the wrong place

**Before**, `/information` at 2000px: `.hero-badges` was a sibling of
`.hero-grid`, i.e. a full-width strip **under** the h1 — box `left=432 top=478
width=1136`.

**Original**, same page and width: a compact cluster at the **top of the right
column**, above the intro paragraph, sharing its vertical divider:

| | left | top |
|---|---|---|
| circles | 1194 | 298 |
| intro paragraph | 1194 | 435 |
| divider | x=1134 | spans 298..538 |

The circles also **overlap** — diameter 68px, left edges at
1194/1252/1310/1369/1427, a 58px pitch, so each covers 14.7% of the previous.
Computed style on them is `background: rgb(255,255,255)`,
`border: 0.59988px solid rgb(38,67,108)`, `box-shadow: none`.

**After**: the markup moved inside `.hero-lead` (which already draws that divider
as its `border-left`), so the grouping is reproduced structurally rather than
re-positioned by hand. Measured `/information`:

| viewport | circles left/top | intro paragraph left/top | overlap ratio |
|---|---|---|---|
| 1440 | 866 / 334 | 866 / 418 | 0.143 |
| 2000 | 1180 / 334 | 1180 / 418 | 0.143 |
| 2560 | 1494 / 334 | 1494 / 418 | 0.143 |

Circles above the intro, sharing its left edge, overlap 0.143 vs the original's
0.147. Identical in Chromium and WebKit.

**Deliberately not changed — circle diameter.** The original scales its circles
with the viewport (3.4% of vw: 49px at 1440, 68px at 2000). Ours stays a fixed
56px because these circles carry the R4-6 / R5-13 badge marks and `badgeText`
fallbacks, which two review rounds tuned for a ~32px content box; shrinking to
the original's 49px at 1440 would walk straight back into the "unreadable blob"
defect those rounds fixed. 56px sits between the original's 1440 and 2000
values. Report #2 was about placement, not size.

**Caught during after-review**: adding the 1px border shrank the content box
32px → 30px (`box-sizing: border-box`) and wrapped "Fortinet" onto two lines.
Padding went 12px → 11px so `56 - 2×11 - 2×1 = 32px` restores the exact box those
rounds sized for. Re-verified on all four service pages: every `badgeText` badge
renders on one line.

**Finding, NOT actioned — per-page badge presence.** The original does not show
the same circles on every service page:

| page | original circles | ours |
|---|---|---|
| `/information` | 5 | 5 |
| `/copy` (backup) | 2 | 2 |
| `sistemy-xraneniya-dannyx` (storage) | 2 | 3 |
| `servernoe-oborudovanie` (servers) | **0** | 5 |

Placement is identical on every page that has them (always `left=1194 top=298`
at 2000px), which is what was reproduced. The servers page having *no* circles
at all on the original is a **content** difference, not a placement one, and
removing them would silently undo review-round-4's sanctioned xFusion
dark-badge treatment for that exact page. Left as-is and raised for a decision
rather than actioned unilaterally.

Files: `src/pages/service.js`, `src/styles/04-hero.css`.

---

## #3 — burger appears in the wrong place

Two distinct defects; the second was found while reproducing the first.

### (a) Placement — the reported one

`.header-pill` is a flex row and `.header-nav` was the only child with
`flex: 1 1 auto`. While the nav is visible it absorbs free space and everything
after it is pushed right. But the collapse rule sets `.header-nav` to
`display: none` — removing the one growing item — so the survivors are all
`flex: 0 0 auto` and pack against the **left**.

| viewport | pill (before) | burger (before) | gap to pill's right edge |
|---|---|---|---|
| 900 | 20..880 | 425..469 | 411px |
| 768 | 20..748 | 425..469 | 279px |
| 600 | 20..580 | 425..469 | 111px |

The burger box is *literally identical* at all three widths — it was not
tracking the pill at all.

Fixed by giving the free space to `.header-phone`, which reproduces the
original's phone+cta+burger right-hand grouping (original at 768px: pill
`74..694`, phone `438..616`, burger `632..688`) and puts the burger flush right
in one move. **After: inset exactly 12px from the pill's right edge at every
width from 1199 down to 320** — that is the pill's own `padding-right`, i.e.
flush by construction, not a hand-tuned offset.

### (b) Timing — §6.8 was not actually being honoured

`.header-nav` is `flex: 1 1 auto; min-width: 0`, so rather than forcing a
collapse it silently shrank below its content width, and the nav links
(`white-space: nowrap`) spilled out and printed **on top of the phone number**:

| viewport | 1240 | 1220 | 1200 | 1190 | 1160 | 1080 | 1024 | 960 |
|---|---|---|---|---|---|---|---|---|
| gap, last nav item → phone | +42.7 | +24.2 | +5.7 | **−3.5** | −31.3 | −105 | −157 | −216 |

Real text-on-text overlap from 1190px down to the old 900px collapse — a ~290px
band over common laptop widths. See `before/chromium_burger_1024.png`:
"Контакты" is printed straight through the phone number. **Pre-existing** — the
same measurement on the pre-change build overlaps from 1120px; making the pill
fluid for #1 widened the existing band by ~40px, which is what surfaced it.

Threshold moved 900px → **1199px**, on two independent lines of evidence:

- the live original switches at exactly that point — bisected, burger absent at
  1200px, present at 1199px (and its pill goes fluid-1110px → fixed-940px there);
- our own measured overflow point is 1190px, so 1199 clears it by 9px.

The collapse is now the original's own three-stage one:

| range | pill contents | original at same width |
|---|---|---|
| ≥1200 | logo, nav, lang, phone, cta | same |
| 901–1199 | logo, phone, cta, burger | 1180px: cta 871..993, burger 1003..1049 |
| 461–900 | logo, phone, burger | 900/768px: same |
| ≤460 | logo, phone-icon, burger | (V13's stage, untouched) |

Fit check at the tightest point (1199px, pill 1109px): 156 + 169 + 141 + 44 +
3 gaps 84 + padding 36 = 630px, 479px of slack.

### (c) Latent overflow at narrow widths — also fixed

While verifying (a) across the full sweep, the pill turned out to overflow its
own rounded shape (burger hanging outside the white pill) in two bands the
review cycle stepped over — it sampled 390px and 768px, both of which sit in the
healthy gaps. Measured **on the pre-change build**: broken at 461/480/500 and at
320/375/380 — 375px is iPhone SE 2/3 and iPhone 12 mini.

Thresholds re-derived from each stage's measured intrinsic width against the
available `viewport − 48`:

| stage | needs | requires viewport ≥ | threshold set |
|---|---|---|---|
| phone text on, gap 28, pad 24/12 | 461px | 509px | 520px |
| phone text off, gap 28, pad 24/12 | 342px | 390px | 400px |
| phone text off, gap 10, pad 16/12 | 298px | 346px | 360px |
| + 30px logo | 265px | 313px | — |

After: **zero overflow and 12px burger inset at every width from 320 to 1440.**
At 320px (the width BUILD_SPEC §6.8 names explicitly) it now fits with 7px to
spare instead of hanging 26px out.

R5-21's 38px logo is untouched except inside the ≤360px stage, which §6.8
already reserves for tightening rather than hiding.

Files: `src/styles/03-header.css`.

---

## #4 — arrow disappears on hover over the round card button

**Root cause.** `ICONS.chevRight` is `<path ... stroke="currentColor">`. That
`stroke` is a **presentation attribute on the path itself**, and a presentation
attribute always beats a value inherited from an ancestor — so
`.card-arrow svg { stroke: #fff }` never reached the path. The path kept
resolving `currentColor` against `.card-arrow`'s `color`, which the hover rule
never touched.

Measured (Playwright hover, computed styles, homepage service cards):

| | background | path stroke | contrast |
|---|---|---|---|
| idle | `rgb(244,247,251)` | `rgb(18,46,86)` | 12.60:1 |
| **hover, before** | `rgb(18,46,86)` | `rgb(18,46,86)` | **1.00:1** |
| hover, after | `rgb(18,46,86)` | `rgb(255,255,255)` | **13.54:1** |

Contrast ratio 1.00 is literally invisible — confirmed visually in
`before/chromium_card_hover.png` (blank navy square) vs
`after/chromium_card_hover.png` (white chevron). Identical on the accent card,
and identical in WebKit.

Fixed by driving `color`, which is what `currentColor` actually reads, and is
the pattern every other icon in this codebase already uses. The two inert
`svg { stroke }` rules were deleted rather than left alongside — leaving an
inert rule in place is what disguised the bug.

Files: `src/styles/05-components.css`.

---

## Regression status

`PORT=8130 bash scripts/full_matrix.sh uxfix_final` — **all cells pass**
(engine × protocol × JS-on/off × `dist`/`dist-offline`), full log in
`docs/review_evidence/fix_safari/matrix_uxfix_final.txt`. The two `KNOWN` cells
are the pre-existing `file://` manifest CORS console message documented in
`docs/security.md` §9/§10, unchanged by this round.

Lighthouse (mobile, simulated throttling):

| page | perf | best-practices | seo | a11y |
|---|---|---|---|---|
| home RU | 89 → **92** | 100 → 100 | 100 → 100 | 96 → 96 |
| about EN | 99 → **98** | 100 → 100 | 100 → 100 | 100 → 100 |
| certificates KZ | 96 → **95** | 100 → 100 | 100 → 100 | 100 → 100 |
| /information/ | — → **98** | 100 | 100 | 100 |
| /clients/ | — → **96** | 100 | 100 | 100 |

No category regressed; the ±1–3 perf movement is normal Lighthouse variance
(the same three pages measured 91/98/96 on an earlier run of the identical
build). Baseline is round 11's `docs/review_evidence/fix_safari/lh_before_*.json`;
this round's raw reports are `fix_safari/lh_uxfix_final_*.json` and
`fix_width/lh_final_*.json`.

The round-11 Safari fix is untouched — `upgrade-insecure-requests` stays out of
the CSP, and both build gates still pass on every build.
