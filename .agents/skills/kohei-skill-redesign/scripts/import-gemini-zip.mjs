/**
 * Kohei Skill Redesign — Gemini Chat / AI Studio Handoff ZIP Importer
 *
 * Safely extracts and validates a `prompts/skill-redesign-*.zip` handoff bundle
 * produced in Gemini Chat / Google AI Studio:
 *   - Validates ZIP structure & blocks path traversal / disallowed paths
 *   - Copies `skills/<batchDir>/<id>.json` -> `skill-redesign/skills/<batchDir>/<id>.json`
 *   - Copies optional `families/<id>.json` -> `skill-redesign/families/<id>.json`
 *   - Copies optional `scripts/<name>.mjs|.js` -> `skill-redesign/scripts/<name>.mjs|.js`
 *   - Prints extracted `docs-updates/*.md` content and exact next preflight/widget commands
 *   - Optionally deletes the processed ZIP from `prompts/` via `--clean-zip`
 *
 * Zero external dependencies (pure Node.js `node:zlib` ZIP central-directory parser).
 *
 * Usage:
 *   node .agents/skills/kohei-skill-redesign/scripts/import-gemini-zip.mjs
 *   node .agents/skills/kohei-skill-redesign/scripts/import-gemini-zip.mjs --zip prompts/skill-redesign-ph-b4.zip
 *   node .agents/skills/kohei-skill-redesign/scripts/import-gemini-zip.mjs --zip prompts/skill-redesign-ph-b4.zip --dry-run
 *   node .agents/skills/kohei-skill-redesign/scripts/import-gemini-zip.mjs --zip prompts/skill-redesign-ph-b4.zip --clean-zip
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(__dirname, '../../../..');
export const promptsDir = path.join(repoRoot, 'prompts');
export const redesignRoot = path.join(repoRoot, 'skill-redesign');

/**
 * Minimal, zero-dependency ZIP reader supporting STORED (0) and DEFLATE (8).
 */
export function readZipEntries(zipPath) {
  const buf = fs.readFileSync(zipPath);
  // Locate End of Central Directory (EOCD) signature 0x06054b50 from end
  const minEocd = Math.max(0, buf.length - 65557);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= minEocd; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error(`Invalid ZIP archive (missing EOCD signature): ${zipPath}`);
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  const entries = [];
  let offset = cdOffset;
  for (let i = 0; i < totalEntries; i += 1) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error(`Corrupt ZIP central directory at offset ${offset}`);
    }
    const method = buf.readUInt16LE(offset + 10);
    const compSize = buf.readUInt32LE(offset + 20);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const localHeaderOffset = buf.readUInt32LE(offset + 42);
    const rawName = buf.subarray(offset + 46, offset + 46 + nameLen).toString('utf8');
    offset += 46 + nameLen + extraLen + commentLen;

    const normalizedName = rawName.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalizedName || normalizedName.endsWith('/')) continue;

    if (buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error(`Corrupt ZIP local file header for "${normalizedName}"`);
    }
    const lhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const compSlice = buf.subarray(dataStart, dataStart + compSize);

    let data;
    if (method === 0) {
      data = Buffer.from(compSlice);
    } else if (method === 8) {
      data = zlib.inflateRawSync(compSlice);
    } else {
      throw new Error(`Unsupported ZIP compression method ${method} for "${normalizedName}"`);
    }
    entries.push({ name: normalizedName, data });
  }

  return entries;
}

function stripOptionalTopFolder(entries) {
  // Handle zips that wrap contents in a single top-level folder (e.g. `skill-redesign-ph-b4/manifest.json`)
  const firstSegments = new Set(entries.map((e) => e.name.split('/')[0]));
  const hasKnownRoot = entries.some(
    (e) =>
      e.name === 'manifest.json' ||
      e.name.startsWith('skills/') ||
      e.name.startsWith('families/') ||
      e.name.startsWith('scripts/') ||
      e.name.startsWith('docs-updates/'),
  );
  if (!hasKnownRoot && firstSegments.size === 1) {
    const prefix = `${[...firstSegments][0]}/`;
    if (entries.every((e) => e.name.startsWith(prefix))) {
      return entries.map((e) => ({ name: e.name.slice(prefix.length), data: e.data }));
    }
  }
  return entries;
}

function assertSafeRelPath(relPath) {
  const parts = relPath.split('/');
  if (parts.some((p) => !p || p === '.' || p === '..' || p.includes(':'))) {
    throw new Error(`Unsafe path in ZIP archive: "${relPath}"`);
  }
}

