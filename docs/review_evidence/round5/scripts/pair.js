#!/usr/bin/env node
'use strict';
/* Build side-by-side full-page overview pairs: ORIGINAL (left) vs OURS (right),
   both scaled to the same rendered width so proportion/density/composition
   can be judged at a glance. Also emits aligned detail strips. */
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

const R4 = path.resolve(__dirname, '..');
const OURS = path.join(R4, 'shots_ours');
const ORIG = path.join(R4, 'shots_orig');
const OUT = path.join(R4, 'pairs');

// our page name -> original page name
const MAP = {
  home: 'home', information: 'information', servers: 'servers', storage: 'storage',
  backup: 'backup', about: 'about', certificates: 'certificates', clients: 'clients',
  contacts: 'contacts', vacancies: 'vacancies', policy: 'policy'
};

async function pair(name, lang, bp, colW = 620) {
  const ourF = path.join(OURS, `${name}_${lang}_${bp}.webp`);
  const origF = path.join(ORIG, `${MAP[name]}_${lang}_${bp}.webp`);
  if (!fs.existsSync(ourF) || !fs.existsSync(origF)) return null;
  const a = sharp(origF), b = sharp(ourF);
  const ma = await a.metadata(), mb = await b.metadata();
  const ha = Math.round(ma.height * colW / ma.width);
  const hb = Math.round(mb.height * colW / mb.width);
  const H = Math.max(ha, hb);
  const bufA = await sharp(origF).resize({ width: colW }).png().toBuffer();
  const bufB = await sharp(ourF).resize({ width: colW }).png().toBuffer();
  const big = H > 16383; // WebP caps dimensions at 16383px
  const f = path.join(OUT, `PAIR_${name}_${lang}_${bp}.` + (big ? 'png' : 'webp'));
  await sharp({ create: { width: colW * 2 + 24, height: H, channels: 3, background: { r: 40, g: 40, b: 46 } } })
    .composite([{ input: bufA, left: 0, top: 0 }, { input: bufB, left: colW + 24, top: 0 }])
    [big ? 'png' : 'webp'](big ? { compressionLevel: 9 } : { quality: 80 }).toFile(f);
  return { f, ha, hb, origH: ma.height, ourH: mb.height, ratio: +(mb.height / ma.height).toFixed(2) };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const which = process.argv[2]; // optional filter
  const rows = [];
  for (const name of Object.keys(MAP)) {
    for (const bp of ['desktop', 'tablet', 'mobile']) {
      if (which && !`${name}_${bp}`.includes(which)) continue;
      const r = await pair(name, 'ru', bp);
      if (r) { rows.push({ name, bp, ...r }); console.log(`${name}_${bp}`.padEnd(28), `orig ${r.origH}  ours ${r.ourH}  ratio ${r.ratio}`); }
    }
  }
  for (const name of ['home', 'about', 'clients']) {
    for (const bp of ['desktop', 'tablet', 'mobile']) {
      const r = await pair(name, 'kz', bp);
      if (r) { rows.push({ name, bp, lang: 'kz', ...r }); console.log(`KZ ${name}_${bp}`.padEnd(28), `orig ${r.origH}  ours ${r.ourH}  ratio ${r.ratio}`); }
    }
  }
  fs.writeFileSync(path.join(R4, 'logs', 'pairs.json'), JSON.stringify(rows, null, 2));
})();
