// Browser smoke test of the production build (docs/verification.md).
//   npm run build && npm run test:browser   (requires `npx playwright install chromium` once per machine)
// Covers: first-launch setup, dock defaults, search-first quick-create, immediate-save logging, grouping,
// IndexedDB persistence across a reload, EN -> IT short codes, and the offline shell (service worker).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../', import.meta.url));
if (!existsSync(path.join(root, 'dist/index.html'))) throw new Error('Run `npm run build` first.');
const PORT = 4318;
const URL_ = `http://localhost:${PORT}/`;

const serverStderr = [];
const server = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] });
server.stderr?.on('data', (chunk) => serverStderr.push(String(chunk)));
const stop = () => { try { server.kill(); } catch { /* already gone */ } };
process.on('exit', stop);

const checks = [];
const check = (name, ok) => { checks.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
const waitForServer = async () => {
  for (let i = 0; i < 50; i += 1) {
    try { if ((await fetch(URL_)).ok) return; } catch { /* not up yet */ }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`vite preview did not start.${serverStderr.length ? `\n${serverStderr.join('')}` : ''}`);
};

await waitForServer();
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'en-GB' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });

const skipSplash = async (p) => {
  const splash = p.locator('#kh-splash');
  if (await splash.isVisible().catch(() => false)) {
    await splash.tap().catch(() => splash.click().catch(() => {}));
    await splash.waitFor({ state: 'detached', timeout: 2000 }).catch(() => {});
  }
};

