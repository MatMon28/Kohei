// Playwright 9-theme canary matrix (all 27 theme×mode pairs + computed contrast & reduced motion) against `dist/`.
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

const serverStderr = [];
const server = spawn(
  process.execPath,
  [path.join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'],
  { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] },
);
server.stderr?.on('data', (chunk) => serverStderr.push(String(chunk)));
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
  throw new Error(`vite preview did not start.${serverStderr.length ? `\n${serverStderr.join('')}` : ''}`);
};

const THEME_META = [
  { theme: 'classic', themeLabel: 'Classic' },
  { theme: 'glass', themeLabel: 'Glass' },
  { theme: 'aurora', themeLabel: 'Aurora' },
  { theme: 'pop', themeLabel: 'Pop' },
  { theme: 'playful', themeLabel: 'Playful' },
  { theme: 'angular', themeLabel: 'Angular' },
  { theme: 'minimal', themeLabel: 'Minimal' },
  { theme: 'material', themeLabel: 'Material' },
  { theme: 'mono', themeLabel: 'Mono', monoHue: 'Cobalt' },
];
const MODE_META = [
  { mode: 'light', modeLabel: 'Light' },
  { mode: 'lite-dark', modeLabel: 'Lite Dark' },
  { mode: 'dark', modeLabel: 'Dark' },
];
const CANARIES = THEME_META.flatMap((t) => MODE_META.map((m) => ({ ...t, ...m })));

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
  const splash = page.locator('#kh-splash');
  if (await splash.isVisible().catch(() => false)) {
    await splash.tap().catch(() => splash.click().catch(() => {}));
    await splash.waitFor({ state: 'detached', timeout: 2000 }).catch(() => {});
  }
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
    await page.keyboard.press('Escape');
    await page.waitForFunction(
      ({ theme, mode }) =>
        document.documentElement.dataset.theme === theme &&
        document.documentElement.dataset.mode === mode &&
        !document.querySelector('[role="dialog"]'),
      canary,
    );

    const checkResult = await page.evaluate(({ theme, mode }) => {
      const parseRgba = (str) => {
        const m = String(str || '').match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/i);
        if (!m) return null;
        return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
      };
      const composite = (fg, bg) => [
        fg[0] * fg[3] + bg[0] * (1 - fg[3]),
        fg[1] * fg[3] + bg[1] * (1 - fg[3]),
        fg[2] * fg[3] + bg[2] * (1 - fg[3]),
        1,
      ];
      const relLum = ([r, g, b]) => {
        const ch = (v) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
      };
      const contrast = (fgStr, bgStr, canvasStr) => {
        const fg = parseRgba(fgStr);
        const bg = parseRgba(bgStr);
        const canvas = parseRgba(canvasStr) ?? [255, 255, 255, 1];
        if (!fg || !bg) return null;
        const flatBg = bg[3] < 1 ? composite(bg, canvas) : bg;
        const flatFg = fg[3] < 1 ? composite(fg, flatBg) : fg;
        const l1 = relLum(flatFg);
        const l2 = relLum(flatBg);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      };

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
      const cardContrast = cardCs ? contrast(cardCs.color, cardCs.backgroundColor, bodyBg) : null;
      const tileContrast = tileCs ? contrast(tileCs.color, tileCs.backgroundColor, bodyBg) : null;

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
        tileBorderColor: tileCs?.borderTopColor ?? '',
        inkColor: inkCs?.color ?? '',
        cardContrast,
        tileContrast,
        inlineBgCanvas,
        expectedTheme: theme,
        expectedMode: mode,
      };
    }, canary);

    const contrastOk =
      (checkResult.cardContrast === null || checkResult.cardContrast >= 4.5) &&
      (checkResult.tileContrast === null || checkResult.tileContrast >= 4.5);

    const baseOk =
      checkResult.themeAttr === canary.theme &&
      checkResult.modeAttr === canary.mode &&
      !modalOverflow &&
      !checkResult.overflow &&
      checkResult.tokensPresent &&
      checkResult.bodyOpaque &&
      contrastOk &&
      errors.length === errorsBefore;

    let styleOk = true;
    let styleDetail = contrastOk ? '' : `contrast card=${checkResult.cardContrast?.toFixed(2)} tile=${checkResult.tileContrast?.toFixed(2)}`;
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
    } else if (canary.theme === 'aurora') {
      styleOk = checkResult.navBackdrop !== '' && checkResult.navBackdrop !== 'none';
      if (!styleOk) styleDetail = `backdrop=${checkResult.navBackdrop}`;
    } else if (canary.theme === 'pop' || canary.theme === 'playful') {
      styleOk = checkResult.tileShadow !== '' && checkResult.tileShadow !== 'none' && checkResult.tileBorderWidth > 0;
      if (!styleOk) styleDetail = `shadow=${checkResult.tileShadow}, border=${checkResult.tileBorderWidth}`;
    } else if (canary.theme === 'material') {
      const borderTransparent =
        checkResult.tileBorderColor === 'rgba(0, 0, 0, 0)' ||
        checkResult.tileBorderColor === 'transparent' ||
        checkResult.tileBorderWidth === 0;
      styleOk =
        checkResult.tileShadow === 'none' &&
        borderTransparent &&
        Boolean(checkResult.tileBg && checkResult.cardBg && checkResult.tileBg !== checkResult.cardBg);
      if (!styleOk) {
        styleDetail = `shadow=${checkResult.tileShadow}, border=${checkResult.tileBorderWidth}/${checkResult.tileBorderColor}, tileBg=${checkResult.tileBg}, cardBg=${checkResult.cardBg}`;
      }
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
  await page.keyboard.press('Escape');
  const clearedInline = await page.evaluate(() => document.documentElement.style.getPropertyValue('--bg-canvas').trim() === '');
  record('mono -> classic clears inline --bg-canvas', clearedInline);

  // Verify prefers-reduced-motion disables motion transitions cleanly.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedMotionOk = await page.evaluate(() => {
    const el = document.querySelector('.kh-nav-indicator, .kh-tab, .kh-tile');
    if (!el) return true;
    const dur = getComputedStyle(el).transitionDuration;
    return dur === '0s' || dur === '0ms' || dur.split(',').every((d) => parseFloat(d) <= 0.01);
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  record('prefers-reduced-motion disables element transitions', reducedMotionOk);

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
