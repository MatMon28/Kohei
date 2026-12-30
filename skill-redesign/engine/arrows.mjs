/**
 * Kohei Skill Graphics Redesign — 3D-Anchored Semantic Motion & Twist Notation (v2.1)
 * Pure ESM (works in Node CLI and browser gallery).
 *
 * Supported arrow types:
 *   - flightArc:  Smooth dashed trajectory arc between Phase i -> Phase j (or multi-phase waypoints), auto-offset clear of bodies.
 *   - swingArc:   Circular swing arrow around an exact bar/ring/rail pivot anchor.
 *   - orbitArrow: True 3D perspective ellipse projected in the exact apparatus plane (PH circles/flairs/spindles).
 *   - twistArrow: Helical/elliptical rotation loop anchored directly around a twisting phase's 3D spine axis + CoP turn label,
 *                 with automated 8-quadrant clearance placement when `labelOffset` is "auto" or omitted.
 *   - holdBadge:  Subtle `2s` badge positioned cleanly beside strength/balance holds.
 */

import {
  DEG,
  add3,
  getJoint3D,
  lerp,
  projectPoint,
  resolveTarget3D,
  scale3,
} from './skeleton.mjs';

const fmt = (n) => Number(n.toFixed(1));
const opFmt = (n) => Number(Math.min(1, Math.max(0, n)).toFixed(2));

function emptyBounds() {
  return { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
}

function trackPt(bounds, x, y, pad = 2) {
  if (x - pad < bounds.minX) bounds.minX = x - pad;
  if (y - pad < bounds.minY) bounds.minY = y - pad;
  if (x + pad > bounds.maxX) bounds.maxX = x + pad;
  if (y + pad > bounds.maxY) bounds.maxY = y + pad;
}

/** Distance from 2D point (px, py) to segment (ax, ay)-(bx, by). */
function pointToSegmentDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Collect 2D projected bone capsules for every gymnast phase for exact twist-label clearance scoring. */
function buildSkeletonObstacles(skeletons, camera) {
  const segs = [];
  const scale = camera.scale ?? 90;
  const rTorso = 0.13 * scale;
  const rHead = 0.11 * scale;
  const rArm = 0.065 * scale;
  const rLeg = 0.08 * scale;

  const pushSeg = (a3, b3, r) => {
    const a = projectPoint(a3, camera);
    const b = projectPoint(b3, camera);
    segs.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, r });
  };

  for (const s of skeletons) {
    pushSeg(s.pelvis, s.thorax, rTorso);
    pushSeg(s.thorax, s.headCrown, rHead);
    pushSeg(s.lArm.shoulder, s.lArm.elbow, rArm);
    pushSeg(s.lArm.elbow, s.lArm.handTip, rArm);
    pushSeg(s.rArm.shoulder, s.rArm.elbow, rArm);
    pushSeg(s.rArm.elbow, s.rArm.handTip, rArm);
    pushSeg(s.lLeg.hip, s.lLeg.knee, rLeg);
    pushSeg(s.lLeg.knee, s.lLeg.toe, rLeg);
    pushSeg(s.rLeg.hip, s.rLeg.knee, rLeg);
    pushSeg(s.rLeg.knee, s.rLeg.toe, rLeg);
  }
  return segs;
}

/**
 * Evaluate 8 candidate quadrants (across 2 concentric clearance rings) around the twisting spine
 * and pick the highest-clearance empty position clear of limbs, torsos, apparatus, and flight arcs.
 */
