/**
 * Kohei Skill Redesign — Single-Command CLI Preflight Gate
 *
 * Renders target skills, runs validateSkill + validateMonoMaskSvg, reports
 * byte-size deltas vs. previous SVGs, checks workspace isolation via git status,
 * and runs scripts/export-agent-context.mjs --check.
 *
 * Usage:
 *   node .agents/skills/kohei-skill-redesign/scripts/preflight.mjs
 *   node .agents/skills/kohei-skill-redesign/scripts/preflight.mjs --skill cop-wag-VT-4.32,cop-mag-HB-II.23 --v2
 *   node .agents/skills/kohei-skill-redesign/scripts/preflight.mjs --preset high-contrast-ink --strict-isolation
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../..');
const redesignRoot = path.join(repoRoot, 'skill-redesign');

const { loadProjectAssets, renderBatch, collectExistingSkillIds } = await import(
  pathToFileURL(path.join(redesignRoot, 'engine/render-cli.mjs')).href
);
const { validateSkill } = await import(
  pathToFileURL(path.join(redesignRoot, 'engine/validate.mjs')).href
);
const { loadOverlaps, getIdenticalPartner, synthesizeAliasSpec } = await import(
  pathToFileURL(path.join(redesignRoot, 'engine/overlaps.mjs')).href
);

function parseArgs(argv) {
  const opts = {
    dir: 'pilot',
    skills: null,
    onlyV2: false,
    preset: null,
    factSheet: null,
    skipExportCheck: false,
    strictIsolation: false,
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dir' && argv[i + 1]) opts.dir = argv[++i];
    else if (a === '--skill' && argv[i + 1]) {
      opts.skills = new Set(argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (a === '--preset' && argv[i + 1]) opts.preset = argv[++i];
    else if (a === '--fact-sheet' && argv[i + 1]) opts.factSheet = argv[++i];
    else if (a === '--v2') opts.onlyV2 = true;
    else if (a === '--skip-export-check') opts.skipExportCheck = true;
    else if (a === '--strict-isolation') opts.strictIsolation = true;
    else if (a === '--json') opts.json = true;
  }
  return opts;
}

function loadFactSheetFor(id, factSheetArg) {
  if (!factSheetArg) return null;
  const p = path.resolve(factSheetArg);
  if (!fs.existsSync(p)) return null;
  const st = fs.statSync(p);
  const fp = st.isDirectory() ? path.join(p, `${id}.json`) : p;
  if (!fs.existsSync(fp)) return null;
  try {
    return JSON.parse(fs.readFileSync(fp, 'utf8'));
  } catch {
    return null;
  }
}

function loadCatalogIndex() {
  const index = new Map();
  for (const rel of ['public/data/cop-mag-2025.json', 'public/data/cop-wag-2025.json']) {
    const fp = path.join(repoRoot, rel);
    if (!fs.existsSync(fp)) continue;
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
    const list = Array.isArray(parsed) ? parsed : (parsed.skills ?? []);
    for (const item of list) index.set(item.id, item);
  }
  return index;
}

function formatDelta(prevBytes, nextBytes) {
  if (prevBytes === null) return '(new)';
  const diff = nextBytes - prevBytes;
  if (diff === 0) return '(0.0%)';
  const pct = ((diff / Math.max(1, prevBytes)) * 100).toFixed(1);
  return `(${diff > 0 ? '+' : ''}${pct}%)`;
}

function checkIsolation() {
  const allowedPrefixes = ['skill-redesign/', '.agents/skills/kohei-skill-redesign/'];
  try {
    const out = execFileSync('git', ['status', '--short'], {
      cwd: repoRoot,
      encoding: 'utf8',
    });
    const lines = out.split(/\r?\n/).filter(Boolean);
    const outside = [];
    for (const line of lines) {
      const filePart = line.slice(3).trim().replace(/\\/g, '/').replace(/^"|"$/g, '');
      const targets = filePart.includes(' -> ') ? filePart.split(' -> ') : [filePart];
      const bad = targets.some((t) => !allowedPrefixes.some((p) => t.startsWith(p)));
      if (bad) outside.push(line.trim());
    }
    return { ok: outside.length === 0, outside };
  } catch (err) {
    return { ok: true, outside: [], note: `git status unavailable: ${err.message}` };
  }
}

function runExportCheck() {
  try {
    execFileSync(process.execPath, ['scripts/export-agent-context.mjs', '--check'], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: 'pipe',
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, message: (err.stdout || err.stderr || err.message || '').trim() };
  }
}

const opts = parseArgs(process.argv.slice(2));
const skillsDir = path.join(redesignRoot, 'skills', opts.dir);
const outDir = path.join(redesignRoot, 'output', opts.dir);
fs.mkdirSync(outDir, { recursive: true });

if (!fs.existsSync(skillsDir)) {
  console.error(`Skills directory not found: ${path.relative(repoRoot, skillsDir)}`);
  process.exit(1);
}

const overlaps = loadOverlaps(redesignRoot);
const existingSkillIds = collectExistingSkillIds(redesignRoot);
const effectiveSkills = opts.skills
  ? new Set(
      [...opts.skills].map((id) => {
        if (existingSkillIds.has(id)) return id;
        const partner = getIdenticalPartner(id, overlaps);
        return partner && existingSkillIds.has(partner.partnerId) ? partner.partnerId : id;
      })
    )
  : null;

const files = fs.readdirSync(skillsDir).filter((f) => f.endsWith('.json')).sort();
const selectedSpecs = [];
const prevSizes = new Map();

for (const file of files) {
  const raw = JSON.parse(fs.readFileSync(path.join(skillsDir, file), 'utf8'));
  if (effectiveSkills && !effectiveSkills.has(raw.id)) continue;
  const isV2 = (raw.engineVersion ?? 1) >= 2 || Boolean(raw.segments || raw.rows);
  if (opts.onlyV2 && !isV2) continue;
  selectedSpecs.push(raw);
  const svgPath = path.join(outDir, `${raw.id}.svg`);
  prevSizes.set(raw.id, fs.existsSync(svgPath) ? fs.statSync(svgPath).size : null);
}

if (selectedSpecs.length === 0) {
  console.error('No matching skills found for given filters.');
  process.exit(1);
}

const t0 = Date.now();
const { styleConfig, poses, families } = loadProjectAssets(opts.preset);
const catalogIndex = loadCatalogIndex();

// Expand selectedSpecs with synthesized identical alias specs (when partner has no own JSON)
const specsToValidate = [];
const seenSpecIds = new Set();
for (const raw of selectedSpecs) {
  if (!seenSpecIds.has(raw.id)) {
    seenSpecIds.add(raw.id);
    specsToValidate.push(raw);
  }
  const partner = getIdenticalPartner(raw.id, overlaps);
  if (partner && !existingSkillIds.has(partner.partnerId) && !seenSpecIds.has(partner.partnerId)) {
    const partnerEntry = catalogIndex.get(partner.partnerId);
    if (partnerEntry) {
      const aliasRaw = synthesizeAliasSpec(raw, partnerEntry, partner.rigAdapt);
      const aliasSvgPath = path.join(outDir, `${aliasRaw.id}.svg`);
      prevSizes.set(aliasRaw.id, fs.existsSync(aliasSvgPath) ? fs.statSync(aliasSvgPath).size : null);
      seenSpecIds.add(aliasRaw.id);
      specsToValidate.push(aliasRaw);
    }
  }
}

// Render each selected skill (reuses renderBatch when no multi-skill filter is set)
const renderedById = new Map();
if (!effectiveSkills) {
  const rendered = renderBatch({
    skillsDir,
    outDir,
    onlyV2: opts.onlyV2,
    presetKey: opts.preset,
  });
  for (const r of rendered) renderedById.set(r.id, r);
} else {
  for (const id of effectiveSkills) {
    const rendered = renderBatch({
      skillsDir,
      outDir,
      filterId: id,
      onlyV2: opts.onlyV2,
      presetKey: opts.preset,
    });
    for (const r of rendered) renderedById.set(r.id, r);
  }
}

let totalErrors = 0;
let totalWarnings = 0;
const reportItems = [];

for (const raw of specsToValidate) {
  const ren = renderedById.get(raw.id);
  const factSheet = loadFactSheetFor(raw.id, opts.factSheet);
  const val = validateSkill(raw, { families, poses, styleConfig, catalogIndex, outDir, factSheet });
  totalErrors += val.errors.length;
  totalWarnings += val.warnings.length;
  const prevBytes = prevSizes.get(raw.id) ?? null;
  const nextBytes = ren?.bytes ?? 0;
  reportItems.push({
    id: val.id,
    aliasOf: raw._aliasOf ?? null,
    engineVersion: val.engineVersion,
    extends: val.extends ?? null,
    phases: val.phases,
    rows: val.rows,
    viewBox: val.viewBox,
    ikPins: val.ikPins,
    maxIkErr: Number(val.maxIkErr.toFixed(4)),
    prevBytes,
    bytes: nextBytes,
    errors: val.errors,
    warnings: val.warnings,
  });
}

const elapsedMs = Date.now() - t0;
const isolation = checkIsolation();
const exportCheck = opts.skipExportCheck ? { ok: true, skipped: true } : runExportCheck();

const isolationFail = opts.strictIsolation && !isolation.ok;
const exitCode = totalErrors > 0 || !exportCheck.ok || isolationFail ? 1 : 0;

if (opts.json) {
  console.log(JSON.stringify({
    preset: styleConfig.preset ?? opts.preset ?? 'default',
    elapsedMs,
    skills: reportItems,
    totalErrors,
    totalWarnings,
    isolation,
    exportCheck,
  }, null, 2));
  process.exit(exitCode);
}

console.log(`Preflight (${styleConfig.presetLabel ?? styleConfig.preset ?? 'default'}) — ${reportItems.length} skill(s) in ${elapsedMs}ms\n`);
for (const item of reportItems) {
  const status = item.errors.length === 0 ? 'PASS' : 'FAIL';
  const rowTag = item.rows > 1 ? ` ${item.rows}rows` : '';
  const kb = `${(item.bytes / 1024).toFixed(1)}KB`;
  const delta = formatDelta(item.prevBytes, item.bytes);
  const ext = item.aliasOf
    ? ` (alias of ${item.aliasOf})`
    : (item.extends ? ` (${item.extends})` : '');
  console.log(
    `${status}  [v${item.engineVersion}] ${item.id.padEnd(18)}  ${String(item.phases).padStart(2)}f${rowTag.padEnd(6)}  ` +
    `${item.viewBox.width}x${item.viewBox.height}`.padEnd(8) +
    `  ${kb.padStart(7)} ${delta.padEnd(8)}  IK:${String(item.ikPins).padStart(2)} err=${item.maxIkErr.toFixed(4)}${ext}`
  );
  for (const e of item.errors) console.log(`      ERROR: ${e}`);
  for (const w of item.warnings) console.log(`      WARN : ${w}`);
}

console.log(`\nValidation: ${totalErrors} error(s), ${totalWarnings} warning(s).`);
if (isolation.ok) {
  console.log(`Isolation : OK (changes confined to skill-redesign/ & kohei-skill-redesign skill)`);
} else {
  console.log(`Isolation : ${opts.strictIsolation ? 'FAIL' : 'WARN'} — changes outside redesign scope:`);
  for (const l of isolation.outside) console.log(`            ${l}`);
}
if (!exportCheck.skipped) {
  console.log(`Export chk: ${exportCheck.ok ? 'OK' : `FAIL — ${exportCheck.message}`}`);
}

process.exit(exitCode);
