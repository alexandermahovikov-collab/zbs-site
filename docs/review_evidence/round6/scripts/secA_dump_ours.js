// Section A review (round 6) — dump plain text of every built page in dist/,
// including hidden modal/dialog content (which innerText would skip).
// Run from repo root: node docs/review_evidence/round6/scripts/secA_dump_ours.js
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..', '..', '..'); // repo root
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(__dirname, '..', 'logs', 'secA_ours');
fs.mkdirSync(OUT, { recursive: true });

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.name.endsWith('.html')) acc.push(p);
  }
  return acc;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', mdash: '—', ndash: '–', hellip: '…', copy: '©', deg: '°', times: '×' };
function unescapeHtml(s) {
  return s
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&#x([0-9a-f]+);/gi, (_, d) => String.fromCodePoint(parseInt(d, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => (ENT[n.toLowerCase()] !== undefined ? ENT[n.toLowerCase()] : m));
}

const files = walk(DIST).sort();
const index = {};
for (const f of files) {
  let h = fs.readFileSync(f, 'utf8');
  h = h.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  // block-ish tags become newlines so lines are comparable
  h = h.replace(/<\/(p|div|li|h1|h2|h3|h4|h5|h6|section|header|footer|tr|td|th|dd|dt|figcaption|button|a|span|strong|em|nav|article|aside|dialog|summary|details|label|option)>/gi, '\n');
  h = h.replace(/<(br|hr)\s*\/?>/gi, '\n');
  h = h.replace(/<[^>]+>/g, ' ');
  h = unescapeHtml(h);
  const lines = h
    .split('\n')
    .map((l) => l.replace(/ /g, ' ').replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean);
  const rel = path.relative(DIST, f).replace(/[\/]/g, '__');
  fs.writeFileSync(path.join(OUT, rel.replace(/\.html$/, '') + '.txt'), lines.join('\n'), 'utf8');
  index[path.relative(DIST, f)] = lines.length;
}
fs.writeFileSync(path.join(OUT, '_index.json'), JSON.stringify(index, null, 2), 'utf8');
console.log('dumped', files.length, 'files ->', OUT);
