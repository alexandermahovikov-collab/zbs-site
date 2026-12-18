# zbs-site — Zerde Business Solutions website (zbs.kz)

Static Astro site, RU only in v0.1. Built from the Claude Design canvas «zbskz2 ver0-1»
(slug 8e7665af-bead-49e4-8af6-d746e726b0d4); the canvas is the design source of truth.
Project decisions live in the Cowork project «zbs.kz-2» info file, not here.
Design sync (porting canvas changes): `docs/design-sync.md` — baseline version and procedure.

## Commands
- `npm ci` · `npx astro dev` · `npx astro build` (output `dist/`, base from `BASE`, default `/zbs-site`)
- Tests need a served build and a reference render of the prototype:
  `npm run test:scroll -- <site-base-url> <ref-url>`, same for `test:behaviour`, `test:compare`.
- `npm run images` re-optimises `public/assets` (sharp, svgo); fonts: `scripts/subset-fonts.py`.

## Layout
- `src/pages/` — pages; `solutions/<slug>.astro` are `<Solution slug>` with an empty body slot (bodies come later).
- `src/layouts/Base.astro` (head, SEO, JSON-LD, noindex), `Solution.astro`; `src/components/` Header, Footer, CtaForm.
- `src/scripts/dc.js` — tiny runtime that runs the prototype's component logic (`site.js`, `ext-*.js`) unchanged;
  bindings are `data-dc` / `data-dc-text` rendered at build time. `fx.js` — canvas effects (WebGL only for hero).
- `src/styles/` — `site.css` base, `clients.css`, `certs.css`, `additions.css`.

## Invariants
- Mechanics and animations match the prototype; no scroll jitter (pinset is `position: sticky`).
- WebGL only for heavy hero effects, 2D canvas otherwise; at most 12 WebGL contexts per page (`GLMAX` in `src/scripts/fx.js`); no resolution downscale.
- Font: Alegreya Sans (OFL). Gill Sans Nova must never be used.
- github.io build is `noindex`; canonical / sitemap / OG point to https://zbs.kz (`PUBLIC_NOINDEX=0` lifts noindex).
- KZ/EN switcher buttons visible but inactive. The contact form sends nowhere in v0.1.
- Deploy: push to `main` → `.github/workflows/deploy.yml` → `gh-pages` branch.
