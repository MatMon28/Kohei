/**
 * Kohei Skill Graphics Redesign — Batch Render CLI (v2.1)
 * Renders all skill JSON specs under skill-redesign/skills/pilot/ (or --dir)
 * into skill-redesign/output/pilot/<id>.svg.
 *
 * Usage:
 *   node skill-redesign/engine/render-cli.mjs
 *   node skill-redesign/engine/render-cli.mjs --skill cop-mag-PH-II.1
 *   node skill-redesign/engine/render-cli.mjs --preset high-contrast-ink --v2
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveSkillSpec } from './resolve.mjs';
import { applyStylePreset, renderSkillSvg } from './renderer.mjs';
import { getIdenticalPartner, loadOverlaps, synthesizeAliasSpec } from './overlaps.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const redesignRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(redesignRoot, '..');

function loadCatalogIndex() {
  const index = new Map();
  for (const rel of ['public/data/cop-mag-2025.json', 'public/data/cop-wag-2025.json']) {
    const fp = path.join(repoRoot, rel);
    if (!fs.existsSync(fp)) continue;
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
    const list = Array.isArray(parsed) ? parsed : (parsed.skills ?? []);
    for (const item of list) {
      if (item?.id) index.set(item.id, item);
    }
  }
  return index;
}

export function collectExistingSkillIds(root = redesignRoot) {
  const ids = new Set();
  const skillsRoot = path.join(root, 'skills');
  if (!fs.existsSync(skillsRoot)) return ids;
  const visit = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (entry.name.endsWith('.json')) {
        try {
          const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
          ids.add(parsed.id ?? path.basename(entry.name, '.json'));
        } catch {
          ids.add(path.basename(entry.name, '.json'));
        }
      }
    }
  };
  visit(skillsRoot);
  return ids;
}

export function loadProjectAssets(presetKey = null) {
  const rawStyle = JSON.parse(fs.readFileSync(path.join(redesignRoot, 'style.config.json'), 'utf8'));
  const styleConfig = applyStylePreset(rawStyle, presetKey);
  const posesRaw = JSON.parse(fs.readFileSync(path.join(redesignRoot, 'library/poses.json'), 'utf8'));
  const poses = Object.fromEntries(Object.entries(posesRaw).filter(([k]) => !k.startsWith('_')));

  const familiesDir = path.join(redesignRoot, 'families');
  const families = {};
  if (fs.existsSync(familiesDir)) {
    for (const file of fs.readdirSync(familiesDir).filter((f) => f.endsWith('.json')).sort()) {
      const fam = JSON.parse(fs.readFileSync(path.join(familiesDir, file), 'utf8'));
      const key = fam.id ?? path.basename(file, '.json');
      families[key] = fam;
    }
  }
  return { styleConfig, poses, families };
}

export function renderBatch({ skillsDir, outDir, filterId = null, onlyV2 = false, presetKey = null } = {}) {
  const srcDir = skillsDir ?? path.join(redesignRoot, 'skills/pilot');
  const dstDir = outDir ?? path.join(redesignRoot, 'output/pilot');
  fs.mkdirSync(dstDir, { recursive: true });

  const { styleConfig, poses, families } = loadProjectAssets(presetKey);
  const overlaps = loadOverlaps(redesignRoot);
  const catalogIndex = loadCatalogIndex();
  const existingSkillIds = collectExistingSkillIds(redesignRoot);
  const files = fs.readdirSync(srcDir).filter((f) => f.endsWith('.json')).sort();
  const results = [];

  // Resolve --skill <aliasId> back to its on-disk partner when the alias has no own JSON
  let effectiveFilterId = filterId;
  if (filterId && !existingSkillIds.has(filterId)) {
    const partner = getIdenticalPartner(filterId, overlaps);
    if (partner && existingSkillIds.has(partner.partnerId)) {
      effectiveFilterId = partner.partnerId;
    }
  }

  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(srcDir, file), 'utf8'));
    if (effectiveFilterId && raw.id !== effectiveFilterId) continue;
    const isV2 = (raw.engineVersion ?? 1) >= 2 || Boolean(raw.segments || raw.rows);
    if (onlyV2 && !isV2) continue;

    const resolved = resolveSkillSpec(raw, { families, poses, styleConfig });
    const rendered = renderSkillSvg(resolved, styleConfig);
    const outPath = path.join(dstDir, `${resolved.id}.svg`);
    fs.writeFileSync(outPath, rendered.svg, 'utf8');

    results.push({
      id: resolved.id,
      engineVersion: resolved.engineVersion ?? 1,
      outPath,
      bytes: Buffer.byteLength(rendered.svg, 'utf8'),
      viewBox: rendered.viewBox,
      phases: resolved.phases.length,
      rows: resolved.rows?.length ?? 1,
      arrows: resolved.arrows.length,
    });

    const partner = getIdenticalPartner(raw.id, overlaps);
    if (partner && !existingSkillIds.has(partner.partnerId)) {
      const partnerEntry = catalogIndex.get(partner.partnerId);
      if (partnerEntry) {
        const aliasRaw = synthesizeAliasSpec(raw, partnerEntry, partner.rigAdapt);
        const aliasResolved = resolveSkillSpec(aliasRaw, { families, poses, styleConfig });
        const aliasRendered = renderSkillSvg(aliasResolved, styleConfig);
        const aliasOutPath = path.join(dstDir, `${aliasResolved.id}.svg`);
        fs.writeFileSync(aliasOutPath, aliasRendered.svg, 'utf8');

        results.push({
          id: aliasResolved.id,
          aliasOf: raw.id,
          engineVersion: aliasResolved.engineVersion ?? 1,
          outPath: aliasOutPath,
          bytes: Buffer.byteLength(aliasRendered.svg, 'utf8'),
          viewBox: aliasRendered.viewBox,
          phases: aliasResolved.phases.length,
          rows: aliasResolved.rows?.length ?? 1,
          arrows: aliasResolved.arrows.length,
        });
      }
    }
  }
  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const skillIdx = args.indexOf('--skill');
  const filterId = skillIdx >= 0 ? args[skillIdx + 1] : null;
  const dirIdx = args.indexOf('--dir');
  const sub = dirIdx >= 0 ? args[dirIdx + 1] : 'pilot';
  const presetIdx = args.indexOf('--preset');
  const presetKey = presetIdx >= 0 ? args[presetIdx + 1] : null;
  const onlyV2 = args.includes('--v2');

  const t0 = Date.now();
  const results = renderBatch({
    skillsDir: path.join(redesignRoot, 'skills', sub),
    outDir: path.join(redesignRoot, 'output', sub),
    filterId,
    onlyV2,
    presetKey,
  });
  const ms = Date.now() - t0;

  for (const r of results) {
    const rTag = r.rows > 1 ? `, ${r.rows} rows` : '';
    const aTag = r.aliasOf ? ` [alias of ${r.aliasOf}]` : '';
    const kb = `${(r.bytes / 1024).toFixed(1)} KB`;
    console.log(`RENDER  [v${r.engineVersion}] ${r.id.padEnd(20)}  ${String(r.viewBox.width).padStart(3)}x${String(r.viewBox.height).padStart(3)}  ${kb.padStart(8)}  (${r.phases} phases${rTag}, ${r.arrows} arrows)${aTag} -> ${path.relative(process.cwd(), r.outPath)}`);
  }
  console.log(`\nRendered ${results.length} SVG(s) in ${ms}ms.`);
}
