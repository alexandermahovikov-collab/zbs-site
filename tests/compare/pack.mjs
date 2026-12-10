#!/usr/bin/env node
// Compact copy of a comparison run for the repo: the worst N side-by-sides as JPEG + index.html + results.json
// (without the per-row arrays).   node tests/compare/pack.mjs <runDir> <destDir> [N=30]
import fs from 'node:fs';
import path from 'node:path';
import { loadSharp } from '../lib/pw.mjs';
import { report } from '../lib/report.mjs';
const sharp = loadSharp();
const [src, dest, n = '30'] = process.argv.slice(2);
if (!src || !dest) { console.error('usage: pack.mjs <runDir> <destDir> [N]'); process.exit(2); }
const results = JSON.parse(fs.readFileSync(path.join(src, 'results.json'), 'utf8'));
const all = results.flatMap(r => r.shots).sort((a, b) => Math.max(b.dom, b.full / 2) - Math.max(a.dom, a.full / 2)).slice(0, +n);
fs.rmSync(path.join(dest, 'img'), { recursive: true, force: true });
fs.mkdirSync(path.join(dest, 'img'), { recursive: true });
for (const s of all) {
  const buf = fs.readFileSync(path.join(src, 'shots', s.base + '_sbs.png'));
  const meta = await sharp(buf).metadata();
  await sharp(buf).resize(Math.min(meta.width, 2400)).jpeg({ quality: 70, mozjpeg: true }).toFile(path.join(dest, 'img', s.base + '.jpg'));
}
const keep = new Set(all.map(s => s.base));
const slim = results.map(r => ({ ...r, shots: r.shots.map(s => ({ ...s, rows: undefined })) }));
fs.writeFileSync(path.join(dest, 'results.json'), JSON.stringify(slim, null, 1));
report(results.map(r => ({ ...r, shots: r.shots })), dest, { shotPath: b => `img/${b}.jpg`, limit: +n });
console.log(`packed ${keep.size} pairs into ${dest}`);
