# KZ content review — round 1

Reviewer: automated strict-review pass. Scope: `src/content/kz.json`, `dist/kz/**`, vs the 11 live original KZ pages on zbs.kz (fetched 2026-07-25, all HTTP 200). Raw extracted text of every live page saved to `docs/review_evidence/round1/logs/kz_live_*.txt` (curl + custom tag-stripping, block-per-line).

## Overall verdict

KZ content is **broadly correct and largely verbatim** where the original publishes Kazakh text. No wholesale mistranslation, no Russian-language leakage, no fabricated content was found. Header/nav, footer, modal, CTA block, About page, Certificates/Clients hero text, and all five vendor-portfolio long-form descriptions (Palo Alto, SentinelOne, Fortinet, DNSSense, Thales, HPE, Dell, Dell EMC, Infortrend, Veeam, Commvault) match the live originals almost word-for-word (spot-checked with programmatic diff, not just eyeballing). The issues found below are real but narrow: one nav-label ambiguity, one modal-field wording drift, several small undocumented "cleanups" of the original's own broken punctuation/typos, a handful of inherited Latin/Cyrillic homoglyphs on the policy page, and one transparency gap (a vacancy whose Kazakh text has no original counterpart at all).

## Findings

1. **Nav "Вакансии" label picks the minority original variant** (minor).
   `src/content/kz.json:31,54` (`nav.about.items[3].label`, `footer.menu[6].label`) = `"Бос орындар"`.
   The original site actually uses **two different labels** for the same `/vacancies/kz` link across its own markup: the primary desktop header dropdown (`t794__tooltip-menu`, the "Біз туралы" flyout) says **"Бос жұмыс орындар"**, while the mobile burger menu and the footer say **"Бос орындар"**. Verified on all 11 pages via `href="/vacancies/kz"` scan. CONTENT_MAP's own draft anticipated "Бос жұмыс орындар". Our single dictionary value serves both the header dropdown and the footer, so it's verbatim-correct for the footer but diverges from the original's own desktop-dropdown text. Not a fabrication — both strings are genuinely published on the original, just in different places.

2. **Modal name-field text drifts from the original's placeholder** (minor).
   `src/content/kz.json:71` `modal.nameLabel` = `"Атыңызды енгізіңіз"` ("Enter **your** name").
   The original's own form-field JSON (embedded on every page, e.g. `home.html`, `contactskz.html`) has `li_ph:"Атауды енгізіңіз"` ("Enter **the/a** name" — no possessive). Meaning is preserved and the built version arguably reads more naturally, but it isn't the verbatim original string.

