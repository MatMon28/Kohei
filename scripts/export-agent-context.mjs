import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'exports', 'agent-context');
const MAX_BYTES = 250_000; // Strictly <= 250 KB (decimal & binary)

/**
 * Curated groups of files useful for deeply understanding Kohei's code and docs.
 * When adding a new code or doc file to the repo, add it to the appropriate group
 * (or to EXCLUDED_FILES / EXCLUDED_PREFIXES if it is raw data or generated noise).
 */
export const EXPORT_GROUPS = [
  {
    name: '01-app-shell-and-config',
    title: 'App Shell, Entry Points & Configuration',
    description: 'Root router (AGENTS.md), build/tooling configs, HTML shell, App.tsx, main.tsx, and PWA/Capacitor setup.',
    files: [
      'AGENTS.md',
      'android/AGENTS.md',
      'package.json',
      'tsconfig.json',
      'tsconfig.app.json',
      'tsconfig.node.json',
      'vite.config.ts',
      'capacitor.config.json',
      'eslint.config.js',
      'index.html',
      'src/main.tsx',
      'src/App.tsx',
      'src/index.css',
      'public/manifest.webmanifest',
      'public/offline-worker.js',
      'public/_headers',
      'android/app/src/main/java/app/kohei/diary/MainActivity.java',
      'android/app/src/main/java/app/kohei/diary/FocusModePlugin.java',
      'android/app/src/main/java/app/kohei/diary/ExportPlugin.java',
      'android/app/src/main/java/app/kohei/diary/ExportStore.java',
      'android/app/src/main/java/app/kohei/diary/MusicImportPlugin.java',
      'android/app/src/main/java/app/kohei/diary/MusicPlaybackService.java',
      'android/app/src/main/java/app/kohei/diary/MusicPlayerPlugin.java',
    ],
  },
  {
    name: '02-types-context-and-storage',
    title: 'Types, State Context & IndexedDB Storage',
    description: 'TypeScript domain types, AppContext, state actions/storage, IndexedDB wrapper, migrations, and bootCache.',
    files: [
      'src/types/index.ts',
      'src/types/coach.ts',
      'src/context/AppContext.tsx',
      'src/context/CoachMusicContext.tsx',
      'src/context/CoachWidgetsContext.tsx',
      'src/context/FocusContext.tsx',
      'src/context/actions.ts',
      'src/context/actions/shared.ts',
      'src/context/actions/training.ts',
      'src/context/actions/routines.ts',
      'src/context/actions/planning.ts',
      'src/context/actions/prep.ts',
      'src/context/actions/deleteData.ts',
      'src/context/actions/coach.ts',
      'src/context/actions/music.ts',
      'src/context/coachUndoActions.ts',
      'src/context/appStorage.ts',
      'src/context/coachUndoActions.ts',
      'src/storage/bootCache.ts',
      'src/storage/emergencyBackup.ts',
      'src/storage/storeRegistry.ts',
      'src/storage/audioStore.ts',
      'src/storage/focusSession.ts',
      'src/storage/idb.ts',
      'src/storage/migrations.ts',
      'src/storage/repository.ts',
      'src/storage/uiState.ts',
    ],
  },
  {
    name: '03-styles-and-themes',
    title: 'CSS Tokens, Motion, Chrome, Cards & Theme Registry',
    description: 'Semantic CSS tokens, font imports, motion, chrome/card styling, and src/utils/themes.ts.',
    files: [
      'src/styles/AGENTS.md',
      'src/styles/fonts.css',
      'src/styles/theme-tokens.css',
      'src/styles/motion.css',
      'src/styles/chrome.css',
      'src/styles/cards.css',
      'src/styles/theme-angular.css',
      'src/styles/theme-aurora.css',
      'src/styles/theme-glass.css',
      'src/styles/theme-material.css',
      'src/styles/theme-minimal-mono.css',
      'src/styles/theme-playful.css',
      'src/styles/theme-pop.css',
      'src/styles/themed-cards.css',
      'src/styles/themed-glass.css',
      'src/styles/themed-material.css',
      'src/styles/themed-overrides.css',
      'src/styles/themed-tones.css',
      'src/utils/themes.ts',
    ],
  },
  {
    name: '04-i18n',
    title: 'English & Italian Translations',
    description: 'Complete EN/IT string catalogue and translation helper.',
    files: [
      'src/i18n/translations.ts',
      'src/i18n/en.ts',
      'src/i18n/it.ts',
      'src/i18n/en/core.ts',
      'src/i18n/en/gymnast.ts',
      'src/i18n/en/planPrepFocus.ts',
      'src/i18n/en/settingsData.ts',
      'src/i18n/en/coach.ts',
      'src/i18n/en/music.ts',
      'src/i18n/it/core.ts',
      'src/i18n/it/gymnast.ts',
      'src/i18n/it/planPrepFocus.ts',
      'src/i18n/it/settingsData.ts',
      'src/i18n/it/coach.ts',
      'src/i18n/it/music.ts',
    ],
  },
  {
    name: '05-utils-data-and-engine',
    title: 'Utilities, Apparatus Data & D-score Engine',
    description: 'Apparatus metadata, D-score engine, attempts, stats, search, dates, IDs, page position, and Android helpers.',
    files: [
      'src/data/apparatus.ts',
      'src/data/coachDefaults.ts',
      'src/data/coachTourPreview.ts',
      'src/data/copCatalog.ts',
      'src/data/prepCategories.ts',
      'src/engine/dscore/index.ts',
      'src/engine/dscore/connections.ts',
      'src/engine/dscore/constants.ts',
      'src/engine/dscore/elementGroups.ts',
      'src/engine/dscore/selection.ts',
      'src/engine/dscore/vault.ts',
      'src/utils/android.ts',
      'src/utils/attempts.ts',
      'src/utils/backup.ts',
      'src/utils/cn.ts',
      'src/utils/coachHours.ts',
      'src/utils/coachSchedule.ts',
      'src/utils/coachStats.ts',
      'src/utils/dates.ts',
      'src/utils/excelExport.ts',
      'src/utils/fileExport.ts',
      'src/utils/focusAudio.ts',
      'src/utils/focusChallenge.ts',
      'src/utils/focusNative.ts',
      'src/utils/focusTimerRunner.ts',
      'src/utils/focusTimers.ts',
      'src/utils/focusWakeLock.ts',
      'src/utils/ids.ts',
      'src/utils/mediaPath.ts',
      'src/utils/musicBundle.ts',
      'src/utils/musicImportLogic.ts',
      'src/utils/musicPlayer.ts',
      'src/utils/musicQueue.ts',
      'src/utils/pagePosition.ts',
      'src/utils/planning.ts',
      'src/utils/prep.ts',
      'src/utils/pwaInstall.ts',
      'src/utils/scrollToTile.ts',
      'src/utils/search.ts',
      'src/utils/spring.ts',
      'src/utils/stats.ts',
      'src/utils/undoRemoval.ts',
      'src/utils/useHideOnScroll.ts',
      'src/utils/usePointerReorder.ts',
      'src/utils/useUnsavedGuard.ts',
      'src/utils/mediaPath.ts',
      'src/utils/zipStore.ts',
    ],
  },
  {
    name: '06-components-common',
    title: 'Shared UI Components',
    description: 'Header, ActionDock, PageSwiper, Modal, Tile, Controls, SearchPicker, ApparatusIcon, ShorthandSymbol, and Brand.',
    files: [
      'src/components/common/ActionDock.tsx',
      'src/components/common/ApparatusIcon.tsx',
      'src/components/common/AttemptParts.tsx',
      'src/components/common/Brand.tsx',
      'src/components/common/Collapse.tsx',
      'src/components/common/ColorSwatchPicker.tsx',
      'src/components/common/Controls.tsx',
      'src/components/common/dialogExit.ts',
      'src/components/common/ErrorBoundary.tsx',
      'src/components/common/GymnasticsGripIcon.tsx',
      'src/components/common/Header.tsx',
      'src/components/common/ImageLightbox.tsx',
      'src/components/common/Modal.tsx',
      'src/components/common/MonthCalendarModal.tsx',
      'src/components/common/PageFirstVisitTip.tsx',
      'src/components/common/PageSwiper.tsx',
      'src/components/common/PrepIcon.tsx',
      'src/components/common/ReturnToTodayButton.tsx',
      'src/components/common/SearchPicker.tsx',
      'src/components/common/SelectorActionBar.tsx',
      'src/components/common/ShorthandSymbol.tsx',
      'src/components/common/SkillIllustration.tsx',
      'src/components/common/SkillRowCompact.tsx',
      'src/components/common/Tile.tsx',
      'src/components/common/TimeKeypadModal.tsx',
      'src/components/common/targetItems.tsx',
      'src/components/common/UndoRemovalNotice.tsx',
    ],
  },
  {
    name: '07-components-pages',
    title: 'Pages & Onboarding',
    description: 'Training, Skills, Routines, Conditioning, Competition, Stats views and Onboarding.',
    files: [
      'src/components/onboarding/Onboarding.tsx',
      'src/components/onboarding/PwaInstallScreen.tsx',
      'src/components/training/TrainingView.tsx',
      'src/components/training/ApparatusDayTile.tsx',
      'src/components/training/PrepCategoryDayTile.tsx',
      'src/components/training/TrainingPlanSummaryCard.tsx',
      'src/components/training/TaskCheckBox.tsx',
      'src/components/training/DayNavigator.tsx',
      'src/components/training/DailyLogEditor.tsx',
      'src/components/routines/RoutinesView.tsx',
      'src/components/competition/CompetitionView.tsx',
      'src/components/plan/PlanView.tsx',
      'src/components/plan/PlanDayEditor.tsx',
      'src/components/prep/PrepView.tsx',
      'src/components/prep/PrepCategoryForm.tsx',
      'src/components/prep/PrepCompactPickers.tsx',
      'src/components/prep/PrepFullscreenSheet.tsx',
      'src/components/prep/PrepLogCard.tsx',
      'src/components/prep/PrepSetRunner.tsx',
      'src/components/focus/FocusWorkspace.tsx',
      'src/components/focus/FocusTimerWidget.tsx',
      'src/components/focus/FocusCounterWidget.tsx',
      'src/components/focus/FocusChallengeWidget.tsx',
      'src/components/focus/FocusWidgetHeader.tsx',
      'src/components/focus/FocusNumericKeypad.tsx',
      'src/components/coach/AGENTS.md',
      'src/components/coach/CoachTrainingView.tsx',
      'src/components/coach/CoachScheduleView.tsx',
      'src/components/coach/CoachScheduleGrid.tsx',
      'src/components/coach/CoachPlanView.tsx',
      'src/components/coach/CoachGroupsView.tsx',
      'src/components/coach/CoachPlacesManager.tsx',
      'src/components/coach/CoachMusicStrip.tsx',
      'src/components/coach/CoachMusicView.tsx',
      'src/components/coach/CoachSpotlightTour.tsx',
      'src/components/coach/CoachStatsView.tsx',
      'src/components/coach/widgets/CoachWidgetsPane.tsx',
      'src/components/coach/widgets/CoachTimerCard.tsx',
      'src/components/coach/widgets/CoachCounterCard.tsx',
      'src/components/coach/widgets/CoachChallengeCard.tsx',
      'src/components/stats/StatsView.tsx',
      'src/components/stats/StatCard.tsx',
      'src/components/stats/charts.tsx',
    ],
  },
  {
    name: '08-components-modals',
    title: 'Modals & Forms',
    description: 'ModalHost and all modal dialogs for logging, editing, routines, meets, profile, and settings.',
    files: [
      'src/components/modals/ModalHost.tsx',
      'src/components/modals/AddSkillPickerModal.tsx',
      'src/components/modals/CopBrowserModal.tsx',
      'src/components/modals/ElementSelectorModal.tsx',
      'src/components/modals/LogAttemptModal.tsx',
      'src/components/modals/AttemptEditModal.tsx',
      'src/components/modals/SkillDetailModal.tsx',
      'src/components/modals/SkillFormModal.tsx',
      'src/components/modals/RoutineBuilderModal.tsx',
      'src/components/modals/MeetModal.tsx',
      'src/components/modals/ApplyPlanModal.tsx',
      'src/components/modals/CopyFromPastModal.tsx',
      'src/components/modals/PlanTemplatesModal.tsx',
      'src/components/modals/SaveWeekAsPlanModal.tsx',
      'src/components/modals/PrepCategoryModal.tsx',
      'src/components/modals/PrepLogModal.tsx',
      'src/components/modals/PrepPlanModal.tsx',
      'src/components/modals/NumericKeypadModal.tsx',
      'src/components/modals/ProfileModal.tsx',
      'src/components/modals/BackupReminderBanner.tsx',
      'src/components/modals/DeleteDataModal.tsx',
      'src/components/modals/ExcelExportModal.tsx',
      'src/components/modals/RestorePreviewModal.tsx',
      'src/components/modals/SaveOrShareModal.tsx',
      'src/components/modals/SettingsModal.tsx',
      'src/components/modals/AddSongToFolderModal.tsx',
      'src/components/modals/CopyMusicModal.tsx',
      'src/components/modals/MusicBundleModal.tsx',
      'src/components/modals/MusicImportModal.tsx',
      'src/components/modals/NewFolderModal.tsx',
      'src/components/modals/TrimSilenceModal.tsx',
      'src/components/modals/settings/SettingsParts.tsx',
      'src/components/modals/settings/SettingsPrepSection.tsx',
      'src/components/modals/settings/SettingsAppearanceSection.tsx',
      'src/components/modals/settings/SettingsPagesSection.tsx',
      'src/components/modals/settings/SettingsScheduleSection.tsx',
      'src/components/modals/settings/SettingsTrainingSection.tsx',
      'src/components/modals/settings/SettingsDataSection.tsx',
      'src/components/coach/modals/AthleteProfileModal.tsx',
      'src/components/coach/modals/CoachBlockModal.tsx',
      'src/components/coach/modals/CoachCopyWeekModal.tsx',
      'src/components/coach/modals/CoachGroupModal.tsx',
      'src/components/coach/modals/CoachHoursModal.tsx',
      'src/components/coach/modals/CoachInjuryModal.tsx',
      'src/components/coach/modals/CoachPersonModal.tsx',
      'src/components/coach/modals/CoachPlanTemplatesModal.tsx',
    ],
  },
  {
    name: '09-scripts-and-tests',
    title: 'Build, Verification & Test Scripts',
    description: 'Android prepare script, Playwright smoke test, Vitest setup and invariant/theme tests.',
    files: [
      'scripts/prepare-android.mjs',
      'scripts/smoke.mjs',
      'scripts/theme-canary.mjs',
      'tests/setup.ts',
      'tests/deadCode.test.ts',
      'tests/invariants.test.ts',
      'tests/themes.test.ts',
    ],
  },
  {
    name: '10-docs-architecture-and-guides',
    title: 'Technical Documentation & Guides',
    description: 'Core documentation index, architecture, data model, themes, storage, verification, and Android APK guides.',
    files: [
      'docs/README.md',
      'docs/architecture.md',
      'docs/coach-mode.md',
      'docs/data-model.md',
      'docs/features.md',
      'docs/themes.md',
      'docs/i18n.md',
      'docs/navigation-gestures.md',
      'docs/storage-and-privacy.md',
      'docs/setup-build.md',
      'docs/pwa.md',
      'docs/android-apk.md',
      'docs/verification.md',
      'docs/known-gaps.md',
      'docs/roadmap.md',
      'docs/changes-patch.md',
      'docs/cop-v2-spec.md',
      'docs/styles-guide.md',
    ],
  },
  {
    name: '11-docs-file-maps',
    title: 'Documentation File Maps',
    description: 'Area-by-area file maps under docs/file-map/.',
    files: [
      'docs/file-map/README.md',
      'docs/file-map/app-shell.md',
      'docs/file-map/components-common.md',
      'docs/file-map/components-pages.md',
      'docs/file-map/components-modals.md',
      'docs/file-map/utils-data.md',
      'docs/file-map/scripts-public.md',
      'docs/file-map/android-native.md',
    ],
  },
];

