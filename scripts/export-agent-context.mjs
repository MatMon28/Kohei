import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getVerySimilarGroup, loadOverlaps } from '../skill-redesign/engine/overlaps.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = path.resolve(__dirname, '..');
export const DEFAULT_OUT_DIR = path.join(DEFAULT_ROOT, 'exports', 'agent-context');
export const MAX_BYTES = 250_000; // Strictly <= 250 KB (decimal & binary)

const BINARY_MEDIA_RE = /\.(png|jpg|jpeg|webp|svg|ico|wav|bin|woff2?|ttf|jar|apk|aab|patch)$/i;
const GLOB_META_RE = /[*?{]/;
const SKIP_GLOB_DIRS = new Set(['node_modules', '.git', 'dist', 'exports']);
export const SKILL_REDESIGN_APPARATUS = ['FX', 'PH', 'SR', 'VT', 'PB', 'HB', 'UB', 'BB'];
export const VALID_REF_MODES = ['pdf', 'sheets', 'png'];

const SKILL_REDESIGN_CORE_FILES = [
  'skill-redesign/DSL_CHEATSHEET.md',
  'skill-redesign/SILHOUETTE_SPEC.md',
  '.agents/skills/kohei-skill-redesign/references/authoring-checklist.md',
  '.agents/skills/kohei-skill-redesign/SKILL.md',
  'skill-redesign/style.config.json',
  'skill-redesign/library/poses.json',
  'skill-redesign/library/apparatus.mjs',
  'skill-redesign/engine/resolve.mjs',
  'skill-redesign/engine/kinematics.mjs',
  'skill-redesign/engine/skeleton.mjs',
  'skill-redesign/engine/arrows.mjs',
  'skill-redesign/engine/renderer.mjs',
  'skill-redesign/engine/validate.mjs',
  'skill-redesign/engine/overlaps.mjs',
  'skill-redesign/gallery/canvas-preview-builder.py',
];

export const PRESETS = [
  {
    id: 'skill-redesign',
    title: 'Skill Redesign Authoring Bundle (Gemini Chat / AI Studio)',
    description:
      'Single-file bundle with authoring rules, DSL cheatsheet, pose/apparatus library, verified v2/v3 families, and core kinematics/validator engine. Pass --apparatus=<codes> or --skills=<ids> to include matching verified examples (and target CoP catalog metadata).',
    defaultFileName: 'skill-redesign.md',
    includeAllExamples: false,
  },
  {
    id: 'skill-redesign-full',
    title: 'Skill Redesign Full Bundle (Core + All Verified Examples)',
    description:
      'Single-file bundle combining the full skill-redesign core with all verified skill JSON examples across every apparatus (or filtered via --apparatus / --skills).',
    defaultFileName: 'skill-redesign-full.md',
    includeAllExamples: true,
  },
];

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
      'src/components/modals/NotesPeriodFilter.tsx',
      'src/utils/**',
    ],
    exclude: [
      'src/utils/themes.ts',
      'src/utils/{attempts,search,stats,itemStats}.ts',
      'src/utils/{planning,planningCore,prep}.ts',
      'src/utils/focus*.ts',
      'src/utils/coach*.ts',
      'src/utils/{music*,zipStore}.ts',
      'src/utils/{backup,backupMerge,excelExport,excelExportSheets,xlsxWriter,fileExport}.ts',
    ],
  },
  {
    id: 'gymnast-core',
    title: 'Gymnast Core (Training, Routines, Competition, Stats, D-Score)',
    description: 'Training, Routines, Competition, Stats views, gymnast modals, D-score engine, CoP loader, and apparatus metadata.',
    keyPaths: 'src/components/{training,routines,competition,stats}/**, src/engine/dscore/**, src/data/{apparatus,copCatalog}.ts',
    include: [
      'src/components/{training,routines,competition,stats}/**',
      'src/components/modals/{ModalHost,LogAttemptModal,AttemptEditModal,SkillFormModal,SkillDetailModal,ElementSelectorModal,ElementSelectorParts,SilverSelectorParts,GoldSelectorParts,GoldHybridCopModal,GamSelectorParts,AddSkillPickerModal,CopBrowserModal,RoutineBuilderModal,RoutineBuilderSections,RoutineSlotList,FgiRoutineShared,SilverRoutineParts,GoldRoutineParts,GamRoutineParts,GamRoutineVaultEditors,MeetModal,NumericKeypadModal,QuickStatsModal,GymnastAllNotesModal}.tsx',
      'src/components/modals/ElementSelectorState.ts',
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
    keyPaths: 'src/data/{fgiLevels,fgiCatalogLoader,silverCatalog,goldBaseCatalog,goldAvanzatoCatalog,goldAvanzatoDataL12,goldAvanzatoDataL35,gamGoldCatalog,gamSilverCatalog,demoData,coachDemoData,previewState}.ts',
    include: [
      'src/data/{fgiLevels,fgiCatalogLoader,silverCatalog,goldBaseCatalog,goldAvanzatoCatalog,goldAvanzatoDataL12,goldAvanzatoDataL35,gamGoldCatalog,gamSilverCatalog,demoData,coachDemoData,previewState}.ts',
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
      'src/utils/{planning,planningCore,prep}.ts',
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
      'src/context/CoachGroupModeContext.tsx',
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
      'src/components/modals/{AddSongToFolderModal,CopyMusicModal,MusicBundleModal,MusicImportModal,NewFolderModal,TrimSilenceModal,TrimSilenceParts}.tsx',
      'src/context/CoachMusicContext.tsx',
      'src/context/actions/music.ts',
      'src/utils/{music*,zipStore}.ts',
    ],
  },
  {
    id: 'settings-backup',
    title: 'Settings, Profile & Backup/Export',
    description: 'SettingsModal and sections, ProfileModal, backup/restore/delete/Excel export modals, and backup/export utilities.',
    keyPaths: 'src/components/modals/{SettingsModal,settings/**,...}, src/utils/{backup,backupMerge,excelExport,excelExportSheets,xlsxWriter,fileExport}.ts',
    include: [
      'src/components/modals/{SettingsModal,ProfileModal,BackupReminderBanner,DeleteDataModal,ExcelExportModal,RestorePreviewModal,SaveOrShareModal}.tsx',
      'src/components/modals/settings/**',
      'src/utils/{backup,backupMerge,excelExport,excelExportSheets,xlsxWriter,fileExport}.ts',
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
    keyPaths: 'scripts/*.{mjs,py} (excl. prepare-android), tests/{setup,setupDom,deadCode,invariants,themes}.test.ts',
    include: [
      'scripts/*.{mjs,py}',
      'tests/{setup.ts,setupDom.ts,deadCode.test.ts,invariants.test.ts,themes.test.ts}',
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

function splitTopLevelCommas(raw) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '{') depth += 1;
    else if (ch === '}' && depth > 0) depth -= 1;
    else if (ch === ',' && depth === 0) {
      parts.push(raw.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(raw.slice(start));
  return parts;
}

function staticGlobPrefixDir(pattern) {
  const parts = normalizeRelPath(pattern).split('/');
  const staticParts = [];
  for (const part of parts) {
    if (GLOB_META_RE.test(part)) break;
    staticParts.push(part);
  }
  return staticParts.join('/');
}

function walkFilesUnder(rootDir, relStart) {
  const out = [];
  const startAbs = relStart ? path.join(rootDir, relStart) : rootDir;
  if (!fs.existsSync(startAbs)) return out;
  const stat = fs.statSync(startAbs);
  if (!stat.isDirectory()) {
    const norm = normalizeRelPath(relStart);
    if (!BINARY_MEDIA_RE.test(norm)) out.push(norm);
    return out;
  }
  const visit = (relDir) => {
    const absDir = relDir ? path.join(rootDir, relDir) : rootDir;
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!relDir && SKIP_GLOB_DIRS.has(entry.name)) continue;
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        visit(relDir ? `${relDir}/${entry.name}` : entry.name);
      } else {
        const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
        if (!BINARY_MEDIA_RE.test(relPath)) {
          out.push(normalizeRelPath(relPath));
        }
      }
    }
  };
  visit(relStart);
  return out;
}

/**
 * Expands literal paths and glob patterns relative to rootDir.
 * Returns { files, missing } with deduplicated file order preserved.
 */
export function expandFileSpecs(rootDir, rawSpecs) {
  const files = [];
  const seen = new Set();
  const missing = [];
  const seenMissing = new Set();

  for (const rawSpec of rawSpecs) {
    const spec = normalizeRelPath(rawSpec.trim());
    if (!spec) continue;
    if (!GLOB_META_RE.test(spec)) {
      const absPath = path.join(rootDir, spec);
      if (!fs.existsSync(absPath)) {
        if (!seenMissing.has(spec)) {
          seenMissing.add(spec);
          missing.push(spec);
        }
        continue;
      }
      if (!seen.has(spec)) {
        seen.add(spec);
        files.push(spec);
      }
      continue;
    }

    const regexes = expandBraces(spec).map(globToRegex);
    const prefixDir = staticGlobPrefixDir(spec);
    const candidates = walkFilesUnder(rootDir, prefixDir);
    const matched = candidates
      .filter((relPath) => regexes.some((re) => re.test(relPath)))
      .sort();
    if (matched.length === 0) {
      if (!seenMissing.has(spec)) {
        seenMissing.add(spec);
        missing.push(spec);
      }
      continue;
    }
    for (const relPath of matched) {
      if (!seen.has(relPath)) {
        seen.add(relPath);
        files.push(relPath);
      }
    }
  }

  return { files, missing };
}

function loadCopCatalogIndex(rootDir) {
  const index = new Map();
  for (const rel of ['public/data/cop-mag-2025.json', 'public/data/cop-wag-2025.json']) {
    const abs = path.join(rootDir, rel);
    if (!fs.existsSync(abs)) continue;
    const parsed = JSON.parse(fs.readFileSync(abs, 'utf8'));
    const list = Array.isArray(parsed) ? parsed : (parsed.skills ?? []);
    for (const entry of list) {
      if (entry && entry.id) index.set(entry.id, entry);
    }
  }
  return index;
}

function formatOriginalRef(skillImagePath) {
  if (!skillImagePath) return null;
  return skillImagePath.startsWith('./')
    ? `public/${skillImagePath.slice(2)}`
    : normalizeRelPath(skillImagePath);
}

function loadCompletedSkillFiles(rootDir) {
  const completed = new Map();
  const skillsDir = path.join(rootDir, 'skill-redesign', 'skills');
  if (!fs.existsSync(skillsDir)) return completed;
  const visit = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (entry.name.endsWith('.json')) {
        const id = path.basename(entry.name, '.json');
        completed.set(id, normalizeRelPath(path.relative(rootDir, full)));
      }
    }
  };
  visit(skillsDir);
  return completed;
}

