'use strict';
/**
 * Real-rendering verification, shared by selfcheck.js (per-page batch,
 * file:// and http://) and file_protocol_test.js (file:// click-through).
 *
 * Added round 8 (BLOCKER-IMG). Background: a reviewer report claimed a
 * critical blocker — "not a single image visible", 38/45 <img> with
 * naturalWidth===0 on the homepage under file:// with the strict CSP —
 * and diagnosed it as the CSP's `style-src`/`script-src` silently
 * blocking main.js. That diagnosis does NOT hold up under controlled
 * re-testing (see docs/review_evidence/builder_r8/ROOT_CAUSE.md for the
 * full evidence trail: identical 0-broken/0-console results with the
 * CSP meta tag present vs manually removed, in both Chromium and WebKit,
 * on all 37 pages, on file:// and http://). What DOES reproduce the
 * reported numbers is measuring `naturalWidth` before scrolling / before
 * IntersectionObserver has had a chance to fire — every decorative image
 * and icon on this site is `<img data-src="...">` with NO `src`
 * attribute at all until `initLazyMedia()` (src/js/main.js) swaps it in,
 * exactly the same "must actually scroll, not just wait" trap this
 * project's own CLAUDE.md already documents for `.reveal` elements
 * (`Full-page Playwright screenshots can make scroll-triggered content
 * look broken when it isn't`) — this module generalizes that lesson to
 * lazy images too.
 *
 * That said, the underlying process gap the reviewer flagged (item 5 of
 * the round-8 brief) was real regardless of whether THIS report was a
 * false alarm: neither selfcheck.js nor file_protocol_test.js ever
 * asserted that an image actually *rendered* (only that the page had
 * *some* text content, the console was clean, and — for selfcheck's
 * upscale/contrast guards — that images which HAD already loaded were
 * sized/colored correctly; an image stuck at naturalWidth 0 was
 * previously invisible to every guard, since the upscale guard
 * explicitly skips unloaded images by design). A future regression that
 * actually broke lazy loading (a JS syntax error inside
 * initLazyMedia(), a genuinely wrong data-src path, a real CSP
 * misconfiguration) would have shipped silently, same as this report's
 * claimed (but unreproduced) scenario. This module closes that gap.
 *
 * Methodology: scroll the full page in small steps with real waits
 * between them (not one instant jump — see above), let
 * IntersectionObserver settle, then assert:
 *   1. every <img> that carries a `src` attribute actually decoded
 *      (naturalWidth > 0) — covers both eager and already-lazy-loaded
 *      images;
 *   2. no `img[data-src]` survives the scroll — every lazy image
 *      reachable in normal scroll flow must have swapped in its real
 *      `src`;
 *   3. every <picture> resolves to a real image, not a 0x0 fallback;
 *   4. every `.reveal` element picks up `.is-visible`.
 * Elements inside a currently-closed `.dialog-overlay`/`.mobile-menu`
 * are excluded from 1-4 (never in scroll flow on this page load by
 * design — see components.js/main.js; there are none of these on the
 * site today, but a future page could add one, and a naive check would
 * false-fail on it forever since a closed overlay never intersects the
 * viewport).
 */

const SCROLL_STEP = 250;
const SCROLL_WAIT_MS = 90;
const SETTLE_WAIT_MS = 600;

/** Scroll from top to bottom in small steps with real waits, like an
 * actual user scrolling — not an instant jump, which can leave
 * IntersectionObserver callbacks unfired by the time the check runs
 * right after. Leaves the page scrolled to the bottom. */
async function scrollFullPage(page) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= height; y += SCROLL_STEP) {
    await page.evaluate((yy) => window.scrollTo(0, yy), y);
    await page.waitForTimeout(SCROLL_WAIT_MS);
  }
  await page.waitForTimeout(SETTLE_WAIT_MS);
}

