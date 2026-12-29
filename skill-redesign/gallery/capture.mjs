/**
 * Captures high-resolution Light & Dark mode Playwright screenshots of gallery/pilot.html
 * into skill-redesign/gallery/screenshots/:
 *   - v2-poc-light.png / v2-poc-dark.png (3 v2 stress-test skills, default A3 Bold Contour, Progression On)
 *   - v2-poc-light-flat.png (Progression Flat 100%)
 *   - v2-poc-preset-high-contrast.png / v2-poc-preset-classic.png (Visibility preset A/B comparison)
 *   - pilot-{light,dark}-full.png (optional --all flag for all 10 skills)
 *
 * Usage:
 *   node skill-redesign/gallery/capture.mjs
 *   node skill-redesign/gallery/capture.mjs --all
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createGalleryServer } from './serve.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, 'screenshots');
fs.mkdirSync(outDir, { recursive: true });

const includeAll = process.argv.includes('--all');
const server = createGalleryServer();
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/skill-redesign/gallery/pilot.html`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1320, height: 1100 }, deviceScaleFactor: 1.75 });

const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));

async function snap(query, filename) {
  await page.goto(`${baseUrl}?${query}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__PILOT_READY__ === true, { timeout: 15000 });
  await page.waitForTimeout(250);
  const fullHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: 1320, height: Math.max(800, fullHeight) });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(outDir, filename) });
  console.log(`CAPTURED  ${filename} (${1320}x${fullHeight})`);
}

try {
  await snap('poc=1&mode=light&preset=classic-crisp', 'v2-poc-light.png');
  await snap('poc=1&mode=dark&preset=classic-crisp', 'v2-poc-dark.png');
  await snap('poc=1&mode=light&preset=classic-crisp&progression=on', 'v2-poc-light-prog.png');
  await snap('poc=1&mode=light&preset=bold-contour', 'v2-poc-preset-bold.png');
  await snap('poc=1&mode=light&preset=v2-classic', 'v2-poc-preset-classic.png');

  if (includeAll) {
    await snap('mode=light&preset=classic-crisp', 'pilot-light-full.png');
    await snap('mode=dark&preset=classic-crisp', 'pilot-dark-full.png');
  }
} finally {
  await browser.close();
  server.close();
}

if (pageErrors.length > 0) {
  console.error('Page errors:', pageErrors);
  process.exit(1);
}
console.log(`Screenshots saved under ${path.relative(process.cwd(), outDir)}`);