function hasIllustratedRefFile(rootDir, entry) {
  const origRel = formatOriginalRef(entry.skillImagePath);
  if (!origRel) return false;
  const abs = path.join(rootDir, origRel);
  if (!fs.existsSync(abs)) return false;
  const ext = path.extname(abs).toLowerCase();
  const size = fs.statSync(abs).size;
  if (ext === '.svg') {
    if (size < 2000) return false;
    if (size < 3200) {
      const head = fs.readFileSync(abs, 'utf8').slice(0, 600);
      const vb = head.match(/viewBox\s*=\s*["']\s*[0-9eE.+-]+[\s,]+[0-9eE.+-]+[\s,]+[0-9eE.+-]+[\s,]+([0-9eE.+-]+)/i);
      if (vb && Number(vb[1]) <= 24) return false;
    }
    return true;
  }
  return size >= 900;
}

function buildSkillRedesignPreamble({
  presetId,
  apparatusList,
  targetSkills,
  includeExamples,
  refsMode = null,
  refsFileName = null,
}) {
  const scopeLabel =
    apparatusList && apparatusList.length > 0
      ? apparatusList.join(', ')
      : 'ALL (FX, PH, SR, VT, PB, HB, UB, BB)';
  const lines = [
    '## Gemini Chat / Google AI Studio — Skill Redesign Authoring Guide',
    '',
    'You are generating **100% clean-room original** Kohei CoP gymnastics skill JSON specs (`engineVersion: 2`) from attached CoP reference images (PDF/PNG/WebP/SVG). You do **not** have local shell tools in this chat — apply all visual, biomechanical, DSL, and validator rules from the bundled files below and ignore local CLI/subagent runbook commands.',
    '',
    `- **Bundle preset:** \`${presetId}\` | **Apparatus scope:** ${scopeLabel} | **Verified examples included:** ${includeExamples ? 'yes' : 'no (families only)'}`,
    '',
    '### Authoring Protocol (Follow in Order for Every Skill)',
    '1. **Visual Transcription First:** Inspect the attached CoP reference image closely and write a short transcription before emitting JSON: `(a) variation row count & key-frame count per row, (b) exact entry/core/exit poses & body facing (hair/nose/chest + leading side), (c) support hands/legs & near-vs-far lead leg, (d) movement/rotation/turn direction & arrow count with Y-up (startDeg -> endDeg), (e) apparatus clearances & camera angle`.',
    '2. **Reuse Verified Families First:** Prefer `"extends": "<family_id>"` from a bundled `*_v3` or `*_v2` family with compact overrides when it fits. Otherwise compose kinematic `segments` (`BarSwingSegment`, `ParabolicFlightSegment`, `VaultEntrySegment`, `PhOrbitSegment`, `PhHandstandSegment`, `PbSwingSegment`, `PirouetteSegment`, `RingTransitionSegment`, `StaticPhaseSegment`) and `rows` when the CoP shows `>= 2` stacked variations.',
    '3. **Self-Check `validate.mjs` & `SKILL.md` Rules Before Answering:**',
    '   - Straight arms (`<= 18°`, including ALL PH support & hover arms via `straightArms` / `PhOrbitSegment`), straight legs (`<= 18°`) on straight-leg elements.',
    '   - `legsTogether: true` on closed-leg phases; `handFlat: true` on flat supporting palms (fingers pointing forward under face/chest); `footFlat: false` on all airborne/unanchored feet.',
    '   - Exact CoP key-frame count (do not pad filler frames), zero apparatus penetration, and direction arrows (`swingArc`/`orbitArrow`/`twistArrow`/`holdBadge`) whenever needed.',
    '4. **Output Format & Final ZIP Handoff:** Return clean standalone JSON per skill (`engineVersion: 2`, `id`, `discipline`, `apparatus`, `nameEn`, `originalRef`, plus `extends` or `rig`/`camera`/`segments`/`rows`/`arrows`). Render a side-by-side comparison (`Original CoP` vs `New Style A3 SVG` via the bundled engine) for user review; once approved, package `manifest.json`, `skills/<batch>/<id>.json`, optional `families/<id>.json`, and `docs-updates/*.md` into `skill-redesign-<batch>.zip` for `prompts/`.',
    '5. **MAG/WAG Deduplication:** Never author duplicate JSONs for `identical` MAG/WAG aliases (`engine/overlaps.mjs` auto-generates the opposite-gender SVG and HB↔UB rig from the primary spec). When `Target CoP Skills Metadata` includes a `reuseHint`, adapt the bundled partner JSON with minimal overrides.',
  ];

  if (targetSkills.length > 0) {
    const compact = targetSkills.map((s) => {
      const item = {
        id: s.id,
        discipline: s.discipline,
        apparatus: s.apparatus,
        codeNumber: s.codeNumber,
        elementGroup: s.elementGroup,
        nameEn: s.nameEn,
        difficultyLetter: s.difficultyLetter,
        difficultyValue: s.difficultyValue,
        isDismount: s.isDismount,
        hasLanding: s.hasLanding,
        originalRef: formatOriginalRef(s.skillImagePath),
        copMeta: s.copMeta,
      };
      if (s._reuseHint) item.reuseHint = s._reuseHint;
      return item;
    });
    const refAttachHint =
      refsMode === 'pdf' && refsFileName
        ? `Attach the companion reference PDF (\`${refsFileName}\`) alongside this bundle — every target skill image is labeled with its ID and name:`
        : refsMode === 'sheets'
          ? 'Attach the companion contact-sheet PNGs from `exports/agent-context/refs/` alongside this bundle:'
          : refsMode === 'png'
            ? 'Attach the crisp reference PNGs from `exports/agent-context/refs/` alongside this bundle:'
            : 'Attach each corresponding crisp reference PNG (`skill-redesign/cache/refs/<id>.png`) alongside this bundle:';
    lines.push(
      '',
      `### Target CoP Skills Metadata (${targetSkills.length})`,
      refAttachHint,
      '',
      '```json',
      JSON.stringify(compact, null, 2),
      '```',
    );
  }

  return `${lines.join('\n')}\n\n`;
}

export function resolvePreset(
  presetId,
  {
    rootDir = DEFAULT_ROOT,
    apparatus = null,
    skills = null,
    discipline = null,
    groups = null,
    limit = null,
    includeDone = false,
    allCatalog = false,
    refs = null,
    bundleFile = null,
  } = {},
) {
  const preset = PRESETS.find((p) => p.id === presetId);
  if (!preset) {
    throw new Error(
      `Unknown preset "${presetId}". Available presets: ${PRESETS.map((p) => p.id).join(', ')}`,
    );
  }

  let normalizedRefs = null;
  if (refs) {
    const mode = refs === true ? 'pdf' : String(refs).trim().toLowerCase();
    if (!VALID_REF_MODES.includes(mode)) {
      throw new Error(
        `Unknown --refs mode "${refs}". Valid modes: ${VALID_REF_MODES.join(', ')}`,
      );
    }
    normalizedRefs = mode;
  }

  let normalizedDiscipline = null;
  if (discipline) {
    const d = String(discipline).trim().toUpperCase();
    if (d !== 'MAG' && d !== 'WAG') {
      throw new Error(`Unknown discipline "${discipline}". Valid disciplines: MAG, WAG`);
    }
    normalizedDiscipline = d;
  }

  let normalizedGroups = null;
  if (groups && groups.length > 0) {
    normalizedGroups = new Set();
    for (const g of groups) {
      const n = Number(g);
      if (!Number.isInteger(n) || n < 1 || n > 6) {
        throw new Error(`Invalid element group "${g}". Expected integer 1-6.`);
      }
      normalizedGroups.add(n);
    }
  }

  let normalizedLimit = null;
  if (limit !== null && limit !== undefined) {
    const n = Number(limit);
    if (!Number.isInteger(n) || n < 1) {
      throw new Error(`Invalid --limit "${limit}". Expected positive integer.`);
    }
    normalizedLimit = n;
  }

  const normalizedApparatus = [];
  const validAppSet = new Set(SKILL_REDESIGN_APPARATUS);
  if (apparatus && apparatus.length > 0) {
    for (const raw of apparatus) {
      const code = raw.trim().toUpperCase();
      if (!code) continue;
      if (!validAppSet.has(code)) {
        throw new Error(
          `Unknown apparatus "${raw}". Valid apparatus: ${SKILL_REDESIGN_APPARATUS.join(', ')}`,
        );
      }
      if (!normalizedApparatus.includes(code)) normalizedApparatus.push(code);
    }
  }

  const targetSkills = [];
  const skillRefs = [];
  const catalog = loadCopCatalogIndex(rootDir);
  const overlaps = loadOverlaps(path.join(rootDir, 'skill-redesign'));
  const identicalAliasIds = new Set(overlaps.identical.map((p) => p.alias));
  const completedFiles = loadCompletedSkillFiles(rootDir);

  if (skills && skills.length > 0) {
    const missingSkills = [];
    const seenSkillIds = new Set();
    for (const rawId of skills) {
      const id = rawId.trim();
      if (!id || seenSkillIds.has(id)) continue;
      seenSkillIds.add(id);
      const entry = catalog.get(id);
      if (!entry) {
        missingSkills.push(id);
        continue;
      }
      targetSkills.push(entry);
    }
    if (missingSkills.length > 0) {
      throw new Error(
        `Unknown CoP skill ID(s): ${missingSkills.join(', ')} (not found in public/data/cop-{mag,wag}-2025.json).`,
      );
    }
    if (normalizedApparatus.length === 0) {
      for (const entry of targetSkills) {
        if (entry.apparatus && !normalizedApparatus.includes(entry.apparatus)) {
          normalizedApparatus.push(entry.apparatus);
        }
      }
    }
  } else if (
    normalizedRefs ||
    normalizedDiscipline ||
    normalizedGroups ||
    normalizedLimit !== null ||
    includeDone ||
    allCatalog
  ) {
    if (normalizedApparatus.length === 0 && !allCatalog) {
      throw new Error(
        '--refs (and catalog filters --discipline/--group/--limit) require --skills=<ids>, --apparatus=<codes>, or --all-catalog.',
      );
    }
    const appSet = normalizedApparatus.length > 0 ? new Set(normalizedApparatus) : null;
    const completedIds = includeDone ? new Set() : new Set(completedFiles.keys());
    for (const entry of catalog.values()) {
      if (appSet && !appSet.has(String(entry.apparatus).toUpperCase())) continue;
      if (normalizedDiscipline && String(entry.discipline).toUpperCase() !== normalizedDiscipline) continue;
      if (normalizedGroups && !normalizedGroups.has(Number(entry.elementGroup))) continue;
      if (!includeDone && completedIds.has(entry.id)) continue;
      if (!includeDone && identicalAliasIds.has(entry.id)) continue;
      if (!hasIllustratedRefFile(rootDir, entry)) continue;
      targetSkills.push(entry);
      if (normalizedLimit !== null && targetSkills.length >= normalizedLimit) break;
    }
    if (targetSkills.length === 0) {
      throw new Error('No matching illustrated CoP skills found for the selected filters.');
    }
  }

  // Attach verySimilar reuseHints and collect already-done partner JSONs to bundle
  const extraPartnerFiles = [];
  const extraPartnerSeen = new Set();
  const annotatedTargets = targetSkills.map((entry) => {
    const vsGroup = getVerySimilarGroup(entry.id, overlaps);
    if (!vsGroup) return entry;
    const donePartnerId = (vsGroup.done ?? []).find((id) => id !== entry.id && completedFiles.has(id));
    if (donePartnerId) {
      const partnerPath = completedFiles.get(donePartnerId);
      if (partnerPath && !extraPartnerSeen.has(partnerPath)) {
        extraPartnerSeen.add(partnerPath);
        extraPartnerFiles.push(partnerPath);
      }
      return { ...entry, _reuseHint: `${donePartnerId} (${partnerPath}) — ${vsGroup.diff}` };
    }
    const fallbackId = (vsGroup.mag ?? []).find((id) => id !== entry.id) ?? (vsGroup.wag ?? []).find((id) => id !== entry.id);
    if (fallbackId) {
      return { ...entry, _reuseHint: `${fallbackId} — ${vsGroup.diff}` };
    }
    return entry;
  });

  for (const entry of targetSkills) {
    const refRelPath = `skill-redesign/cache/refs/${entry.id}.png`;
    skillRefs.push({
      id: entry.id,
      refRelPath,
      refExists: fs.existsSync(path.join(rootDir, refRelPath)),
      originalRef: formatOriginalRef(entry.skillImagePath),
    });
  }

  const scopedApparatus = normalizedApparatus.length > 0 ? normalizedApparatus : null;
  const includeExamples = preset.includeAllExamples || Boolean(scopedApparatus);

  const familyPatterns = scopedApparatus
    ? scopedApparatus.map((code) => `skill-redesign/families/${code.toLowerCase()}_*_v{3,2}.json`)
    : ['skill-redesign/families/*_v{3,2}.json'];

  const examplePatterns = !includeExamples
    ? []
    : scopedApparatus
      ? scopedApparatus.map((code) => `skill-redesign/skills/**/*-${code}-*.json`)
      : ['skill-redesign/skills/**/*.json'];

  const specs = [
    ...SKILL_REDESIGN_CORE_FILES.slice(0, 7),
    ...familyPatterns,
    ...SKILL_REDESIGN_CORE_FILES.slice(7),
    ...examplePatterns,
    ...extraPartnerFiles,
  ];

  const { files, missing } = expandFileSpecs(rootDir, specs);
  if (missing.length > 0) {
    throw new Error(
      `Missing file(s) for preset "${presetId}":\n${missing.map((f) => `  - ${f}`).join('\n')}`,
    );
  }

  const defaultScopedName = scopedApparatus
    ? `${preset.id}-${scopedApparatus.map((c) => c.toLowerCase()).join('-')}.md`
    : preset.defaultFileName;
  const fileName = bundleFile ? resolveBundleFileName(bundleFile, '.md') : defaultScopedName;
  const bundleStem = fileName.replace(/\.(md|txt)$/i, '');
  const refsFileName = normalizedRefs === 'pdf' ? `${bundleStem}-refs.pdf` : null;
  const preamble = buildSkillRedesignPreamble({
    presetId: preset.id,
    apparatusList: scopedApparatus,
    targetSkills: annotatedTargets,
    includeExamples,
    refsMode: normalizedRefs,
    refsFileName,
  });

  return {
    preset,
    fileName,
    bundleStem,
    refsMode: normalizedRefs,
    refsFileName,
    files,
    preamble,
    apparatus: scopedApparatus,
    targetSkills,
    skillRefs,
  };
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

  const SKIP_PUBLIC_SUBDIRS = new Set(['public/cop-media', 'public/icons']);
  const walk = (relDir) => {
    const absDir = path.join(rootDir, relDir);
    if (!fs.existsSync(absDir)) return;
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!SKIP_PUBLIC_SUBDIRS.has(relPath)) walk(relPath);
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
      try {
        return sum + fs.statSync(absPath).size;
      } catch {
        return sum;
      }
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

const JS_TS_EXT_RE = /\.(ts|tsx|js|mjs|cjs)$/i;

/**
 * Fast regex-based extraction of top-level exported symbols
 * (`export type`, `export interface`, `export function`, `export const`, etc.).
 */
export function extractExportedSymbols(rawContent, relPath = '') {
  if (relPath && !JS_TS_EXT_RE.test(relPath)) {
    return [];
  }
  const normalized = rawContent.replace(/\r\n/g, '\n');
  const symbols = [];
  const seen = new Set();

  for (const line of normalized.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('export ')) continue;

    let label = null;
    let match = trimmed.match(/^export\s+(?:declare\s+)?(type|interface)\s+([A-Za-z0-9_$]+)/);
    if (match) {
      label = `${match[1]} ${match[2]}`;
    } else if ((match = trimmed.match(/^export\s+(?:default\s+)?(?:async\s+)?function\*?\s+([A-Za-z0-9_$]+)/))) {
      label = `function ${match[1]}`;
    } else if ((match = trimmed.match(/^export\s+(?:declare\s+)?(const|let|class|enum)\s+([A-Za-z0-9_$]+)/))) {
      label = `${match[1]} ${match[2]}`;
    } else if ((match = trimmed.match(/^export\s+default\s+([A-Za-z0-9_$]+)\s*;?$/))) {
      label = `default ${match[1]}`;
    }

    if (label && !seen.has(label)) {
      seen.add(label);
      symbols.push(label);
    }
  }

  return symbols;
}

function addLineNumbers(rawText) {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  // Preserve trailing newline without numbering an extra empty trailing line
  const hasTrailingNewline = rawText.endsWith('\n');
  const contentLines = hasTrailingNewline ? lines.slice(0, -1) : lines;
  const width = Math.max(3, String(contentLines.length).length);
  const numbered = contentLines.map((line, idx) => `${String(idx + 1).padStart(width, ' ')} | ${line}`);
  return numbered.join('\n') + '\n';
}

function langFromPath(relPath) {
  const ext = path.posix.extname(relPath).toLowerCase();
  if (ext === '.tsx') return 'tsx';
  if (ext === '.ts') return 'ts';
  if (ext === '.jsx') return 'jsx';
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') return 'js';
  if (ext === '.css') return 'css';
  if (ext === '.json') return 'json';
  if (ext === '.md') return 'markdown';
  if (ext === '.html') return 'html';
  if (ext === '.py') return 'python';
  if (ext === '.java') return 'java';
  return '';
}

function formatFileBlock(rootDir, relPath, { lineNumbers = false } = {}) {
  const absPath = path.join(rootDir, relPath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Listed export file does not exist: ${relPath}`);
  }
  const raw = fs.readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n');
  const lineCount = raw.length === 0 ? 0 : (raw.endsWith('\n') ? raw.split('\n').length - 1 : raw.split('\n').length);
  const header =
    `${'='.repeat(80)}\n` +
    `FILE: ${relPath} (lines 1-${lineCount})\n` +
    `${'='.repeat(80)}\n`;
  const normalizedBody = raw.endsWith('\n') ? raw : `${raw}\n`;
  const body = lineNumbers ? addLineNumbers(normalizedBody) : normalizedBody;
  return {
    relPath,
    lineCount,
    text: `${header}${body}\n`,
  };
}

function splitLargeFileBlock(rootDir, block, maxChunkBytes, { lineNumbers = false } = {}) {
  const absPath = path.join(rootDir, block.relPath);
  const rawLines = fs.readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n').split('\n');
  const lineWidth = Math.max(3, String(rawLines.length).length);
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
      const formattedLine = lineNumbers
        ? `${String(end + 1).padStart(lineWidth, ' ')} | ${rawLines[end]}`
        : rawLines[end];
      const lineWithNl = formattedLine + '\n';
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

function buildModuleChunks(rootDir, mod, { lineNumbers = false } = {}) {
  const blocks = mod.files.map((relPath) => formatFileBlock(rootDir, relPath, { lineNumbers }));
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
      const subBlocks = splitLargeFileBlock(rootDir, block, maxBodyBytes, { lineNumbers });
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

export function generateCatalog(modules, rootDir = DEFAULT_ROOT) {
  const totalFiles = modules.reduce((sum, m) => sum + m.files.length, 0);
  const totalBytes = modules.reduce((sum, m) => sum + m.totalBytes, 0);
  const rows = modules
    .map((m) => {
      const kb = (m.totalBytes / 1000).toFixed(1);
      return `| \`${m.id}\` | ${m.description} | ${m.files.length} | ${kb} KB | \`${m.keyPaths}\` |`;
    })
    .join('\n');

  const moduleSections = modules
    .map((m) => {
      const fileLines = m.files.map((relPath) => {
        const absPath = path.join(rootDir, relPath);
        let raw;
        try {
          raw = fs.readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n');
        } catch {
          return `- \`${relPath}\``;
        }
        const lineCount = raw.length === 0 ? 0 : (raw.endsWith('\n') ? raw.split('\n').length - 1 : raw.split('\n').length);
        const symbols = extractExportedSymbols(raw, relPath);
        const symbolSuffix = symbols.length > 0 ? `: ${symbols.map((s) => `\`${s}\``).join(', ')}` : '';
        return `- \`${relPath}\` (${lineCount} lines)${symbolSuffix}`;
      });
      return `### \`${m.id}\` — ${m.title}\n\n${fileLines.join('\n')}`;
    })
    .join('\n\n');

  return `# Kohei Agent Context — Module Catalog

Total: ${modules.length} modules, ${totalFiles} files (~${(totalBytes / 1000).toFixed(1)} KB raw).
- Export selected modules (250 KB chunks): \`node scripts/export-agent-context.mjs --only=<id1>,<id2>\`
- Export a single concatenated bundle: \`node scripts/export-agent-context.mjs --files=<path1>,<path2> [--bundle=<name.md|.txt>] [--line-numbers]\`
- Export multiple named bundles in one run (supports globs): \`node scripts/export-agent-context.mjs --block=<name1>.md:<path1,glob2> --block=<name2>.md:<path3> [--line-numbers]\`
- Export single-file Skill Redesign bundle for Gemini Chat / AI Studio: \`node scripts/export-agent-context.mjs --preset=skill-redesign [--apparatus=PH,HB] [--skills=cop-mag-PH-II.31]\` (or \`--preset=skill-redesign-full\` to include all verified examples)

| Module ID | Description | Files | Est. KB | Key paths |
| --- | --- | ---: | ---: | --- |
${rows}

## Module & File Index (with exported symbols)

${moduleSections}
`;
}