try {
  await page.goto(URL_);
  // 0a. Intro splash plays until finished, and tapping it interrupts immediately to enter the app.
  await page.waitForTimeout(300);
  const splashVisibleOnBoot = await page.locator('#kh-splash').isVisible().catch(() => false);
  await skipSplash(page);
  const splashDismissedOnTap = (await page.locator('#kh-splash').count()) === 0;
  check('intro splash plays on load and interrupts on tap', splashVisibleOnBoot && splashDismissedOnTap);
  // 0. First-time browser visit: interactive feature overview + PWA install modal before Onboarding.
  await page.getByRole('heading', { name: 'Training diary for gymnasts & coaches.' }).waitFor();
  await page.getByRole('button', { name: 'Install Kohei' }).first().click();
  await page.getByRole('heading', { name: 'Add Kohei to your phone' }).waitFor();
  await page.getByRole('tab', { name: 'iPhone & iPad' }).click();
  const iosStepVisible = await page.getByText('Open this page in Safari').isVisible();
  await page.getByRole('tab', { name: 'Android' }).click();
  const androidStepVisible = await page.getByText('Open the ⋮ menu').isVisible();
  check('first-time PWA install screen shows device instructions', iosStepVisible && androidStepVisible);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Continue to Kohei' }).click();

  // 1. First launch: one-screen setup.
  await page.getByLabel('Athlete name').fill('Smoke');
  check('onboarding shows the four setup fields', await page.getByRole('group', { name: 'Language' }).isVisible() &&
    await page.getByRole('group', { name: 'Discipline' }).isVisible() && await page.getByRole('group', { name: 'Category' }).isVisible());
  await page.getByRole('button', { name: 'Start training' }).click();

  // 2. Shell: six tabs, active tab shows label without horizontal overflow, first-visit tip dismissible, MAG default dock = six apparatus buttons.
  await page.locator('.kh-dock').waitFor();
  check('six tabs in nav pill', await page.locator('.kh-tab').count() === 6);
  check('active tab shows label inside viewport', await page.evaluate(() => {
    const pill = document.querySelector('.kh-nav-pill');
    const active = document.querySelector('.kh-tab[aria-current="page"]');
    return Boolean(pill && active && active.textContent?.trim() && pill.getBoundingClientRect().right <= window.innerWidth);
  }));
  const gotItBtn = page.getByRole('button', { name: 'Got it' });
  const tipDismissible = await gotItBtn.isVisible().catch(() => false);
  if (tipDismissible) await gotItBtn.click();
  check('first-visit tip appears and dismisses', tipDismissible && !(await gotItBtn.isVisible().catch(() => false)));
  check('MAG dock has six apparatus buttons', await page.locator('.kh-dock-btn').count() === 6);
  check('apparatus rows show full event names', (await page.locator('.kh-tile').first().innerText()).startsWith('Floor'));

  // 3. Search-first quick-create, then immediate-save logging.
  await page.locator('.kh-dock-btn').first().click();
  await page.getByPlaceholder('Search or create a routine…').fill('Smoke routine');
  await page.getByRole('button', { name: 'Create “Smoke routine”' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: 'Nailed', exact: true }).click();
  await page.getByRole('button', { name: 'Missed', exact: true }).click();
  check('each tap saves an attempt in the live strip', await page.getByRole('group', { name: 'Attempts today' }).getByRole('button').count() === 2);
  check('the newest attempt is auto-selected', await page.getByText('Attempt #2').isVisible());
  await page.keyboard.press('Escape');
  check('compressed row counts nailed / total', (await page.locator('.kh-tile').first().innerText()).includes('1/2'));

  // 4. Persistence: IndexedDB survives a reload.
  await page.waitForTimeout(300);
  await page.reload();
  await skipSplash(page);
  await page.locator('.kh-dock').waitFor();
  check('diary persists across a reload (IndexedDB)', (await page.locator('.kh-tile').first().innerText()).includes('1/2'));

  // 4b. Training Mode: enter via 2-hole grip icon, open Timer/Counter/Challenge, log attempt while interactive, exit.
  await page.getByRole('button', { name: 'Enter training mode' }).click();
  await page.locator('[data-focus-header]').waitFor();
  const navHiddenInFocus = !(await page.locator('.kh-nav-pill').isVisible().catch(() => false));
  const allHiddenInitially = (await page.locator('[data-focus-widget]').count()) === 0;
  await page.getByRole('button', { name: 'Timer', exact: true }).click();
  await page.getByRole('button', { name: 'Counter', exact: true }).click();
  await page.getByRole('button', { name: 'Challenge', exact: true }).click();
  await page.getByRole('button', { name: 'Half screen' }).click();
  const threeToolsOpen = (await page.locator('[data-focus-widget]').count()) === 3;
  await page.getByRole('button', { name: 'Challenge', exact: true }).click(); // keep Timer + Counter open
  // Open LogAttemptModal via persistent dock while tools remain open & interactive
  await page.locator('.kh-dock-btn').first().click();
  await page.locator('[data-focus-coexist="true"]').waitFor();
  await page.getByRole('button', { name: /Add 1/ }).click();
  const counterUpdatedWhileLogging = await page.getByRole('button', { name: /Add 1 \(1\)/ }).isVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Exit training mode' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Exit training mode', exact: true }).click();
  await page.locator('.kh-nav-pill').waitFor();
  check('Training Mode shell, tools, non-blocking attempt logging, and exit confirmation', navHiddenInFocus && allHiddenInitially && threeToolsOpen && counterUpdatedWhileLogging);

  // 5. Training Mode settings (widgets visible on web, Android blocking hidden) + Localisation & Lite Dark mode persistence.
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Training Mode', exact: true }).click();
  const widgetTimerSwitch = page.getByRole('switch', { name: 'Timer / Stopwatch / Tabata' });
  const widgetTogglesVisible = await widgetTimerSwitch.isVisible();
  const androidTogglesHidden = !(await page.getByRole('switch', { name: 'Pin app on screen' }).isVisible().catch(() => false));
  await widgetTimerSwitch.click(); // disable Timer widget
  await page.getByRole('button', { name: 'Appearance' }).first().click();
  await page.getByRole('button', { name: 'Lite Dark' }).click();
  await page.getByRole('button', { name: 'Language' }).click();
  await page.getByRole('button', { name: 'Italiano' }).click();
  await page.keyboard.press('Escape');
  const first = await page.locator('.kh-tile').first().innerText();
  check('Training Mode shows widget toggles and hides Android blocking on web', widgetTogglesVisible && androidTogglesHidden);
  check('Italian event names (Corpo Libero) and labels (Es / El)', first.startsWith('Corpo Libero') && first.includes('Es') && first.includes('El'));
  check('Lite Dark mode applied', await page.evaluate(() => document.documentElement.dataset.mode === 'lite-dark'));
  await page.getByRole('button', { name: 'Attiva modalità allenamento' }).click();
  await page.locator('[data-focus-header]').waitFor();
  const disabledTimerHiddenInHeader = !(await page.getByRole('button', { name: 'Timer', exact: true }).isVisible().catch(() => false));
  await page.getByRole('button', { name: 'Esci da modalità allenamento' }).click();
  await page.getByRole('button', { name: 'Esci', exact: true }).click();
  await page.locator('.kh-nav-pill').waitFor();
  check('disabled Training Mode widget stays hidden in Header', disabledTimerHiddenInHeader);

  // 6. CoP natural-language search, unselected default filters & RoutineBuilder.
  await page.locator('.kh-tab[data-tab-id="routines"]').click();
  const attrezziBtn = page.getByRole('main').getByRole('button', { name: 'Attrezzi' });
  await attrezziBtn.waitFor();
  check('Routines switcher shows Attrezzi | Storico', await attrezziBtn.isVisible());
  await page.locator('[data-dock-action="new-routine"]').click();
  await page.getByLabel('Nome esercizio').fill('CoP Smoke');
  await page.getByRole('button', { name: 'Scegli gli elementi' }).click();
  check('ElementSelector group filters start unselected', await page.getByRole('group', { name: 'Gruppo' }).locator('button[aria-pressed="true"]').count() === 0);
  await page.getByRole('searchbox', { name: 'Cerca elementi…' }).fill('salto avanti 3/2');
  await page.getByRole('button', { name: 'Aggiungi elemento' }).first().click();
  await page.getByRole('button', { name: 'Fatto' }).click();
  check('CoP skill added to RoutineBuilder', (await page.locator('ol li').count()) >= 1);
  // Unsaved-changes guard must trigger on dirty Escape -> cancel -> save -> visible in RoutinesView.
  await page.keyboard.press('Escape');
  const discardBtn = page.getByRole('button', { name: 'Scarta' });
  const unsavedGuardShown = await discardBtn.waitFor({ state: 'visible', timeout: 2000 }).then(() => true).catch(() => false);
  if (unsavedGuardShown) {
    await page.getByRole('button', { name: 'Annulla' }).click();
    await page.getByRole('button', { name: 'Salva' }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
  }
  const savedRoutineVisible = await page.getByText('CoP Smoke').first().waitFor({ state: 'visible', timeout: 3000 }).then(() => true).catch(() => false);
  check('dirty RoutineBuilder triggers unsaved guard and saves CoP routine', unsavedGuardShown && savedRoutineVisible);

  // 7. Plan tab smoke check.
  await page.locator('.kh-tab[data-tab-id="plan"]').click();
  await page.getByRole('button', { name: 'Settimanale' }).waitFor();
  check('Plan tab shows I miei piani and hides Save week when empty',
    await page.getByRole('button', { name: 'I miei piani' }).isVisible() &&
    !(await page.getByRole('button', { name: 'Salva settimana come piano' }).isVisible().catch(() => false)));
  check('Plan tab renders day-by-day and weekly views', await page.getByRole('button', { name: 'Giorno per giorno' }).isVisible());
  await page.getByRole('button', { name: 'Settimanale' }).click();
  check('Plan weekly view shows Planned sessions card', await page.getByText('Sessioni pianificate').isVisible());

  // 8. Offline shell + persisted data + offline lazy-tab chunks.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(800);
  await context.setOffline(true);
  await page.reload();
  await skipSplash(page);
  const offlineShellOk = await page.locator('.kh-nav-pill').waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
  let offlineTabsOk = offlineShellOk;
  if (offlineShellOk) {
    for (const tabId of ['training', 'routines', 'plan', 'prep', 'competition', 'stats']) {
      await page.locator(`.kh-tab[data-tab-id="${tabId}"]`).click();
      await page.waitForTimeout(80);
    }
    await page.locator('.kh-tab[data-tab-id="training"]').click();
    offlineTabsOk = await page.locator('.kh-tile').first().innerText().then((t) => t.includes('1/2')).catch(() => false);
  }
  check('app shell, persisted diary, and all lazy tabs work offline', offlineShellOk && offlineTabsOk);
  await context.setOffline(false);
  await context.close();

  // 9. Coach Mode + Music pass in a fresh context.
  const coachContext = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'en-GB' });
  const coachPage = await coachContext.newPage();
  coachPage.on('pageerror', (error) => errors.push(String(error)));
  coachPage.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });

  const dismissSpotlightTour = async (label) => {
    const dialog = coachPage.getByRole('dialog');
    const opened = await dialog.waitFor({ state: 'visible', timeout: 2000 }).then(() => true).catch(() => false);
    if (opened) {
      await dialog.getByRole('button', { name: 'Skip' }).click();
      await dialog.waitFor({ state: 'hidden', timeout: 2000 }).catch(() => {});
    }
    check(`${label} spotlight tour opens and dismisses via Skip`, opened && !(await dialog.isVisible().catch(() => false)));
  };

  await coachPage.goto(URL_);
  await skipSplash(coachPage);
  await coachPage.getByRole('button', { name: 'Continue to Kohei' }).click();
  await coachPage.getByRole('button', { name: 'Coach', exact: true }).click();
  await coachPage.getByLabel('Coach name').fill('Coach Smoke');
  await coachPage.getByRole('button', { name: 'Start with coach sample data' }).click();
  await coachPage.locator('.kh-nav-pill').waitFor();

  await dismissSpotlightTour('Coach Training');
  check('Coach tabs render in nav pill without horizontal overflow', await coachPage.evaluate(() => {
    const pill = document.querySelector('.kh-nav-pill');
    const tabs = document.querySelectorAll('.kh-tab');
    return Boolean(pill && tabs.length === 7 && pill.getBoundingClientRect().right <= window.innerWidth && pill.scrollWidth <= pill.clientWidth + 2);
  }));

  // Expand Attendance, cycle first athlete Present -> Absent, reload, and verify persistence.
  const attendanceTile = coachPage.locator('#coach-tile-attendance');
  await attendanceTile.waitFor();
  const firstPresentBtn = attendanceTile.locator('button.kh-tag', { hasText: /^Present$/ }).first();
  if (!(await firstPresentBtn.isVisible().catch(() => false))) {
    await attendanceTile.locator('button').first().click();
  }
  await firstPresentBtn.click();
  const cycledToAbsent = await attendanceTile.locator('.kh-tag', { hasText: /^Absent$/ }).first().isVisible();
  await coachPage.waitForTimeout(300);
  await coachPage.reload();
  await skipSplash(coachPage);
  await coachPage.locator('.kh-nav-pill').waitFor();
  await coachPage.locator('#coach-tile-attendance').waitFor();
  const absentAfterReload = await coachPage
    .locator('#coach-tile-attendance .kh-tag', { hasText: /^Absent$/ })
    .first()
    .waitFor({ state: 'visible', timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  check('Coach attendance Present -> Absent persists across reload', cycledToAbsent && absentAfterReload);

  // Schedule tab: dismiss Spotlight Tour, add a rotation block, reload, and verify persistence.
  await coachPage.locator('.kh-tab[data-tab-id="schedule"]').click();
  await dismissSpotlightTour('Coach Schedule');
  const scheduleGrid = coachPage.locator('[data-tour-id="coach-schedule-grid"]');
  await scheduleGrid.waitFor();
  const blocksBefore = await scheduleGrid.locator('button[data-tone]').count();
  await scheduleGrid.getByRole('button', { name: 'Add rotation' }).first().click();
  const blockDialog = coachPage.getByRole('dialog');
  await blockDialog.waitFor();
  await blockDialog.locator('.kh-tile').first().click();
  await blockDialog.getByRole('button', { name: 'Save' }).click();
  await blockDialog.waitFor({ state: 'hidden' });
  const blocksAfterSave = await scheduleGrid.locator('button[data-tone]').count();
  await coachPage.waitForTimeout(300);
  await coachPage.reload();
  await skipSplash(coachPage);
  await coachPage.locator('.kh-nav-pill').waitFor();
  await coachPage.locator('.kh-tab[data-tab-id="schedule"]').click();
  await scheduleGrid.waitFor();
  const blocksAfterReload = await scheduleGrid.locator('button[data-tone]').count();
  check('Coach schedule rotation block persists across reload', blocksAfterSave > blocksBefore && blocksAfterReload === blocksAfterSave);

  // Music tab: dismiss Spotlight Tour, verify search input & collapsible Filters toggle.
  await coachPage.locator('.kh-tab[data-tab-id="music"]').click();
  await dismissSpotlightTour('Coach Music');
  const musicSearchVisible = await coachPage.getByRole('searchbox').isVisible();
  const filtersBtn = coachPage.getByRole('button', { name: 'Filters' });
  const filtersVisible = await filtersBtn.isVisible();
  await filtersBtn.click();
  const filtersExpanded = await coachPage.getByRole('button', { name: 'Show archived' }).isVisible();
  check('Coach Music search input and collapsible Filters work cleanly', musicSearchVisible && filtersVisible && filtersExpanded);

  await coachContext.close();

  check('no console or page errors', errors.length === 0);
  if (errors.length) console.log(errors.join('\n'));
} finally {
  await browser.close();
  stop();
}

const failed = checks.filter((entry) => !entry.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed.`);
process.exit(failed.length ? 1 : 0);
