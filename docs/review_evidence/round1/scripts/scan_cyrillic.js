#!/usr/bin/env node
/**
 * Cyrillic leak scan.
 * Scans en.json (key/value pairs) and dist/en/**\/*.html for any Cyrillic
 * characters. Reports file, JSON key or HTML line, and surrounding context.
 * Read-only.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const CYRILLIC_RE = /[А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүІіҺһ]/;
const CYRILLIC_G = /[А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүІіҺһ]+/g;

const results = { en_json: [], dist_en_html: [] };

// 1. en.json scan
function walkJson(val, keyPath, filePath) {
  if (val === null || val === undefined) return;
  if (typeof val === 'string') {
    if (CYRILLIC_RE.test(val)) {
      const matches = val.match(CYRILLIC_G);
      results.en_json.push({
        file: path.relative(ROOT, filePath),
        key: keyPath,
        value: val,
        cyrillicTokens: matches,
      });
    }
    return;
  }
  if (Array.isArray(val)) {
    val.forEach((v, i) => walkJson(v, `${keyPath}[${i}]`, filePath));
    return;
  }
  if (typeof val === 'object') {
    for (const k of Object.keys(val)) {
      walkJson(val[k], keyPath ? `${keyPath}.${k}` : k, filePath);
    }
  }
}

const enJsonPath = path.join(ROOT, 'src/content/en.json');
const enJson = JSON.parse(fs.readFileSync(enJsonPath, 'utf8'));
walkJson(enJson, '', enJsonPath);

// 2. dist/en/**/*.html scan
function findHtmlFiles(dir) {
  let out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out = out.concat(findHtmlFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

const distEnDir = path.join(ROOT, 'dist/en');
let htmlFiles = [];
if (fs.existsSync(distEnDir)) {
  htmlFiles = findHtmlFiles(distEnDir);
}

for (const filePath of htmlFiles) {
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');
  lines.forEach((line, idx) => {
    if (CYRILLIC_RE.test(line)) {
      const matches = line.match(CYRILLIC_G);
      results.dist_en_html.push({
        file: path.relative(ROOT, filePath),
        line: idx + 1,
        cyrillicTokens: matches,
        context: line.trim().slice(0, 300),
      });
    }
  });
}

const outDir = path.join(ROOT, 'docs/review_evidence/round1/logs');
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'cyrillic_scan.json');
fs.writeFileSync(outPath, JSON.stringify(results, null, 2), 'utf8');

console.log('--- SUMMARY ---');
console.log('en.json Cyrillic hits:', results.en_json.length);
console.log('dist/en/**/*.html Cyrillic hits:', results.dist_en_html.length);
console.log('HTML files scanned:', htmlFiles.length);
console.log('Full report written to:', path.relative(ROOT, outPath));
