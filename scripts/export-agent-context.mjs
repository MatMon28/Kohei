import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = path.resolve(__dirname, '..');
export const DEFAULT_OUT_DIR = path.join(DEFAULT_ROOT, 'exports', 'agent-context');
export const MAX_BYTES = 250_000; // Strictly <= 250 KB (decimal & binary)

const BINARY_MEDIA_RE = /\.(png|jpg|jpeg|webp|svg|ico|wav|bin|woff2?|ttf|jar|apk|aab|patch)$/i;

/**
 * Feature-oriented, non-overlapping module definitions using directory/glob rules.
 * Every tracked file under src/, docs/, and android/app/src/main/java/ must match
 * exactly one module.
 */
export const MODULES = [
  {
    id: 'shell',
    title: 'App Shell, Entry Points & Config',
    description: 'Root router (AGENTS.md), build/tooling configs, HTML shell, App.tsx, main.tsx, index.css, and PWA manifest/worker.',
    keyPaths: 'AGENTS.md, package.json, vite.config.ts, index.html, src/{main,App}.tsx, src/index.css, public/*',
    include: [
      'AGENTS.md',
      'android/AGENTS.md',
      'package.json',
      'tsconfig*.json',
      'vite.config.ts',
      'capacitor.config.json',
      'eslint.config.js',
      'index.html',
      'src/main.tsx',
      'src/App.tsx',
      'src/index.css',
      'public/{manifest.webmanifest,offline-worker.js,_headers}',
    ],
  },
  {
    id: 'types-storage',
    title: 'Types, App Context & IndexedDB Storage',
    description: 'Domain TypeScript types, AppContext, appStorage normalizers, shared/delete actions, IndexedDB repository, migrations, and backups.',
    keyPaths: 'src/types/**, src/storage/**, src/context/{AppContext.tsx,appStorage.ts,actions.ts}',
    include: [
      'src/types/**',
      'src/storage/**',
      'src/context/AppContext.tsx',
      'src/context/appStorage.ts',
      'src/context/actions.ts',
      'src/context/actions/shared.ts',
      'src/context/actions/deleteData.ts',
    ],
  },
  {
    id: 'styles',
    title: 'Styles, CSS Tokens & Themes',
    description: 'Semantic CSS tokens, fonts, motion, chrome, themed cards/overrides, and theme registry.',
    keyPaths: 'src/styles/**, src/utils/themes.ts',
    include: [
      'src/styles/**',
      'src/utils/themes.ts',
    ],
  },
  {
    id: 'i18n',
    title: 'Internationalization (EN & IT)',
    description: 'Complete English and Italian translation dictionaries and translation helper.',
    keyPaths: 'src/i18n/**',
    include: [
      'src/i18n/**',
    ],
  },
  {
    id: 'common-ui',
    title: 'Shared UI Components & Core Utils',
    description: 'Header, ActionDock, PageSwiper, Modal, Tile, Controls, SearchPicker, Onboarding, and shared UI utilities.',
    keyPaths: 'src/components/{common,onboarding}/**, src/utils/** (excl. domain utils)',
    include: [
      'src/components/common/**',
      'src/components/onboarding/**',
      'src/utils/**',
    ],
    exclude: [
      'src/utils/themes.ts',
      'src/utils/{attempts,search,stats,itemStats}.ts',
      'src/utils/{planning,prep}.ts',
      'src/utils/focus*.ts',
      'src/utils/coach*.ts',
      'src/utils/{music*,zipStore}.ts',
      'src/utils/{backup,excelExport,fileExport}.ts',
    ],
  },
  {
    id: 'gymnast-core',
    title: 'Gymnast Core (Training, Routines, Competition, Stats, D-Score)',
    description: 'Training, Routines, Competition, Stats views, gymnast modals, D-score engine, CoP loader, and apparatus metadata.',
    keyPaths: 'src/components/{training,routines,competition,stats}/**, src/engine/dscore/**, src/data/{apparatus,copCatalog}.ts',
    include: [
      'src/components/{training,routines,competition,stats}/**',
      'src/components/modals/{ModalHost,LogAttemptModal,AttemptEditModal,SkillFormModal,SkillDetailModal,ElementSelectorModal,SilverSelectorParts,GoldSelectorParts,GoldHybridCopModal,GamSelectorParts,AddSkillPickerModal,CopBrowserModal,RoutineBuilderModal,SilverRoutineParts,GoldRoutineParts,GamRoutineParts,MeetModal,NumericKeypadModal,QuickStatsModal}.tsx',
      'src/context/actions/{training,routines}.ts',
      'src/data/{apparatus,copCatalog}.ts',
      'src/utils/{attempts,search,stats,itemStats}.ts',
      'src/engine/dscore/**',
    ],
  },
  {
    id: 'data-catalogs',
    title: 'Static FGI Catalogs & Demo Seed Data',
    description: 'Static FGI Silver/Gold element catalogs and deterministic Gymnast/Coach demo seed datasets.',
    keyPaths: 'src/data/{silverCatalog,goldBaseCatalog,goldAvanzatoCatalog,goldAvanzatoDataL12,goldAvanzatoDataL35,gamGoldCatalog,gamSilverCatalog,demoData,coachDemoData}.ts',
    include: [
      'src/data/{silverCatalog,goldBaseCatalog,goldAvanzatoCatalog,goldAvanzatoDataL12,goldAvanzatoDataL35,gamGoldCatalog,gamSilverCatalog,demoData,coachDemoData}.ts',
    ],
  },
  {
    id: 'plan-prep',
    title: 'Planning & Conditioning (Plan & Prep)',
    description: 'Weekly training plan, conditioning/prep views, plan/prep modals, actions, categories, and helpers.',
    keyPaths: 'src/components/{plan,prep}/**, src/context/actions/{planning,prep}.ts, src/utils/{planning,prep}.ts',
    include: [
      'src/components/{plan,prep}/**',
      'src/components/modals/{ApplyPlanModal,CopyFromPastModal,PlanTemplatesModal,SaveWeekAsPlanModal,PrepCategoryModal,PrepLogModal,PrepPlanModal}.tsx',
      'src/context/actions/{planning,prep}.ts',
      'src/data/prepCategories.ts',
      'src/utils/{planning,prep}.ts',
    ],
  },
  {
    id: 'focus',
    title: 'Focus Mode (Timers, Counters, Challenges)',
    description: 'FocusWorkspace, timer/counter/challenge widgets, FocusContext, audio, wake lock, and native focus bridge.',
    keyPaths: 'src/components/focus/**, src/context/FocusContext.tsx, src/utils/focus*.ts',
    include: [
      'src/components/focus/**',
      'src/context/FocusContext.tsx',
      'src/utils/focus*.ts',
    ],
  },
  {
    id: 'coach',
    title: 'Coach Mode (Schedule, Groups, Places, Widgets, Stats)',
    description: 'Coach views, coach modals, coach widget cards, CoachWidgetsContext, undo actions, defaults, and schedule/hours/stats helpers.',
    keyPaths: 'src/components/coach/** (excl. music), src/context/CoachWidgetsContext.tsx, src/utils/coach*.ts',
    include: [
      'src/components/coach/**',
      'src/context/CoachWidgetsContext.tsx',
      'src/context/coachUndoActions.ts',
      'src/context/actions/coach.ts',
      'src/data/{coachDefaults,coachTourPreview}.ts',
      'src/utils/coach*.ts',
    ],
    exclude: [
      'src/components/coach/{CoachMusicView,CoachMusicStrip}.tsx',
    ],
  },
  {
    id: 'music',
    title: 'Coach Music Player & Bundles',
    description: 'CoachMusicView/Strip, music import/bundle/folder/trim modals, CoachMusicContext, audio player/queue, and zip store.',
    keyPaths: 'src/components/coach/CoachMusic*.tsx, src/context/CoachMusicContext.tsx, src/utils/{music*,zipStore}.ts',
    include: [
      'src/components/coach/{CoachMusicView,CoachMusicStrip}.tsx',
      'src/components/modals/{AddSongToFolderModal,CopyMusicModal,MusicBundleModal,MusicImportModal,NewFolderModal,TrimSilenceModal}.tsx',
      'src/context/CoachMusicContext.tsx',
      'src/context/actions/music.ts',
      'src/utils/{music*,zipStore}.ts',
    ],
  },
  {
    id: 'settings-backup',
    title: 'Settings, Profile & Backup/Export',
    description: 'SettingsModal and sections, ProfileModal, backup/restore/delete/Excel export modals, and backup/export utilities.',
    keyPaths: 'src/components/modals/{SettingsModal,settings/**,...}, src/utils/{backup,excelExport,fileExport}.ts',
    include: [
      'src/components/modals/{SettingsModal,ProfileModal,BackupReminderBanner,DeleteDataModal,ExcelExportModal,RestorePreviewModal,SaveOrShareModal}.tsx',
      'src/components/modals/settings/**',
      'src/utils/{backup,excelExport,fileExport}.ts',
    ],
  },
  {
    id: 'android',
    title: 'Android Native Plugins & Prepare Script',
    description: 'Capacitor Android Java source files and scripts/prepare-android.mjs.',
    keyPaths: 'android/app/src/main/java/**, scripts/prepare-android.mjs',
    include: [
      'android/app/src/main/java/**',
      'scripts/prepare-android.mjs',
    ],
  },
  {
    id: 'scripts-tests',
    title: 'Build Scripts & Core Test Suite',
    description: 'Repo scripts (CoP builder, icon renderer, context exporter, smoke, theme canary) and core Vitest setup/invariants/theme/dead-code tests.',
    keyPaths: 'scripts/*.{mjs,py} (excl. prepare-android), tests/{setup,deadCode,invariants,themes}.test.ts',
    include: [
      'scripts/*.{mjs,py}',
      'tests/{setup.ts,deadCode.test.ts,invariants.test.ts,themes.test.ts}',
    ],
    exclude: [
      'scripts/prepare-android.mjs',
    ],
  },
  {
    id: 'docs',
    title: 'Technical Documentation & File Maps',
    description: 'All Markdown documentation and area-by-area file maps under docs/.',
    keyPaths: 'docs/**/*.md',
    include: [
      'docs/**/*.md',
    ],
  },
];

