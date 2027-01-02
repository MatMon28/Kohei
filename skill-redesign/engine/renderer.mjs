/**
 * Kohei Skill Graphics Redesign — Style A3 Smooth Bézier SVG Renderer (v2.1)
 * Pure ESM (works identically in Node CLI and browser gallery).
 *
 * Implements every invariant of SILHOUETTE_SPEC.md (v2.1):
 *   - All visual constants and named visibility presets read from style.config.json
 *   - 100% .kh-mono-mask safe (#000000 ink + explicit opacity, zero white paint outside <mask>)
 *   - Zero-double-blending contoured silhouettes for both near & far limbs (group-opacity + opaque stroke)
 *   - Continuous smooth cubic Bézier silhouettes with athletic volume, min limb width floor (48px pop),
 *     handFlat: true flexed palm surface contacts, legsTogether: true 0px seamless leg joins
 *   - True 3D apparatus occlusion (e.g. PH front-support legs cleanly masked behind continuous horse strip)
 *   - Lean SVG output: 1-decimal coordinates & tight per-path / per-item <mask> bounds pruning
 *   - Tight automatic viewBox framing across poses, apparatus, and auto-placed semantic arrows.
 */

import {
  add3,
  clamp,
  lerp,
  projectDir,
  projectPoint,
  scale3,
  solveSkeleton,
  sub3,
} from './skeleton.mjs';
import { buildApparatus } from '../library/apparatus.mjs';
import { renderArrows } from './arrows.mjs';
import { composeRenderedRows } from './kinematics.mjs';

const fmt = (n) => Number(n.toFixed(1));
const opFmt = (n) => Number(clamp(n, 0, 1).toFixed(3));
const shortInk = (ink) => (String(ink).toLowerCase() === '#000000' ? '#000' : ink);

/**
 * Shared SVG path & mask-ID pool (Lever #2: lossless <defs><path id/> + <use href/> deduplication).
 * - Paths referenced >= 2 times (e.g. visible limb + 1..N intra/inter-phase <mask> cutouts, or head fill + rim)
 *   are hoisted once into <defs> and referenced via compact `<use href="#s0"/>` (~17B each).
 * - Paths referenced only once remain inline `<path d="..."/>` (zero extra wrapper overhead).
 */
function createSvgPool(style) {
  const byD = new Map();
  const entries = [];
  const maskByKey = new Map();
  const maskDefs = [];
  const clipByD = new Map();
  const clipDefs = [];
  const groupByKey = new Map();
  const groupEntries = [];
  let maskSeq = 0;
  let clipSeq = 0;

  const isMultiColor = style.maskCompatible === false && Boolean(style.colors);
  const c = style.colors ?? {};
  const cues = style.cues ?? {};
  const op = style.opacity ?? {};
  const ink = shortInk(isMultiColor ? (c.ink ?? style.inkColor) : style.inkColor);
  const st = style.strokes ?? {};
  const gapStroke = fmt((st.overlapMaskGap ?? 1.7) * 2);
  const interStroke = fmt((st.interPhaseMaskGap ?? st.overlapMaskGap ?? 1.7) * 2);
  const usedClasses = new Set();

  const classCss = {
    z: 'fill:#000',
    a: 'fill:#000;stroke:#000;stroke-width:.5;stroke-linejoin:round',
    g: `fill:#000;stroke:#000;stroke-width:${gapStroke};stroke-linejoin:round;stroke-linecap:round`,
    i: `fill:#000;stroke:#000;stroke-width:${interStroke};stroke-linejoin:round;stroke-linecap:round`,
    w: 'fill:#fff',
  };
  if (isMultiColor) {
    const seamColor = c.seam ?? '#FAF8F4';
    const earColor = c.earInk ?? c.ink ?? '#1C2229';
    classCss.ccl = `fill:none;stroke:${seamColor};stroke-width:${fmt(cues.collarTrimWidth ?? 1.25)};stroke-linecap:round;stroke-linejoin:round`;
    classCss.bcl = `fill:none;stroke:${seamColor};stroke-width:${fmt(cues.backNecklineWidth ?? 1.20)};stroke-linecap:round;stroke-linejoin:round`;
    classCss.csm = `fill:none;stroke:${seamColor};stroke-width:${fmt(cues.chestSeamWidth ?? 1.20)};stroke-linecap:round;stroke-linejoin:round`;
    classCss.cvn = `fill:none;stroke:${seamColor};stroke-width:${fmt(cues.chevronWidth ?? 1.35)};stroke-linecap:round;stroke-linejoin:round`;
    classCss.spn = `fill:none;stroke:${seamColor};stroke-width:${fmt(cues.spineSeamWidth ?? 1.20)};stroke-linecap:round;stroke-linejoin:round`;
    classCss.scp = `fill:none;stroke:${seamColor};stroke-opacity:0.85;stroke-width:${fmt(cues.scapulaTickWidth ?? 1.05)};stroke-linecap:round;stroke-linejoin:round`;
    classCss.spl = `fill:none;stroke:${seamColor};stroke-opacity:${opFmt(cues.splitSeamOpacity ?? 0.42)};stroke-width:${fmt(cues.splitSeamWidth ?? 0.90)};stroke-linecap:round;stroke-linejoin:round`;
    classCss.chm = `fill:none;stroke:${seamColor};stroke-width:${fmt(cues.hemTrimWidth ?? 1.20)};stroke-linecap:round;stroke-linejoin:round`;
    classCss.jtk = `fill:none;stroke:${c.jointTick ?? c.ink ?? '#1C2229'};stroke-opacity:${opFmt(cues.jointTickOpacity ?? op.jointTick ?? 0.48)};stroke-width:${fmt(cues.jointTickWidth ?? 1.05)};stroke-linecap:round`;
    classCss.ero = `fill:none;stroke:${earColor};stroke-opacity:${opFmt(cues.earOuterOpacity ?? 0.85)};stroke-width:${fmt(cues.earOuterWidth ?? 1.15)};stroke-linecap:round;stroke-linejoin:round`;
    classCss.eri = `fill:none;stroke:${earColor};stroke-opacity:${opFmt(cues.earInnerOpacity ?? 0.70)};stroke-width:${fmt(cues.earInnerWidth ?? 0.90)};stroke-linecap:round;stroke-linejoin:round`;
  }

  return {
    ink,
    gapStroke,
    interStroke,
    useClass(cls, cssRule = null) {
      if (cssRule && !classCss[cls]) classCss[cls] = cssRule;
      usedClasses.add(cls);
      return cls;
    },
    nextMaskId() {
      return `m${(maskSeq++).toString(36)}`;
    },
    shape(d, attrs = '') {
      if (!d) return '';
      let entry = byD.get(d);
      if (!entry) {
        entry = { idx: entries.length, d, count: 0, id: null };
        byD.set(d, entry);
        entries.push(entry);
      }
      entry.count += 1;
      return `\x00S:${entry.idx}:${attrs}\x00`;
    },
    /** Register a reusable group of paths (e.g. multi-face apparatus occluder) when referenced >= 2 times. */
    group(paths, cls) {
      const uniq = [...new Set(paths)];
      if (uniq.length === 0) return '';
      this.useClass(cls);
      if (uniq.length === 1) return this.shape(uniq[0], ` class="${cls}"`);
      const key = uniq.join('\x01');
      let ge = groupByKey.get(key);
      if (!ge) {
        ge = { idx: groupEntries.length, paths: uniq, count: 0, id: null };
        groupByKey.set(key, ge);
        groupEntries.push(ge);
      }
      ge.count += 1;
      return `\x00G:${ge.idx}:${cls}\x00`;
    },
    /** Deduplicate identical masks sharing the same white-backdrop ID and cut markup. */
    addMask(whiteRectId, cutsMarkup) {
      const key = `${whiteRectId}\x02${cutsMarkup}`;
      let mid = maskByKey.get(key);
      if (!mid) {
        mid = this.nextMaskId();
        maskByKey.set(key, mid);
        this.useClass('w');
        maskDefs.push(`<mask id="${mid}" x="-50%" y="-50%" width="200%" height="200%"><use href="#${whiteRectId}" class="w"/>${cutsMarkup}</mask>`);
      }
      return mid;
    },
    /** Deduplicate identical clipPaths by path data string. */
    addClipPath(d) {
      let cid = clipByD.get(d);
      if (!cid) {
        cid = `c${(clipSeq++).toString(36)}`;
        clipByD.set(d, cid);
        clipDefs.push(`<clipPath id="${cid}">${this.shape(d, '')}</clipPath>`);
      }
      return cid;
    },
    finalize(whiteRectDefs, markupList) {
      // Expand reusable groups first so underlying path counts reflect actual usage
      const groupDefs = [];
      let gSeq = 0;
      for (const ge of groupEntries) {
        if (ge.count >= 2) {
          ge.id = `o${(gSeq++).toString(36)}`;
          const inner = ge.paths.map((d) => this.shape(d, '')).join('');
          groupDefs.push(`<g id="${ge.id}">${inner}</g>`);
        }
      }
      const expandGroups = (s) =>
        s.replace(/\x00G:(\d+):([^\x00]*)\x00/g, (_, idxStr, cls) => {
          const ge = groupEntries[Number(idxStr)];
          if (ge.id) return `<use href="#${ge.id}" class="${cls}"/>`;
          return `<g class="${cls}">${ge.paths.map((d) => this.shape(d, '')).join('')}</g>`;
        });

      const expandedMasks = maskDefs.map(expandGroups).join('');
      const expandedClips = clipDefs.join('');
      const expandedList = markupList.map(expandGroups);

      let defSeq = 0;
      const shapeDefs = [];
      for (const entry of entries) {
        if (entry.count >= 2) {
          entry.id = `s${(defSeq++).toString(36)}`;
          shapeDefs.push(`<path id="${entry.id}" d="${entry.d}"/>`);
        }
      }
      const expandShapes = (s) =>
        s.replace(/\x00S:(\d+):([^\x00]*)\x00/g, (_, idxStr, attrs) => {
          const e = entries[Number(idxStr)];
          if (e.id) return `<use href="#${e.id}"${attrs}/>`;
          return `<path d="${e.d}"${attrs}/>`;
        });

      const styleRules = [...usedClasses]
        .filter((cls) => classCss[cls])
        .map((cls) => `.${cls}{${classCss[cls]}}`)
        .join('');
      const styleTag = styleRules ? `<style>${styleRules}</style>` : '';
      const resolvedGroups = groupDefs.map(expandShapes).join('');
      const resolvedMasks = expandShapes(expandedMasks);
      const resolvedClips = expandShapes(expandedClips);
      const defsInner = `${styleTag}${whiteRectDefs.join('')}${shapeDefs.join('')}${resolvedGroups}${resolvedClips}${resolvedMasks}`;

      return {
        defsInner,
        resolved: expandedList.map(expandShapes),
      };
    },
  };
}

function packNum(n, dec = 1) {
  const f = dec === 0 ? 1 : 10;
  const r = Math.round(n * f) / f;
  if (r === 0) return '0';
  const s = String(r);
  if (s.startsWith('0.')) return s.slice(1);
  if (s.startsWith('-0.')) return `-${s.slice(2)}`;
  return s;
}

function packPair(x, y, dec = 1) {
  const sx = packNum(x, dec);
  const sy = packNum(y, dec);
  return sy.startsWith('-') ? `${sx}${sy}` : `${sx},${sy}`;
}

function appendPacked(buf, token) {
  return buf + (token.startsWith('-') ? token : ` ${token}`);
}

/**
 * Resolve a named preset from styleConfig.presets (e.g. "bold-contour", "high-contrast-ink", "v2-classic")
 * while preserving top-level defaults and any explicit runtime overrides (like phaseProgression.enabled).
 */
export function applyStylePreset(baseStyleConfig, presetKey = null) {
  if (!baseStyleConfig) return baseStyleConfig;
  const key = presetKey ?? baseStyleConfig.preset ?? 'classic-crisp';
  const preset = baseStyleConfig.presets?.[key];
  if (!preset) return baseStyleConfig;

  const out = JSON.parse(JSON.stringify(baseStyleConfig));
  out.preset = key;
  out.presetLabel = preset.label ?? key;

  if (preset.maskCompatible !== undefined) {
    out.maskCompatible = preset.maskCompatible;
  } else if (!preset.colors) {
    out.maskCompatible = true;
  }
  if (preset.inkColor) {
    out.inkColor = preset.inkColor;
  } else if (preset.colors?.ink) {
    out.inkColor = preset.colors.ink;
  } else if (out.maskCompatible !== false) {
    out.inkColor = '#000000';
  }
  if (preset.colors) {
    out.colors = { ...preset.colors };
  } else {
    delete out.colors;
  }
  if (preset.cues) {
    out.cues = { ...preset.cues };
  } else {
    delete out.cues;
  }

  if (preset.opacity) out.opacity = { ...(out.opacity ?? {}), ...preset.opacity };
  if (preset.strokes) out.strokes = { ...(out.strokes ?? {}), ...preset.strokes };
  if (preset.phaseProgression) {
    out.phaseProgression = {
      ...(out.phaseProgression ?? {}),
      ...preset.phaseProgression,
    };
  }
  if (preset.proportions) {
    out.proportions = {
      mag: { ...(out.proportions?.mag ?? {}), ...(preset.proportions.mag ?? {}) },
      wag: { ...(out.proportions?.wag ?? {}), ...(preset.proportions.wag ?? {}) },
    };
  }
  if (preset.layout) out.layout = { ...(out.layout ?? {}), ...preset.layout };
  return out;
}

