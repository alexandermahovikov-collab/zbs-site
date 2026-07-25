#!/usr/bin/env node
'use strict';
/* Review round 1 — static audit of dist/. Read-only. */
const fs = require('fs');
const path = require('path');

const DIST = path.resolve(__dirname, '../../../..', 'dist');
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.html')) files.push(p);
  }
})(DIST);
files.sort();

const findings = [];
const add = (kind, file, detail) => findings.push({ kind, file: path.relative(DIST, file), detail });

const pages = {};
for (const f of files) {
  const html = fs.readFileSync(f, 'utf8');
  const rel = path.relative(DIST, f);
  const get = (re) => { const m = html.match(re); return m ? m[1] : null; };

  const lang = get(/<html lang="([^"]*)"/);
  const title = get(/<title>([\s\S]*?)<\/title>/);
  const desc = get(/<meta name="description" content="([^"]*)"/);
  const canon = get(/<link rel="canonical" href="([^"]*)"/);
  const csp = get(/<meta http-equiv="Content-Security-Policy" content="([^"]*)"/);
  const ogimg = get(/<meta property="og:image" content="([^"]*)"/);
  const ogurl = get(/<meta property="og:url" content="([^"]*)"/);
  const oglocale = get(/<meta property="og:locale" content="([^"]*)"/);
  const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map(m => m[1].replace(/<[^>]*>/g, '').trim());
  const hreflangs = [...html.matchAll(/<link rel="alternate" hreflang="([^"]*)" href="([^"]*)"/g)].map(m => ({ l: m[1], h: m[2] }));

  pages[rel] = { lang, title, desc, canon, csp, ogimg, ogurl, oglocale, h1s, hreflangs, html };

  if (!lang && rel !== '404.html') add('no-lang', f, '');
  if (!title) add('no-title', f, '');
  if (!desc) add('no-description', f, '');
  if (rel !== '404.html') {
    if (!canon) add('no-canonical', f, '');
    if (hreflangs.length !== 4) add('hreflang-count', f, JSON.stringify(hreflangs.map(x => x.l)));
  }
  if (!csp) add('no-csp', f, '');
  if (h1s.length !== 1) add('h1-count', f, `${h1s.length}: ${JSON.stringify(h1s).slice(0, 200)}`);
  if (ogimg && !/^https?:\/\//.test(ogimg)) add('og-image-relative', f, ogimg);
  if (ogurl && !/^https?:\/\//.test(ogurl)) add('og-url-relative', f, ogurl);

  // images
  const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map(m => m[0]);
  for (const img of imgs) {
    if (!/\salt=/.test(img)) add('img-no-alt', f, img.slice(0, 160));
    if (!/\swidth=/.test(img) || !/\sheight=/.test(img)) add('img-no-dims', f, img.slice(0, 160));
  }
  // sources / external
  const urlAttrs = [...html.matchAll(/(?:src|href|srcset|data-src|data-srcset)="([^"]+)"/g)].map(m => m[1]);
  for (const u of urlAttrs) {
    if (/^https?:\/\//.test(u)) {
      // external navigational links are allowed; but resource-loading must be local
      // detect if inside src/srcset
      // handled below by separate regex
    }
  }
  const resExt = [...html.matchAll(/(?:src|srcset|data-src|data-srcset)="(https?:\/\/[^"]+)"/g)].map(m => m[1]);
  for (const u of resExt) add('external-resource', f, u);

  // target=_blank without rel
  const anchors = [...html.matchAll(/<a\b[^>]*>/g)].map(m => m[0]);
  for (const a of anchors) {
    if (/target="_blank"/.test(a) && !(/rel="[^"]*noopener/.test(a) && /rel="[^"]*noreferrer/.test(a))) {
      add('blank-no-rel', f, a.slice(0, 200));
    }
  }
  // aria-expanded presence
  if (!/aria-expanded/.test(html)) add('no-aria-expanded', f, '');
  // inline event handlers
  const inlineHandlers = [...html.matchAll(/\son(?:click|load|error|mouseover|focus)="[^"]*"/g)].map(m => m[0]);
  for (const h of inlineHandlers) add('inline-handler', f, h.slice(0, 120));
  // inline <script>
  const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)];
  for (const s of inlineScripts) {
    const body = s[1].trim();
    if (body && !/application\/ld\+json/.test(s[0])) add('inline-script', f, body.slice(0, 120));
  }
  // JSON-LD
  const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => m[1]);
  for (const ld of lds) {
    try { JSON.parse(ld); } catch (e) { add('bad-jsonld', f, e.message); }
  }
  if (!lds.length) add('no-jsonld', f, '');
}