function normalizeRelPath(relPath) {
  return relPath.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
}

function expandBraces(pattern) {
  const match = pattern.match(/\{([^{}]+)\}/);
  if (!match) return [pattern];
  const prefix = pattern.slice(0, match.index);
  const suffix = pattern.slice(match.index + match[0].length);
  const parts = match[1].split(',');
  const results = [];
  for (const part of parts) {
    results.push(...expandBraces(`${prefix}${part}${suffix}`));
  }
  return results;
}

function globToRegex(glob) {
  let regex = '^';
  let i = 0;
  while (i < glob.length) {
    const ch = glob[i];
    if (ch === '*') {
      if (glob[i + 1] === '*') {
        if (glob[i + 2] === '/') {
          regex += '(?:.*/)?';
          i += 3;
        } else {
          regex += '.*';
          i += 2;
        }
      } else {
        regex += '[^/]*';
        i += 1;
      }
    } else if (ch === '?') {
      regex += '[^/]';
      i += 1;
    } else if ('\\^$.|+()[]{}'.includes(ch)) {
      regex += `\\${ch}`;
      i += 1;
    } else {
      regex += ch;
      i += 1;
    }
  }
  regex += '$';
  return new RegExp(regex);
}

const compiledModules = MODULES.map((mod) => ({
  ...mod,
  includeRegexes: mod.include.flatMap(expandBraces).map(globToRegex),
  excludeRegexes: (mod.exclude ?? []).flatMap(expandBraces).map(globToRegex),
}));