function emptyBounds() {
  return { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
}

function mergeBounds(a, b) {
  if (!b || !Number.isFinite(b.minX)) return a;
  if (b.minX < a.minX) a.minX = b.minX;
  if (b.minY < a.minY) a.minY = b.minY;
  if (b.maxX > a.maxX) a.maxX = b.maxX;
  if (b.maxY > a.maxY) a.maxY = b.maxY;
  return a;
}

function pointsBounds(pts, pad = 2) {
  const b = emptyBounds();
  for (const p of pts) {
    if (p.x - pad < b.minX) b.minX = p.x - pad;
    if (p.y - pad < b.minY) b.minY = p.y - pad;
    if (p.x + pad > b.maxX) b.maxX = p.x + pad;
    if (p.y + pad > b.maxY) b.maxY = p.y + pad;
  }
  return b;
}

function boxesOverlap(a, b, pad = 3) {
  if (!a || !b || !Number.isFinite(a.minX) || !Number.isFinite(b.minX)) return false;
  return !(
    a.maxX + pad < b.minX ||
    a.minX - pad > b.maxX ||
    a.maxY + pad < b.minY ||
    a.minY - pad > b.maxY
  );
}

function maskRectFromBounds(b, pad = 10) {
  const x = Math.floor(b.minX - pad);
  const y = Math.floor(b.minY - pad);
  const w = Math.ceil(b.maxX - b.minX + pad * 2);
  const h = Math.ceil(b.maxY - b.minY + pad * 2);
  return { x, y, w: Math.max(4, w), h: Math.max(4, h) };
}

function pointInPoly(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const xi = poly[i].x; const yi = poly[i].y;
    const xj = poly[j].x; const yj = poly[j].y;
    const intersect = ((yi > pt.y) !== (yj > pt.y))
      && (pt.x < ((xj - xi) * (pt.y - yi)) / ((yj - yi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function segsIntersect(a, b, c, d) {
  const ccw = (p, q, r) => (r.y - p.y) * (q.x - p.x) > (q.y - p.y) * (r.x - p.x);
  return (ccw(a, c, d) !== ccw(b, c, d)) && (ccw(a, b, c) !== ccw(a, b, d));
}

function pointSegDistSq(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-8) return (p.x - a.x) * (p.x - a.x) + (p.y - a.y) * (p.y - a.y);
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1);
  const px = a.x + t * dx;
  const py = a.y + t * dy;
  return (p.x - px) * (p.x - px) + (p.y - py) * (p.y - py);
}

/** Exact polygon-to-polygon proximity check (prunes diagonal-AABB false positives from SVG <mask>s). */
function polysWithinDist(ptsA, ptsB, pad = 2) {
  if (!ptsA?.length || !ptsB?.length) return true;
  if (pointInPoly(ptsA[0], ptsB) || pointInPoly(ptsB[0], ptsA)) return true;
  const padSq = pad * pad;
  const na = ptsA.length;
  const nb = ptsB.length;
  for (let i = 0; i < na; i += 1) {
    const a1 = ptsA[i];
    const a2 = ptsA[(i + 1) % na];
    for (let j = 0; j < nb; j += 1) {
      const b1 = ptsB[j];
      const b2 = ptsB[(j + 1) % nb];
      if (segsIntersect(a1, a2, b1, b2)) return true;
      if (pointSegDistSq(a1, b1, b2) <= padSq || pointSegDistSq(b1, a1, a2) <= padSq) return true;
    }
  }
  return false;
}

/** 2D vector utilities */
function sub2(a, b) { return { x: a.x - b.x, y: a.y - b.y }; }
function add2(a, b) { return { x: a.x + b.x, y: a.y + b.y }; }
function mul2(a, s) { return { x: a.x * s, y: a.y * s }; }
function dot2(a, b) { return a.x * b.x + a.y * b.y; }
function len2(a) { return Math.hypot(a.x, a.y); }
function norm2(a, fb = { x: 0, y: 1 }) {
  const l = Math.hypot(a.x, a.y);
  return l > 1e-5 ? { x: a.x / l, y: a.y / l } : fb;
}
function perp2(d) { return { x: -d.y, y: d.x }; }
function lerpPt(a, b, t) { return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }; }
function lerp3(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

/**
 * Draw a filled + contoured path with ZERO inner-stroke double-blending!
 * - Monochrome mode (maskCompatible !== false): stroke at opaque alpha (1.0) and interior fill
 *   at (fillOp / outerOp) inside `<g opacity="outerOp">`.
 * - Multi-color mode (`fillColor` / `strokeColor` passed): direct opaque fill & explicit stroke
 *   color/opacity (no group-opacity muddiness).
 */
function drawContouredPath(pool, d, fillOp, rimW, rimOp, ink, maskAttr = '', styleKey = null, colorOpts = null) {
  if (colorOpts) {
    const fColor = colorOpts.fillColor ?? ink;
    const sColor = colorOpts.strokeColor ?? ink;
    const fOp = clamp(colorOpts.fillOpacity ?? fillOp ?? 1, 0, 1);
    const rW = rimW ?? 0;
    const rOp = clamp(colorOpts.strokeOpacity ?? rimOp ?? 1, 0, 1);
    const parts = [];
    if (fOp < 0.999) parts.push(`fill-opacity:${opFmt(fOp)}`);
    parts.unshift(`fill:${fColor}`);
    if (rW > 0.05 && rOp > 0.01) {
      parts.push(`stroke:${sColor}`, `stroke-width:${fmt(rW)}`);
      if (rOp < 0.999) parts.push(`stroke-opacity:${opFmt(rOp)}`);
    } else {
      parts.push('stroke:none');
    }
    const rule = parts.join(';');
    if (styleKey) {
      pool.useClass(styleKey, rule);
      return pool.shape(d, ` class="${styleKey}"${maskAttr}`);
    }
    return pool.shape(d, ` style="${rule}"${maskAttr}`);
  }

  const fOp = clamp(fillOp, 0, 1);
  const rW = rimW ?? 0;
  const rOp = clamp(rimOp ?? 0, 0, 1);

  if (rW <= 0.05 || rOp <= 0.01) {
    if (fOp >= 0.999) return pool.shape(d, maskAttr);
    if (styleKey) {
      pool.useClass(styleKey, `fill-opacity:${opFmt(fOp)}`);
      return pool.shape(d, ` class="${styleKey}"${maskAttr}`);
    }
    return pool.shape(d, ` fill-opacity="${opFmt(fOp)}"${maskAttr}`);
  }

  if (fOp >= 0.999 && rOp >= 0.999) {
    if (styleKey) {
      pool.useClass(styleKey, `stroke:${ink};stroke-width:${fmt(rW)}`);
      return pool.shape(d, ` class="${styleKey}"${maskAttr}`);
    }
    return pool.shape(d, ` stroke="${ink}" stroke-width="${fmt(rW)}"${maskAttr}`);
  }

  const outerOp = Math.max(fOp, rOp);
  const innerFillOp = clamp(fOp / outerOp, 0, 1);
  const gOpAttr = outerOp >= 0.999 ? '' : ` opacity="${opFmt(outerOp)}"`;
  if (styleKey) {
    const fRule = innerFillOp >= 0.999 ? '' : `fill-opacity:${opFmt(innerFillOp)};`;
    pool.useClass(styleKey, `${fRule}stroke:${ink};stroke-width:${fmt(rW)}`);
    return `<g${gOpAttr}${maskAttr}>${pool.shape(d, ` class="${styleKey}"`)}</g>`;
  }
  const innerFillAttr = innerFillOp >= 0.999 ? '' : ` fill-opacity="${opFmt(innerFillOp)}"`;
  return `<g${gOpAttr}${maskAttr}>${pool.shape(d, `${innerFillAttr} stroke="${ink}" stroke-width="${fmt(rW)}"`)}</g>`;
}

/**
 * Convert an array of 2D points into a smooth closed cubic Bézier SVG path (Catmull-Rom spline)
 * using compact SVG relative smooth cubic `c` + `s` commands.
 * `dec = 1` for visible body silhouettes; `dec = 0` (integer px) for mask cutouts (~25% smaller, visually identical!).
 */
function smoothClosedPath(pts, tension = 0.2, dec = 1) {
  const n = pts.length;
  if (n < 3) return '';
  const f = dec === 0 ? 1 : 10;
  const rnd = (v) => Math.round(v * f) / f;
  let curX = rnd(pts[0].x);
  let curY = rnd(pts[0].y);

  const p0 = pts[n - 1];
  const p1 = pts[0];
  const p2 = pts[1];
  const p3 = pts[2 % n];
  const c1x = p1.x + (p2.x - p0.x) * tension;
  const c1y = p1.y + (p2.y - p0.y) * tension;
  const c2x = p2.x - (p3.x - p1.x) * tension;
  const c2y = p2.y - (p3.y - p1.y) * tension;
  const nx0 = rnd(p2.x);
  const ny0 = rnd(p2.y);

  let d = `M${packPair(curX, curY, dec)}c${packPair(c1x - curX, c1y - curY, dec)}`;
  d = appendPacked(d, packPair(c2x - curX, c2y - curY, dec));
  d = appendPacked(d, packPair(nx0 - curX, ny0 - curY, dec));
  curX = nx0;
  curY = ny0;

  let sBuf = '';
  for (let i = 1; i < n; i += 1) {
    const q1 = pts[i];
    const q2 = pts[(i + 1) % n];
    const q3 = pts[(i + 2) % n];
    const q2x = q2.x - (q3.x - q1.x) * tension;
    const q2y = q2.y - (q3.y - q1.y) * tension;
    const nx = rnd(q2.x);
    const ny = rnd(q2.y);
    const t1 = packPair(q2x - curX, q2y - curY, dec);
    const t2 = packPair(nx - curX, ny - curY, dec);
    sBuf = sBuf ? appendPacked(sBuf, t1) : t1;
    sBuf = appendPacked(sBuf, t2);
    curX = nx;
    curY = ny;
  }
  return `${d}s${sBuf}z`;
}

/**
 * Build a smooth variable-width sculpted anatomical ribbon along a 2D polyline of stations:
 *   stations: [{ p: {x,y}, wA: number, wB: number }]
 */
function buildSculptedRibbon(stations, { startCap = 0.65, endCap = 0.65, startTip = null, endTip = null } = {}) {
  const n = stations.length;
  if (n < 2) return { d: '', pts: [] };

  const tangents = [];
  let lastValid = { x: 0, y: 1 };
  for (let i = 0; i < n; i += 1) {
    let dir;
    if (i === 0) {
      dir = sub2(stations[1].p, stations[0].p);
    } else if (i === n - 1) {
      dir = sub2(stations[n - 1].p, stations[n - 2].p);
    } else {
      const d1 = norm2(sub2(stations[i].p, stations[i - 1].p), lastValid);
      const d2 = norm2(sub2(stations[i + 1].p, stations[i].p), d1);
      dir = add2(d1, d2);
      if (len2(dir) < 0.25) dir = d1;
    }
    const t = len2(dir) > 1e-4 ? norm2(dir) : lastValid;
    lastValid = t;
    tangents.push(t);
  }

  const sideA = [];
  const sideB = [];
  for (let i = 0; i < n; i += 1) {
    const st = stations[i];
    const t = tangents[i];
    const normal = perp2(t);
    sideA.push(add2(st.p, mul2(normal, st.wA)));
    sideB.push(add2(st.p, mul2(normal, -st.wB)));
  }

  const ring = [];
  if (startTip) {
    ring.push(startTip);
  } else if (startCap > 0) {
    const s0 = stations[0];
    const capR = Math.max(s0.wA, s0.wB) * startCap;
    ring.push(add2(s0.p, mul2(tangents[0], -capR)));
  }

  for (let i = 0; i < n; i += 1) ring.push(sideA[i]);

  if (endTip) {
    ring.push(endTip);
  } else if (endCap > 0) {
    const sn = stations[n - 1];
    const capR = Math.max(sn.wA, sn.wB) * endCap;
    ring.push(add2(sn.p, mul2(tangents[n - 1], capR)));
  }

  for (let i = n - 1; i >= 0; i -= 1) ring.push(sideB[i]);

  return { d: smoothClosedPath(ring, 0.18), pts: ring };
}

/** Smoothly round an articulated 2-bone chain (A -> M -> E) into dense stations. */
function sampleArticulatedChain(pA, pM, pE, wProfile, anteriorSign) {
  const v1 = sub2(pM, pA);
  const v2 = sub2(pE, pM);
  const l1 = len2(v1);
  const l2 = len2(v2);

  const d1 = norm2(v1, { x: 0, y: 1 });
  const d2 = norm2(v2, d1);
  const dot = clamp(dot2(d1, d2), -1, 1);
  const bendFrac = (1 - dot) * 0.5;
  const cornerBack = Math.min(l1 * 0.24, l2 * 0.24, 3 + bendFrac * 10);

  const q1 = add2(pM, mul2(d1, -cornerBack));
  const q2 = add2(pM, mul2(d2, cornerBack));

  const sampleAt = (t) => {
    if (t <= 0.42) {
      const u = t / 0.42;
      return { x: lerp(pA.x, q1.x, u), y: lerp(pA.y, q1.y, u) };
    }
    if (t >= 0.58) {
      const u = (t - 0.58) / 0.42;
      return { x: lerp(q2.x, pE.x, u), y: lerp(q2.y, pE.y, u) };
    }
    const u = (t - 0.42) / 0.16;
    const mu = 1 - u;
    return {
      x: mu * mu * q1.x + 2 * mu * u * pM.x + u * u * q2.x,
      y: mu * mu * q1.y + 2 * mu * u * pM.y + u * u * q2.y,
    };
  };

  return wProfile.map(([t, wFront, wBack]) => ({
    p: sampleAt(t),
    wA: anteriorSign >= 0 ? wFront : wBack,
    wB: anteriorSign >= 0 ? wBack : wFront,
  }));
}

/** Determine 2D perpendicular side (+1/-1) matching a 3D anterior reference vector. */
function getProfileSign(pStart, pEnd, refDir3, camera) {
  const seg = norm2(sub2(pEnd, pStart), { x: 0, y: 1 });
  const n = perp2(seg);
  const projRef = projectDir(refDir3, camera);
  const projDot = dot2({ x: projRef.x, y: projRef.y }, n);
  const strength = clamp(Math.abs(projDot) * 1.45, 0, 1);
  return { sign: projDot >= 0 ? 1 : -1, strength };
}

/**
 * Build sculpted arm silhouette (deltoid -> bicep/tricep -> elbow -> forearm swell -> wrist -> hand).
 * Supports three athletic hand styles:
 *   - Extended blade hand (flight / PH hover)
 *   - Curled grip fist (bar / pommel / ring / rail pin)
 *   - Flat flexed palm (`handFlat: true` on runway, vault table, floor, or balance beam)
 */
function buildArmShape(arm, props, camera) {
  const s = camera.scale ?? 90;
  const k = props.armWidthScale * s;
  const minW = props.minLimbHalfWidthPx ?? 0;

  const pSh = projectPoint(arm.shoulder, camera);
  const pEl = projectPoint(arm.elbow, camera);
  const pWr = projectPoint(arm.wrist, camera);
  const pTip = projectPoint(arm.handTip, camera);

  const { sign, strength } = getProfileSign(pSh, pWr, arm.upperBasis.x, camera);
  const asym = (front, back, floorW = minW) => {
    const mid = (front + back) * 0.5;
    return [
      Math.max(floorW, lerp(mid, front, strength)),
      Math.max(floorW, lerp(mid, back, strength)),
    ];
  };

  // Lever #1: Adaptive straight-limb station pruning (5 rib stations when elbow is nearly straight)
  const dUpper2 = norm2(sub2(pEl, pSh), { x: 0, y: 1 });
  const dFore2 = norm2(sub2(pWr, pEl), dUpper2);
  const isStraightArm = (arm.elbowAngle ?? 0) < 12 && dot2(dUpper2, dFore2) > 0.96;

  const profile = isStraightArm
    ? [
        [0.00, ...asym(0.056 * k, 0.058 * k)],
        [0.24, ...asym(0.050 * k, 0.047 * k)],
        [0.50, ...asym(0.037 * k, 0.042 * k)],
        [0.66, ...asym(0.044 * k, 0.040 * k)],
        [1.00, ...asym(0.024 * k, 0.023 * k)],
      ]
    : [
        [0.00, ...asym(0.056 * k, 0.058 * k)],
        [0.14, ...asym(0.052 * k, 0.050 * k)],
        [0.32, ...asym(0.049 * k, 0.044 * k)],
        [0.50, ...asym(0.037 * k, 0.042 * k)],
        [0.64, ...asym(0.044 * k, 0.040 * k)],
        [0.82, ...asym(0.032 * k, 0.030 * k)],
        [1.00, ...asym(0.024 * k, 0.023 * k)],
      ];

  const stations = sampleArticulatedChain(pSh, pEl, pWr, profile, sign);

  let tipPt;
  if (arm.handFlat) {
    // Sleek flexed flat palm resting flush ON TOP of the horizontal/angled surface
    // (runway, vault table, floor, beam) — true 3D projection avoids projecting +Z fingers downward into floor!
    const pContact = projectPoint(arm.gripPos, camera);
    const nProj = projectDir(arm.palmNormal ?? [0, 1, 0], camera);
    const up2 = norm2({ x: nProj.x, y: nProj.y }, { x: 0, y: -1 });
    const hDir3 = arm.handDir ?? [1, 0, 0];

    const palmHalfH = Math.max(0.013 * k, minW * 0.65);
    const heelHalfH = Math.max(0.019 * k, minW * 0.80);
    const fingerHalfH = Math.max(0.010 * k, minW * 0.50);

    const pHeel3 = projectPoint(add3(arm.gripPos, scale3(hDir3, -0.006)), camera);
    const pMid3 = projectPoint(add3(arm.gripPos, scale3(hDir3, 0.048)), camera);
    const pFing3 = projectPoint(add3(arm.gripPos, scale3(hDir3, 0.092)), camera);
    const pTip3 = projectPoint(add3(arm.gripPos, scale3(hDir3, 0.124)), camera);
    const span2 = len2(sub2(pTip3, pContact));

    if (span2 < 0.042 * k) {
      // Front/back-pointing flat palm (fingers along ±Z): compact horizontal palm flush ON TOP of pContact
      const wristHeel = add2(pContact, mul2(up2, heelHalfH));
      const palmMid = add2(pContact, mul2(up2, palmHalfH * 1.08));
      stations.push(
        { p: wristHeel, wA: heelHalfH * 1.05, wB: heelHalfH * 1.05 },
        { p: palmMid, wA: palmHalfH * 1.12, wB: palmHalfH * 1.12 },
      );
      tipPt = add2(pContact, mul2(up2, fingerHalfH * 0.55));
    } else {
      const wristHeel = add2(pHeel3, mul2(up2, heelHalfH));
      const palmMid = add2(pMid3, mul2(up2, palmHalfH * 1.12));
      const fingerMid = add2(pFing3, mul2(up2, fingerHalfH * 1.10));
      tipPt = add2(pTip3, mul2(up2, fingerHalfH * 0.55));

      stations.push(
        { p: wristHeel, wA: heelHalfH, wB: heelHalfH },
        { p: palmMid, wA: palmHalfH, wB: palmHalfH },
        { p: fingerMid, wA: fingerHalfH, wB: fingerHalfH },
      );
    }
  } else {
    const handVec = sub2(pTip, pWr);
    const handLen = len2(handVec);
    const hDir = handLen > 2 ? norm2(handVec) : norm2(sub2(pWr, pEl), { x: 0, y: 1 });
    const isGripFist = Boolean(arm.pinned && arm.pinGripStyle !== 'hover');
    const palmLen = isGripFist ? Math.max(handLen * 0.85, 0.068 * k) : Math.max(handLen, 0.11 * k);

    if (isGripFist) {
      const w1 = Math.max(0.032 * k, minW * 1.05);
      const w2 = Math.max(0.027 * k, minW * 0.92);
      stations.push(
        { p: add2(pWr, mul2(hDir, palmLen * 0.55)), wA: w1, wB: w1 * 0.94 },
        { p: add2(pWr, mul2(hDir, palmLen * 0.95)), wA: w2, wB: w2 * 0.94 },
      );
    } else {
      const [pF, pB] = asym(0.031 * k, 0.025 * k, minW * 0.95);
      const [fF, fB] = asym(0.019 * k, 0.016 * k, minW * 0.70);
      stations.push(
        { p: add2(pWr, mul2(hDir, palmLen * 0.36)), wA: sign >= 0 ? pF : pB, wB: sign >= 0 ? pB : pF },
        { p: add2(pWr, mul2(hDir, palmLen * 0.72)), wA: sign >= 0 ? fF : fB, wB: sign >= 0 ? fB : fF },
      );
    }

    tipPt = isGripFist
      ? add2(pWr, mul2(hDir, palmLen * 1.12))
      : add2(pWr, mul2(hDir, palmLen * 1.04));
  }

  const res = buildSculptedRibbon(stations, { startCap: 0.72, endTip: tipPt });
  const avgZ = (pSh.z * 0.25 + pEl.z * 0.40 + pWr.z * 0.35);
  const worldZ = (arm.shoulder[2] * 0.25 + arm.elbow[2] * 0.40 + arm.wrist[2] * 0.35);
  return {
    d: res.d,
    pts: res.pts,
    bounds: pointsBounds(res.pts, 2),
    z: avgZ,
    worldZ,
    pSh,
    pEl,
    pWr,
  };
}

/**
 * Build sculpted leg silhouette (hip -> quad -> knee -> calf bulge -> slim ankle -> heel -> pointed or flat foot)
 * PLUS optional MAG mid-thigh fitted shorts path constructed directly along the 3D thigh!
 */
function buildLegShape(leg, props, camera) {
  const s = camera.scale ?? 90;
  const k = props.legWidthScale * s;
  const minW = props.minLimbHalfWidthPx ?? 0;

  const pHip = projectPoint(leg.hip, camera);
  const pKnee = projectPoint(leg.knee, camera);
  const pAnk = projectPoint(leg.ankle, camera);
  const pToe = projectPoint(leg.toe, camera);
  const pSole = projectPoint(leg.solePos, camera);

  const { sign, strength } = getProfileSign(pHip, pAnk, leg.shinAnterior, camera);
  const asym = (front, back, floorW = minW) => {
    const mid = (front + back) * 0.5;
    return [
      Math.max(floorW, lerp(mid, front, strength)),
      Math.max(floorW, lerp(mid, back, strength)),
    ];
  };

  // Lever #1: Adaptive straight-limb station pruning (5 rib stations when knee is nearly straight; keeps calf bulge & foot detail)
  const dThigh2 = norm2(sub2(pKnee, pHip), { x: 0, y: 1 });
  const dShin2 = norm2(sub2(pAnk, pKnee), dThigh2);
  const isStraightLeg = (leg.kneeAngle ?? 0) < 12 && dot2(dThigh2, dShin2) > 0.96;

  const legProfile = isStraightLeg
    ? [
        [0.00, ...asym(0.072 * k, 0.074 * k)],
        [0.22, ...asym(0.071 * k, 0.066 * k)],
        [0.50, ...asym(0.048 * k, 0.044 * k)],
        [0.67, ...asym(0.039 * k, 0.057 * k)],
        [1.00, ...asym(0.026 * k, 0.027 * k)],
      ]
    : [
        [0.00, ...asym(0.072 * k, 0.074 * k)],
        [0.18, ...asym(0.073 * k, 0.068 * k)],
        [0.36, ...asym(0.058 * k, 0.054 * k)],
        [0.50, ...asym(0.048 * k, 0.044 * k)],
        [0.64, ...asym(0.040 * k, 0.058 * k)],
        [0.80, ...asym(0.033 * k, 0.044 * k)],
        [1.00, ...asym(0.026 * k, 0.027 * k)],
      ];

  const stations = sampleArticulatedChain(pHip, pKnee, pAnk, legProfile, sign);

  const shinDir = norm2(sub2(pAnk, pKnee), { x: 0, y: 1 });
  const antNormal = mul2(perp2(shinDir), sign);
  let tipPt;

  if (leg.footFlat) {
    // Project true 3D heel / ball / toe points along horizontal leg.footDir, lifted by half sole thickness
    // so the bottom outline sits flush ON TOP of floorY/beamY (zero toe dip and zero vertical spear in front view).
    const soleHalfH = Math.max(0.017 * k, minW * 0.72);
    const heelHalfH = Math.max(0.025 * k, minW * 0.88);
    const upN = projectDir([0, 1, 0], camera);
    const up2 = norm2({ x: upN.x, y: upN.y }, { x: 0, y: -1 });
    const fDir3 = leg.footDir ?? [1, 0, 0];
    const pHeel = add2(projectPoint(add3(leg.solePos, scale3(fDir3, -0.048)), camera), mul2(up2, heelHalfH));
    const pMid = add2(projectPoint(add3(leg.solePos, scale3(fDir3, 0.032)), camera), mul2(up2, soleHalfH * 1.15));
    const pBall = add2(projectPoint(add3(leg.solePos, scale3(fDir3, 0.105)), camera), mul2(up2, soleHalfH * 1.05));
    const pTip2 = add2(projectPoint(add3(leg.solePos, scale3(fDir3, 0.155)), camera), mul2(up2, soleHalfH * 0.65));
    const footSpan = len2(sub2(pTip2, pHeel));

    if (footSpan < 0.06 * k) {
      const pFront = add2(pSole, mul2(up2, soleHalfH * 1.12));
      stations.push(
        { p: lerpPt(pAnk, pFront, 0.55), wA: Math.max(0.030 * k, minW), wB: Math.max(0.030 * k, minW) },
        { p: pFront, wA: Math.max(0.033 * k, minW), wB: Math.max(0.033 * k, minW) },
      );
      tipPt = add2(pFront, mul2(up2, -soleHalfH * 0.30));
    } else {
      stations.push(
        { p: lerpPt(pAnk, pHeel, 0.72), wA: heelHalfH, wB: heelHalfH },
        { p: pMid, wA: Math.max(0.024 * k, minW * 0.90), wB: Math.max(0.024 * k, minW * 0.90) },
        { p: pBall, wA: soleHalfH, wB: soleHalfH },
      );
      tipPt = pTip2;
    }
  } else {
    const footVec = sub2(pToe, pAnk);
    const fLen = Math.max(len2(footVec), 0.165 * k);
    const fDir = len2(footVec) > 2 ? norm2(footVec) : shinDir;

    const [heelF, heelB] = asym(0.026 * k, 0.039 * k, minW * 0.95);
    const [archF, archB] = asym(0.029 * k, 0.022 * k, minW * 0.88);
    const [toeF, toeB] = asym(0.016 * k, 0.014 * k, minW * 0.68);

    stations.push(
      { p: add2(pAnk, mul2(fDir, fLen * 0.22)), wA: sign >= 0 ? heelF : heelB, wB: sign >= 0 ? heelB : heelF },
      { p: add2(pAnk, mul2(fDir, fLen * 0.54)), wA: sign >= 0 ? archF : archB, wB: sign >= 0 ? archB : archF },
      { p: add2(pAnk, mul2(fDir, fLen * 0.82)), wA: sign >= 0 ? toeF : toeB, wB: sign >= 0 ? toeB : toeF },
    );
    tipPt = add2(pAnk, mul2(fDir, fLen * 1.05));
  }

  const legRibbon = buildSculptedRibbon(stations, { startCap: 0.72, endTip: tipPt });

  // MAG Fitted Mid-Thigh Shorts
  let shorts = null;
  if (props.shortsLengthRatio > 0.05) {
    const r = props.shortsLengthRatio;
    const thighEnd3 = add3(leg.hip, scale3(sub3(leg.knee, leg.hip), r));
    const pShortEnd = projectPoint(thighEnd3, camera);
    const pShortMid = lerpPt(pHip, pShortEnd, 0.52);

    const sPad = 1.13;
    const [w0F, w0B] = asym(0.075 * k * sPad, 0.077 * k * sPad);
    const [w1F, w1B] = asym(0.073 * k * sPad, 0.070 * k * sPad);
    const [w2F, w2B] = asym(0.063 * k * sPad, 0.060 * k * sPad);

    const shortStations = [
      { p: pHip, wA: sign >= 0 ? w0F : w0B, wB: sign >= 0 ? w0B : w0F },
      { p: pShortMid, wA: sign >= 0 ? w1F : w1B, wB: sign >= 0 ? w1B : w1F },
      { p: pShortEnd, wA: sign >= 0 ? w2F : w2B, wB: sign >= 0 ? w2B : w2F },
    ];
    const shortRes = buildSculptedRibbon(shortStations, { startCap: 0.72, endCap: 0.14 });
    const thighDir2 = norm2(sub2(pShortEnd, pHip), { x: 0, y: 1 });
    const thighNorm2 = perp2(thighDir2);
    const hemL = add2(pShortEnd, mul2(thighNorm2, shortStations[2].wA * 0.92));
    const hemR = add2(pShortEnd, mul2(thighNorm2, -shortStations[2].wB * 0.92));
    const hemMid = add2(pShortEnd, mul2(thighDir2, 1.4));
    const hemTrimPath = `M${fmt(hemL.x)},${fmt(hemL.y)} Q${fmt(hemMid.x)},${fmt(hemMid.y)} ${fmt(hemR.x)},${fmt(hemR.y)}`;
    shorts = {
      d: shortRes.d,
      pts: shortRes.pts,
      bounds: pointsBounds(shortRes.pts, 2),
      hemTrimPath,
      z: (pHip.z * 0.55 + pShortEnd.z * 0.45),
      worldZ: (leg.hip[2] * 0.55 + thighEnd3[2] * 0.45),
    };
  }

  const avgZ = (pHip.z * 0.25 + pKnee.z * 0.40 + pAnk.z * 0.35);
  const worldZ = (leg.hip[2] * 0.25 + leg.knee[2] * 0.40 + leg.ankle[2] * 0.35);
  return {
    d: legRibbon.d,
    pts: legRibbon.pts,
    bounds: pointsBounds(legRibbon.pts, 2),
    z: avgZ,
    worldZ,
    shorts,
    pHip,
    pKnee,
    pAnk,
  };
}

/** Build athletic 3D-projected torso silhouette (WAG leotard / MAG singlet) + scoop neckline <mask>. */
function buildTorsoShape(skel, props, camera) {
  const s = camera.scale ?? 90;
  const tw = props.torsoWidthScale ?? 1.0;
  const isWag = props.discipline === 'WAG';

  const pPel = skel.pelvis;
  const pLum = skel.lumbar;
  const pTho = skel.thorax;

  const pHipLow = add3(pPel, scale3(skel.pelvisBasis.y, -0.055));
  const pWaist = lerp3(pPel, pLum, 0.75);
  const pChest = lerp3(pLum, pTho, 0.72);
  const pShTop = add3(pTho, scale3(skel.thoraxBasis.y, 0.032));

  const shW = props.shoulderHalfWidth * 1.18 * tw;
  const hipW = props.hipHalfWidth * 1.38 * tw;
  const waistW = (isWag ? 0.068 : 0.078) * tw;
  const chestW = (isWag ? 0.095 : 0.114) * tw;

  const specs = [
    [pHipLow, skel.pelvisBasis, hipW * 0.72, 0.068 * tw, 0.076 * tw],
    [pPel, skel.pelvisBasis, hipW, 0.076 * tw, 0.094 * tw],
    [pWaist, skel.lumbarBasis, waistW, (isWag ? 0.064 : 0.074) * tw, (isWag ? 0.066 : 0.072) * tw],
    [pChest, skel.thoraxBasis, chestW, (isWag ? 0.092 : 0.094) * tw, 0.078 * tw],
    [pTho, skel.thoraxBasis, shW, 0.076 * tw, 0.074 * tw],
    [pShTop, skel.thoraxBasis, shW * 0.72, 0.052 * tw, 0.052 * tw],
  ];

  const projected = specs.map(([pos3, basis, rLat, rAnt, rPost]) => ({
    p: projectPoint(pos3, camera),
    fwd2: projectDir(basis.x, camera),
    right2: projectDir(basis.z, camera),
    rLat: rLat * s,
    rAnt: rAnt * s,
    rPost: rPost * s,
  }));

  const stations = projected.map((st, i) => {
    const prev = projected[Math.max(0, i - 1)].p;
    const next = projected[Math.min(projected.length - 1, i + 1)].p;
    const tan = norm2(sub2(next, prev), { x: 0, y: -1 });
    const n = perp2(tan);

    const uR = dot2({ x: st.right2.x, y: st.right2.y }, n);
    const uF = dot2({ x: st.fwd2.x, y: st.fwd2.y }, n);

    const wA = Math.hypot(st.rLat * uR, (uF >= 0 ? st.rAnt : st.rPost) * uF);
    const wB = Math.hypot(st.rLat * uR, (uF <= 0 ? st.rAnt : st.rPost) * uF);

    return {
      p: st.p,
      wA: Math.max(wA, 0.044 * tw * s),
      wB: Math.max(wB, 0.044 * tw * s),
    };
  });

  const pCrotch = projectPoint(add3(pPel, scale3(skel.pelvisBasis.y, isWag ? -0.115 : -0.095)), camera);
  const res = buildSculptedRibbon(stations, { startTip: pCrotch, endCap: 0.42 });

  const collar3 = add3(skel.thorax, scale3(skel.thoraxBasis.y, 0.044));
  const fwdOffset = scale3(skel.thoraxBasis.x, 0.022);
  const scoopCenter = projectPoint(add3(collar3, fwdOffset), camera);
  const scoopR = (isWag ? 0.046 : 0.044) * s;
  const thUp = projectDir(skel.thoraxBasis.y, camera);
  const thUp2 = norm2({ x: thUp.x, y: thUp.y }, { x: 0, y: -1 });
  const thPerp = perp2(thUp2);

  const scoopPts = [];
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    const rx = Math.cos(a) * scoopR * 1.15;
    const ry = Math.sin(a) * scoopR * 0.85;
    scoopPts.push(add2(scoopCenter, add2(mul2(thPerp, rx), mul2(thUp2, ry))));
  }
  const scoopMaskPath = smoothClosedPath(scoopPts, 0.22);

  // Paper-white scoop collar trim (lower curved neckline rim facing the chest/camera)
  const collarPts = [];
  for (let i = 0; i <= 6; i += 1) {
    const a = lerp(Math.PI * 1.12, Math.PI * 1.88, i / 6);
    const rx = Math.cos(a) * scoopR * 1.14;
    const ry = Math.sin(a) * scoopR * 0.84;
    collarPts.push(add2(scoopCenter, add2(mul2(thPerp, rx), mul2(thUp2, ry))));
  }
  const collarTrimPath = `M${collarPts.map((pt) => `${fmt(pt.x)},${fmt(pt.y)}`).join(' L')}`;

  // Anterior (chest-facing) torso orientation seam: pelvis -> lumbar -> thorax offset along +basis.x
  const chestDir = projectDir(skel.thoraxBasis.x, camera);
  const chestProfileLen = Math.hypot(chestDir.x, chestDir.y);
  const isPureFront = chestDir.z >= 0.86;
  const isPureBack = chestDir.z <= -0.86;
  const isBackFacing = chestDir.z < -0.35;
  const sideSign = projectDir(skel.thoraxBasis.z, camera).z >= 0 ? 1 : -1;

  let lateralSeamPath = null;
  let backPanelPath = null;
  if (!isPureFront && !isPureBack) {
    const seamPts = specs.map(([pos3, basis, rLat]) =>
      projectPoint(add3(pos3, scale3(basis.z, sideSign * rLat * 0.96)), camera),
    );
    lateralSeamPath = `M${seamPts.map((pt) => `${fmt(pt.x)},${fmt(pt.y)}`).join(' L')}`;
    const backEdgePts = specs.map(([pos3, basis, rLat, rAnt, rPost]) => {
      const postOffset = Math.max(rLat, rAnt, rPost) * 2.2;
      const p3 = add3(add3(pos3, scale3(basis.z, sideSign * rLat * 0.96)), scale3(basis.x, -postOffset));
      return projectPoint(p3, camera);
    });
    const botExt = projectPoint(add3(specs[0][0], add3(scale3(skel.pelvisBasis.z, sideSign * specs[0][2] * 0.96), scale3(skel.pelvisBasis.y, -0.09))), camera);
    const topExt = projectPoint(add3(specs[5][0], add3(scale3(skel.thoraxBasis.z, sideSign * specs[5][2] * 0.96), scale3(skel.thoraxBasis.y, 0.06))), camera);
    const botBackExt = projectPoint(add3(specs[0][0], add3(scale3(skel.pelvisBasis.z, sideSign * specs[0][2] * 0.96), add3(scale3(skel.pelvisBasis.y, -0.09), scale3(skel.pelvisBasis.x, -0.22 * tw)))), camera);
    const topBackExt = projectPoint(add3(specs[5][0], add3(scale3(skel.thoraxBasis.z, sideSign * specs[5][2] * 0.96), add3(scale3(skel.thoraxBasis.y, 0.06), scale3(skel.thoraxBasis.x, -0.22 * tw)))), camera);
    const backPoly = [botExt, ...seamPts, topExt, topBackExt, ...backEdgePts.slice().reverse(), botBackExt];
    backPanelPath = `M${backPoly.map((pt) => `${fmt(pt.x)},${fmt(pt.y)}`).join(' L')}z`;
  }

  let chestSeamPath = null;
  let chestSeamOpacity = 1;
  if (!(chestDir.z < -0.25 && chestProfileLen < 0.55)) {
    const seamSamples = [
      [add3(pPel, scale3(skel.pelvisBasis.y, 0.01)), skel.pelvisBasis, 0.056 * tw],
      [pWaist, skel.lumbarBasis, (isWag ? 0.048 : 0.054) * tw],
      [pChest, skel.thoraxBasis, (isWag ? 0.068 : 0.070) * tw],
      [add3(pTho, scale3(skel.thoraxBasis.y, -0.01)), skel.thoraxBasis, 0.056 * tw],
    ].map(([pos3, basis, off]) => projectPoint(add3(pos3, scale3(basis.x, off)), camera));
    chestSeamPath = `M${fmt(seamSamples[0].x)},${fmt(seamSamples[0].y)} L${fmt(seamSamples[1].x)},${fmt(seamSamples[1].y)} L${fmt(seamSamples[2].x)},${fmt(seamSamples[2].y)} L${fmt(seamSamples[3].x)},${fmt(seamSamples[3].y)}`;
    if (chestDir.z < -0.10 && chestProfileLen < 0.65) {
      chestSeamOpacity = 0.5;
    }
  }

  // Front V-chevron (chest-shoulders -> mid-sternum)
  let chevronPath = null;
  if (chestDir.z > -0.22) {
    const chevTip = projectPoint(add3(lerp3(pLum, pTho, 0.44), scale3(skel.thoraxBasis.x, (isWag ? 0.068 : 0.072) * tw)), camera);
    const chevL = projectPoint(add3(add3(pChest, scale3(skel.thoraxBasis.y, 0.028)), add3(scale3(skel.thoraxBasis.z, -chestW * 0.62), scale3(skel.thoraxBasis.x, (isWag ? 0.076 : 0.080) * tw))), camera);
    const chevR = projectPoint(add3(add3(pChest, scale3(skel.thoraxBasis.y, 0.028)), add3(scale3(skel.thoraxBasis.z, chestW * 0.62), scale3(skel.thoraxBasis.x, (isWag ? 0.076 : 0.080) * tw))), camera);
    if (Math.abs(chestDir.z) < 0.22) {
      const nearWing = sideSign >= 0 ? chevR : chevL;
      chevronPath = `M${fmt(nearWing.x)},${fmt(nearWing.y)} L${fmt(chevTip.x)},${fmt(chevTip.y)}`;
    } else {
      chevronPath = `M${fmt(chevL.x)},${fmt(chevL.y)} L${fmt(chevTip.x)},${fmt(chevTip.y)} L${fmt(chevR.x)},${fmt(chevR.y)}`;
    }
  }

  // Back dorsal spine seam + upper scapula V-tick + high straight back neckline
  let spineSeamPath = null;
  let scapulaTickPath = null;
  let backNecklinePath = null;
  if (chestDir.z < 0.22) {
    const spSamples = [
      [add3(pPel, scale3(skel.pelvisBasis.y, 0.02)), skel.pelvisBasis, 0.072 * tw],
      [pWaist, skel.lumbarBasis, (isWag ? 0.058 : 0.062) * tw],
      [pChest, skel.thoraxBasis, (isWag ? 0.070 : 0.072) * tw],
      [add3(pTho, scale3(skel.thoraxBasis.y, -0.005)), skel.thoraxBasis, 0.064 * tw],
    ].map(([pos3, basis, off]) => projectPoint(add3(pos3, scale3(basis.x, -off)), camera));
    spineSeamPath = `M${spSamples.map((pt) => `${fmt(pt.x)},${fmt(pt.y)}`).join(' L')}`;

    const scapMid = projectPoint(add3(pChest, add3(scale3(skel.thoraxBasis.y, -0.01), scale3(skel.thoraxBasis.x, -0.070 * tw))), camera);
    const scapL = projectPoint(add3(pChest, add3(scale3(skel.thoraxBasis.y, 0.024), add3(scale3(skel.thoraxBasis.z, -chestW * 0.44), scale3(skel.thoraxBasis.x, -0.070 * tw)))), camera);
    const scapR = projectPoint(add3(pChest, add3(scale3(skel.thoraxBasis.y, 0.024), add3(scale3(skel.thoraxBasis.z, chestW * 0.44), scale3(skel.thoraxBasis.x, -0.070 * tw)))), camera);
    scapulaTickPath = `M${fmt(scapL.x)},${fmt(scapL.y)} L${fmt(scapMid.x)},${fmt(scapMid.y)} L${fmt(scapR.x)},${fmt(scapR.y)}`;
  }
  if (chestDir.z < -0.30) {
    const bnL = projectPoint(add3(collar3, add3(scale3(skel.thoraxBasis.z, -shW * 0.34), scale3(skel.thoraxBasis.x, -0.048 * tw))), camera);
    const bnR = projectPoint(add3(collar3, add3(scale3(skel.thoraxBasis.z, shW * 0.34), scale3(skel.thoraxBasis.x, -0.048 * tw))), camera);
    backNecklinePath = `M${fmt(bnL.x)},${fmt(bnL.y)} L${fmt(bnR.x)},${fmt(bnR.y)}`;
  }

  // WAG leotard subtle leg-cut rim along the hip opening
  let wagLegTrimPath = null;
  if (isWag) {
    const hipEdgeL = projectPoint(add3(pPel, scale3(skel.pelvisBasis.z, -hipW * 0.88)), camera);
    const hipEdgeR = projectPoint(add3(pPel, scale3(skel.pelvisBasis.z, hipW * 0.88)), camera);
    const hipCenter = projectPoint(add3(pPel, scale3(skel.pelvisBasis.y, -0.01)), camera);
    const nearEdge = hipEdgeR.z >= hipEdgeL.z ? hipEdgeR : hipEdgeL;
    const midPt = lerpPt(pCrotch, nearEdge, 0.52);
    const bowCtrl = lerpPt(midPt, hipCenter, 0.35);
    wagLegTrimPath = `M${fmt(pCrotch.x)},${fmt(pCrotch.y)} Q${fmt(bowCtrl.x)},${fmt(bowCtrl.y)} ${fmt(nearEdge.x)},${fmt(nearEdge.y)}`;
  }

  const avgZ = (projected[1].p.z + projected[3].p.z) * 0.5;
  const worldZ = (skel.pelvis[2] + skel.thorax[2]) * 0.5;
  return {
    d: res.d,
    pts: res.pts,
    bounds: pointsBounds(res.pts, 2),
    scoopMaskPath,
    collarTrimPath,
    chestSeamPath,
    chestSeamOpacity,
    chestDirZ: chestDir.z,
    chestProfileLen,
    isPureFront,
    isPureBack,
    isBackFacing,
    lateralSeamPath,
    backPanelPath,
    chevronPath,
    spineSeamPath,
    scapulaTickPath,
    backNecklinePath,
    wagLegTrimPath,
    z: avgZ,
    worldZ,
  };
}

/** Build sculpted Head, Neck & View-Adaptive Hair (WAG swept cap + bun, MAG short athletic crop). */
function buildHeadAndHair(skel, props, camera) {
  const s = camera.scale ?? 90;
  const r = props.headRadius * s;
  const isWag = props.discipline === 'WAG';

  const pNeckBase = projectPoint(skel.neckBase, camera);
  const pHead = projectPoint(skel.headCenter, camera);

  const up3 = projectDir(skel.headBasis.y, camera);
  const fwd3 = projectDir(skel.headBasis.x, camera);
  const thUp3 = projectDir(skel.thoraxBasis.y, camera);

  const U = norm2({ x: up3.x, y: up3.y }, { x: 0, y: -1 });
  const T = norm2({ x: thUp3.x, y: thUp3.y }, U);
  const rightPerp = perp2(U);

  const f2Len = Math.hypot(fwd3.x, fwd3.y);
  const sideProj = Math.abs(fwd3.x * rightPerp.x + fwd3.y * rightPerp.y);
  const isBackView = fwd3.z < -0.35;
  const isProfile = !isBackView && sideProj > 0.38;
  const faceSign = dot2({ x: fwd3.x, y: fwd3.y }, rightPerp) >= 0 ? 1 : -1;
  const F = mul2(rightPerp, faceSign);

  const pt = (fx, uy) => add2(pHead, add2(mul2(F, fx * r), mul2(U, uy * r)));

  const neckW = 0.45 * r;
  const neckTop = pt(-0.08, -0.58);
  const neckStations = [
    { p: add2(pNeckBase, mul2(T, -0.45 * r)), wA: neckW * 1.25, wB: neckW * 1.25 },
    { p: lerpPt(pNeckBase, neckTop, 0.45), wA: neckW * 0.96, wB: neckW * 1.0 },
    { p: neckTop, wA: neckW * 0.95, wB: neckW * 0.95 },
  ];
  const neckRes = buildSculptedRibbon(neckStations, { startCap: 0.4, endCap: 0.4 });

  let headPts;
  if (isProfile) {
    const pFactor = clamp((f2Len - 0.25) / 0.55, 0.35, 1.0);
    const nose = 0.96 + 0.16 * pFactor;
    const chin = 0.80 + 0.10 * pFactor;
    headPts = [
      pt(0.02, 1.04),
      pt(0.68, 0.86),
      pt(0.92, 0.42),
      pt(nose, 0.04),
      pt(0.88, -0.34),
      pt(chin, -0.68),
      pt(0.42, -0.94),
      pt(-0.22, -0.92),
      pt(-0.76, -0.56),
      pt(-1.02, 0.02),
      pt(-0.82, 0.68),
    ];
  } else {
    headPts = [
      pt(0.0, 1.04),
      pt(0.68, 0.82),
      pt(0.92, 0.22),
      pt(0.82, -0.42),
      pt(0.44, -0.88),
      pt(0.0, -1.00),
      pt(-0.44, -0.88),
      pt(-0.82, -0.42),
      pt(-0.92, 0.22),
      pt(-0.68, 0.82),
    ];
  }
  const headPath = smoothClosedPath(headPts, 0.21);

  let hairEntries = [];
  let hairPtsAll = [];

  if (isWag) {
    if (isProfile) {
      const capPts = [
        pt(0.66, 0.88),
        pt(0.32, 0.56),
        pt(-0.18, 0.16),
        pt(-0.46, -0.38),
        pt(-0.68, -0.78),
        pt(-1.08, -0.26),
        pt(-1.14, 0.34),
        pt(-0.82, 0.92),
        pt(-0.08, 1.16),
      ];
      const bunCenter = pt(-1.26, 0.56);
      const bunPts = [];
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        bunPts.push(add2(bunCenter, add2(mul2(F, Math.cos(a) * 0.44 * r), mul2(U, Math.sin(a) * 0.42 * r))));
      }
      hairEntries = [
        { d: smoothClosedPath(capPts, 0.2), bounds: pointsBounds(capPts, 2), pts: capPts },
        { d: smoothClosedPath(bunPts, 0.22), bounds: pointsBounds(bunPts, 2), pts: bunPts },
      ];
      hairPtsAll = [...capPts, ...bunPts];
    } else if (isBackView) {
      const backCap = [
        pt(0.0, 1.12),
        pt(0.76, 0.88),
        pt(1.00, 0.24),
        pt(0.88, -0.44),
        pt(0.42, -0.82),
        pt(0.0, -0.88),
        pt(-0.42, -0.82),
        pt(-0.88, -0.44),
        pt(-1.00, 0.24),
        pt(-0.76, 0.88),
      ];
      const bunCenter = pt(0.0, 0.42);
      const bunPts = [];
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        bunPts.push(add2(bunCenter, add2(mul2(F, Math.cos(a) * 0.46 * r), mul2(U, Math.sin(a) * 0.46 * r))));
      }
      hairEntries = [
        { d: smoothClosedPath(backCap, 0.2), bounds: pointsBounds(backCap, 2), pts: backCap },
        { d: smoothClosedPath(bunPts, 0.22), bounds: pointsBounds(bunPts, 2), pts: bunPts },
      ];
      hairPtsAll = [...backCap, ...bunPts];
    } else {
      const frontCap = [
        pt(0.0, 1.16),
        pt(0.76, 0.92),
        pt(1.00, 0.26),
        pt(0.86, -0.18),
        pt(0.74, 0.34),
        pt(0.36, 0.64),
        pt(0.0, 0.72),
        pt(-0.36, 0.64),
        pt(-0.74, 0.34),
        pt(-0.86, -0.18),
        pt(-1.00, 0.26),
        pt(-0.76, 0.92),
      ];
      const peekCenter = pt(0.0, 1.24);
      const peekPts = [];
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        peekPts.push(add2(peekCenter, add2(mul2(F, Math.cos(a) * 0.40 * r), mul2(U, Math.sin(a) * 0.30 * r))));
      }
      hairEntries = [
        { d: smoothClosedPath(frontCap, 0.2), bounds: pointsBounds(frontCap, 2), pts: frontCap },
        { d: smoothClosedPath(peekPts, 0.22), bounds: pointsBounds(peekPts, 2), pts: peekPts },
      ];
      hairPtsAll = [...frontCap, ...peekPts];
    }
  } else {
    if (isProfile) {
      const magCap = [
        pt(0.88, 0.72),
        pt(0.72, 0.56),
        pt(0.34, 0.44),
        pt(0.16, 0.16),
        pt(-0.16, 0.14),
        pt(-0.56, -0.34),
        pt(-0.76, -0.68),
        pt(-1.08, -0.16),
        pt(-1.06, 0.52),
        pt(-0.52, 1.06),
        pt(0.28, 1.14),
      ];
      hairEntries = [{ d: smoothClosedPath(magCap, 0.18), bounds: pointsBounds(magCap, 2), pts: magCap }];
      hairPtsAll = magCap;
    } else if (isBackView) {
      const magBack = [
        pt(0.0, 1.12),
        pt(0.76, 0.88),
        pt(0.98, 0.26),
        pt(0.82, -0.34),
        pt(0.46, -0.68),
        pt(0.0, -0.74),
        pt(-0.46, -0.68),
        pt(-0.82, -0.34),
        pt(-0.98, 0.26),
        pt(-0.76, 0.88),
      ];
      hairEntries = [{ d: smoothClosedPath(magBack, 0.19), bounds: pointsBounds(magBack, 2), pts: magBack }];
      hairPtsAll = magBack;
    } else {
      const magFront = [
        pt(0.0, 1.15),
        pt(0.78, 0.90),
        pt(0.98, 0.32),
        pt(0.88, 0.04),
        pt(0.72, 0.44),
        pt(0.32, 0.62),
        pt(0.0, 0.68),
        pt(-0.32, 0.62),
        pt(-0.72, 0.44),
        pt(-0.88, 0.04),
        pt(-0.98, 0.32),
        pt(-0.78, 0.90),
      ];
      hairEntries = [{ d: smoothClosedPath(magFront, 0.18), bounds: pointsBounds(magFront, 2), pts: magFront }];
      hairPtsAll = magFront;
    }
  }

  // Ear arc + inner tick lines (zero facial features)
  const earOuterPaths = [];
  const earInnerPaths = [];
  let earBehindHair = false;
  if (isProfile) {
    const ec = pt(-0.10, -0.04);
    const eoTop = add2(ec, add2(mul2(F, 0.04 * r), mul2(U, 0.22 * r)));
    const eoMid = add2(ec, add2(mul2(F, -0.18 * r), mul2(U, 0.00 * r)));
    const eoBot = add2(ec, add2(mul2(F, 0.06 * r), mul2(U, -0.22 * r)));
    earOuterPaths.push(`M${fmt(eoTop.x)},${fmt(eoTop.y)} Q${fmt(eoMid.x)},${fmt(eoMid.y)} ${fmt(eoBot.x)},${fmt(eoBot.y)}`);
    const eiTop = add2(ec, add2(mul2(F, -0.02 * r), mul2(U, 0.10 * r)));
    const eiMid = add2(ec, add2(mul2(F, -0.10 * r), mul2(U, 0.00 * r)));
    const eiBot = add2(ec, add2(mul2(F, 0.02 * r), mul2(U, -0.09 * r)));
    earInnerPaths.push(`M${fmt(eiTop.x)},${fmt(eiTop.y)} Q${fmt(eiMid.x)},${fmt(eiMid.y)} ${fmt(eiBot.x)},${fmt(eiBot.y)}`);
  } else if (isBackView) {
    for (const sgn of [-1, 1]) {
      const ec = pt(sgn * 0.92, -0.04);
      const eoTop = add2(ec, add2(mul2(F, -sgn * 0.04 * r), mul2(U, 0.20 * r)));
      const eoMid = add2(ec, add2(mul2(F, sgn * 0.16 * r), mul2(U, 0.00 * r)));
      const eoBot = add2(ec, add2(mul2(F, -sgn * 0.04 * r), mul2(U, -0.18 * r)));
      earOuterPaths.push(`M${fmt(eoTop.x)},${fmt(eoTop.y)} Q${fmt(eoMid.x)},${fmt(eoMid.y)} ${fmt(eoBot.x)},${fmt(eoBot.y)}`);
    }
    earBehindHair = true;
  } else {
    for (const sgn of [-1, 1]) {
      const ec = pt(sgn * 0.94, -0.04);
      const eoTop = add2(ec, add2(mul2(F, -sgn * 0.04 * r), mul2(U, 0.22 * r)));
      const eoMid = add2(ec, add2(mul2(F, sgn * 0.18 * r), mul2(U, 0.00 * r)));
      const eoBot = add2(ec, add2(mul2(F, -sgn * 0.04 * r), mul2(U, -0.20 * r)));
      earOuterPaths.push(`M${fmt(eoTop.x)},${fmt(eoTop.y)} Q${fmt(eoMid.x)},${fmt(eoMid.y)} ${fmt(eoBot.x)},${fmt(eoBot.y)}`);
      const eiA = add2(ec, add2(mul2(F, sgn * 0.02 * r), mul2(U, 0.08 * r)));
      const eiB = add2(ec, add2(mul2(F, sgn * 0.06 * r), mul2(U, -0.06 * r)));
      earInnerPaths.push(`M${fmt(eiA.x)},${fmt(eiA.y)} L${fmt(eiB.x)},${fmt(eiB.y)}`);
    }
  }

  const allPts = [...neckRes.pts, ...headPts, ...hairPtsAll];
  const pathEntries = [
    { d: neckRes.d, bounds: pointsBounds(neckRes.pts, 2), pts: neckRes.pts },
    { d: headPath, bounds: pointsBounds(headPts, 2), pts: headPts },
    ...hairEntries,
  ];
  return {
    neckPath: neckRes.d,
    headPath,
    hairPaths: hairEntries.map((e) => e.d),
    earOuterPaths,
    earInnerPaths,
    earBehindHair,
    pathEntries,
    pts: allPts,
    bounds: pointsBounds(allPts, 2),
    z: pHead.z,
    worldZ: skel.headCenter[2],
  };
}