function chooseAutoTwistLabelPos({
  c2,
  rxPx,
  ryPx,
  ribbonPts,
  estW,
  fontSize,
  boneSegs,
  arcPoints,
  anchorPts,
  contentBounds,
}) {
  // 8 compass quadrants in screen coordinates (screen -Y is UP)
  const dirs = [
    { name: 'E', dx: 1.0, dy: 0.0, bias: 1.8 },
    { name: 'NE', dx: 0.78, dy: -0.62, bias: 2.0 },
    { name: 'N', dx: 0.0, dy: -1.0, bias: 1.4 },
    { name: 'NW', dx: -0.78, dy: -0.62, bias: 1.6 },
    { name: 'W', dx: -1.0, dy: 0.0, bias: 1.2 },
    { name: 'SW', dx: -0.78, dy: 0.62, bias: 0.2 },
    { name: 'S', dx: 0.0, dy: 1.0, bias: 0.0 },
    { name: 'SE', dx: 0.78, dy: 0.62, bias: 0.6 },
  ];

  const baseDistX = rxPx + estW * 0.5 + 9;
  const baseDistY = Math.max(ryPx, 13) + fontSize * 0.58 + 9;
  const hw = estW * 0.46;
  const hh = fontSize * 0.46;

  let best = { lx: c2.x + baseDistX, ly: c2.y - baseDistY * 0.5, score: -Infinity };

  for (const ringMult of [1.0, 1.32]) {
    const ringPenalty = ringMult > 1.01 ? 4.0 : 0.0;
    for (const d of dirs) {
      const lx = c2.x + d.dx * baseDistX * ringMult;
      const ly = c2.y + d.dy * baseDistY * ringMult;

      // Sample center + 4 corners of the label bounding box
      const probes = [
        [lx, ly],
        [lx - hw, ly - hh],
        [lx + hw, ly - hh],
        [lx - hw, ly + hh],
        [lx + hw, ly + hh],
      ];

      let minClear = Infinity;
      for (const [px, py] of probes) {
        for (const seg of boneSegs) {
          const dist = pointToSegmentDist(px, py, seg.ax, seg.ay, seg.bx, seg.by) - seg.r;
          if (dist < minClear) minClear = dist;
        }
        for (const ap of arcPoints) {
          const dist = Math.hypot(px - ap.x, py - ap.y) - 7;
          if (dist < minClear) minClear = dist;
        }
        for (const rp of ribbonPts) {
          const dist = Math.hypot(px - rp.x, py - rp.y) - 5;
          if (dist < minClear) minClear = dist;
        }
        for (const an of anchorPts) {
          const dist = Math.hypot(px - an.x, py - an.y) - 14;
          if (dist < minClear) minClear = dist;
        }
      }

      // Saturate clearance reward past 26px so we prefer tight, readable labels over far-away corners
      const cappedClear = minClear < 0 ? minClear * 2.5 : Math.min(minClear, 26);

      // Gently discourage unnecessary viewBox expansion when an in-bounds spot is clear
      let overflow = 0;
      if (contentBounds && Number.isFinite(contentBounds.minX)) {
        if (lx - hw < contentBounds.minX) overflow += contentBounds.minX - (lx - hw);
        if (lx + hw > contentBounds.maxX) overflow += (lx + hw) - contentBounds.maxX;
        if (ly - hh < contentBounds.minY) overflow += contentBounds.minY - (ly - hh);
        if (ly + hh > contentBounds.maxY) overflow += (ly + hh) - contentBounds.maxY;
      }

      const score = cappedClear + d.bias - ringPenalty - overflow * 0.08;
      if (score > best.score) {
        best = { lx, ly, score };
      }
    }
  }

  return { lx: best.lx, ly: best.ly };
}

/** Open chevron arrowhead pointing along direction (dx, dy) with tip at (tx, ty). */
function chevronPath(tx, ty, dx, dy, size = 6.8) {
  const l = Math.hypot(dx, dy) || 1;
  const ux = dx / l;
  const uy = dy / l;
  const px = -uy;
  const py = ux;
  const back = size;
  const spread = size * 0.56;
  const p1x = tx - ux * back + px * spread;
  const p1y = ty - uy * back + py * spread;
  const p2x = tx - ux * back - px * spread;
  const p2y = ty - uy * back - py * spread;
  return `M${fmt(p1x)},${fmt(p1y)} L${fmt(tx)},${fmt(ty)} L${fmt(p2x)},${fmt(p2y)}`;
}