function matchesCompiledModule(mod, normalizedPath) {
  if (!mod.includeRegexes.some((re) => re.test(normalizedPath))) return false;
  if (mod.excludeRegexes.some((re) => re.test(normalizedPath))) return false;
  return true;
}

/**
 * Pure classifier: returns the single matching module ID for a relative path,
 * or null if no module matches. Throws if multiple modules match.
 */
export function classifyFile(relPath) {
  const normalized = normalizeRelPath(relPath);
  const matches = [];
  for (const mod of compiledModules) {
    if (matchesCompiledModule(mod, normalized)) {
      matches.push(mod.id);
    }
  }
  if (matches.length > 1) {
    throw new Error(`File "${normalized}" matched multiple modules: ${matches.join(', ')}`);
  }
  return matches.length === 1 ? matches[0] : null;
}

function collectCandidateFiles(rootDir) {
  const candidates = new Set();

  const walk = (relDir) => {
    const absDir = path.join(rootDir, relDir);
    if (!fs.existsSync(absDir)) return;
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(relPath);
      } else if (!BINARY_MEDIA_RE.test(relPath)) {
        candidates.add(normalizeRelPath(relPath));
      }
    }
  };

  // Top-level files in rootDir
  if (fs.existsSync(rootDir)) {
    for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
      if (!entry.isDirectory() && !BINARY_MEDIA_RE.test(entry.name)) {
        candidates.add(normalizeRelPath(entry.name));
      }
    }
  }

  // Optional android/AGENTS.md
  if (fs.existsSync(path.join(rootDir, 'android', 'AGENTS.md'))) {
    candidates.add('android/AGENTS.md');
  }

  // Tracked directories
  for (const dir of ['src', 'docs', 'android/app/src/main/java', 'scripts', 'tests', 'public']) {
    walk(dir);
  }

  return [...candidates].sort();
}