/** Resolve subtle progressive phase emphasis opacity multiplier from style.config.json. */
function resolvePhaseOpacity(phase, phaseCount, style) {
  const pp = style.phaseProgression;
  if (!pp || pp.enabled === false) return 1.0;
  if (phaseCount <= 1) return Number((pp.static ?? 1.0).toFixed(3));
  if (typeof phase?.emphasis === 'number') {
    return Number(clamp(phase.emphasis, 0.4, 1.0).toFixed(3));
  }
  const key = String(phase?.emphasis ?? phase?.role ?? 'core').toLowerCase();
  let val;
  if (key === 'entry' || key === 'approach' || key === 'start') {
    val = pp.entry ?? 0.86;
  } else if (key === 'setup' || key === 'takeoff' || key === 'swing' || key === 'block' || key === 'flank') {
    val = pp.setup ?? 0.92;
  } else if (key === 'exit' || key === 'recatch' || key === 'landing' || key === 'finish') {
    val = pp.exit ?? 0.90;
  } else if (key === 'static' || key === 'hold') {
    val = pp.static ?? 1.0;
  } else {
    val = pp.core ?? 1.0;
  }
  return Number(clamp(val, 0.4, 1.0).toFixed(3));
}

function buildJointTickPath(pPrev, pJoint, pNext, length = 3.0) {
  const d1 = norm2(sub2(pJoint, pPrev), { x: 0, y: 1 });
  const d2 = norm2(sub2(pNext, pJoint), d1);
  const avg = norm2(add2(d1, d2), d1);
  const n = perp2(avg);
  const half = length * 0.5;
  const a = add2(pJoint, mul2(n, half));
  const b = add2(pJoint, mul2(n, -half));
  return `M${fmt(a.x)},${fmt(a.y)} L${fmt(b.x)},${fmt(b.y)}`;
}