function getArrowPalette(style) {
  const c = style?.colors;
  const ink = style?.inkColor ?? '#000000';
  return {
    arrow: c?.arrow ?? ink,
    twistArrow: c?.twistArrow ?? c?.arrow ?? ink,
    badgeFill: c?.badgeFill ?? ink,
    badgeStroke: c?.badgeStroke ?? c?.arrow ?? ink,
    badgeText: c?.badgeText ?? ink,
    isMultiColor: Boolean(c && style?.maskCompatible === false),
  };
}

/** Render a flightArc connecting fromPhase -> toPhase (with optional clearance lift). */
function renderFlightArc(arrow, skeletons, anchors, camera, style, bounds, arcPoints) {
  const fromIdx = arrow.fromPhase ?? 0;
  const toIdx = arrow.toPhase ?? Math.min(fromIdx + 1, skeletons.length - 1);
  const sFrom = skeletons[fromIdx];
  const sTo = skeletons[toIdx];
  if (!sFrom || !sTo) return '';

  const p0w = arrow.fromPos
    ? resolveTarget3D(arrow.fromPos, anchors)
    : add3(getJoint3D(sFrom, arrow.fromJoint ?? 'com'), arrow.fromOffset ?? [0, 0, 0]);
  const p1w = arrow.toPos
    ? resolveTarget3D(arrow.toPos, anchors)
    : add3(getJoint3D(sTo, arrow.toJoint ?? 'com'), arrow.toOffset ?? [0, 0, 0]);

  const p0 = projectPoint(p0w, camera);
  const p1 = projectPoint(p1w, camera);

  // Trim start/end slightly away from body centers so arrow doesn't stab the torso
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const dist = Math.hypot(dx, dy) || 1;
  const trimStart = arrow.trimStart ?? Math.min(22, dist * 0.16);
  const trimEnd = arrow.trimEnd ?? Math.min(24, dist * 0.18);
  const ux = dx / dist;
  const uy = dy / dist;

  const sx = p0.x + ux * trimStart;
  const sy = p0.y + uy * trimStart;
  const ex = p1.x - ux * trimEnd;
  const ey = p1.y - uy * trimEnd;

  // Compute arch control point (auto-lift upward unless overridden by `lift` or `apex`)
  let cx;
  let cy;
  if (arrow.apex) {
    const ap = projectPoint(resolveTarget3D(arrow.apex, anchors), camera);
    cx = ap.x;
    cy = ap.y;
  } else {
    const liftPx = (arrow.lift ?? 0.52) * (camera.scale ?? 90);
    cx = (sx + ex) * 0.5 + (arrow.curveBiasX ?? 0) * (camera.scale ?? 90);
    cy = Math.min(sy, ey) - liftPx;
  }

  // Track curve sample points in bounds & arc obstacles
  for (let i = 0; i <= 12; i += 1) {
    const t = i / 12;
    const mt = 1 - t;
    const x = mt * mt * sx + 2 * mt * t * cx + t * t * ex;
    const y = mt * mt * sy + 2 * mt * t * cy + t * t * ey;
    trackPt(bounds, x, y, 5);
    arcPoints.push({ x, y });
  }

  const tanX = ex - cx;
  const tanY = ey - cy;

  const ink = getArrowPalette(style).arrow;
  const op = opFmt(arrow.opacity ?? style.opacity.arrow);
  const sw = fmt(arrow.strokeWidth ?? style.strokes.arrowWidth);
  const dash = arrow.dashed === false ? '' : ` stroke-dasharray="${arrow.dash ?? style.strokes.arrowDash}"`;

  return [
    `<path d="M${fmt(sx)},${fmt(sy)} Q${fmt(cx)},${fmt(cy)} ${fmt(ex)},${fmt(ey)}" fill="none" stroke="${ink}" stroke-opacity="${op}" stroke-width="${sw}"${dash} stroke-linecap="round"/>`,
    `<path d="${chevronPath(ex, ey, tanX, tanY, 6.8)}" fill="none" stroke="${ink}" stroke-opacity="${opFmt(op * 1.15)}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`,
  ].join('');
}

