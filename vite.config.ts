import fs from 'fs'
import path from 'path'
import { createHash } from 'crypto'
import { loadEnv, type Plugin, type PluginOption } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

const INCREMENTAL_PUBLIC_DIR = 'cop-media';

interface FileMeta {
  size: number;
  mtimeMs: number;
  atime: Date;
  mtime: Date;
}

function collectFileMeta(rootDir: string): Map<string, FileMeta> {
  const out = new Map<string, FileMeta>();
  if (!fs.existsSync(rootDir)) return out;
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    const abs = rel ? path.join(rootDir, rel) : rootDir;
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      const nextRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        stack.push(nextRel);
      } else {
        const st = fs.statSync(path.join(abs, entry.name));
        out.set(nextRel, { size: st.size, mtimeMs: st.mtimeMs, atime: st.atime, mtime: st.mtime });
      }
    }
  }
  return out;
}

function pruneEmptyDirs(dir: string, keepRoot: boolean): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      pruneEmptyDirs(path.join(dir, entry.name), false);
    }
  }
  if (!keepRoot && fs.readdirSync(dir).length === 0) {
    fs.rmdirSync(dir);
  }
}

/**
 * Incrementally syncs `srcDir` into `destDir` (comparing exact relative paths, byte size, and mtime)
 * so thousands of static CoP SVGs are not deleted and re-copied on every build.
 */
function syncDirIncremental(srcDir: string, destDir: string): void {
  const srcFiles = collectFileMeta(srcDir);
  const destFiles = collectFileMeta(destDir);
  fs.mkdirSync(destDir, { recursive: true });

  let removedAny = false;
  for (const rel of destFiles.keys()) {
    if (!srcFiles.has(rel)) {
      fs.rmSync(path.join(destDir, rel), { force: true });
      removedAny = true;
    }
  }
  if (removedAny) pruneEmptyDirs(destDir, true);

  for (const [rel, srcMeta] of srcFiles.entries()) {
    const destMeta = destFiles.get(rel);
    if (destMeta && destMeta.size === srcMeta.size && Math.abs(destMeta.mtimeMs - srcMeta.mtimeMs) <= 10) {
      continue;
    }
    const destFile = path.join(destDir, rel);
    fs.mkdirSync(path.dirname(destFile), { recursive: true });
    fs.copyFileSync(path.join(srcDir, rel), destFile);
    fs.utimesSync(destFile, srcMeta.atime, srcMeta.mtime);
  }
}

/**
 * Cleans `dist/` before each web build while preserving `dist/cop-media/` for incremental sync,
 * and copies all other `public/` files cleanly. Skipped on Android builds (`publicDir: false`).
 */
function incrementalPublicDir(): Plugin {
  let outDir = 'dist';
  let publicDir: string | false = false;
  let shouldWrite = true;
  let synced = false;
  return {
    name: 'kohei-incremental-public',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
      publicDir = config.publicDir || false;
      shouldWrite = config.build.write !== false;
      synced = false;
    },
    renderStart: {
      order: 'pre',
      handler() {
        if (synced || !shouldWrite || !publicDir) return;
        synced = true;
        fs.mkdirSync(outDir, { recursive: true });
        for (const entry of fs.readdirSync(outDir, { withFileTypes: true })) {
          if (entry.name === INCREMENTAL_PUBLIC_DIR || entry.name === '.git') continue;
          fs.rmSync(path.join(outDir, entry.name), { recursive: true, force: true });
        }
        if (!fs.existsSync(publicDir)) return;
        const hasSourceMedia = fs.existsSync(path.join(publicDir, INCREMENTAL_PUBLIC_DIR));
        if (!hasSourceMedia && fs.existsSync(path.join(outDir, INCREMENTAL_PUBLIC_DIR))) {
          fs.rmSync(path.join(outDir, INCREMENTAL_PUBLIC_DIR), { recursive: true, force: true });
        }
        for (const entry of fs.readdirSync(publicDir, { withFileTypes: true })) {
          const srcPath = path.join(publicDir, entry.name);
          const destPath = path.join(outDir, entry.name);
          if (entry.name === INCREMENTAL_PUBLIC_DIR && entry.isDirectory()) {
            syncDirIncremental(srcPath, destPath);
          } else {
            fs.cpSync(srcPath, destPath, { recursive: true });
          }
        }
      },
    },
  };
}

/**
 * Stamps `dist/offline-worker.js` after the build (docs/pwa.md): `__BUILD_ID__` becomes a hash of the shell and every
 * emitted asset, and `__PRECACHE_ASSETS__` becomes the list of emitted `assets/*` files, so the worker's cache version
 * always matches the files it precaches. The Android build has no public dir (no worker), so it is skipped there.
 */
function stampOfflineWorker(): Plugin {
  let outDir = 'dist';
  let shouldWrite = true;
  return {
    name: 'kohei-stamp-offline-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
      shouldWrite = config.build.write !== false;
    },
    closeBundle() {
      if (!shouldWrite) return;
      const worker = path.join(outDir, 'offline-worker.js');
      if (!fs.existsSync(worker)) return;
      const assetsDir = path.join(outDir, 'assets');
      const assets = fs.existsSync(assetsDir)
        ? walk(assetsDir)
            .map((file) => path.relative(outDir, file).split(path.sep).join('/'))
            .filter((file) => !file.endsWith('.map'))
            .filter((file) => !(file.endsWith('.woff2') && /\/(space-grotesk|chakra-petch|roboto)-/i.test(file)))
            .sort()
        : [];
      const hash = createHash('sha1');
      hash.update(fs.readFileSync(path.join(outDir, 'index.html')));
      assets.forEach((file) => hash.update(file));
      const buildId = `${Date.now().toString(36)}-${hash.digest('hex').slice(0, 8)}`;
      const source = fs.readFileSync(worker, 'utf8');
      if (!source.includes('__BUILD_ID__') || !source.includes('__PRECACHE_ASSETS__')) {
        throw new Error('offline-worker.js lost its __BUILD_ID__ / __PRECACHE_ASSETS__ placeholders.');
      }
      fs.writeFileSync(worker, source.replace('__BUILD_ID__', buildId).replace('[/*__PRECACHE_ASSETS__*/]', JSON.stringify(assets)));
    },
  };
}

