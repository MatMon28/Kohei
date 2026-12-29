/**
 * Kohei Skill Redesign — v3 Crisp Reference Preprocessor
 *
 * Produces vector-zoomed (900px) MAG SVG references and border-stripped,
 * row-compacted WAG WebP references in `skill-redesign/cache/refs/<id>.png`,
 * plus `manifest.json` with auto-skip classification (`ok` | `skip-missing` |
 * `skip-shorthand`) and optional 2x2 (<= 4 skills/sheet) reference sheets.
 *
 * Usage:
 *   node .agents/skills/kohei-skill-redesign/scripts/prep-references.mjs --dir pilot,hard15 --sheets
 *   node .agents/skills/kohei-skill-redesign/scripts/prep-references.mjs --skill cop-mag-HB-II.78,cop-wag-UB-5.610
 *   node .agents/skills/kohei-skill-redesign/scripts/prep-references.mjs --apparatus HB,UB --force
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(__dirname, '../../../..');
export const redesignRoot = path.join(repoRoot, 'skill-redesign');
export const cacheRefsDir = path.join(redesignRoot, 'cache/refs');
export const manifestPath = path.join(cacheRefsDir, 'manifest.json');

export function loadCatalogMap(root = repoRoot) {
  const map = new Map();
  for (const rel of ['public/data/cop-mag-2025.json', 'public/data/cop-wag-2025.json']) {
    const fp = path.join(root, rel);
    if (!fs.existsSync(fp)) continue;
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
    const list = Array.isArray(parsed) ? parsed : (parsed.skills ?? []);
    for (const item of list) map.set(item.id, item);
  }
  return map;
}

export function resolveOrigRel(entry) {
  if (entry.originalRef) return entry.originalRef.replace(/\\/g, '/');
  if (entry.skillImagePath) {
    const clean = entry.skillImagePath.replace(/^\.\//, '').replace(/^\//, '');
    return clean.startsWith('public/') ? clean : `public/${clean}`;
  }
  return null;
}

function parseSvgViewBox(svgText) {
  const vbMatch = svgText.match(/viewBox\s*=\s*["']\s*([0-9eE.+-]+)[\s,]+([0-9eE.+-]+)[\s,]+([0-9eE.+-]+)[\s,]+([0-9eE.+-]+)\s*["']/i);
  if (vbMatch) {
    return {
      x: Number(vbMatch[1]) || 0,
      y: Number(vbMatch[2]) || 0,
      w: Math.max(1, Number(vbMatch[3]) || 100),
      h: Math.max(1, Number(vbMatch[4]) || 100),
    };
  }
  const wMatch = svgText.match(/\bwidth\s*=\s*["']\s*([0-9.]+)/i);
  const hMatch = svgText.match(/\bheight\s*=\s*["']\s*([0-9.]+)/i);
  return {
    x: 0,
    y: 0,
    w: Math.max(1, Number(wMatch?.[1]) || 100),
    h: Math.max(1, Number(hMatch?.[1]) || 100),
  };
}

/**
 * Classifies a CoP skill's original reference media without launching a browser.
 * Detects missing `skillImagePath` (37 entries) and shorthand-only drawings (~19 entries).
 */
export function classifyReference(entry, root = repoRoot) {
  const origRel = resolveOrigRel(entry);
  if (!origRel) {
    return { refStatus: 'skip-missing', origRel: null, origAbs: null, ext: '', bytes: 0, vbWidth: 0, vbHeight: 0 };
  }
  const origAbs = path.join(root, origRel);
  if (!fs.existsSync(origAbs)) {
    return { refStatus: 'skip-missing', origRel, origAbs, ext: path.extname(origAbs).toLowerCase(), bytes: 0, vbWidth: 0, vbHeight: 0 };
  }
  const ext = path.extname(origAbs).toLowerCase();
  const bytes = fs.statSync(origAbs).size;

  if (ext === '.svg') {
    const text = fs.readFileSync(origAbs, 'utf8');
    const vb = parseSvgViewBox(text);
    const isShorthand = bytes < 2000 || (bytes < 3200 && vb.h <= 24);
    return {
      refStatus: isShorthand ? 'skip-shorthand' : 'ok',
      origRel,
      origAbs,
      ext,
      bytes,
      vbWidth: Number(vb.w.toFixed(2)),
      vbHeight: Number(vb.h.toFixed(2)),
    };
  }

  // Raster (.webp / .png / .jpg)
  const isShorthand = bytes < 900;
  return {
    refStatus: isShorthand ? 'skip-shorthand' : 'ok',
    origRel,
    origAbs,
    ext,
    bytes,
    vbWidth: 0,
    vbHeight: 0,
  };
}