/** Run after scrollFullPage(). Returns violation lists (empty = pass). */
async function checkRendering(page) {
  return page.evaluate(() => {
    function insideClosedOverlay(el) {
      // Two independent overlay families ship `.is-open`-gated
      // `display:none` (07-modal.css): `.dialog-overlay` (request-form
      // modal, vendor portfolio modals, vacancy popups) and the
      // separately-named `.lightbox-overlay` (certificate/letter
      // lightbox, certificates.js/clients.js) — plus `.mobile-menu`.
      // Missing `.lightbox-overlay` here was itself a round-8 bug: its
      // `<img class="lightbox-image" src="">` template placeholder
      // (populated only once a thumbnail is clicked, main.js
      // `initLightbox()`) was flagged as a false-positive "broken
      // image" by this very guard before the selector below was
      // widened to match it — see
      // docs/review_evidence/builder_r8/ROOT_CAUSE.md.
      const overlay = el.closest('.dialog-overlay, .lightbox-overlay, .mobile-menu');
      return overlay ? !overlay.classList.contains('is-open') : false;
    }
    const brokenImgs = [];
    Array.from(document.querySelectorAll('img[src]')).forEach((img) => {
      if (insideClosedOverlay(img)) return;
      if (img.complete && img.naturalWidth === 0) {
        brokenImgs.push(img.currentSrc || img.getAttribute('src') || '(empty src)');
      }
    });
    const stuckLazy = Array.from(document.querySelectorAll('img[data-src]'))
      .filter((img) => !insideClosedOverlay(img))
      .map((img) => img.getAttribute('data-src'));
    const emptyPictures = Array.from(document.querySelectorAll('picture'))
      .filter((p) => {
        if (insideClosedOverlay(p)) return false;
        const img = p.querySelector('img');
        return Boolean(img && img.getAttribute('src') && img.complete && img.naturalWidth === 0);
      }).length;
    const stuckReveals = Array.from(document.querySelectorAll('.reveal:not(.is-visible)'))
      .filter((el) => !insideClosedOverlay(el)).length;
    const totalReveal = document.querySelectorAll('.reveal').length;
    return { brokenImgs, stuckLazy, emptyPictures, stuckReveals, totalReveal };
  });
}

/** Minimal, universal interactive smoke check: open the request-modal
 * via the header CTA (present on every real page except the
 * language-agnostic 404, which has no header at all — skipped there)
 * and confirm it opens, then close it again. Cheap enough to run on
 * every page without materially slowing the suite down, and exercises
 * the same dialog/focus-trap code path every vendor modal and the
 * certificate lightbox share (openDialog/closeDialog in main.js). */
async function checkInteractiveSmoke(page) {
  const hasTrigger = await page.locator('.header-cta').count();
  if (!hasTrigger) return { skipped: true };
  await page.locator('.header-cta').first().click();
  await page.waitForTimeout(250);
  const opened = await page.locator('#request-modal').evaluate((el) => el.classList.contains('is-open')).catch(() => false);
  if (opened) {
    await page.locator('#request-modal [data-modal-close]').first().click();
    await page.waitForTimeout(250);
  }
  const closedAgain = opened
    ? !(await page.locator('#request-modal').evaluate((el) => el.classList.contains('is-open')).catch(() => true))
    : null;
  return { skipped: false, opened, closedAgain };
}

function renderingOk(result) {
  return result.brokenImgs.length === 0 && result.stuckLazy.length === 0
    && result.emptyPictures === 0 && result.stuckReveals === 0;
}

/* ============================================================
   JS-OFF mode — added round 9 (BLOCKER-IMG2).
   Background: round 8 (above) proved the CSP was never blocking
   site.js, and that the reported "38/45 images broken" numbers were
   an artifact of measuring naturalWidth before IntersectionObserver
   had a chance to fire. But it stopped one layer too shallow — it
   never tested what happens when main.js genuinely never executes at
   all (JS disabled in the browser, blocked by an extension, or a
   script error). At the time, every content image on the site shipped
   as `<img data-src="...">` with NO `src` attribute whatsoever until
   `initLazyMedia()` (main.js) swapped it in — meaning any of those
   real-world no-JS paths left it permanently broken, not just
   "not yet loaded." A customer double-clicking `dist/index.html` and
   having it open in Safari (or any browser/extension combo where the
   script doesn't run) would see exactly that: broken image boxes,
   matching their own report. The `<noscript>` fallback markup that
   shipped alongside each lazy image was meant to cover this case but
   didn't: verified directly (Playwright, file://, javaScriptEnabled:
   false) that the fallback `<img>` DOES get parsed as real DOM and
   DOES finish loading (naturalWidth > 0), but renders at a 0x0 box —
   it's a sibling of the broken stub inside a shared `display:flex`
   container, and the flex algorithm's default flex-shrink divided the
   row's width between both children; the broken stub (sized to the
   UA's default broken-image box) ate the space and squeezed its
   sibling to nothing. See docs/review_evidence/builder_r9/ for the
   full trail.
   Fix: every content image now ships one real `src`/`srcset` plus
   native `loading="lazy"` directly in the markup (initLazyMedia()
   deleted from main.js entirely) — nothing left to fall back to
   because there's no broken primary state to fall back from. This
   section closes the process gap: a guard that actually runs with
   scripting off, so a future regression that reintroduces a `src`-less
   content image fails the build instead of shipping silently again.
   ============================================================ */