/**
 * Render a single gymnast phase in Style A3 (v2.2) or Multi-Color Precision Blueprint with exact depth sorting,
 * zero-double-blending rims, legsTogether seamless joins, 3D apparatus occlusion,
 * adaptive straight-limb pruning, and shared <defs>/<use>/<style> mask deduplication.
 */
function renderPhase(skel, phaseSpec, phaseIdx, phaseCount, camera, style, pool, whiteRectId, apparatusOccluders = []) {
  const props = skel.props;
  const isMultiColor = style.maskCompatible === false && Boolean(style.colors);
  const c = style.colors ?? {};
  const cues = style.cues ?? {};
  const ink = shortInk(isMultiColor ? (c.ink ?? style.inkColor) : style.inkColor);
  const op = style.opacity;
  const st = style.strokes;
  const gapPx = st.overlapMaskGap ?? 1.7;
  const tickLen = cues.jointTickLength ?? 3.0;

  const torso = buildTorsoShape(skel, props, camera);
  const head = buildHeadAndHair(skel, props, camera);
  const lArm = buildArmShape(skel.lArm, props, camera);
  const rArm = buildArmShape(skel.rArm, props, camera);
  const lLeg = buildLegShape(skel.lLeg, props, camera);
  const rLeg = buildLegShape(skel.rLeg, props, camera);

  const dTorso = style.depth?.farTorsoDelta ?? 0.014;
  const dPartner = style.depth?.farPartnerDelta ?? 0.028;

  const isFar = (z, partnerZ) => (z < torso.z - dTorso) || (z < partnerZ - dPartner);
  const lArmFar = isFar(lArm.z, rArm.z);
  const rArmFar = isFar(rArm.z, lArm.z);
  const lLegFar = isFar(lLeg.z, rLeg.z);
  const rLegFar = isFar(rLeg.z, lLeg.z);

  const nearRimW = st.nearSkinRimWidth ?? 1.65;
  const nearRimOp = st.nearSkinRimOpacity ?? 0.98;
  const farRimW = st.farSkinRimWidth ?? 0;
  const farRimOp = st.farSkinRimOpacity ?? 0;
  const garmentRimW = st.garmentRimWidth ?? 0;
  const farShortsRimW = st.farShortsRimWidth ?? 0;
  const farShortsRimOp = st.farShortsRimOpacity ?? 0;

  const items = [];
  const garmentOpaque = (op.garment ?? 1) >= 0.999;
  const hairOpaque = (op.hair ?? 1) >= 0.999;

  const nearSkinColorR = isMultiColor ? { fillColor: c.skinNearR ?? c.skinNear, strokeColor: c.ink, fillOpacity: op.skinNear ?? 1, strokeOpacity: nearRimOp } : null;
  const farSkinColorR = isMultiColor ? { fillColor: c.skinFarR ?? c.skinFar, strokeColor: c.farOutlineR ?? c.farOutline ?? c.ink, fillOpacity: op.skinFar ?? 1, strokeOpacity: farRimOp } : null;
  const nearSkinColorL = isMultiColor ? { fillColor: c.skinNearL ?? c.skinNear, strokeColor: c.ink, fillOpacity: op.skinNear ?? 1, strokeOpacity: nearRimOp } : null;
  const farSkinColorL = isMultiColor ? { fillColor: c.skinFarL ?? c.skinFar, strokeColor: c.farOutlineL ?? c.farOutline ?? c.ink, fillOpacity: op.skinFar ?? 1, strokeOpacity: farRimOp } : null;
  const nearShortsColor = isMultiColor
    ? { fillColor: torso.isBackFacing ? (c.garmentBack ?? c.garment) : c.garment, strokeColor: c.ink, fillOpacity: op.garment ?? 1, strokeOpacity: 1 }
    : null;
  const farShortsColor = isMultiColor
    ? { fillColor: torso.isBackFacing ? (c.garmentBackFar ?? c.garmentFar ?? c.garment) : (c.garmentFar ?? c.garment), strokeColor: c.farOutline ?? c.ink, fillOpacity: op.shortsFar ?? 1, strokeOpacity: farShortsRimOp }
    : null;
  const nearShortsCls = isMultiColor && torso.isBackFacing ? 'gmb' : 'gm';
  const farShortsCls = isMultiColor && torso.isBackFacing ? 'shfb' : 'shf';

  const pushLeg = (id, legShape, far) => {
    const isRight = id.startsWith('r');
    const nearColor = isRight ? nearSkinColorR : nearSkinColorL;
    const farColor = isRight ? farSkinColorR : farSkinColorL;
    const nearCls = isMultiColor ? (isRight ? 'nsr' : 'nsl') : 'ns';
    const farCls = isMultiColor ? (isRight ? 'fsr' : 'fsl') : 'fs';
    // When near shorts are 100% opaque, painting them over legSkin gives exact alpha 1.0 (zero mask needed!)
    const needsShortsMask = Boolean(legShape.shorts && (far || !garmentOpaque));
    const kneeTick = (isMultiColor && !far && tickLen > 0)
      ? buildJointTickPath(legShape.pHip, legShape.pKnee, legShape.pAnk, tickLen)
      : '';
    items.push({
      id,
      kind: 'legSkin',
      far,
      opaque: isMultiColor || (!far && (op.skinNear ?? 0) >= 0.999),
      z: legShape.z,
      worldZ: legShape.worldZ,
      pathEntries: [{ d: legShape.d, bounds: legShape.bounds, pts: legShape.pts }],
      bounds: legShape.bounds,
      zeroMasks: needsShortsMask && !isMultiColor ? [legShape.shorts.d] : [],
      draw: (maskAttr) => {
        const base = far
          ? drawContouredPath(pool, legShape.d, op.skinFar, farRimW, farRimOp, ink, maskAttr, farCls, farColor)
          : drawContouredPath(pool, legShape.d, op.skinNear, nearRimW, nearRimOp, ink, maskAttr, nearCls, nearColor);
        if (!kneeTick) return base;
        pool.useClass('jtk');
        return maskAttr ? `<g${maskAttr}>${base.replace(maskAttr, '')}${pool.shape(kneeTick, ' class="jtk"')}</g>` : `${base}${pool.shape(kneeTick, ' class="jtk"')}`;
      },
    });
    if (legShape.shorts) {
      items.push({
        id: `${id}_shorts`,
        kind: 'shorts',
        far,
        opaque: isMultiColor ? (!far || (op.shortsFar ?? 1) >= 0.999) : (!far && garmentOpaque),
        z: Math.max(legShape.shorts.z, legShape.z) + 0.004,
        worldZ: legShape.shorts.worldZ,
        pathEntries: [{ d: legShape.shorts.d, bounds: legShape.shorts.bounds, pts: legShape.shorts.pts }],
        bounds: legShape.shorts.bounds,
        zeroMasks: [],
        draw: (maskAttr) => {
          const base = far
            ? drawContouredPath(pool, legShape.shorts.d, op.shortsFar, farShortsRimW, farShortsRimOp, ink, maskAttr, farShortsCls, farShortsColor)
            : drawContouredPath(pool, legShape.shorts.d, op.garment, garmentRimW, op.garment, ink, maskAttr, nearShortsCls, nearShortsColor);
          if (!isMultiColor || !legShape.shorts.hemTrimPath) return base;
          pool.useClass('chm');
          const hemMarkup = pool.shape(legShape.shorts.hemTrimPath, far ? ' class="chm" stroke-opacity="0.72"' : ' class="chm"');
          return maskAttr ? `<g${maskAttr}>${base.replace(maskAttr, '')}${hemMarkup}</g>` : `${base}${hemMarkup}`;
        },
      });
    }
  };

  const pushArm = (id, armShape, far) => {
    const isRight = id.startsWith('r');
    const nearColor = isRight ? nearSkinColorR : nearSkinColorL;
    const farColor = isRight ? farSkinColorR : farSkinColorL;
    const nearCls = isMultiColor ? (isRight ? 'nsr' : 'nsl') : 'ns';
    const farCls = isMultiColor ? (isRight ? 'fsr' : 'fsl') : 'fs';
    const elbowTick = (isMultiColor && !far && tickLen > 0)
      ? buildJointTickPath(armShape.pSh, armShape.pEl, armShape.pWr, tickLen)
      : '';
    items.push({
      id,
      kind: 'armSkin',
      far,
      opaque: isMultiColor || (!far && (op.skinNear ?? 0) >= 0.999),
      z: armShape.z,
      worldZ: armShape.worldZ,
      pathEntries: [{ d: armShape.d, bounds: armShape.bounds, pts: armShape.pts }],
      bounds: armShape.bounds,
      zeroMasks: [],
      draw: (maskAttr) => {
        const base = far
          ? drawContouredPath(pool, armShape.d, op.skinFar, farRimW, farRimOp, ink, maskAttr, farCls, farColor)
          : drawContouredPath(pool, armShape.d, op.skinNear, nearRimW, nearRimOp, ink, maskAttr, nearCls, nearColor);
        if (!elbowTick) return base;
        pool.useClass('jtk');
        return maskAttr ? `<g${maskAttr}>${base.replace(maskAttr, '')}${pool.shape(elbowTick, ' class="jtk"')}</g>` : `${base}${pool.shape(elbowTick, ' class="jtk"')}`;
      },
    });
  };

  items.push({
    id: 'torso',
    kind: 'torso',
    far: false,
    opaque: garmentOpaque,
    z: torso.z,
    worldZ: torso.worldZ,
    pathEntries: [{ d: torso.d, bounds: torso.bounds, pts: torso.pts }],
    bounds: torso.bounds,
    zeroMasks: isMultiColor && torso.isBackFacing ? [] : [torso.scoopMaskPath],
    draw: (maskAttr) => {
      if (!isMultiColor) {
        return drawContouredPath(pool, torso.d, op.garment, garmentRimW, op.garment, ink, maskAttr, 'gm');
      }
      const frontFill = torso.isPureBack ? (c.garmentBack ?? c.garment) : c.garment;
      const frontFillCls = torso.isPureBack ? 'gmbp' : 'gmf';
      pool.useClass(frontFillCls, `fill:${frontFill};stroke:none`);
      const parts = [pool.shape(torso.d, ` class="${frontFillCls}"`)];
      if (!torso.isPureFront && !torso.isPureBack && torso.backPanelPath) {
        const clipId = pool.addClipPath(torso.d);
        pool.useClass('gmbp', `fill:${c.garmentBack ?? c.garment};stroke:none`);
        parts.push(`<g clip-path="url(#${clipId})">${pool.shape(torso.backPanelPath, ' class="gmbp"')}</g>`);
        if (torso.lateralSeamPath) {
          pool.useClass('spl');
          parts.push(`<g clip-path="url(#${clipId})">${pool.shape(torso.lateralSeamPath, ' class="spl"')}</g>`);
        }
      }
      if (torso.chevronPath) {
        pool.useClass('cvn');
        parts.push(pool.shape(torso.chevronPath, ' class="cvn"'));
      }
      if (torso.spineSeamPath) {
        pool.useClass('spn');
        parts.push(pool.shape(torso.spineSeamPath, ' class="spn"'));
      }
      if (torso.scapulaTickPath) {
        pool.useClass('scp');
        parts.push(pool.shape(torso.scapulaTickPath, ' class="scp"'));
      }
      if (torso.wagLegTrimPath) {
        pool.useClass('chm');
        parts.push(pool.shape(torso.wagLegTrimPath, ' class="chm"'));
      }
      if (garmentRimW > 0.05) {
        pool.useClass('gmr', `fill:none;stroke:${c.ink ?? ink};stroke-width:${fmt(garmentRimW)}`);
        parts.push(pool.shape(torso.d, ' class="gmr"'));
      }
      const torsoGroup = `<g${maskAttr}>${parts.join('')}</g>`;
      const collarMarkup = (!torso.isBackFacing && torso.collarTrimPath)
        ? (pool.useClass('ccl'), pool.shape(torso.collarTrimPath, ' class="ccl"'))
        : '';
      const backNeckMarkup = torso.backNecklinePath
        ? (pool.useClass('bcl'), pool.shape(torso.backNecklinePath, ' class="bcl"'))
        : '';
      return `${torsoGroup}${collarMarkup}${backNeckMarkup}`;
    },
  });

  items.push({
    id: 'head',
    kind: 'head',
    far: false,
    opaque: isMultiColor,
    z: head.z + 0.002,
    worldZ: head.worldZ,
    pathEntries: head.pathEntries,
    bounds: head.bounds,
    zeroMasks: [],
    draw: (maskAttr) => {
      if (isMultiColor) {
        const skinFill = c.skinNear ?? '#F5F2EB';
        const outlineInk = c.ink ?? '#1C2229';
        pool.useClass('hr', `fill:none;stroke:${outlineInk};stroke-width:${fmt(nearRimW)};stroke-linejoin:round;stroke-linecap:round`);
        pool.useClass('hf', `fill:${outlineInk}`);
        pool.useClass('hsk', `fill:${skinFill}`);
        const hairMarkup = head.hairPaths.map((d) => pool.shape(d, ' class="hf"')).join('');
        let earMarkup = '';
        if (head.earOuterPaths?.length || head.earInnerPaths?.length) {
          if (head.earOuterPaths?.length) pool.useClass('ero');
          if (head.earInnerPaths?.length) pool.useClass('eri');
          const outer = (head.earOuterPaths ?? []).map((d) => pool.shape(d, ' class="ero"')).join('');
          const inner = (head.earInnerPaths ?? []).map((d) => pool.shape(d, ' class="eri"')).join('');
          earMarkup = `${outer}${inner}`;
        }
        return [
          `<g${maskAttr}>`,
          pool.shape(head.neckPath, ` class="hsk" stroke="${outlineInk}" stroke-width="${fmt(nearRimW)}"`),
          pool.shape(head.headPath, ' class="hsk"'),
          pool.shape(head.headPath, ' class="hr"'),
          head.earBehindHair ? `${earMarkup}${hairMarkup}` : `${hairMarkup}${earMarkup}`,
          `</g>`,
        ].join('');
      }

      // When hair is 100% opaque, painting hair over head skin gives exact alpha 1.0 (zero haircut <mask> needed!)
      let hairMaskAttr = '';
      if (!hairOpaque) {
        const hairCutId = pool.addMask(whiteRectId, pool.group(head.hairPaths, 'z'));
        hairMaskAttr = ` mask="url(#${hairCutId})"`;
      }

      // Zero-double-blending head+neck skin + crisp uniform rim (shares headPath via pool!)
      const outerOp = Math.max(op.skinNear, nearRimOp);
      const innerFillOp = clamp(op.skinNear / outerOp, 0, 1);
      const outerOpAttr = outerOp >= 0.999 ? '' : ` opacity="${opFmt(outerOp)}"`;
      const innerFillAttr = innerFillOp >= 0.999 ? '' : ` opacity="${opFmt(innerFillOp)}"`;

      let headRimMarkup = '';
      if (nearRimW > 0.05) {
        pool.useClass('hr', `fill:none;stroke:${ink};stroke-width:${fmt(nearRimW)}`);
        headRimMarkup = pool.shape(head.headPath, ' class="hr"');
      }

      const skinGroup = [
        `<g${hairMaskAttr}${outerOpAttr}>`,
        `<g${innerFillAttr}>`,
        pool.shape(head.neckPath, ''),
        pool.shape(head.headPath, ''),
        `</g>`,
        headRimMarkup,
        `</g>`,
      ].join('');

      const hairOpAttr = hairOpaque ? '' : ` opacity="${opFmt(op.hair)}"`;
      const hairGroup = hairOpAttr
        ? `<g${hairOpAttr}>${head.hairPaths.map((d) => pool.shape(d, '')).join('')}</g>`
        : head.hairPaths.map((d) => pool.shape(d, '')).join('');
      return `<g${maskAttr}>${skinGroup}${hairGroup}</g>`;
    },
  });

  pushLeg('lLeg', lLeg, lLegFar);
  pushLeg('rLeg', rLeg, rLegFar);
  pushArm('lArm', lArm, lArmFar);
  pushArm('rArm', rArm, rArmFar);

  const sortOrder = (it) => {
    let bias = 0;
    if (it.kind === 'torso') bias = 0.006;
    if (it.kind === 'shorts' && !it.far) bias = 0.008;
    if (it.kind === 'armSkin' && !it.far) bias = 0.012;
    if (it.kind === 'armSkin' && it.far) bias = -0.008;
    if (it.kind === 'legSkin' && it.far) bias = -0.008;
    if (it.kind === 'shorts' && it.far) bias = -0.004;
    return it.z + bias;
  };
  items.sort((a, b) => sortOrder(a) - sortOrder(b));

  const legsTogether = Boolean(phaseSpec?.legsTogether);
  const svgParts = [];
  const allPathEntries = [];
  const itemBounds = [];

  for (let i = 0; i < items.length; i += 1) {
    const cur = items[i];
    allPathEntries.push(...cur.pathEntries);
    itemBounds.push(cur.bounds);

    const zeroCuts = [...cur.zeroMasks];
    const gapCuts = [];
    const appCuts = [];

    // 1. Intra-phase foreground limb/torso overlap cutouts (pruned to overlapping individual paths!)
    for (let j = i + 1; j < items.length; j += 1) {
      const front = items[j];
      if (!boxesOverlap(cur.bounds, front.bounds, gapPx + 2)) continue;

      // A leg's own shorts always sit on top of its own thigh skin — never let the leg cut out its own shorts!
      if (cur.kind === 'shorts' && front.kind === 'legSkin' && cur.id === `${front.id}_shorts`) continue;

      const isSameGarmentJoin =
        (cur.kind === 'torso' && front.kind === 'shorts' && !front.far) ||
        (cur.kind === 'shorts' && front.kind === 'torso') ||
        (cur.kind === 'head' && front.kind === 'torso') ||
        (cur.kind === 'torso' && front.kind === 'head') ||
        (cur.kind === 'legSkin' && front.kind === 'shorts' && front.id.startsWith(cur.id));

      const isHipSocketJoin = (cur.kind === 'legSkin' && front.kind === 'torso');

      // When legsTogether is true, switch lLeg/rLeg overlap cutout from 1.7px split to 0px seamless join!
      const isClosedLegsJoin =
        legsTogether &&
        (cur.kind === 'legSkin' || cur.kind === 'shorts') &&
        (front.kind === 'legSkin' || front.kind === 'shorts');

      const isZeroCut = isSameGarmentJoin || isHipSocketJoin || isClosedLegsJoin;
      // Opaque foreground (alpha = 1.0) painted over a background item produces exact alpha 1.0 with zero double-blending,
      // so 0px zeroCuts can be elided completely! (Never skip gapCuts, which punch a visible 1.7px transparent seam.)
      if (isZeroCut && front.opaque) continue;

      const pad = isZeroCut ? 2.5 : (gapPx + 2.5);
      for (const entry of front.pathEntries) {
        if (!boxesOverlap(cur.bounds, entry.bounds, pad)) continue;
        // Exact polygon proximity pruning removes false-positive diagonal AABB overlaps from <mask>s!
        const touchesCur = cur.pathEntries.some(
          (ce) => boxesOverlap(ce.bounds, entry.bounds, pad) && polysWithinDist(ce.pts, entry.pts, pad),
        );
        if (!touchesCur) continue;
        if (isZeroCut) {
          zeroCuts.push(entry.d);
        } else {
          gapCuts.push(entry.d);
        }
      }
    }

    // 2. True 3D apparatus occlusion (e.g. PH front-support legs passing behind continuous horse strip, PB near rail)
    for (const occ of apparatusOccluders) {
      if (cur.worldZ < occ.zPlane - 0.02 && boxesOverlap(cur.bounds, occ.bounds, 2)) {
        const occPaths = occ.paths ?? (occ.d ? [occ.d] : []);
        appCuts.push(...occPaths);
      }
    }

    let maskAttr = '';
    if (zeroCuts.length > 0 || gapCuts.length > 0 || appCuts.length > 0) {
      const cutsMarkup = [
        pool.group(zeroCuts, 'z'),
        pool.group(appCuts, 'a'),
        pool.group(gapCuts, 'g'),
      ].join('');
      const mid = pool.addMask(whiteRectId, cutsMarkup);
      maskAttr = ` mask="url(#${mid})"`;
    }

    svgParts.push(cur.draw(maskAttr));
  }

  const phaseBounds = emptyBounds();
  for (const it of items) mergeBounds(phaseBounds, it.bounds);

  const phaseOpacity = resolvePhaseOpacity(phaseSpec, phaseCount, style);
  const phaseRole = String(phaseSpec?.emphasis ?? phaseSpec?.role ?? 'core');

  return {
    phaseIdx,
    svgInner: svgParts.join(''),
    pathEntries: allPathEntries,
    itemBounds,
    bounds: phaseBounds,
    torsoBounds: torso.bounds,
    headBounds: head.bounds,
    phaseOpacity,
    phaseRole,
    zOrder: phaseSpec?.zOrder ?? phaseIdx,
  };
}