/** Render a circular swingArc centered on an exact apparatus pivot anchor. */
function renderSwingArc(arrow, _skeletons, anchors, camera, style, bounds, arcPoints) {
  const pivot3 = resolveTarget3D(arrow.pivot ?? arrow.anchor ?? 'highBar', anchors, arrow.station ?? null);
  const r = arrow.radius ?? 0.95;
  const startDeg = arrow.startDeg ?? arrow.startAngle ?? -150;
  const endDeg = arrow.endDeg ?? arrow.endAngle ?? -45;
  const steps = 22;

  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const deg = lerp(startDeg, endDeg, i / steps);
    const rad = deg * DEG;
    const p3 = [pivot3[0] + Math.cos(rad) * r, pivot3[1] + Math.sin(rad) * r, pivot3[2]];
    const p2 = projectPoint(p3, camera);
    pts.push(p2);
    trackPt(bounds, p2.x, p2.y, 5);
    if (i % 2 === 0) arcPoints.push({ x: p2.x, y: p2.y });
  }

  let d = `M${fmt(pts[0].x)},${fmt(pts[0].y)}`;
  for (let i = 1; i < pts.length; i += 1) {
    d += ` L${fmt(pts[i].x)},${fmt(pts[i].y)}`;
  }
  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 2];

  const ink = getArrowPalette(style).arrow;
  const op = opFmt(arrow.opacity ?? style.opacity.arrow);
  const sw = fmt(arrow.strokeWidth ?? style.strokes.arrowWidth);
  const dash = arrow.dashed ? ` stroke-dasharray="${style.strokes.arrowDash}"` : '';

  return [
    `<path d="${d}" fill="none" stroke="${ink}" stroke-opacity="${op}" stroke-width="${sw}"${dash} stroke-linecap="round"/>`,
    `<path d="${chevronPath(last.x, last.y, last.x - prev.x, last.y - prev.y, 6.8)}" fill="none" stroke="${ink}" stroke-opacity="${opFmt(op * 1.15)}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`,
  ].join('');
}

/**
 * Render a true 3D perspective orbitArrow (ellipse projected in exact PH / FX horizontal plane).
 * Splits back vs. front depth cleanly so the 3D loop reads unmistakably around the horse!
 */
function renderOrbitArrow(arrow, _skeletons, anchors, camera, style, bounds, arcPoints) {
  const center3 = resolveTarget3D(arrow.center ?? 'pommelMid', anchors, arrow.station ?? null);
  const offset = arrow.offset ?? [0, 0, 0];
  const c3 = add3(center3, offset);
  const rx = arrow.rx ?? 0.92;
  const rz = arrow.rz ?? 0.62;
  const tiltX = (arrow.tiltX ?? 0) * DEG;
  const tiltZ = (arrow.tiltZ ?? 0) * DEG;
  const startDeg = arrow.startDeg ?? 20;
  const endDeg = arrow.endDeg ?? 325;
  const steps = 40;

  const cProj = projectPoint(c3, camera);
  const samples = [];
  for (let i = 0; i <= steps; i += 1) {
    const rad = lerp(startDeg, endDeg, i / steps) * DEG;
    const lx = Math.cos(rad) * rx;
    const lz = Math.sin(rad) * rz;
    const ly = lx * Math.sin(tiltZ) + lz * Math.sin(tiltX);
    const p3 = [c3[0] + lx, c3[1] + ly, c3[2] + lz];
    const p2 = projectPoint(p3, camera);
    samples.push(p2);
    trackPt(bounds, p2.x, p2.y, 5);
    if (i % 4 === 0) arcPoints.push({ x: p2.x, y: p2.y });
  }

  const ink = getArrowPalette(style).arrow;
  const opBase = arrow.opacity ?? style.opacity.arrow;
  const sw = arrow.strokeWidth ?? (style.strokes.arrowWidth * 1.05);
  const dash = arrow.dashed === false ? '' : ` stroke-dasharray="${arrow.dash ?? style.strokes.arrowDash}"`;

  const segs = [];
  let cur = { front: samples[0].z >= cProj.z, pts: [samples[0]] };
  for (let i = 1; i < samples.length; i += 1) {
    const isFront = samples[i].z >= cProj.z;
    if (isFront !== cur.front) {
      cur.pts.push(samples[i]);
      segs.push(cur);
      cur = { front: isFront, pts: [samples[i]] };
    } else {
      cur.pts.push(samples[i]);
    }
  }
  segs.push(cur);

  const parts = [];
  for (const seg of segs) {
    if (seg.pts.length < 2) continue;
    let d = `M${fmt(seg.pts[0].x)},${fmt(seg.pts[0].y)}`;
    for (let i = 1; i < seg.pts.length; i += 1) {
      d += ` L${fmt(seg.pts[i].x)},${fmt(seg.pts[i].y)}`;
    }
    const op = seg.front ? Math.min(0.84, opBase * 1.2) : opBase * 0.68;
    parts.push(`<path d="${d}" fill="none" stroke="${ink}" stroke-opacity="${opFmt(op)}" stroke-width="${seg.front ? fmt(sw) : fmt(sw * 0.86)}"${dash} stroke-linecap="round"/>`);
  }

  const last = samples[samples.length - 1];
  const prev = samples[samples.length - 2];
  parts.push(`<path d="${chevronPath(last.x, last.y, last.x - prev.x, last.y - prev.y, 7.2)}" fill="none" stroke="${ink}" stroke-opacity="${opFmt(Math.min(0.92, opBase * 1.3))}" stroke-width="${fmt(sw * 1.05)}" stroke-linecap="round" stroke-linejoin="round"/>`);

  return parts.join('');
}

