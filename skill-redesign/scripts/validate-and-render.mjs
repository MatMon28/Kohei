import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveSkillSpec } from '../src/kohei/engine/resolve.mjs';
import { renderSkillSvg } from '../src/kohei/engine/renderer.mjs';
import { validateSkill, validateMonoMaskSvg } from '../src/kohei/engine/validate.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDirBp = path.join(rootDir, 'public/rendered');
const outDirMono = path.join(rootDir, 'public/rendered-mono');
fs.mkdirSync(outDirBp, { recursive: true });
fs.mkdirSync(outDirMono, { recursive: true });

const styleConfig = JSON.parse(fs.readFileSync(path.join(rootDir, 'src/kohei/style.config.json'), 'utf8'));
const poses = JSON.parse(fs.readFileSync(path.join(rootDir, 'src/kohei/library/poses.json'), 'utf8'));

const families = {};
const famDir = path.join(rootDir, 'src/kohei/families');
for (const f of fs.readdirSync(famDir)) {
  if (!f.endsWith('.json')) continue;
  const obj = JSON.parse(fs.readFileSync(path.join(famDir, f), 'utf8'));
  families[obj.id || path.basename(f, '.json')] = obj;
}

const bpStyle = {
  ...styleConfig,
  ...(styleConfig.presets?.['precision-blueprint'] ?? {}),
  preset: 'precision-blueprint',
  activePreset: 'precision-blueprint',
};

const monoStyle = {
  ...styleConfig,
  ...(styleConfig.presets?.['classic-crisp'] ?? {}),
  colors: undefined,
  cues: undefined,
  preset: 'classic-crisp',
  activePreset: 'classic-crisp',
};

const targetMeta = JSON.parse(fs.readFileSync(path.join(rootDir, 'src/kohei/target-metadata.json'), 'utf8'));
const catalogIndex = new Map(targetMeta.map((m) => [m.id, m]));
const dirArg = process.argv.find((a) => a.startsWith('--dir='));
const skillDirName = dirArg ? dirArg.slice('--dir='.length) : 'base_vt_last33';
const skillDir = path.join(rootDir, 'src/kohei/skills', skillDirName);
const onlyIdsArg = process.argv.find((a) => a.startsWith('--ids='));
const onlyIds = onlyIdsArg ? new Set(onlyIdsArg.slice('--ids='.length).split(',')) : null;

if (!onlyIds) {
  fs.rmSync(outDirBp, { recursive: true, force: true });
  fs.rmSync(outDirMono, { recursive: true, force: true });
  fs.mkdirSync(outDirBp, { recursive: true });
  fs.mkdirSync(outDirMono, { recursive: true });
}

let totalErrors = 0;
let totalWarnings = 0;
let validatedCount = 0;

for (let i = 0; i < targetMeta.length; i++) {
  const meta = targetMeta[i];
  if (onlyIds && !onlyIds.has(meta.id)) continue;
  const filePath = path.join(skillDir, `${meta.id}.json`);
  if (!fs.existsSync(filePath)) {
    continue;
  }
  validatedCount++;
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));

  // 1. Render Precision Blueprint (multi-color)
  const resolvedBp = resolveSkillSpec(raw, { families, poses, styleConfig: bpStyle });
  const renderedBp = renderSkillSvg(resolvedBp, bpStyle);
  fs.writeFileSync(path.join(outDirBp, `${meta.id}.svg`), renderedBp.svg, 'utf8');

  // 2. Render Classic Crisp (.kh-mono-mask parity check)
  const resolvedMono = resolveSkillSpec(raw, { families, poses, styleConfig: monoStyle });
  const renderedMono = renderSkillSvg(resolvedMono, monoStyle);
  fs.writeFileSync(path.join(outDirMono, `${meta.id}.svg`), renderedMono.svg, 'utf8');

  // 3. Validate skill (geometry, IK, straight limbs, continuity, arrows, BP palette)
  const res = validateSkill(raw, {
    families,
    poses,
    styleConfig: bpStyle,
    catalogIndex,
    outDir: outDirBp,
  });

  // 4. Also validate Classic Crisp monochrome mask compliance
  const monoErrs = validateMonoMaskSvg(renderedMono.svg, monoStyle);
  for (const me of monoErrs) res.errors.push(`[classic-crisp] ${me}`);

  const status = res.errors.length === 0 && res.warnings.length === 0 ? 'PASS' : (res.errors.length === 0 ? 'WARN' : 'FAIL');
  console.log(`[${String(i + 1).padStart(2, ' ')}] ${status.padEnd(4)} ${meta.id} (${res.errors.length} err, ${res.warnings.length} warn)`);
  for (const e of res.errors) {
    console.log(`      ERR:  ${e}`);
    totalErrors++;
  }
  for (const w of res.warnings) {
    console.log(`      WARN: ${w}`);
    totalWarnings++;
  }
}

console.log(`\nSummary: ${validatedCount} skills | ${totalErrors} errors | ${totalWarnings} warnings`);
if (totalErrors > 0) process.exit(1);
