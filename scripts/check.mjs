import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';

const quiet = process.argv.includes('--quiet');
const noBuild = process.argv.includes('--no-build');
const isWin = process.platform === 'win32';
// On Windows, Python/cmd subprocesses can inherit a lowercase drive letter (`c:\...`),
// which causes Vitest's forks pool to load `@vitest/runner` twice under different URL casings.
const canonicalCwd = isWin ? fs.realpathSync.native(process.cwd()) : process.cwd();

const steps = [
  { name: 'typecheck', command: 'npm', args: ['run', 'typecheck'] },
  { name: 'lint', command: 'npm', args: ['run', 'lint'] },
  { name: 'test', command: 'npm', args: ['run', quiet ? 'test:quiet' : 'test'] },
  ...(noBuild ? [] : [{ name: 'build', command: 'npx', args: ['vite', 'build', ...(quiet ? ['--logLevel=warn'] : [])] }]),
];

function runStep(step) {
  return new Promise((resolve) => {
    const start = performance.now();
    const chunks = [];
    const child = isWin
      ? spawn('cmd.exe', ['/d', '/s', '/c', `${step.command} ${step.args.join(' ')}`], {
          cwd: canonicalCwd,
          env: process.env,
          stdio: ['ignore', 'pipe', 'pipe'],
        })
      : spawn(step.command, step.args, {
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
