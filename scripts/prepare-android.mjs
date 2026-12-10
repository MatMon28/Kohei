// Builds the clean web bundle for the APK and syncs it into android/ (docs/android-apk.md).
// It never compiles the APK: open android/ in Android Studio or run ./gradlew assembleDebug afterwards.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'vite';

const skipTypecheck = process.argv.includes('--skip-typecheck');
const quiet = process.argv.includes('--quiet');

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

if (!skipTypecheck) {
  // Guard: a release must never be built from code that does not type-check (the same check `npm run build` runs).
  const typecheck = spawnSync(process.execPath, [path.join(root, 'node_modules/typescript/bin/tsc'), '-b'], { stdio: 'inherit' });
  if (typecheck.status !== 0) throw new Error('TypeScript check failed. Fix the errors before preparing an Android build.');
}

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
const html = (await readFile('dist/index.html', 'utf8'))
  .replace(/[ \t]*<!-- pwa:start[\s\S]*?<!-- pwa:end -->\n?/, '')
  .replace(/[ \t]*<link rel="icon"[^>]*>\n?/g, '')
  .replace('<head>', '<head>\n    <meta name="kohei-runtime" content="android-local" />');
if (html.includes('manifest.webmanifest')) throw new Error('PWA tags were not removed from the Android build.');
await writeFile('dist/index.html', html);

// Ship the 6 transparent SVG brand assets (used by #kh-splash and Wordmark) + CoP catalog JSONs without the PWA files.
const brandSvgs = [
  'kohei-icon-light.svg',
  'kohei-icon-dark.svg',
  'kohei-logo-light.svg',
  'kohei-logo-dark.svg',
  'kohei-animation-light.svg',
  'kohei-animation-dark.svg',
];
for (const file of brandSvgs) {
  await cp(path.join('public', file), path.join('dist', file));
}
const copFiles = ['cop-mag-2025.json', 'cop-wag-2025.json'];
await mkdir('dist/data', { recursive: true });
for (const file of copFiles) {
  await cp(path.join('public', 'data', file), path.join('dist', 'data', file));
}
if (existsSync('public/cop-media')) {
  await cp('public/cop-media', 'dist/cop-media', { recursive: true });
}

const sync = spawnSync(process.execPath, [capacitorCli, 'sync', 'android'], {
  stdio: quiet ? 'pipe' : 'inherit',
  encoding: 'utf8',
});
if (sync.status !== 0) {
  if (quiet) {
    if (sync.stdout) process.stdout.write(sync.stdout);
    if (sync.stderr) process.stderr.write(sync.stderr);
  }
  throw new Error('Capacitor sync failed. Run npm install and try again.');
}

const assets = 'android/app/src/main/assets/';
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

console.log(`Android assets ready. SHA-256: ${createHash('sha256').update(html).digest('hex')}`);
console.log('Open the android folder in Android Studio or run `./gradlew assembleDebug` (see docs/android-apk.md).');
