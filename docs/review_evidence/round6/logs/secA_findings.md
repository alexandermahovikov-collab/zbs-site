# Section A (Контент) — round 6 review evidence log

Scope: REVIEW_CHECKLIST §A, tasks 1–6. Live original re-scraped 2026-07-30 into
`docs/review_evidence/round6/logs/secA_live/` (24 pages, RU+KZ, incl. raw HTML so
Tilda popups are captured). Our built pages dumped (incl. hidden modal text) into
`docs/review_evidence/round6/logs/secA_ours/`.

Scripts (all read-only w.r.t. src/dist/assets):
- `../scripts/secA_scrape_live.js`, `../scripts/secA_scrape_live2.js` — live scrape
- `../scripts/secA_dump_ours.js` — dist → plain text (modals included)
- `../scripts/secA_modal_diff.py` — live Tilda vendor-modal HTML → text, diff vs our dicts
- `../scripts/secA_verbatim_audit.py` — every ≥28-char chunk of our page vs live text
- `../scripts/secA_policy_kz_diff.py` — clause-by-clause KZ policy diff
- `../scripts/secA_img_to_png.js` — dist webp scans → PNG for visual inspection

## Findings

### A-R6-1 (major) THALES modal, RU — invented sentence
File: `src/content/ru.json` → `pages.information.portfolio.items[4].modal`
(shipped in `dist/information/index.html`, `dist/kz/...` unaffected).
Ours: `Как компании избежать штрафов и защитить бизнес? Использовать сертифицированные
государством решения по шифрованию персональных данных. При этом важно учитывать
сопутствующие сложности:`
Live: the phrase `При этом важно учитывать сопутствующие сложности` does not occur
anywhere on zbs.kz (grep over all 24 scraped pages, RU+KZ, HTML included → 0 hits).
The live modal goes straight from `...по шифрованию персональных данных.` to the bullet list.
Expected: no such sentence (BUILD_SPEC §9 / CONTENT_MAP "дословно с оригинала").
Note: `en.json`'s THALES modal does NOT contain the equivalent sentence — the three
dictionaries disagree, which confirms it is an addition rather than source text.

### A-R6-2 (major) THALES modal, RU+EN — dropped phrase
Live (last bullet): `Решение масштабируется под рост данных и нагрузки, адаптируясь под
потребности бизнеса без снижения уровня безопасности.`
Ours (ru): `...и масштабируется под рост данных и нагрузки без снижения уровня безопасности.`
Ours (en): `The solution scales with data growth and load without compromising the level of security.`
Missing: `адаптируясь под потребности бизнеса` / "adapting to business needs".

### A-R6-3 (major) THALES modal, RU — three sub-headings flattened into prose
Live modal has three 24px bold headings (one with a blue accent word):
`Что это значит <span blue>для бизнеса</span>?`, `Как компании избежать штрафов и защитить бизнес?`,
`CipherTrust Data Security Platform`; plus a `<ol>` of three numbered paragraphs.
Ours renders all of them as sentences inside running paragraphs, e.g.
`...не ниже третьего класса безопасности. Что это значит для бизнеса?` and
`CipherTrust Data Security Platform. Для преодоления указанных трудностей...`,
and merges the `<ol>` into one paragraph.
Expected: reproduce the original's heading/list structure (CONTENT_MAP: modal text
"дословно с оригинала").