function generateReadme(outputs, selectedIds, allModuleIds, { bundleMode = false } = {}) {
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

  const sizeNote = bundleMode
    ? `Total size: ${(totalBytes / 1000).toFixed(1)} KB in ${outputs.length} single bundle.`
    : `Total size: ${(totalBytes / 1000).toFixed(1)} KB across ${outputs.length} files (each strictly <= 250.0 KB).`;

  return `# Kohei Agent Context Export

Generated: ${new Date().toISOString()}
Selected modules: ${selectionLabel}
${sizeNote}
See [CATALOG.md](CATALOG.md) for all available code modules and exported symbols, and [CATALOG_STATUS.md](CATALOG_STATUS.md) for the Skill Redesign done/pending & family map.

## Exported files

| Export file | Module | Size | Included source files |
| --- | --- | --- | --- |
${rows}
`;
}

function computeFence(body) {
  const matches = body.match(/`{3,}/g);
  if (!matches) return '```';
  const maxLen = matches.reduce((max, m) => Math.max(max, m.length), 3);
  return '`'.repeat(maxLen + 1);
}

function buildBundleContent(
  rootDir,
  matchedFiles,
  { isMarkdown = false, lineNumbers = false, preamble = '', partLabel = '' } = {},
) {
  const entries = matchedFiles.map((relPath) => {
    const absPath = path.join(rootDir, relPath);
    if (!fs.existsSync(absPath)) {
      throw new Error(`Listed export file does not exist: ${relPath}`);
    }
    const raw = fs.readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n');
    const lineCount = raw.length === 0 ? 0 : (raw.endsWith('\n') ? raw.split('\n').length - 1 : raw.split('\n').length);
    const normalizedBody = raw.endsWith('\n') ? raw : `${raw}\n`;
    const body = lineNumbers ? addLineNumbers(normalizedBody) : normalizedBody;
    return { relPath, lineCount, body };
  });

  const toc = entries.map((e) => `- ${e.relPath} (${e.lineCount} lines)`).join('\n');
  const header = isMarkdown
    ? `# Kohei Agent Context Bundle${partLabel}\n\n${preamble}## Included Files (${entries.length})\n\n${toc}\n\n`
    : `KOHEI AGENT CONTEXT BUNDLE${partLabel}\n${preamble ? `${preamble}\n` : ''}Files (${entries.length}):\n${toc}\n\n`;

  const sections = entries
    .map((e) => {
      if (isMarkdown) {
        const lang = langFromPath(e.relPath);
        const fence = computeFence(e.body);
        return `=== ${e.relPath} ===\n${fence}${lang}\n${e.body}${fence}\n`;
      }
      return `=== ${e.relPath} ===\n${e.body}`;
    })
    .join('\n');

  return `${header}${sections}`;
}

function buildSplitBundleChunks(
  rootDir,
  matchedFiles,
  { fileName, isMarkdown = false, lineNumbers = false, preamble = '', maxBytes } = {},
) {
  const ext = isMarkdown ? '.md' : '.txt';
  const stem = fileName.replace(/\.(md|txt)$/i, '');

  const singleContent = buildBundleContent(rootDir, matchedFiles, {
    isMarkdown,
    lineNumbers,
    preamble,
  });
  const singleBytes = Buffer.byteLength(singleContent, 'utf8');
  if (!maxBytes || singleBytes <= maxBytes) {
    return [
      {
        fileName,
        partLabel: '',
        bytes: singleBytes,
        files: matchedFiles,
        content: singleContent,
      },
    ];
  }

  const groups = [];
  let current = [];
  for (const relPath of matchedFiles) {
    const candidate = [...current, relPath];
    const isFirst = groups.length === 0;
    const candidateContent = buildBundleContent(rootDir, candidate, {
      isMarkdown,
      lineNumbers,
      preamble: isFirst ? preamble : '',
      partLabel: ' (Part 99/99)',
    });
    const candidateBytes = Buffer.byteLength(candidateContent, 'utf8');
    if (current.length > 0 && candidateBytes > maxBytes) {
      groups.push(current);
      current = [relPath];
    } else {
      current = candidate;
    }
  }
  if (current.length > 0) groups.push(current);

  return groups.map((groupFiles, idx) => {
    const partLabel = groups.length > 1 ? ` (Part ${idx + 1}/${groups.length})` : '';
    const partFileName = groups.length > 1 ? `${stem}-part${idx + 1}${ext}` : fileName;
    const content = buildBundleContent(rootDir, groupFiles, {
      isMarkdown,
      lineNumbers,
      preamble: idx === 0 ? preamble : '',
      partLabel,
    });
    return {
      fileName: partFileName,
      partLabel,
      bytes: Buffer.byteLength(content, 'utf8'),
      files: groupFiles,
      content,
    };
  });
}

function syncCatalogStatus(rootDir, outDir) {
  const srcPath = path.join(rootDir, 'skill-redesign', 'CATALOG_STATUS.md');
  if (!fs.existsSync(srcPath)) return null;
  const destPath = path.join(outDir, 'CATALOG_STATUS.md');
  fs.copyFileSync(srcPath, destPath);
  return destPath;
}

function deleteExistingOutputs(outDir) {
  if (!fs.existsSync(outDir)) return [];
  const deleted = [];
  for (const entry of fs.readdirSync(outDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name === 'refs') {
        fs.rmSync(path.join(outDir, entry.name), { recursive: true, force: true });
      }
      continue;
    }
    if (entry.name.endsWith('.txt')) {
      fs.unlinkSync(path.join(outDir, entry.name));
      deleted.push(entry.name);
    } else if (
      entry.name.endsWith('.pdf') ||
      (entry.name.endsWith('.md') &&
        entry.name !== 'README.md' &&
        entry.name !== 'CATALOG.md' &&
        entry.name !== 'CATALOG_STATUS.md')
    ) {
      fs.unlinkSync(path.join(outDir, entry.name));
    }
  }
  return deleted;
}

