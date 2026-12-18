// Builds the clean web bundle for the APK and syncs it into android/ (docs/android-apk.md).
// It never compiles the APK: open android/ in Android Studio or run ./gradlew assembleDebug afterwards.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs, { existsSync } from 'node:fs';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'vite';

const skipTypecheck = process.argv.includes('--skip-typecheck');
const quiet = process.argv.includes('--quiet');
const buildOnly = process.argv.includes('--build-only');
const syncOnly = process.argv.includes('--sync-only');

if (buildOnly && syncOnly) throw new Error('Cannot combine --build-only and --sync-only.');
if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('Use Node.js 22 or newer.');
const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);

const config = JSON.parse(await readFile('capacitor.config.json', 'utf8'));
if (config.webDir !== 'dist' || config.server?.url || config.server?.allowNavigation?.length) {
  throw new Error('A release must load dist from APK assets, without remote navigation or a live-reload URL.');
}

// The Capacitor CLI is a build-time tool that is not part of the web app's dependencies.
const capacitorCli = path.join(root, 'node_modules/@capacitor/cli/bin/capacitor');
if (!existsSync(capacitorCli)) {
  throw new Error('The Capacitor CLI is missing. Run `npm install --no-save @capacitor/cli@^8` in the project root, then run this script again.');
}

if (!skipTypecheck && !syncOnly) {
  // Guard: a release must never be built from code that does not type-check (the same check `npm run build` runs).
  const typecheck = spawnSync(process.execPath, [path.join(root, 'node_modules/typescript/bin/tsc'), '-b'], { stdio: 'inherit' });
  if (typecheck.status !== 0) throw new Error('TypeScript check failed. Fix the errors before preparing an Android build.');
}

const brandSvgs = [
  'kohei-icon-light.svg',
  'kohei-icon-dark.svg',
  'kohei-logo-light.svg',
  'kohei-logo-dark.svg',
  'kohei-animation-light.svg',
  'kohei-animation-dark.svg',
];
const copFiles = ['cop-mag-2025.json', 'cop-wag-2025.json'];

function collectFileMeta(rootDir) {
  const out = new Map();
  if (!existsSync(rootDir)) return out;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop();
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

function pruneEmptyDirs(dir, keepRoot) {
  if (!existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) pruneEmptyDirs(path.join(dir, entry.name), false);
  }
  if (!keepRoot && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
}

/** Incrementally syncs `srcDir` -> `destDir` by relative path, byte size, and mtime. Returns total synced file count. */
function syncDirIncremental(srcDir, destDir) {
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
    if (destMeta && destMeta.size === srcMeta.size && Math.abs(destMeta.mtimeMs - srcMeta.mtimeMs) <= 10) continue;
    const destFile = path.join(destDir, rel);
    fs.mkdirSync(path.dirname(destFile), { recursive: true });
    fs.copyFileSync(path.join(srcDir, rel), destFile);
    fs.utimesSync(destFile, srcMeta.atime, srcMeta.mtime);
  }
  return srcFiles.size;
}

function recoverOrClearStash(targetDir, stashDir) {
  if (!existsSync(stashDir)) return;
  if (!existsSync(targetDir)) {
    fs.mkdirSync(path.dirname(targetDir), { recursive: true });
    fs.renameSync(stashDir, targetDir);
  } else {
    fs.rmSync(stashDir, { recursive: true, force: true });
  }
}

function stashDir(targetDir, stashDir) {
  recoverOrClearStash(targetDir, stashDir);
  if (!existsSync(targetDir)) return false;
  fs.mkdirSync(path.dirname(stashDir), { recursive: true });
  try {
    fs.renameSync(targetDir, stashDir);
    return true;
  } catch (err) {
    if (err && err.code === 'EXDEV') return false;
    throw err;
  }
}

function restoreDir(stashDir, targetDir) {
  if (!existsSync(stashDir)) return;
  if (existsSync(targetDir)) fs.rmSync(targetDir, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(targetDir), { recursive: true });
  fs.renameSync(stashDir, targetDir);
}

const tmpDir = path.join(root, 'node_modules', '.tmp');
const distCopMedia = path.join(root, 'dist', 'cop-media');
const distCopStash = path.join(tmpDir, 'kohei-stash-dist-cop-media');
const assets = 'android/app/src/main/assets/';
const androidCopMedia = path.join(root, assets, 'public', 'cop-media');
const androidCopStash = path.join(tmpDir, 'kohei-stash-android-cop-media');