function isRequiredTrackedPath(relPath) {
  return (
    relPath.startsWith('src/') ||
    relPath.startsWith('docs/') ||
    relPath.startsWith('android/app/src/main/java/')
  );
}

/**
 * Walks rootDir, classifies all candidate files into MODULES, deduplicates paths,
 * and reports any uncategorized required files or duplicate module matches.
 */
export function resolveModules(rootDir = DEFAULT_ROOT) {
  const filesByModule = new Map(MODULES.map((m) => [m.id, new Set()]));
  const uncategorized = [];
  const duplicates = [];

  for (const relPath of collectCandidateFiles(rootDir)) {
    const matches = [];
    for (const mod of compiledModules) {
      if (matchesCompiledModule(mod, relPath)) {
        matches.push(mod.id);
      }
    }

    if (matches.length === 0) {
      if (isRequiredTrackedPath(relPath)) {
        uncategorized.push(relPath);
      }
    } else if (matches.length > 1) {
      duplicates.push({ file: relPath, modules: matches });
    } else {
      filesByModule.get(matches[0]).add(relPath);
    }
  }

  const modules = MODULES.map((mod) => {
    const files = [...filesByModule.get(mod.id)].sort();
    const totalBytes = files.reduce((sum, relPath) => {
      const absPath = path.join(rootDir, relPath);
      return sum + (fs.existsSync(absPath) ? fs.statSync(absPath).size : 0);
    }, 0);
    return {
      id: mod.id,
      title: mod.title,
      description: mod.description,
      keyPaths: mod.keyPaths,
      files,
      totalBytes,
    };
  });

  return { modules, uncategorized, duplicates };
}