const ISOLATION_TRIGGER_RE = /\bvi\.(?:mock|doMock|resetModules|stubGlobal|stubEnv)\s*\(/;
const JSDOM_ENV_PRAGMA_RE = /@vitest-environment\s+jsdom\b/;
const KNOWN_JSDOM_TS_TESTS = [
  'tests/dataSafetyAndPerf.test.ts',
  'tests/fileExport.test.ts',
  'tests/focus.test.ts',
  'tests/migrations.fixtures.test.ts',
  'tests/securityAndIntegrity.test.ts',
  'tests/themes.test.ts',
  'tests/toggleIconHold.test.ts',
];

/**
 * Partitions tests into fast non-isolated `threads` pools and strict `isolate: true` pools by
 * auto-detecting `vi.mock`/`vi.stubGlobal`/`@vitest-environment jsdom` so new tests never leak mocks.
 */
function detectTestPartitions(rootDir: string) {
  const testsDir = path.join(rootDir, 'tests');
  const testFiles = fs.existsSync(testsDir)
    ? walk(testsDir)
        .map((abs) => path.relative(rootDir, abs).split(path.sep).join('/'))
        .filter((rel) => /\.test\.tsx?$/.test(rel))
        .sort()
    : [];

  const jsdomTsSet = new Set<string>(KNOWN_JSDOM_TS_TESTS);
  const jsdomIsolated: string[] = [];
  const nodeIsolated: string[] = [];

  for (const rel of testFiles) {
    const src = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    const isJsdom = rel.endsWith('.test.tsx') || jsdomTsSet.has(rel) || JSDOM_ENV_PRAGMA_RE.test(src);
    if (isJsdom && rel.endsWith('.test.ts')) jsdomTsSet.add(rel);
    if (ISOLATION_TRIGGER_RE.test(src)) {
      if (isJsdom) jsdomIsolated.push(rel);
      else nodeIsolated.push(rel);
    }
  }

  const jsdomIsolatedSet = new Set(jsdomIsolated);
  const jsdomTsAll = [...jsdomTsSet].sort();
  return {
    nodeExclude: [...new Set([...jsdomTsAll, ...nodeIsolated])].sort(),
    nodeIsolated,
    jsdomTsNonIsolated: jsdomTsAll.filter((rel) => !jsdomIsolatedSet.has(rel)),
    jsdomIsolated,
  };
}

// https://vite.dev/config/
export default defineConfig(async ({ mode }) => {
  const plugins: PluginOption[] = [react(), tailwindcss(), incrementalPublicDir(), stampOfflineWorker()];
  try {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    const m = await import('./.vite-source-tags.js');
    plugins.push(m.sourceTags());
  } catch { /* optional editor plugin: absent outside the hosted preview */ }

  const env = loadEnv(mode, process.cwd(), ['VITE_', 'NEXT_PUBLIC_']);
  const processEnvDefines: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    processEnvDefines[`process.env.${key}`] = JSON.stringify(value);
  }
  const partitions = detectTestPartitions(process.cwd());

  return {
    // Relative URLs: the same build works from a sub-path (GitHub Pages), the site root and Capacitor's local origin.
    base: './',
    plugins,
    envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
    define: processEnvDefines,
    build: {
      emptyOutDir: false,
      copyPublicDir: false,
    },
    test: {
      environment: 'node',
      setupFiles: ['tests/setup.ts'],
      testTimeout: 20000,
      maxWorkers: 3,
      projects: [
        {
          extends: true,
          test: {
            name: 'node',
            environment: 'node',
            pool: 'threads',
            isolate: false,
            include: ['tests/**/*.test.ts'],
            exclude: partitions.nodeExclude,
          },
        },
        ...(partitions.nodeIsolated.length > 0
          ? [{
              extends: true as const,
              test: {
                name: 'node-isolated',
                environment: 'node' as const,
                pool: 'threads' as const,
                isolate: true,
                include: partitions.nodeIsolated,
              },
            }]
          : []),
        {
          extends: true,
          test: {
            name: 'jsdom',
            environment: 'jsdom',
            pool: 'threads',
            isolate: false,
            setupFiles: ['tests/setup.ts', 'tests/setupDom.ts'],
            include: ['tests/**/*.test.tsx', ...partitions.jsdomTsNonIsolated],
            exclude: partitions.jsdomIsolated,
          },
        },
        ...(partitions.jsdomIsolated.length > 0
          ? [{
              extends: true as const,
              test: {
                name: 'jsdom-isolated',
                environment: 'jsdom' as const,
                pool: 'threads' as const,
                isolate: true,
                setupFiles: ['tests/setup.ts', 'tests/setupDom.ts'],
                include: partitions.jsdomIsolated,
              },
            }]
          : []),
      ],
    },
  };
})