// Stash any existing dist/cop-media so Vite emptyOutDir + cap sync don't wipe and re-copy 2,600+ unchanged SVGs.
const stashedDistCop = stashDir(distCopMedia, distCopStash);

let html = '';
try {
  if (!syncOnly) {
    process.env.VITE_ANDROID_RELEASE = 'true';
    // The browser service worker, the manifest and the PWA icons do not belong in an APK: no public dir.
    await build({
      root,
      mode: 'android',
      publicDir: false,
      ...(quiet ? { logLevel: 'warn' } : {}),
      build: { emptyOutDir: true },
    });

    // The PWA tags (manifest, apple-touch-icon) point at files from public/, which this build does not ship.
    html = (await readFile('dist/index.html', 'utf8'))
      .replace(/[ \t]*<!-- pwa:start[\s\S]*?<!-- pwa:end -->\n?/, '')
      .replace(/[ \t]*<link rel="icon"[^>]*>\n?/g, '')
      .replace('<head>', '<head>\n    <meta name="kohei-runtime" content="android-local" />');
    if (html.includes('manifest.webmanifest')) throw new Error('PWA tags were not removed from the Android build.');
    await writeFile('dist/index.html', html);

    // Ship the 6 transparent SVG brand assets (used by #kh-splash and Wordmark) + CoP catalog JSONs without the PWA files.
    for (const file of brandSvgs) {
      await cp(path.join('public', file), path.join('dist', file));
    }
    await mkdir('dist/data', { recursive: true });
    for (const file of copFiles) {
      await cp(path.join('public', 'data', file), path.join('dist', 'data', file));
    }
  } else {
    html = await readFile('dist/index.html', 'utf8');
    if (!html.includes('content="android-local"') || html.includes('manifest.webmanifest')) {
      throw new Error('dist/index.html is not an Android release bundle; run without --sync-only first.');
    }
  }

  if (!buildOnly) {
    // Preserve android/app/src/main/assets/public/cop-media across cap sync, then incrementally sync against public/cop-media.
    const stashedAndroidCop = stashDir(androidCopMedia, androidCopStash);
    try {
      const sync = spawnSync(process.execPath, [capacitorCli, 'sync', 'android'], {
        stdio: quiet ? 'pipe' : 'inherit',
        encoding: 'utf8',
      });
      if (sync.status !== 0) {
        if (quiet) {
          if (sync.stdout) process.stdout.write(sync.stdout);
          if (sync.stderr) process.stdout.write(sync.stderr);
        }
        throw new Error('Capacitor sync failed. Run npm install and try again.');
      }
    } finally {
      if (stashedAndroidCop) restoreDir(androidCopStash, androidCopMedia);
    }

    if (existsSync('public/cop-media')) {
      const expectedCount = syncDirIncremental(path.join(root, 'public', 'cop-media'), androidCopMedia);
      const actualCount = collectFileMeta(androidCopMedia).size;
      if (actualCount !== expectedCount) {
        throw new Error(`Synced cop-media mismatch: expected ${expectedCount} files, found ${actualCount}.`);
      }
    } else if (existsSync(androidCopMedia)) {
      fs.rmSync(androidCopMedia, { recursive: true, force: true });
    }

    if (await readFile(assets + 'public/index.html', 'utf8') !== html) throw new Error('Synced web bundle mismatch.');
    // Every script / stylesheet the shell references must have been synced too.
    for (const ref of html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)) {
      await readFile(assets + 'public/' + ref[1]).catch(() => { throw new Error(`Synced web bundle is missing ${ref[1]}.`); });
    }
    for (const file of brandSvgs) {
      await readFile(assets + 'public/' + file).catch(() => { throw new Error(`Synced web bundle is missing ${file}.`); });
    }
    for (const file of copFiles) {
      await readFile(assets + 'public/data/' + file).catch(() => { throw new Error(`Synced web bundle is missing data/${file}.`); });
    }
    const plugins = JSON.parse(await readFile(assets + 'capacitor.plugins.json', 'utf8'));
    if (!plugins.some((plugin) => plugin.pkg === '@capacitor/app')) throw new Error('Android Back plugin (@capacitor/app) missing.');
  }
} finally {
  if (stashedDistCop && existsSync(path.join(root, 'dist'))) {
    restoreDir(distCopStash, distCopMedia);
  }
}

if (buildOnly) {
  if (!quiet) console.log('Android web bundle built (sync deferred).');
} else {
  console.log(`Android assets ready. SHA-256: ${createHash('sha256').update(html).digest('hex')}`);
  console.log('Open the android folder in Android Studio or run `./gradlew assembleDebug` (see docs/android-apk.md).');
}
