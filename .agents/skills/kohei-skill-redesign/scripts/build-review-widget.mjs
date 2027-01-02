/**
 * Kohei Skill Redesign — Strict Vertical Side-by-Side Interactive Review Builder
 *
 * Generates a self-contained HTML review view (no external CDNs) showing a single
 * vertical numbered list (1, 2, 3, ...) with each skill's ID/name + CoP description
 * and side-by-side Original CoP (left) vs Precision Blueprint · multi-color (right).
 *
 * On partial redesign passes (`--modified id1,id2`), the default tab displays only
 * modified skills (preserving original batch numbers) and a second tab displays
 * untouched skills. Zero theme/preset/raw toggles, 48px thumbnails, or diagnostics.
 *
 * Usage:
 *   node .agents/skills/kohei-skill-redesign/scripts/build-review-widget.mjs --dirs base24_b2,ph_lib_30 --skill cop-mag-PH-II.25,cop-mag-PH-II.34 --out "<ArtifactDir>/skill-review.html" --verify
 *   node .agents/skills/kohei-skill-redesign/scripts/build-review-widget.mjs --dir ph_lib_30 --all --modified cop-mag-PH-II.34,cop-mag-PH-II.36 --out "<ArtifactDir>/skill-review.html" --verify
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
    skillOrder: [],
    modified: null,
    all: false,
    out: path.join(redesignRoot, 'gallery/review-widget.html'),
    title: 'Kohei Skill Redesign — Review',
    verify: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dir' && argv[i + 1]) opts.dirs = [argv[++i]];
    else if (a === '--dirs' && argv[i + 1]) {
      opts.dirs = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    } else if (a === '--skill' && argv[i + 1]) {
      const list = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
      opts.skills = new Set(list);
      opts.skillOrder = list;
    } else if (a === '--modified' && argv[i + 1]) {
      opts.modified = new Set(argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (a === '--all') opts.all = true;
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

function renderPrecisionBlueprint(raw, { families, poses, rawStyle }) {
  const baseCfg = applyStylePreset(rawStyle, 'precision-blueprint');
  const cfg = {
    ...baseCfg,
    phaseProgression: { ...(baseCfg.phaseProgression ?? {}), enabled: false },
  };
  const resolved = resolveSkillSpec(raw, { families, poses, styleConfig: cfg });
  const rendered = renderSkillSvg(resolved, cfg);
  return {
    uri: svgToDataUri(rendered.svg),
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
    color: var(--foreground, #1f1b18);
    font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
    font-size: 13px;
    line-height: 1.4;
  }
  .wrap {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 4px 0 8px;
  }
  .tabs {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    align-self: flex-start;
    background: var(--content, #efe9dd);
    border: 1px solid var(--border, #d8cfc0);
    border-radius: 999px;
    padding: 3px;
  }
  .tab {
    border: 0;
    background: transparent;
    color: var(--muted-foreground, #5f564d);
    padding: 4px 12px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
  }
  .tab.active {
    background: var(--card, #ffffff);
    color: var(--foreground, #1f1b18);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.14);
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .card {
    background: var(--card, #faf7f2);
    border: 1px solid var(--card-border, #d8cfc0);
    border-radius: 12px;
    padding: 10px 12px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px;
    font-size: 13px;
  }
  .num {
    font-weight: 800;
    color: var(--foreground, #1f1b18);
  }
  .sid {
    font-weight: 700;
    color: var(--foreground, #1f1b18);
  }
  .desc {
    color: var(--muted-foreground, #5f564d);
  }
  .pair {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 10px;
    align-items: stretch;
  }
  @media (max-width: 560px) {
    .pair { grid-template-columns: minmax(0, 1fr); }
  }
  .pane {
    border-radius: 10px;
    border: 1px solid var(--border, #d8cfc0);
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }
  .pane.orig {
    background: #ffffff;
    color: #4a433c;
  }
  .pane.bp {
    background: #F5F2EB;
    color: #263445;
  }
  .cap {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    opacity: 0.72;
  }
  .stage {
    flex: 1;
    min-height: 150px;
    max-height: 300px;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }
  .stage img {
    max-width: 100%;
    max-height: 290px;
    width: auto;
    height: auto;
    object-fit: contain;
    display: block;
  }
  .hidden { display: none !important; }
</style>
</head>
<body>
<div class="wrap" id="root">
  <div class="tabs hidden" id="tabs" role="tablist">
    <button class="tab active" type="button" data-tab="modified" id="tab-modified"></button>
    <button class="tab" type="button" data-tab="untouched" id="tab-untouched"></button>
  </div>
  <div class="list" id="list"></div>
</div>
<script>
const DATA = ${escapeScriptJson(payload)};
const hasSplit = DATA.skills.some((s) => s.modified) && DATA.skills.some((s) => !s.modified);
let activeTab = 'modified';

const tabsEl = document.getElementById('tabs');
const listEl = document.getElementById('list');

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderList() {
  const items = hasSplit
    ? DATA.skills.filter((s) => (activeTab === 'modified' ? s.modified : !s.modified))
    : DATA.skills;

  if (hasSplit) {
    const modCount = DATA.skills.filter((s) => s.modified).length;
    const untCount = DATA.skills.length - modCount;
    tabsEl.classList.remove('hidden');
    document.getElementById('tab-modified').textContent = 'Modified (' + modCount + ')';
    document.getElementById('tab-untouched').textContent = 'Untouched (' + untCount + ')';
    tabsEl.querySelectorAll('.tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === activeTab);
    });
  }

  listEl.innerHTML = items.map((s) =>
    '<section class="card" data-skill-id="' + esc(s.id) + '">' +
      '<div class="head">' +
        '<span class="num">' + s.num + '.</span>' +
        '<span class="sid">' + esc(s.id) + '</span>' +
        '<span class="desc">— ' + esc(s.nameEn) + '</span>' +
      '</div>' +
      '<div class="pair">' +
        '<div class="pane orig">' +
          '<div class="cap">Original CoP</div>' +
          '<div class="stage"><img class="orig-img" src="' + s.origUri + '" alt="' + esc(s.id) + ' original CoP" /></div>' +
        '</div>' +
        '<div class="pane bp">' +
          '<div class="cap">Precision Blueprint · multi-color</div>' +
          '<div class="stage"><img class="bp-img" src="' + s.bpUri + '" alt="' + esc(s.id) + ' Precision Blueprint" /></div>' +
        '</div>' +
      '</div>' +
    '</section>'
  ).join('');
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('.tab');
  if (!btn || !btn.dataset.tab) return;
  activeTab = btn.dataset.tab;
  renderList();
});

renderList();
window.__WIDGET_READY__ = true;
</script>
</body>
</html>`;
}

const opts = parseArgs(process.argv.slice(2));
const { rawStyle, poses, families } = loadAssets();

const overlaps = loadOverlaps(redesignRoot);
const catalogMap = loadCatalogMap(repoRoot);
const existingSkillIds = collectExistingSkillIds(redesignRoot);

const selected = [];
const seenSelectedIds = new Set();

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
      if (opts.skills.has(raw.id) && !seenSelectedIds.has(raw.id)) {
        seenSelectedIds.add(raw.id);
        selected.push({ raw, group: dirName });
      }
      if (aliasMatches && !seenSelectedIds.has(partner.partnerId)) {
        const aliasRaw = synthesizeAliasSpec(raw, catalogMap.get(partner.partnerId), partner.rigAdapt);
        seenSelectedIds.add(aliasRaw.id);
        selected.push({ raw: aliasRaw, group: dirName });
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
    }
    if (hasSynthAlias && !seenSelectedIds.has(partner.partnerId)) {
      const aliasRaw = synthesizeAliasSpec(raw, catalogMap.get(partner.partnerId), partner.rigAdapt);
      seenSelectedIds.add(aliasRaw.id);
      selected.push({ raw: aliasRaw, group: dirName });
    }
  }
}

if (opts.skillOrder.length > 0) {
  const rank = new Map(opts.skillOrder.map((id, i) => [id, i]));
  selected.sort((a, b) => (rank.get(a.raw.id) ?? 9999) - (rank.get(b.raw.id) ?? 9999));
}

if (selected.length === 0) {
  console.error('No matching skills found.');
  process.exit(1);
}

const preppedRefs = await ensurePreppedRefs(selected.map((s) => s.raw), { silent: true });

const skills = selected.map(({ raw }, idx) => {
  const bp = renderPrecisionBlueprint(raw, { families, poses, rawStyle });
  const refRec = preppedRefs.get(raw.id);
  const rawOrigAbs = raw.originalRef ? path.join(repoRoot, raw.originalRef) : null;
  const origAbs = (refRec?.refStatus === 'ok' && refRec.outRel)
    ? path.join(repoRoot, refRec.outRel)
    : rawOrigAbs;
  return {
    num: idx + 1,
    id: raw.id,
    nameEn: raw.nameEn ?? raw.id,
    modified: opts.modified ? opts.modified.has(raw.id) : true,
    origUri: toDataUri(origAbs),
    bpUri: bp.uri,
  };
});

const payload = { title: opts.title, skills };
const html = buildWidgetHtml(payload);
fs.mkdirSync(path.dirname(opts.out), { recursive: true });
fs.writeFileSync(opts.out, html, 'utf8');

const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
const fileUrl = `file:///${opts.out.replace(/\\/g, '/')}`;
console.log(`BUILT  ${opts.out} (${sizeKb} KB, ${skills.length} skill(s))`);

if (opts.verify) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 880, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  try {
    await page.goto(pathToFileURL(opts.out).href, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__WIDGET_READY__ === true, { timeout: 10000 });
    await page.waitForTimeout(150);
    const check = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.card')];
      const origImgs = [...document.querySelectorAll('img.orig-img')];
      const bpImgs = [...document.querySelectorAll('img.bp-img')];
      return {
        cards: cards.length,
        height: Math.round(document.getElementById('root').getBoundingClientRect().height),
        origOk: origImgs.length > 0 && origImgs.every((img) => img.complete && img.naturalWidth > 0),
        bpOk: bpImgs.length > 0 && bpImgs.every((img) => img.complete && img.naturalWidth > 0),
      };
    });
    const firstBpStage = page.locator('.pane.bp .stage').first();
    const bpShot = await firstBpStage.screenshot();
    const bpInkPct = await page.evaluate(async (pngUri) => {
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
    }, `data:image/png;base64,${bpShot.toString('base64')}`);

    if (!check.origOk) errors.push('One or more Original CoP images failed to load');
    if (!check.bpOk) errors.push('One or more Precision Blueprint SVGs failed to load');
    if (bpInkPct < 0.5) errors.push(`Precision Blueprint rendered invisible (${bpInkPct.toFixed(2)}% ink pixels)`);
    console.log(`VERIFY  cards=${check.cards}  height=${check.height}px  orig=${check.origOk ? 'OK' : 'FAIL'}  bp=${check.bpOk && bpInkPct >= 0.5 ? `OK (${bpInkPct.toFixed(1)}% ink)` : 'FAIL'}  errors=${errors.length}`);
  } finally {
    await browser.close();
  }
  if (errors.length > 0) {
    for (const e of errors) console.error('VERIFY ERROR:', e);
    process.exit(1);
  }
}

console.log(`EMBED  <agent-embed src="${fileUrl}"></agent-embed>`);