function buildScaledSvgDataUri(origAbs, targetLongPx = 900) {
  const raw = fs.readFileSync(origAbs, 'utf8');
  const vb = parseSvgViewBox(raw);
  const aspect = vb.w / Math.max(1, vb.h);
  let targetW;
  let targetH;
  if (aspect >= 0.7) {
    targetW = targetLongPx;
    targetH = Math.min(1100, Math.max(120, Math.round(targetW / aspect)));
  } else {
    targetH = Math.min(900, targetLongPx);
    targetW = Math.max(160, Math.round(targetH * aspect));
  }

  // Rewrite root <svg ...> tag width/height and preserve viewBox
  const rewritten = raw.replace(/<svg\b([^>]*)>/i, (match, attrs) => {
    let cleaned = attrs
      .replace(/\bwidth\s*=\s*["'][^"']*["']/gi, '')
      .replace(/\bheight\s*=\s*["'][^"']*["']/gi, '')
      .replace(/\bpreserveAspectRatio\s*=\s*["'][^"']*["']/gi, '');
    if (!/\bviewBox\s*=/i.test(cleaned)) {
      cleaned += ` viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}"`;
    }
    return `<svg${cleaned} width="${targetW}" height="${targetH}" preserveAspectRatio="xMidYMid meet">`;
  });

  return {
    dataUri: `data:image/svg+xml;base64,${Buffer.from(rewritten, 'utf8').toString('base64')}`,
    targetW,
    targetH,
    vb,
  };
}