/**
 * Render a 3D spine-anchored twistArrow (clean curved elliptical wrap ribbon around the spine axis
 * + crisp CoP turn label). When `labelOffset` is "auto" or omitted, automatically places the label
 * in the highest-clearance empty quadrant around the twisting phase!
 */
function renderTwistArrow(arrow, skeletons, anchors, camera, style, bounds, ctx) {
  const skel = skeletons[arrow.phase ?? 0];
  if (!skel && !arrow.center) return '';

  const t = arrow.t ?? 0.50;
  const center3 = arrow.center
    ? resolveTarget3D(arrow.center, anchors, arrow.station ?? null)
    : add3(
      add3(scale3(skel.pelvis, 1 - t), scale3(skel.thorax, t)),
      arrow.offset ?? [0, 0, 0],
    );

  const pPel2 = skel ? projectPoint(skel.pelvis, camera) : projectPoint(add3(center3, [0, -0.3, 0]), camera);
  const pTho2 = skel ? projectPoint(skel.thorax, camera) : projectPoint(add3(center3, [0, 0.3, 0]), camera);
  const c2 = projectPoint(center3, camera);
  const scale = camera.scale ?? 90;

  let ax = pTho2.x - pPel2.x;
  let ay = pTho2.y - pPel2.y;
  const al = Math.hypot(ax, ay);
  if (al > 1e-3) {
    ax /= al; ay /= al;
  } else {
    ax = 0; ay = -1;
  }
  const px = -ay;
  const py = ax;

  const rxPx = (arrow.radius ?? 0.28) * scale;
  const ryPx = rxPx * (arrow.aspect ?? 0.38);
  const helixPx = (arrow.helixPitch ?? 0.08) * scale;
  const dir = arrow.dir ?? 1;
  const startDeg = arrow.startDeg ?? -145;
  const sweepDeg = arrow.sweepDeg ?? 285;
  const steps = 28;

  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const frac = i / steps;
    const rad = (startDeg + dir * sweepDeg * frac) * DEG;
    const ca = Math.cos(rad);
    const sa = Math.sin(rad);
    const h = (frac - 0.5) * helixPx;
    const x = c2.x + px * (ca * rxPx) + ax * (sa * ryPx + h);
    const y = c2.y + py * (ca * rxPx) + ay * (sa * ryPx + h);
    pts.push({ x, y, front: sa >= 0 });
    trackPt(bounds, x, y, 6);
  }

  const pal = getArrowPalette(style);
  const ink = pal.twistArrow;
  const op = arrow.opacity ?? style.opacity.twistArrow;
  const sw = arrow.strokeWidth ?? (style.strokes.arrowWidth * 1.1);
  const parts = [];

  const segs = [];
  let cur = { front: pts[0].front, list: [pts[0]] };
  for (let i = 1; i < pts.length; i += 1) {
    if (pts[i].front !== cur.front) {
      cur.list.push(pts[i]);
      segs.push(cur);
      cur = { front: pts[i].front, list: [pts[i]] };
    } else {
      cur.list.push(pts[i]);
    }
  }
  segs.push(cur);

  for (const seg of segs) {
    if (seg.list.length < 2) continue;
    let d = `M${fmt(seg.list[0].x)},${fmt(seg.list[0].y)}`;
    for (let i = 1; i < seg.list.length; i += 1) {
      d += ` L${fmt(seg.list[i].x)},${fmt(seg.list[i].y)}`;
    }
    const segOp = seg.front ? Math.min(0.95, op * 1.15) : op * 0.58;
    const dash = seg.front ? '' : ' stroke-dasharray="3 2.5"';
    parts.push(`<path d="${d}" fill="none" stroke="${ink}" stroke-opacity="${opFmt(segOp)}" stroke-width="${fmt(seg.front ? sw : sw * 0.88)}"${dash} stroke-linecap="round"/>`);
  }

  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  parts.push(`<path d="${chevronPath(last.x, last.y, last.x - prev.x, last.y - prev.y, 7.0)}" fill="none" stroke="${ink}" stroke-opacity="${opFmt(Math.min(0.98, op * 1.22))}" stroke-width="${fmt(sw * 1.05)}" stroke-linecap="round" stroke-linejoin="round"/>`);

  // Crisp CoP turn label (½, 1/1, 3/2, 2/1, etc.) — auto-placed when labelOffset is omitted or "auto"!
  const label = arrow.turns ?? arrow.label ?? '';
  if (label) {
    const baseFontSize = arrow.fontSize ?? style.strokes?.twistLabelFontSize ?? 16.5;
    const isSingleFraction = /^[½¼¾⅓⅔]$/.test(String(label).trim());
    const fontSize = isSingleFraction ? baseFontSize * 1.18 : baseFontSize;
    const estW = Math.max(24, label.length * fontSize * 0.65);

    let lx;
    let ly;
    if (Array.isArray(arrow.labelOffset)) {
      lx = c2.x + arrow.labelOffset[0] * scale;
      ly = c2.y - arrow.labelOffset[1] * scale;
    } else {
      const pos = chooseAutoTwistLabelPos({
        c2,
        rxPx,
        ryPx,
        ribbonPts: pts,
        estW,
        fontSize,
        boneSegs: ctx.boneSegs,
        arcPoints: ctx.arcPoints,
        anchorPts: ctx.anchorPts,
        contentBounds: ctx.contentBounds,
      });
      lx = pos.lx;
      ly = pos.ly;
    }

    trackPt(bounds, lx - estW * 0.5, ly - fontSize * 0.65, 3);
    trackPt(bounds, lx + estW * 0.5, ly + fontSize * 0.55, 3);

    parts.push(
      `<text x="${fmt(lx)}" y="${fmt(ly)}" text-anchor="middle" dominant-baseline="central" font-family="'Space Grotesk','Nunito',system-ui,sans-serif" font-size="${fmt(fontSize)}" font-weight="800" fill="${pal.badgeText}" fill-opacity="${opFmt(Math.min(0.96, style.opacity.badgeText * 1.08))}">${label}</text>`,
    );
  }

  return parts.join('');
}

