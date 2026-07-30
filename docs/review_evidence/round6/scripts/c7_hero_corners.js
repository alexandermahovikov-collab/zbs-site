#!/usr/bin/env node
'use strict';
/* SECTION C item 4 (second half) — MOTION_SPEC §4a "размер с запасом
 * ..., чтобы при вращении углы не оголялись" / checklist "углы секции
 * не оголяются".
 *
 * c6's geometric model says the hero's corners fall outside the painted
 * background RECTANGLE at some angles. That only matters if it is
 * VISIBLE, so this measures the texture's actual contribution per
 * region: render the hero with the texture at its normal .45 opacity
 * at a set of rotation phases, render it once with the texture forced
 * to opacity 0 (the "bare" reference), and take the mean absolute
 * per-pixel difference in five regions. A region where the texture is
 * genuinely missing scores ~0 against the bare reference; a region the
 * texture still covers scores clearly above it.
 * Output: motion/c7_hero_corners.json + motion/corner_phase_*.png
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const sharp = require('sharp');

const OUT = path.resolve(__dirname, '..', 'motion');
const BASE = process.env.BASE || 'http://localhost:8137';
const PHASES = [0, 22, 31, 45, 67, 90, 135, 180, 225, 315];
const P = 200;

function regions(w, h) {
  return {
    // top patches start below the floating header pill (~64px tall) and
    // bottom patches stop above the white wave cap that overlaps the
    // hero's last ~130px, so neither is measuring chrome instead of texture
    topLeft: { left: 0, top: 90 },
    topRight: { left: w - P, top: 90 },
    bottomLeft: { left: 0, top: h - 320 },
    bottomRight: { left: w - P, top: h - 320 },
    centre: { left: Math.round(w / 2 - P / 2), top: Math.round(h / 2 - P / 2) }
  };
}

async function raw(file, box) {
  const buf = await sharp(file).extract({ left: box.left, top: box.top, width: P, height: P })
    .removeAlpha().raw().toBuffer();
  return buf;
}

function meanAbsDiff(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return Math.round((sum / a.length) * 1000) / 1000;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  const hero = await page.$('.hero');
  const box = await hero.boundingBox();

  const files = [];
  for (const deg of PHASES) {
    await page.evaluate((d) => {
      const a = document.querySelector('.hero .hero-wave-layer').getAnimations()[0];
      a.pause();
      a.currentTime = (d / 360) * 90000;
    }, deg);
    await page.waitForTimeout(200);
    const f = path.join(OUT, `corner_phase_${deg}.png`);
    await hero.screenshot({ path: f });
    files.push({ deg, f });
  }
  await page.evaluate(() => { document.querySelector('.hero .hero-wave-layer').style.opacity = '0'; });
  await page.waitForTimeout(250);
  const bareFile = path.join(OUT, 'corner_baseline_no_texture.png');
  await hero.screenshot({ path: bareFile });
  await browser.close();

  const meta = await sharp(bareFile).metadata();
  const R = regions(meta.width, meta.height);
  const bare = {};
  for (const [k, b] of Object.entries(R)) bare[k] = await raw(bareFile, b);

  const out = { heroBox: box, screenshotPx: { w: meta.width, h: meta.height }, regions: R, phases: [] };
  for (const { deg, f } of files) {
    const row = { deg, file: path.basename(f), textureContribution: {} };
    for (const [k, b] of Object.entries(R)) {
      row.textureContribution[k] = meanAbsDiff(await raw(f, b), bare[k]);
    }
    out.phases.push(row);
  }
  fs.writeFileSync(path.join(OUT, 'c7_hero_corners.json'), JSON.stringify(out, null, 2));

  console.log('mean |pixel| difference vs. texture-off baseline (0 = texture absent in that patch)');
  console.log('phase   topLeft  topRight  botLeft  botRight   centre');
  out.phases.forEach((p) => {
    const t = p.textureContribution;
    console.log(String(p.deg).padStart(5),
      String(t.topLeft).padStart(8), String(t.topRight).padStart(9),
      String(t.bottomLeft).padStart(8), String(t.bottomRight).padStart(9),
      String(t.centre).padStart(8));
  });
  console.log('wrote motion/c7_hero_corners.json');
})();
