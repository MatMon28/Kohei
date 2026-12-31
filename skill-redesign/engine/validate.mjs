/**
 * Kohei Skill Graphics Redesign — Automated Biomechanical, Physics Continuity & SVG Validator (v2)
 *
 * Checks every skill spec and rendered SVG for:
 *   1. Schema completeness & `extends` / kinematic `segments` / multi-row resolution
 *   2. IK pin accuracy (all pinned hands/feet within tight tolerance of apparatus anchors)
 *   3. Anatomical joint sanity (no inverted elbows/knees, intact bone lengths, finite coords)
 *   4. Bounding-box framing & unintended phase-to-phase torso collisions
 *   5. `.kh-mono-mask` alpha-only safety (zero opaque white or colored fills/strokes outside <mask>)
 *   6. Semantic parity vs. public/data/cop-{mag,wag}-2025.json (twist/turn & hold cues)
 *   7. v2 Physics Continuity & Density checks (enforced strictly on engineVersion >= 2):
 *      - Minimum frame density (dynamic >= 5, multi-phase VT/HB/UB/PB/FX >= 6, PH >= 5 per variation)
 *      - Monotonic sagittal pitch progression matching declared CW/CCW somersault direction
 *      - Facing / twist continuity (rejects unmotivated > 75° twist jumps without declared active twist)
 *      - PH free-hand clearance sanity (lifted hands stay realistically close to pommel, never overhead)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dist3, dot3, getBodyFacing, norm3, sub3 } from './skeleton.mjs';
import { resolveSkillSpec } from './resolve.mjs';
import { renderSkillSvg } from './renderer.mjs';
import { loadProjectAssets } from './render-cli.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const redesignRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(redesignRoot, '..');

const IK_MAX_ERROR = 0.025; // world units (~2.2px at scale=90)
const BONE_TOL = 0.015;
const STRAIGHT_ARM_MAX_ELBOW_DEG = 18; // hard straight-arm ceiling for pinned supporting/hanging hands
const STRAIGHT_LEG_MAX_KNEE_DEG = 18; // hard straight-leg ceiling for straight-leg elements (sole circles, giants, levers, splits, etc.)
const MAX_UNMOTIVATED_TWIST_STEP = 75; // degrees
const PH_MAX_FREE_HAND_ABOVE_POMMEL = 0.42; // meters above pommel height (never overhead!)

/** 3D segment-vs-AABB slab intersection (returns true if segment [a,b] passes through solid box). */
function segIntersectsAABB(a, b, box) {
  let tmin = 0;
  let tmax = 1;
  const axes = [
    [a[0], b[0], box.minX, box.maxX],
    [a[1], b[1], box.minY, box.maxY],
    [a[2], b[2], box.minZ, box.maxZ],
  ];
  for (const [a0, b0, lo, hi] of axes) {
    const d = b0 - a0;
    if (Math.abs(d) < 1e-8) {
      if (a0 < lo || a0 > hi) return false;
    } else {
      let t1 = (lo - a0) / d;
      let t2 = (hi - a0) / d;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return false;
    }
  }
  return tmax >= 0 && tmin <= 1;
}

function loadCatalogIndex() {
  const index = new Map();
  for (const file of ['public/data/cop-mag-2025.json', 'public/data/cop-wag-2025.json']) {
    const fp = path.join(repoRoot, file);
    if (!fs.existsSync(fp)) continue;
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
    const list = Array.isArray(parsed) ? parsed : (parsed.skills ?? []);
    for (const item of list) index.set(item.id, item);
  }
  return index;
}

/**
 * Validate rendered SVG structure and color rules.
 * - Monochrome presets (`maskCompatible !== false` / no `data-render-mode="multicolor"`):
 *   strict `.kh-mono-mask` alpha-only rule (`#000` only outside `<mask>`).
 * - Multi-color presets (`maskCompatible === false` or `data-render-mode="multicolor"`):
 *   verify all fills/strokes belong to the active preset's allow-listed palette.
 */
export function validateMonoMaskSvg(svg, styleConfig = null) {
  const errors = [];
  if (!svg.includes('<svg') || !svg.includes('viewBox=')) {
    errors.push('Missing <svg> root or viewBox attribute');
    return errors;
  }

  const isMultiColor = styleConfig?.maskCompatible === false || /data-render-mode="multicolor"/.test(svg);
  const outsideMasks = svg.replace(/<mask\b[\s\S]*?<\/mask>/gi, '');

  if (isMultiColor) {
    const allowed = new Set(['none', 'currentcolor', 'transparent', '#000', '#000000', 'black']);
    const colors = styleConfig?.colors ?? {};
    for (const val of Object.values(colors)) {
      if (typeof val === 'string') allowed.add(val.trim().toLowerCase());
    }
    if (styleConfig?.inkColor) allowed.add(String(styleConfig.inkColor).trim().toLowerCase());

    const attrRe = /\b(fill|stroke)\s*=\s*"([^"]+)"/gi;
    let m;
    while ((m = attrRe.exec(outsideMasks)) !== null) {
      const val = m[2].trim().toLowerCase();
      if (!allowed.has(val)) {
        errors.push(`Disallowed ${m[1]}="${m[2]}" outside <mask> (not in active multi-color preset palette)`);
      }
    }
    const styleRe = /(?:^|[;{\s])(fill|stroke)\s*:\s*([^;}"']+)/gi;
    const styleBlocks = [...outsideMasks.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)];
    for (const sb of styleBlocks) {
      // Mask-only helper classes (.w backdrop, .z/.a/.g/.i cutout helpers) never paint outside <mask>
      const cssBody = sb[1].replace(/\.[wzgai]\s*\{[^}]*\}/g, '');
      let sm;
      while ((sm = styleRe.exec(cssBody)) !== null) {
        const val = sm[2].trim().toLowerCase();
        if (!allowed.has(val)) {
          errors.push(`Disallowed CSS ${sm[1]}:${sm[2].trim()} in <style> (not in active multi-color preset palette)`);
        }
      }
    }
  } else {
    const attrRe = /\b(fill|stroke)\s*=\s*"([^"]+)"/gi;
    let m;
    while ((m = attrRe.exec(outsideMasks)) !== null) {
      const val = m[2].trim().toLowerCase();
      if (val === 'none' || val === '#000' || val === '#000000' || val === 'black' || val === 'currentcolor') {
        continue;
      }
      errors.push(`Disallowed ${m[1]}="${m[2]}" outside <mask> (violates .kh-mono-mask alpha-only rule)`);
    }
  }

  if (/\b(NaN|Infinity)\b/.test(svg)) {
    errors.push('SVG contains NaN or Infinity coordinate');
  }

  const allIds = new Set();
  const maskIds = new Set();
  for (const mm of svg.matchAll(/\bid="([^"]+)"/g)) {
    if (allIds.has(mm[1])) errors.push(`Duplicate SVG id="${mm[1]}"`);
    allIds.add(mm[1]);
  }
  for (const mm of svg.matchAll(/<mask\b[^>]*\bid="([^"]+)"/g)) {
    maskIds.add(mm[1]);
  }
  for (const ref of svg.matchAll(/mask="url\(#([^)]+)\)"/g)) {
    if (!maskIds.has(ref[1])) errors.push(`Broken mask reference url(#${ref[1]})`);
  }
  for (const uref of svg.matchAll(/<use\b[^>]*\bhref="#([^"]+)"/g)) {
    if (!allIds.has(uref[1])) errors.push(`Broken <use> reference href="#${uref[1]}"`);
  }

  return errors;
}

