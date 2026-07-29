#!/usr/bin/env node
'use strict';
/* crop.js <src.png> <outName> <top> <height> [left] [width] [scale]
   Crops a region out of a full-page screenshot into crops/. */
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');
const R4 = path.resolve(__dirname, '..');

(async () => {
  const [, , src, outName, top, height, left, width, scale] = process.argv;
  const abs = path.isAbsolute(src) ? src : path.join(R4, src);
  const m = await sharp(abs).metadata();
  const t = Math.max(0, Math.min(+top, m.height - 1));
  const h = Math.min(+height, m.height - t);
  const l = left ? +left : 0;
  const w = width ? Math.min(+width, m.width - l) : m.width - l;
  fs.mkdirSync(path.join(R4, 'crops'), { recursive: true });
  const out = path.join(R4, 'crops', outName.endsWith('.png') ? outName : outName + '.png');
  let p = sharp(abs).extract({ left: l, top: t, width: w, height: h });
  if (scale && +scale !== 1) p = p.resize({ width: Math.round(w * +scale) });
  await p.png({ compressionLevel: 9 }).toFile(out);
  console.log(out, `${w}x${h}` + (scale ? ` @${scale}x` : ''));
})();