/**
 * Render one complete track (apparatus + phases with pruned inter-phase <mask> cutouts + auto-placed arrows).
 */
function renderSingleTrack(trackSpec, styleConfig, pool, trackIdx = 0) {
  const camera = {
    yaw: trackSpec.camera?.yaw ?? 0,
    pitch: trackSpec.camera?.pitch ?? 0,
    scale: trackSpec.camera?.scale ?? (styleConfig.layout?.defaultScale ?? 90),
  };

  const rigSpec = trackSpec.rig ?? (typeof trackSpec.apparatus === 'object' ? trackSpec.apparatus : { type: trackSpec.apparatus });
  const apparatus = buildApparatus(rigSpec, camera, styleConfig);
  const apparatusOccluders = apparatus.occluders ?? [];

  const phaseList = trackSpec.phases ?? [];
  const skeletons = phaseList.map((phase) =>
    solveSkeleton(phase, {
      discipline: trackSpec.discipline ?? 'MAG',
      styleConfig,
      anchors: apparatus.anchors,
    }),
  );

  const whiteRectId = trackIdx === 0 ? 'w' : `w${trackIdx}`;
  const renderedPhases = skeletons.map((skel, idx) =>
    renderPhase(skel, phaseList[idx], idx, skeletons.length, camera, styleConfig, pool, whiteRectId, apparatusOccluders),
  );

  // Inter-phase <mask> cutouts pruned strictly by individual path-to-item 2D bounding-box overlaps!
  const ordered = [...renderedPhases].sort((a, b) => a.zOrder - b.zOrder || a.phaseIdx - b.phaseIdx);
  const interGapPx = styleConfig.strokes?.interPhaseMaskGap ?? styleConfig.strokes?.overlapMaskGap ?? 1.7;
  const interPad = interGapPx + 3;
  const interCls = pool.interStroke === pool.gapStroke ? 'g' : 'i';

  const phaseSvgs = [];
  for (let i = 0; i < ordered.length; i += 1) {
    const cur = ordered[i];
    const frontCuts = [];
    for (let j = i + 1; j < ordered.length; j += 1) {
      const front = ordered[j];
      if (!boxesOverlap(cur.bounds, front.bounds, interPad)) continue;
      for (const entry of front.pathEntries) {
        if (!boxesOverlap(cur.bounds, entry.bounds, interPad)) continue;
        const hitsAny = cur.pathEntries.some(
          (ce) => boxesOverlap(ce.bounds, entry.bounds, interPad) && polysWithinDist(ce.pts, entry.pts, interPad),
        );
        if (hitsAny) frontCuts.push(entry.d);
      }
    }

    let interMaskAttr = '';
    if (frontCuts.length > 0) {
      const imid = pool.addMask(whiteRectId, pool.group(frontCuts, interCls));
      interMaskAttr = ` mask="url(#${imid})"`;
    }

    const opAttr = cur.phaseOpacity < 0.999 ? ` opacity="${cur.phaseOpacity}"` : '';
    const inner = `<g data-phase="${cur.phaseIdx}"${opAttr}>${cur.svgInner}</g>`;
    phaseSvgs.push(interMaskAttr ? `<g${interMaskAttr}>${inner}</g>` : inner);
  }

  // Gather body + apparatus content bounds BEFORE arrows so twistArrow auto-placement avoids stretching viewBox
  const contentBounds = emptyBounds();
  mergeBounds(contentBounds, apparatus.bounds);
  const phaseBounds = [];
  for (const rp of renderedPhases) {
    mergeBounds(contentBounds, rp.bounds);
    phaseBounds.push({ full: rp.bounds, torso: rp.torsoBounds, head: rp.headBounds });
  }

  const arrows = renderArrows(
    trackSpec.arrows ?? [],
    skeletons,
    apparatus.anchors,
    camera,
    styleConfig,
    { contentBounds, phaseBounds, apparatusBounds: apparatus.bounds },
  );

  const totalBounds = emptyBounds();
  mergeBounds(totalBounds, contentBounds);
  mergeBounds(totalBounds, arrows.bounds);

  if (!Number.isFinite(totalBounds.minX)) {
    totalBounds.minX = -100; totalBounds.minY = -100; totalBounds.maxX = 100; totalBounds.maxY = 100;
  }

  const wr = maskRectFromBounds(contentBounds, 28);
  const whiteRectDef = `<rect id="${whiteRectId}" x="${wr.x}" y="${wr.y}" width="${wr.w}" height="${wr.h}"/>`;

  return {
    rowId: trackSpec.id ?? 'main',
    whiteRectDef,
    backAppSvg: apparatus.backSvg,
    frontAppSvg: apparatus.frontSvg,
    backArrowSvg: arrows.backSvg,
    frontArrowSvg: arrows.frontSvg,
    gymnastsSvg: phaseSvgs.join(''),
    bounds: totalBounds,
    skeletons,
    anchors: apparatus.anchors,
    phaseBounds,
    apparatus,
  };
}