function resolveBundleFileName(rawName, defaultExt = '.txt') {
  const base = path.basename(rawName.trim());
  return /\.(md|txt)$/i.test(base) ? base : `${base}${defaultExt}`;
}

function parseBlockSpec(rawValue) {
  const colonIdx = rawValue.indexOf(':');
  if (colonIdx === -1) {
    throw new Error(`Invalid --block value "${rawValue}": expected <bundle>:<path1,path2>`);
  }
  const rawName = rawValue.slice(0, colonIdx).trim();
  if (!rawName) {
    throw new Error(`Invalid --block value "${rawValue}": bundle name cannot be empty`);
  }
  const rawFiles = rawValue.slice(colonIdx + 1);
  const blockFiles = splitTopLevelCommas(rawFiles)
    .map((f) => normalizeRelPath(f.trim()))
    .filter(Boolean);
  if (blockFiles.length === 0) {
    throw new Error(`Invalid --block value "${rawValue}": file list cannot be empty`);
  }
  return {
    fileName: resolveBundleFileName(rawName, '.md'),
    files: blockFiles,
  };
}

export function exportContext({
  rootDir = DEFAULT_ROOT,
  outDir = DEFAULT_OUT_DIR,
  only = null,
  files = null,
  bundle = false,
  bundleFile = null,
  blocks = null,
  preset = null,
  apparatus = null,
  skills = null,
  discipline = null,
  groups = null,
  limit = null,
  includeDone = false,
  allCatalog = false,
  refs = null,
  maxKb = null,
  lineNumbers = false,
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
    fs.writeFileSync(catalogPath, generateCatalog(modules, rootDir), 'utf8');
    const catalogStatusPath = syncCatalogStatus(rootDir, outDir);
    return { ok: true, catalogPath, catalogStatusPath, modules, outputs: [] };
  }

  if (preset) {
    if ((blocks && blocks.length > 0) || (files && files.length > 0) || (only && only.length > 0)) {
      throw new Error('Cannot combine --preset with --only, --files, or --block in the same invocation.');
    }

    let maxBytes = null;
    if (maxKb !== null && maxKb !== undefined) {
      const n = Number(maxKb);
      if (!Number.isFinite(n) || n < 50) {
        throw new Error(`Invalid --max-kb "${maxKb}". Expected a number >= 50 (e.g. --max-kb=250).`);
      }
      maxBytes = Math.round(n * 1000);
    }

    const resolved = resolvePreset(preset, {
      rootDir,
      apparatus,
      skills,
      discipline,
      groups,
      limit,
      includeDone,
      allCatalog,
      refs,
      bundleFile,
    });
    const isMarkdown = resolved.fileName.toLowerCase().endsWith('.md');

    fs.mkdirSync(outDir, { recursive: true });
    const deletedTxt = deleteExistingOutputs(outDir);

    const chunks = buildSplitBundleChunks(rootDir, resolved.files, {
      fileName: resolved.fileName,
      isMarkdown,
      lineNumbers,
      preamble: resolved.preamble,
      maxBytes,
    });
    const outputs = chunks.map((chunk) => {
      fs.writeFileSync(path.join(outDir, chunk.fileName), chunk.content, 'utf8');
      return {
        ...chunk,
        moduleId: `preset:${resolved.preset.id}`,
        moduleTitle: resolved.preset.title,
      };
    });

    const knownIds = modules.map((m) => m.id);
    fs.writeFileSync(path.join(outDir, 'CATALOG.md'), generateCatalog(modules, rootDir), 'utf8');
    syncCatalogStatus(rootDir, outDir);
    fs.writeFileSync(
      path.join(outDir, 'README.md'),
      generateReadme(outputs, [`preset:${resolved.preset.id}`], knownIds, { bundleMode: true }),
      'utf8',
    );

    return {
      ok: true,
      modules,
      selectedIds: [`preset:${resolved.preset.id}`],
      deletedTxt,
      outputs,
      uncategorized,
      duplicates,
      presetMeta: {
        id: resolved.preset.id,
        bundleStem: resolved.bundleStem,
        refsMode: resolved.refsMode,
        refsFileName: resolved.refsFileName,
        apparatus: resolved.apparatus,
        targetSkills: resolved.targetSkills,
        skillRefs: resolved.skillRefs,
      },
    };
  }

  if (
    (apparatus && apparatus.length > 0) ||
    (skills && skills.length > 0) ||
    refs ||
    discipline ||
    (groups && groups.length > 0) ||
    limit !== null ||
    includeDone ||
    allCatalog
  ) {
    throw new Error('--apparatus, --skills, --refs, and catalog filters require --preset (e.g. --preset=skill-redesign).');
  }

  if (blocks && blocks.length > 0) {
    if (bundle || bundleFile || (files && files.length > 0)) {
      throw new Error('Cannot combine --block with --files or --bundle in the same invocation.');
    }

    // Validate duplicate resolved bundle paths and missing files before writing anything
    const seenOutputPaths = new Map();
    const missingFiles = [];
    const seenMissing = new Set();
    const resolvedBlocks = [];

    for (const block of blocks) {
      const fileName = resolveBundleFileName(block.fileName, '.md');
      const outPath = path.join(outDir, fileName);
      const outKey = process.platform === 'win32' ? outPath.toLowerCase() : outPath;
      if (seenOutputPaths.has(outKey)) {
        throw new Error(`Duplicate --block output bundle path: ${fileName}`);
      }
      seenOutputPaths.set(outKey, fileName);

      const expanded = expandFileSpecs(rootDir, block.files);
      for (const m of expanded.missing) {
        if (!seenMissing.has(m)) {
          seenMissing.add(m);
          missingFiles.push(m);
        }
      }
      if (expanded.files.length === 0 && expanded.missing.length === 0) {
        throw new Error(`Block "${fileName}" has an empty file list.`);
      }
      resolvedBlocks.push({ fileName, files: expanded.files });
    }

    if (missingFiles.length > 0) {
      throw new Error(
        `Missing file(s) requested in --block:\n${missingFiles.map((f) => `  - ${f}`).join('\n')}`,
      );
    }

    fs.mkdirSync(outDir, { recursive: true });
    const deletedTxt = deleteExistingOutputs(outDir);

    const outputs = resolvedBlocks.map((block) => {
      const isMarkdown = block.fileName.toLowerCase().endsWith('.md');
      const content = buildBundleContent(rootDir, block.files, { isMarkdown, lineNumbers });
      const outPath = path.join(outDir, block.fileName);
      fs.writeFileSync(outPath, content, 'utf8');
      const bytes = Buffer.byteLength(content, 'utf8');
      return {
        fileName: block.fileName,
        partLabel: '',
        bytes,
        files: block.files,
        content,
        moduleId: 'block',
        moduleTitle: 'Context Block',
      };
    });

    const knownIds = modules.map((m) => m.id);
    fs.writeFileSync(path.join(outDir, 'CATALOG.md'), generateCatalog(modules, rootDir), 'utf8');
    syncCatalogStatus(rootDir, outDir);
    fs.writeFileSync(
      path.join(outDir, 'README.md'),
      generateReadme(outputs, ['block'], knownIds, { bundleMode: true }),
      'utf8',
    );

    return {
      ok: true,
      modules,
      selectedIds: ['block'],
      deletedTxt,
      outputs,
      uncategorized,
      duplicates,
    };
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

  const selectedSet = new Set(selectedIds);
  const selectedModules = modules.filter((m) => selectedSet.has(m.id));
  const fileQueries =
    files && files.length > 0
      ? [...new Set(files.map((f) => f.replace(/\\/g, '/').trim()).filter(Boolean))]
      : null;

  const useBundleMode = Boolean(bundle || bundleFile || fileQueries);

  if (useBundleMode) {
    const matchedFiles = [];
    const seenFiles = new Set();
    const matchedQueries = new Set();

    for (const mod of selectedModules) {
      for (const filePath of mod.files) {
        if (fileQueries) {
          let hitAny = false;
          for (const q of fileQueries) {
            const hit =
              filePath === q ||
              filePath.endsWith(`/${q}`) ||
              path.posix.basename(filePath) === q;
            if (hit) {
              matchedQueries.add(q);
              hitAny = true;
            }
          }
          if (!hitAny) continue;
        }
        if (!seenFiles.has(filePath)) {
          seenFiles.add(filePath);
          matchedFiles.push(filePath);
        }
      }
    }

    if (fileQueries) {
      const stillUnmatched = fileQueries.filter((q) => !matchedQueries.has(q));
      if (stillUnmatched.length > 0 && !(only && only.length > 0)) {
        const expanded = expandFileSpecs(rootDir, stillUnmatched);
        for (const relPath of expanded.files) {
          if (!seenFiles.has(relPath)) {
            seenFiles.add(relPath);
            matchedFiles.push(relPath);
          }
        }
        const missingSet = new Set(expanded.missing);
        for (const q of stillUnmatched) {
          if (!missingSet.has(normalizeRelPath(q))) {
            matchedQueries.add(q);
          }
        }
      }
      const unmatched = fileQueries.filter((q) => !matchedQueries.has(q));
      if (unmatched.length > 0) {
        throw new Error(`No exported block contains file(s): ${unmatched.join(', ')}`);
      }
    }

    let maxBytes = null;
    if (maxKb !== null && maxKb !== undefined) {
      const n = Number(maxKb);
      if (!Number.isFinite(n) || n < 50) {
        throw new Error(`Invalid --max-kb "${maxKb}". Expected a number >= 50 (e.g. --max-kb=250).`);
      }
      maxBytes = Math.round(n * 1000);
    }

    const fileName = bundleFile ? resolveBundleFileName(bundleFile, '.txt') : 'bundle.txt';
    const isMarkdown = fileName.toLowerCase().endsWith('.md');

    fs.mkdirSync(outDir, { recursive: true });
    const deletedTxt = deleteExistingOutputs(outDir);

    const chunks = buildSplitBundleChunks(rootDir, matchedFiles, {
      fileName,
      isMarkdown,
      lineNumbers,
      maxBytes,
    });
    const outputs = chunks.map((chunk) => {
      fs.writeFileSync(path.join(outDir, chunk.fileName), chunk.content, 'utf8');
      return {
        ...chunk,
        moduleId: selectedIds.length === 1 ? selectedIds[0] : 'bundle',
        moduleTitle: 'Single Context Bundle',
      };
    });

    fs.writeFileSync(path.join(outDir, 'CATALOG.md'), generateCatalog(modules, rootDir), 'utf8');
    syncCatalogStatus(rootDir, outDir);
    fs.writeFileSync(
      path.join(outDir, 'README.md'),
      generateReadme(outputs, selectedIds, knownIds, { bundleMode: true }),
      'utf8',
    );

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

  fs.mkdirSync(outDir, { recursive: true });
  const deletedTxt = deleteExistingOutputs(outDir);

  const outputs = [];
  for (const mod of selectedModules) {
    const chunks = buildModuleChunks(rootDir, mod, { lineNumbers });
    for (const chunk of chunks) {
      fs.writeFileSync(path.join(outDir, chunk.fileName), chunk.content, 'utf8');
      outputs.push({
        ...chunk,
        moduleId: mod.id,
        moduleTitle: mod.title,
      });
    }
  }

  fs.writeFileSync(path.join(outDir, 'CATALOG.md'), generateCatalog(modules, rootDir), 'utf8');
  syncCatalogStatus(rootDir, outDir);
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

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Exports crisp CoP reference images for a skill-redesign preset run:
 *   - 'pdf' (default): 1 single multi-page A4 landscape PDF (`<stem>-refs.pdf`)
 *   - 'sheets': compact 2x2 PNG contact sheets under `<outDir>/refs/`
 *   - 'png': individual crisp 900px PNGs under `<outDir>/refs/`
 */
export async function exportPresetRefs({
  rootDir = DEFAULT_ROOT,
  outDir = DEFAULT_OUT_DIR,
  targetSkills = [],
  bundleStem = 'skill-redesign',
  mode = 'pdf',
  perPage = null,
  silent = false,
} = {}) {
  if (!VALID_REF_MODES.includes(mode)) {
    throw new Error(`Unknown --refs mode "${mode}". Valid modes: ${VALID_REF_MODES.join(', ')}`);
  }
  if (!targetSkills || targetSkills.length === 0) {
    throw new Error('No target skills to export reference images for.');
  }

  const prepModPath = path.join(
    rootDir,
    '.agents',
    'skills',
    'kohei-skill-redesign',
    'scripts',
    'prep-references.mjs',
  );
  if (!fs.existsSync(prepModPath)) {
    throw new Error(`Missing reference preprocessor script: ${prepModPath}`);
  }
  const prepMod = await import(pathToFileURL(prepModPath).href);
  const resultsMap = await prepMod.ensurePreppedRefs(targetSkills, { force: false, silent });

  const catalogById = new Map(targetSkills.map((s) => [s.id, s]));
  const records = targetSkills.map((s) => resultsMap.get(s.id)).filter(Boolean);
  const okRecords = records.filter((r) => r.refStatus === 'ok' && r.outRel);
  const skipped = records.filter((r) => r.refStatus !== 'ok');

  if (okRecords.length === 0) {
    throw new Error('All selected target skills were skipped (missing or shorthand-only references).');
  }

  fs.mkdirSync(outDir, { recursive: true });
  const exportedFiles = [];

  if (mode === 'pdf') {
    const cardsPerPage = perPage ?? 2;
    const { chromium } = await import('playwright');
    const pages = [];
    for (let i = 0; i < okRecords.length; i += cardsPerPage) {
      pages.push(okRecords.slice(i, i + cardsPerPage));
    }
    const cols = cardsPerPage >= 4 ? 2 : 1;
    const imgMaxH = cardsPerPage === 1 ? '156mm' : cardsPerPage === 2 ? '70mm' : '66mm';

    const sectionsHtml = pages
      .map((chunk, idx) => {
        const cardsHtml = chunk
          .map((rec) => {
            const cat = catalogById.get(rec.id) ?? {};
            const pngPath = path.join(rootDir, rec.outRel);
            const dataUri = `data:image/png;base64,${fs.readFileSync(pngPath).toString('base64')}`;
            const diff = cat.difficultyLetter
              ? `${cat.difficultyLetter} (${cat.difficultyValue})`
              : cat.difficultyValue != null
                ? `${cat.difficultyValue}`
                : '';
            const metaParts = [
              `${rec.discipline} ${rec.apparatus}`.trim(),
              cat.elementGroup ? `Gr.${cat.elementGroup}` : '',
              diff,
              rec.detectedRowCount > 1 ? `${rec.detectedRowCount} rows` : '',
            ].filter(Boolean);
            return `
              <div class="card">
                <div class="card-head">
                  <div class="id-row"><strong>${escapeHtml(rec.id)}</strong> <span class="meta">${escapeHtml(metaParts.join(' · '))}</span></div>
                  <div class="name">${escapeHtml(rec.nameEn)}</div>
                </div>
                <div class="stage"><img src="${dataUri}" alt="${escapeHtml(rec.id)}" /></div>
              </div>`;
          })
          .join('\n');

        return `
          <section class="page">
            <div class="hdr">
              <span>Kohei CoP Skill References (${idx + 1}/${pages.length})</span>
              <span>${escapeHtml(chunk.map((r) => r.id).join(' · '))}</span>
            </div>
            <div class="grid cols-${cols}">${cardsHtml}</div>
          </section>`;
      })
      .join('\n');

    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4 landscape; margin: 8mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; color: #1a1715; background: #fff; }
  .page { width: 281mm; height: 194mm; display: flex; flex-direction: column; break-after: page; page-break-after: always; }
  .page:last-child { break-after: auto; page-break-after: auto; }
  .hdr { display: flex; justify-content: space-between; font-size: 9pt; font-weight: 700; color: #4b443c; border-bottom: 1px solid #d7cfc2; padding-bottom: 2.5mm; margin-bottom: 3mm; }
  .grid { flex: 1; display: grid; gap: 3.5mm; min-height: 0; }
  .grid.cols-1 { grid-template-columns: 1fr; }
  .grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .card { border: 1px solid #cfc4b2; border-radius: 2.5mm; padding: 2.5mm 3mm; display: flex; flex-direction: column; gap: 2mm; overflow: hidden; background: #fff; }
  .card-head { border-bottom: 1px solid #ece5d9; padding-bottom: 1.5mm; }
  .id-row strong { font-size: 10pt; }
  .meta { font-family: ui-monospace, monospace; font-size: 8.5pt; color: #5b5248; margin-left: 4px; }
  .name { font-size: 8.5pt; color: #363029; margin-top: 1px; line-height: 1.25; }
  .stage { flex: 1; display: flex; align-items: center; justify-content: center; min-height: 0; }
  .stage img { max-width: 100%; max-height: ${imgMaxH}; object-fit: contain; display: block; }
</style>
</head>
<body>${sectionsHtml}</body>
</html>`;

    const pdfName = `${bundleStem}-refs.pdf`;
    const pdfPath = path.join(outDir, pdfName);
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1200, height: 850 } });
      await page.setContent(html, { waitUntil: 'load' });
      await page.pdf({
        path: pdfPath,
        format: 'A4',
        landscape: true,
        printBackground: true,
        preferCSSPageSize: true,
      });
    } finally {
      await browser.close();
    }
    exportedFiles.push({
      relPath: pdfName,
      bytes: fs.statSync(pdfPath).size,
      skillCount: okRecords.length,
      pageCount: pages.length,
    });
  } else if (mode === 'sheets') {
    const sheetsDir = path.join(outDir, 'refs');
    const sheetPaths = await prepMod.buildReferenceSheets(okRecords, {
      sheetsOutDir: sheetsDir,
      prefix: `${bundleStem}-refs`,
      perSheet: perPage ?? 4,
      silent,
    });
    for (const sp of sheetPaths) {
      exportedFiles.push({
        relPath: normalizeRelPath(path.relative(outDir, sp)),
        bytes: fs.statSync(sp).size,
        skillCount: okRecords.length,
      });
    }
  } else if (mode === 'png') {
    const refsOutDir = path.join(outDir, 'refs');
    fs.mkdirSync(refsOutDir, { recursive: true });
    for (const rec of okRecords) {
      const srcAbs = path.join(rootDir, rec.outRel);
      const destName = `${rec.id}.png`;
      const destAbs = path.join(refsOutDir, destName);
      fs.copyFileSync(srcAbs, destAbs);
      exportedFiles.push({
        relPath: `refs/${destName}`,
        bytes: fs.statSync(destAbs).size,
        skillCount: 1,
      });
    }
  }

  const readmePath = path.join(outDir, 'README.md');
  if (fs.existsSync(readmePath)) {
    const refRows = exportedFiles
      .map((f) => {
        const kb = (f.bytes / 1000).toFixed(1);
        const detail = f.pageCount
          ? `${f.skillCount} skill(s) across ${f.pageCount} page(s)`
          : `${f.skillCount} skill(s)`;
        return `| [\`${f.relPath}\`](${f.relPath}) | \`refs:${mode}\` | ${kb} KB | ${detail} |`;
      })
      .join('\n');
    const section = `\n## Exported reference images (${okRecords.length} ok, ${skipped.length} skipped)\n\n| Reference file | Format | Size | Coverage |\n| --- | --- | ---: | --- |\n${refRows}\n`;
    fs.appendFileSync(readmePath, section, 'utf8');
  }

  return {
    mode,
    exportedFiles,
    okCount: okRecords.length,
    skippedCount: skipped.length,
    skippedIds: skipped.map((s) => `${s.id} (${s.refStatus})`),
  };
}

function parseCliArgs(argv) {
  let checkOnly = false;
  let catalogOnly = false;
  let all = false;
  let bundle = false;
  let bundleFile = null;
  let lineNumbers = false;
  let preset = null;
  let discipline = null;
  let limit = null;
  let maxKb = null;
  let includeDone = false;
  let allCatalog = false;
  let refs = null;
  let refsPerPage = null;
  const only = [];
  const files = [];
  const blocks = [];
  const apparatus = [];
  const skills = [];
  const groups = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--check') {
      checkOnly = true;
    } else if (arg === '--catalog') {
      catalogOnly = true;
    } else if (arg === '--all') {
      all = true;
    } else if (arg === '--bundle') {
      bundle = true;
    } else if (arg.startsWith('--bundle=')) {
      const value = arg.slice('--bundle='.length).trim();
      if (!value) throw new Error('Missing filename after --bundle=');
      bundle = true;
      bundleFile = value;
    } else if (arg.startsWith('--preset=')) {
      const value = arg.slice('--preset='.length).trim();
      if (!value) throw new Error('Missing preset name after --preset=');
      preset = value;
    } else if (arg === '--preset') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        throw new Error('Missing value after --preset');
      }
      preset = next.trim();
      i += 1;
    } else if (arg.startsWith('--apparatus=')) {
      const value = arg.slice('--apparatus='.length);
      for (const a of value.split(',').map((s) => s.trim()).filter(Boolean)) {
        apparatus.push(a);
      }
    } else if (arg === '--apparatus') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        throw new Error('Missing value after --apparatus');
      }
      for (const a of next.split(',').map((s) => s.trim()).filter(Boolean)) {
        apparatus.push(a);
      }
      i += 1;
    } else if (arg.startsWith('--skills=') || arg.startsWith('--skill=')) {
      const value = arg.slice(arg.indexOf('=') + 1);
      for (const s of value.split(',').map((v) => v.trim()).filter(Boolean)) {
        skills.push(s);
      }
    } else if (arg === '--skills' || arg === '--skill') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        throw new Error(`Missing value after ${arg}`);
      }
      for (const s of next.split(',').map((v) => v.trim()).filter(Boolean)) {
        skills.push(s);
      }
      i += 1;
    } else if (arg === '--refs') {
      refs = 'pdf';
    } else if (arg.startsWith('--refs=')) {
      const value = arg.slice('--refs='.length).trim();
      if (!value) throw new Error('Missing format after --refs=');
      refs = value;
    } else if (arg.startsWith('--refs-per-page=')) {
      const value = Number(arg.slice('--refs-per-page='.length).trim());
      if (!Number.isInteger(value) || value < 1 || value > 4) {
        throw new Error('Invalid --refs-per-page value (expected 1, 2, or 4).');
      }
      refsPerPage = value;
    } else if (arg === '--refs-per-page') {
      const next = Number(argv[i + 1]);
      if (!Number.isInteger(next) || next < 1 || next > 4) {
        throw new Error('Invalid --refs-per-page value (expected 1, 2, or 4).');
      }
      refsPerPage = next;
      i += 1;
    } else if (arg.startsWith('--discipline=')) {
      discipline = arg.slice('--discipline='.length).trim();
    } else if (arg === '--discipline') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) throw new Error('Missing value after --discipline');
      discipline = next.trim();
      i += 1;
    } else if (arg.startsWith('--group=') || arg.startsWith('--groups=')) {
      const value = arg.slice(arg.indexOf('=') + 1);
      for (const g of value.split(',').map((v) => v.trim()).filter(Boolean)) {
        groups.push(g);
      }
    } else if (arg === '--group' || arg === '--groups') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) throw new Error(`Missing value after ${arg}`);
      for (const g of next.split(',').map((v) => v.trim()).filter(Boolean)) {
        groups.push(g);
      }
      i += 1;
    } else if (arg.startsWith('--limit=')) {
      limit = Number(arg.slice('--limit='.length).trim());
    } else if (arg === '--limit') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) throw new Error('Missing value after --limit');
      limit = Number(next.trim());
      i += 1;
    } else if (arg.startsWith('--max-kb=')) {
      maxKb = Number(arg.slice('--max-kb='.length).trim());
    } else if (arg === '--max-kb') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) throw new Error('Missing value after --max-kb');
      maxKb = Number(next.trim());
      i += 1;
    } else if (arg === '--include-done') {
      includeDone = true;
    } else if (arg === '--all-catalog') {
      allCatalog = true;
    } else if (arg.startsWith('--block=')) {
      const value = arg.slice('--block='.length);
      blocks.push(parseBlockSpec(value));
    } else if (arg === '--line-numbers' || arg === '--lines' || arg === '-n') {
      lineNumbers = true;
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
      for (const f of splitTopLevelCommas(value).map((s) => s.trim()).filter(Boolean)) {
        files.push(f);
      }
    } else if (arg === '--files' || arg === '--file') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        throw new Error(`Missing value after ${arg}`);
      }
      for (const f of splitTopLevelCommas(next).map((s) => s.trim()).filter(Boolean)) {
        files.push(f);
      }
      i += 1;
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      only.push(arg.trim());
    }
  }

  if (blocks.length > 0 && (bundle || bundleFile || files.length > 0)) {
    throw new Error('Cannot combine --block with --files or --bundle in the same invocation.');
  }

  if (preset && (blocks.length > 0 || files.length > 0 || only.length > 0)) {
    throw new Error('Cannot combine --preset with --only, --files, or --block in the same invocation.');
  }

  return {
    checkOnly,
    catalogOnly,
    bundle,
    bundleFile,
    lineNumbers,
    preset,
    discipline,
    limit,
    maxKb,
    includeDone,
    allCatalog,
    refs,
    refsPerPage,
    apparatus: apparatus.length === 0 ? null : apparatus,
    skills: skills.length === 0 ? null : skills,
    groups: groups.length === 0 ? null : groups,
    only: all || only.length === 0 ? null : only,
    files: all || files.length === 0 ? null : files,
    blocks: blocks.length === 0 ? null : blocks,
  };
}