/** Render a clean `2s` hold badge beside strength/balance holds. */
function renderHoldBadge(arrow, skeletons, anchors, camera, style, bounds) {
  const base3 = arrow.pos
    ? resolveTarget3D(arrow.pos, anchors, arrow.station ?? null)
    : (arrow.anchor
      ? resolveTarget3D(arrow.anchor, anchors, arrow.station ?? null)
      : (skeletons[arrow.phase ?? 0]?.pelvis ?? [0, 0.8, 0]));
  const off = arrow.offset ?? [0, -0.48, 0];
  const p2 = projectPoint(add3(base3, off), camera);

  const text = arrow.text ?? '2s';
  const fontSize = arrow.fontSize ?? 14;
  const w = Math.max(32, text.length * 9.5 + 14);
  const h = 22;
  const rx = p2.x - w / 2;
  const ry = p2.y - h / 2;
  trackPt(bounds, rx, ry, 3);
  trackPt(bounds, rx + w, ry + h, 3);

  const pal = getArrowPalette(style);
  const rectFillOp = pal.isMultiColor ? 1 : opFmt(style.opacity.apparatusFill * 0.58);
  const rectStrokeOp = pal.isMultiColor ? 1 : opFmt(style.opacity.twistArrow * 0.9);
  return [
    `<rect x="${fmt(rx)}" y="${fmt(ry)}" width="${fmt(w)}" height="${fmt(h)}" rx="${fmt(h / 2)}" fill="${pal.badgeFill}" fill-opacity="${rectFillOp}" stroke="${pal.badgeStroke}" stroke-opacity="${rectStrokeOp}" stroke-width="1.5"/>`,
    `<text x="${fmt(p2.x)}" y="${fmt(p2.y + 0.5)}" text-anchor="middle" dominant-baseline="central" font-family="'Space Grotesk','Nunito',system-ui,sans-serif" font-size="${fmt(fontSize)}" font-weight="800" fill="${pal.badgeText}" fill-opacity="${opFmt(style.opacity.badgeText)}">${text}</text>`,
  ].join('');
}

