/**
 * Kohei Skill Graphics Redesign — Parametric 3D Apparatus Rigs
 * Pure ESM (works in Node CLI and browser gallery).
 *
 * Every apparatus builder returns:
 *   {
 *     anchors: Record<string, [x, y, z]>,  // Named 3D world anchors (including s0.*, s1.* for multi-station)
 *     backSvg: string,                      // SVG markup drawn BEHIND the gymnast(s)
 *     frontSvg: string,                     // SVG markup drawn IN FRONT (e.g. near PB rail, pommel caps)
 *     bounds: { minX, minY, maxX, maxY },   // 2D projected SVG pixel bounds of apparatus
 *   }
 *
 * Strict .kh-mono-mask compliance: #000000 ink with explicit fill-opacity / stroke-opacity only.
 */

import { projectPoint } from '../engine/skeleton.mjs';

const fmt = (n) => Number(n.toFixed(1));
const opFmt = (n) => Number(Math.min(1, Math.max(0, n)).toFixed(2));

function trackBounds(bounds, pts) {
  for (const p of pts) {
    if (p.x < bounds.minX) bounds.minX = p.x;
    if (p.y < bounds.minY) bounds.minY = p.y;
    if (p.x > bounds.maxX) bounds.maxX = p.x;
    if (p.y > bounds.maxY) bounds.maxY = p.y;
  }
}