const MIME = {
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

function fileToDataUri(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME[ext] ?? 'application/octet-stream';
  return `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
}

export function loadManifest() {
  if (!fs.existsSync(manifestPath)) return {};
  try {
    return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch {
    return {};
  }
}

export function saveManifest(manifest) {
  fs.mkdirSync(cacheRefsDir, { recursive: true });
  const ordered = Object.fromEntries(
    Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b))
  );
  fs.writeFileSync(manifestPath, `${JSON.stringify(ordered, null, 2)}\n`, 'utf8');
}

/**
 * Ensures crisp cached PNG references exist for the given list of skill specs/catalog entries.
 * Returns a Map<id, manifestEntry>.
 */
export async function ensurePreppedRefs(entries, { force = false, silent = false } = {}) {
  fs.mkdirSync(cacheRefsDir, { recursive: true });
  const manifest = loadManifest();
  const catalogMap = loadCatalogMap();
  const toProcess = [];
  const results = new Map();

  for (const raw of entries) {
    const id = raw.id;
    const cat = catalogMap.get(id) ?? {};
    const merged = {
      id,
      discipline: raw.discipline ?? cat.discipline ?? '',
      apparatus: raw.apparatus ?? cat.apparatus ?? '',
      nameEn: raw.nameEn ?? cat.nameEn ?? id,
      originalRef: raw.originalRef ?? null,
      skillImagePath: raw.skillImagePath ?? cat.skillImagePath ?? null,
    };
    const cls = classifyReference(merged);
    const outAbs = path.join(cacheRefsDir, `${id}.png`);
    const outRel = path.relative(repoRoot, outAbs).replace(/\\/g, '/');

    if (cls.refStatus !== 'ok') {
      const rec = {
        id,
        discipline: merged.discipline,
        apparatus: merged.apparatus,
        nameEn: merged.nameEn,
        refStatus: cls.refStatus,
        origRel: cls.origRel,
        outRel: null,
        bytes: cls.bytes,
        vbWidth: cls.vbWidth,
        vbHeight: cls.vbHeight,
        detectedRowCount: 0,
      };
      manifest[id] = rec;
      results.set(id, rec);
      continue;
    }

    const prev = manifest[id];
    const cacheValid = !force &&
      prev &&
      prev.refStatus === 'ok' &&
      prev.origRel === cls.origRel &&
      fs.existsSync(outAbs) &&
      fs.statSync(outAbs).mtimeMs >= fs.statSync(cls.origAbs).mtimeMs;

    if (cacheValid) {
      results.set(id, prev);
    } else {
      toProcess.push({ merged, cls, outAbs, outRel });
    }
  }

  if (toProcess.length > 0) {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
    try {
      await page.setContent('<!doctype html><html><body style="margin:0;background:#fff"></body></html>');
      for (const item of toProcess) {
        const { merged, cls, outAbs, outRel } = item;
        const isSvg = cls.ext === '.svg';
        const srcInfo = isSvg
          ? buildScaledSvgDataUri(cls.origAbs, 900)
          : { dataUri: fileToDataUri(cls.origAbs), targetW: 0, targetH: 0 };

        const processed = await page.evaluate(async ({ dataUri, isSvg, targetW, targetH }) => {
          const img = await new Promise((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error('Failed to decode reference image'));
            el.src = dataUri;
          });

          const w = isSvg ? Math.max(1, targetW || img.naturalWidth) : Math.max(1, img.naturalWidth);
          const h = isSvg ? Math.max(1, targetH || img.naturalHeight) : Math.max(1, img.naturalHeight);

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          const imgData = ctx.getImageData(0, 0, w, h);
          const d = imgData.data;

          const isDark = (x, y) => {
            const idx = (y * w + x) * 4;
            const lum = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
            return lum < 228;
          };

          const setWhite = (x, y) => {
            const idx = (y * w + x) * 4;
            d[idx] = 255; d[idx + 1] = 255; d[idx + 2] = 255; d[idx + 3] = 255;
          };

          let trimmedBorders = false;

          // 1. Strip stray PDF table borders on raster WAG WebPs
          if (!isSvg) {
            const colCounts = new Uint32Array(w);
            const rowCounts = new Uint32Array(h);
            for (let y = 0; y < h; y++) {
              let rc = 0;
              for (let x = 0; x < w; x++) {
                if (isDark(x, y)) {
                  colCounts[x]++;
                  rc++;
                }
              }
              rowCounts[y] = rc;
            }

            // Vertical PDF rule: spans > 72% of canvas height, OR edge-adjacent (<= 14px) spanning > 45%
            const badCols = new Uint8Array(w);
            for (let x = 0; x < w; x++) {
              const ratio = colCounts[x] / h;
              const nearEdge = x < 14 || x >= w - 14;
              if (ratio > 0.72 || (nearEdge && ratio > 0.45)) {
                badCols[x] = 1;
              }
            }
            // Only strip thin vertical rules (contiguous run <= 6px wide) so real figures are never touched
            for (let x = 0; x < w; ) {
              if (!badCols[x]) { x++; continue; }
              let end = x;
              while (end < w && badCols[end]) end++;
              if (end - x <= 6) {
                trimmedBorders = true;
                for (let cx = Math.max(0, x - 1); cx < Math.min(w, end + 1); cx++) {
                  for (let y = 0; y < h; y++) setWhite(cx, y);
                }
              }
              x = end;
            }

            // Horizontal PDF table border: ONLY within 14px of top/bottom edge, thin run <= 6px
            const badRows = new Uint8Array(h);
            for (let y = 0; y < h; y++) {
              const nearEdge = y < 14 || y >= h - 14;
              if (nearEdge && rowCounts[y] / w > 0.45) {
                badRows[y] = 1;
              }
            }
            for (let y = 0; y < h; ) {
              if (!badRows[y]) { y++; continue; }
              let end = y;
              while (end < h && badRows[end]) end++;
              if (end - y <= 6) {
                trimmedBorders = true;
                for (let cy = Math.max(0, y - 1); cy < Math.min(h, end + 1); cy++) {
                  for (let x = 0; x < w; x++) setWhite(x, cy);
                }
              }
              y = end;
            }

            if (trimmedBorders) {
              ctx.putImageData(imgData, 0, 0);
            }
          }

          // 2. Compute tight ink bounding box
          let minX = w, minY = h, maxX = -1, maxY = -1;
          const rowDark = new Uint32Array(h);
          for (let y = 0; y < h; y++) {
            let rc = 0;
            for (let x = 0; x < w; x++) {
              if (isDark(x, y)) {
                rc++;
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
            rowDark[y] = rc;
          }

          if (maxX < minX || maxY < minY) {
            minX = 0; minY = 0; maxX = w - 1; maxY = h - 1;
          }

          const cropW = maxX - minX + 1;
          const cropH = maxY - minY + 1;

          // 3. Detect distinct horizontal bands (multi-row variations) & compact excessive blank vertical gaps
          const minGapPx = Math.max(24, Math.round(cropH * 0.08));
          const bands = [];
          let inBand = false;
          let bandStart = minY;
          let blankRun = 0;

          for (let y = minY; y <= maxY; y++) {
            const hasInk = rowDark[y] >= 2;
            if (hasInk) {
              if (!inBand) {
                bandStart = y;
                inBand = true;
              }
              blankRun = 0;
            } else if (inBand) {
              blankRun++;
              if (blankRun >= minGapPx) {
                bands.push({ y0: bandStart, y1: y - blankRun });
                inBand = false;
                blankRun = 0;
              }
            }
          }
          if (inBand) {
            bands.push({ y0: bandStart, y1: maxY - blankRun });
          }

          // Merge tiny stray label slivers (< 28px tall) into nearest major band
          const mergedBands = [];
          for (const b of bands) {
            const bh = b.y1 - b.y0 + 1;
            if (mergedBands.length > 0 && bh < 28) {
              mergedBands[mergedBands.length - 1].y1 = b.y1;
            } else {
              mergedBands.push({ ...b });
            }
          }
          if (mergedBands.length > 1 && (mergedBands[0].y1 - mergedBands[0].y0 + 1) < 28) {
            mergedBands[1].y0 = mergedBands[0].y0;
            mergedBands.shift();
          }

          const activeBands = mergedBands.length > 0 ? mergedBands : [{ y0: minY, y1: maxY }];

          // Count major variation rows (each band >= 44px tall and >= 18% of cropped width)
          let majorRows = 0;
          for (const b of activeBands) {
            const bh = b.y1 - b.y0 + 1;
            let bMinX = maxX, bMaxX = minX;
            for (let y = b.y0; y <= b.y1; y++) {
              for (let x = minX; x <= maxX; x++) {
                if (isDark(x, y)) {
                  if (x < bMinX) bMinX = x;
                  if (x > bMaxX) bMaxX = x;
                }
              }
            }
            const bw = Math.max(0, bMaxX - bMinX + 1);
            if (bh >= 36 && bw >= cropW * 0.22) majorRows++;
          }
          const detectedRowCount = Math.max(1, majorRows);

          // Compact gaps > 36px down to 22px (keeps multi-row layout clear without wasting 800px of whitespace)
          const compactGap = 22;
          let compactedGaps = false;
          let stackedH = 0;
          for (let i = 0; i < activeBands.length; i++) {
            const b = activeBands[i];
            stackedH += (b.y1 - b.y0 + 1);
            if (i > 0) {
              const origGap = b.y0 - activeBands[i - 1].y1 - 1;
              if (origGap > 36) {
                compactedGaps = true;
                stackedH += compactGap;
              } else {
                stackedH += Math.max(0, origGap);
              }
            }
          }

          const pad = 12;
          let outW = cropW + pad * 2;
          let outH = stackedH + pad * 2;

          // Normalize max width to 940px (keeps raster WebPs sharp and lightweight)
          const maxOutW = 940;
          const scale = outW > maxOutW ? maxOutW / outW : 1;
          const finalW = Math.max(1, Math.round(outW * scale));
          const finalH = Math.max(1, Math.round(outH * scale));

          const tmp = document.createElement('canvas');
          tmp.width = outW;
          tmp.height = outH;
          const tctx = tmp.getContext('2d');
          tctx.fillStyle = '#ffffff';
          tctx.fillRect(0, 0, outW, outH);

          let dstY = pad;
          for (let i = 0; i < activeBands.length; i++) {
            const b = activeBands[i];
            const bh = b.y1 - b.y0 + 1;
            tctx.drawImage(canvas, minX, b.y0, cropW, bh, pad, dstY, cropW, bh);
            dstY += bh;
            if (i + 1 < activeBands.length) {
              const origGap = activeBands[i + 1].y0 - b.y1 - 1;
              const useGap = origGap > 36 ? compactGap : Math.max(0, origGap);
              if (origGap > 36) {
                // Subtle hairline separator so Analysts immediately see row boundaries
                tctx.fillStyle = '#e5ded2';
                tctx.fillRect(pad, dstY + Math.floor(useGap / 2), cropW, 1);
              }
              dstY += useGap;
            }
          }

          const outCanvas = document.createElement('canvas');
          outCanvas.width = finalW;
          outCanvas.height = finalH;
          const octx = outCanvas.getContext('2d');
          octx.fillStyle = '#ffffff';
          octx.fillRect(0, 0, finalW, finalH);
          octx.drawImage(tmp, 0, 0, outW, outH, 0, 0, finalW, finalH);

          return {
            pngBase64: outCanvas.toDataURL('image/png').replace(/^data:image\/png;base64,/, ''),
            origWidth: w,
            origHeight: h,
            width: finalW,
            height: finalH,
            detectedRowCount,
            trimmedBorders,
            compactedGaps,
          };
        }, {
          dataUri: srcInfo.dataUri,
          isSvg,
          targetW: srcInfo.targetW,
          targetH: srcInfo.targetH,
        });

        fs.writeFileSync(outAbs, Buffer.from(processed.pngBase64, 'base64'));
        const rec = {
          id: merged.id,
          discipline: merged.discipline,
          apparatus: merged.apparatus,
          nameEn: merged.nameEn,
          refStatus: 'ok',
          origRel: cls.origRel,
          outRel,
          origWidth: processed.origWidth,
          origHeight: processed.origHeight,
          width: processed.width,
          height: processed.height,
          pngBytes: fs.statSync(outAbs).size,
          detectedRowCount: processed.detectedRowCount,
          trimmedBorders: processed.trimmedBorders,
          compactedGaps: processed.compactedGaps,
        };
        manifest[merged.id] = rec;
        results.set(merged.id, rec);
        if (!silent) {
          const flags = [
            rec.trimmedBorders ? 'border-stripped' : '',
            rec.compactedGaps ? 'rows-compacted' : '',
            rec.detectedRowCount > 1 ? `${rec.detectedRowCount}rows` : '',
          ].filter(Boolean).join(', ');
          console.log(
            `PREPPED  ${rec.id.padEnd(18)}  ${String(rec.width).padStart(3)}x${String(rec.height).padEnd(4)}  ` +
            `${(rec.pngBytes / 1024).toFixed(1).padStart(5)} KB${flags ? `  [${flags}]` : ''}`
          );
        }
      }
    } finally {
      await browser.close();
    }
  }

  saveManifest(manifest);
  return results;
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Generates compact 2x2 (<= 4 skills/sheet) crisp reference sheets for Stage 1 Reference Analysts.
 */
export async function buildReferenceSheets(records, {
  sheetsOutDir = path.join(cacheRefsDir, 'sheets'),
  prefix = 'refs',
  perSheet = 4,
  silent = false,
} = {}) {
  const okRecs = records.filter((r) => r && r.refStatus === 'ok' && r.outRel);
  if (okRecs.length === 0) return [];
  fs.mkdirSync(sheetsOutDir, { recursive: true });

  const pages = [];
  for (let i = 0; i < okRecs.length; i += perSheet) {
    pages.push(okRecs.slice(i, i + perSheet));
  }

  const sheetPaths = [];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1.5 });
  try {
    for (let i = 0; i < pages.length; i++) {
      const chunk = pages[i];
      const cols = chunk.length === 1 ? 1 : 2;
      const cardsHtml = chunk.map((r) => {
        const uri = fileToDataUri(path.join(repoRoot, r.outRel));
        const meta = `${r.discipline} ${r.apparatus} · ${r.width}×${r.height}${r.detectedRowCount > 1 ? ` · est ${r.detectedRowCount} rows` : ''}`;
        return `
          <div class="card">
            <div class="head">
              <div><strong>${escapeHtml(r.id)}</strong> <span class="meta">${escapeHtml(meta)}</span></div>
              <div class="name">${escapeHtml(r.nameEn)}</div>
            </div>
            <div class="stage"><img src="${uri}" alt="${escapeHtml(r.id)}" /></div>
          </div>`;
      }).join('\n');

      const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 14px; font-family: system-ui, -apple-system, sans-serif; background: #ede7dc; color: #1f1b18; }
  .hdr { display: flex; justify-content: space-between; margin-bottom: 10px; font-size: 13px; font-weight: 800; }
  .grid { display: grid; grid-template-columns: repeat(${cols}, minmax(0, 1fr)); gap: 12px; }
  .card { background: #fff; border: 1px solid #cfc4b2; border-radius: 10px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
  .head { border-bottom: 1px solid #ebe4d8; padding-bottom: 6px; }
  .head strong { font-size: 13px; }
  .meta { font-family: ui-monospace, monospace; font-size: 11px; color: #5f564c; margin-left: 6px; }
  .name { font-size: 11.5px; color: #3d362e; margin-top: 2px; line-height: 1.3; }
  .stage { min-height: 240px; max-height: 460px; display: flex; align-items: center; justify-content: center; background: #fff; }
  .stage img { max-width: 100%; max-height: 450px; object-fit: contain; display: block; }
</style>
</head>
<body>
  <div class="hdr">
    <span>Kohei v3 Crisp Reference Sheet (${i + 1}/${pages.length})</span>
    <span>${chunk.map((r) => r.id).join(' · ')}</span>
  </div>
  <div class="grid">${cardsHtml}</div>
</body>
</html>`;

      await page.setContent(html, { waitUntil: 'load' });
      await page.waitForTimeout(100);
      const h = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width: 1400, height: Math.max(320, h) });
      await page.waitForTimeout(60);
      const outPath = path.join(sheetsOutDir, `${prefix}-${i + 1}.png`);
      await page.screenshot({ path: outPath, fullPage: true });
      sheetPaths.push(outPath);
      if (!silent) console.log(`SHEET    ${path.relative(repoRoot, outPath)} (${chunk.length} skills, 1400x${h})`);
    }
  } finally {
    await browser.close();
  }
  return sheetPaths;
}