export const EXCLUDED_FILES = new Set([
  'src/data/demoData.ts',
  'src/data/coachDemoData.ts',
]);

export const EXCLUDED_PREFIXES = [];

function findUncategorizedFiles() {
  const included = new Set();
  for (const group of EXPORT_GROUPS) {
    for (const file of group.files) included.add(file);
  }

  const scanRoots = ['src', 'docs', 'android/app/src/main/java'];
  const uncategorized = [];

  function walk(relDir) {
    const absDir = path.join(ROOT, relDir);
    if (!fs.existsSync(absDir)) return;
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      const relPath = `${relDir}/${entry.name}`;
      if (entry.isDirectory()) {
        walk(relPath);
      } else {
        if (/\.(png|jpg|jpeg|webp|svg|ico|bin|woff2?|ttf|jar|apk|aab|patch)$/i.test(relPath)) {
          continue;
        }
        if (EXCLUDED_FILES.has(relPath)) continue;
        if (EXCLUDED_PREFIXES.some((prefix) => relPath.startsWith(prefix))) continue;
        if (!included.has(relPath)) {
          uncategorized.push(relPath);
        }
      }
    }
  }

  for (const root of scanRoots) walk(root);
  return uncategorized;
}

function formatFileBlock(relPath) {
  const absPath = path.join(ROOT, relPath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Listed export file does not exist: ${relPath}`);
  }
  const raw = fs.readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n');
  const lineCount = raw.length === 0 ? 0 : raw.split('\n').length;
  const header =
    `${'='.repeat(80)}\n` +
    `FILE: ${relPath} (lines 1-${lineCount})\n` +
    `${'='.repeat(80)}\n`;
  const body = raw.endsWith('\n') ? raw : `${raw}\n`;
  return {
    relPath,
    lineCount,
    text: `${header}${body}\n`,
  };
}

function splitLargeFileBlock(block, maxChunkBytes) {
  const absPath = path.join(ROOT, block.relPath);
  const rawLines = fs.readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n').split('\n');
  const chunks = [];
  let start = 0;

  while (start < rawLines.length) {
    let end = start;
    const partHeaderPrefix = `${'='.repeat(80)}\nFILE: ${block.relPath} (part lines `;
    const chunkLines = [];
    let currentBytes = Buffer.byteLength(partHeaderPrefix + '99999-99999)\n' + '='.repeat(80) + '\n\n', 'utf8');

    while (end < rawLines.length) {
      const lineWithNl = rawLines[end] + '\n';
      const lineBytes = Buffer.byteLength(lineWithNl, 'utf8');
      if (chunkLines.length > 0 && currentBytes + lineBytes > maxChunkBytes) {
        break;
      }
      chunkLines.push(lineWithNl);
      currentBytes += lineBytes;
      end += 1;
    }

    const header =
      `${'='.repeat(80)}\n` +
      `FILE: ${block.relPath} (lines ${start + 1}-${end} of ${rawLines.length})\n` +
      `${'='.repeat(80)}\n`;
    chunks.push({
      relPath: `${block.relPath} (lines ${start + 1}-${end})`,
      lineCount: end - start,
      text: `${header}${chunkLines.join('')}\n`,
    });
    start = end;
  }

  return chunks;
}

function buildPreamble(group, chunkBlocks, partLabel) {
  const toc = chunkBlocks.map((b) => `- ${b.relPath} (${b.lineCount} lines)`).join('\n');
  return (
    `KOHEI AGENT CONTEXT EXPORT\n` +
    `Category: ${group.title}${partLabel}\n` +
    `Description: ${group.description}\n` +
    `Included files (${chunkBlocks.length}):\n${toc}\n\n`
  );
}

function buildGroupChunks(group) {
  const blocks = group.files.map(formatFileBlock);
  const chunks = [];
  const headerReserve = 2048;
  const maxBodyBytes = MAX_BYTES - headerReserve;

  let currentBlocks = [];
  let currentBytes = 0;

  const flush = () => {
    if (currentBlocks.length === 0) return;
    chunks.push(currentBlocks);
    currentBlocks = [];
    currentBytes = 0;
  };

  for (const block of blocks) {
    const blockBytes = Buffer.byteLength(block.text, 'utf8');
    if (blockBytes > maxBodyBytes) {
      flush();
      const subBlocks = splitLargeFileBlock(block, maxBodyBytes);
      for (const sub of subBlocks) {
        chunks.push([sub]);
      }
      continue;
    }
    const candidateBlocks = [...currentBlocks, block];
    const estimatedPreambleBytes = Buffer.byteLength(
      buildPreamble(group, candidateBlocks, ' (Part 99/99)'),
      'utf8',
    );
    if (currentBlocks.length > 0 && estimatedPreambleBytes + currentBytes + blockBytes > MAX_BYTES) {
      flush();
    }
    currentBlocks.push(block);
    currentBytes += blockBytes;
  }
  flush();

  return chunks.map((chunkBlocks, idx) => {
    const partSuffix = chunks.length > 1 ? `-part${idx + 1}` : '';
    const fileName = `${group.name}${partSuffix}.txt`;
    const partLabel = chunks.length > 1 ? ` (Part ${idx + 1}/${chunks.length})` : '';
    const content = buildPreamble(group, chunkBlocks, partLabel) + chunkBlocks.map((b) => b.text).join('');
    const bytes = Buffer.byteLength(content, 'utf8');
    if (bytes > MAX_BYTES) {
      throw new Error(`Generated chunk ${fileName} is ${bytes} bytes, exceeding ${MAX_BYTES} bytes.`);
    }
    return {
      fileName,
      partLabel,
      bytes,
      files: chunkBlocks.map((b) => b.relPath),
      content,
    };
  });
}

function generateReadme(outputs, uncategorized) {
  const totalBytes = outputs.reduce((sum, o) => sum + o.bytes, 0);
  const rows = outputs
    .map((o) => {
      const kb = (o.bytes / 1000).toFixed(1);
      const fileList = o.files.map((f) => `\`${f}\``).join(', ');
      return `| [\`${o.fileName}\`](${o.fileName}) | ${o.groupTitle}${o.partLabel} | ${kb} KB | ${fileList} |`;
    })
    .join('\n');

  const uncategorizedNote =
    uncategorized.length > 0
      ? `\n## Uncategorized files detected (${uncategorized.length})\n\n` +
        `These files were found in \`src/\`, \`docs/\`, or \`android/app/src/main/java/\` and are not yet listed in \`scripts/export-agent-context.mjs\`:\n\n` +
        uncategorized.map((f) => `- \`${f}\``).join('\n') +
        '\n'
      : '';

  return `# Kohei Agent Context Export

Generated: ${new Date().toISOString()}
Total size: ${(totalBytes / 1000).toFixed(1)} KB across ${outputs.length} files (each strictly <= 250.0 KB).

## File index

| Export file | Category | Size | Included source files |
| --- | --- | --- | --- |
${rows}
${uncategorizedNote}`;
}