function classifyZipEntry(relPath) {
  assertSafeRelPath(relPath);
  if (relPath === 'manifest.json') return { kind: 'manifest' };
  if (/^skills\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+\.json$/.test(relPath)) {
    const [, batchDir, fileName] = relPath.split('/');
    return { kind: 'skill', batchDir, fileName };
  }
  if (/^families\/[A-Za-z0-9_-]+\.json$/.test(relPath)) {
    const [, fileName] = relPath.split('/');
    return { kind: 'family', fileName };
  }
  if (/^scripts\/[A-Za-z0-9][A-Za-z0-9_.-]*\.(mjs|js)$/.test(relPath)) {
    const [, fileName] = relPath.split('/');
    return { kind: 'script', fileName };
  }
  if (/^docs-updates\/[A-Za-z0-9_.-]+\.(md|txt)$/.test(relPath)) {
    const [, fileName] = relPath.split('/');
    return { kind: 'docUpdate', fileName };
  }
  return { kind: 'disallowed' };
}

export function importGeminiZip({
  zipPath,
  rootDir = repoRoot,
  dryRun = false,
  cleanZip = false,
} = {}) {
  const absZip = path.resolve(zipPath);
  if (!fs.existsSync(absZip)) {
    throw new Error(`ZIP file not found: ${absZip}`);
  }

  const rawEntries = readZipEntries(absZip);
  const entries = stripOptionalTopFolder(rawEntries).filter(
    (e) => !e.name.startsWith('__MACOSX/') && !e.name.endsWith('.DS_Store'),
  );

  let manifest = null;
  const skillWrites = [];
  const familyWrites = [];
  const scriptWrites = [];
  const docUpdates = [];
  const disallowed = [];

  for (const entry of entries) {
    const cls = classifyZipEntry(entry.name);
    const text = entry.data.toString('utf8').replace(/\r\n/g, '\n');

    if (cls.kind === 'manifest') {
      manifest = JSON.parse(text);
    } else if (cls.kind === 'skill') {
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (err) {
        throw new Error(`Invalid JSON in ZIP entry "${entry.name}": ${err.message}`);
      }
      if (!parsed.id) {
        throw new Error(`Skill JSON "${entry.name}" is missing required "id" field.`);
      }
      const expectedFile = `${parsed.id}.json`;
      if (cls.fileName !== expectedFile) {
        throw new Error(
          `Skill filename mismatch in "${entry.name}": expected "${expectedFile}" to match id "${parsed.id}".`,
        );
      }
      if (parsed.engineVersion !== 2 && !parsed.extends) {
        throw new Error(
          `Skill JSON "${entry.name}" must set "engineVersion": 2 or "extends".`,
        );
      }
      const targetRel = `skill-redesign/skills/${cls.batchDir}/${cls.fileName}`;
      const targetAbs = path.join(rootDir, targetRel);
      skillWrites.push({
        id: parsed.id,
        batchDir: cls.batchDir,
        zipPath: entry.name,
        targetRel,
        targetAbs,
        existed: fs.existsSync(targetAbs),
        content: text.endsWith('\n') ? text : `${text}\n`,
      });
    } else if (cls.kind === 'family') {
      try {
        JSON.parse(text);
      } catch (err) {
        throw new Error(`Invalid JSON in ZIP entry "${entry.name}": ${err.message}`);
      }
      const targetRel = `skill-redesign/families/${cls.fileName}`;
      const targetAbs = path.join(rootDir, targetRel);
      familyWrites.push({
        name: cls.fileName,
        zipPath: entry.name,
        targetRel,
        targetAbs,
        existed: fs.existsSync(targetAbs),
        content: text.endsWith('\n') ? text : `${text}\n`,
      });
    } else if (cls.kind === 'script') {
      if (text.trim().length === 0) {
        throw new Error(`Script file "${entry.name}" is empty.`);
      }
      const targetRel = `skill-redesign/scripts/${cls.fileName}`;
      const targetAbs = path.join(rootDir, targetRel);
      scriptWrites.push({
        name: cls.fileName,
        zipPath: entry.name,
        targetRel,
        targetAbs,
        existed: fs.existsSync(targetAbs),
        content: text.endsWith('\n') ? text : `${text}\n`,
      });
    } else if (cls.kind === 'docUpdate') {
      docUpdates.push({
        name: cls.fileName,
        zipPath: entry.name,
        content: text.trimEnd(),
      });
    } else {
      disallowed.push(entry.name);
    }
  }

  if (disallowed.length > 0) {
    throw new Error(
      `ZIP contains disallowed file(s) outside manifest.json, skills/<dir>/<id>.json, families/<id>.json, scripts/<name>.mjs|.js, docs-updates/*.md:\n${disallowed.map((d) => `  - ${d}`).join('\n')}`,
    );
  }
  if (
    skillWrites.length === 0 &&
    familyWrites.length === 0 &&
    scriptWrites.length === 0 &&
    docUpdates.length === 0
  ) {
    throw new Error(
      `ZIP archive "${absZip}" contains no importable skills, families, scripts, or doc updates.`,
    );
  }

  if (!dryRun) {
    for (const item of [...familyWrites, ...scriptWrites, ...skillWrites]) {
      fs.mkdirSync(path.dirname(item.targetAbs), { recursive: true });
      fs.writeFileSync(item.targetAbs, item.content, 'utf8');
    }
    if (cleanZip) {
      fs.unlinkSync(absZip);
    }
  }

  const byBatchDir = new Map();
  for (const s of skillWrites) {
    if (!byBatchDir.has(s.batchDir)) byBatchDir.set(s.batchDir, []);
    byBatchDir.get(s.batchDir).push(s.id);
  }

  return {
    zipPath: absZip,
    dryRun,
    cleanedZip: !dryRun && cleanZip,
    manifest,
    skills: skillWrites.map(({ id, batchDir, targetRel, existed }) => ({
      id,
      batchDir,
      targetRel,
      action: existed ? 'updated' : 'created',
    })),
    families: familyWrites.map(({ name, targetRel, existed }) => ({
      name,
      targetRel,
      action: existed ? 'updated' : 'created',
    })),
    scripts: scriptWrites.map(({ name, targetRel, existed }) => ({
      name,
      targetRel,
      action: existed ? 'updated' : 'created',
    })),
    docUpdates,
    batches: [...byBatchDir.entries()].map(([dir, ids]) => ({ dir, ids })),
  };
}

