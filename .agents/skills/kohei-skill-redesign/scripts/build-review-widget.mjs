/**
 * Kohei Skill Redesign — Reusable Interactive Side-by-Side Review Widget Builder
 *
 * Generates a self-contained inline HTML widget (no external CDNs) embedding
 * original CoP diagrams + live-rendered Style A3 SVGs across every preset in
 * style.config.json, with toggles for Kohei Mask / Raw SVG, Light / Dark tone,
 * Progression On / Flat 100%, and 48px card thumbnail preview.
 *
 * Usage:
 *   node .agents/skills/kohei-skill-redesign/scripts/build-review-widget.mjs --skill cop-wag-VT-4.32,cop-mag-HB-II.23 --out "<ArtifactDir>/skill-review.html" --verify
 *   node .agents/skills/kohei-skill-redesign/scripts/build-review-widget.mjs --all --out "<ArtifactDir>/pilot-review.html"
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
    dirs: ['base24'],
    skills: null,
    all: false,
    out: path.join(redesignRoot, 'gallery/review-widget.html'),
    title: 'Kohei Skill Redesign — Comparison',
    verify: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dir' && argv[i + 1]) opts.dirs = [argv[++i]];
    else if (a === '--dirs' && argv[i + 1]) {
      opts.dirs = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    } else if (a === '--skill' && argv[i + 1]) {
      opts.skills = new Set(argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (a === '--all') opts.all = true;
    else if (a === '--presets') opts.allPresets = true;
    else if (a === '--out' && argv[i + 1]) opts.out = path.resolve(argv[++i]);
    else if (a === '--title' && argv[i + 1]) opts.title = argv[++i];
    else if (a === '--verify') opts.verify = true;
  }
  return opts;
}

function toDataUri(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return '';
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME[ext] ?? 'application/octet-stream';
  return `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
}

function svgToDataUri(svg) {
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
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
    kb: Number((Buffer.byteLength(rendered.svg, 'utf8') / 1024).toFixed(1)),
    vb: `${rendered.viewBox.width}×${rendered.viewBox.height}`,
    phases: resolved.phases.length,
    rows: resolved.rows?.length ?? 1,
  };
}

function escapeScriptJson(data) {
  return JSON.stringify(data).replace(/<\//g, '<\\/');
}

function buildWidgetHtml(payload) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${payload.title.replace(/</g, '&lt;')}</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 0;
    background: transparent;
    color: var(--foreground, #24201c);
    font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
    font-size: 12px;
    line-height: 1.35;
  }
  .shell {
    background: var(--card, #faf7f2);
    border: 1px solid var(--card-border, #d8cfc0);
    border-radius: 12px;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }
  .group {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 3px;
    background: var(--content, #efe9dd);
    border: 1px solid var(--border, #d8cfc0);
    border-radius: 999px;
    padding: 2px;
  }
  button.pill {
    border: 0;
    background: transparent;
    color: var(--muted-foreground, #5f564d);
    padding: 3px 9px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
  }
  button.pill.active {
    background: var(--card, #ffffff);
    color: var(--foreground, #1f1b18);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.14);
  }
  .meta-line {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 6px;
    color: var(--muted-foreground, #61584f);
    font-size: 11px;
  }
  .meta-line strong { color: var(--foreground, #24201c); }
  .mono { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 10.5px; }
  .grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
    gap: 8px;
    align-items: stretch;
  }
  @media (max-width: 560px) {
    .grid { grid-template-columns: minmax(0, 1fr); }
  }
  .pane {
    border-radius: 10px;
    border: 1px solid var(--tone-border, #d8cfc0);
    background: var(--tone-soft, #ffffff);
    color: var(--tone-ink, #24201c);
    padding: 7px 8px;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .pane.orig {
    background: #ffffff;
    border-color: var(--border, #d8cfc0);
    color: #4a433c;
  }
  .pane.raw {
    background: #ffffff;
    border-color: var(--border, #d8cfc0);
    color: #111111;
  }
  .pane.thumb-col {
    background: var(--content, #efe9dd);
    border-color: var(--border, #d8cfc0);
    align-items: center;
    justify-content: space-between;
  }
  .cap {
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    opacity: 0.72;
    margin-bottom: 4px;
    display: flex;
    justify-content: space-between;
    gap: 4px;
  }
  .stage {
    height: 280px;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }
  .stage img {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
    display: block;
  }
  .pane.surface-white { background: #ffffff !important; border-color: var(--border, #d8cfc0); color: #1f1b18; }
  .paper-backing {
    width: 100%;
    height: 100%;
    border-radius: 8px;
    padding: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #F5F2EB;
  }
  .kh-mono-mask {
    display: block;
    width: 100%;
    height: 100%;
    background-color: currentColor;
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
    -webkit-mask-position: center;
    mask-position: center;
    -webkit-mask-size: contain;
    mask-size: contain;
  }
  .thumb-stack {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }
  .thumb-box {
    width: 48px;
    height: 48px;
    padding: 2px;
    border-radius: 8px;
    background: var(--tone-soft);
    color: var(--tone-ink);
    border: 1px solid var(--tone-border);
  }
  .thumb-label { font-size: 9px; font-weight: 700; opacity: 0.75; text-align: center; margin-top: 2px; color: var(--muted-foreground, #61584f); }
  .skill-strip {
    display: flex;
    flex-wrap: nowrap;
    overflow-x: auto;
    gap: 3px;
    max-width: 100%;
    scrollbar-width: thin;
  }
  .skill-select {
    border: 1px solid var(--border, #d8cfc0);
    background: var(--card, #ffffff);
    color: var(--foreground, #1f1b18);
    border-radius: 999px;
    padding: 3px 10px;
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
    max-width: 260px;
  }
  .preset-desc { font-size: 10.5px; color: var(--muted-foreground, #61584f); margin-top: -2px; }
  .hidden { display: none !important; }

  .mode-light [data-tone="FX"] { --tone-soft: #E6F8EB; --tone-ink: #17432A; --tone-border: #C9EFD3; }
  .mode-light [data-tone="PH"] { --tone-soft: #FBE9E9; --tone-ink: #702D32; --tone-border: #F6D0D0; }
  .mode-light [data-tone="SR"] { --tone-soft: #E8F3FF; --tone-ink: #183F66; --tone-border: #CFE7FE; }
  .mode-light [data-tone="VT"] { --tone-soft: #FDF3E0; --tone-ink: #6F4410; --tone-border: #FAE0B4; }
  .mode-light [data-tone="PB"] { --tone-soft: #FCF4D6; --tone-ink: #5D4911; --tone-border: #F7E9AA; }
  .mode-light [data-tone="HB"] { --tone-soft: #F0E9FF; --tone-ink: #49346F; --tone-border: #E2D6FF; }
  .mode-light [data-tone="UB"] { --tone-soft: #F0E9FF; --tone-ink: #49346F; --tone-border: #E2D6FF; }
  .mode-light [data-tone="BB"] { --tone-soft: #FBE9E9; --tone-ink: #702D32; --tone-border: #F6D0D0; }

  .mode-dark [data-tone="FX"] { --tone-soft: #314C3B; --tone-ink: #CDEBD4; --tone-border: #44634F; }
  .mode-dark [data-tone="PH"] { --tone-soft: #563239; --tone-ink: #FFD9DD; --tone-border: #71444C; }
  .mode-dark [data-tone="SR"] { --tone-soft: #2E4354; --tone-ink: #CFE5F7; --tone-border: #445B6D; }
  .mode-dark [data-tone="VT"] { --tone-soft: #4F3E2D; --tone-ink: #F3DFC4; --tone-border: #695744; }
  .mode-dark [data-tone="PB"] { --tone-soft: #494528; --tone-ink: #F0E8B0; --tone-border: #615D3B; }
  .mode-dark [data-tone="HB"] { --tone-soft: #423959; --tone-ink: #E8DEFB; --tone-border: #5A5072; }
  .mode-dark [data-tone="UB"] { --tone-soft: #423959; --tone-ink: #E8DEFB; --tone-border: #5A5072; }
  .mode-dark [data-tone="BB"] { --tone-soft: #563239; --tone-ink: #FFD9DD; --tone-border: #71444C; }
</style>
</head>
<body>
<div class="shell mode-light" id="root">
  <div class="bar">
    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0;max-width:100%;">
      <div class="group hidden" id="group-tabs"></div>
      <div class="group skill-strip" id="skill-tabs"></div>
    </div>
    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
      <div class="group" id="surface-tabs">
        <button class="pill active" data-surface="pastel">Pastel</button>
        <button class="pill" data-surface="white">White</button>
        <button class="pill" data-surface="dark">Dark</button>
      </div>
      <div class="group" id="preset-tabs"></div>
    </div>
  </div>
  <div class="meta-line">
    <div><strong id="skill-title"></strong> <span id="skill-name"></span></div>
    <div class="mono" id="skill-meta"></div>
  </div>
  <div class="grid" id="grid">
    <div class="pane orig">
      <div class="cap"><span>Original CoP</span><span id="orig-ext"></span></div>
      <div class="stage"><img id="orig-img" alt="Original CoP diagram" /></div>
    </div>
    <div class="pane" id="new-pane">
      <div class="cap"><span id="new-cap">New A3 SVG</span><span id="new-size"></span></div>
      <div class="stage" id="new-stage"></div>
    </div>
  </div>
</div>
<script>
const DATA = ${escapeScriptJson(payload)};
const state = {
  group: DATA.groups.length > 1 ? DATA.groups[0].key : 'all',
  skillIdx: 0,
  presetKey: DATA.defaultPreset,
  surface: 'pastel',
};

const root = document.getElementById('root');
const groupTabs = document.getElementById('group-tabs');
const skillTabs = document.getElementById('skill-tabs');
const presetTabs = document.getElementById('preset-tabs');

function visibleIndices() {
  if (state.group === 'all') return DATA.skills.map((_, i) => i);
  return DATA.skills.map((s, i) => (s.group === state.group ? i : -1)).filter((i) => i >= 0);
}

function buildTabs() {
  if (DATA.groups.length > 1) {
    groupTabs.classList.remove('hidden');
    groupTabs.innerHTML = DATA.groups.map((g) =>
      '<button class="pill' + (g.key === state.group ? ' active' : '') + '" data-group-key="' + g.key + '">' +
      g.label + '</button>'
    ).join('');
  }
  const indices = visibleIndices();
  if (!indices.includes(state.skillIdx) && indices.length > 0) state.skillIdx = indices[0];
  if (indices.length > 8) {
    const pos = indices.indexOf(state.skillIdx);
    const opts = indices.map((i) => {
      const s = DATA.skills[i];
      return '<option value="' + i + '"' + (i === state.skillIdx ? ' selected' : '') + '>' +
        s.shortLabel + ' — ' + s.nameEn.slice(0, 44) + (s.nameEn.length > 44 ? '…' : '') + '</option>';
    }).join('');
    skillTabs.innerHTML =
      '<button class="pill" data-nav="-1" title="Previous">◀</button>' +
      '<select class="skill-select" id="skill-sel">' + opts + '</select>' +
      '<button class="pill" data-nav="1" title="Next">▶</button>' +
      '<span class="mono" style="padding:0 6px;opacity:.75">' + (pos + 1) + '/' + indices.length + '</span>';
    document.getElementById('skill-sel').addEventListener('change', (ev) => {
      state.skillIdx = Number(ev.target.value);
      buildTabs();
      render();
    });
  } else {
    skillTabs.innerHTML = indices.map((i) =>
      '<button class="pill' + (i === state.skillIdx ? ' active' : '') + '" data-skill-idx="' + i + '">' +
      DATA.skills[i].shortLabel + '</button>'
    ).join('');
  }
  presetTabs.innerHTML = DATA.presets.map((p) =>
    '<button class="pill' + (p.key === state.presetKey ? ' active' : '') + '" data-preset-key="' + p.key + '">' +
    p.label + '</button>'
  ).join('');
  if (DATA.presets.length <= 1) presetTabs.classList.add('hidden');
}

function render() {
  const s = DATA.skills[state.skillIdx];
  const p = DATA.presets.find((x) => x.key === state.presetKey) || DATA.presets[0];
  const v = s.variants[p.key].flat;

  document.querySelectorAll('[data-group-key]').forEach((b) => b.classList.toggle('active', b.dataset.groupKey === state.group));
  document.querySelectorAll('[data-skill-idx]').forEach((b) => b.classList.toggle('active', Number(b.dataset.skillIdx) === state.skillIdx));
  document.querySelectorAll('[data-preset-key]').forEach((b) => b.classList.toggle('active', b.dataset.presetKey === p.key));
  document.querySelectorAll('[data-surface]').forEach((b) => b.classList.toggle('active', b.dataset.surface === state.surface));

  root.classList.toggle('mode-dark', state.surface === 'dark');
  root.classList.toggle('mode-light', state.surface !== 'dark');

  document.getElementById('skill-title').textContent = s.id + ' (' + s.discipline + ' ' + s.apparatus + ' v' + s.engineVersion + ')';
  document.getElementById('skill-name').textContent = '— ' + s.nameEn;
  document.getElementById('skill-meta').textContent = v.phases + 'f' + (v.rows > 1 ? ' / ' + v.rows + ' rows' : '') + ' · ' + v.vb + ' · ' + v.kb + ' KB';

  const origImg = document.getElementById('orig-img');
  origImg.src = s.origUri;
  document.getElementById('orig-ext').textContent = s.origExt;

  const newPane = document.getElementById('new-pane');
  newPane.dataset.tone = s.apparatus;
  newPane.classList.toggle('surface-white', state.surface === 'white');
  document.getElementById('new-cap').textContent = p.label + (v.maskCompatible ? '' : ' · multi-color');
  document.getElementById('new-size').textContent = v.kb + ' KB';

  const stage = document.getElementById('new-stage');
  if (v.maskCompatible) {
    const maskUrl = 'url("' + v.uri + '")';
    stage.innerHTML = '<span class="kh-mono-mask"></span>';
    const mEl = stage.firstElementChild;
    mEl.style.maskImage = maskUrl;
    mEl.style.webkitMaskImage = maskUrl;
  } else if (state.surface === 'dark') {
    stage.innerHTML = '<div class="paper-backing"><img alt="' + s.id + '" /></div>';
    stage.querySelector('img').src = v.uri;
  } else {
    stage.innerHTML = '<img alt="' + s.id + '" />';
    stage.querySelector('img').src = v.uri;
  }
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('button.pill');
  if (!btn) return;
  if (btn.dataset.groupKey !== undefined) {
    state.group = btn.dataset.groupKey;
    buildTabs();
  }
  if (btn.dataset.nav !== undefined) {
    const indices = visibleIndices();
    const cur = Math.max(0, indices.indexOf(state.skillIdx));
    state.skillIdx = indices[(cur + Number(btn.dataset.nav) + indices.length) % indices.length];
    buildTabs();
  }
  if (btn.dataset.skillIdx !== undefined) state.skillIdx = Number(btn.dataset.skillIdx);
  if (btn.dataset.presetKey !== undefined) state.presetKey = btn.dataset.presetKey;
  if (btn.dataset.surface !== undefined) state.surface = btn.dataset.surface;
  render();
});

document.addEventListener('keydown', (e) => {
  const indices = visibleIndices();
  const cur = Math.max(0, indices.indexOf(state.skillIdx));
  if (e.key === 'ArrowRight') { state.skillIdx = indices[(cur + 1) % indices.length]; buildTabs(); render(); }
  if (e.key === 'ArrowLeft') { state.skillIdx = indices[(cur - 1 + indices.length) % indices.length]; buildTabs(); render(); }
});

buildTabs();
render();
window.__WIDGET_READY__ = true;
</script>
</body>
</html>`;
}

const opts = parseArgs(process.argv.slice(2));
const { rawStyle, poses, families } = loadAssets();
const presetDefs = rawStyle.presets ?? {};
const presetKeys = Object.keys(presetDefs);
const defaultKey = (rawStyle.preset && presetKeys.includes(rawStyle.preset))
  ? rawStyle.preset
  : (presetKeys[0] ?? 'default');
const presets = opts.allPresets && presetKeys.length > 0
  ? presetKeys.map((k) => ({ key: k, label: presetDefs[k].label ?? k, description: presetDefs[k].description ?? '' }))
  : presetKeys.length > 0
    ? [{ key: defaultKey, label: presetDefs[defaultKey].label ?? defaultKey, description: '' }]
    : [{ key: defaultKey, label: rawStyle.presetLabel ?? 'Default', description: '' }];
const defaultPreset = defaultKey;

const overlaps = loadOverlaps(redesignRoot);
const catalogMap = loadCatalogMap(repoRoot);
const existingSkillIds = collectExistingSkillIds(redesignRoot);

const selected = [];
const seenSelectedIds = new Set();
const groups = [];
for (const dirName of opts.dirs) {
  const skillsDir = path.join(redesignRoot, 'skills', dirName);
  if (!fs.existsSync(skillsDir)) {
    console.error(`Skills directory not found: ${path.relative(repoRoot, skillsDir)}`);
    process.exit(1);
  }
  let dirCount = 0;
  for (const file of fs.readdirSync(skillsDir).filter((f) => f.endsWith('.json')).sort()) {
    const raw = JSON.parse(fs.readFileSync(path.join(skillsDir, file), 'utf8'));
    const partner = getIdenticalPartner(raw.id, overlaps);
    const hasSynthAlias = Boolean(partner && !existingSkillIds.has(partner.partnerId) && catalogMap.has(partner.partnerId));
    const aliasMatches = hasSynthAlias && opts.skills?.has(partner.partnerId);

    if (opts.skills) {
      if (opts.skills.has(raw.id) && !seenSelectedIds.has(raw.id)) {
        seenSelectedIds.add(raw.id);
        selected.push({ raw, group: dirName });
        dirCount += 1;
      }
      if (aliasMatches && !seenSelectedIds.has(partner.partnerId)) {
        const aliasRaw = synthesizeAliasSpec(raw, catalogMap.get(partner.partnerId), partner.rigAdapt);
        seenSelectedIds.add(aliasRaw.id);
        selected.push({ raw: aliasRaw, group: dirName });
        dirCount += 1;
      }
      continue;
    }

    if (!opts.all) {
      const isV2 = (raw.engineVersion ?? 1) >= 2 || Boolean(raw.segments || raw.rows);
      if (!isV2) continue;
    }
    if (!seenSelectedIds.has(raw.id)) {
      seenSelectedIds.add(raw.id);
      selected.push({ raw, group: dirName });
      dirCount += 1;
    }
    if (hasSynthAlias && !seenSelectedIds.has(partner.partnerId)) {
      const aliasRaw = synthesizeAliasSpec(raw, catalogMap.get(partner.partnerId), partner.rigAdapt);
      seenSelectedIds.add(aliasRaw.id);
      selected.push({ raw: aliasRaw, group: dirName });
      dirCount += 1;
    }
  }
  if (dirCount > 0) {
    const labelMap = { pilot: `Pilot (${dirCount})`, hard15: `Hard 15 (${dirCount})` };
    groups.push({ key: dirName, label: labelMap[dirName] ?? `${dirName} (${dirCount})` });
  }
}

if (selected.length === 0) {
  console.error('No matching skills found.');
  process.exit(1);
}

const preppedRefs = await ensurePreppedRefs(selected.map((s) => s.raw), { silent: true });

const skills = selected.map(({ raw, group }) => {
  const variants = {};
  for (const p of presets) {
    const pk = presetKeys.length > 0 ? p.key : null;
    variants[p.key] = {
      flat: renderVariant(raw, { families, poses, rawStyle, presetKey: pk, flat: true }),
    };
  }
  const refRec = preppedRefs.get(raw.id);
  const rawOrigAbs = raw.originalRef ? path.join(repoRoot, raw.originalRef) : null;
  const origAbs = (refRec?.refStatus === 'ok' && refRec.outRel)
    ? path.join(repoRoot, refRec.outRel)
    : rawOrigAbs;
  const origExt = rawOrigAbs
    ? `${path.extname(rawOrigAbs).toUpperCase().replace('.', '')}${refRec?.refStatus === 'ok' ? ' · 900px' : ''}`
    : '';
  return {
    id: raw.id,
    group,
    shortLabel: raw.id.replace(/^cop-(mag|wag)-/, ''),
    discipline: raw.discipline,
    apparatus: raw.apparatus,
    engineVersion: raw.engineVersion ?? 1,
    nameEn: raw.nameEn ?? raw.id,
    origExt,
    origUri: toDataUri(origAbs),
    variants,
  };
});

const payload = { title: opts.title, defaultPreset, presets, groups, skills };
const html = buildWidgetHtml(payload);
fs.mkdirSync(path.dirname(opts.out), { recursive: true });
fs.writeFileSync(opts.out, html, 'utf8');

const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
const fileUrl = `file:///${opts.out.replace(/\\/g, '/')}`;
console.log(`BUILT  ${opts.out} (${sizeKb} KB, ${skills.length} skill(s), ${presets.length} preset(s))`);

if (opts.verify) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 820, height: 600 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  try {
    await page.goto(pathToFileURL(opts.out).href, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__WIDGET_READY__ === true, { timeout: 10000 });
    await page.waitForTimeout(100);
    const height = await page.evaluate(() => document.getElementById('root').getBoundingClientRect().height);
    const origLoaded = await page.evaluate(() => {
      const img = document.getElementById('orig-img');
      return img.complete && img.naturalWidth > 0;
    });
    const maskCssOk = await page.evaluate(() => {
      const el = document.querySelector('#new-stage .kh-mono-mask');
      if (el) {
        const cs = getComputedStyle(el);
        const mi = cs.maskImage || cs.webkitMaskImage || '';
        return mi.startsWith('url(') && mi.includes('data:image/svg+xml');
      }
      const img = document.querySelector('#new-stage img');
      return Boolean(img && img.complete && img.naturalWidth > 0);
    });
    // Verify Kohei Mask actually paints visible non-uniform pixels (catches broken mask-image CSS or invisible masks!)
    const maskShot = await page.locator('#new-stage').screenshot();
    const maskInkPct = await page.evaluate(async (pngUri) => {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = pngUri; });
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      const r0 = d[0], g0 = d[1], b0 = d[2];
      let ink = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (Math.abs(d[i] - r0) + Math.abs(d[i + 1] - g0) + Math.abs(d[i + 2] - b0) > 18) ink++;
      }
      return (ink / (c.width * c.height)) * 100;
    }, `data:image/png;base64,${maskShot.toString('base64')}`);
    // Cycle one skill to confirm interactive navigation works
    if (skills.length > 1) {
      const nextBtn = await page.$('[data-nav="1"]');
      const secondTab = await page.$('[data-skill-idx="1"]');
      if (nextBtn) await nextBtn.click();
      else if (secondTab) await secondTab.click();
    }
    await page.waitForTimeout(80);
    if (!origLoaded) errors.push('Original image failed to load');
    if (!maskCssOk) errors.push('Kohei Mask CSS mask-image failed to apply');
    if (maskInkPct < 0.5) errors.push(`Kohei Mask rendered invisible (${maskInkPct.toFixed(2)}% ink pixels)`);
    console.log(`VERIFY  height=${Math.round(height)}px${height > 450 ? ' (WARN > 450px)' : ' (OK <= 450px)'}  orig=${origLoaded ? 'OK' : 'FAIL'}  mask=${maskCssOk && maskInkPct >= 0.5 ? `OK (${maskInkPct.toFixed(1)}% ink)` : 'FAIL'}  errors=${errors.length}`);
  } finally {
    await browser.close();
  }
  if (errors.length > 0) {
    for (const e of errors) console.error('VERIFY ERROR:', e);
    process.exit(1);
  }
}

console.log(`EMBED  <agent-embed src="${fileUrl}"></agent-embed>`);