// title/description uniqueness per language
const byLang = {};
for (const [rel, p] of Object.entries(pages)) {
  const l = p.lang || 'x';
  byLang[l] = byLang[l] || [];
  byLang[l].push([rel, p.title, p.desc]);
}
for (const [l, arr] of Object.entries(byLang)) {
  const seenT = new Map(), seenD = new Map();
  for (const [rel, t, d] of arr) {
    if (t && seenT.has(t)) findings.push({ kind: 'dup-title', file: rel, detail: `same as ${seenT.get(t)}: ${t}` });
    else if (t) seenT.set(t, rel);
    if (d && seenD.has(d)) findings.push({ kind: 'dup-description', file: rel, detail: `same as ${seenD.get(d)}` });
    else if (d) seenD.set(d, rel);
  }
}

// hreflang reciprocity: build map canonical->page
const canonMap = new Map();
for (const [rel, p] of Object.entries(pages)) if (p.canon) canonMap.set(p.canon, rel);
for (const [rel, p] of Object.entries(pages)) {
  if (!p.canon) continue;
  const self = p.hreflangs.find(x => x.h === p.canon);
  if (!self) findings.push({ kind: 'hreflang-no-self', file: rel, detail: `canonical ${p.canon} not among ${JSON.stringify(p.hreflangs)}` });
  for (const hl of p.hreflangs) {
    if (hl.l === 'x-default') continue;
    const target = canonMap.get(hl.h);
    if (!target) { findings.push({ kind: 'hreflang-dangling', file: rel, detail: `${hl.l} -> ${hl.h} (no page with that canonical)` }); continue; }
    const back = pages[target].hreflangs.find(x => x.h === p.canon);
    if (!back) findings.push({ kind: 'hreflang-not-reciprocal', file: rel, detail: `${hl.l} -> ${target} does not link back` });
  }
}

// internal link resolution (file:// semantics)
let linkCount = 0, brokenLinks = [];
for (const [rel, p] of Object.entries(pages)) {
  const dir = path.dirname(path.join(DIST, rel));
  const hrefs = [...p.html.matchAll(/href="([^"]+)"/g)].map(m => m[1])
    .concat([...p.html.matchAll(/(?:src|data-src)="([^"]+)"/g)].map(m => m[1]));
  for (const h of hrefs) {
    if (/^(https?:|mailto:|tel:|#|data:|javascript:)/.test(h)) continue;
    linkCount++;
    const clean = h.split('#')[0].split('?')[0];
    if (!clean) continue;
    const target = path.resolve(dir, clean);
    if (!fs.existsSync(target)) brokenLinks.push(`${rel} -> ${h}`);
    else if (fs.statSync(target).isDirectory()) brokenLinks.push(`${rel} -> ${h} (DIRECTORY: breaks on file://)`);
  }
  // srcset
  const srcsets = [...p.html.matchAll(/(?:srcset|data-srcset)="([^"]+)"/g)].map(m => m[1]);
  for (const ss of srcsets) {
    for (const part of ss.split(',')) {
      const u = part.trim().split(/\s+/)[0];
      if (!u || /^(https?:|data:)/.test(u)) continue;
      linkCount++;
      const target = path.resolve(dir, u);
      if (!fs.existsSync(target)) brokenLinks.push(`${rel} -> srcset ${u}`);
    }
  }
}

const summary = {};
for (const f of findings) summary[f.kind] = (summary[f.kind] || 0) + 1;

console.log('=== PAGES:', files.length, ' LINKS CHECKED:', linkCount, ' BROKEN:', brokenLinks.length);
console.log('=== SUMMARY ===');
console.log(JSON.stringify(summary, null, 2));
console.log('=== BROKEN LINKS (first 40) ===');
console.log(brokenLinks.slice(0, 40).join('\n'));
console.log('=== FINDINGS (grouped, up to 8 examples each) ===');
const grouped = {};
for (const f of findings) { (grouped[f.kind] = grouped[f.kind] || []).push(f); }
for (const [k, arr] of Object.entries(grouped)) {
  console.log(`\n--- ${k} (${arr.length}) ---`);
  for (const f of arr.slice(0, 8)) console.log(`  ${f.file}: ${f.detail}`);
}
fs.writeFileSync(path.join(__dirname, '..', 'logs', 'static_audit.json'), JSON.stringify({ summary, brokenLinks, findings }, null, 2));