/**
 * Render all semantic arrows for a skill.
 * Renders flight/swing/orbit arcs first so `twistArrow` auto-placement avoids them cleanly.
 * Returns { backSvg, frontSvg, bounds }.
 */
export function renderArrows(arrowSpecs = [], skeletons = [], anchors = {}, camera = {}, styleConfig = {}, obstacles = {}) {
  const bounds = emptyBounds();
  const backParts = [];
  const frontParts = [];
  const arcPoints = [];

  const nonTwist = [];
  const twistList = [];
  for (const a of arrowSpecs) {
    if (a.type === 'twistArrow') twistList.push(a);
    else nonTwist.push(a);
  }

  for (const arrow of nonTwist) {
    let svg = '';
    switch (arrow.type) {
      case 'flightArc':
        svg = renderFlightArc(arrow, skeletons, anchors, camera, styleConfig, bounds, arcPoints);
        break;
      case 'swingArc':
        svg = renderSwingArc(arrow, skeletons, anchors, camera, styleConfig, bounds, arcPoints);
        break;
      case 'orbitArrow':
        svg = renderOrbitArrow(arrow, skeletons, anchors, camera, styleConfig, bounds, arcPoints);
        break;
      case 'holdBadge':
        svg = renderHoldBadge(arrow, skeletons, anchors, camera, styleConfig, bounds);
        break;
      default:
        break;
    }
    if (!svg) continue;
    if (arrow.layer === 'back') backParts.push(svg);
    else frontParts.push(svg);
  }

  if (twistList.length > 0) {
    const boneSegs = buildSkeletonObstacles(skeletons, camera);
    const anchorPts = Object.entries(anchors)
      .filter(([k]) => !k.endsWith('floorY'))
      .map(([, p3]) => projectPoint(p3, camera));
    const ctx = {
      boneSegs,
      arcPoints,
      anchorPts,
      contentBounds: obstacles.contentBounds ?? null,
    };
    for (const arrow of twistList) {
      const svg = renderTwistArrow(arrow, skeletons, anchors, camera, styleConfig, bounds, ctx);
      if (!svg) continue;
      if (arrow.layer === 'back') backParts.push(svg);
      else frontParts.push(svg);
    }
  }

  return {
    backSvg: backParts.join(''),
    frontSvg: frontParts.join(''),
    bounds,
  };
}