function inferGroupName(relPath) {
  if (relPath.startsWith('src/styles/')) return '03-styles-and-themes';
  if (relPath.startsWith('src/i18n/')) return '04-i18n';
  if (relPath.startsWith('src/utils/') || relPath.startsWith('src/data/') || relPath.startsWith('src/engine/')) {
    return '05-utils-data-and-engine';
  }
  if (relPath.startsWith('src/components/common/')) return '06-components-common';
  if (relPath.startsWith('src/components/modals/')) return '08-components-modals';
  if (relPath.startsWith('src/components/')) return '07-components-pages';
  if (relPath.startsWith('scripts/') || relPath.startsWith('tests/')) return '09-scripts-and-tests';
  if (relPath.startsWith('docs/file-map/')) return '11-docs-file-maps';
  if (relPath.startsWith('docs/')) return '10-docs-architecture-and-guides';
  if (relPath.startsWith('src/types/') || relPath.startsWith('src/context/') || relPath.startsWith('src/storage/')) {
    return '02-types-context-and-storage';
  }
  return '01-app-shell-and-config';
}

function assignUncategorizedFiles(uncategorized) {
  const byName = new Map(EXPORT_GROUPS.map((g) => [g.name, g]));
  for (const relPath of uncategorized) {
    const target = byName.get(inferGroupName(relPath)) ?? EXPORT_GROUPS[0];
    target.files.push(relPath);
  }
}

