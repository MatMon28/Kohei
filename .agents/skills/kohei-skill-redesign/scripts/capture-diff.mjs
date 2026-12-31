/**
 * Kohei Skill Redesign — Compact Visual QA Contact-Sheet Capture
 *
 * Captures ONE compact side-by-side PNG per QA round showing only the requested
 * skills: [Original CoP | New Light (.kh-mono-mask) | New Dark (.kh-mono-mask) | 48px L/D].
 * Optionally adds a Flat 100% column (--flat) and/or preset comparison strip (--presets).
 *
 * Usage:
 *   node .agents/skills/kohei-skill-redesign/scripts/capture-diff.mjs --skill cop-wag-VT-4.32,cop-mag-HB-II.23
 *   node .agents/skills/kohei-skill-redesign/scripts/capture-diff.mjs --presets --flat
 *   node .agents/skills/kohei-skill-redesign/scripts/capture-diff.mjs --all --dir pilot
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../..');
const redesignRoot = path.join(repoRoot, 'skill-redesign');

const { resolveSkillSpec } = await import(
  pathToFileURL(path.join(redesignRoot, 'engine/resolve.mjs')).href
);
const { applyStylePreset, renderSkillSvg } = await import(
  pathToFileURL(path.join(redesignRoot, 'engine/renderer.mjs')).href
);
const { ensurePreppedRefs, loadCatalogMap } = await import(
  pathToFileURL(path.join(__dirname, 'prep-references.mjs')).href
);
const { collectExistingSkillIds } = await import(
  pathToFileURL(path.join(redesignRoot, 'engine/render-cli.mjs')).href
);
const { loadOverlaps, getIdenticalPartner, synthesizeAliasSpec } = await import(
  pathToFileURL(path.join(redesignRoot, 'engine/overlaps.mjs')).href
);

const MIME = {
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

function parseArgs(argv) {
  const opts = {
    dirs: ['pilot'],
    skills: null,
    all: false,
    preset: null,
    presets: false,
    flat: false,
    out: path.join(redesignRoot, 'gallery/screenshots/diff-sheet.png'),
    perPage: 4,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dir' && argv[i + 1]) opts.dirs = [argv[++i]];
    else if (a === '--dirs' && argv[i + 1]) {
      opts.dirs = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    } else if (a === '--skill' && argv[i + 1]) {
      opts.skills = new Set(argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (a === '--preset' && argv[i + 1]) opts.preset = argv[++i];
    else if (a === '--presets') opts.presets = true;
    else if (a === '--flat') opts.flat = true;
    else if (a === '--all') opts.all = true;
    else if (a === '--out' && argv[i + 1]) opts.out = path.resolve(argv[++i]);
    else if (a === '--per-page' && argv[i + 1]) opts.perPage = Math.max(1, Number(argv[++i]) || 4);
  }
  return opts;
}

function toDataUri(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME[ext] ?? 'application/octet-stream';
  return `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
}

function svgToDataUri(svg) {
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function loadAssets() {
  const rawStyle = JSON.parse(fs.readFileSync(path.join(redesignRoot, 'style.config.json'), 'utf8'));
  const posesRaw = JSON.parse(fs.readFileSync(path.join(redesignRoot, 'library/poses.json'), 'utf8'));
  const poses = Object.fromEntries(Object.entries(posesRaw).filter(([k]) => !k.startsWith('_')));
  const familiesDir = path.join(redesignRoot, 'families');
  const families = {};
  if (fs.existsSync(familiesDir)) {
    for (const file of fs.readdirSync(familiesDir).filter((f) => f.endsWith('.json')).sort()) {
      const fam = JSON.parse(fs.readFileSync(path.join(familiesDir, file), 'utf8'));
      families[fam.id ?? path.basename(file, '.json')] = fam;
    }
  }
  return { rawStyle, poses, families };
}

function renderVariant(raw, { families, poses, rawStyle, presetKey, flat }) {
  const baseCfg = applyStylePreset(rawStyle, presetKey);
  const cfg = flat
    ? { ...baseCfg, phaseProgression: { ...(baseCfg.phaseProgression ?? {}), enabled: false } }
    : baseCfg;
  const resolved = resolveSkillSpec(raw, { families, poses, styleConfig: cfg });
  const rendered = renderSkillSvg(resolved, cfg);
  return {
    uri: svgToDataUri(rendered.svg),
    maskCompatible: cfg.maskCompatible !== false,
    bytes: Buffer.byteLength(rendered.svg, 'utf8'),
    viewBox: rendered.viewBox,
    phases: resolved.phases.length,
    rows: resolved.rows?.length ?? 1,
    engineVersion: raw.engineVersion ?? 1,
  };
}

function renderSvgSlot(v, alt = 'skill') {
  if (v.maskCompatible) {
    return `<span class="kh-mono-mask" style="mask-image:url('${v.uri}');-webkit-mask-image:url('${v.uri}')"></span>`;
  }
  return `<img src="${v.uri}" alt="${escapeHtml(alt)}" />`;
}

function buildHtml(entries, { presetKeys, activeLabel, includeFlat, includePresets, pageLabel }) {
  const rowsHtml = entries.map((e) => {
    const meta = `v${e.main.engineVersion} · ${e.main.phases}f${e.main.rows > 1 ? ` (${e.main.rows} rows)` : ''} · ${e.main.viewBox.width}×${e.main.viewBox.height} · ${(e.main.bytes / 1024).toFixed(1)} KB`;
    const colorCls = e.main.maskCompatible ? '' : ' color-svg';
    const flatCol = includeFlat
      ? `<div class="cell light${colorCls}" data-tone="${e.apparatus}"><div class="cap">Flat 100%</div><div class="stage">${renderSvgSlot(e.flat, e.id)}</div></div>`
      : '';
    const presetStrip = includePresets && presetKeys.length > 1
      ? `<div class="preset-row">${presetKeys.map((pk) => {
          const pv = e.presets[pk];
          const pColorCls = pv.maskCompatible ? '' : ' color-svg';
          return `<div class="pcell${pColorCls}" data-tone="${e.apparatus}"><div class="cap">${escapeHtml(pv.label)} · ${(pv.bytes / 1024).toFixed(1)}KB</div><div class="pstage">${renderSvgSlot(pv, `${e.id} ${pv.label}`)}</div></div>`;
        }).join('')}</div>`
      : '';

    return `
      <section class="card">
        <div class="card-head">
          <div class="title"><strong>${escapeHtml(e.id)}</strong> <span class="badge">${escapeHtml(e.discipline)} ${escapeHtml(e.apparatus)}</span> <span class="name">${escapeHtml(e.nameEn)}</span></div>
          <div class="meta">${escapeHtml(meta)}</div>
        </div>
        <div class="grid ${includeFlat ? 'cols-5' : 'cols-4'}">
          <div class="cell orig">
            <div class="cap">Original CoP</div>
            <div class="stage">${e.origUri ? `<img src="${e.origUri}" alt="orig" />` : '<span class="missing">missing</span>'}</div>
          </div>
          <div class="cell light${colorCls}" data-tone="${e.apparatus}">
            <div class="cap">New Light · ${escapeHtml(activeLabel)}</div>
            <div class="stage">${renderSvgSlot(e.main, e.id)}</div>
          </div>
          <div class="cell dark${colorCls}" data-tone="${e.apparatus}">
            <div class="cap">New Dark · ${escapeHtml(activeLabel)}</div>
            <div class="stage">${e.main.maskCompatible ? renderSvgSlot(e.main, e.id) : `<div class="paper-backing">${renderSvgSlot(e.main, e.id)}</div>`}</div>
          </div>
          ${flatCol}
          <div class="cell thumbs">
            <div class="cap">48px Card</div>
            <div class="thumb-stack">
              <div class="thumb light${colorCls}" data-tone="${e.apparatus}">${renderSvgSlot(e.main, e.id)}</div>
              <div class="thumb dark${colorCls}" data-tone="${e.apparatus}">${e.main.maskCompatible ? renderSvgSlot(e.main, e.id) : `<div class="paper-backing-sm">${renderSvgSlot(e.main, e.id)}</div>`}</div>
            </div>
          </div>
        </div>
        ${presetStrip}
      </section>`;
  }).join('\n');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 14px; font-family: system-ui, -apple-system, sans-serif; background: #e8e2d7; color: #24201c; }
  header { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 10px; font-size: 12px; }
  header h1 { margin: 0; font-size: 15px; font-weight: 800; }
  header span { color: #5b534b; }
  .card { background: #fbf8f2; border: 1px solid #d5cbb8; border-radius: 10px; padding: 10px; margin-bottom: 10px; }
  .card-head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; margin-bottom: 8px; }
  .title { font-size: 12px; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .badge { display: inline-block; padding: 1px 6px; border-radius: 999px; background: #eae3d5; font-weight: 700; font-size: 10px; margin: 0 4px; }
  .name { color: #5d544b; font-size: 11px; }
  .meta { font-family: ui-monospace, monospace; font-size: 10.5px; color: #5d544b; white-space: nowrap; }
  .grid { display: grid; gap: 8px; align-items: stretch; }
  .cols-4 { grid-template-columns: 1fr 1.2fr 1.2fr 82px; }
  .cols-5 { grid-template-columns: 0.95fr 1.1fr 1.1fr 1.05fr 82px; }
  .cell { border-radius: 8px; border: 1px solid var(--tone-border, #d8cfc0); background: var(--tone-soft, #fff); color: var(--tone-ink, #24201c); padding: 6px; display: flex; flex-direction: column; }
  .cell.orig { background: #ffffff; border-color: #d8cfc0; color: #444; }
  .cell.thumbs { background: #f3ede2; border-color: #d8cfc0; align-items: center; }
  .cap { font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; opacity: 0.72; margin-bottom: 4px; }
  .stage { height: 185px; display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .stage img { max-width: 100%; max-height: 100%; object-fit: contain; }
  .paper-backing { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; border-radius: 6px; padding: 6px; background: #F5F2EB; }
  .paper-backing-sm { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; border-radius: 5px; padding: 2px; background: #F5F2EB; }
  .thumb-stack { flex: 1; display: flex; flex-direction: column; gap: 8px; align-items: center; justify-content: center; }
  .thumb { width: 52px; height: 52px; padding: 3px; border-radius: 8px; background: var(--tone-soft); color: var(--tone-ink); border: 1px solid var(--tone-border); display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .thumb img { width: 100%; height: 100%; object-fit: contain; display: block; }
  .kh-mono-mask { display: block; width: 100%; height: 100%; background-color: currentColor; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; -webkit-mask-position: center; mask-position: center; -webkit-mask-size: contain; mask-size: contain; }
  .preset-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; margin-top: 8px; }
  .pcell { border-radius: 8px; border: 1px solid var(--tone-border); background: var(--tone-soft); color: var(--tone-ink); padding: 5px 6px; }
  .pstage { height: 120px; display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .pstage img { max-width: 100%; max-height: 100%; object-fit: contain; }
  .missing { font-size: 11px; color: #a33; }

  .light[data-tone="FX"], .pcell[data-tone="FX"] { --tone-soft: #E6F8EB; --tone-ink: #17432A; --tone-border: #C9EFD3; }
  .light[data-tone="PH"], .pcell[data-tone="PH"] { --tone-soft: #FBE9E9; --tone-ink: #702D32; --tone-border: #F6D0D0; }
  .light[data-tone="SR"], .pcell[data-tone="SR"] { --tone-soft: #E8F3FF; --tone-ink: #183F66; --tone-border: #CFE7FE; }
  .light[data-tone="VT"], .pcell[data-tone="VT"] { --tone-soft: #FDF3E0; --tone-ink: #6F4410; --tone-border: #FAE0B4; }
  .light[data-tone="PB"], .pcell[data-tone="PB"] { --tone-soft: #FCF4D6; --tone-ink: #5D4911; --tone-border: #F7E9AA; }
  .light[data-tone="HB"], .pcell[data-tone="HB"] { --tone-soft: #F0E9FF; --tone-ink: #49346F; --tone-border: #E2D6FF; }
  .light[data-tone="UB"], .pcell[data-tone="UB"] { --tone-soft: #F0E9FF; --tone-ink: #49346F; --tone-border: #E2D6FF; }
  .light[data-tone="BB"], .pcell[data-tone="BB"] { --tone-soft: #FBE9E9; --tone-ink: #702D32; --tone-border: #F6D0D0; }

  .dark[data-tone="FX"] { --tone-soft: #314C3B; --tone-ink: #CDEBD4; --tone-border: #44634F; }
  .dark[data-tone="PH"] { --tone-soft: #563239; --tone-ink: #FFD9DD; --tone-border: #71444C; }
  .dark[data-tone="SR"] { --tone-soft: #2E4354; --tone-ink: #CFE5F7; --tone-border: #445B6D; }
  .dark[data-tone="VT"] { --tone-soft: #4F3E2D; --tone-ink: #F3DFC4; --tone-border: #695744; }
  .dark[data-tone="PB"] { --tone-soft: #494528; --tone-ink: #F0E8B0; --tone-border: #615D3B; }
  .dark[data-tone="HB"] { --tone-soft: #423959; --tone-ink: #E8DEFB; --tone-border: #5A5072; }
  .dark[data-tone="UB"] { --tone-soft: #423959; --tone-ink: #E8DEFB; --tone-border: #5A5072; }
  .dark[data-tone="BB"] { --tone-soft: #563239; --tone-ink: #FFD9DD; --tone-border: #71444C; }
</style>
</head>
<body>
  <header>
    <h1>Kohei Skill Redesign — QA Diff Sheet ${escapeHtml(pageLabel)}</h1>
    <span>Preset: ${escapeHtml(activeLabel)}${includePresets ? ' + Preset A/B' : ''}${includeFlat ? ' + Flat 100%' : ''}</span>
  </header>
  ${rowsHtml}
</body>
</html>`;
}

const opts = parseArgs(process.argv.slice(2));
const { rawStyle, poses, families } = loadAssets();
const activePresetKey = opts.preset ?? rawStyle.preset ?? null;
const presetDefs = rawStyle.presets ?? {};
const presetKeys = Object.keys(presetDefs);
const activeLabel = (activePresetKey && presetDefs[activePresetKey]?.label) || rawStyle.presetLabel || activePresetKey || 'default';

const overlaps = loadOverlaps(redesignRoot);
const catalogMap = loadCatalogMap(repoRoot);
const existingSkillIds = collectExistingSkillIds(redesignRoot);

const selected = [];
const seenIds = new Set();
for (const dirName of opts.dirs) {
  const skillsDir = path.join(redesignRoot, 'skills', dirName);
  if (!fs.existsSync(skillsDir)) {
    console.error(`Skills directory not found: ${path.relative(repoRoot, skillsDir)}`);
    process.exit(1);
  }
  for (const file of fs.readdirSync(skillsDir).filter((f) => f.endsWith('.json')).sort()) {
    const raw = JSON.parse(fs.readFileSync(path.join(skillsDir, file), 'utf8'));
    const partner = getIdenticalPartner(raw.id, overlaps);
    const hasSynthAlias = Boolean(partner && !existingSkillIds.has(partner.partnerId) && catalogMap.has(partner.partnerId));
    const aliasMatches = hasSynthAlias && opts.skills?.has(partner.partnerId);

    if (opts.skills) {
      if (opts.skills.has(raw.id) && !seenIds.has(raw.id)) {
        seenIds.add(raw.id);
        selected.push(raw);
      }
      if (aliasMatches && !seenIds.has(partner.partnerId)) {
        const aliasRaw = synthesizeAliasSpec(raw, catalogMap.get(partner.partnerId), partner.rigAdapt);
        seenIds.add(aliasRaw.id);
        selected.push(aliasRaw);
      }
      continue;
    }

    if (!opts.all) {
      const isV2 = (raw.engineVersion ?? 1) >= 2 || Boolean(raw.segments || raw.rows);
      if (!isV2) continue;
    }
    if (!seenIds.has(raw.id)) {
      seenIds.add(raw.id);
      selected.push(raw);
    }
    if (hasSynthAlias && !seenIds.has(partner.partnerId)) {
      const aliasRaw = synthesizeAliasSpec(raw, catalogMap.get(partner.partnerId), partner.rigAdapt);
      seenIds.add(aliasRaw.id);
      selected.push(aliasRaw);
    }
  }
}

if (selected.length === 0) {
  console.error('No matching skills found.');
  process.exit(1);
}

const preppedRefs = await ensurePreppedRefs(selected, { silent: true });

const entries = selected.map((raw) => {
  const main = renderVariant(raw, { families, poses, rawStyle, presetKey: activePresetKey, flat: false });
  const flat = opts.flat
    ? renderVariant(raw, { families, poses, rawStyle, presetKey: activePresetKey, flat: true })
    : null;
  const presets = {};
  if (opts.presets) {
    for (const pk of presetKeys) {
      const ren = renderVariant(raw, { families, poses, rawStyle, presetKey: pk, flat: false });
      presets[pk] = { ...ren, label: presetDefs[pk].label ?? pk };
    }
  }
  const refRec = preppedRefs.get(raw.id);
  const origFile = (refRec?.refStatus === 'ok' && refRec.outRel)
    ? path.join(repoRoot, refRec.outRel)
    : (raw.originalRef ? path.join(repoRoot, raw.originalRef) : null);
  const origUri = origFile ? toDataUri(origFile) : null;
  return {
    id: raw.id,
    discipline: raw.discipline,
    apparatus: raw.apparatus,
    nameEn: raw.nameEn ?? raw.id,
    origUri,
    main,
    flat,
    presets,
  };
});

fs.mkdirSync(path.dirname(opts.out), { recursive: true });
const pages = [];
for (let i = 0; i < entries.length; i += opts.perPage) {
  pages.push(entries.slice(i, i + opts.perPage));
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));

try {
  for (let i = 0; i < pages.length; i++) {
    const outPath = pages.length === 1
      ? opts.out
      : opts.out.replace(/(\.[^.]+)$/, `-${i + 1}$1`);
    const pageLabel = pages.length > 1 ? `(${i + 1}/${pages.length})` : `(${entries.length} skill${entries.length === 1 ? '' : 's'})`;
    const html = buildHtml(pages[i], {
      presetKeys,
      activeLabel,
      includeFlat: opts.flat,
      includePresets: opts.presets,
      pageLabel,
    });
    await page.setContent(html, { waitUntil: 'load' });
    await page.waitForTimeout(150);
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: 1280, height: Math.max(240, height) });
    await page.waitForTimeout(100);
    await page.screenshot({ path: outPath, fullPage: true });
    const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
    console.log(`CAPTURED  ${path.relative(repoRoot, outPath)}  (1280x${height}, ${kb} KB)`);
  }
} finally {
  await browser.close();
}

if (pageErrors.length > 0) {
  console.error('Page errors:', pageErrors);
  process.exit(1);
}