async function main() {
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
    const statusSuffix = result.catalogStatusPath
      ? ` + ${path.relative(DEFAULT_ROOT, result.catalogStatusPath)}`
      : '';
    console.log(`Wrote ${path.relative(DEFAULT_ROOT, result.catalogPath)}${statusSuffix} (${result.modules.length} modules).`);
    return;
  }

  let result;
  try {
    result = exportContext({
      only: parsed.only,
      files: parsed.files,
      bundle: parsed.bundle,
      bundleFile: parsed.bundleFile,
      blocks: parsed.blocks,
      preset: parsed.preset,
      apparatus: parsed.apparatus,
      skills: parsed.skills,
      discipline: parsed.discipline,
      groups: parsed.groups,
      limit: parsed.limit,
      maxKb: parsed.maxKb,
      includeDone: parsed.includeDone,
      allCatalog: parsed.allCatalog,
      refs: parsed.refs,
      lineNumbers: parsed.lineNumbers,
    });
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }

  const hasStatus = fs.existsSync(path.join(DEFAULT_OUT_DIR, 'CATALOG_STATUS.md'));
  console.log(
    `Exported ${result.outputs.length} file(s) + README.md + CATALOG.md${hasStatus ? ' + CATALOG_STATUS.md' : ''} to exports/agent-context/ (removed ${result.deletedTxt.length} stale .txt file(s))`,
  );
  for (const o of result.outputs) {
    const warn = !parsed.preset && o.bytes > MAX_BYTES ? '  [>250 KB]' : '';
    const estTokens = Math.round(o.bytes / 4000);
    const tokNote = parsed.preset ? `  (~${estTokens}k tok)` : '';
    console.log(
      `  ${o.fileName.padEnd(36)} ${(o.bytes / 1000).toFixed(1).padStart(6)} KB  (${o.files.length} files)${tokNote}${warn}`,
    );
  }

  if (parsed.refs && result.presetMeta) {
    let refResult;
    try {
      refResult = await exportPresetRefs({
        rootDir: DEFAULT_ROOT,
        outDir: DEFAULT_OUT_DIR,
        targetSkills: result.presetMeta.targetSkills,
        bundleStem: result.presetMeta.bundleStem,
        mode: result.presetMeta.refsMode,
        perPage: parsed.refsPerPage,
      });
    } catch (err) {
      console.error(err.message);
      process.exit(1);
    }

    console.log(
      `\nExported reference images (${refResult.mode}: ${refResult.okCount} ok, ${refResult.skippedCount} skipped):`,
    );
    for (const f of refResult.exportedFiles) {
      const detail = f.pageCount
        ? `(${f.skillCount} skills, ${f.pageCount} pages)`
        : `(${f.skillCount} skill(s))`;
      console.log(
        `  ${f.relPath.padEnd(36)} ${(f.bytes / 1000).toFixed(1).padStart(6)} KB  ${detail}`,
      );
    }
    if (refResult.skippedIds.length > 0) {
      console.log(`  Skipped: ${refResult.skippedIds.join(', ')}`);
    }
  } else if (result.presetMeta?.skillRefs?.length > 0) {
    const missingRefs = result.presetMeta.skillRefs.filter((r) => !r.refExists);
    console.log(
      '\nTip: add --refs (1 PDF), --refs=sheets (2x2 PNG sheets), or --refs=png to export the reference images automatically.',
    );
    for (const ref of result.presetMeta.skillRefs.slice(0, 12)) {
      const status = ref.refExists ? 'ready' : 'not cached yet';
      console.log(`  - ${ref.refRelPath} (${status}; original: ${ref.originalRef ?? 'n/a'})`);
    }
    if (result.presetMeta.skillRefs.length > 12) {
      console.log(`  ... (${result.presetMeta.skillRefs.length - 12} more)`);
    }
    if (missingRefs.length > 0 && missingRefs.length <= 12) {
      const ids = missingRefs.map((r) => r.id).join(',');
      console.log(
        `\nOr pre-cache PNGs only with:\n  node .agents/skills/kohei-skill-redesign/scripts/prep-references.mjs --skill ${ids}`,
      );
    }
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
  await main();
}
