// Playwright 7-theme (+ Mono) canary matrix against the production build (`dist/`).
//   npm run build && npm run test:themes
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../', import.meta.url));
if (!existsSync(path.join(root, 'dist/index.html'))) {
  throw new Error('Run `npm run build` first.');
}

const PORT = 4319;
const URL_ = `http://localhost:${PORT}/?view=app`;

const server = spawn(
  process.execPath,
  [path.join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'],
  { cwd: root, stdio: 'ignore' },
);
const stop = () => { try { server.kill(); } catch { /* already gone */ } };
process.on('exit', stop);

const results = [];
const record = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

const waitForServer = async () => {
  for (let i = 0; i < 50; i += 1) {
    try {
      if ((await fetch(URL_)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('vite preview did not start.');
};

const CANARIES = [
  { theme: 'classic', themeLabel: 'Classic', mode: 'light', modeLabel: 'Light' },
  { theme: 'classic', themeLabel: 'Classic', mode: 'lite-dark', modeLabel: 'Lite Dark' },
  { theme: 'classic', themeLabel: 'Classic', mode: 'dark', modeLabel: 'Dark' },
  { theme: 'glass', themeLabel: 'Glass', mode: 'light', modeLabel: 'Light' },
  { theme: 'pop', themeLabel: 'Pop', mode: 'dark', modeLabel: 'Dark' },
  { theme: 'angular', themeLabel: 'Angular', mode: 'lite-dark', modeLabel: 'Lite Dark' },
  { theme: 'minimal', themeLabel: 'Minimal', mode: 'dark', modeLabel: 'Dark' },
  { theme: 'mono', themeLabel: 'Mono', mode: 'dark', modeLabel: 'Dark', monoHue: 'Cobalt' },
];

await waitForServer();
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  locale: 'en-GB',
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});

try {
  await page.goto(URL_);
  const englishBtn = page.getByRole('button', { name: 'English', exact: true });
  await englishBtn.waitFor({ timeout: 5000 }).catch(() => {});
  if (await englishBtn.isVisible().catch(() => false)) {
    await englishBtn.click();
  }
  await page.getByRole('button', { name: 'Start with sample data' }).click();
  await page.locator('.kh-dock').waitFor();

  const gotItBtn = page.getByRole('button', { name: 'Got it' });
  if (await gotItBtn.isVisible().catch(() => false)) {
    await gotItBtn.click();
  }

  // Expand the first apparatus tile so both .kh-tile and nested .kh-inner cards are mounted.
  const firstTileToggle = page.locator('.kh-tile button[aria-expanded]').first();
  if ((await firstTileToggle.getAttribute('aria-expanded')) === 'false') {
    await firstTileToggle.click();
  }

  for (const canary of CANARIES) {
    const errorsBefore = errors.length;

    await page.getByRole('button', { name: 'Settings' }).click();
    const themeToggle = page.getByRole('button', { name: 'Appearance' }).first();
    if ((await themeToggle.getAttribute('aria-expanded')) === 'false') {
      await themeToggle.click();
    }

    await page.getByRole('group', { name: 'Color mode' }).getByRole('button', { name: canary.modeLabel, exact: true }).click();
    await page.getByRole('group', { name: 'Style' }).getByRole('button', { name: canary.themeLabel, exact: false }).click();
    if (canary.monoHue) {
      await page.getByRole('group', { name: 'Mono hue' }).getByRole('button', { name: canary.monoHue, exact: true }).click();
    }

    const modalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForTimeout(100);

    const checkResult = await page.evaluate(({ theme, mode }) => {
      const rootEl = document.documentElement;
      const csRoot = getComputedStyle(rootEl);
      const bodyBg = getComputedStyle(document.body).backgroundColor;
      const tile = document.querySelector('.kh-tile');
      const card = document.querySelector('.kh-card');
      const navPill = document.querySelector('.kh-nav-pill');
      const toneInk = document.querySelector('.kh-tile [data-tone-ink]');
      const tileCs = tile ? getComputedStyle(tile) : null;
      const cardCs = card ? getComputedStyle(card) : null;
      const navCs = navPill ? getComputedStyle(navPill) : null;
      const inkCs = toneInk ? getComputedStyle(toneInk) : null;

      const bgCanvas = csRoot.getPropertyValue('--bg-canvas').trim();
      const bgCard = csRoot.getPropertyValue('--bg-card').trim();
      const textPrimary = csRoot.getPropertyValue('--text-primary').trim();
      const textMuted = csRoot.getPropertyValue('--text-muted').trim();

      const inlineBgCanvas = rootEl.style.getPropertyValue('--bg-canvas').trim();

      return {
        themeAttr: rootEl.dataset.theme,
        modeAttr: rootEl.dataset.mode,
        overflow: rootEl.scrollWidth > window.innerWidth,
        tokensPresent: Boolean(bgCanvas && bgCard && textPrimary && textMuted),
        bodyOpaque: Boolean(bodyBg && bodyBg !== 'rgba(0, 0, 0, 0)' && bodyBg !== 'transparent'),
        tileBg: tileCs?.backgroundColor ?? '',
        cardBg: cardCs?.backgroundColor ?? '',
        tileClipPath: tileCs?.clipPath ?? '',
        tileBgImage: tileCs?.backgroundImage ?? '',
        navBackdrop: navCs?.backdropFilter || navCs?.webkitBackdropFilter || '',
        tileShadow: tileCs?.boxShadow ?? '',
        tileBorderWidth: tileCs ? parseFloat(tileCs.borderTopWidth) || 0 : 0,
        inkColor: inkCs?.color ?? '',
        textMutedColor: textMuted,
        inlineBgCanvas,
        expectedTheme: theme,
        expectedMode: mode,
      };
    }, canary);

    const baseOk =
      checkResult.themeAttr === canary.theme &&
      checkResult.modeAttr === canary.mode &&
      !modalOverflow &&
      !checkResult.overflow &&
      checkResult.tokensPresent &&
      checkResult.bodyOpaque &&
      errors.length === errorsBefore;

    let styleOk = true;
    let styleDetail = '';
    if (canary.theme === 'minimal') {
      styleOk = Boolean(
        checkResult.tileBg &&
        checkResult.cardBg &&
        checkResult.tileBg === checkResult.cardBg &&
        checkResult.inkColor &&
        checkResult.inkColor !== checkResult.cardBg,
      );
      if (!styleOk) styleDetail = `tileBg=${checkResult.tileBg}, cardBg=${checkResult.cardBg}, ink=${checkResult.inkColor}`;
    } else if (canary.theme === 'angular') {
      styleOk = checkResult.tileClipPath.startsWith('polygon(');
      if (!styleOk) styleDetail = `clipPath=${checkResult.tileClipPath}`;
    } else if (canary.theme === 'glass') {
      styleOk = checkResult.tileBgImage.includes('linear-gradient') && checkResult.navBackdrop !== '' && checkResult.navBackdrop !== 'none';
      if (!styleOk) styleDetail = `bgImg=${checkResult.tileBgImage}, backdrop=${checkResult.navBackdrop}`;
    } else if (canary.theme === 'pop') {
      styleOk = checkResult.tileShadow !== '' && checkResult.tileShadow !== 'none' && checkResult.tileBorderWidth > 0;
      if (!styleOk) styleDetail = `shadow=${checkResult.tileShadow}, border=${checkResult.tileBorderWidth}`;
    } else if (canary.theme === 'mono') {
      styleOk = checkResult.inlineBgCanvas !== '';
      if (!styleOk) styleDetail = 'missing inline --bg-canvas on <html>';
    }

    record(`${canary.theme} · ${canary.mode}`, baseOk && styleOk, styleDetail);
  }

  // Verify switching back from Mono to Classic clears inline --bg-canvas.
  await page.getByRole('button', { name: 'Settings' }).click();
  const resetThemeToggle = page.getByRole('button', { name: 'Appearance' }).first();
  if ((await resetThemeToggle.getAttribute('aria-expanded')) === 'false') {
    await resetThemeToggle.click();
  }
  await page.getByRole('group', { name: 'Style' }).getByRole('button', { name: 'Classic', exact: false }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  const clearedInline = await page.evaluate(() => document.documentElement.style.getPropertyValue('--bg-canvas').trim() === '');
  record('mono -> classic clears inline --bg-canvas', clearedInline);

  record('zero console/page errors across all themes', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
  stop();
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} theme canary checks passed.`);
if (passed !== results.length) {
  process.exitCode = 1;
}