function formatFileBlock(rootDir, relPath) {
  const absPath = path.join(rootDir, relPath);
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

function splitLargeFileBlock(rootDir, block, maxChunkBytes) {
  const absPath = path.join(rootDir, block.relPath);
  const rawLines = fs.readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n').split('\n');
  const chunks = [];
  let start = 0;

  while (start < rawLines.length) {
    let end = start;
    const partHeaderPrefix = `${'='.repeat(80)}\nFILE: ${block.relPath} (part lines `;
    const chunkLines = [];
    let currentBytes = Buffer.byteLength(
      partHeaderPrefix + '99999-99999)\n' + '='.repeat(80) + '\n\n',
      'utf8',
    );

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

function buildPreamble(mod, chunkBlocks, partLabel) {
  const toc = chunkBlocks.map((b) => `- ${b.relPath} (${b.lineCount} lines)`).join('\n');
  return (
    `KOHEI AGENT CONTEXT EXPORT\n` +
    `Module: ${mod.id} — ${mod.title}${partLabel}\n` +
    `Description: ${mod.description}\n` +
    `Included files (${chunkBlocks.length}):\n${toc}\n\n`
  );
}

function buildModuleChunks(rootDir, mod) {
  const blocks = mod.files.map((relPath) => formatFileBlock(rootDir, relPath));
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
      const subBlocks = splitLargeFileBlock(rootDir, block, maxBodyBytes);
      for (const sub of subBlocks) {
        chunks.push([sub]);
      }
      continue;
    }
    const candidateBlocks = [...currentBlocks, block];
    const estimatedPreambleBytes = Buffer.byteLength(
      buildPreamble(mod, candidateBlocks, ' (Part 99/99)'),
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
    const fileName = `${mod.id}${partSuffix}.txt`;
    const partLabel = chunks.length > 1 ? ` (Part ${idx + 1}/${chunks.length})` : '';
    const content = buildPreamble(mod, chunkBlocks, partLabel) + chunkBlocks.map((b) => b.text).join('');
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

export function generateCatalog(modules) {
  const totalFiles = modules.reduce((sum, m) => sum + m.files.length, 0);
  const totalBytes = modules.reduce((sum, m) => sum + m.totalBytes, 0);
  const rows = modules
    .map((m) => {
      const kb = (m.totalBytes / 1000).toFixed(1);
      return `| \`${m.id}\` | ${m.description} | ${m.files.length} | ${kb} KB | \`${m.keyPaths}\` |`;
    })
    .join('\n');

  return `# Kohei Agent Context — Module Catalog

Total: ${modules.length} modules, ${totalFiles} files (~${(totalBytes / 1000).toFixed(1)} KB raw).
Export selected modules: \`node scripts/export-agent-context.mjs --only=<id1>,<id2>\`

| Module ID | Description | Files | Est. KB | Key paths |
| --- | --- | ---: | ---: | --- |
${rows}
`;
}

function generateReadme(outputs, selectedIds, allModuleIds) {
  const totalBytes = outputs.reduce((sum, o) => sum + o.bytes, 0);
  const selectionLabel =
    selectedIds.length === allModuleIds.length
      ? `all (${selectedIds.length} modules)`
      : selectedIds.join(', ');
  const rows = outputs
    .map((o) => {
      const kb = (o.bytes / 1000).toFixed(1);
      const fileList = o.files.map((f) => `\`${f}\``).join(', ');
      return `| [\`${o.fileName}\`](${o.fileName}) | \`${o.moduleId}\`${o.partLabel} | ${kb} KB | ${fileList} |`;
    })
    .join('\n');

  return `# Kohei Agent Context Export

Generated: ${new Date().toISOString()}
Selected modules: ${selectionLabel}
Total size: ${(totalBytes / 1000).toFixed(1)} KB across ${outputs.length} files (each strictly <= 250.0 KB).
See [CATALOG.md](CATALOG.md) for all available modules.

## Exported files

| Export file | Module | Size | Included source files |
| --- | --- | --- | --- |
${rows}
`;
}

function deleteExistingTxtFiles(outDir) {
  if (!fs.existsSync(outDir)) return [];
  const deleted = [];
  for (const entry of fs.readdirSync(outDir, { withFileTypes: true })) {
    if (!entry.isDirectory() && entry.name.endsWith('.txt')) {
      fs.unlinkSync(path.join(outDir, entry.name));
      deleted.push(entry.name);
    }
  }
  return deleted;
}

export function exportContext({
  rootDir = DEFAULT_ROOT,
  outDir = DEFAULT_OUT_DIR,
  only = null,
  files = null,
  catalogOnly = false,
  checkOnly = false,
} = {}) {
  const { modules, uncategorized, duplicates } = resolveModules(rootDir);

  if (checkOnly) {
    return { ok: uncategorized.length === 0 && duplicates.length === 0, uncategorized, duplicates, modules };
  }

  if (catalogOnly) {
    fs.mkdirSync(outDir, { recursive: true });
    const catalogPath = path.join(outDir, 'CATALOG.md');
    fs.writeFileSync(catalogPath, generateCatalog(modules), 'utf8');
    return { ok: true, catalogPath, modules, outputs: [] };
  }

  const knownIds = modules.map((m) => m.id);
  const knownSet = new Set(knownIds);
  const selectedIds = only && only.length > 0 ? [...new Set(only)] : knownIds;

  const unknownIds = selectedIds.filter((id) => !knownSet.has(id));
  if (unknownIds.length > 0) {
    throw new Error(
      `Unknown module ID(s): ${unknownIds.join(', ')}. Available modules: ${knownIds.join(', ')}`,
    );
  }

  fs.mkdirSync(outDir, { recursive: true });
  const deletedTxt = deleteExistingTxtFiles(outDir);

  const selectedSet = new Set(selectedIds);
  const selectedModules = modules.filter((m) => selectedSet.has(m.id));
  const fileQueries =
    files && files.length > 0
      ? [...new Set(files.map((f) => f.replace(/\\/g, '/').trim()).filter(Boolean))]
      : null;
  const matchedQueries = new Set();
  const outputs = [];

  for (const mod of selectedModules) {
    const chunks = buildModuleChunks(rootDir, mod);
    for (const chunk of chunks) {
      if (fileQueries) {
        let chunkMatched = false;
        for (const q of fileQueries) {
          const hit = chunk.files.some(
            (filePath) =>
              filePath === q ||
              filePath.endsWith(`/${q}`) ||
              path.posix.basename(filePath) === q,
          );
          if (hit) {
            matchedQueries.add(q);
            chunkMatched = true;
          }
        }
        if (!chunkMatched) continue;
      }
      fs.writeFileSync(path.join(outDir, chunk.fileName), chunk.content, 'utf8');
      outputs.push({
        ...chunk,
        moduleId: mod.id,
        moduleTitle: mod.title,
      });
    }
  }

  if (fileQueries) {
    const unmatched = fileQueries.filter((q) => !matchedQueries.has(q));
    if (unmatched.length > 0) {
      throw new Error(`No exported block contains file(s): ${unmatched.join(', ')}`);
    }
  }

  fs.writeFileSync(path.join(outDir, 'CATALOG.md'), generateCatalog(modules), 'utf8');
  fs.writeFileSync(path.join(outDir, 'README.md'), generateReadme(outputs, selectedIds, knownIds), 'utf8');

  return {
    ok: true,
    modules,
    selectedIds,
    deletedTxt,
    outputs,
    uncategorized,
    duplicates,
  };
}

function parseCliArgs(argv) {
  let checkOnly = false;
  let catalogOnly = false;
  let all = false;
  const only = [];
  const files = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--check') {
      checkOnly = true;
    } else if (arg === '--catalog') {
      catalogOnly = true;
    } else if (arg === '--all') {
      all = true;
    } else if (arg.startsWith('--only=')) {
      const value = arg.slice('--only='.length);
      for (const id of value.split(',').map((s) => s.trim()).filter(Boolean)) {
        only.push(id);
      }
    } else if (arg === '--only') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        throw new Error('Missing value after --only');
      }
      for (const id of next.split(',').map((s) => s.trim()).filter(Boolean)) {
        only.push(id);
      }
      i += 1;
    } else if (arg.startsWith('--files=') || arg.startsWith('--file=')) {
      const value = arg.slice(arg.indexOf('=') + 1);
      for (const f of value.split(',').map((s) => s.trim()).filter(Boolean)) {
        files.push(f);
      }
    } else if (arg === '--files' || arg === '--file') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        throw new Error(`Missing value after ${arg}`);
      }
      for (const f of next.split(',').map((s) => s.trim()).filter(Boolean)) {
        files.push(f);
      }
      i += 1;
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      only.push(arg.trim());
    }
  }

  return {
    checkOnly,
    catalogOnly,
    only: all || only.length === 0 ? null : only,
    files: all || files.length === 0 ? null : files,
  };
}