3. **Stray unmatched guillemet in the About-page timeline** (minor, but visibly broken punctuation in shipped `dist/`).
   `src/content/kz.json:768`, live in `dist/kz/about/index.html`:
   > «Самұрық-Қазына» ұлттық әл-ауқат қоры» АҚ әлеуетті жеткізушілер тізіміне енгізілді.

   Note the orphan `»` after "қоры" with no matching `«`. The original KZ page itself has broken/inconsistent quoting here too (`"Самұрық-Қазына" ұлттық әл-ауқат қоры "АҚ...`, straight quotes, also unbalanced), and RU original has the same underlying defect (`«Фонд национального благосостояния «Самрук-Казына».` — missing outer closing quote). So this is an inherited original-site defect, not an invention — but BUILD_SPEC explicitly licenses fixing "unambiguous" original typos (the spec's own example is a stray-character fix), and this one was fixed for the Latin-C/С homoglyph on "Cертификаттарымыз" but not for this quote. Recommend collapsing to a single well-formed pair: «Самұрық-Қазына ұлттық әл-ауқат қоры» АҚ.

4. **Inherited Latin "i" homoglyphs on the Policy page** (minor — present in shipped `dist/kz/policy/index.html`, but page is low-traffic/legal boilerplate).
   `src/content/kz.json:1044` (§7.1) and `:1051` (§8.1) contain Latin `i` (U+0069) where Kazakh Cyrillic `і` (U+0456) is required: **мiндеттемелерiн, әкiмшiлiгi, деректердi, үшiн, дейiн, ерiктi, мiндеттi**. Confirmed these exact Latin-i spellings already exist in the original live page (`docs/raw_content/policy_kz.json`, section 7/8), so this is inherited, not introduced by the KZ dictionary work. Flagging per the review brief's explicit ask (homoglyph check) and because the project already fixed an analogous homoglyph elsewhere (item 3b in `docs/improvements.md`, the Latin-C "Cертификаттарымыз" fix) — this is the same defect class, just missed on the policy page. No doubled spaces, no `�` replacement characters, and no leaked HTML entities were found anywhere else in `dist/kz/**` (checked programmatically across all 12 pages).

5. **Undocumented (but defensible) cleanups of the original's own garbled text** (minor / observational — not a translation error, just missing `improvements.md` entries).
   - Policy §3.4, §6.2.2, §7.1: the original scatters a dangling "и X.X. осы Құпиялылық саясаты" clause fragment after unrelated sentences (a Tilda content bug — confirmed present in `docs/raw_content/policy_kz.json`). The KZ dictionary consistently merges these into grammatical "…осы Құпиялылық саясатының X.X және Y.Y-тармақтарында көзделген жағдайларды қоспағанда…" phrasing. Good fix, but not verbatim and not logged.
   - Policy §10: original mixes a bare Russian abbreviation into Kazakh legal text — "ҚҚС бойынша **Свид**: Сериясы 60001…" — corrected to proper Kazakh "ҚҚС бойынша **куәлік**:" (`kz.json:1071`). Same class as the already-logged "Свид"-style fixes; not itself logged.
   - Storage-page Dell EMC / Infortrend vendor modals (`kz.json` `pages.storage.portfolio.items[0,1].modal`): the original's raw `<ul><li>` bullets have a dangling connector ("…бірін таңдай алады, **соның ішінде**" followed by a grammatically orphaned next bullet) and an inconsistent abbreviation typo (**АЖҚ** in the Dell EMC blurb vs **АШҚ** in the Infortrend blurb — likely both meant to be a storage-system abbreviation). The dictionary quietly drops the dangling connector and normalizes both to "СХД"/"АЖҚ" inconsistently between the two vendors. Content meaning is unaffected; flagging only because BUILD_SPEC asks such corrections to be logged in `improvements.md` and they aren't.

6. **Vacancy #3 (video-surveillance design engineer, Astana) has no Kazakh original at all — fully fresh-translated** (transparency note, not a defect).
   Verified against `docs/review_evidence/round1/logs/kz_live_vacancies.txt` lines 256-297: on the live `/vacancies/kz` page, the entire detail panel for this posting (responsibilities/requirements/conditions/skills) renders in **plain Russian** ("Тип занятости: Полная занятость…", "Обязанности:", "Выезд на объекты…" etc.) — the original site never translated this specific vacancy into Kazakh. `src/content/kz.json:909-944` supplies a complete, accurate, well-termed Kazakh translation (spot-checked all 7 responsibilities / 6 requirements / 8 conditions / 12 skills line-by-line against the Russian source — full coverage, correct terminology, e.g. "Әлсіз ток жүйелері" for "слаботочные системы"). This is exactly the CONTENT_MAP-sanctioned fallback ("если блока на KZ-странице нет, переводи сам по глоссарию") and is good work, but it isn't disclosed anywhere (the "Questions for Alexandr" section of `improvements.md` mentions vacancy #2's minor structural diffs but not that vacancy #3 required a from-scratch translation). Worth a one-line mention in improvements.md for transparency.

7. **Original-site typo silently (and correctly) not propagated** (positive, no action needed).
   Live vacancy #2 (Astana IT-manager) detail panel literally reads "Талап етілетін жұмыс тәжірибесі: **3-6 жас**" ("age" instead of "year(s)") — a genuine original-site word-choice error, while the same page's own summary badge for the identical posting correctly says "3-6 **жыл**". `src/content/kz.json:886` correctly uses "3–6 жыл". Correct call, just also undocumented as a typo-fix.

## What checked out clean

- **Header/nav structure**: "Басты бет", "Қызметтер мен өнімдер", "Байланыс", "Өтінім қалдыру" (header CTA button) all match the live original exactly, including the original's own subtle distinction between "Өтінім қалдыру" (header button) and "Өтініш қалдырыңыз" (modal heading) — both preserved correctly in their respective places rather than incorrectly unified.
- **Dropdown/menu rename**: "Серверлік жабдық" → "Серверлік шешімдер" is a deliberate, CONTENT_MAP-sanctioned rename (matches the RU "Серверное оборудование"→"Серверные решения" rebrand), not an error.
- **Footer**: tagline, "ҚЫЗМЕТТЕР"/"МЕНЮ"/"БАЙЛАНЫС" section labels (including original capitalization), both office addresses, copyright line, all match verbatim or per already-documented, sanctioned fixes (2026 copyright year, ZERO.STUDIO credit removal, Almaty/Astana address-label disambiguation — `docs/improvements.md` items 1, 2, 3a).
- **Modal**: title, subtitle, consent text, submit button all verbatim.
- **Vendor portfolio long-form texts** (5 on Information, 2 on Servers, 2 on Storage, 2 on Backup): programmatically diffed against live HTML; Palo Alto Networks and SentinelOne are **byte-for-byte identical**; the rest match with only cosmetic `<ul><li>`-to-em-dash-list reformatting (no wording, no fact changes).
- **About page**: hero, intro, all 6 "values" bullets, and all 8 timeline entries match verbatim (only the stray-quote issue in finding 3).
- **Certificates/Clients hero + subtitle**: verbatim match. Certificates page items (7) match the CONTENT_MAP asset list exactly.
- **Contacts page**: the live `/contactskz` page is itself missing the Almaty office address in its main body (only Astana shows, vs. RU `/contacts` which shows both) — a genuine original-site content gap. `kz.json` correctly fills this using the Almaty address text published elsewhere on the KZ site (footer), per CONTENT_MAP's explicit fallback rule — not a fresh invention, and not a defect.
- **Homoglyph/whitespace/entity sweep of all 12 `dist/kz/**` pages**: zero doubled spaces, zero `�` replacement characters, zero leaked/mis-encoded HTML entities (`&amp;`/`&quot;` occurrences all verified legitimate — JSON in `data-gallery` attributes, "Backup & Recovery", URL query strings). Only homoglyph hits are the inherited Latin-i cluster on the Policy page (finding 4).

## Severity summary

- Blocker: none.
- Major: none.
- Minor: findings 1, 2, 3, 4, 5 (5 items — mostly inherited original-site defects or undocumented-but-defensible cleanups).
- Observational/transparency: findings 6, 7 (good work, just not logged in `docs/improvements.md`).