function emptyBounds() {
  return { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
}

function polyPath(pts, closed = true) {
  if (!pts.length) return '';
  let d = `M${fmt(pts[0].x)},${fmt(pts[0].y)}`;
  for (let i = 1; i < pts.length; i += 1) {
    d += ` L${fmt(pts[i].x)},${fmt(pts[i].y)}`;
  }
  return closed ? `${d} Z` : d;
}

/** Build an extruded 3D rectangular prism (6 faces, back-face-friendly painter silhouette) */
function projectBox(cx, cy, cz, sx, sy, sz, camera) {
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const corners = [
    [cx - hx, cy - hy, cz - hz], // 0: L B F(ar)
    [cx + hx, cy - hy, cz - hz], // 1: R B F
    [cx + hx, cy + hy, cz - hz], // 2: R T F
    [cx - hx, cy + hy, cz - hz], // 3: L T F
    [cx - hx, cy - hy, cz + hz], // 4: L B N(ear)
    [cx + hx, cy - hy, cz + hz], // 5: R B N
    [cx + hx, cy + hy, cz + hz], // 6: R T N
    [cx - hx, cy + hy, cz + hz], // 7: L T N
  ].map((p) => projectPoint(p, camera));

  const faces = [
    { idx: [3, 2, 6, 7], role: 'top' },
    { idx: [4, 5, 6, 7], role: 'front' },
    { idx: [0, 1, 2, 3], role: 'back' },
    { idx: [1, 2, 6, 5], role: 'right' },
    { idx: [0, 3, 7, 4], role: 'left' },
  ].map((f) => {
    const pts = f.idx.map((i) => corners[i]);
    const avgZ = pts.reduce((a, b) => a + b.z, 0) / 4;
    return { ...f, pts, avgZ };
  }).sort((a, b) => a.avgZ - b.avgZ);

  return { corners, faces };
}

function getApparatusPalette(style) {
  const c = style?.colors;
  const ink = style?.inkColor ?? '#000000';
  return {
    fill: c?.apparatusFill ?? ink,
    stroke: c?.apparatusStroke ?? ink,
    guide: c?.apparatusGuide ?? ink,
  };
}

/** Floor Exercise (FX): clean floor rule + subtle mat thickness band. */
function buildFX(cfg, camera, style) {
  const x0 = cfg.xStart ?? -2.4;
  const x1 = cfg.xEnd ?? 2.4;
  const y = cfg.floorY ?? 0;
  const p0 = projectPoint([x0, y, 0], camera);
  const p1 = projectPoint([x1, y, 0], camera);
  const bounds = emptyBounds();
  trackBounds(bounds, [p0, p1, { x: p0.x, y: p0.y + 6 }, { x: p1.x, y: p1.y + 6 }]);

  const { fill: fillInk, stroke: strokeInk } = getApparatusPalette(style);
  const opS = style.opacity.apparatusStroke;
  const opF = style.opacity.apparatusFill * 0.55;
  const sw = style.strokes.floorWidth ?? 2.0;

  const anchors = { floorY: [0, y, 0] };
  if (Array.isArray(cfg.stations)) {
    cfg.stations.forEach((sx, i) => {
      anchors[`s${i}.floorY`] = [sx, y, 0];
    });
  }

  const backSvg = [
    `<rect x="${fmt(Math.min(p0.x, p1.x))}" y="${fmt(p0.y)}" width="${fmt(Math.abs(p1.x - p0.x))}" height="5" rx="1.5" fill="${fillInk}" fill-opacity="${opFmt(opF)}"/>`,
    `<line x1="${fmt(p0.x)}" y1="${fmt(p0.y)}" x2="${fmt(p1.x)}" y2="${fmt(p1.y)}" stroke="${strokeInk}" stroke-opacity="${opFmt(opS)}" stroke-width="${sw}" stroke-linecap="round"/>`,
  ].join('');

  return { anchors, backSvg, frontSvg: '', bounds };
}

/** Helper: resolve per-station pommel X-offsets (supports showPommels: false, flat array, or per-station array of arrays). */
function getPhStationPommelOffsets(cfg, idx, pommelGap) {
  if (cfg.showPommels === false) return [];
  if (Array.isArray(cfg.pommelOffsets)) {
    if (cfg.pommelOffsets.length === 0) return [];
    if (Array.isArray(cfg.pommelOffsets[0])) {
      return cfg.pommelOffsets[idx] ?? cfg.pommelOffsets[cfg.pommelOffsets.length - 1] ?? [];
    }
    return cfg.pommelOffsets;
  }
  return [-pommelGap, pommelGap];
}

/** Helper: register 5-zone PH anchors (+ single-pommel cross front/back offsets) for a station. */
function registerPhStationAnchors(anchors, sx, idx, prefix, { horseY, pommelGap, pommelH, leatherEndOffset, pommelCrossZ, floorY, stationOffsets }) {
  let pLX = sx - pommelGap;
  let pRX = sx + pommelGap;
  if (Array.isArray(stationOffsets) && stationOffsets.length === 2) {
    const o0 = stationOffsets[0];
    const o1 = stationOffsets[1];
    pLX = sx + Math.min(o0, o1);
    pRX = sx + Math.max(o0, o1);
  }
  const midX = (pLX + pRX) * 0.5;
  const pL = [pLX, horseY + pommelH, 0];
  const pR = [pRX, horseY + pommelH, 0];
  const pMid = [midX, horseY + pommelH, 0];
  const hTop = [sx, horseY, 0];
  const leftLeather = [Number((pLX - leatherEndOffset).toFixed(4)), horseY, 0];
  const centerLeather = [Number(midX.toFixed(4)), horseY, 0];
  const rightLeather = [Number((pRX + leatherEndOffset).toFixed(4)), horseY, 0];
  const pommelLFront = [pLX, horseY + pommelH, +pommelCrossZ];
  const pommelLBack = [pLX, horseY + pommelH, -pommelCrossZ];
  const pommelRFront = [pRX, horseY + pommelH, +pommelCrossZ];
  const pommelRBack = [pRX, horseY + pommelH, -pommelCrossZ];

  const entries = {
    pommelL: pL,
    pommelR: pR,
    pommelMid: pMid,
    pommelLFront,
    pommelLBack,
    pommelRFront,
    pommelRBack,
    horseTop: hTop,
    leftLeather,
    centerLeather,
    rightLeather,
    floorY: [sx, floorY, 0],
  };

  for (const [k, v] of Object.entries(entries)) {
    anchors[`${prefix}${k}`] = v;
    if (idx === 0 && k !== 'floorY') anchors[k] = v;
  }
}

/** Pommel Horse (PH): supports classic 'stations' (3/4 individual horses) OR 'continuous-strip' (CoP unified horse bar). */
function buildPH(cfg, camera, style) {
  const stations = cfg.stations ?? [0];
  const horseY = cfg.horseTopY ?? 1.15;
  const pommelGap = cfg.pommelHalfGap ?? 0.22; // 0.44m spacing between pommels
  const pommelH = cfg.pommelHeight ?? 0.12;
  const leatherEndOffset = cfg.leatherEndOffset ?? 0.26; // center of Zone 1/5 leather outside pommels
  const pommelCrossZ = cfg.pommelCrossZ ?? 0.08;         // front/back hand offset on a single pommel
  const floorY = cfg.floorY ?? 0;

  const { fill: fillInk, stroke: strokeInk, guide: guideInk } = getApparatusPalette(style);
  const opFill = style.opacity.apparatusFill;
  const opStroke = style.opacity.apparatusStroke;
  const opGuide = style.opacity.apparatusGuide;
  const bounds = emptyBounds();
  const anchors = { floorY: [0, floorY, 0] };
  const backParts = [];
  const frontParts = [];

  if (cfg.layout === 'continuous-strip') {
    // CoP-proven space-efficient single continuous unified horse strip spanning all 5–6 stations
    const bodyH = cfg.bodyHeight ?? 0.22;
    const bodyDepth = cfg.bodyDepth ?? 0.30;
    const padL = cfg.stripPadLeft ?? 0.52;
    const padR = cfg.stripPadRight ?? 0.52;
    const minX = Math.min(...stations) - padL;
    const maxX = Math.max(...stations) + padR;
    const stripLen = maxX - minX;
    const stripCenterX = (minX + maxX) * 0.5;

    // Optional compact subtle end-support leg stubs (keeps vertical height compact for stacked variations!)
    if (cfg.showStubLegs !== false) {
      const stubH = cfg.stubLegHeight ?? 0.24;
      const legTopY = horseY - bodyH;
      const legBotY = legTopY - stubH;
      for (const lx of [minX + 0.34, maxX - 0.34]) {
        const legPts = [
          projectPoint([lx - 0.042, legTopY, 0], camera),
          projectPoint([lx + 0.042, legTopY, 0], camera),
          projectPoint([lx + 0.052, legBotY, 0], camera),
          projectPoint([lx - 0.052, legBotY, 0], camera),
        ];
        trackBounds(bounds, legPts);
        backParts.push(`<path d="${polyPath(legPts)}" fill="${fillInk}" fill-opacity="${opFmt(opFill * 0.65)}" stroke="${strokeInk}" stroke-opacity="${opFmt(opStroke * 0.65)}" stroke-width="1.05" stroke-linejoin="round"/>`);
      }
    }

    // Unified continuous 3D horse leather body prism
    const box = projectBox(stripCenterX, horseY - bodyH / 2, 0, stripLen, bodyH, bodyDepth, camera);
    trackBounds(bounds, box.corners);
    const horseBoxBounds = emptyBounds();
    trackBounds(horseBoxBounds, box.corners);
    const horseOccPaths = [];
    for (const f of box.faces) {
      if (f.role === 'back') continue;
      const mult = f.role === 'top' ? 0.68 : f.role === 'front' ? 1.02 : 0.88;
      const d = polyPath(f.pts);
      horseOccPaths.push(d);
      backParts.push(`<path d="${d}" fill="${fillInk}" fill-opacity="${opFmt(opFill * mult)}" stroke="${strokeInk}" stroke-opacity="${opFmt(opStroke * 0.92)}" stroke-width="1.35" stroke-linejoin="round"/>`);
    }
    const occluders = [
      {
        id: 'ph_horse_strip',
        d: horseOccPaths.join(' '),
        paths: horseOccPaths,
        zPlane: bodyDepth * 0.20,
        bounds: horseBoxBounds,
      },
    ];
    const solidBounds = [
      {
        id: 'ph_horse_strip',
        minX: minX + 0.04,
        maxX: maxX - 0.04,
        minY: horseY - bodyH + 0.01,
        maxY: horseY - 0.025,
        minZ: -bodyDepth * 0.48,
        maxZ: bodyDepth * 0.48,
      },
    ];

    // Crisp subtle top center ridge / rail line emphasizing continuous horse top edge
    const edgeL = projectPoint([minX, horseY, +bodyDepth * 0.5], camera);
    const edgeR = projectPoint([maxX, horseY, +bodyDepth * 0.5], camera);
    backParts.push(`<line x1="${fmt(edgeL.x)}" y1="${fmt(edgeL.y)}" x2="${fmt(edgeR.x)}" y2="${fmt(edgeR.y)}" stroke="${strokeInk}" stroke-opacity="${opFmt(opStroke * 1.15)}" stroke-width="1.55" stroke-linecap="round"/>`);

    // Per-station pommel pairs & exact 5-zone world anchors
    stations.forEach((sx, idx) => {
      const pfx = `s${idx}.`;
      const stationOffsets = getPhStationPommelOffsets(cfg, idx, pommelGap);
      registerPhStationAnchors(anchors, sx, idx, pfx, {
        horseY, pommelGap, pommelH, leatherEndOffset, pommelCrossZ, floorY, stationOffsets,
      });

      // Paired arched pommels cleanly seated on the continuous horse strip
      // (supports `showPommels: false`, flat `pommelOffsets`, or per-station array-of-arrays `pommelOffsets`!)
      const pXs = stationOffsets.map((o) => sx + o);
      for (const px of pXs) {
        const baseF = projectPoint([px, horseY, +bodyDepth * 0.36], camera);
        const baseB = projectPoint([px, horseY, -bodyDepth * 0.36], camera);
        const topF = projectPoint([px, horseY + pommelH, +bodyDepth * 0.24], camera);
        const topB = projectPoint([px, horseY + pommelH, -bodyDepth * 0.24], camera);
        trackBounds(bounds, [baseF, baseB, topF, topB]);

        const archD = `M${fmt(baseB.x)},${fmt(baseB.y)} Q${fmt(topB.x)},${fmt(topB.y)} ${fmt((topB.x + topF.x) / 2)},${fmt((topB.y + topF.y) / 2)} Q${fmt(topF.x)},${fmt(topF.y)} ${fmt(baseF.x)},${fmt(baseF.y)}`;
        backParts.push(`<path d="${archD}" fill="none" stroke="${strokeInk}" stroke-opacity="${opFmt(opStroke * 1.22)}" stroke-width="4.0" stroke-linecap="round" stroke-linejoin="round"/>`);
      }
    });

    return { anchors, backSvg: backParts.join(''), frontSvg: frontParts.join(''), bounds, occluders, solidBounds };
  }

  const bodyH = 0.28;
  const bodyLen = cfg.bodyLength ?? 1.50;
  const bodyDepth = 0.34;
  const occluders = [];
  const solidBounds = [];

  // Optional shared floor line across stations
  if (cfg.showFloor !== false) {
    const minSx = Math.min(...stations) - bodyLen * 0.62;
    const maxSx = Math.max(...stations) + bodyLen * 0.62;
    const fl0 = projectPoint([minSx, floorY, 0], camera);
    const fl1 = projectPoint([maxSx, floorY, 0], camera);
    trackBounds(bounds, [fl0, fl1]);
    backParts.push(`<line x1="${fmt(fl0.x)}" y1="${fmt(fl0.y)}" x2="${fmt(fl1.x)}" y2="${fmt(fl1.y)}" stroke="${guideInk}" stroke-opacity="${opFmt(opGuide * 1.4)}" stroke-width="1.6" stroke-linecap="round"/>`);
  }

  stations.forEach((sx, idx) => {
    const pfx = stations.length > 1 ? `s${idx}.` : '';
    const stationOffsets = getPhStationPommelOffsets(cfg, idx, pommelGap);
    registerPhStationAnchors(anchors, sx, idx, pfx, {
      horseY, pommelGap, pommelH, leatherEndOffset, pommelCrossZ, floorY, stationOffsets,
    });

    // Tapered twin pedestal legs
    const legTopY = horseY - bodyH;
    for (const side of [-1, 1]) {
      const lxTop = sx + side * (bodyLen * 0.28);
      const lxBot = sx + side * (bodyLen * 0.34);
      const legPts = [
        projectPoint([lxTop - 0.045, legTopY, 0], camera),
        projectPoint([lxTop + 0.045, legTopY, 0], camera),
        projectPoint([lxBot + 0.058, floorY, 0], camera),
        projectPoint([lxBot - 0.058, floorY, 0], camera),
      ];
      trackBounds(bounds, legPts);
      backParts.push(`<path d="${polyPath(legPts)}" fill="${fillInk}" fill-opacity="${opFmt(opFill * 0.72)}" stroke="${strokeInk}" stroke-opacity="${opFmt(opStroke * 0.72)}" stroke-width="1.1" stroke-linejoin="round"/>`);
    }

    // 3D Horse body (rounded leather torso prism in 3/4 view)
    const box = projectBox(sx, horseY - bodyH / 2, 0, bodyLen, bodyH, bodyDepth, camera);
    trackBounds(bounds, box.corners);
    const stBoxBounds = emptyBounds();
    trackBounds(stBoxBounds, box.corners);
    const stOccPaths = [];
    for (const f of box.faces) {
      if (f.role === 'back') continue;
      const mult = f.role === 'top' ? 0.72 : f.role === 'front' ? 1.05 : 0.9;
      const d = polyPath(f.pts);
      stOccPaths.push(d);
      backParts.push(`<path d="${d}" fill="${fillInk}" fill-opacity="${opFmt(opFill * mult)}" stroke="${strokeInk}" stroke-opacity="${opFmt(opStroke * 0.9)}" stroke-width="1.25" stroke-linejoin="round"/>`);
    }
    occluders.push({
      id: `ph_horse_${idx}`,
      d: stOccPaths.join(' '),
      paths: stOccPaths,
      zPlane: bodyDepth * 0.20,
      bounds: stBoxBounds,
    });
    solidBounds.push({
      id: `ph_horse_${idx}`,
      minX: sx - bodyLen * 0.48,
      maxX: sx + bodyLen * 0.48,
      minY: horseY - bodyH + 0.01,
      maxY: horseY - 0.025,
      minZ: -bodyDepth * 0.48,
      maxZ: bodyDepth * 0.48,
    });

    // Sculpted arched pommels (oriented across horse depth Z, grip handle along Z)
    for (const px of stationOffsets.map((o) => sx + o)) {
      const baseF = projectPoint([px, horseY, +bodyDepth * 0.38], camera);
      const baseB = projectPoint([px, horseY, -bodyDepth * 0.38], camera);
      const topF = projectPoint([px, horseY + pommelH, +bodyDepth * 0.28], camera);
      const topB = projectPoint([px, horseY + pommelH, -bodyDepth * 0.28], camera);
      trackBounds(bounds, [baseF, baseB, topF, topB]);

      const archD = `M${fmt(baseB.x)},${fmt(baseB.y)} Q${fmt(topB.x)},${fmt(topB.y)} ${fmt((topB.x + topF.x) / 2)},${fmt((topB.y + topF.y) / 2)} Q${fmt(topF.x)},${fmt(topF.y)} ${fmt(baseF.x)},${fmt(baseF.y)}`;
      backParts.push(`<path d="${archD}" fill="none" stroke="${strokeInk}" stroke-opacity="${opFmt(opStroke * 1.15)}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
  });

  return { anchors, backSvg: backParts.join(''), frontSvg: frontParts.join(''), bounds, occluders, solidBounds };
}

/** Still Rings (SR): single or multi-station rings at authentic spacing + realistically splayed suspension straps. */
function buildSR(cfg, camera, style) {
  const stations = Array.isArray(cfg.stations) ? cfg.stations : [cfg.centerX ?? 0];
  const ringY = cfg.ringY ?? 1.50;
  const defaultHalfGap = cfg.ringHalfGap ?? 0.25;
  const strapTopY = cfg.strapTopY ?? (ringY + 1.05);
  const ringRad = cfg.ringRadius ?? 0.095;
  const { stroke: ink, guide: guideInk } = getApparatusPalette(style);
  const opStroke = style.opacity.apparatusStroke;
  const opGuide = style.opacity.apparatusGuide;
  const bounds = emptyBounds();
  const axis = cfg.ringAxis ?? 'z';

  const anchors = {};
  const backParts = [];
  const frontParts = [];
  const allTopX = [];

  const drawRing = (pos, topPos, isNear) => {
    const dx = topPos[0] - pos[0];
    const dy = topPos[1] - pos[1];
    const dz = topPos[2] - pos[2];
    const sLen = Math.hypot(dx, dy, dz) || 1;
    const ux = dx / sLen;
    const uy = dy / sLen;
    const uz = dz / sLen;

    const c3 = [pos[0] + ux * ringRad * 0.78, pos[1] + uy * ringRad * 0.78, pos[2] + uz * ringRad * 0.78];
    const attach3 = [pos[0] + ux * ringRad * 1.72, pos[1] + uy * ringRad * 1.72, pos[2] + uz * ringRad * 1.72];
    const center = projectPoint(c3, camera);
    const topAttach = projectPoint(attach3, camera);
    const strapTop = projectPoint(topPos, camera);
    const scale = camera.scale ?? 90;
    const rx = ringRad * scale * (axis === 'x' ? 0.92 : 0.78);
    const ry = ringRad * scale;
    const tiltDeg = Number((Math.atan2(strapTop.x - topAttach.x, topAttach.y - strapTop.y) * (180 / Math.PI)).toFixed(1));

    trackBounds(bounds, [
      strapTop,
      { x: center.x - rx - 2, y: center.y - ry - 2 },
      { x: center.x + rx + 2, y: center.y + ry + 2 },
    ]);
    allTopX.push(strapTop.x);
    const op = isNear ? Math.min(0.92, opStroke * 1.18) : opStroke * 0.72;
    const strap = `<line x1="${fmt(topAttach.x)}" y1="${fmt(topAttach.y)}" x2="${fmt(strapTop.x)}" y2="${fmt(strapTop.y)}" stroke="${ink}" stroke-opacity="${opFmt(op * 0.90)}" stroke-width="${isNear ? 2.3 : 1.7}" stroke-linecap="round"/>`;
    const buckle3 = [pos[0] + ux * ringRad * 2.15, pos[1] + uy * ringRad * 2.15, pos[2] + uz * ringRad * 2.15];
    const buckleP = projectPoint(buckle3, camera);
    const buckle = `<line x1="${fmt(topAttach.x)}" y1="${fmt(topAttach.y)}" x2="${fmt(buckleP.x)}" y2="${fmt(buckleP.y)}" stroke="${ink}" stroke-opacity="${opFmt(op)}" stroke-width="${isNear ? 3.8 : 2.8}" stroke-linecap="round"/>`;
    const rotAttr = Math.abs(tiltDeg) > 0.5 ? ` transform="rotate(${tiltDeg} ${fmt(center.x)} ${fmt(center.y)})"` : '';
    const ring = `<ellipse cx="${fmt(center.x)}" cy="${fmt(center.y)}" rx="${fmt(rx)}" ry="${fmt(ry)}"${rotAttr} fill="none" stroke="${ink}" stroke-opacity="${opFmt(op)}" stroke-width="${isNear ? 3.4 : 2.6}"/>`;
    if (isNear) {
      backParts.push(strap, buckle);
      frontParts.push(ring);
    } else {
      backParts.push(strap, buckle, ring);
    }
  };

  stations.forEach((sx, idx) => {
    const stRingY = Array.isArray(cfg.stationRingYs) ? (cfg.stationRingYs[idx] ?? ringY) : ringY;
    const halfGap = Array.isArray(cfg.ringHalfGaps) ? (cfg.ringHalfGaps[idx] ?? defaultHalfGap) : defaultHalfGap;
    const visibleLen = Math.max(0.2, strapTopY - stRingY);
    const convFrac = Math.min(0.60, Math.max(0.15, visibleLen / 2.80));
    const realisticTopGap = halfGap + (Math.min(halfGap, 0.25) - halfGap) * convFrac;
    const topHalfGap = cfg.strapTopHalfGap ?? Number(realisticTopGap.toFixed(3));
    const rLPos = axis === 'x' ? [sx - halfGap, stRingY, 0] : [sx, stRingY, -halfGap];
    const rRPos = axis === 'x' ? [sx + halfGap, stRingY, 0] : [sx, stRingY, +halfGap];
    const topLPos = axis === 'x' ? [sx - topHalfGap, strapTopY, 0] : [sx, strapTopY, -topHalfGap];
    const topRPos = axis === 'x' ? [sx + topHalfGap, strapTopY, 0] : [sx, strapTopY, +topHalfGap];

    const pfx = stations.length > 1 ? `s${idx}.` : '';
    anchors[`${pfx}ringL`] = rLPos;
    anchors[`${pfx}ringR`] = rRPos;
    anchors[`${pfx}ringsMid`] = [sx, stRingY, 0];
    if (idx === 0) {
      anchors.ringL = rLPos;
      anchors.ringR = rRPos;
      anchors.ringsMid = [sx, stRingY, 0];
    }

    const pL = projectPoint(rLPos, camera);
    const pR = projectPoint(rRPos, camera);
    drawRing(rLPos, topLPos, pL.z >= pR.z);
    drawRing(rRPos, topRPos, pR.z > pL.z);
  });

  // Subtle top suspension rail connecting all stations
  const topYProj = projectPoint([stations[0], strapTopY, 0], camera).y;
  const minX = Math.min(...allTopX) - 16;
  const maxX = Math.max(...allTopX) + 16;
  backParts.push(`<line x1="${fmt(minX)}" y1="${fmt(topYProj)}" x2="${fmt(maxX)}" y2="${fmt(topYProj)}" stroke="${guideInk}" stroke-opacity="${opFmt(opGuide * 1.25)}" stroke-width="1.8" stroke-linecap="round"/>`);

  return { anchors, backSvg: backParts.join(''), frontSvg: frontParts.join(''), bounds, occluders: [] };
}

/** High Bar (HB): supports classic stations or v3 'single-bar-sequence' (entry/exit uprights + intermediate bar-pivot dots). */
function buildHB(cfg, camera, style) {
  const stations = cfg.stations ?? [0];
  const barY = cfg.barY ?? 2.35;
  const { stroke: ink, guide: guideInk } = getApparatusPalette(style);
  const opStroke = style.opacity.apparatusStroke;
  const opGuide = style.opacity.apparatusGuide;
  const r = style.strokes.barRadius ?? 3.8;
  const bounds = emptyBounds();
  const anchors = {};
  const backParts = [];
  const frontParts = [];
  const isSingleBarSeq = cfg.layout === 'single-bar-sequence' || Array.isArray(cfg.pivotDots);

  if (stations.length > 1 && cfg.showGuide !== false) {
    const g0 = projectPoint([Math.min(...stations) - 0.55, barY, 0], camera);
    const g1 = projectPoint([Math.max(...stations) + 0.55, barY, 0], camera);
    trackBounds(bounds, [g0, g1]);
    backParts.push(`<line x1="${fmt(g0.x)}" y1="${fmt(g0.y)}" x2="${fmt(g1.x)}" y2="${fmt(g1.y)}" stroke="${guideInk}" stroke-opacity="${opFmt(isSingleBarSeq ? opGuide * 0.85 : opGuide)}" stroke-width="1.1" stroke-dasharray="5 5"/>`);
  }

  const uprightSet = isSingleBarSeq
    ? new Set(cfg.uprightStations ?? (stations.length > 1 ? [0, stations.length - 1] : [0]))
    : null;

  stations.forEach((sx, idx) => {
    const pos = [sx, barY, 0];
    if (stations.length > 1) anchors[`s${idx}.highBar`] = pos;
    if (idx === 0) anchors.highBar = pos;

    const p = projectPoint(pos, camera);
    const isPivotDot = isSingleBarSeq && !uprightSet.has(idx);
    const dotR = isPivotDot ? r * 0.72 : r;
    trackBounds(bounds, [
      { x: p.x - dotR - 2, y: p.y - dotR - 2 },
      { x: p.x + dotR + 2, y: p.y + dotR + 2 },
    ]);

    if (isPivotDot) {
      // Subtle CoP-style bar-pivot dot + tiny reference tick stub (zero duplicate giant uprights)
      const stubBot = projectPoint([sx, barY - 0.22, 0], camera);
      trackBounds(bounds, [stubBot]);
      backParts.push(`<line x1="${fmt(p.x)}" y1="${fmt(p.y + dotR)}" x2="${fmt(stubBot.x)}" y2="${fmt(stubBot.y)}" stroke="${guideInk}" stroke-opacity="${opFmt(opGuide * 1.1)}" stroke-width="1.25" stroke-linecap="round"/>`);
      frontParts.push(`<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="${fmt(dotR)}" fill="${ink}" fill-opacity="${opFmt(opStroke * 1.25)}"/>`);
    } else {
      const bot = projectPoint([sx, barY - (cfg.uprightDrop ?? 1.35), 0], camera);
      if (cfg.showUprights !== false) {
        trackBounds(bounds, [bot]);
        backParts.push(`<line x1="${fmt(p.x)}" y1="${fmt(p.y + r)}" x2="${fmt(bot.x)}" y2="${fmt(bot.y)}" stroke="${guideInk}" stroke-opacity="${opFmt(opGuide * 1.15)}" stroke-width="1.5" stroke-linecap="round"/>`);
      }
      frontParts.push(`<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="${fmt(r)}" fill="${ink}" fill-opacity="${opFmt(opStroke * 1.35)}"/>`);
    }
  });

  if (Array.isArray(cfg.pivotDots)) {
    cfg.pivotDots.forEach((px, di) => {
      const pos = [px, barY, 0];
      anchors[`dot${di}.highBar`] = pos;
      const p = projectPoint(pos, camera);
      const dotR = r * 0.72;
      const stubBot = projectPoint([px, barY - 0.22, 0], camera);
      trackBounds(bounds, [
        { x: p.x - dotR - 2, y: p.y - dotR - 2 },
        { x: p.x + dotR + 2, y: p.y + dotR + 2 },
        stubBot,
      ]);
      backParts.push(`<line x1="${fmt(p.x)}" y1="${fmt(p.y + dotR)}" x2="${fmt(stubBot.x)}" y2="${fmt(stubBot.y)}" stroke="${guideInk}" stroke-opacity="${opFmt(opGuide * 1.1)}" stroke-width="1.25" stroke-linecap="round"/>`);
      frontParts.push(`<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="${fmt(dotR)}" fill="${ink}" fill-opacity="${opFmt(opStroke * 1.25)}"/>`);
    });
  }

  return { anchors, backSvg: backParts.join(''), frontSvg: frontParts.join(''), bounds, occluders: [] };
}

/** Uneven Bars (UB): authentic High Bar + Low Bar uprights, or 'single-bar-sequence' HB release with subtle Low Bar context. */
function buildUB(cfg, camera, style) {
  const hbX = cfg.highBarX ?? -1.05;
  const lbX = cfg.lowBarX ?? 1.05;
  const hbY = cfg.highBarY ?? 2.48;
  const lbY = cfg.lowBarY ?? 1.66;
  const floorY = cfg.floorY ?? 0;
  const extraLowStations = cfg.extraLowStations ?? [];
  const { fill: fillInk, stroke: ink, guide: guideInk } = getApparatusPalette(style);
  const opFill = style.opacity.apparatusFill;
  const opStroke = style.opacity.apparatusStroke;
  const opGuide = style.opacity.apparatusGuide;
  const r = style.strokes.barRadius ?? 3.8;
  const bounds = emptyBounds();

  // v3 Single-Bar High-Bar Release Mode on Uneven Bars (Decision 2A):
  // Left-to-right HB chronophotography with entry/exit uprights, intermediate bar-pivot dots,
  // and subtle Low Bar context silhouettes so UB releases never disguise themselves as MAG HB!
  if (cfg.layout === 'single-bar-sequence' || cfg.showLowBarContext) {
    const stations = Array.isArray(cfg.stations) && cfg.stations.length > 0 ? cfg.stations : [hbX];
    const lbOffsetX = cfg.lowBarOffsetX ?? -0.82;
    const anchors = { floorY: [0, floorY, 0] };
    const backParts = [];
    const frontParts = [];

    const minX = Math.min(...stations) + Math.min(0, lbOffsetX) - 0.55;
    const maxX = Math.max(...stations) + Math.max(0, lbOffsetX) + 0.55;
    const matL = projectPoint([minX, floorY, 0], camera);
    const matR = projectPoint([maxX, floorY, 0], camera);
    trackBounds(bounds, [matL, matR, { x: matL.x, y: matL.y + 6 }]);
    backParts.push(`<rect x="${fmt(matL.x)}" y="${fmt(matL.y)}" width="${fmt(matR.x - matL.x)}" height="6" rx="2" fill="${fillInk}" fill-opacity="${opFmt(opFill * 0.62)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 0.72)}" stroke-width="1.1"/>`);

    // Subtle horizontal High Bar guide line across stations
    if (stations.length > 1 && cfg.showGuide !== false) {
      const g0 = projectPoint([Math.min(...stations) - 0.45, hbY, 0], camera);
      const g1 = projectPoint([Math.max(...stations) + 0.45, hbY, 0], camera);
      trackBounds(bounds, [g0, g1]);
      backParts.push(`<line x1="${fmt(g0.x)}" y1="${fmt(g0.y)}" x2="${fmt(g1.x)}" y2="${fmt(g1.y)}" stroke="${guideInk}" stroke-opacity="${opFmt(opGuide * 0.85)}" stroke-width="1.1" stroke-dasharray="5 5"/>`);
    }

    const uprightSet = new Set(cfg.uprightStations ?? (stations.length > 1 ? [0, stations.length - 1] : [0]));
    const lbStations = new Set(cfg.lowBarStations ?? [0, stations.length - 1]);

    stations.forEach((sx, idx) => {
      const hbPos = [sx, hbY, 0];
      const lbPos = [sx + lbOffsetX, lbY, 0];
      if (stations.length > 1) {
        anchors[`s${idx}.highBar`] = hbPos;
        anchors[`s${idx}.lowBar`] = lbPos;
      }
      if (idx === 0) {
        anchors.highBar = hbPos;
        anchors.lowBar = lbPos;
      }

      const hbTop = projectPoint(hbPos, camera);
      const isPivotDot = !uprightSet.has(idx);
      const dotR = isPivotDot ? r * 0.72 : r;
      trackBounds(bounds, [
        { x: hbTop.x - dotR - 2, y: hbTop.y - dotR - 2 },
        { x: hbTop.x + dotR + 2, y: hbTop.y + dotR + 2 },
      ]);

      if (isPivotDot) {
        if (cfg.showPivotDots !== false) {
          const stubBot = projectPoint([sx, hbY - 0.24, 0], camera);
          trackBounds(bounds, [stubBot]);
          backParts.push(`<line x1="${fmt(hbTop.x)}" y1="${fmt(hbTop.y + dotR)}" x2="${fmt(stubBot.x)}" y2="${fmt(stubBot.y)}" stroke="${ink}" stroke-opacity="${opFmt(opGuide * 1.1)}" stroke-width="1.25" stroke-linecap="round"/>`);
          frontParts.push(`<circle cx="${fmt(hbTop.x)}" cy="${fmt(hbTop.y)}" r="${fmt(dotR)}" fill="${ink}" fill-opacity="${opFmt(opStroke * 1.25)}"/>`);
        }
      } else {
        const hbBase = projectPoint([sx + (lbOffsetX < 0 ? -0.10 : 0.10), floorY, 0], camera);
        trackBounds(bounds, [hbBase]);
        backParts.push(`<line x1="${fmt(hbTop.x)}" y1="${fmt(hbTop.y)}" x2="${fmt(hbBase.x)}" y2="${fmt(hbBase.y)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 0.78)}" stroke-width="2.4" stroke-linecap="round"/>`);
        frontParts.push(`<circle cx="${fmt(hbTop.x)}" cy="${fmt(hbTop.y)}" r="${fmt(r)}" fill="${ink}" fill-opacity="${opFmt(opStroke * 1.38)}"/>`);

        // Subtle Low Bar context silhouette beside entry/exit High Bar uprights
        if (lbStations.has(idx)) {
          const lbTop = projectPoint(lbPos, camera);
          const lbBase = projectPoint([sx + lbOffsetX + (lbOffsetX < 0 ? 0.08 : -0.08), floorY, 0], camera);
          const braceH = projectPoint([sx + (lbOffsetX < 0 ? -0.05 : 0.05), 0.92, 0], camera);
          const braceL = projectPoint([sx + lbOffsetX + (lbOffsetX < 0 ? 0.04 : -0.04), 0.76, 0], camera);
          trackBounds(bounds, [lbTop, lbBase]);
          backParts.push(`<line x1="${fmt(braceH.x)}" y1="${fmt(braceH.y)}" x2="${fmt(braceL.x)}" y2="${fmt(braceL.y)}" stroke="${ink}" stroke-opacity="${opFmt(opGuide * 1.15)}" stroke-width="1.5"/>`);
          backParts.push(`<line x1="${fmt(lbTop.x)}" y1="${fmt(lbTop.y)}" x2="${fmt(lbBase.x)}" y2="${fmt(lbBase.y)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 0.56)}" stroke-width="2.1" stroke-linecap="round"/>`);
          backParts.push(`<circle cx="${fmt(lbTop.x)}" cy="${fmt(lbTop.y)}" r="${fmt(r * 0.85)}" fill="${ink}" fill-opacity="${opFmt(opStroke * 0.82)}"/>`);
        }
      }
    });

    if (Array.isArray(cfg.pivotDots)) {
      cfg.pivotDots.forEach((px, di) => {
        const pos = [px, hbY, 0];
        anchors[`dot${di}.highBar`] = pos;
        const p = projectPoint(pos, camera);
        const dotR = r * 0.72;
        const stubBot = projectPoint([px, hbY - 0.24, 0], camera);
        trackBounds(bounds, [
          { x: p.x - dotR - 2, y: p.y - dotR - 2 },
          { x: p.x + dotR + 2, y: p.y + dotR + 2 },
          stubBot,
        ]);
        backParts.push(`<line x1="${fmt(p.x)}" y1="${fmt(p.y + dotR)}" x2="${fmt(stubBot.x)}" y2="${fmt(stubBot.y)}" stroke="${ink}" stroke-opacity="${opFmt(opGuide * 1.1)}" stroke-width="1.25" stroke-linecap="round"/>`);
        frontParts.push(`<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="${fmt(dotR)}" fill="${ink}" fill-opacity="${opFmt(opStroke * 1.25)}"/>`);
      });
    }

    return { anchors, backSvg: backParts.join(''), frontSvg: frontParts.join(''), bounds, occluders: [] };
  }

  const anchors = {
    highBar: [hbX, hbY, 0],
    lowBar: [lbX, lbY, 0],
    floorY: [0, floorY, 0],
  };
  const sbX = cfg.springboardX ?? null;
  if (sbX != null) {
    anchors.springboard = [sbX - 0.08, floorY + 0.21, 0];
    anchors.springboardTail = [sbX - 0.85, floorY, 0];
  }
  extraLowStations.forEach((sx, i) => {
    anchors[`s${i + 1}.lowBar`] = [sx, lbY, 0];
  });

  const backParts = [];
  const frontParts = [];

  // Floor mat
  const allX = [hbX, lbX, ...extraLowStations, ...(sbX != null ? [sbX - 0.95] : []), ...(cfg.floorLeftX != null ? [cfg.floorLeftX] : [])];
  const matL = projectPoint([Math.min(...allX) - 0.85, floorY, 0], camera);
  const matR = projectPoint([Math.max(...allX) + 0.85, floorY, 0], camera);
  trackBounds(bounds, [matL, matR, { x: matL.x, y: matL.y + 7 }]);
  backParts.push(`<rect x="${fmt(matL.x)}" y="${fmt(matL.y)}" width="${fmt(matR.x - matL.x)}" height="7" rx="2" fill="${ink}" fill-opacity="${fmt(opFill * 0.72)}" stroke="${ink}" stroke-opacity="${fmt(opStroke * 0.8)}" stroke-width="1.2"/>`);
  if (sbX != null) {
    backParts.push(drawSpringboard(sbX, floorY, 1, camera, style, bounds));
  }

  // High Bar upright (slight authentic inward base lean)
  const hbTop = projectPoint([hbX, hbY, 0], camera);
  const hbBase = projectPoint([hbX + 0.14, floorY, 0], camera);
  const lbTop = projectPoint([lbX, lbY, 0], camera);
  const lbBase = projectPoint([lbX - 0.12, floorY, 0], camera);
  trackBounds(bounds, [hbTop, hbBase, lbTop, lbBase]);

  // Spreader brace between HB upright and LB upright
  const braceL = projectPoint([hbX + 0.08, 0.95, 0], camera);
  const braceR = projectPoint([lbX - 0.06, 0.78, 0], camera);
  backParts.push(`<line x1="${fmt(braceL.x)}" y1="${fmt(braceL.y)}" x2="${fmt(braceR.x)}" y2="${fmt(braceR.y)}" stroke="${ink}" stroke-opacity="${fmt(opStroke * 0.65)}" stroke-width="2.0"/>`);

  // HB & LB uprights
  backParts.push(`<line x1="${fmt(hbTop.x)}" y1="${fmt(hbTop.y)}" x2="${fmt(hbBase.x)}" y2="${fmt(hbBase.y)}" stroke="${ink}" stroke-opacity="${fmt(opStroke * 0.85)}" stroke-width="3.2" stroke-linecap="round"/>`);
  backParts.push(`<line x1="${fmt(lbTop.x)}" y1="${fmt(lbTop.y)}" x2="${fmt(lbBase.x)}" y2="${fmt(lbBase.y)}" stroke="${ink}" stroke-opacity="${fmt(opStroke * 0.85)}" stroke-width="3.2" stroke-linecap="round"/>`);

  // Subtle guy-wire hints
  const guyL = projectPoint([hbX - 0.55, floorY, 0], camera);
  const guyR = projectPoint([lbX + 0.45, floorY, 0], camera);
  backParts.push(`<line x1="${fmt(hbTop.x)}" y1="${fmt(hbTop.y + 22)}" x2="${fmt(guyL.x)}" y2="${fmt(guyL.y)}" stroke="${ink}" stroke-opacity="${fmt(opGuide * 0.95)}" stroke-width="1.1"/>`);
  backParts.push(`<line x1="${fmt(lbTop.x)}" y1="${fmt(lbTop.y + 18)}" x2="${fmt(guyR.x)}" y2="${fmt(guyR.y)}" stroke="${ink}" stroke-opacity="${fmt(opGuide * 0.95)}" stroke-width="1.1"/>`);

  // Bar cross-sections on top
  frontParts.push(`<circle cx="${fmt(hbTop.x)}" cy="${fmt(hbTop.y)}" r="${fmt(r)}" fill="${ink}" fill-opacity="${fmt(opStroke * 1.4)}"/>`);
  frontParts.push(`<circle cx="${fmt(lbTop.x)}" cy="${fmt(lbTop.y)}" r="${fmt(r)}" fill="${ink}" fill-opacity="${fmt(opStroke * 1.4)}"/>`);

  // Optional extra low-bar stations
  extraLowStations.forEach((sx) => {
    const t = projectPoint([sx, lbY, 0], camera);
    const b = projectPoint([sx - 0.10, floorY, 0], camera);
    trackBounds(bounds, [t, b]);
    backParts.push(`<line x1="${fmt(t.x)}" y1="${fmt(t.y)}" x2="${fmt(b.x)}" y2="${fmt(b.y)}" stroke="${ink}" stroke-opacity="${fmt(opStroke * 0.72)}" stroke-width="2.8" stroke-linecap="round"/>`);
    frontParts.push(`<circle cx="${fmt(t.x)}" cy="${fmt(t.y)}" r="${fmt(r)}" fill="${ink}" fill-opacity="${opFmt(opStroke * 1.35)}"/>`);
  });

  return { anchors, backSvg: backParts.join(''), frontSvg: frontParts.join(''), bounds, occluders: [] };
}

/** Parallel Bars (PB): dual 3/4 rails spanning the movement + uprights & base frame. */
function buildPB(cfg, camera, style) {
  const x0 = cfg.xStart ?? -2.4;
  const x1 = cfg.xEnd ?? 2.4;
  const railY = cfg.railY ?? 1.78;
  const halfGap = cfg.railHalfGap ?? 0.24; // 0.48m between rails
  const floorY = cfg.floorY ?? 0;
  const stations = cfg.stations ?? [0];

  const { stroke: ink, guide: guideInk } = getApparatusPalette(style);
  const opStroke = style.opacity.apparatusStroke;
  const opGuide = style.opacity.apparatusGuide;
  const bounds = emptyBounds();
  const anchors = { floorY: [0, floorY, 0] };

  stations.forEach((sx, idx) => {
    const rL = [sx, railY, -halfGap];
    const rR = [sx, railY, +halfGap];
    const mid = [sx, railY, 0];
    anchors[`s${idx}.pbRailL`] = rL;
    anchors[`s${idx}.pbRailR`] = rR;
    anchors[`s${idx}.pbMid`] = mid;
    if (idx === 0) {
      anchors.pbRailL = rL;
      anchors.pbRailR = rR;
      anchors.pbMid = mid;
    }
  });

  const backParts = [];
  const frontParts = [];

  // Far rail (-Z) & Near rail (+Z)
  const far0 = projectPoint([x0, railY, -halfGap], camera);
  const far1 = projectPoint([x1, railY, -halfGap], camera);
  const near0 = projectPoint([x0, railY, +halfGap], camera);
  const near1 = projectPoint([x1, railY, +halfGap], camera);
  trackBounds(bounds, [far0, far1, near0, near1]);

  // Uprights at ends (optional subtle supports so under-bar swing stays clear)
  if (cfg.showUprights !== false) {
    const uxPositions = cfg.uprightX ?? [x0 + 0.22, x1 - 0.22];
    for (const ux of uxPositions) {
      const fTop = projectPoint([ux, railY, -halfGap], camera);
      const fBot = projectPoint([ux, floorY, -halfGap], camera);
      const nTop = projectPoint([ux, railY, +halfGap], camera);
      const nBot = projectPoint([ux, floorY, +halfGap], camera);
      trackBounds(bounds, [fBot, nBot]);
      backParts.push(`<line x1="${fmt(fTop.x)}" y1="${fmt(fTop.y)}" x2="${fmt(fBot.x)}" y2="${fmt(fBot.y)}" stroke="${guideInk}" stroke-opacity="${opFmt(opGuide * 1.15)}" stroke-width="2.2" stroke-linecap="round"/>`);
      backParts.push(`<line x1="${fmt(nTop.x)}" y1="${fmt(nTop.y)}" x2="${fmt(nBot.x)}" y2="${fmt(nBot.y)}" stroke="${guideInk}" stroke-opacity="${opFmt(opGuide * 1.45)}" stroke-width="2.5" stroke-linecap="round"/>`);
    }
  }

  // Far rail goes behind gymnast; near rail uses true 3D occlusion so limbs between rails pass cleanly BEHIND it
  // while straddled limbs outside the near rail (worldZ >= +halfGap) pass cleanly IN FRONT of it!
  backParts.push(`<line x1="${fmt(far0.x)}" y1="${fmt(far0.y)}" x2="${fmt(far1.x)}" y2="${fmt(far1.y)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 0.72)}" stroke-width="3.2" stroke-linecap="round"/>`);
  const nearRailMarkup = `<line x1="${fmt(near0.x)}" y1="${fmt(near0.y)}" x2="${fmt(near1.x)}" y2="${fmt(near1.y)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 1.15)}" stroke-width="3.6" stroke-linecap="round"/>`;
  const occluders = [];

  if (cfg.railsBehind) {
    backParts.push(nearRailMarkup);
  } else {
    // Draw near rail in backParts + emit crisp 3D occluder strip at zPlane = +halfGap - 0.04
    // so torso/hips/legs between rails (worldZ ~ 0) are cleanly masked by the near rail,
    // while near arms gripping the near rail (worldZ ~ +halfGap) & outside straddle legs render IN FRONT!
    backParts.push(nearRailMarkup);
    const dx = near1.x - near0.x;
    const dy = near1.y - near0.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * 2.2;
    const ny = (dx / len) * 2.2;
    const railQuad = [
      { x: near0.x + nx, y: near0.y + ny },
      { x: near1.x + nx, y: near1.y + ny },
      { x: near1.x - nx, y: near1.y - ny },
      { x: near0.x - nx, y: near0.y - ny },
    ];
    const railD = polyPath(railQuad);
    const railBounds = emptyBounds();
    trackBounds(railBounds, railQuad);
    occluders.push({
      id: 'pb_near_rail',
      d: railD,
      paths: [railD],
      zPlane: halfGap - 0.04,
      bounds: railBounds,
    });
  }

  return { anchors, backSvg: backParts.join(''), frontSvg: frontParts.join(''), bounds, occluders };
}
function drawSpringboard(bx, floorY, dir, camera, style, bounds) {
  const { fill: fillInk, stroke: ink } = getApparatusPalette(style);
  const opFill = style.opacity.apparatusFill;
  const opStroke = style.opacity.apparatusStroke;
  const len = 0.85;
  const h = 0.21;
  // dir = +1 means lip rises toward +X (right); -1 toward -X
  const tail = projectPoint([bx - dir * len, floorY, 0], camera);
  const lip = projectPoint([bx, floorY + h, 0], camera);
  const mid = projectPoint([bx - dir * len * 0.45, floorY + h * 0.82, 0], camera);
  const baseFront = projectPoint([bx - dir * 0.08, floorY, 0], camera);
  const springTop = projectPoint([bx - dir * 0.16, floorY + h * 0.88, 0], camera);
  const springBot = projectPoint([bx - dir * 0.16, floorY, 0], camera);
  trackBounds(bounds, [tail, lip, baseFront]);

  const topCurve = `M${fmt(tail.x)},${fmt(tail.y)} Q${fmt(mid.x)},${fmt(mid.y)} ${fmt(lip.x)},${fmt(lip.y)}`;
  const bodyPoly = `M${fmt(tail.x)},${fmt(tail.y)} Q${fmt(mid.x)},${fmt(mid.y)} ${fmt(lip.x)},${fmt(lip.y)} L${fmt(baseFront.x)},${fmt(baseFront.y)} Z`;
  return [
    `<path d="${bodyPoly}" fill="${fillInk}" fill-opacity="${opFmt(opFill * 0.55)}"/>`,
    `<line x1="${fmt(springTop.x)}" y1="${fmt(springTop.y)}" x2="${fmt(springBot.x)}" y2="${fmt(springBot.y)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 0.9)}" stroke-width="2.4"/>`,
    `<line x1="${fmt(tail.x)}" y1="${fmt(tail.y)}" x2="${fmt(baseFront.x)}" y2="${fmt(baseFront.y)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 0.85)}" stroke-width="1.8" stroke-linecap="round"/>`,
    `<path d="${topCurve}" fill="none" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 1.2)}" stroke-width="3.0" stroke-linecap="round"/>`,
  ].join('');
}

/** Balance Beam (BB): supports 'end' (mount end-on cross-section stations) or 'side' (full horizontal beam). */
function buildBB(cfg, camera, style) {
  const view = cfg.view ?? 'end';
  const beamY = cfg.beamY ?? 1.25;
  const floorY = cfg.floorY ?? 0;
  const { fill: fillInk, stroke: ink } = getApparatusPalette(style);
  const opFill = style.opacity.apparatusFill;
  const opStroke = style.opacity.apparatusStroke;
  const bounds = emptyBounds();
  const anchors = { floorY: [0, floorY, 0] };
  const backParts = [];
  const solidBounds = [];
  const occluders = [];

  if (view === 'end') {
    const stations = cfg.stations ?? [0.6];
    const sbX = cfg.springboardX;
    const allX = sbX != null ? [sbX - 0.95, ...stations] : stations;
    const matL = projectPoint([Math.min(...allX) - 0.35, floorY, 0], camera);
    const matR = projectPoint([Math.max(...allX) + 0.55, floorY, 0], camera);
    trackBounds(bounds, [matL, matR, { x: matL.x, y: matL.y + 8 }]);
    backParts.push(`<rect x="${fmt(matL.x)}" y="${fmt(matL.y)}" width="${fmt(matR.x - matL.x)}" height="8" rx="2" fill="${fillInk}" fill-opacity="${opFmt(opFill * 0.72)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 0.85)}" stroke-width="1.3"/>`);

    if (sbX != null) {
      anchors.springboard = [sbX - 0.08, floorY + 0.21, 0];
      backParts.push(drawSpringboard(sbX, floorY, 1, camera, style, bounds));
    }

    stations.forEach((sx, idx) => {
      const topPos = [sx, beamY, 0];
      anchors[`s${idx}.beamTop`] = topPos;
      if (idx === 0) anchors.beamTop = topPos;

      // End-on beam profile (rounded rectangular top cap 0.14w x 0.18h + central vertical leg)
      const tl = projectPoint([sx - 0.075, beamY, 0], camera);
      const br = projectPoint([sx + 0.075, beamY - 0.19, 0], camera);
      const legT = projectPoint([sx, beamY - 0.19, 0], camera);
      const legB = projectPoint([sx, floorY, 0], camera);
      trackBounds(bounds, [tl, br, legB]);

      backParts.push(`<line x1="${fmt(legT.x)}" y1="${fmt(legT.y)}" x2="${fmt(legB.x)}" y2="${fmt(legB.y)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 0.95)}" stroke-width="4.2" stroke-linecap="butt"/>`);
      backParts.push(`<rect x="${fmt(tl.x)}" y="${fmt(tl.y)}" width="${fmt(br.x - tl.x)}" height="${fmt(br.y - tl.y)}" rx="3" fill="${fillInk}" fill-opacity="${opFmt(opFill * 1.15)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 1.15)}" stroke-width="1.5"/>`);
      solidBounds.push({
        id: `bb_end_${idx}`,
        minX: sx - 0.068,
        maxX: sx + 0.068,
        minY: beamY - 0.19,
        maxY: beamY - 0.03,
        minZ: -0.45,
        maxZ: 0.45,
      });
    });
  } else {
    // Side view long balance beam
    const x0 = cfg.xStart ?? -2.2;
    const x1 = cfg.xEnd ?? 2.2;
    anchors.beamTop = [0, beamY, 0];
    if (Array.isArray(cfg.stations)) {
      cfg.stations.forEach((sx, i) => { anchors[`s${i}.beamTop`] = [sx, beamY, 0]; });
    }
    const tl = projectPoint([x0, beamY, 0], camera);
    const br = projectPoint([x1, beamY - 0.16, 0], camera);
    const l1t = projectPoint([x0 + 0.35, beamY - 0.16, 0], camera);
    const l1b = projectPoint([x0 + 0.35, floorY, 0], camera);
    const l2t = projectPoint([x1 - 0.35, beamY - 0.16, 0], camera);
    const l2b = projectPoint([x1 - 0.35, floorY, 0], camera);
    trackBounds(bounds, [tl, br, l1b, l2b]);
    const beamQuad = [
      { x: tl.x, y: tl.y },
      { x: br.x, y: tl.y },
      { x: br.x, y: br.y },
      { x: tl.x, y: br.y },
    ];
    const beamD = polyPath(beamQuad);
    const beamBoxBounds = emptyBounds();
    trackBounds(beamBoxBounds, beamQuad);
    occluders.push({
      id: 'bb_side',
      d: beamD,
      paths: [beamD],
      zPlane: -0.02,
      bounds: beamBoxBounds,
    });
    backParts.push(`<line x1="${fmt(l1t.x)}" y1="${fmt(l1t.y)}" x2="${fmt(l1b.x)}" y2="${fmt(l1b.y)}" stroke="${ink}" stroke-opacity="${fmt(opStroke * 0.85)}" stroke-width="4.2"/>`);
    backParts.push(`<line x1="${fmt(l2t.x)}" y1="${fmt(l2t.y)}" x2="${fmt(l2b.x)}" y2="${fmt(l2b.y)}" stroke="${ink}" stroke-opacity="${fmt(opStroke * 0.85)}" stroke-width="4.2"/>`);
    backParts.push(`<rect x="${fmt(tl.x)}" y="${fmt(tl.y)}" width="${fmt(br.x - tl.x)}" height="${fmt(br.y - tl.y)}" rx="3" fill="${fillInk}" fill-opacity="${opFmt(opFill * 1.05)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 1.1)}" stroke-width="1.5"/>`);
    solidBounds.push({
      id: 'bb_side',
      minX: x0,
      maxX: x1,
      minY: beamY - 0.16,
      maxY: beamY - 0.03,
      minZ: -0.055,
      maxZ: 0.055,
    });
  }

  return { anchors, backSvg: backParts.join(''), frontSvg: '', bounds, occluders, solidBounds };
}

/** Vault (VT): runway, springboard, iconic curved vaulting table, and landing mat. */
function buildVT(cfg, camera, style) {
  const floorY = cfg.floorY ?? 0;
  const sbX = cfg.springboardX ?? -1.55;
  const tableX = cfg.tableX ?? -0.15;
  const tableY = cfg.tableY ?? 1.25;
  const matX0 = cfg.matStart ?? 0.85;
  const matX1 = cfg.matEnd ?? 3.65;
  const matH = 0.14;

  const { fill: fillInk, stroke: ink } = getApparatusPalette(style);
  const opFill = style.opacity.apparatusFill;
  const opStroke = style.opacity.apparatusStroke;
  const bounds = emptyBounds();

  const anchors = {
    floorY: [0, floorY, 0],
    springboard: [sbX - 0.08, floorY + 0.21, 0],
    springboardTail: [sbX - 0.85, floorY, 0],
    vaultTable: [tableX + 0.05, tableY, 0],
    landingMat: [(matX0 + matX1) / 2, floorY + matH, 0],
  };

  const backParts = [];

  // Runway line (extends comfortably ahead of round-off hand placement before springboard)
  const runL = projectPoint([sbX - 1.55, floorY, 0], camera);
  const runR = projectPoint([matX0, floorY, 0], camera);
  trackBounds(bounds, [runL, runR]);
  backParts.push(`<line x1="${fmt(runL.x)}" y1="${fmt(runL.y)}" x2="${fmt(runR.x)}" y2="${fmt(runR.y)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 0.85)}" stroke-width="1.8" stroke-linecap="round"/>`);

  // Springboard
  backParts.push(drawSpringboard(sbX, floorY, 1, camera, style, bounds));

  // Modern Vaulting Table (curved front tongue + flat rear push deck + central column + base)
  const colT = projectPoint([tableX + 0.10, tableY - 0.24, 0], camera);
  const colB = projectPoint([tableX + 0.10, floorY, 0], camera);
  const baseL = projectPoint([tableX - 0.30, floorY, 0], camera);
  const baseR = projectPoint([tableX + 0.48, floorY, 0], camera);

  // Sculpted tongue silhouette in 3D world coords
  const pRearTop = projectPoint([tableX + 0.44, tableY + 0.02, 0], camera);
  const pMidTop = projectPoint([tableX - 0.04, tableY - 0.01, 0], camera);
  const pNose = projectPoint([tableX - 0.42, tableY - 0.30, 0], camera);
  const pUnder = projectPoint([tableX - 0.26, tableY - 0.36, 0], camera);
  const pBelly = projectPoint([tableX + 0.02, tableY - 0.22, 0], camera);
  const pRearBot = projectPoint([tableX + 0.42, tableY - 0.20, 0], camera);
  trackBounds(bounds, [colB, baseL, baseR, pRearTop, pMidTop, pNose, pUnder, pRearBot]);

  // Pedestal column & base
  backParts.push(`<line x1="${fmt(colT.x)}" y1="${fmt(colT.y)}" x2="${fmt(colB.x)}" y2="${fmt(colB.y)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 0.95)}" stroke-width="7.5" stroke-linecap="butt"/>`);
  backParts.push(`<line x1="${fmt(baseL.x)}" y1="${fmt(baseL.y)}" x2="${fmt(baseR.x)}" y2="${fmt(baseR.y)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 1.05)}" stroke-width="3.0" stroke-linecap="round"/>`);

  // Vault tongue body
  const tongueD = [
    `M${fmt(pRearTop.x)},${fmt(pRearTop.y)}`,
    `L${fmt(pMidTop.x)},${fmt(pMidTop.y)}`,
    `Q${fmt(pNose.x - 4)},${fmt(pMidTop.y + 4)} ${fmt(pNose.x)},${fmt(pNose.y)}`,
    `Q${fmt(pNose.x + 2)},${fmt(pUnder.y + 4)} ${fmt(pUnder.x)},${fmt(pUnder.y)}`,
    `Q${fmt(pBelly.x - 10)},${fmt(pBelly.y - 4)} ${fmt(pBelly.x)},${fmt(pBelly.y)}`,
    `L${fmt(pRearBot.x)},${fmt(pRearBot.y)}`,
    `Q${fmt(pRearTop.x + 4)},${fmt((pRearTop.y + pRearBot.y) / 2)} ${fmt(pRearTop.x)},${fmt(pRearTop.y)} Z`,
  ].join(' ');
  backParts.push(`<path d="${tongueD}" fill="${fillInk}" fill-opacity="${opFmt(opFill * 1.15)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 1.2)}" stroke-width="1.6" stroke-linejoin="round"/>`);

  // Landing mat
  const mTL = projectPoint([matX0, floorY + matH, 0], camera);
  const mBR = projectPoint([matX1, floorY, 0], camera);
  trackBounds(bounds, [mTL, mBR]);
  backParts.push(`<rect x="${fmt(mTL.x)}" y="${fmt(mTL.y)}" width="${fmt(mBR.x - mTL.x)}" height="${fmt(mBR.y - mTL.y)}" rx="3" fill="${fillInk}" fill-opacity="${opFmt(opFill * 0.85)}" stroke="${ink}" stroke-opacity="${opFmt(opStroke * 0.95)}" stroke-width="1.5"/>`);

  const solidBounds = [
    {
      id: 'vt_table_body',
      minX: tableX - 0.36,
      maxX: tableX + 0.42,
      minY: tableY - 0.24,
      maxY: tableY - 0.035,
      minZ: -0.47,
      maxZ: 0.47,
    },
    {
      id: 'vt_pedestal',
      minX: tableX - 0.01,
      maxX: tableX + 0.21,
      minY: floorY + 0.02,
      maxY: tableY - 0.22,
      minZ: -0.14,
      maxZ: 0.14,
    },
  ];

  return { anchors, backSvg: backParts.join(''), frontSvg: '', bounds, solidBounds };
}

/** Dispatch builder for any of the 8 FIG apparatus. */
export function buildApparatus(apparatusSpec, camera, styleConfig) {
  const type = String(apparatusSpec?.type ?? 'FX').toUpperCase();
  const cfg = apparatusSpec ?? {};
  switch (type) {
    case 'FX': return buildFX(cfg, camera, styleConfig);
    case 'PH': return buildPH(cfg, camera, styleConfig);
    case 'SR': return buildSR(cfg, camera, styleConfig);
    case 'HB': return buildHB(cfg, camera, styleConfig);
    case 'UB': return buildUB(cfg, camera, styleConfig);
    case 'PB': return buildPB(cfg, camera, styleConfig);
    case 'BB': return buildBB(cfg, camera, styleConfig);
    case 'VT': return buildVT(cfg, camera, styleConfig);
    default: return buildFX(cfg, camera, styleConfig);
  }
}