function shiftBounds(b, dx, dy) {
  return { minX: b.minX + dx, minY: b.minY + dy, maxX: b.maxX + dx, maxY: b.maxY + dy };
}

function buildContinuationConnectorsSvg(positioned, styleConfig) {
  if (positioned.length < 2) return '';
  const arrowColor = shortInk(styleConfig.colors?.arrow ?? styleConfig.inkColor);
  const arrowOp = Number((styleConfig.opacity?.arrow ?? 0.72).toFixed(2));
  const arrowW = Number((styleConfig.strokes?.arrowWidth ?? 1.65).toFixed(2));
  const arrowDash = styleConfig.strokes?.arrowDash ?? '4.2 3';
  const f = (n) => Number(n.toFixed(1));
  const parts = [];

  for (let r = 0; r < positioned.length - 1; r += 1) {
    const p0 = positioned[r];
    const p1 = positioned[r + 1];
    const yMid = (p0.bounds.maxY + p1.bounds.minY) * 0.5;
    const lastPb = p0.row.phaseBounds?.[p0.row.phaseBounds.length - 1]?.full;
    const firstPb = p1.row.phaseBounds?.[0]?.full;
    const rawY0 = lastPb ? ((lastPb.minY + lastPb.maxY) * 0.5 + p0.dy) : ((p0.bounds.minY + p0.bounds.maxY) * 0.5);
    const rawY1 = firstPb ? ((firstPb.minY + firstPb.maxY) * 0.5 + p1.dy) : ((p1.bounds.minY + p1.bounds.maxY) * 0.5);
    const y0 = Math.min(rawY0, yMid - 8);
    const y1 = Math.max(rawY1, yMid + 8);

    const xStart = p0.bounds.maxX + 4;
    const xOut = p0.bounds.maxX + 14;
    const xIn = p1.bounds.minX - 14;
    const xEnd = p1.bounds.minX - 3;
    const rTop = Math.min(8, Math.max(2, (yMid - y0) * 0.45));
    const rBot = Math.min(8, Math.max(2, (y1 - yMid) * 0.45));

    const d = [
      `M${f(xStart)},${f(y0)}`,
      `L${f(xOut - rTop)},${f(y0)}`,
      `Q${f(xOut)},${f(y0)} ${f(xOut)},${f(y0 + rTop)}`,
      `L${f(xOut)},${f(yMid - rTop)}`,
      `Q${f(xOut)},${f(yMid)} ${f(xOut - rTop)},${f(yMid)}`,
      `L${f(xIn + rBot)},${f(yMid)}`,
      `Q${f(xIn)},${f(yMid)} ${f(xIn)},${f(yMid + rBot)}`,
      `L${f(xIn)},${f(y1 - rBot)}`,
      `Q${f(xIn)},${f(y1)} ${f(xIn + rBot)},${f(y1)}`,
      `L${f(xEnd)},${f(y1)}`,
    ].join(' ');

    const headSize = 6.2;
    const spread = headSize * 0.56;
    const headD = `M${f(xEnd - headSize)},${f(y1 - spread)} L${f(xEnd)},${f(y1)} L${f(xEnd - headSize)},${f(y1 + spread)}`;

    parts.push(
      `<circle cx="${f(xStart)}" cy="${f(y0)}" r="2.2" fill="${arrowColor}" fill-opacity="${arrowOp}"/>`,
      `<path d="${d}" fill="none" stroke="${arrowColor}" stroke-width="${arrowW}" stroke-opacity="${arrowOp}" stroke-dasharray="${arrowDash}" stroke-linecap="round" stroke-linejoin="round"/>`,
      `<path d="${headD}" fill="none" stroke="${arrowColor}" stroke-width="${arrowW}" stroke-opacity="${arrowOp}" stroke-linecap="round" stroke-linejoin="round"/>`,
    );
  }

  return `<g data-layer="row-connectors">${parts.join('')}</g>`;
}