/** Check semantic parity between CoP catalog nameEn and twistArrow / holdBadge arrows. */
function checkSemanticParity(resolved, catalogEntry) {
  const errors = [];
  const warnings = [];
  if (!catalogEntry) {
    errors.push(`Skill ID "${resolved.id}" not found in public/data/cop-{mag,wag}-2025.json`);
    return { errors, warnings };
  }

  const name = catalogEntry.nameEn ?? '';
  const arrows = resolved.arrows ?? [];

  const primaryClause = name
    .split(/,?\s+also\s+with\b/i)[0]
    .replace(/\([^)]*\b(?:leg separation|split|straddle|arch|cuervo|tsukahara|kasamatsu|pak|nabieva|derwael|biles|dos santos)[^)]*\)/gi, '')
    .replace(/\b180°\s+split\b/gi, '');
  const needsTwist = /\b(1\/2|1\/1|3\/2|2\/1|5\/2|3\/1)\s*(turn|twist|spindle)\b|\b(180|360|540|720)\s*°\s*(turn|twist|spindle)/i.test(primaryClause);
  const hasTwistArrow = arrows.some((a) => a.type === 'twistArrow');
  if (needsTwist && !hasTwistArrow) {
    errors.push(`Primary CoP name "${primaryClause}" requires a twistArrow, but none found`);
  }

  if (hasTwistArrow) {
    const twistArrows = arrows.filter((a) => a.type === 'twistArrow');
    if (/3\/2\s*(turn|twist)|540°/i.test(primaryClause)) {
      if (!twistArrows.some((a) => /3\/2|1\s*½|540/.test(String(a.turns ?? a.label ?? '')))) {
        errors.push(`Expected 3/2 / 540° twistArrow label for "${primaryClause}"`);
      }
    } else if (/2\/1\s*(turn|twist)|720°/i.test(primaryClause)) {
      if (!twistArrows.some((a) => /2\/1|720/.test(String(a.turns ?? a.label ?? '')))) {
        errors.push(`Expected 2/1 / 720° twistArrow label for "${primaryClause}"`);
      }
    } else if (/1\/2\s*(turn|twist|spindle)|180°/i.test(primaryClause)) {
      if (!twistArrows.some((a) => /½|1\/2|180/.test(String(a.turns ?? a.label ?? '')))) {
        errors.push(`Expected ½ / 180° twistArrow label for "${primaryClause}"`);
      }
    } else if (/1\/1\s*(turn|twist|spindle)|360°/i.test(primaryClause)) {
      if (!twistArrows.some((a) => /1\/1|360/.test(String(a.turns ?? a.label ?? '')))) {
        errors.push(`Expected 1/1 / 360° twistArrow label for "${primaryClause}"`);
      }
    }
  }

  const needsHold = /\(\s*2\s*s\.?\s*\)|\b2\s*s\./i.test(name);
  const hasHoldBadge = arrows.some((a) => a.type === 'holdBadge');
  if (needsHold && !hasHoldBadge) {
    errors.push(`CoP name "${name}" requires a holdBadge (2s), but none found`);
  }

  return { errors, warnings };
}

/**
 * v2 Physics Continuity & CoP-Density Validation on a single track (row).
 */