function findDefaultZip(rootDir = repoRoot) {
  const dir = path.join(rootDir, 'prompts');
  if (!fs.existsSync(dir)) return null;
  const zips = fs
    .readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith('.zip'))
    .sort();
  if (zips.length === 1) return path.join(dir, zips[0]);
  if (zips.length > 1) {
    throw new Error(
      `Multiple .zip files found in prompts/. Pass --zip <path> explicitly:\n${zips.map((z) => `  - prompts/${z}`).join('\n')}`,
    );
  }
  return null;
}

function parseArgs(argv) {
  const opts = { zip: null, dryRun: false, cleanZip: false, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--zip' && argv[i + 1]) opts.zip = argv[++i];
    else if (arg.startsWith('--zip=')) opts.zip = arg.slice('--zip='.length);
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--clean-zip') opts.cleanZip = true;
    else if (arg === '--json') opts.json = true;
    else if (!arg.startsWith('-') && !opts.zip) opts.zip = arg;
    else throw new Error(`Unknown option: ${arg}`);
  }
  return opts;
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    const zipPath = opts.zip ? path.resolve(opts.zip) : findDefaultZip(repoRoot);
    if (!zipPath) {
      console.error('No .zip file found in prompts/. Place the Gemini handoff .zip in prompts/ or pass --zip <path>.');
      process.exit(1);
    }
    const result = importGeminiZip({
      zipPath,
      rootDir: repoRoot,
      dryRun: opts.dryRun,
      cleanZip: opts.cleanZip,
    });

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
      process.exit(0);
    }

    const modeTag = result.dryRun ? '[DRY RUN] ' : '';
    console.log(`${modeTag}Imported Gemini handoff ZIP: ${path.relative(repoRoot, result.zipPath)}`);
    if (result.manifest?.summary) {
      console.log(`Summary: ${result.manifest.summary}`);
    }
    if (result.families.length > 0) {
      console.log(`\nFamilies (${result.families.length}):`);
      for (const f of result.families) console.log(`  [${f.action}] ${f.targetRel}`);
    }
    if (result.scripts.length > 0) {
      console.log(`\nScripts (${result.scripts.length}):`);
      for (const s of result.scripts) console.log(`  [${s.action}] ${s.targetRel}`);
    }
    if (result.skills.length > 0) {
      console.log(`\nSkills (${result.skills.length}):`);
      for (const s of result.skills) console.log(`  [${s.action}] ${s.targetRel}`);
    }
    if (result.docUpdates.length > 0) {
      console.log(`\nDoc Updates (${result.docUpdates.length}) — merge into skill-redesign/ & skill docs:`);
      for (const d of result.docUpdates) {
        console.log(`\n--- ${d.zipPath} ---\n${d.content}`);
      }
    }
    if (result.batches.length > 0) {
      console.log('\nNext verification commands:');
      for (const b of result.batches) {
        const ids = b.ids.join(',');
        console.log(
          `  node .agents/skills/kohei-skill-redesign/scripts/preflight.mjs --dir ${b.dir} --skill ${ids} --v2 --strict-isolation`,
        );
        console.log(
          `  node .agents/skills/kohei-skill-redesign/scripts/build-review-widget.mjs --dir ${b.dir} --skill ${ids} --out "<ArtifactDir>/skill-review.html" --verify`,
        );
      }
    }
    if (result.cleanedZip) {
      console.log(`\nDeleted processed ZIP: ${path.relative(repoRoot, result.zipPath)}`);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
