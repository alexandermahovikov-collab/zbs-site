// Shared Playwright loader for the verification harness.
// Playwright is not a dependency of the site itself; it is resolved from the repo's node_modules if present,
// else from $PLAYWRIGHT_DIR (a folder whose node_modules holds playwright), else from /home/claude/tools.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';

const here = path.dirname(new URL(import.meta.url).pathname);
const candidates = [
  path.resolve(here, '../..'),
  process.env.PLAYWRIGHT_DIR,
  '/home/claude/tools',
].filter(Boolean);

let pw = null;
for (const dir of candidates) {
  try {
    const req = createRequire(path.join(dir, 'package.json'));
    pw = req('playwright');
    break;
  } catch { /* next */ }
}
if (!pw) throw new Error('playwright not found; npm i -D playwright, or set PLAYWRIGHT_DIR');
export const { chromium } = pw;

export function loadSharp() {
  for (const dir of candidates) {
    try { return createRequire(path.join(dir, 'package.json'))('sharp'); } catch { /* next */ }
  }
  throw new Error('sharp not found');
}

// Chrome with software WebGL (the effects need WebGL; the sandbox has no GPU).
export async function launch() {
  const exe = process.env.CHROME_PATH || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
  return chromium.launch({
    executablePath: exe,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist',
      '--hide-scrollbars', '--font-render-hinting=none'],
  });
}