function checkTrackKinematics(trackPhases, trackSkeletons, { appCode, isStatic, rowLabel = '' }) {
  const errors = [];
  const pfx = rowLabel ? `[${rowLabel}] ` : '';

  // 1. Minimum frame density check (v3.2 CoP-matched: >= 3 dynamic, >= 4 PH)
  if (!isStatic) {
    const minFrames = appCode === 'PH' ? 4 : 3;
    if (trackPhases.length < minFrames) {
      errors.push(`${pfx}Insufficient CoP frame density: ${trackPhases.length} phase(s), requires >= ${minFrames} for ${appCode}`);
    }
  }

  // 2. Kinematic pitch progression, swing->flight momentum gate & 3. Facing/twist continuity
  for (let i = 1; i < trackPhases.length; i += 1) {
    const prev = trackPhases[i - 1];
    const cur = trackPhases[i];
    const kPrev = prev._kinematic ?? {};
    const kCur = cur._kinematic ?? {};

    // v3.2 Guardrail: Reject BarSwingSegment -> ParabolicFlightSegment angular-momentum reversals
    // unless explicitly tagged as a counter-rotation release (e.g., tkatchev / jaeger).
    if (kPrev.segmentType === 'BarSwingSegment' && kCur.segmentType === 'ParabolicFlightSegment') {
      const dPrev = kPrev.somersaultDir;
      const dCur = kCur.somersaultDir;
      if (['CW', 'CCW'].includes(dPrev) && ['CW', 'CCW'].includes(dCur) && dPrev !== dCur) {
        const isCounterAllowed = Boolean(kCur.counterRotationRelease || kPrev.counterRotationRelease || cur.counterRotationRelease);
        if (!isCounterAllowed) {
          errors.push(
            `${pfx}Phase ${i - 1}->${i}: swing->flight angular momentum reversal (${dPrev} swing -> ${dCur} flight) — fix BarSwingSegment rotation/twist or tag counterRotationRelease: true (tkatchev/jaeger)`,
          );
        }
      }
    }

    // Pitch direction continuity within same segment or consecutive matching direction
    const sameSegment = kPrev.segmentIndex != null && kPrev.segmentIndex === kCur.segmentIndex;
    const sameDir = kPrev.somersaultDir && kPrev.somersaultDir === kCur.somersaultDir && ['CW', 'CCW'].includes(kCur.somersaultDir);
    if (sameSegment || sameDir) {
      const dp = (cur.pitch ?? 0) - (prev.pitch ?? 0);
      if (kCur.somersaultDir === 'CW' && dp < -2.5) {
        errors.push(`${pfx}Phase ${i - 1}->${i}: backwards pitch reversal (${prev.pitch}° -> ${cur.pitch}°, expected CW)`);
      }
      if (kCur.somersaultDir === 'CCW' && dp > 2.5) {
        errors.push(`${pfx}Phase ${i - 1}->${i}: backwards pitch reversal (${prev.pitch}° -> ${cur.pitch}°, expected CCW)`);
      }
      if (kCur.segmentType === 'ParabolicFlightSegment' && Math.abs(dp) > 210) {
        errors.push(`${pfx}Phase ${i - 1}->${i}: excessive single-step flight rotation (${dp.toFixed(1)}°)`);
      }
    }

    // Facing / twist continuity
    const dt = (cur.twist ?? 0) - (prev.twist ?? 0);
    const activeTwist = (kCur.activeTwistDeg && Math.abs(kCur.activeTwistDeg) > 1)
      ? kCur.activeTwistDeg
      : ((kPrev.activeTwistDeg && Math.abs(kPrev.activeTwistDeg) > 1) ? kPrev.activeTwistDeg : 0);

    if (!activeTwist) {
      if (Math.abs(dt) > MAX_UNMOTIVATED_TWIST_STEP) {
        errors.push(`${pfx}Phase ${i - 1}->${i}: unmotivated facing/twist jump (${prev.twist}° -> ${cur.twist}°, delta ${dt.toFixed(1)}° > ${MAX_UNMOTIVATED_TWIST_STEP}°)`);
      }
    } else {
      // Active twist must progress monotonically in declared sign and not teleport > 150° in one frame
      const sign = activeTwist >= 0 ? 1 : -1;
      if (dt * sign < -3) {
        errors.push(`${pfx}Phase ${i - 1}->${i}: twist direction reversed (${prev.twist}° -> ${cur.twist}°, declared ${activeTwist}°)`);
      }
      if (Math.abs(dt) > 150) {
        errors.push(`${pfx}Phase ${i - 1}->${i}: twist step too large (${dt.toFixed(1)}° in one frame)`);
      }
    }
  }

  // 4. PH free-hand sanity check (lifted hands stay low near pommel, NEVER overhead!)
  if (appCode === 'PH') {
    trackPhases.forEach((ph, idx) => {
      const skel = trackSkeletons[idx];
      const kin = ph._kinematic ?? {};
      const pomY = kin.pommelY ?? 1.27;
      const freeSide = kin.freeHandSide;
      if (freeSide) {
        const arm = freeSide === 'lHand' ? skel.lArm : skel.rArm;
        const handY = arm.gripPos[1];
        const shoulderY = arm.shoulder[1];
        if (handY > pomY + PH_MAX_FREE_HAND_ABOVE_POMMEL) {
          errors.push(`${pfx}Phase ${idx}: PH free ${freeSide} too high (${handY.toFixed(2)}m > pommel+${PH_MAX_FREE_HAND_ABOVE_POMMEL}m)`);
        }
        if (handY > shoulderY + 0.08) {
          errors.push(`${pfx}Phase ${idx}: PH free ${freeSide} raised overhead (${handY.toFixed(2)}m > shoulder ${shoulderY.toFixed(2)}m)`);
        }
        if (handY < pomY - 0.14) {
          errors.push(`${pfx}Phase ${idx}: PH free ${freeSide} clipped below pommel height (${handY.toFixed(2)}m)`);
        }
      }
    });
  }

  return errors;
}

