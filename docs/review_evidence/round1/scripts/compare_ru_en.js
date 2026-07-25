#!/usr/bin/env node
/**
 * Structural completeness check: walk ru.json and en.json in parallel.
 * Reports:
 *  (a) keys present in ru but missing/empty in en
 *  (b) array length mismatches
 *  (c) EN leaf values IDENTICAL to RU value (possible untranslated leftovers)
 *
 * Read-only. Does not modify any source files.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const ruPath = path.join(ROOT, 'src/content/ru.json');
const enPath = path.join(ROOT, 'src/content/en.json');

const ru = JSON.parse(fs.readFileSync(ruPath, 'utf8'));
const en = JSON.parse(fs.readFileSync(enPath, 'utf8'));

const missing = [];       // present in ru, missing/empty in en
const arrayMismatch = []; // array length differs
const identical = [];     // en leaf === ru leaf (string), non-empty

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function isEmpty(v) {
  if (v === undefined || v === null) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (Array.isArray(v)) return v.length === 0;
  if (isPlainObject(v)) return Object.keys(v).length === 0;
  return false;
}

function walk(ruVal, enVal, keyPath) {
  if (isPlainObject(ruVal)) {
    if (!isPlainObject(enVal)) {
      missing.push({ key: keyPath, reason: 'expected object, en is ' + (enVal === undefined ? 'undefined' : typeof enVal) });
      return;
    }
    for (const k of Object.keys(ruVal)) {
      const childPath = keyPath ? `${keyPath}.${k}` : k;
      if (!(k in enVal)) {
        missing.push({ key: childPath, reason: 'key absent in en', ruValue: summarize(ruVal[k]) });
        continue;
      }
      walk(ruVal[k], enVal[k], childPath);
    }
    return;
  }

  if (Array.isArray(ruVal)) {
    if (!Array.isArray(enVal)) {
      missing.push({ key: keyPath, reason: 'expected array, en is ' + (enVal === undefined ? 'undefined' : typeof enVal) });
      return;
    }
    if (ruVal.length !== enVal.length) {
      arrayMismatch.push({
        key: keyPath,
        ruLength: ruVal.length,
        enLength: enVal.length,
      });
    }
    const len = Math.max(ruVal.length, enVal.length);
    for (let i = 0; i < len; i++) {
      const childPath = `${keyPath}[${i}]`;
      if (i >= enVal.length) {
        missing.push({ key: childPath, reason: 'array index absent in en', ruValue: summarize(ruVal[i]) });
        continue;
      }
      if (i >= ruVal.length) continue; // en has extra item, not a "missing" concern
      walk(ruVal[i], enVal[i], childPath);
    }
    return;
  }

  // Leaf value (string, number, boolean)
  if (isEmpty(enVal) && !isEmpty(ruVal)) {
    missing.push({ key: keyPath, reason: 'empty/missing en leaf', ruValue: summarize(ruVal) });
    return;
  }

  if (typeof ruVal === 'string' && typeof enVal === 'string') {
    if (ruVal === enVal && ruVal.trim() !== '') {
      identical.push({ key: keyPath, value: ruVal });
    }
  }
}

function summarize(v) {
  if (typeof v === 'string') return v.length > 120 ? v.slice(0, 120) + '…' : v;
  return v;
}

walk(ru, en, '');

// Classify "identical" values into legitimate vs suspicious.
// Legitimate patterns: pure numbers/punctuation, URLs, emails, phone numbers,
// proper nouns / brand names / all-caps acronyms, single tokens with no
// Cyrillic-only words, latin-only technical strings, short codes.
const CYRILLIC_RE = /[А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүІіҺһ]/;
const URL_RE = /^(https?:\/\/|\/\/|mailto:|tel:|\/)/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+()\d\s-]+$/;
const NUMERIC_RE = /^[\d.,%\s+-]+$/;

function classifyIdentical(item) {
  const v = item.value;
  if (CYRILLIC_RE.test(v)) {
    return 'DEFECT: contains Cyrillic — untranslated Russian left in EN';
  }
  if (URL_RE.test(v) || EMAIL_RE.test(v) || PHONE_RE.test(v) || NUMERIC_RE.test(v)) {
    return 'legitimate: URL/email/phone/numeric';
  }
  // short brand/product/acronym-like tokens (<=4 words, no lowercase Cyrillic already excluded)
  const wordCount = v.trim().split(/\s+/).length;
  if (wordCount <= 4 && /^[A-Za-z0-9À-ÿ0-9()./#&,'"’\-\s]+$/.test(v)) {
    return 'likely legitimate: short proper-noun/brand/code (needs human confirm)';
  }
  return 'SUSPECT: identical EN==RU for a sentence-like Latin string — verify not a copy-paste artifact';
}

const identicalClassified = identical.map((item) => ({
  ...item,
  classification: classifyIdentical(item),
}));

const report = {
  generatedAt: new Date().toISOString(),
  ruPath: path.relative(ROOT, ruPath),
  enPath: path.relative(ROOT, enPath),
  summary: {
    missingOrEmptyCount: missing.length,
    arrayMismatchCount: arrayMismatch.length,
    identicalLeafCount: identical.length,
  },
  missing,
  arrayMismatch,
  identical: identicalClassified,
};

const outDir = path.join(ROOT, 'docs/review_evidence/round1/logs');
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'compare_ru_en.json');
fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');

console.log('--- SUMMARY ---');
console.log('Missing/empty EN keys:', missing.length);
console.log('Array length mismatches:', arrayMismatch.length);
console.log('Identical EN==RU leaves:', identical.length);
console.log('Full report written to:', path.relative(ROOT, outPath));