function main() {
  let parsed;
  try {
    parsed = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }

  if (parsed.checkOnly) {
    const result = exportContext({ checkOnly: true });
    if (!result.ok) {
      if (result.uncategorized.length > 0) {
        console.error('Uncategorized files found (update MODULES in scripts/export-agent-context.mjs):');
        for (const f of result.uncategorized) console.error(`  - ${f}`);
      }
      if (result.duplicates.length > 0) {
        console.error('Files matched multiple modules (fix overlapping rules in scripts/export-agent-context.mjs):');
        for (const d of result.duplicates) {
          console.error(`  - ${d.file} -> [${d.modules.join(', ')}]`);
        }
      }
      process.exit(1);
    }
    console.log('All tracked code and doc files are uniquely categorized in scripts/export-agent-context.mjs.');
    return;
  }

  if (parsed.catalogOnly) {
    const result = exportContext({ catalogOnly: true });
    console.log(`Wrote ${path.relative(DEFAULT_ROOT, result.catalogPath)} (${result.modules.length} modules).`);
    return;
  }

  let result;
  try {
    result = exportContext({ only: parsed.only, files: parsed.files });
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }

  console.log(
    `Exported ${result.outputs.length} file(s) + README.md + CATALOG.md to exports/agent-context/ (removed ${result.deletedTxt.length} stale .txt file(s))`,
  );
  for (const o of result.outputs) {
    console.log(`  ${o.fileName.padEnd(36)} ${(o.bytes / 1000).toFixed(1).padStart(6)} KB  (${o.files.length} files)`);
  }
  if (result.uncategorized.length > 0) {
    console.warn(`\nWARNING: ${result.uncategorized.length} uncategorized file(s):`);
    for (const f of result.uncategorized) console.warn(`  - ${f}`);
  }
  if (result.duplicates.length > 0) {
    console.warn(`\nWARNING: ${result.duplicates.length} duplicate-matched file(s):`);
    for (const d of result.duplicates) console.warn(`  - ${d.file} -> [${d.modules.join(', ')}]`);
  }
}

const isEntrypoint = (() => {
  if (!process.argv[1]) return false;
  const a = path.resolve(process.argv[1]);
  const b = path.resolve(fileURLToPath(import.meta.url));
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
})();

if (isEntrypoint) {
  main();
}
