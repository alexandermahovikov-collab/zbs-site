const sharp = require('sharp');
const path = require('path');

const OUT = 'docs/review_evidence/round3/crops';

async function cropInto(inputPath, outPrefix, bandHeight, targetWidth) {
  const meta = await sharp(inputPath).metadata();
  const totalH = meta.height;
  const width = meta.width;
  let bandIdx = 1;
  for (let top = 0; top < totalH; top += bandHeight) {
    const h = Math.min(bandHeight, totalH - top);
    const outPath = path.join(OUT, `${outPrefix}_${String(bandIdx).padStart(2, '0')}.png`);
    await sharp(inputPath)
      .extract({ left: 0, top, width, height: h })
      .resize({ width: targetWidth })
      .toFile(outPath);
    console.log(outPath, `(source y=${top}-${top + h})`);
    bandIdx++;
  }
}

(async () => {
  await cropInto('docs/review_evidence/round3/shots_ours/information_ru_mobile.png', 'information_ru_mobile_ours', 1100, 600);
  await cropInto('docs/review_evidence/round3/shots_orig/information_ru_mobile.png', 'information_ru_mobile_orig', 1100, 600);
  await cropInto('docs/review_evidence/round3/shots_ours/information_ru_tablet.png', 'information_ru_tablet_ours', 1500, 1000);
  await cropInto('docs/review_evidence/round3/shots_orig/information_ru_tablet.png', 'information_ru_tablet_orig', 1500, 1000);
})();