/** v3 Biomechanical & Semantic Fact-Sheet Checks (supine/prone, upper-arm hang, sole-circle, apparatus, row parity). */
function checkBiomechanicalSemantics(resolved, rendered, catalogEntry, factSheet = null) {
  const errors = [];
  const warnings = [];
  const name = (catalogEntry?.nameEn ?? resolved.nameEn ?? '').toLowerCase();
  const appCode = String(resolved.apparatus ?? '').toUpperCase();

  // 1. Apparatus parity: UB skills must NEVER masquerade as MAG HB without Low Bar context
  if (appCode === 'UB') {
    const tracks = Array.isArray(resolved.rows) && resolved.rows.length > 0 ? resolved.rows : [resolved];
    tracks.forEach((tr, ri) => {
      const rigType = String(tr.rig?.type ?? '').toUpperCase();
      if (rigType !== 'UB') {
        errors.push(`Row ${ri}: UB skill uses rig.type="${rigType}" instead of "UB" (must include UB Low Bar or showLowBarContext: true)`);
      }
    });
  }

  // 2. Supine vs Prone chest polarity on horizontal SR/FX/PB strength holds
  const finalPoseName = name
    .replace(/^from\s+[^,]+,\s*/i, '')
    .replace(/\s+(?:from|through|via)\s+.+$/i, '');
  const needsSupine = /\b(inverted swallow|victorian|front lever)\b/i.test(finalPoseName);
  const needsProne = !needsSupine && /\b(swallow|maltese|planche|back lever)\b/i.test(finalPoseName);
  if ((needsSupine || needsProne) && rendered.skeletons.length > 0) {
    const lastSkel = rendered.skeletons[rendered.skeletons.length - 1];
    const facing = getBodyFacing(lastSkel);
    if (needsSupine && facing.chest[1] <= 0.55) {
      errors.push(`Supine hold required for "${resolved.nameEn}", but final hold chest.y=${facing.chest[1].toFixed(2)} (expected > +0.55; set facing: "supine" or inverted_swallow pose)`);
    }
    if (needsProne && facing.chest[1] >= -0.55) {
      errors.push(`Prone hold required for "${resolved.nameEn}", but final hold chest.y=${facing.chest[1].toFixed(2)} (expected < -0.55; set facing: "prone" or maltese/planche pose)`);
    }
  }

  // 3. PB "to upper arm hang" / "to upper arm" check
  if (appCode === 'PB' && /\bto upper arm(\s+hang)?\b/i.test(name) && rendered.skeletons.length > 0) {
    const lastSkel = rendered.skeletons[rendered.skeletons.length - 1];
    const railY = resolved.rig?.railY ?? resolved.rows?.[0]?.rig?.railY ?? 1.78;
    if (lastSkel.pelvis[1] > railY - 0.08) {
      errors.push(`"to upper arm hang" requires final pelvis below railY (${railY.toFixed(2)}m), got pelvis.y=${lastSkel.pelvis[1].toFixed(2)}m (use PbSwingSegment mode="upper-arm" or pins.lUpperArm/rUpperArm)`);
    }
    if (Math.abs(lastSkel.thorax[1] - railY) > 0.34) {
      errors.push(`"to upper arm hang" requires final shoulders near railY (${railY.toFixed(2)}m), got thorax.y=${lastSkel.thorax[1].toFixed(2)}m`);
    }
    const minElbowY = Math.min(lastSkel.lArm.elbow[1], lastSkel.rArm.elbow[1]);
    if (minElbowY < railY - 0.16) {
      errors.push(`"to upper arm hang" requires upper arms/elbows resting on rails (>= ${(railY - 0.16).toFixed(2)}m), got elbow.y=${minElbowY.toFixed(2)}m (use pins.lUpperArm/rUpperArm or PbSwingSegment mode="upper-arm")`);
    }
  }

  // 4. UB/HB "sole circle" / "toe-on" check: entry swing must bring feet onto the bar (<= 0.18m)
  if ((appCode === 'UB' || appCode === 'HB') && /\b(sole circle|toe-on|toe on)\b/i.test(name)) {
    const tracks = Array.isArray(rendered.rows) && rendered.rows.length > 0 ? rendered.rows : [{ skeletons: rendered.skeletons, apparatus: rendered.apparatus }];
    tracks.forEach((tr, ri) => {
      const anchors = tr.apparatus?.anchors ?? {};
      const barAnchors = Object.entries(anchors)
        .filter(([k]) => /highBar|lowBar/i.test(k))
        .map(([, v]) => v);
      if (barAnchors.length === 0) return;
      let minFootDist = Infinity;
      for (const skel of tr.skeletons) {
        for (const barP of barAnchors) {
          minFootDist = Math.min(minFootDist, dist3(skel.lLeg.solePos, barP), dist3(skel.rLeg.solePos, barP));
        }
      }
      if (minFootDist > 0.18) {
        errors.push(`Row ${ri}: "${resolved.nameEn}" requires feet on bar (sole circle / toe-on), closest foot was ${minFootDist.toFixed(2)}m from bar (expected <= 0.18m; use BarSwingSegment contact="sole-circle")`);
      }
    });
  }

  // 5. Optional ReferenceFactSheet parity (variation row count & BB apparatus view)
  if (factSheet && typeof factSheet === 'object') {
    const expectedRows = Array.isArray(factSheet.variationRows)
      ? factSheet.variationRows.length
      : (typeof factSheet.rowCount === 'number' ? factSheet.rowCount : null);
    const actualRows = resolved.rows?.length ?? 1;
    if (expectedRows != null && expectedRows >= 1 && actualRows !== expectedRows) {
      errors.push(`Fact-sheet row parity mismatch: spec has ${actualRows} row(s), ReferenceFactSheet specifies ${expectedRows} variation row(s)`);
    }
    if (appCode === 'BB' && factSheet.apparatusView) {
      const expectedView = /end/i.test(factSheet.apparatusView) ? 'end' : (/side/i.test(factSheet.apparatusView) ? 'side' : null);
      const actualView = resolved.rig?.view ?? resolved.rows?.[0]?.rig?.view ?? 'end';
      if (expectedView && actualView !== expectedView) {
        errors.push(`Fact-sheet BB view mismatch: spec uses rig.view="${actualView}", ReferenceFactSheet specifies "${factSheet.apparatusView}"`);
      }
    }
  }

  return { errors, warnings };
}