### A-R6-4 (minor) THALES modal, RU — unlogged copyedits
Not listed in `docs/improvements.md` (#19 covers DELL EMC/INFORTREND/VEEAM/COMMVAULT,
#20 covers DNSSENSE case only). All verified against `secA_modals/thales_ru.live.txt`:
| live | ours |
|---|---|
| `ограниченного доступа их при хранении и передаче` | `ограниченного доступа при их хранении и передаче` |
| `СТ РК 1073 - 2007` | `СТ РК 1073-2007` |
| `более 2 млн. тенге` | `более 2 млн тенге` |
| `оборачиваются многомиллионными потерям` | `...потерями` |
| `Помимо этого, она предотвращает` | `Помимо этого, платформа предотвращает` |
| `инфраструктурами Заказчиков` | `инфраструктурами заказчиков` |
| `не создает “узких мест”` | `не создает «узких мест»` |
| `<ul><li>Защиту финансовых операций...` (capitalised list items) | `— защиту финансовых операций...;` (em-dash + lowercase) |

### A-R6-5 (minor) DNSSense modal, KZ — title merged + unlogged case fixes
Live (`information_kz`): title line `DNSSense: сіздің сандық қауіпсіздік әлеміндегі сенімді
қалқаныңыз` is its own line; ours appends it to the first paragraph with an added period.
Live item 4: `Біз бұғатталған Домен деректерін ... Бұл Сізге` → ours `біз бұғатталған домен
деректерін ... Бұл сізге` (the `Домен`→`домен` and `Сізге`→`сізге` fixes are not covered by
improvements #20, which is scoped to the RU DNSSENSE modal).
RU DNSSense modal: **matches byte-for-byte** apart from the three case-after-colon fixes
that improvements #20 explicitly sanctions → PASS.
THALES modal KZ: **identical** to live (608 vs 609 chars = one paragraph break) → PASS.

### A-R6-6 (major) /kz/vacancies/ — re-translated where a ready-made KZ original exists
`https://zbs.kz/vacancies/kz` ships full Kazakh vacancy popups. Our KZ vacancy bodies are a
different, independent translation. Examples (live → ours):
- `Жеткізушілермен және тапсырыс берушілермен жұмыс: генерациядан сатуға дейінгі мәмілелерді жүргізу;`
  → `Жеткізушілермен және тапсырыс берушілермен жұмыс: мәмілені генерациялаудан іске асыруға дейін жүргізу`
- `ІТ компанияларында кемінде 1 жыл жұмыс істеу;` → `ІТ компанияларында кемінде 1 жыл жұмыс тәжірибесі`
- `Білімі жоғары техникалық/экономикалық;` → `Жоғары техникалық/экономикалық білім`
- `ДК-ны пайдаланушы деңгейінде білу міндетті;` → `ДК-ні пайдаланушы деңгейінде білу міндетті`
- `сауатты сөйлеу, презентабельділік.` → `сауатты сөйлеу, ұсынымдылық`
- `Жалақы әңгімелесуде келісіледі;` → `Жалақы әңгімелесу кезінде келісіледі`
- `Сынақ мерзімінен табысты өтудің қажетті шарты: қалыптастырылған pipeline;`
  → `Сынақ мерзімінен сәтті өтудің қажетті шарты: қалыптасқан pipeline`
- `Тұрақты жалақы + сатудан түскен бонустар;` → `Тұрақты жалақы + сатудан бонустар`
- `Нәтижеге жұмыс істей білу;` → `Нәтижеге бағытталып жұмыс істей білу`
Root cause: `docs/raw_content/vacancies_kz.json` never captured the popups
(probe for `Міндеттері`, `pipeline`, `Негізгі дағдылар`, `презентабельділік` → all False),
so the builder translated from RU. CONTENT_MAP §Переводы: translate only what is missing on KZ.

### A-R6-7 (minor) /kz/policy/ — rewriting far beyond what improvements #15 logs
Clause-by-clause diff (`secA_policy_kz_diff.json`): 62 numbered clauses present in both,
**33 identical, 29 differing**. improvements #15 logs only §3.4/§6.2.2/§7.1 (+ #22 homoglyphs).
Unlogged substantive ones include:
- §7.2 live: `Құпия ақпаратты жоғалтқан немесе жария еткен жағдайда, егер бұл құпия ақпарат:`
  ours adds the missing main clause `... Сайт әкімшілігі жауапты болмайды, егер ...`
  (matches RU §7.2 "Администрация Сайта не несёт ответственность" — a repair, but it inserts a
  liability disclaimer the live KZ text does not contain).
- §7.2.1 live `Ол жоғалғанға немесе жария етілгенге дейін жария болды.` → ours `...жалпыға мәлім болса;`
- §4.1 live `дербес деректерін мақсатта пайдалана алады:` → ours `...мынадай мақсаттарда...`
- §1.1.3, §6.1.1, §6.1.2, §6.2.3, §6.2.4, §9.3 — reordered/re-inflected.
Recommendation: widen improvements #15 to the actual clause list (or restore verbatim).

### A-R6-8 (minor) /kz/ about + home — unlogged repairs
- about, "қараша 2018 ж.": live `...біздің компанияға «2018 ЖЫЛДЫҢ КӨШБАСШЫСЫ».` (verb missing)
  → ours `...«2018 ЖЫЛДЫҢ КӨШБАСШЫСЫ» атағы берілді.`
- about, "10 наурыз 2021 ж.": live `Біз дербес компьютерлерді, сервистерді, ...` (typo for
  "серверлерді") → ours `...серверлерді...`.
- home testimonials: the live KZ homepage leaves all four client quotes **in Russian**; ours
  translates them to Kazakh. Right call for a KZ page, but not logged as a deviation.

### A-R6-9 (minor) /en/clients/ — 7 Cyrillic client-logo `alt` strings
`dist/en/clients/index.html`, from `src/content/en.json → pages.clients.clientLogos[].name`:
`Отбасы Банк`, `Самрук-Қазына`, `ЕНПФ`, `Академия государственного управления при Президенте РК`,
`Казатомпром`, `Городская клиническая аптека №7 (Алматы)`, `Ахмет Ясауи Университеті`.
Five are brand names (legitimately untranslated per CONTENT_MAP). Two are descriptive Russian
phrases, not wordmarks, and read as untranslated body copy to a screen reader:
`Академия государственного управления при Президенте РК` (official EN name exists:
"Academy of Public Administration under the President of the Republic of Kazakhstan") and
`Городская клиническая аптека №7 (Алматы)` ("City Clinical Pharmacy No. 7, Almaty").
No other Cyrillic anywhere in the 12 EN pages — body copy, headings, meta, JSON-LD all clean.

### A-R6-10 (major) /certificates/ — `cert_kzq02e079` is mis-captioned as "СТ-KZ"
Opened `dist/assets/certificates/full/cert_kzq02e079.webp`: it is a Russian-language
**«СЕРТИФИКАТ СООТВЕТСТВИЯ»** of the KZ state technical-regulation system,
`№ KZ.Q.02.E0792.C23.025255`, 21.06.2023, marked `QMS`, certifying
`Система менеджмента качества` against `СТ РК ISO 9001-2016 (ISO 9001:2015)`, issued by
ТОО "Орда Серт". It is the Russian twin of `cert_iso9001_2023_kz.webp` (**identical number
025255**, identical date), which we caption `ISO 9001:2015 — Система менеджмента качества (KZ, 2023)`.
Ours: `ru: СТ-KZ | Сертификат соответствия СТ-KZ` / `kz: СТ-KZ | СТ-KZ сәйкестік сертификаты` /
`en: ST-KZ | ST-KZ Certificate of Conformity`.
"СТ-KZ" in Kazakhstan denotes a **certificate of origin**, a different document type entirely.
Expected, matching the sibling 14001/45001 RU/KZ pairs on the same page:
`ISO 9001:2015 — Система менеджмента качества (2023)`.
(CONTENT_MAP's own line "cert_kzq02e079 (сертификат СТ-KZ)" is where the label came from —
it predates round 3's sourcing of the KZ twin that reveals what the document is.)

### A-R6-11 (minor) /certificates/ — licence №101 caption does not match the licence
Opened `dist/assets/certificates/full/license_tspi_101_2021.webp`: ЛИЦЕНЗИЯ № 101 от 09.11.2021,
licensor КНБ РК, activity: `На оказание услуг по выявлению технических каналов утечки информации
и специальных технических средств, предназначенных для проведения оперативно-розыскных мероприятий`.
Ours: ru `На деятельность по выявлению технических средств негласного получения информации`;
kz `Ақпаратты жасырын алуға арналған техникалық құралдарды анықтау қызметіне`;
en `Technical information-security inspection services` (a third, unrelated wording).
"СТС негласного получения информации" is a distinct licensed category from what this licence grants.
Expected: the document's own wording (and the same wording in all three languages).

### A-R6-12 (minor) /vacancies/ RU — unlogged copyedits + internal AutoCAD inconsistency
Live popup → ours:
- `Опыт работы в продажах в IT интеграторе IT от 3-х лет` → `...в IT интеграторе от 3-х лет`
- `Знание основных методологий продаж обучаемость` → `...продаж, обучаемость`
- `Грамотная устная\письменная речь` / `самостоятельно\автономно` → `/` instead of `\`
- `кабель и т. д.)` → `кабель и т.д.)`
- vacancy #2 **card**: live `Требуемый опыт: 3-6 лет` → ours `3–6 года` (the live card and the
  live popup disagree; ours picked the ungrammatical popup form for both).
- improvements #18 claims `AutoCad → AutoCAD` was normalised "everywhere it appears on our site",
  but `dist/vacancies/index.html` still ships `Проектирование систем видеонаблюдения в AutoCad`
  and `Знание AutoCad` inside vacancy #3's modal while the card meta says `AutoCAD`.
  (The live original is likewise mixed, so verbatim is defensible — the defect is that
  improvements.md overstates the change and our own page is now internally inconsistent.)

## Observation (not a finding)
`letter_worleyparsons_2016.webp` and `letter_worleyparsons_2006.webp` are both dated
**17.01.2019**; the only textual difference is `с 2016 года` vs `с 2006 года`. The captions
`ТОО «УорлиПарсонс Казахстан» (2016)` / `(2006)` therefore disambiguate correctly, but a reader
will take the parenthetical for the letter's date. Consider `(сотрудничество с 2016 г.)`.

## Passes
- Task 1 verbatim spot-check, 12/12 page types: home, information, servers, storage, backup,
  data-protection (all ТЗ text verbatim per CONTENT_MAP), about (hero/intro/6 values/8 timeline
  entries verbatim), certificates, clients, vacancies, contacts, policy (§1–§10 incl. requisites
  verbatim). Only differences are the ones listed above plus paragraph-break/curly-quote
  normalisation. Hero badge rosters match ТЗ exactly (information 5, servers 5, storage 3,
  backup 2); homepage chip lists match CONTENT_MAP exactly (5/5/3/2/2).
- Task 5, letters: 8/8 correct — abris=ABRIS Distribution Kazakhstan, almaty_dc=АО «Центр развития
  города Алматы», russky_registr=Ассоциация по сертификации «Русский Регистр»,
  worleyparsons_2016/2006=ТОО «УорлиПарсонс Казахстан», dar_ecosystem=ТОО «DAR Ecosystem»,
  mangistaumunaygas=АО «Мангистаумунайгаз», sberbank=ДБ АО «Сбербанк России».
- Task 5, certificates: 15/16 correct (ISO 27001 RU/EN/KZ, ISO 9001 RU, ISO 14001 RU,
  ISO 45001 RU, IQNet 27001, 9001/14001/45001 2023 RU+KZ set, licences 21000586 / 21000587);
  1 mis-captioned (A-R6-10) + 1 imprecise (A-R6-11).
- Task 6, footer, all 37 files: no "ZERO.STUDIO" (0 hits in dist/ and src/); `© 2026 Zerde
  Business Solutions...` on all 36 content pages; footer services column = exactly 5 on all 36;
  header "Услуги и продукты" dropdown = 5 items, "О нас" = 4, on all 36; "Партнеры"/"Серіктестер"/
  "Partners" absent from both header nav and footer menu everywhere (the only remaining
  "Партнеры" is the homepage partner-section label, which matches the live original's own label).
  `dist/404.html` has no footer at all — by design (`src/pages/notfound.js`).
