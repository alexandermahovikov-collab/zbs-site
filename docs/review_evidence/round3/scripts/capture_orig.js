// Ground-truth screenshot capture for the LIVE original site https://zbs.kz
// Captures full-page screenshots at 3 viewports for a list of RU/KZ pages.
// Site is Tilda-based with scroll-triggered animations, so we scroll through
// the whole page first to trigger lazy-loading before taking the screenshot.

const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const OUT_DIR = path.join(__dirname, '..', 'shots_orig');
const BASE = 'https://zbs.kz';

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
];

const PAGES = [
  // RU
  { path: '/', name: 'home_ru' },
  { path: '/information', name: 'information_ru' },
  { path: '/products/category/servernoe-oborudovanie', name: 'servers_ru' },
  { path: '/products/category/sistemy-xraneniya-dannyx', name: 'storage_ru' },
  { path: '/copy', name: 'backup_ru' },
  { path: '/about', name: 'about_ru' },
  { path: '/certificates', name: 'certificates_ru' },
  { path: '/clients', name: 'clients_ru' },
  { path: '/contacts', name: 'contacts_ru' },
  { path: '/vacancies', name: 'vacancies_ru' },
  { path: '/policy', name: 'policy_ru' },
  // KZ
  { path: '/kz', name: 'home_kz' },
  { path: '/information/kz', name: 'information_kz' },
  { path: '/server/kz', name: 'servers_kz' },
  { path: '/save/kz', name: 'storage_kz' },
  { path: '/copy/kz', name: 'backup_kz' },
  { path: '/aboutus/kz', name: 'about_kz' },
  { path: '/certificate/kz', name: 'certificates_kz' },
  { path: '/clients/kz', name: 'clients_kz' },
  { path: '/contactskz', name: 'contacts_kz' },
  { path: '/vacancies/kz', name: 'vacancies_kz' },
  { path: '/policy/kz', name: 'policy_kz' },
];

function fmtBytes(n) {
  if (n < 1024) return `${n}B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)}KB`;
  return `${(n / (1024 * 1024)).toFixed(2)}MB`;
}

async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let totalHeight = 0;
      const distance = 600;
      const timer = setInterval(() => {
        const scrollHeight = document.body.scrollHeight;
        window.scrollBy(0, distance);
        totalHeight += distance;
        if (totalHeight >= scrollHeight) {
          clearInterval(timer);
          resolve();
        }
      }, 250);
    });
  });
}

async function capturePage(browser, pageDef, viewport, results) {
  const url = BASE + pageDef.path;
  const fileName = `${pageDef.name}_${viewport.name}.png`;
  const outPath = path.join(OUT_DIR, fileName);

  const attempt = async (extraWait) => {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    let httpStatus = null;
    let finalUrl = null;
    try {
      const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      httpStatus = response ? response.status() : null;
      finalUrl = page.url();

      await page.waitForTimeout(3000 + extraWait);

      // Scroll through the whole page slowly to trigger lazy-loading and animations
      await autoScroll(page);
      await page.waitForTimeout(300 + extraWait);

      // Scroll back to top
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(800 + extraWait);

      const buffer = await page.screenshot({ fullPage: true });
      fs.writeFileSync(outPath, buffer);

      // Get actual image dimensions via a second in-page measurement of scrollHeight
      // (fullPage screenshot height should equal document height at time of capture)
      const dims = await page.evaluate(() => ({
        width: Math.max(document.documentElement.scrollWidth, window.innerWidth),
        height: Math.max(document.documentElement.scrollHeight, window.innerHeight),
      }));

      return { ok: true, httpStatus, finalUrl, dims, size: buffer.length };
    } finally {
      await context.close();
    }
  };

  try {
    let result = await attempt(0);
    const sizeThreshold = viewport.name === 'desktop' ? 100 * 1024 : 40 * 1024;
    const suspicious = result.size < sizeThreshold || result.dims.height < 400;

    if (suspicious) {
      console.log(`  [retry] ${fileName} looked suspicious (size=${fmtBytes(result.size)}, h=${result.dims.height}) — retrying with longer waits`);
      result = await attempt(3000);
    }

    results.push({
      name: pageDef.name,
      breakpoint: viewport.name,
      path: pageDef.path,
      finalUrl: result.finalUrl,
      httpStatus: result.httpStatus,
      width: result.dims.width,
      height: result.dims.height,
      size: result.size,
      status: 'OK',
    });
    console.log(`  [ok] ${fileName} status=${result.httpStatus} ${result.dims.width}x${result.dims.height} ${fmtBytes(result.size)} url=${result.finalUrl}`);
  } catch (err) {
    results.push({
      name: pageDef.name,
      breakpoint: viewport.name,
      path: pageDef.path,
      finalUrl: url,
      httpStatus: 'ERROR',
      width: 0,
      height: 0,
      size: 0,
      status: `FAILED: ${err.message}`,
    });
    console.log(`  [FAIL] ${fileName} — ${err.message}`);
  }
}

(async () => {
  if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];

  for (const pageDef of PAGES) {
    console.log(`\n=== ${pageDef.name} (${pageDef.path}) ===`);
    for (const viewport of VIEWPORTS) {
      await capturePage(browser, pageDef, viewport, results);
    }
  }

  await browser.close();

  // Print summary table
  console.log('\n\n=== SUMMARY TABLE ===');
  const header = ['name', 'breakpoint', 'httpStatus', 'width', 'height', 'size', 'finalUrl'];
  console.log(header.join(' | '));
  for (const r of results) {
    console.log([r.name, r.breakpoint, r.httpStatus, r.width, r.height, fmtBytes(r.size), r.finalUrl].join(' | '));
  }

  // Write JSON + CSV report for reference
  const reportDir = path.join(__dirname, '..', 'logs');
  if (!fs.existsSync(reportDir)) fs.mkdirSync(reportDir, { recursive: true });
  fs.writeFileSync(path.join(reportDir, 'capture_orig_report.json'), JSON.stringify(results, null, 2));

  const csvLines = [header.join(',')];
  for (const r of results) {
    csvLines.push([r.name, r.breakpoint, r.httpStatus, r.width, r.height, r.size, r.finalUrl].map(v => `"${v}"`).join(','));
  }
  fs.writeFileSync(path.join(reportDir, 'capture_orig_report.csv'), csvLines.join('\n'));

  // Flag suspicious / failed
  console.log('\n=== FLAGGED (failed or suspicious) ===');
  let anyFlagged = false;
  for (const r of results) {
    const sizeThreshold = r.breakpoint === 'desktop' ? 100 * 1024 : 40 * 1024;
    const isFail = r.status !== 'OK';
    const isSuspicious = r.status === 'OK' && (r.size < sizeThreshold || r.height < 400);
    const expectedUrl = BASE + (PAGES.find(p => p.name === r.name) || {}).path;
    const redirected = r.finalUrl && !r.finalUrl.startsWith(expectedUrl) && r.finalUrl !== expectedUrl && r.finalUrl !== expectedUrl + '/';
    if (isFail || isSuspicious || redirected) {
      anyFlagged = true;
      console.log(`- ${r.name}_${r.breakpoint}: status=${r.httpStatus} size=${fmtBytes(r.size)} h=${r.height} url=${r.finalUrl} ${isFail ? '[FAILED]' : ''} ${isSuspicious ? '[SUSPICIOUS SIZE/HEIGHT]' : ''} ${redirected ? '[REDIRECTED]' : ''}`);
    }
  }
  if (!anyFlagged) console.log('(none)');
})();
