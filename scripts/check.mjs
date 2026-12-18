import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

const quiet = process.argv.includes('--quiet');
const noBuild = process.argv.includes('--no-build');
const android = process.argv.includes('--android');
const isWin = process.platform === 'win32';
// On Windows, Python/cmd subprocesses can inherit a lowercase drive letter (`c:\...`),
// which causes Vitest's forks pool to load `@vitest/runner` twice under different URL casings.
const canonicalCwd = isWin ? fs.realpathSync.native(process.cwd()) : process.cwd();

const bin = (rel) => path.join(canonicalCwd, rel);

const buildStep = noBuild
  ? []
  : android
    ? [{ name: 'android', args: [bin('scripts/prepare-android.mjs'), '--build-only', '--skip-typecheck', ...(quiet ? ['--quiet'] : [])] }]
    : [{ name: 'build', args: [bin('node_modules/vite/bin/vite.js'), 'build', ...(quiet ? ['--logLevel=warn'] : [])] }];

const steps = [
  { name: 'typecheck', args: [bin('node_modules/typescript/bin/tsc'), '-b'] },
  { name: 'lint', args: [bin('node_modules/eslint/bin/eslint.js'), '.', '--cache', '--cache-location', 'node_modules/.tmp/.eslintcache'] },
  { name: 'test', args: [bin('node_modules/vitest/vitest.mjs'), 'run', ...(quiet ? ['--reporter=dot', '--silent=true'] : [])] },
  ...buildStep,
];

function runStep(step) {
  return new Promise((resolve) => {
    const start = performance.now();
    const chunks = [];
    const child = spawn(process.execPath, step.args, {
      cwd: canonicalCwd,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    child.stdout.on('data', (chunk) => chunks.push(chunk));
    child.stderr.on('data', (chunk) => chunks.push(chunk));

    child.on('error', (err) => {
      chunks.push(Buffer.from(`${err.stack || err.message}\n`));
      resolve({
        name: step.name,
        code: 1,
        durationMs: performance.now() - start,
        output: Buffer.concat(chunks).toString('utf8'),
      });
    });

    child.on('close', (code) => {
      resolve({
        name: step.name,
        code: code ?? 1,
        durationMs: performance.now() - start,
        output: Buffer.concat(chunks).toString('utf8'),
      });
    });
  });
}

const totalStart = performance.now();
const results = await Promise.all(steps.map(runStep));

// Only sync the Android native assets directory once typecheck, lint, tests, and the Android build all pass.
if (android && !noBuild && results.every((r) => r.code === 0)) {
  results.push(await runStep({
    name: 'cap-sync',
    args: [bin('scripts/prepare-android.mjs'), '--sync-only', ...(quiet ? ['--quiet'] : [])],
  }));
}
const totalMs = performance.now() - totalStart;

for (const res of results) {
  const failed = res.code !== 0;
  if (!quiet || failed) {
    if (res.output.trim().length > 0) {
      console.log(`\n--- ${res.name} (${failed ? 'FAIL' : 'PASS'}) ---`);
      process.stdout.write(res.output.endsWith('\n') ? res.output : `${res.output}\n`);
    }
  }
}

console.log('\nCheck summary:');
for (const res of results) {
  const status = res.code === 0 ? 'PASS' : `FAIL (exit ${res.code})`;
  console.log(`  ${res.name.padEnd(10)} ${status.padEnd(16)} ${(res.durationMs / 1000).toFixed(2)}s`);
}
console.log(`  ${'total'.padEnd(10)} ${(results.every((r) => r.code === 0) ? 'PASS' : 'FAIL').padEnd(16)} ${(totalMs / 1000).toFixed(2)}s`);

if (results.some((r) => r.code !== 0)) {
  process.exit(1);
}