// ── CLI Entrypoint ───────────────────────────────────────────────────────────

function parseArgs(argv) {
  const opts = {
    dirs: [],
    skills: null,
    apparatus: null,
    allCatalog: false,
    force: false,
    sheets: false,
    sheetsOutDir: path.join(cacheRefsDir, 'sheets'),
    perSheet: 4,
    prefix: 'refs',
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if ((a === '--dir' || a === '--dirs') && argv[i + 1]) {
      opts.dirs.push(...argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (a === '--skill' && argv[i + 1]) {
      opts.skills = new Set(argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (a === '--apparatus' && argv[i + 1]) {
      opts.apparatus = new Set(argv[++i].split(',').map((s) => s.trim().toUpperCase()).filter(Boolean));
    } else if (a === '--all-catalog') opts.allCatalog = true;
    else if (a === '--force') opts.force = true;
    else if (a === '--sheets') opts.sheets = true;
    else if (a === '--sheets-out' && argv[i + 1]) opts.sheetsOutDir = path.resolve(argv[++i]);
    else if (a === '--per-sheet' && argv[i + 1]) opts.perSheet = Math.max(1, Math.min(4, Number(argv[++i]) || 4));
    else if (a === '--prefix' && argv[i + 1]) opts.prefix = argv[++i];
    else if (a === '--json') opts.json = true;
  }
  return opts;
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  const catalogMap = loadCatalogMap();
  const entries = [];
  const seen = new Set();

  const pushUnique = (entry) => {
    if (!entry?.id || seen.has(entry.id)) return;
    seen.add(entry.id);
    entries.push(entry);
  };

  if (opts.dirs.length > 0) {
    for (const dirName of opts.dirs) {
      const skillsDir = path.join(redesignRoot, 'skills', dirName);
      if (!fs.existsSync(skillsDir)) {
        console.error(`Skills directory not found: ${path.relative(repoRoot, skillsDir)}`);
        process.exit(1);
      }
      for (const file of fs.readdirSync(skillsDir).filter((f) => f.endsWith('.json')).sort()) {
        const raw = JSON.parse(fs.readFileSync(path.join(skillsDir, file), 'utf8'));
        if (opts.skills && !opts.skills.has(raw.id)) continue;
        if (opts.apparatus && !opts.apparatus.has(String(raw.apparatus).toUpperCase())) continue;
        pushUnique(raw);
      }
    }
  } else if (opts.skills) {
    for (const id of opts.skills) {
      const cat = catalogMap.get(id);
      if (cat) pushUnique(cat);
      else console.warn(`Warning: skill ${id} not found in CoP catalog.`);
    }
  } else if (opts.apparatus || opts.allCatalog) {
    for (const cat of catalogMap.values()) {
      if (opts.apparatus && !opts.apparatus.has(String(cat.apparatus).toUpperCase())) continue;
      pushUnique(cat);
    }
  } else {
    // Default: pilot
    const skillsDir = path.join(redesignRoot, 'skills', 'pilot');
    for (const file of fs.readdirSync(skillsDir).filter((f) => f.endsWith('.json')).sort()) {
      pushUnique(JSON.parse(fs.readFileSync(path.join(skillsDir, file), 'utf8')));
    }
  }

  if (entries.length === 0) {
    console.error('No matching skills found for prep-references.');
    process.exit(1);
  }

  const results = await ensurePreppedRefs(entries, { force: opts.force, silent: opts.json });
  const records = entries.map((e) => results.get(e.id));

  let sheetPaths = [];
  if (opts.sheets) {
    sheetPaths = await buildReferenceSheets(records, {
      sheetsOutDir: opts.sheetsOutDir,
      prefix: opts.prefix,
      perSheet: opts.perSheet,
      silent: opts.json,
    });
  }

  const counts = { ok: 0, 'skip-missing': 0, 'skip-shorthand': 0 };
  for (const r of records) counts[r.refStatus] = (counts[r.refStatus] || 0) + 1;

  if (opts.json) {
    console.log(JSON.stringify({
      total: records.length,
      counts,
      sheets: sheetPaths.map((p) => path.relative(repoRoot, p).replace(/\\/g, '/')),
      records,
    }, null, 2));
  } else {
    console.log(
      `\nPrep summary: ${records.length} skill(s) — ok=${counts.ok}, skip-missing=${counts['skip-missing']}, skip-shorthand=${counts['skip-shorthand']}`
    );
  }
}