function main() {
  const checkOnly = process.argv.includes('--check');
  const uncategorized = findUncategorizedFiles();

  if (checkOnly) {
    if (uncategorized.length > 0) {
      console.error('Uncategorized files found (add to scripts/export-agent-context.mjs):');
      for (const f of uncategorized) console.error(`  - ${f}`);
      process.exit(1);
    }
    console.log('All tracked code and doc files are categorized in scripts/export-agent-context.mjs.');
    return;
  }

  assignUncategorizedFiles(uncategorized);

  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const outputs = [];
  for (const group of EXPORT_GROUPS) {
    const chunks = buildGroupChunks(group);
    for (const chunk of chunks) {
      fs.writeFileSync(path.join(OUT_DIR, chunk.fileName), chunk.content, 'utf8');
      outputs.push({
        ...chunk,
        groupTitle: group.title,
      });
    }
  }

  const readme = generateReadme(outputs, []);
  fs.writeFileSync(path.join(OUT_DIR, 'README.md'), readme, 'utf8');

  console.log(`Exported ${outputs.length} files + README.md to exports/agent-context/`);
  for (const o of outputs) {
    console.log(`  ${o.fileName.padEnd(44)} ${(o.bytes / 1000).toFixed(1).padStart(6)} KB  (${o.files.length} files)`);
  }
  if (uncategorized.length > 0) {
    console.warn(`\nWARNING: ${uncategorized.length} uncategorized file(s) not in EXPORT_GROUPS:`);
    for (const f of uncategorized) console.warn(`  - ${f}`);
  }
}

main();
