import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_ROOT,
  MAX_BYTES,
  MODULES,
  classifyFile,
  exportContext,
  extractExportedSymbols,
  resolveModules,
} from '../scripts/export-agent-context.mjs';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kohei-export-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('export-agent-context', () => {
  it('maps every tracked file under src/, docs/, and android/app/src/main/java/ to exactly one module', () => {
    const { modules, uncategorized, duplicates } = resolveModules(DEFAULT_ROOT);

    expect(uncategorized, 'Uncategorized tracked files').toEqual([]);
    expect(duplicates, 'Files matched by multiple modules').toEqual([]);
    expect(modules).toHaveLength(MODULES.length);

    for (const mod of modules) {
      expect(mod.files.length, `Module "${mod.id}" should resolve at least one file`).toBeGreaterThan(0);
      expect(new Set(mod.files).size, `Module "${mod.id}" should not have duplicate paths`).toBe(mod.files.length);
    }
  });

  it('classifies representative paths deterministically and normalizes separators', () => {
    expect(classifyFile('src\\components\\focus\\FocusWorkspace.tsx')).toBe('focus');
    expect(classifyFile('./src/components/coach/CoachMusicView.tsx')).toBe('music');
    expect(classifyFile('src/components/coach/CoachScheduleView.tsx')).toBe('coach');
    expect(classifyFile('scripts/prepare-android.mjs')).toBe('android');
    expect(classifyFile('scripts/export-agent-context.mjs')).toBe('scripts-tests');
    expect(classifyFile('docs/file-map/app-shell.md')).toBe('docs');
    expect(classifyFile('src/utils/brandNewHelper.ts')).toBe('common-ui');
    expect(classifyFile('src/utils/coachNewHelper.ts')).toBe('coach');
    expect(classifyFile('src/utils/musicNewHelper.ts')).toBe('music');
    expect(classifyFile('src/utils/focusNewHelper.ts')).toBe('focus');
    expect(classifyFile('some/untracked/random.txt')).toBeNull();
  });

  it('exports only requested modules into a temp dir and deletes stale .txt files', () => {
    const outDir = makeTempDir();
    fs.writeFileSync(path.join(outDir, 'stale-previous.txt'), 'old content', 'utf8');
    fs.writeFileSync(path.join(outDir, 'coach.txt'), 'old coach export', 'utf8');

    const result = exportContext({
      rootDir: DEFAULT_ROOT,
      outDir,
      only: ['focus', 'types-storage'],
    });

    expect(result.ok).toBe(true);
    expect(result.deletedTxt.sort()).toEqual(['coach.txt', 'stale-previous.txt']);

    const files = fs.readdirSync(outDir).sort();
    expect(files).not.toContain('stale-previous.txt');
    expect(files).not.toContain('coach.txt');
    expect(files).toContain('CATALOG.md');
    expect(files).toContain('README.md');

    const txtFiles = files.filter((f) => f.endsWith('.txt'));
    expect(txtFiles.length).toBeGreaterThanOrEqual(2);
    for (const f of txtFiles) {
      expect(f.startsWith('focus') || f.startsWith('types-storage')).toBe(true);
      const size = fs.statSync(path.join(outDir, f)).size;
      expect(size).toBeLessThanOrEqual(MAX_BYTES);
    }

    const readme = fs.readFileSync(path.join(outDir, 'README.md'), 'utf8');
    expect(readme).toContain('focus, types-storage');
    expect(readme).not.toContain('coach.txt');
  });

  it('generates CATALOG.md containing all module IDs in --catalog mode without deleting .txt files', () => {
    const outDir = makeTempDir();
    fs.writeFileSync(path.join(outDir, 'keep-me.txt'), 'existing', 'utf8');

    const result = exportContext({
      rootDir: DEFAULT_ROOT,
      outDir,
      catalogOnly: true,
    });

    expect(result.ok).toBe(true);
    expect(fs.existsSync(path.join(outDir, 'keep-me.txt'))).toBe(true);
    expect(fs.existsSync(path.join(outDir, 'CATALOG.md'))).toBe(true);

    const catalog = fs.readFileSync(path.join(outDir, 'CATALOG.md'), 'utf8');
    for (const mod of MODULES) {
      expect(catalog).toContain(`\`${mod.id}\``);
    }
  });

  it('fails cleanly on unknown module IDs without deleting existing outputs', () => {
    const outDir = makeTempDir();
    fs.writeFileSync(path.join(outDir, 'do-not-delete.txt'), 'keep', 'utf8');

    expect(() =>
      exportContext({
        rootDir: DEFAULT_ROOT,
        outDir,
        only: ['focus', 'nonexistent-module'],
      }),
    ).toThrow(/Unknown module ID\(s\): nonexistent-module/);

    // Must not delete existing files when validation fails
    expect(fs.existsSync(path.join(outDir, 'do-not-delete.txt'))).toBe(true);
  });

  it('extracts exported type, interface, function, and const symbols and includes them in CATALOG.md', () => {
    const sample = [
      'export type MyType = string | number;',
      'export interface MyInterface { id: string; }',
      'export async function myAsyncFn(): Promise<void> {}',
      'export default function MyComponent() { return null; }',
      'export const MY_CONST = 42;',
      'const internalOnly = true;',
    ].join('\n');

    expect(extractExportedSymbols(sample, 'sample.ts')).toEqual([
      'type MyType',
      'interface MyInterface',
      'function myAsyncFn',
      'function MyComponent',
      'const MY_CONST',
    ]);
    expect(extractExportedSymbols(sample, 'styles.css')).toEqual([]);

    const outDir = makeTempDir();
    exportContext({ rootDir: DEFAULT_ROOT, outDir, catalogOnly: true });
    const catalog = fs.readFileSync(path.join(outDir, 'CATALOG.md'), 'utf8');
    expect(catalog).toContain('`src/context/FocusContext.tsx`');
    expect(catalog).toContain('`function FocusProvider`');
    expect(catalog).toContain('`interface AppState`');
  });

  it('exports a single bundle with === path === separators and optional line numbers for --files / --bundle', () => {
    const outDir = makeTempDir();
    fs.writeFileSync(path.join(outDir, 'stale.txt'), 'old', 'utf8');
    fs.writeFileSync(path.join(outDir, 'old-bundle.md'), 'old md', 'utf8');

    const result = exportContext({
      rootDir: DEFAULT_ROOT,
      outDir,
      files: ['src/storage/storeRegistry.ts', 'src/types/focus.ts'],
      bundleFile: 'my-context.md',
      lineNumbers: true,
    });

    expect(result.ok).toBe(true);
    expect(result.outputs).toHaveLength(1);
    expect(result.outputs[0].fileName).toBe('my-context.md');
    expect(result.outputs[0].files).toEqual([
      'src/storage/storeRegistry.ts',
      'src/types/focus.ts',
    ]);

    const dirEntries = fs.readdirSync(outDir).sort();
    expect(dirEntries).toEqual(['CATALOG.md', 'README.md', 'my-context.md']);

    const bundle = fs.readFileSync(path.join(outDir, 'my-context.md'), 'utf8');
    expect(bundle).toContain('=== src/types/focus.ts ===');
    expect(bundle).toContain('=== src/storage/storeRegistry.ts ===');
    expect(bundle).toContain('```ts\n  1 | ');
    expect(bundle).not.toContain('FocusContext.tsx');
  });

  it('defaults --files to a single bundle.txt without line numbers when --bundle and --line-numbers are omitted', () => {
    const outDir = makeTempDir();
    const result = exportContext({
      rootDir: DEFAULT_ROOT,
      outDir,
      files: ['storeRegistry.ts'],
    });

    expect(result.ok).toBe(true);
    expect(result.outputs).toHaveLength(1);
    expect(result.outputs[0].fileName).toBe('bundle.txt');

    const bundle = fs.readFileSync(path.join(outDir, 'bundle.txt'), 'utf8');
    expect(bundle).toContain('=== src/storage/storeRegistry.ts ===');
    expect(bundle).not.toContain('  1 | ');
  });

  it('exports multiple named blocks in one run with shared --line-numbers and rejects duplicates/missing files', () => {
    const outDir = makeTempDir();
    const result = exportContext({
      rootDir: DEFAULT_ROOT,
      outDir,
      blocks: [
        { fileName: 'block-a', files: ['src\\storage\\storeRegistry.ts'] },
        { fileName: 'block-b.md', files: ['src/types/focus.ts'] },
      ],
      lineNumbers: true,
    });

    expect(result.ok).toBe(true);
    expect(result.outputs.map((o) => o.fileName)).toEqual(['block-a.md', 'block-b.md']);
    expect(fs.readFileSync(path.join(outDir, 'block-a.md'), 'utf8')).toContain('=== src/storage/storeRegistry.ts ===');
    expect(fs.readFileSync(path.join(outDir, 'block-b.md'), 'utf8')).toContain('```ts\n  1 | ');

    expect(() =>
      exportContext({
        rootDir: DEFAULT_ROOT,
        outDir,
        blocks: [
          { fileName: 'dup.md', files: ['src/types/focus.ts'] },
          { fileName: 'dup', files: ['src/storage/storeRegistry.ts'] },
        ],
      }),
    ).toThrow(/Duplicate --block output bundle path/);

    expect(() =>
      exportContext({
        rootDir: DEFAULT_ROOT,
        outDir,
        blocks: [
          { fileName: 'bad.md', files: ['src/does-not-exist-a.ts', 'src/does-not-exist-b.ts'] },
        ],
      }),
    ).toThrow(/src\/does-not-exist-a\.ts[\s\S]*src\/does-not-exist-b\.ts/);

    expect(() =>
      exportContext({
        rootDir: DEFAULT_ROOT,
        outDir,
        blocks: [{ fileName: 'mix.md', files: ['src/types/focus.ts'] }],
        files: ['src/types/focus.ts'],
      }),
    ).toThrow(/Cannot combine --block/);
  });
});
