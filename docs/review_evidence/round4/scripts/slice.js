#!/usr/bin/env node
'use strict';
/* Slice full-page screenshots into readable horizontal strips for eyeball review.
   usage: node slice.js <inputPng> <outDirName> [stripHeight] [targetWidth] */
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

async function slice(input, outDir, stripH = 1100, targetW = 1000) {
  fs.mkdirSync(outDir, { recursive: true });
  const img = sharp(input);
  const meta = await img.metadata();
  const base = path.basename(input, '.png');
  const n = Math.ceil(meta.height / stripH);
  const out = [];
  for (let i = 0; i < n; i++) {
    const top = i * stripH;
    const h = Math.min(stripH, meta.height - top);
    if (h < 20) continue;
    const f = path.join(outDir, `${base}_s${String(i).padStart(2, '0')}_y${top}.png`);
    let p = sharp(input).extract({ left: 0, top, width: meta.width, height: h });
    if (meta.width > targetW) p = p.resize({ width: targetW });
    await p.png({ compressionLevel: 9 }).toFile(f);
    out.push(f);
  }
  return { meta, out };
}

if (require.main === module) {
  const [, , input, outDir, sh, tw] = process.argv;
  slice(input, outDir, sh ? +sh : 1100, tw ? +tw : 1000)
    .then(r => console.log(`${path.basename(input)} ${r.meta.width}x${r.meta.height} -> ${r.out.length} strips`))
    .catch(e => { console.error(e.message); process.exit(1); });
}
module.exports = { slice };