/**
 * Main entry point: render a resolved skill spec (single-row or multi-variation MultiRowComposer)
 * to a standalone, tight-framed, .kh-mono-mask-safe SVG string.
 */
export function renderSkillSvg(resolvedSpec, styleConfig) {
  const pad = resolvedSpec.layout?.paddingPx ?? styleConfig.layout?.paddingPx ?? 15;
  const minH = styleConfig.layout?.minViewHeight ?? 176;
  const ink = shortInk(styleConfig.inkColor);
  const pool = createSvgPool(styleConfig);

  if (Array.isArray(resolvedSpec.rows) && resolvedSpec.rows.length > 0) {
    const rowTracks = resolvedSpec.rows.map((rowSpec, rIdx) =>
      renderSingleTrack(rowSpec, styleConfig, pool, rIdx),
    );
    const isContinuation = resolvedSpec.layout?.rowFlow === 'continuation' && rowTracks.length > 1;

    const composed = composeRenderedRows(rowTracks, {
      rowGapPx: resolvedSpec.layout?.rowGapPx ?? (isContinuation ? 22 : 10),
      paddingPx: pad,
      minViewHeight: minH,
      align: isContinuation ? 'left' : 'center',
      sidePadPx: isContinuation ? 14 : 0,
    });

    const rawRowGroups = composed.positioned.map((p) => {
      const t = p.row;
      return [
        `<g data-row="${p.rowId}" transform="translate(${p.dx},${p.dy})">`,
        `<g data-layer="apparatus-back">${t.backAppSvg}</g>`,
        t.backArrowSvg ? `<g data-layer="arrows-back">${t.backArrowSvg}</g>` : '',
        `<g data-layer="gymnasts" fill="${ink}" stroke-linejoin="round" stroke-linecap="round">${t.gymnastsSvg}</g>`,
        t.frontAppSvg ? `<g data-layer="apparatus-front">${t.frontAppSvg}</g>` : '',
        t.frontArrowSvg ? `<g data-layer="arrows-front">${t.frontArrowSvg}</g>` : '',
        `</g>`,
      ].filter(Boolean).join('');
    });

    const connectorsSvg = isContinuation ? buildContinuationConnectorsSvg(composed.positioned, styleConfig) : '';
    const whiteRectDefs = rowTracks.map((t) => t.whiteRectDef);
    const { defsInner, resolved: resolvedRowGroups } = pool.finalize(whiteRectDefs, rawRowGroups);

    const vb = composed.viewBox;
    const progFlag = styleConfig.phaseProgression?.enabled === false ? 'flat' : 'on';
    const modeAttr = styleConfig.maskCompatible === false ? ' data-render-mode="multicolor"' : '';
    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.x} ${vb.y} ${vb.width} ${vb.height}" width="${vb.width}" height="${vb.height}" data-skill-id="${resolvedSpec.id ?? ''}" data-preset="${styleConfig.preset ?? 'A3'}" data-progression="${progFlag}"${modeAttr} data-rows="${resolvedSpec.rows.length}">`,
      defsInner ? `<defs>${defsInner}</defs>` : '',
      ...resolvedRowGroups,
      connectorsSvg,
      `</svg>`,
    ].filter(Boolean).join('\n');

    const allSkeletons = rowTracks.flatMap((t) => t.skeletons);
    const allPhaseBounds = composed.positioned.flatMap((p) =>
      p.row.phaseBounds.map((pb) => ({
        full: shiftBounds(pb.full, p.dx, p.dy),
        torso: shiftBounds(pb.torso, p.dx, p.dy),
        head: pb.head ? shiftBounds(pb.head, p.dx, p.dy) : null,
        rowIndex: p.rowIndex,
      })),
    );

    return {
      svg,
      skeletons: allSkeletons,
      anchors: rowTracks[0]?.anchors ?? {},
      phaseBounds: allPhaseBounds,
      viewBox: vb,
      apparatus: rowTracks[0]?.apparatus ?? null,
      rows: rowTracks,
    };
  }

  const track = renderSingleTrack(resolvedSpec, styleConfig, pool, 0);
  const totalBounds = track.bounds;

  const vbX = Math.floor(totalBounds.minX - pad);
  const vbY = Math.floor(totalBounds.minY - pad);
  const vbW = Math.ceil(totalBounds.maxX - totalBounds.minX + pad * 2);
  const rawH = Math.ceil(totalBounds.maxY - totalBounds.minY + pad * 2);
  const vbH = Math.max(minH, rawH);
  const extraY = vbH > rawH ? Math.floor((vbH - rawH) / 2) : 0;
  const finalVbY = vbY - extraY;

  const rawGymnasts = `<g data-layer="gymnasts" fill="${ink}" stroke-linejoin="round" stroke-linecap="round">${track.gymnastsSvg}</g>`;
  const { defsInner, resolved: [resolvedGymnasts] } = pool.finalize([track.whiteRectDef], [rawGymnasts]);

  const progFlag = styleConfig.phaseProgression?.enabled === false ? 'flat' : 'on';
  const modeAttr = styleConfig.maskCompatible === false ? ' data-render-mode="multicolor"' : '';
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${finalVbY} ${vbW} ${vbH}" width="${vbW}" height="${vbH}" data-skill-id="${resolvedSpec.id ?? ''}" data-preset="${styleConfig.preset ?? 'A3'}" data-progression="${progFlag}"${modeAttr}>`,
    defsInner ? `<defs>${defsInner}</defs>` : '',
    `<g data-layer="apparatus-back">${track.backAppSvg}</g>`,
    track.backArrowSvg ? `<g data-layer="arrows-back">${track.backArrowSvg}</g>` : '',
    resolvedGymnasts,
    track.frontAppSvg ? `<g data-layer="apparatus-front">${track.frontAppSvg}</g>` : '',
    track.frontArrowSvg ? `<g data-layer="arrows-front">${track.frontArrowSvg}</g>` : '',
    `</svg>`,
  ].filter(Boolean).join('\n');

  return {
    svg,
    skeletons: track.skeletons,
    anchors: track.anchors,
    phaseBounds: track.phaseBounds,
    viewBox: { x: vbX, y: finalVbY, width: vbW, height: vbH },
    apparatus: track.apparatus,
  };
}