export function validateSkill(rawSkill, { families, poses, styleConfig, catalogIndex, outDir, factSheet = null }) {
  const errors = [];
  const warnings = [];

  for (const field of ['id', 'discipline', 'apparatus', 'nameEn']) {
    if (!rawSkill[field]) errors.push(`Missing required field "${field}"`);
  }

  let resolved;
  try {
    resolved = resolveSkillSpec(rawSkill, { families, poses, styleConfig });
  } catch (err) {
    return { id: rawSkill.id ?? 'unknown', engineVersion: 1, errors: [`Resolution failed: ${err.message}`], warnings };
  }

  if (!Array.isArray(resolved.phases) || resolved.phases.length === 0) {
    errors.push('Resolved spec has zero phases');
    return { id: resolved.id, engineVersion: resolved.engineVersion ?? 1, errors, warnings };
  }

  const rendered = renderSkillSvg(resolved, styleConfig);
  const svgPath = path.join(outDir, `${resolved.id}.svg`);
  const diskSvg = fs.existsSync(svgPath) ? fs.readFileSync(svgPath, 'utf8') : null;
  if (!diskSvg) {
    errors.push(`Rendered SVG missing on disk at ${path.relative(repoRoot, svgPath)} (run render-cli.mjs first)`);
  } else if (diskSvg !== rendered.svg) {
    warnings.push('Disk SVG differs from fresh render (re-run render-cli.mjs)');
  }

  // 2. IK pin accuracy & 3. Anatomical joint sanity
  rendered.skeletons.forEach((skel, idx) => {
    const p = skel.props;
    const joints = [
      skel.pelvis, skel.lumbar, skel.thorax, skel.headCenter,
      skel.lArm.shoulder, skel.lArm.elbow, skel.lArm.wrist,
      skel.rArm.shoulder, skel.rArm.elbow, skel.rArm.wrist,
      skel.lLeg.hip, skel.lLeg.knee, skel.lLeg.ankle,
      skel.rLeg.hip, skel.rLeg.knee, skel.rLeg.ankle,
    ];
    for (const j of joints) {
      if (!j.every(Number.isFinite)) errors.push(`Phase ${idx}: non-finite joint coordinate`);
    }

    const checkBone = (name, a, b, expected) => {
      const actual = dist3(a, b);
      if (Math.abs(actual - expected) > BONE_TOL) {
        errors.push(`Phase ${idx}: bone ${name} length ${actual.toFixed(3)} != expected ${expected.toFixed(3)}`);
      }
    };
    checkBone('lUpperArm', skel.lArm.shoulder, skel.lArm.elbow, p.upperArm);
    checkBone('lForearm', skel.lArm.elbow, skel.lArm.wrist, p.forearm);
    checkBone('rUpperArm', skel.rArm.shoulder, skel.rArm.elbow, p.upperArm);
    checkBone('rForearm', skel.rArm.elbow, skel.rArm.wrist, p.forearm);
    checkBone('lThigh', skel.lLeg.hip, skel.lLeg.knee, p.thigh);
    checkBone('lShin', skel.lLeg.knee, skel.lLeg.ankle, p.shin);
    checkBone('rThigh', skel.rLeg.hip, skel.rLeg.knee, p.thigh);
    checkBone('rShin', skel.rLeg.knee, skel.rLeg.ankle, p.shin);

    for (const [label, deg] of [
      ['lElbow', skel.lArm.elbowAngle],
      ['rElbow', skel.rArm.elbowAngle],
      ['lKnee', skel.lLeg.kneeAngle],
      ['rKnee', skel.rLeg.kneeAngle],
    ]) {
      if (deg < -2 || deg > 162) {
        errors.push(`Phase ${idx}: ${label} angle ${deg.toFixed(1)}° outside anatomical range [0°, 160°]`);
      }
    }

    for (const diag of skel.ikDiagnostics) {
      if (diag.contactError > IK_MAX_ERROR) {
        errors.push(
          `Phase ${idx}: IK pin ${diag.limb} missed target by ${diag.contactError.toFixed(3)} (max ${IK_MAX_ERROR}, reachError=${diag.reachError.toFixed(3)})`,
        );
      }
    }

    // Hard straight-arm check for pinned supporting/hanging hands (exempts upper-arm hang and explicit allowBentArms).
    // On PH, also check non-pinned/hover arms so bent arms cannot sneak through preflight!
    const phase = resolved.phases[idx];
    if (phase && !phase.allowBentArms) {
      const pins = phase.pins ?? {};
      const appCodeUpper = String(resolved.apparatus ?? '').toUpperCase();
      for (const [sideKey, arm] of [['lHand', skel.lArm], ['rHand', skel.rArm]]) {
        const pinSpec = pins[sideKey];
        if (pinSpec?.allowBent) continue;
        const isPhHoverOrFree = appCodeUpper === 'PH' && (!pinSpec || pinSpec.isFreeHand || pinSpec.style === 'hover');
        if (isPhHoverOrFree) {
          if (arm.elbowAngle > STRAIGHT_ARM_MAX_ELBOW_DEG) {
            errors.push(
              `Phase ${idx} (${phase.id ?? 'phase'}): PH ${sideKey} (free/hover) elbow bent ${arm.elbowAngle.toFixed(1)}° > ${STRAIGHT_ARM_MAX_ELBOW_DEG}° (keep PH support and hover arms straight)`,
            );
          }
          continue;
        }
        if (!pinSpec || pinSpec.isFreeHand || pinSpec.style === 'hover') continue;
        if (arm.elbowAngle > STRAIGHT_ARM_MAX_ELBOW_DEG) {
          errors.push(
            `Phase ${idx} (${phase.id ?? 'phase'}): pinned ${sideKey} elbow bent ${arm.elbowAngle.toFixed(1)}° > ${STRAIGHT_ARM_MAX_ELBOW_DEG}° (straight-arm violation; use straightArms: true or exact anthropometric reach)`,
          );
        }
      }
    }

    // v3.2 Guardrail: Handstand flat-palm orientation gate (must match anatomical wrist-extension axis `upperBasis.x`)
    if (phase && !phase.allowBackwardPalms) {
      for (const [sideKey, arm] of [['lHand', skel.lArm], ['rHand', skel.rArm]]) {
        if (!arm.pinned || !arm.handFlat) continue;
        const n = arm.palmNormal ? norm3(arm.palmNormal) : [0, 1, 0];
        const extAxis = arm.upperBasis?.x ?? [-skel.thoraxBasis.x[0], -skel.thoraxBasis.x[1], -skel.thoraxBasis.x[2]];
        const extProj = sub3(extAxis, [n[0] * dot3(extAxis, n), n[1] * dot3(extAxis, n), n[2] * dot3(extAxis, n)]);
        const backAxis = [-skel.thoraxBasis.x[0], -skel.thoraxBasis.x[1], -skel.thoraxBasis.x[2]];
        const backProj = sub3(backAxis, [n[0] * dot3(backAxis, n), n[1] * dot3(backAxis, n), n[2] * dot3(backAxis, n)]);
        const expectedDir = norm3(extProj, norm3(backProj, [1, 0, 0]));
        const palmAlign = dot3(norm3(arm.handDir), expectedDir);
        if (palmAlign <= 0.3) {
          errors.push(
            `Phase ${idx} (${phase.id ?? 'phase'}): flat palm ${sideKey} points wrong way relative to wrist-extension axis (dot=${palmAlign.toFixed(2)} <= 0.30)`,
          );
        }
      }
    }

    // v3.3 Guardrail: Airborne pointed-foot invariant — feet NOT anchored/pinned to a surface must be pointed (footFlat === false)
    if (phase && !phase.allowAirborneFlatFoot) {
      const pins = phase.pins ?? {};
      const anchorJoint = phase.anchor?.joint ?? null;
      const trackRow = phase._kinematic?.rowId ? resolved.rows?.find((r) => r.id === phase._kinematic.rowId) : null;
      const rig = trackRow?.rig ?? resolved.rig ?? {};
      const surfaceTopY = rig.beamY ?? rig.floorY ?? 0;
      for (const [legKey, leg] of [['lFoot', skel.lLeg], ['rFoot', skel.rLeg]]) {
        if (!leg.footFlat) continue;
        const isPinned = Boolean(pins[legKey]);
        const isAnchored = anchorJoint === legKey || anchorJoint === 'feetMid';
        if (!isPinned && !isAnchored) {
          errors.push(
            `Phase ${idx} (${phase.id ?? 'phase'}): unanchored/airborne ${legKey} has footFlat=true (must be pointed: footFlat=false unless pinned/anchored to floor, beam, bar, or springboard)`,
          );
        } else if (!isPinned && anchorJoint === 'feetMid' && Math.abs(leg.solePos[1] - surfaceTopY) > 0.14 && !phase.anchor?.to) {
          errors.push(
            `Phase ${idx} (${phase.id ?? 'phase'}): airborne ${legKey} (y=${leg.solePos[1].toFixed(2)}m vs surface ${surfaceTopY.toFixed(2)}m) has footFlat=true`,
          );
        }
      }
    }

    // v3.2 Guardrail: Straight-leg gate (kneeAngle <= 18° on straight-leg phases/elements)
    if (phase && !phase.allowBentLegs) {
      const pId = String(phase.id ?? '').toLowerCase();
      const sName = String(resolved.nameEn ?? '').toLowerCase();
      const kinContact = String(phase._kinematic?.contact ?? '').toLowerCase();
      const isExemptPhase =
        /\b(tuck|tucked|ring|land|landing|takeoff|punch|board_punch|board_takeoff|squat|run|hurdle|jump)\b/.test(pId) ||
        phase.role === 'exit' && /\b(land|landing)\b/.test(pId);
      const isStraightLegSkill =
        kinContact === 'sole-circle' ||
        kinContact === 'stalder' ||
        Boolean(phase.legsTogether && !/\b(tuck|tucked)\b/.test(sName)) ||
        /\b(sole circle|toe-on|stalder|giant|front lever|back lever|planche|maltese|swallow|l-sit|straddle|split|handstand|stretched|straight|piked|pike)\b/.test(sName);
      const isTuckRow = /\b(tuck|tucked)\b/.test(String(resolved.phases[idx]?._kinematic?.rowId ?? '')) || /\btuck/i.test(pId);
      const hasTuckedSkillShape = /\b(tuck|tucked|salto|flyaway|flic|handspring)\b/.test(sName) && !/\b(straight|stretched|piked|pike)\b/.test(sName);
      if (isStraightLegSkill && !isExemptPhase && !isTuckRow && !hasTuckedSkillShape && (phase.lKnee ?? 0) <= 25 && (phase.rKnee ?? 0) <= 25) {
        for (const [legKey, kneeDeg] of [['lKnee', skel.lLeg.kneeAngle], ['rKnee', skel.rLeg.kneeAngle]]) {
          if (kneeDeg > STRAIGHT_LEG_MAX_KNEE_DEG) {
            errors.push(
              `Phase ${idx} (${phase.id ?? 'phase'}): ${legKey} bent ${kneeDeg.toFixed(1)}° > ${STRAIGHT_LEG_MAX_KNEE_DEG}° (straight-leg violation)`,
            );
          }
        }
      }
    }
  });

  // v3.2 Guardrail: Apparatus solid-body penetration gate (VT table, PH horse, BB beam)
  const checkTracks = Array.isArray(rendered.rows) && rendered.rows.length > 0
    ? rendered.rows.map((tr, rIdx) => ({ skeletons: tr.skeletons, phases: resolved.rows[rIdx].phases, solids: tr.apparatus?.solidBounds ?? [], label: `row${rIdx}` }))
    : [{ skeletons: rendered.skeletons, phases: resolved.phases, solids: rendered.apparatus?.solidBounds ?? [], label: 'main' }];
  for (const tr of checkTracks) {
    if (tr.solids.length === 0) continue;
    tr.skeletons.forEach((skel, idx) => {
      const ph = tr.phases[idx];
      if (!ph || ph.allowApparatusOverlap) return;
      const bones = [
        ['torso', skel.pelvis, skel.thorax],
        ['lUpperArm', skel.lArm.shoulder, skel.lArm.elbow],
        ['lForearm', skel.lArm.elbow, skel.lArm.wrist],
        ['rUpperArm', skel.rArm.shoulder, skel.rArm.elbow],
        ['rForearm', skel.rArm.elbow, skel.rArm.wrist],
        ['lThigh', skel.lLeg.hip, skel.lLeg.knee],
        ['lShin', skel.lLeg.knee, skel.lLeg.ankle],
        ['rThigh', skel.rLeg.hip, skel.rLeg.knee],
        ['rShin', skel.rLeg.knee, skel.rLeg.ankle],
      ];
      for (const box of tr.solids) {
        for (const [bName, a, b] of bones) {
          if (segIntersectsAABB(a, b, box)) {
            errors.push(
              `[${tr.label}] Phase ${idx} (${ph.id ?? 'phase'}): ${bName} penetrates solid apparatus "${box.id}" (raise clearance or shift position)`,
            );
          }
        }
      }
    });
  }

  // 4. Bounding-box framing & severe unintended torso collisions
  const vb = rendered.viewBox;
  if (vb.width < 80 || vb.height < 80) {
    errors.push(`Suspiciously small viewBox ${vb.width}x${vb.height}`);
  }
  const aspect = vb.width / vb.height;
  if (aspect > 4.6 || aspect < 0.3) {
    warnings.push(`Extreme viewBox aspect ratio ${aspect.toFixed(2)} (${vb.width}x${vb.height})`);
  }

  for (let i = 0; i < rendered.phaseBounds.length; i += 1) {
    const b = rendered.phaseBounds[i].full;
    if (b.minX < vb.x || b.maxX > vb.x + vb.width || b.minY < vb.y || b.maxY > vb.y + vb.height) {
      errors.push(`Phase ${i}: clipped outside viewBox`);
    }
    for (let j = i + 1; j < rendered.phaseBounds.length; j += 1) {
      if (rendered.phaseBounds[i].rowIndex !== rendered.phaseBounds[j].rowIndex) continue;
      const phI = resolved.phases[i];
      const phJ = resolved.phases[j];
      const ta = rendered.phaseBounds[i].torso;
      const tb = rendered.phaseBounds[j].torso;
      const ox = Math.min(ta.maxX, tb.maxX) - Math.max(ta.minX, tb.minX);
      const oy = Math.min(ta.maxY, tb.maxY) - Math.max(ta.minY, tb.minY);

      if (!phI.allowOverlap && !phJ.allowOverlap) {
        if (ox > 8 && oy > 8) {
          errors.push(`Phase ${i} and Phase ${j} torsos collide severely (${ox.toFixed(0)}x${oy.toFixed(0)}px overlap)`);
        }
        continue;
      }

      // v3.2 Guardrail: disallow allowOverlap hiding collisions on linear (non-same-pivot bar swing) sequences!
      const segI = phI._kinematic?.segmentType;
      const segJ = phJ._kinematic?.segmentType;
      const isSameBarSwingFan =
        segI === 'BarSwingSegment' && segJ === 'BarSwingSegment' && phI.station === phJ.station;
      if (isSameBarSwingFan || phI.allowFlightOverlap || phJ.allowFlightOverlap) continue;

      const labelI = `P${i}${phI.id ? ` (${phI.id})` : ''}`;
      const labelJ = `P${j}${phJ.id ? ` (${phJ.id})` : ''}`;
      if (ox > 12 && oy > 12) {
        errors.push(`Linear phase collision: ${labelI} & ${labelJ} torsos overlap ${ox.toFixed(0)}x${oy.toFixed(0)}px (allowOverlap is restricted to same-pivot BarSwingSegment fans)`);
        continue;
      }

      const isFlightOrEntry = (s) => s === 'ParabolicFlightSegment' || s === 'VaultEntrySegment' || s === 'PhOrbitSegment';
      if (!isFlightOrEntry(segI) && !isFlightOrEntry(segJ)) continue;

      const ha = rendered.phaseBounds[i].head;
      const hb = rendered.phaseBounds[j].head;
      const hox = (ha && hb) ? Math.min(ha.maxX, hb.maxX) - Math.max(ha.minX, hb.minX) : 0;
      const hoy = (ha && hb) ? Math.min(ha.maxY, hb.maxY) - Math.max(ha.minY, hb.minY) : 0;
      const ht1x = (ha && tb) ? Math.min(ha.maxX, tb.maxX) - Math.max(ha.minX, tb.minX) : 0;
      const ht1y = (ha && tb) ? Math.min(ha.maxY, tb.maxY) - Math.max(ha.minY, tb.minY) : 0;
      const ht2x = (hb && ta) ? Math.min(hb.maxX, ta.maxX) - Math.max(hb.minX, ta.minX) : 0;
      const ht2y = (hb && ta) ? Math.min(hb.maxY, ta.maxY) - Math.max(hb.minY, ta.minY) : 0;

      if (ox > 4 && oy > 4) {
        warnings.push(`Flight/phase spacing collision: ${labelI} & ${labelJ} torsos overlap ${ox.toFixed(0)}x${oy.toFixed(0)}px — widen tValues or horizontal spacing`);
      } else if ((hox > 4 && hoy > 4) || (ht1x > 5 && ht1y > 5) || (ht2x > 5 && ht2y > 5)) {
        const mx = Math.max(hox > 4 && hoy > 4 ? hox : 0, ht1x > 5 && ht1y > 5 ? ht1x : 0, ht2x > 5 && ht2y > 5 ? ht2x : 0);
        const my = Math.max(hox > 4 && hoy > 4 ? hoy : 0, ht1x > 5 && ht1y > 5 ? ht1y : 0, ht2x > 5 && ht2y > 5 ? ht2y : 0);
        warnings.push(`Flight/phase spacing collision: ${labelI} & ${labelJ} head/torso overlap ${mx.toFixed(0)}x${my.toFixed(0)}px — adjust tValues or spacing`);
      }
    }
  }

  // 5. .kh-mono-mask / multi-color palette safety
  errors.push(...validateMonoMaskSvg(diskSvg ?? rendered.svg, styleConfig));

  // 6. Semantic parity against CoP catalog & v3 biomechanical / fact-sheet checks
  const catalogEntry = catalogIndex.get(resolved.id);
  const sem = checkSemanticParity(resolved, catalogEntry);
  errors.push(...sem.errors);
  warnings.push(...sem.warnings);

  const bio = checkBiomechanicalSemantics(resolved, rendered, catalogEntry, factSheet);
  errors.push(...bio.errors);
  warnings.push(...bio.warnings);

  // 7. v2 Physics Continuity & Density checks
  const isV2 = (resolved.engineVersion ?? 1) >= 2;
  if (isV2) {
    const isStatic = Boolean(resolved.isStatic) || /\(\s*2\s*s\.?\s*\)|\b2\s*s\./i.test(resolved.nameEn ?? '');
    if (Array.isArray(resolved.rows) && resolved.rows.length > 0) {
      resolved.rows.forEach((row, rIdx) => {
        const rowTrack = rendered.rows[rIdx];
        errors.push(
          ...checkTrackKinematics(row.phases, rowTrack.skeletons, {
            appCode: resolved.apparatus,
            isStatic,
            rowLabel: row.id ?? `row${rIdx}`,
          }),
        );
      });
    } else {
      errors.push(
        ...checkTrackKinematics(resolved.phases, rendered.skeletons, {
          appCode: resolved.apparatus,
          isStatic,
        }),
      );
    }
  }

  const maxIkErr = rendered.skeletons
    .flatMap((s) => s.ikDiagnostics.map((d) => d.contactError))
    .reduce((m, v) => Math.max(m, v), 0);

  return {
    id: resolved.id,
    engineVersion: resolved.engineVersion ?? 1,
    extends: rawSkill.extends ?? null,
    phases: resolved.phases.length,
    rows: resolved.rows?.length ?? 1,
    viewBox: vb,
    ikPins: rendered.skeletons.reduce((n, s) => n + s.ikDiagnostics.length, 0),
    maxIkErr,
    errors,
    warnings,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dirIdx = args.indexOf('--dir');
  const sub = dirIdx >= 0 ? args[dirIdx + 1] : 'pilot';
  const skillIdx = args.indexOf('--skill');
  const filterId = skillIdx >= 0 ? args[skillIdx + 1] : null;
  const fsIdx = args.indexOf('--fact-sheet');
  const factSheetArg = fsIdx >= 0 ? args[fsIdx + 1] : null;
  const onlyV2 = args.includes('--v2');

  const skillsDir = path.join(redesignRoot, 'skills', sub);
  const outDir = path.join(redesignRoot, 'output', sub);

  const loadFactSheet = (id) => {
    if (!factSheetArg) return null;
    const p = path.resolve(factSheetArg);
    if (!fs.existsSync(p)) return null;
    const st = fs.statSync(p);
    const fp = st.isDirectory() ? path.join(p, `${id}.json`) : p;
    if (!fs.existsSync(fp)) return null;
    try { return JSON.parse(fs.readFileSync(fp, 'utf8')); } catch { return null; }
  };

  const { styleConfig, poses, families } = loadProjectAssets();
  const catalogIndex = loadCatalogIndex();
  const files = fs.readdirSync(skillsDir).filter((f) => f.endsWith('.json')).sort();

  let totalErrors = 0;
  let totalWarnings = 0;
  let checked = 0;

  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(skillsDir, file), 'utf8'));
    if (filterId && raw.id !== filterId) continue;
    const isV2Raw = (raw.engineVersion ?? 1) >= 2 || Boolean(raw.segments || raw.rows);
    if (onlyV2 && !isV2Raw) continue;

    checked += 1;
    const res = validateSkill(raw, { families, poses, styleConfig, catalogIndex, outDir, factSheet: loadFactSheet(raw.id) });
    totalErrors += res.errors.length;
    totalWarnings += res.warnings.length;

    const status = res.errors.length === 0 ? 'PASS' : 'FAIL';
    const verTag = `v${res.engineVersion}`;
    const extTag = res.extends ? ` (extends ${res.extends})` : '';
    const rowTag = res.rows > 1 ? ` ${res.rows}rows` : '';
    const ikTag = res.ikPins > 0 ? `IK:${res.ikPins} maxErr=${res.maxIkErr.toFixed(4)}` : 'IK:0';
    const vbStr = res.viewBox ? `${res.viewBox.width}x${res.viewBox.height}` : 'ERR';
    console.log(`${status}  [${verTag}] ${res.id.padEnd(20)}  ${String(res.phases ?? 0).padStart(2)}f${rowTag.padEnd(6)}  ${ikTag.padEnd(22)}  ${vbStr}${extTag}`);
    for (const e of res.errors) console.log(`      ERROR: ${e}`);
    for (const w of res.warnings) console.log(`      WARN : ${w}`);
  }

  console.log(`\nValidated ${checked} skill(s): ${totalErrors} error(s), ${totalWarnings} warning(s).`);
  if (totalErrors > 0) process.exit(1);
}
