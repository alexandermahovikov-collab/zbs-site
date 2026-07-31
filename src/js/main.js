/*!
 * Zerde Business Solutions — site behaviour.
 * Vanilla JS, no dependencies, no external requests.
 * Progressive enhancement: all content is visible/usable with this
 * script disabled (MOTION_SPEC requirement).
 *
 * Security note (BUILD_SPEC §7a): this file never assigns to
 * .innerHTML / .outerHTML and never calls eval()/Function(). Dynamic
 * text is always set via .textContent; dynamic attributes (image src
 * for the lightbox) are always set via the dedicated DOM property from
 * data baked in at build time, never parsed out of user input.
 */
(function () {
  'use strict';

  var IS_FILE = window.location.protocol === 'file:';
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------
     Header: dropdown menus + mobile burger menu
     --------------------------------------------------------- */
  function initHeader() {
    // MOTION_SPEC §4: dropdowns "open on hover". The parent nav-link also
    // carries a real, working href (e.g. "Услуги и продукты" -> the first
    // service page) — on a hover-capable pointer, hover alone opens/closes
    // the panel and a click should just navigate normally. On a
    // hover-incapable pointer (touch), there is no hover event at all, so
    // the first tap opens the panel (and does NOT navigate) and a second
    // tap on the same link navigates through. Mixing "click always
    // toggles" with "hover always opens" (the previous approach) meant a
    // mouse click fired hover-open then click-toggle-closed in the same
    // gesture, silently breaking navigation for every desktop user — fixed
    // by branching on matchMedia('(hover: hover)') instead of handling
    // every input the same way.
    var hoverCapable = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    var dropdownItems = document.querySelectorAll('[data-dropdown]');
    dropdownItems.forEach(function (item) {
      var link = item.querySelector('.nav-link');
      if (!link) return;
      function open() {
        item.classList.add('is-open');
        link.setAttribute('aria-expanded', 'true');
      }
      function close() {
        item.classList.remove('is-open');
        link.setAttribute('aria-expanded', 'false');
      }
      if (hoverCapable) {
        item.addEventListener('mouseenter', open);
        item.addEventListener('mouseleave', close);
        link.addEventListener('focus', open);
      } else {
        link.addEventListener('click', function (e) {
          if (!item.classList.contains('is-open')) {
            e.preventDefault();
            dropdownItems.forEach(function (i) { if (i !== item) i.classList.remove('is-open'); });
            open();
          }
          // else: already open, let this tap navigate normally.
        });
      }
      item.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { close(); link.focus(); }
      });
      // m7 (review round 1): dropdowns opened on focus (keyboard) but
      // never closed on focusout, so tabbing past the group left the
      // panel open indefinitely. Close once focus actually leaves the
      // whole group (relatedTarget is null when focus leaves the
      // document entirely, e.g. tabbing to the browser chrome — treat
      // that as "left" too).
      item.addEventListener('focusout', function (e) {
        if (!e.relatedTarget || !item.contains(e.relatedTarget)) close();
      });
    });
    document.addEventListener('click', function (e) {
      dropdownItems.forEach(function (item) {
        if (!item.contains(e.target)) item.classList.remove('is-open');
      });
    });

    var burger = document.querySelector('.header-burger');
    var mobileMenu = document.querySelector('.mobile-menu');
    var mobileClose = document.querySelector('.mobile-menu-close');
    if (burger && mobileMenu) {
      function openMobile() {
        mobileMenu.classList.add('is-open');
        document.body.classList.add('mobile-menu-active');
        burger.setAttribute('aria-expanded', 'true');
        // M18 (review round 1): opening the panel never moved focus
        // into it and there was no focus trap, so a keyboard user kept
        // tabbing through the (visually hidden-behind-overlay) page
        // content instead of the menu. Move focus to the first
        // focusable element in the panel and trap Tab/Escape inside it,
        // same as the dialog system below.
        var focusable = mobileMenu.querySelector('input, button, a, [tabindex]');
        if (focusable) focusable.focus();
        trapFocus(mobileMenu, closeMobile);
      }
      function closeMobile() {
        mobileMenu.classList.remove('is-open');
        document.body.classList.remove('mobile-menu-active');
        burger.setAttribute('aria-expanded', 'false');
        burger.focus();
      }
      burger.addEventListener('click', openMobile);
      if (mobileClose) mobileClose.addEventListener('click', closeMobile);
      mobileMenu.addEventListener('click', function (e) {
        if (e.target === mobileMenu) closeMobile();
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && mobileMenu.classList.contains('is-open')) closeMobile();
      });
      mobileMenu.querySelectorAll('.mobile-group-toggle').forEach(function (t) {
        t.addEventListener('click', function () {
          var sub = t.nextElementSibling;
          if (!sub) return;
          // M10 (review round 1): toggle a class instead of writing to
          // .style.display — the default-hidden state moved from an
          // inline style="display:none" attribute to a plain CSS rule
          // (.mobile-sub{display:none}) as part of removing every
          // static inline style so style-src can drop 'unsafe-inline'.
          var isOpen = sub.classList.toggle('is-open');
          t.setAttribute('aria-expanded', String(isOpen));
        });
      });
    }
  }

  /* ---------------------------------------------------------
     Scroll entrance animations (IntersectionObserver)
     --------------------------------------------------------- */
  function initMotion() {
    if (reduceMotion) return;
    document.documentElement.classList.add('js-motion');
    if (!('IntersectionObserver' in window)) {
      document.querySelectorAll('.reveal').forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });
    document.querySelectorAll('.reveal').forEach(function (el) { io.observe(el); });

    // m9 (review round 1): a very fast programmatic scroll (large jumps
    // in a few animation frames, as opposed to a real user's smoother
    // scroll) can step a `.reveal` element's bounding box past the
    // viewport between two IntersectionObserver callback frames without
    // ever reporting an intersecting entry for it — the element is then
    // stuck at opacity:0 forever. A throttled scroll listener acts as a
    // backstop: whenever the page is scrolled, force-check any
    // still-hidden `.reveal` elements against the current viewport and
    // reveal them directly. Cheap (bails out immediately once nothing
    // is left to check) and never fires for a normal scroll, since the
    // primary IntersectionObserver already catches those.
    var pendingCheck = false;
    function sweepReveals() {
      pendingCheck = false;
      var vh = window.innerHeight || document.documentElement.clientHeight;
      document.querySelectorAll('.reveal:not(.is-visible)').forEach(function (el) {
        var r = el.getBoundingClientRect();
        if (r.top < vh && r.bottom > 0) el.classList.add('is-visible');
      });
    }
    window.addEventListener('scroll', function () {
      if (pendingCheck) return;
      pendingCheck = true;
      requestAnimationFrame(sweepReveals);
    }, { passive: true });
    window.addEventListener('scrollend', function () { requestAnimationFrame(sweepReveals); });
  }

  /* ---------------------------------------------------------
     BLOCKER-IMG2 (round 9): initLazyMedia() used to live here — a
     custom IntersectionObserver loader that swapped `data-src`/
     `data-srcset` into real `src`/`srcset` on section-label GIFs and
     service-card/hero pattern art. Removed entirely: every one of
     those images now ships with a real `src`/`srcset` plus native
     `loading="lazy"` directly in the markup (src/templates/
     components.js's renderSectionLabel()/ctaPanelPattern(), src/pages/
     home.js's trust-logo/service-card blocks, src/pages/about.js's
     value-icon block), so the browser does the same deferral itself,
     without this script needing to run first. This closes a real gap:
     with the old approach, any path where this code never executed —
     JS disabled, blocked by an extension, erroring earlier in the
     script — left those `<img>` elements with no `src` at all
     (permanently broken, not just unstyled), because the `<noscript>`
     fallback that was meant to cover that case turned out not to
     (verified with Playwright, javaScriptEnabled:false: the fallback
     `<img>` loaded fine as a resource but rendered at 0x0, squeezed to
     nothing by its sibling in the shared flex row — see
     docs/review_evidence/builder_r9/ and the comment on
     renderSectionLabel() in components.js for the full trail).
     --------------------------------------------------------- */

  /* ---------------------------------------------------------
     Decorative hero wave texture — deferred load (perf, review round 4
     recipe point 1). `.hero-wave-layer` ships with no background-image
     in its CSS at first paint (04-hero.css) so there's nothing for the
     browser to treat as an LCP candidate there — `.hero`'s own
     gradient background is what's actually visible instantly, and the
     H1 text becomes the real LCP element. Once the browser has idle
     time (or, lacking that API, a short timeout), `.is-loaded` is
     added, which is what actually pulls in the image-set() background
     and fades it in via the opacity transition already on the class.
     Every `.hero-wave-layer` on the page gets it — hero, the faint
     inline-CTA copy on service pages, all of them share the one
     mechanism. <noscript> in layout.js covers the no-JS case by
     re-adding the background-image unconditionally, so this is a
     progressive enhancement (faster paint when JS runs), not a
     content loss when it doesn't.
     --------------------------------------------------------- */
  function initHeroTexture() {
    var layers = document.querySelectorAll('.hero-wave-layer');
    if (!layers.length) return;
    function reveal() {
      layers.forEach(function (el) { el.classList.add('is-loaded'); });
    }
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(reveal, { timeout: 1500 });
    } else {
      window.setTimeout(reveal, 200);
    }
  }

  /* ---------------------------------------------------------
     Count-up stat numbers
     --------------------------------------------------------- */
  function initCounters() {
    var counters = document.querySelectorAll('[data-count-to]');
    if (!counters.length) return;
    function animate(el) {
      var target = parseInt(el.getAttribute('data-count-to'), 10) || 0;
      var suffix = el.getAttribute('data-suffix') || '';
      var duration = 1500;
      var start = null;
      function easeOutExpo(t) { return t === 1 ? 1 : 1 - Math.pow(2, -10 * t); }
      function step(ts) {
        if (start === null) start = ts;
        var progress = Math.min((ts - start) / duration, 1);
        var value = Math.round(easeOutExpo(progress) * target);
        el.textContent = value + suffix;
        if (progress < 1) requestAnimationFrame(step);
        else el.textContent = target + suffix;
      }
      if (reduceMotion) { el.textContent = target + suffix; return; }
      requestAnimationFrame(step);
    }
    if (!('IntersectionObserver' in window)) {
      counters.forEach(animate);
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          animate(entry.target);
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.4 });
    counters.forEach(function (el) { io.observe(el); });
  }

  /* ---------------------------------------------------------
     Generic modal / dialog system
     --------------------------------------------------------- */
  var lastFocusedEl = null;

  function openDialog(dialogOverlay) {
    if (!dialogOverlay) return;
    lastFocusedEl = document.activeElement;
    dialogOverlay.classList.add('is-open');
    document.body.classList.add('mobile-menu-active');
    var focusable = dialogOverlay.querySelector('input, button, a, [tabindex]');
    if (focusable) focusable.focus();
    trapFocus(dialogOverlay, function () { closeDialog(dialogOverlay); });
  }

  function closeDialog(dialogOverlay) {
    if (!dialogOverlay) return;
    dialogOverlay.classList.remove('is-open');
    document.body.classList.remove('mobile-menu-active');
    if (lastFocusedEl) lastFocusedEl.focus();
  }

  // M17 (review round 1): trapFocus used to add a brand-new 'keydown'
  // listener to the container on every single openDialog() call and
  // never removed it, so after N open/close cycles N stacked handlers
  // all fired on every keystroke. A container only ever needs the trap
  // wired up once (it's ambient behaviour: "while this container is
  // open, keep focus inside it") — the __focusTrapped guard makes this
  // idempotent, and onEscape is now a parameter so both the dialog
  // system and the mobile menu (M18, which has its own close function)
  // can reuse the same trap instead of hardcoding closeDialog().
  function trapFocus(container, onEscape) {
    if (container.__focusTrapped) return;
    container.__focusTrapped = true;
    container.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (onEscape) onEscape();
        return;
      }
      if (e.key !== 'Tab') return;
      var focusables = container.querySelectorAll('input, button, a[href], [tabindex]:not([tabindex="-1"])');
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  function initDialogs() {
    document.querySelectorAll('[data-modal-target]').forEach(function (trigger) {
      trigger.addEventListener('click', function (e) {
        e.preventDefault();
        var target = document.getElementById(trigger.getAttribute('data-modal-target'));
        openDialog(target);
      });
    });
    document.querySelectorAll('.dialog-overlay').forEach(function (overlay) {
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeDialog(overlay);
      });
      overlay.querySelectorAll('[data-modal-close]').forEach(function (btn) {
        btn.addEventListener('click', function () { closeDialog(overlay); });
      });
    });
  }

  /* ---------------------------------------------------------
     Phone input mask: +7 (XXX) XXX-XX-XX
     --------------------------------------------------------- */
  function formatPhone(digits) {
    digits = digits.replace(/\D/g, '');
    if (digits.charAt(0) === '8') digits = '7' + digits.slice(1);
    if (digits.charAt(0) !== '7') digits = '7' + digits;
    digits = digits.slice(0, 11);
    var rest = digits.slice(1);
    var out = '+7';
    if (rest.length > 0) out += ' (' + rest.slice(0, 3);
    if (rest.length >= 3) out += ')';
    if (rest.length > 3) out += ' ' + rest.slice(3, 6);
    if (rest.length > 6) out += '-' + rest.slice(6, 8);
    if (rest.length > 8) out += '-' + rest.slice(8, 10);
    return out;
  }

  function initPhoneMasks() {
    document.querySelectorAll('[data-phone-mask]').forEach(function (input) {
      input.addEventListener('focus', function () {
        if (!input.value) input.value = '+7 (';
      });
      input.addEventListener('input', function () {
        input.value = formatPhone(input.value);
      });
    });
  }

  /* ---------------------------------------------------------
     Request form validation (client-side only, no backend)
     PROD TODO: подключить бэкенд формы
     --------------------------------------------------------- */
  function initForms() {
    document.querySelectorAll('[data-request-form]').forEach(function (form) {
      var nameInput = form.querySelector('[data-field="name"]');
      var phoneInput = form.querySelector('[data-field="phone"]');
      var consentInput = form.querySelector('[data-field="consent"]');
      var successEl = form.parentElement ? form.parentElement.querySelector('[data-form-success]') : null;

      function setError(input, message) {
        var errorEl = form.querySelector('[data-error-for="' + input.getAttribute('data-field') + '"]');
        if (errorEl) errorEl.textContent = message || '';
        input.classList.toggle('has-error', Boolean(message));
      }

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var valid = true;
        if (nameInput) {
          if (!nameInput.value.trim()) { setError(nameInput, nameInput.getAttribute('data-error-required') || 'Required'); valid = false; }
          else setError(nameInput, '');
        }
        if (phoneInput) {
          var digits = phoneInput.value.replace(/\D/g, '');
          if (digits.length < 11) { setError(phoneInput, phoneInput.getAttribute('data-error-phone') || 'Invalid phone'); valid = false; }
          else setError(phoneInput, '');
        }
        if (consentInput && !consentInput.checked) {
          setError(consentInput, consentInput.getAttribute('data-error-consent') || 'Required');
          valid = false;
        } else if (consentInput) {
          setError(consentInput, '');
        }
        if (!valid) return;

        // PROD TODO: подключить бэкенд формы — сейчас форма ничего никуда не отправляет.
        form.reset();
        form.classList.add('is-hidden');
        if (successEl) successEl.classList.add('is-visible');
      });
    });
  }

  /* ---------------------------------------------------------
     Lightbox for certificate / letter scans
     --------------------------------------------------------- */
  function initLightbox() {
    var galleries = document.querySelectorAll('[data-gallery]');
    galleries.forEach(function (gallery) {
      var items;
      try { items = JSON.parse(gallery.getAttribute('data-gallery')); } catch (err) { items = []; }
      if (!items.length) return;
      var overlay = document.getElementById(gallery.getAttribute('data-gallery-target'));
      if (!overlay) return;
      var imgEl = overlay.querySelector('.lightbox-image');
      var captionEl = overlay.querySelector('.lightbox-caption');
      var prevBtn = overlay.querySelector('.lightbox-prev');
      var nextBtn = overlay.querySelector('.lightbox-next');
      var currentIndex = 0;

      function show(index) {
        currentIndex = (index + items.length) % items.length;
        var item = items[currentIndex];
        imgEl.src = item.src;
        imgEl.alt = item.alt || '';
        captionEl.textContent = item.caption || '';
      }

      // BLOCKER-IMG2 (round 9): triggers are real `<a href="full-size
      // image">` elements now (src/pages/certificates.js, src/pages/
      // clients.js), not inert `<button type="button">`s — that's what
      // makes the gallery work at all without JS (the browser just
      // navigates to the full-size scan). With JS running, prevent
      // that default navigation and open the in-page lightbox instead,
      // same UX as before.
      gallery.querySelectorAll('[data-gallery-index]').forEach(function (trigger) {
        trigger.addEventListener('click', function (e) {
          e.preventDefault();
          show(parseInt(trigger.getAttribute('data-gallery-index'), 10) || 0);
          openDialog(overlay);
        });
      });
      if (prevBtn) prevBtn.addEventListener('click', function () { show(currentIndex - 1); });
      if (nextBtn) nextBtn.addEventListener('click', function () { show(currentIndex + 1); });
      overlay.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') show(currentIndex - 1);
        if (e.key === 'ArrowRight') show(currentIndex + 1);
      });
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeDialog(overlay);
      });
      overlay.querySelectorAll('[data-modal-close]').forEach(function (btn) {
        btn.addEventListener('click', function () { closeDialog(overlay); });
      });
    });
  }

  /* ---------------------------------------------------------
     Hover / touchstart prefetch of internal pages (disabled on
     file:// where it has no effect and could throw).
     --------------------------------------------------------- */
  function initPrefetch() {
    if (IS_FILE || !('requestIdleCallback' in window) && false) { /* no-op guard kept simple below */ }
    if (IS_FILE) return;
    var seen = new Set();
    function prefetch(href) {
      if (seen.has(href)) return;
      seen.add(href);
      var link = document.createElement('link');
      link.rel = 'prefetch';
      link.href = href;
      document.head.appendChild(link);
    }
    document.querySelectorAll('a[href]').forEach(function (a) {
      var href = a.getAttribute('href');
      if (!href || href.charAt(0) === '#') return;
      if (/^([a-z]+:)?\/\//i.test(href) || href.indexOf('mailto:') === 0 || href.indexOf('tel:') === 0) return;
      var fired = false;
      function trigger() {
        if (fired) return;
        fired = true;
        prefetch(a.href);
      }
      a.addEventListener('mouseenter', trigger, { passive: true });
      a.addEventListener('touchstart', trigger, { passive: true });
      a.addEventListener('focus', trigger);
    });
  }

  /* ---------------------------------------------------------
     Init
     --------------------------------------------------------- */
  function init() {
    initHeader();
    initMotion();
    initHeroTexture();
    initCounters();
    initDialogs();
    initPhoneMasks();
    initForms();
    initLightbox();
    initPrefetch();
    // SAFARI-FIX: an unconditional "this script reached the end of init()"
    // marker. Before this existed, every automated check inferred "the JS
    // ran" from a side effect that could be absent for innocent reasons
    // (`js-motion` is skipped under prefers-reduced-motion; a revealed
    // element could be revealed by CSS), so a bundle that never loaded at
    // all looked similar to one that loaded and chose to do nothing. It is
    // also the fastest manual check in a real browser: open the Web
    // Inspector's Elements panel and look at the <html> tag — if
    // data-zbs-js="ready" is not there, site.js did not run, and the
    // Network tab will say why. Asserted by scripts/safari_http_test.js.
    document.documentElement.setAttribute('data-zbs-js', 'ready');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