const NOJS_WHEEL_STEP = 600;
const NOJS_WHEEL_WAIT_MS = 90;
const NOJS_SETTLE_WAIT_MS = 500;
const NOJS_MAX_STEPS = 60; // safety cap; real pages bottom out well before this

/** Scroll from top to bottom using real input events (page.mouse.wheel),
 * not page.evaluate(window.scrollTo). Both were confirmed to still work
 * under `javaScriptEnabled:false` in Playwright (Chromium + WebKit —
 * CDP-level evaluate isn't gated by the page's own script-execution
 * flag), but wheel input is what a real no-JS browsing session
 * actually produces, and it's what's needed to trigger the browser's
 * own native `loading="lazy"` viewport-proximity heuristic (a
 * rendering-engine feature, independent of page JavaScript). Stops
 * early once scrollY stops advancing (bottom reached); `page.evaluate`
 * is used here only to *read* scroll position for that convergence
 * check, not to drive the scroll itself. */
async function scrollFullPageNoJs(page) {
  let lastY = -1;
  for (let i = 0; i < NOJS_MAX_STEPS; i++) {
    await page.mouse.wheel(0, NOJS_WHEEL_STEP);
    await page.waitForTimeout(NOJS_WHEEL_WAIT_MS);
    const y = await page.evaluate(() => window.scrollY).catch(() => lastY);
    if (y === lastY) break;
    lastY = y;
  }
  await page.waitForTimeout(NOJS_SETTLE_WAIT_MS);
}

/** Run after scrollFullPageNoJs() in a javaScriptEnabled:false context.
 * Returns violation lists (empty = pass). Deliberately narrower than
 * checkRendering() above: with scripting off, `.js-motion` is never
 * added (initMotion() never runs) so `.reveal` never enters its
 * pre-animation hidden state at all (`.reveal{opacity:1;transform:
 * none}` is the unconditional default, `08-motion.css`) — there is
 * nothing to assert there, and the interactive-smoke/modal checks
 * don't apply either (modals requiring JS is an accepted trade-off per
 * the brief, not a content-visibility bug). This only checks what the
 * brief calls out as a visibility requirement: content images and the
 * hero texture. */
async function checkRenderingNoJs(page) {
  return page.evaluate(() => {
    function insideClosedOverlay(el) {
      // Same exclusion as checkRendering() above — a closed dialog/
      // lightbox/mobile-menu is never in the normal page-load render
      // path (see that function's comment for the round-8 history).
      const overlay = el.closest('.dialog-overlay, .lightbox-overlay, .mobile-menu');
      return overlay ? !overlay.classList.contains('is-open') : false;
    }
    const noSrcImgs = [];
    const brokenImgs = [];
    Array.from(document.querySelectorAll('img')).forEach((img) => {
      if (insideClosedOverlay(img)) return;
      const src = img.getAttribute('src');
      if (!src) { noSrcImgs.push(img.outerHTML.slice(0, 120)); return; }
      if (img.complete && img.naturalWidth === 0) brokenImgs.push(img.currentSrc || src);
    });
    const dataSrcRemnants = Array.from(document.querySelectorAll('[data-src], [data-srcset]'))
      .filter((el) => !insideClosedOverlay(el))
      .map((el) => el.tagName.toLowerCase() + (el.getAttribute('data-src') ? ' data-src=' + el.getAttribute('data-src') : ' data-srcset=' + el.getAttribute('data-srcset')));
    const heroLayers = Array.from(document.querySelectorAll('.hero-wave-layer'));
    const heroNotVisible = heroLayers.filter((el) => {
      const bg = getComputedStyle(el).backgroundImage;
      return !bg || bg === 'none';
    }).length;
    return {
      noSrcImgs,
      brokenImgs,
      dataSrcRemnants,
      heroLayersTotal: heroLayers.length,
      heroNotVisible
    };
  });
}

function renderingOkNoJs(result) {
  return result.noSrcImgs.length === 0 && result.brokenImgs.length === 0
    && result.dataSrcRemnants.length === 0 && result.heroNotVisible === 0;
}

module.exports = {
  scrollFullPage, checkRendering, checkInteractiveSmoke, renderingOk,
  scrollFullPageNoJs, checkRenderingNoJs, renderingOkNoJs
};
