/**
 * Kohei FIG 2025–2028 MAG Parallel Bars (PB) — Deterministic Skill Compiler (95 Skills, 7 Families)
 *
 * Generates 95 verified engineVersion: 2 Parallel Bars skill JSONs under
 * `skill-redesign/skills/pb_script_batch/` using 6 new PB v3 families + 2 existing PB families:
 *   - Family A (`pb_dismount_side_v3`):  15 Group IV side/end support dismounts
 *   - Family B (`pb_dismount_hang_v3`):   5 Group IV hang-on-end dismounts (completes Group IV 100%)
 *   - Family C (`pb_support_salto_v3`):  14 Group II support-swing saltos (fwd & bwd)
 *   - Family D (`pb_moy_v2`, existing):   5 Group III Moy variants (completes Moy 100%)
 *   - Family E (`pb_giant_v3`):          16 Group III Giant Swing Backward variants
 *   - Family F (`pb_felge_v3` + `pb_upper_arm_v3`): 16 Group III Felge (bwd & fwd) + Cast variants
 *   - Family G (`pb_uprise_v3`):         24 Group I Forward Uprise, Backward Roll & Backward Uprise variants
 *
 * Coordinate & Chirality Truth Table (verified against skeleton.mjs & 95 crisp 900px CoP refs):
 *   - World: +X right (reading direction), +Y up, +Z toward viewer (pbRailR = +halfGap, pbRailL = -halfGap).
 *   - rotPitch(p): +Y -> [sin(p), cos(p), 0]; feet (-Y) -> [-sin(p), -cos(p), 0].
 *       p > 0 => feet LEFT (-X); p < 0 => feet RIGHT (+X); p = ±180 => inverted.
 *   - Facing RIGHT (twist = 0, chest +X upright; chest -X inverted):
 *       Backswing (legs left) = p > 0; Forward swing (legs right) = p < 0.
 *       Under-bar swing left->right = CCW (p decreasing).
 *       Backward salto = CCW (somersaultDeg < 0); Forward salto = CW (somersaultDeg > 0).
 *   - Facing LEFT (twist = 180, chest -X upright; chest +X inverted):
 *       Forward swing (legs left) = p > 0; Backswing (legs right) = p < 0.
 *       Under-bar swing left->right = CCW (p decreasing).
 *       Forward salto = CCW (somersaultDeg < 0); Backward salto = CW (somersaultDeg > 0).
 *
 * Usage:
 *   node skill-redesign/scripts/compile-pb.mjs --sample              # 12 representative skills across all 7 families
 *   node skill-redesign/scripts/compile-pb.mjs --family A            # single family letter (A..G)
 *   node skill-redesign/scripts/compile-pb.mjs --skill cop-mag-PB-IV.5,cop-mag-PB-I.35
 *   node skill-redesign/scripts/compile-pb.mjs                       # all 95 skills
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const redesignRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(redesignRoot, '..');
const outDir = path.join(redesignRoot, 'skills', 'pb_script_batch');

const copMag = JSON.parse(fs.readFileSync(path.join(repoRoot, 'public/data/cop-mag-2025.json'), 'utf8'));
const copList = Array.isArray(copMag) ? copMag : (copMag.skills ?? []);
const metaById = new Map(copList.map((s) => [s.id, s]));

const r2 = (n) => Math.round(n * 100) / 100;
const r3 = (n) => Math.round(n * 1000) / 1000;
const DEG = Math.PI / 180;

// ─────────────────────────────────────────────────────────────────────────────
// Shared Helpers (Uncrossed Pins, Upper-Arm Hang, Landings, Saltos, Twist Arrows)
// ─────────────────────────────────────────────────────────────────────────────

function baseMeta(id, extendsFamily, payload) {
  const m = metaById.get(id);
  if (!m) throw new Error(`Unknown CoP MAG skill ID: ${id}`);
  const origRel = m.skillImagePath
    ? (m.skillImagePath.startsWith('public/') ? m.skillImagePath : `public/${m.skillImagePath.replace(/^\/+/, '')}`)
    : undefined;
  return {
    id,
    engineVersion: 2,
    discipline: 'MAG',
    apparatus: 'PB',
    nameEn: m.nameEn,
    ...(origRel ? { originalRef: origRel } : {}),
    extends: extendsFamily,
    ...payload,
  };
}

function makeRig({ xStart, xEnd, railY = 1.72, railHalfGap = 0.24, stations, floorY = 0.55, showUprights = false }) {
  return {
    type: 'PB',
    xStart: r2(xStart),
    xEnd: r2(xEnd),
    railY: r2(railY),
    railHalfGap,
    showUprights,
    stations: stations.map(r2),
    floorY: r2(floorY),
  };
}

/** Uncrossed 2-rail hand pins for any twist angle (pitch never flips world Z). */
function twoRailHandPins(twist, offset = null) {
  const cosT = Math.cos(twist * DEG);
  const lAnchor = cosT >= 0 ? 'pbRailL' : 'pbRailR';
  const rAnchor = cosT >= 0 ? 'pbRailR' : 'pbRailL';
  return {
    lHand: offset ? { anchor: lAnchor, offset } : { anchor: lAnchor },
    rHand: offset ? { anchor: rAnchor, offset } : { anchor: rAnchor },
  };
}

/** Uncrossed 2-rail upper-arm pins with elbow-on-top pole so upper arms sit ON rails (elbow.y >= railY + 0.04). */
function twoRailUaPins(twist, forearmReach = 0.28) {
  const cosT = Math.cos(twist * DEG);
  const facingDir = cosT >= 0 ? 1 : -1;
  const lAnchor = cosT >= 0 ? 'pbRailL' : 'pbRailR';
  const rAnchor = cosT >= 0 ? 'pbRailR' : 'pbRailL';
  const lSide = cosT >= 0 ? -1 : 1;
  const rSide = -lSide;
  return {
    lUpperArm: {
      anchor: lAnchor,
      forearmReach,
      forearmDir: [facingDir, 0, 0],
      pole: [-facingDir * 0.78, 0.32, lSide * 0.52],
    },
    rUpperArm: {
      anchor: rAnchor,
      forearmReach,
      forearmDir: [facingDir, 0, 0],
      pole: [-facingDir * 0.78, 0.32, rSide * 0.52],
    },
  };
}

/** Uncrossed 1-rail handstand pins (both hands side-by-side along pbRailL at z = -0.24). */
function oneRailHsPins(twist, pitch = 180, rail = 'pbRailL', halfSpan = 0.15) {
  const rx = -Math.sin(twist * DEG) * Math.cos(pitch * DEG);
  const rSign = rx >= 0 ? 1 : -1;
  return {
    lHand: { anchor: rail, offset: [-rSign * halfSpan, 0, 0] },
    rHand: { anchor: rail, offset: [rSign * halfSpan, 0, 0] },
  };
}

/** Pelvis position given desired thorax position and pitch (MAG spine = 0.45m). */
function pelvisFromThorax(tx, ty, tz, pitch) {
  const pr = pitch * DEG;
  return [r3(tx - Math.sin(pr) * 0.45), r3(ty - Math.cos(pr) * 0.45), r3(tz)];
}

/** Verified upper-arm hang phase: shoulders slightly above railY, elbows ON TOP of rail, pelvis below railY - 0.10. */
function uaHangPhase(id, station, stationX, railY, pitch, twist, opts = {}) {
  const base360 = Math.round(pitch / 360) * 360;
  const localP = pitch - base360;
  const clampedLocal = Math.max(-56, Math.min(56, localP));
  const finalPitch = base360 + clampedLocal;
  const thoraxY = railY + (opts.thoraxOffsetY ?? 0.08);
  const pos = pelvisFromThorax(stationX, thoraxY, 0, clampedLocal);
  const hipFlex = opts.hipFlex ?? (localP - clampedLocal) * (Math.cos(twist * DEG) >= 0 ? -0.75 : 0.75);
  return {
    type: 'StaticPhaseSegment',
    id,
    role: opts.role ?? 'exit',
    emphasis: opts.emphasis ?? opts.role ?? 'exit',
    station,
    pos,
    pitch: r2(finalPitch),
    twist: r2(twist),
    ...(opts.activeTwistDeg ? { activeTwistDeg: opts.activeTwistDeg } : {}),
    arch: opts.arch ?? (hipFlex < -4 ? 8 : -6),
    headTilt: opts.headTilt ?? 12,
    lSh: [28, 62, 0],
    rSh: [28, 62, 0],
    lElb: 108,
    rElb: 108,
    lHip: [r2(hipFlex), opts.hipAbd ?? 0, 0],
    rHip: [r2(hipFlex), opts.hipAbd ?? 0, 0],
    lKnee: opts.knee ?? 0,
    rKnee: opts.knee ?? 0,
    legsTogether: opts.legsTogether ?? (opts.hipAbd ? false : true),
    allowBentArms: true,
    ...(opts.knee ? { allowBentLegs: true } : {}),
    pins: twoRailUaPins(twist, opts.forearmReach ?? 0.28),
  };
}

/** High forward-swing L-sit / front-swing in support (open almost-straight body, legs cleanly ABOVE rail). */
function supportFrontHighPhase(id, station, stationX, railY, base360, twist, opts = {}) {
  const cosT = Math.cos(twist * DEG);
  const sign = cosT >= 0 ? -1 : 1; // twist=0 => lean back (-pitch), twist=180 => lean back (+pitch)
  return supportPhase(id, station, stationX, railY, base360 + sign * (opts.lean ?? 50), twist, {
    role: opts.role ?? 'exit',
    hipFlex: opts.hipFlex ?? 34,
    arch: opts.arch ?? -2,
    headTilt: opts.headTilt ?? 4,
    lSh: opts.lSh ?? [-38, 12, 0],
    rSh: opts.rSh ?? [-38, 12, 0],
    ...(opts.activeTwistDeg ? { activeTwistDeg: opts.activeTwistDeg } : {}),
  });
}

/** Single-arm handstand pirouette phase keeping supporting shoulder plumb over the chosen rail for any twist. */
function oneArmHsTurnPhase(id, station, stationX, railY, pitch, twist, dT, opts = {}) {
  const hand = opts.hand ?? 'left'; // 'left' | 'right'
  const rail = opts.rail ?? (hand === 'left' ? 'pbRailL' : 'pbRailR');
  const railZ = rail === 'pbRailL' ? -0.24 : 0.24;
  const s = 0.106; // MAG shoulderHalfWidth
  const pRad = pitch * DEG;
  const tRad = twist * DEG;
  const sideSign = hand === 'left' ? -1 : 1; // shoulder = thorax + sideSign * s * B.z
  // B.z = [-cos(p)*sin(t), +sin(p)*sin(t), cos(t)]
  const bzX = -Math.cos(pRad) * Math.sin(tRad);
  const bzY = Math.sin(pRad) * Math.sin(tRad);
  const bzZ = Math.cos(tRad);
  const shY = railY + (opts.shClearY ?? 0.58);
  const thoraxX = stationX - sideSign * s * bzX;
  const thoraxY = shY - sideSign * s * bzY;
  const thoraxZ = railZ - sideSign * s * bzZ;
  const pos = pelvisFromThorax(thoraxX, thoraxY, thoraxZ, pitch);
  const isLeft = hand === 'left';
  return {
    type: 'StaticPhaseSegment',
    id,
    role: opts.role ?? 'core',
    emphasis: opts.emphasis ?? 'core',
    station,
    pos,
    pitch: r2(pitch),
    twist: r2(twist),
    ...(dT ? { activeTwistDeg: r2(dT) } : {}),
    ...(opts.hipTwist ? { hipTwist: opts.hipTwist } : {}),
    ...(opts.shoulderTwist ? { shoulderTwist: opts.shoulderTwist } : {}),
    arch: opts.arch ?? 0,
    headTilt: opts.headTilt ?? 14,
    lSh: isLeft ? [174, 6, 0] : (opts.freeSh ?? [118, 28, 0]),
    rSh: isLeft ? (opts.freeSh ?? [118, 28, 0]) : [174, 6, 0],
    lElb: isLeft ? 0 : (opts.freeElb ?? 20),
    rElb: isLeft ? (opts.freeElb ?? 20) : 0,
    lHip: [opts.hipFlex ?? 0, 0, 0],
    rHip: [opts.hipFlex ?? 0, 0, 0],
    lKnee: 0,
    rKnee: 0,
    legsTogether: true,
    straightArms: 'up',
    pins: isLeft ? { lHand: { anchor: rail } } : { rHand: { anchor: rail } },
  };
}

/** Prone rail-catch phase before drop to hang: arms reaching FORWARD ahead of head/shoulders (never backward). */
function proneCatchPhase(id, station, stationX, railY, base360, twist, opts = {}) {
  const facingSign = Math.cos(twist * DEG) >= 0 ? 1 : -1;
  const localP = opts.localP ?? (facingSign * 78);
  return supportPhase(id, station, stationX, railY, base360 + localP, twist, {
    role: opts.role ?? 'core',
    pos: [r2(stationX - facingSign * 0.28), r2(railY + (opts.pelvisOffsetY ?? 0.16)), 0],
    pinOffset: [r2(facingSign * (opts.forwardReach ?? 0.58)), 0, 0],
    lSh: [148, 14, 0],
    rSh: [148, 14, 0],
    elb: opts.elb ?? 18,
    hipFlex: opts.hipFlex ?? 4,
    arch: opts.arch ?? -2,
    allowBentArms: true,
  });
}

/** Athletic flat-foot floor landing lock (matching authoring-checklist.md & PB-IV.33/IV.48). */
function floorLandingPhase(id, x, z, refPitch, twist, extra = {}) {
  const base360 = Math.round(refPitch / 360) * 360;
  const cosT = Math.cos(twist * DEG);
  const leanSign = Math.abs(cosT) < 0.25 ? 0 : (cosT >= 0 ? 1 : -1);
  const pitch = base360 + leanSign * 20;
  return {
    type: 'StaticPhaseSegment',
    id,
    role: 'exit',
    emphasis: 'exit',
    pose: 'landing',
    pos: [r2(x), 0.86, r2(z)],
    pitch: r2(pitch),
    twist: r2(twist),
    ...(extra.activeTwistDeg ? { activeTwistDeg: extra.activeTwistDeg } : {}),
    arch: -6,
    headTilt: 10,
    lSh: extra.lSh ?? [102, 14, 0],
    rSh: extra.rSh ?? [102, 14, 0],
    lHip: [50, 0, 0],
    rHip: [50, 0, 0],
    lKnee: 46,
    rKnee: 46,
    legsTogether: true,
    lFootFlat: false,
    rFootFlat: false,
    lFootAngle: 97,
    rFootAngle: 97,
    allowBentLegs: true,
    anchor: { joint: 'feetMid', to: [r2(x), 0.04, r2(z)] },
  };
}

/** Straight-arm support phase at any pitch/twist on two rails. */
function supportPhase(id, station, stationX, railY, pitch, twist, opts = {}) {
  const cosT = Math.cos(twist * DEG);
  const isInv = Math.abs((((pitch % 360) + 540) % 360) - 180) < 60;
  const baseSh = isInv ? 174 : (Math.abs(pitch % 360) > 40 ? 64 : 10);
  const pos = opts.pos ?? [r2(stationX), r2(railY + (isInv ? 1.02 : 0.44)), 0];
  return {
    type: 'StaticPhaseSegment',
    id,
    role: opts.role ?? 'exit',
    emphasis: opts.emphasis ?? opts.role ?? 'exit',
    station,
    pos,
    pitch: r2(pitch),
    twist: r2(twist),
    ...(opts.activeTwistDeg ? { activeTwistDeg: opts.activeTwistDeg } : {}),
    arch: opts.arch ?? -4,
    headTilt: opts.headTilt ?? (isInv ? 16 : 6),
    lSh: opts.lSh ?? [baseSh, 10, 0],
    rSh: opts.rSh ?? [baseSh, 10, 0],
    lElb: opts.elb ?? 0,
    rElb: opts.elb ?? 0,
    lHip: opts.lHip ?? [opts.hipFlex ?? 6, opts.hipAbd ?? 0, 0],
    rHip: opts.rHip ?? [opts.hipFlex ?? 6, opts.hipAbd ?? 0, 0],
    lKnee: opts.knee ?? 0,
    rKnee: opts.knee ?? 0,
    legsTogether: opts.legsTogether ?? (opts.hipAbd ? false : true),
    ...(opts.allowBentArms ? { allowBentArms: true } : { straightArms: opts.straightArms ?? 'up' }),
    ...(opts.knee ? { allowBentLegs: true } : {}),
    pins: opts.pins ?? twoRailHandPins(twist, opts.pinOffset ?? null),
  };
}

/** Straight-arm handstand on 2 rails or 1 rail (`oneRail: true`). */
function handstandPhase(id, station, stationX, railY, pitch, twist, opts = {}) {
  const oneRail = Boolean(opts.oneRail);
  const rail = opts.rail ?? 'pbRailL';
  const z = oneRail ? (rail === 'pbRailL' ? -0.24 : 0.24) : 0;
  return {
    type: 'StaticPhaseSegment',
    id,
    role: opts.role ?? 'exit',
    emphasis: opts.emphasis ?? opts.role ?? 'exit',
    station,
    pose: 'pb_support_hs',
    pos: [r2(stationX), r2(railY + 1.04), z],
    pitch: r2(pitch),
    twist: r2(twist),
    ...(opts.activeTwistDeg ? { activeTwistDeg: opts.activeTwistDeg } : {}),
    arch: opts.arch ?? 0,
    headTilt: opts.headTilt ?? 18,
    lHip: opts.lHip ?? [opts.hipFlex ?? 0, 0, 0],
    rHip: opts.rHip ?? [opts.hipFlex ?? 0, 0, 0],
    lKnee: 0,
    rKnee: 0,
    legsTogether: true,
    straightArms: 'up',
    pins: oneRail ? oneRailHsPins(twist, pitch, rail) : twoRailHandPins(twist),
  };
}

/** Under-rail long hang catch phase below bars (collinear swinging shoulder line, 0° shoulder kink). */
function hangPhase(id, station, stationX, railY, pitch, twist, opts = {}) {
  const localP = pitch - Math.round(pitch / 360) * 360;
  const armRad = localP * DEG;
  const defaultStraightArms = Math.abs(localP) > 4
    ? [r3(-Math.sin(armRad)), r3(-Math.cos(armRad)), 0]
    : 'down';
  return {
    type: 'StaticPhaseSegment',
    id,
    role: opts.role ?? 'exit',
    emphasis: opts.emphasis ?? opts.role ?? 'exit',
    station,
    pos: [r2(stationX), r2(railY - 0.72), 0],
    pitch: r2(pitch),
    twist: r2(twist),
    ...(opts.activeTwistDeg ? { activeTwistDeg: opts.activeTwistDeg } : {}),
    arch: opts.arch ?? -2,
    headTilt: opts.headTilt ?? 2,
    lSh: [174, 8, 0],
    rSh: [174, 8, 0],
    lElb: 0,
    rElb: 0,
    lHip: [opts.hipFlex ?? 8, 0, 0],
    rHip: [opts.hipFlex ?? 8, 0, 0],
    lKnee: opts.knee ?? 0,
    rKnee: opts.knee ?? 0,
    legsTogether: true,
    ...(opts.knee ? { allowBentLegs: true } : {}),
    straightArms: opts.straightArms ?? defaultStraightArms,
    pins: twoRailHandPins(twist),
  };
}

/** Shape keyPoses generator for ParabolicFlightSegment (`tuck` | `pike` | `straight` | `straddle` | `bent-salto`). */
function saltoKeyPoses(tValues, shape, { twisting = false, openLast = true, archLayout = false } = {}) {
  const n = tValues.length;
  return tValues.map((t, idx) => {
    const isLast = idx === n - 1 && openLast && n >= 2;
    const isMidWrap = twisting && idx > 0 && idx < n - 1;
    if (shape === 'bent-salto') {
      if (isLast) {
        return {
          t,
          arch: -10,
          headTilt: 4,
          lSh: [108, 18, 0],
          rSh: [108, 18, 0],
          lElb: 28,
          rElb: 28,
          lHip: [42, 0, 0],
          rHip: [42, 0, 0],
          lKnee: 82,
          rKnee: 82,
          legsTogether: true,
          allowBentLegs: true,
        };
      }
      return {
        t,
        arch: -16,
        headTilt: 2,
        lSh: isMidWrap ? [58, 18, 8] : [78, 16, 0],
        rSh: isMidWrap ? [58, 18, 8] : [78, 16, 0],
        lElb: isMidWrap ? 84 : 56,
        rElb: isMidWrap ? 84 : 56,
        lHip: [64, 0, 0],
        rHip: [64, 0, 0],
        lKnee: 98,
        rKnee: 98,
        legsTogether: true,
        allowBentLegs: true,
      };
    }
    if (isLast) {
      if (shape === 'straight') {
        if (archLayout) {
          return { t, arch: 10, headTilt: 8, lSh: [76, 20, 0], rSh: [76, 20, 0], lElb: 12, rElb: 12, lHip: [-4, 0, 0], rHip: [-4, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true };
        }
        return { t, arch: -4, headTilt: 6, lSh: [132, 16, 0], rSh: [132, 16, 0], lElb: 6, rElb: 6, lHip: [14, 0, 0], rHip: [14, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true };
      }
      if (shape === 'straddle') {
        return { t, arch: -14, headTilt: 4, lSh: [42, 18, 0], rSh: [42, 18, 0], lElb: 8, rElb: 8, lHip: [74, 48, 12], rHip: [74, 48, 12], lKnee: 0, rKnee: 0, legsTogether: false };
      }
      if (shape === 'pike') {
        return { t, arch: -8, headTilt: 6, lSh: [122, 16, 0], rSh: [122, 16, 0], lElb: 8, rElb: 8, lHip: [34, 0, 0], rHip: [34, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true };
      }
      return { t, arch: -10, headTilt: 6, lSh: [116, 16, 0], rSh: [116, 16, 0], lElb: 14, rElb: 14, lHip: [44, 0, 0], rHip: [44, 0, 0], lKnee: 26, rKnee: 26, legsTogether: true };
    }
    if (shape === 'tuck') {
      return {
        t,
        arch: isMidWrap ? -28 : -30,
        headTilt: -16,
        lSh: isMidWrap ? [48, 12, 10] : [76, 12, 0],
        rSh: isMidWrap ? [48, 12, 10] : [76, 12, 0],
        lElb: isMidWrap ? 92 : 62,
        rElb: isMidWrap ? 92 : 62,
        lHip: [124, 0, 0],
        rHip: [124, 0, 0],
        lKnee: 120,
        rKnee: 120,
        legsTogether: true,
      };
    }
    if (shape === 'pike') {
      return {
        t,
        arch: -24,
        headTilt: -12,
        lSh: isMidWrap ? [48, 12, 10] : [102, 12, 0],
        rSh: isMidWrap ? [48, 12, 10] : [102, 12, 0],
        lElb: isMidWrap ? 96 : 8,
        rElb: isMidWrap ? 96 : 8,
        lHip: [116, 0, 0],
        rHip: [116, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
      };
    }
    if (shape === 'straddle') {
      return {
        t,
        arch: -16,
        headTilt: -6,
        lSh: [96, 18, 0],
        rSh: [96, 18, 0],
        lElb: 8,
        rElb: 8,
        lHip: [92, 54, 14],
        rHip: [92, 54, 14],
        lKnee: 0,
        rKnee: 0,
        legsTogether: false,
      };
    }
    // straight / layout
    if (archLayout && !isMidWrap) {
      return {
        t,
        arch: 24,
        headTilt: 14,
        lSh: [128, 22, 0],
        rSh: [128, 22, 0],
        lElb: 14,
        rElb: 14,
        lHip: [-16, 0, 0],
        rHip: [-16, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
      };
    }
    return {
      t,
      arch: isMidWrap ? 2 : 6,
      headTilt: 4,
      lSh: isMidWrap ? [28, 10, 14] : [162, 10, 0],
      rSh: isMidWrap ? [28, 10, 14] : [162, 10, 0],
      lElb: isMidWrap ? 108 : 6,
      rElb: isMidWrap ? 108 : 6,
      lHip: [-4, 0, 0],
      rHip: [-4, 0, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: true,
    };
  });
}

function twistLabel(deg) {
  const a = Math.abs(deg);
  if (a === 90) return '1/4';
  if (a === 180) return '½';
  if (a === 270) return '3/4';
  if (a === 360) return '1/1';
  if (a === 450) return '5/4';
  if (a === 540) return '3/2';
  if (a === 720) return '2/1';
  if (a === 900) return '5/2';
  return `${a}°`;
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY A (15 skills): Group IV Side-of-Bars & End-of-Bars Support Dismounts
// Extends: pb_dismount_side_v3
// ─────────────────────────────────────────────────────────────────────────────

function buildSupportDismountRow(cfg) {
  const {
    rowId,
    layout = 'side',        // 'side' | 'end'
    startFacing = 'right',  // 'right' (twist 0) | 'left' (twist 180)
    entryMode = 'swing',    // 'swing' | 'hs-end' | 'wende-hs'
    saltoDir = 'CCW',       // 'CCW' | 'CW'
    rotations = 2,          // 1 | 2
    shape = 'tuck',         // 'tuck' | 'pike' | 'straight'
    twistDeg = 0,           // signed or positive degrees
    twistTiming = 'mid',    // 'none' | 'early' | 'mid' | 'late' | 'split'
    twistLabelOverride = null,
  } = cfg;

  const railY = 1.66;
  const startTwist = startFacing === 'right' ? 0 : 180;
  const isSide = layout === 'side';
  const zFlightStart = isSide ? 0.48 : 0;
  const zLand = isSide ? 1.24 : 0;

  // Entry segment
  const segments = [];
  const arrows = [];
  let entryCount = 3;
  let releaseX = 0.05;
  let releasePitch = saltoDir === 'CCW' ? -62 : 62;
  let curTwist = startTwist;

  if (entryMode === 'hs-end') {
    // End-of-bars backward swing to handstand (IV.15 & IV.11 Row 2): facing-right, CW!
    segments.push({
      type: 'PbSwingSegment',
      id: `${rowId}_sw`,
      mode: 'to-handstand',
      stations: [0, 1, 2],
      pitches: [104, 142, 178],
      twist: 0,
      legsTogether: true,
      roles: ['entry', 'setup', 'core'],
    });
    arrows.push({ id: `${rowId}_dir`, type: 'swingArc', pivot: [-1.15, railY, 0], radius: 1.05, startDeg: 148, endDeg: 72 });
    releaseX = 0.1;
    releasePitch = 196;
    if (twistTiming === 'early' && twistDeg !== 0) {
      // IV.11 Row 2: early 1/2 turn off handstand into CW double back tuck
      segments.push({
        type: 'StaticPhaseSegment',
        id: `${rowId}_wende`,
        role: 'core',
        pos: [0.95, 2.74, 0],
        pitch: 214,
        twist: 90,
        activeTwistDeg: 90,
        arch: 0,
        headTilt: 14,
        lSh: [164, 14, 0],
        rSh: [164, 14, 0],
        lElb: 6,
        rElb: 6,
        lHip: [8, 0, 0],
        rHip: [8, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
      });
      arrows.push({ id: `${rowId}_tw_e`, type: 'twistArrow', phase: 3, turns: twistLabelOverride ?? twistLabel(twistDeg), dir: 1, radius: 0.28, labelOffset: 'auto' });
      entryCount = 4;
      releaseX = 1.25;
      releasePitch = 230;
      curTwist = 90;
    }
  } else if (entryMode === 'wende-hs') {
    // IV.28: High wende (facing-left bwd swing -> 1-arm HS w/ 1/2 turn on LEFT hand on pbRailR -> cast-off CCW bwd salto)
    segments.push({
      type: 'PbSwingSegment',
      id: `${rowId}_sw`,
      mode: 'support',
      stations: [0, 1],
      pitches: [52, -120],
      twist: 180,
      legsTogether: true,
      roles: ['entry', 'setup'],
      keyPoses: [
        { t: 0, arch: -2, headTilt: 4, lHip: [32, 0, 0], rHip: [32, 0, 0] },
        { t: 1, arch: 0, headTilt: 10, lHip: [0, 0, 0], rHip: [0, 0, 0] },
      ],
    });
    segments.push(
      oneArmHsTurnPhase(`${rowId}_hs1`, 2, 0.25, railY, -176, 270, 90, {
        hand: 'left',
        rail: 'pbRailR',
        arch: 2,
        freeSh: [84, 38, 0],
        freeElb: 18,
      }),
    );
    arrows.push({ id: `${rowId}_dir`, type: 'swingArc', pivot: [-1.75, railY, 0], radius: 0.9, startDeg: -146, endDeg: -34 });
    arrows.push({ id: `${rowId}_tw_w`, type: 'twistArrow', phase: 2, turns: '½', dir: 1, radius: 0.28, labelOffset: 'auto' });
    entryCount = 3;
    releaseX = 0.65;
    releasePitch = -205;
    curTwist = 270;
  } else if (saltoDir === 'CW' && startFacing === 'left') {
    // IV.32: Double salto backward tucked from end — facing-left, high backswing (-120) -> bottom (-6) -> open front swing (+52, hipFlex 32) -> CW double bwd tuck!
    segments.push({
      type: 'PbSwingSegment',
      id: `${rowId}_sw`,
      mode: 'support',
      stations: [0, 1, 2],
      pitches: [-120, -6, 52],
      twist: 180,
      legsTogether: true,
      roles: ['entry', 'setup', 'core'],
      keyPoses: [
        { t: 0, arch: 0, headTilt: 10, lHip: [0, 0, 0], rHip: [0, 0, 0] },
        { t: 0.5, arch: -4, headTilt: 4, lHip: [6, 0, 0], rHip: [6, 0, 0] },
        { t: 1, arch: -2, headTilt: 4, lHip: [32, 0, 0], rHip: [32, 0, 0] },
      ],
    });
    arrows.push({ id: `${rowId}_dir`, type: 'swingArc', pivot: [-1.15, railY, 0], radius: 0.86, startDeg: -34, endDeg: -146 });
    releaseX = 0.4;
    releasePitch = 94;
  } else if (startFacing === 'left') {
    // Side/End forward salto from support: facing-left (twist=180), open straight fwd swing (+52, hipFlex 32) -> bottom (0) -> high bwd swing (-120), CCW!
    segments.push({
      type: 'PbSwingSegment',
      id: `${rowId}_sw`,
      mode: 'support',
      stations: [0, 1, 2],
      pitches: [52, 0, -120],
      twist: 180,
      legsTogether: true,
      roles: ['entry', 'setup', 'core'],
      keyPoses: [
        { t: 0, arch: -2, headTilt: 4, lHip: [32, 0, 0], rHip: [32, 0, 0] },
        { t: 0.5, arch: -4, headTilt: 4, lHip: [6, 0, 0], rHip: [6, 0, 0] },
        { t: 1, arch: 2, headTilt: 10, lHip: [0, 0, 0], rHip: [0, 0, 0] },
      ],
    });
    arrows.push({ id: `${rowId}_dir`, type: 'swingArc', pivot: [-0.95, railY, 0], radius: 0.86, startDeg: -146, endDeg: -34 });
    releaseX = 0.2;
    releasePitch = -96;
  } else {
    // Side/End backward salto from support: facing-right (twist=0), high bwd swing (+120) -> bottom (4) -> open straight fwd swing (-52, hipFlex 32), CCW!
    segments.push({
      type: 'PbSwingSegment',
      id: `${rowId}_sw`,
      mode: 'support',
      stations: [0, 1, 2],
      pitches: [120, 4, -52],
      twist: 0,
      legsTogether: true,
      roles: ['entry', 'setup', 'core'],
      keyPoses: [
        { t: 0, arch: 0, headTilt: 10, lHip: [0, 0, 0], rHip: [0, 0, 0] },
        { t: 0.5, arch: -4, headTilt: 4, lHip: [6, 0, 0], rHip: [6, 0, 0] },
        { t: 1, arch: -2, headTilt: 4, lHip: [32, 0, 0], rHip: [32, 0, 0] },
      ],
    });
    arrows.push({ id: `${rowId}_dir`, type: 'swingArc', pivot: [-0.95, railY, 0], radius: 0.86, startDeg: -146, endDeg: -34 });
    releaseX = 0.2;
    releasePitch = -96;
  }

  // Flight segment geometry & tValues (tight frame count, <= 145° twist step, <= 185° pitch step, zero pike overlap!)
  const isDouble = rotations >= 2 || entryMode === 'wende-hs';
  const remTwist = entryMode === 'hs-end' && twistTiming === 'early'
    ? (twistDeg - 90)
    : (entryMode === 'wende-hs' ? 90 : twistDeg);
  const absRemTwist = Math.abs(remTwist);
  // Choose totalSomDeg so t=0.88 lands near upright feet-down open-out (~±684° for double, ±328° for single)!
  const totalSomDeg = entryMode === 'wende-hs'
    ? -545
    : (entryMode === 'hs-end'
      ? (rotations === 2 ? (twistTiming === 'early' ? 516 : 548) : 175)
      : (saltoDir === 'CW'
        ? (rotations === 2 ? 664 : 268)
        : (rotations === 2 ? -668 : -268)));
  const minFramesForPitch = Math.ceil(Math.abs(totalSomDeg) / 178);
  let twistStartT = absRemTwist >= 360 ? 0.0 : 0.14;
  let twistEndT = absRemTwist >= 360 ? 0.96 : 0.88;
  if (twistTiming === 'late') {
    twistStartT = absRemTwist >= 300 ? 0.22 : 0.38;
    twistEndT = absRemTwist >= 300 ? 0.98 : 0.90;
  } else if (twistTiming === 'early' && entryMode !== 'hs-end') {
    twistStartT = absRemTwist >= 300 ? 0.04 : 0.08;
    twistEndT = absRemTwist >= 300 ? 0.72 : 0.60;
  }

  // Ensure twist step per frame is ALWAYS <= 144° inside [twistStartT, twistEndT]
  const activeTwSpan = Math.max(0.25, twistEndT - twistStartT);
  const effectiveTwFrames = absRemTwist > 0 ? Math.max(3, Math.ceil((absRemTwist / 142) * (0.74 / activeTwSpan)) + 1) : 3;
  const flightFrames = Math.max(isDouble ? 4 : 3, minFramesForPitch, effectiveTwFrames);

  const tValues = Array.from({ length: flightFrames }, (_, i) =>
    r2(0.14 + (i / (flightFrames - 1)) * 0.74),
  );

  // Wider horizontal flight span for pike/straight or high-frame twists so legs/heads never collide!
  const isLongShape = shape === 'pike' || shape === 'straight';
  const flightSpanX = flightFrames >= 8
    ? 8.55
    : (flightFrames === 7
      ? 7.35
      : (flightFrames === 6
        ? 6.55
        : (flightFrames === 5
          ? (isLongShape ? 6.15 : 5.85)
          : (flightFrames === 4
            ? (isLongShape ? 5.55 : 4.75)
            : (isLongShape ? 4.25 : 3.55)))));
  const flStartX = r2(releaseX + (isLongShape && startFacing === 'right' && entryMode === 'swing' ? 1.20 : 0.85));
  const flEndX = r2(flStartX + flightSpanX);
  const landX = r2(flEndX + 0.65);
  const apexY = isDouble ? 3.56 : 3.32;

  segments.push({
    type: 'ParabolicFlightSegment',
    id: `${rowId}_fl`,
    startPos: [flStartX, 2.42, zFlightStart],
    endPos: [flEndX, 1.04, zLand],
    apexY,
    direction: saltoDir,
    startPitch: r2(releasePitch),
    somersaultDeg: r2(totalSomDeg),
    startTwist: r2(curTwist),
    twistDeg: r2(remTwist),
    twistStartT,
    twistEndT,
    tValues,
    legsTogether: true,
    keyPoses: saltoKeyPoses(tValues, shape, { twisting: Math.abs(twistDeg) > 0 }),
  });

  const endPitch = releasePitch + totalSomDeg;
  const endTwist = curTwist + remTwist;
  segments.push(floorLandingPhase(`${rowId}_land`, landX, zLand, endPitch, endTwist));

  // Add aerial rotation arrow for doubles & twist arrows when twisting
  if (isDouble && Math.abs(twistDeg) === 0) {
    const midX = r2((flStartX + flEndX) * 0.48);
    arrows.push({
      id: `${rowId}_rot`,
      type: 'swingArc',
      pivot: [midX, r2(apexY + 0.18), zLand * 0.6],
      radius: 0.58,
      startDeg: saltoDir === 'CCW' ? 52 : 128,
      endDeg: saltoDir === 'CCW' ? 128 : 52,
    });
  }
  if (twistDeg !== 0 && !(entryMode === 'hs-end' && twistTiming === 'early') && entryMode !== 'wende-hs') {
    const twPhaseIdx = entryCount + (twistTiming === 'late' ? Math.max(1, flightFrames - 2) : (twistTiming === 'early' ? 0 : Math.floor(flightFrames / 2)));
    arrows.push({
      id: `${rowId}_tw`,
      type: 'twistArrow',
      phase: twPhaseIdx,
      turns: twistLabelOverride ?? twistLabel(twistDeg),
      dir: remTwist >= 0 ? 1 : -1,
      radius: 0.28,
      labelOffset: 'auto',
    });
  }

  const stations = entryMode === 'hs-end'
    ? [-2.25, -1.15, -0.05]
    : (entryMode === 'wende-hs' || (saltoDir === 'CW' && startFacing === 'left')
      ? [-2.35, -1.15, 0.25]
      : [-1.95, -0.95, 0.05]);
  const xEnd = isSide ? r2(landX + 0.55) : r2(stations[stations.length - 1] + 0.48);
  const scale = flightFrames >= 6 ? 56 : (flightFrames === 5 ? 60 : (flightFrames === 4 ? 64 : 70));

  return {
    id: rowId,
    rig: makeRig({ xStart: stations[0] - 0.6, xEnd, railY, stations, floorY: 0 }),
    camera: { yaw: isSide ? 14 : 10, pitch: isSide ? 8 : 7, scale },
    segments,
    arrows,
  };
}

const FAMILY_A_SPECS = [
  // Side-of-bars Forward Saltos (facing-left, backward swing, CCW)
  { id: 'cop-mag-PB-IV.5', rows: [{ rowId: 'iv5', layout: 'side', startFacing: 'left', saltoDir: 'CCW', rotations: 2, shape: 'tuck', twistDeg: 0 }] },
  { id: 'cop-mag-PB-IV.12', rows: [{ rowId: 'iv12', layout: 'side', startFacing: 'left', saltoDir: 'CCW', rotations: 2, shape: 'tuck', twistDeg: 360, twistTiming: 'late' }] },
  { id: 'cop-mag-PB-IV.18', rows: [{ rowId: 'iv18', layout: 'side', startFacing: 'left', saltoDir: 'CCW', rotations: 2, shape: 'pike', twistDeg: 180, twistTiming: 'late' }] },
  // Single row: double forward tuck + late 1/2 (side, facing-left CCW)
  {
    id: 'cop-mag-PB-IV.11',
    rows: [
      { rowId: 'iv11_r1', layout: 'side', startFacing: 'left', saltoDir: 'CCW', rotations: 2, shape: 'tuck', twistDeg: 180, twistTiming: 'late' },
    ],
  },
  // End-of-bars Forward Straight Twisting Saltos (facing-left, backward swing, CCW)
  { id: 'cop-mag-PB-IV.8', rows: [{ rowId: 'iv8', layout: 'end', startFacing: 'left', saltoDir: 'CCW', rotations: 1, shape: 'straight', twistDeg: 360, twistTiming: 'mid' }] },
  { id: 'cop-mag-PB-IV.9', rows: [{ rowId: 'iv9', layout: 'end', startFacing: 'left', saltoDir: 'CCW', rotations: 1, shape: 'straight', twistDeg: 540, twistTiming: 'mid' }] },
  {
    id: 'cop-mag-PB-IV.10',
    rows: [
      { rowId: 'iv10_2', layout: 'end', startFacing: 'left', saltoDir: 'CCW', rotations: 1, shape: 'straight', twistDeg: 720, twistTiming: 'mid', twistLabelOverride: '2/1' },
      { rowId: 'iv10_52', layout: 'end', startFacing: 'left', saltoDir: 'CCW', rotations: 1, shape: 'straight', twistDeg: 900, twistTiming: 'mid', twistLabelOverride: '5/2' },
    ],
  },
  // End-of-bars Double Forward Tucked (facing-right, bwd swing to HS, CW!)
  { id: 'cop-mag-PB-IV.15', rows: [{ rowId: 'iv15', layout: 'end', startFacing: 'right', entryMode: 'hs-end', saltoDir: 'CW', rotations: 2, shape: 'tuck', twistDeg: 0 }] },
  // Side-of-bars & End-of-bars Backward Saltos (facing-right, forward swing, CCW)
  {
    id: 'cop-mag-PB-IV.21',
    rows: [
      { rowId: 'iv21_1', layout: 'end', startFacing: 'right', saltoDir: 'CCW', rotations: 1, shape: 'straight', twistDeg: 360, twistTiming: 'mid', twistLabelOverride: '1/1' },
      { rowId: 'iv21_32', layout: 'end', startFacing: 'right', saltoDir: 'CCW', rotations: 1, shape: 'straight', twistDeg: 540, twistTiming: 'mid', twistLabelOverride: '3/2' },
    ],
  },
  { id: 'cop-mag-PB-IV.22', rows: [{ rowId: 'iv22', layout: 'side', startFacing: 'right', saltoDir: 'CCW', rotations: 1, shape: 'straight', twistDeg: 720, twistTiming: 'mid' }] },
  { id: 'cop-mag-PB-IV.28', rows: [{ rowId: 'iv28', layout: 'side', startFacing: 'left', entryMode: 'wende-hs', saltoDir: 'CCW', rotations: 1, shape: 'tuck', twistDeg: 180, twistTiming: 'early' }] },
  // End-of-bars Double Backward Tucked (facing-left, forward swing, CW!)
  { id: 'cop-mag-PB-IV.32', rows: [{ rowId: 'iv32', layout: 'end', startFacing: 'left', saltoDir: 'CW', rotations: 2, shape: 'tuck', twistDeg: 0 }] },
  { id: 'cop-mag-PB-IV.34', rows: [{ rowId: 'iv34', layout: 'side', startFacing: 'right', saltoDir: 'CCW', rotations: 2, shape: 'pike', twistDeg: 0 }] },
  { id: 'cop-mag-PB-IV.36', rows: [{ rowId: 'iv36', layout: 'side', startFacing: 'right', saltoDir: 'CCW', rotations: 2, shape: 'tuck', twistDeg: 360, twistTiming: 'split' }] },
  {
    id: 'cop-mag-PB-IV.40',
    rows: [
      { rowId: 'iv40_late', layout: 'end', startFacing: 'right', saltoDir: 'CCW', rotations: 2, shape: 'tuck', twistDeg: 180, twistTiming: 'late', twistLabelOverride: '½' },
      { rowId: 'iv40_early', layout: 'end', startFacing: 'right', saltoDir: 'CCW', rotations: 2, shape: 'tuck', twistDeg: 180, twistTiming: 'early', twistLabelOverride: '½' },
    ],
  },
];

function compileFamilyA(spec) {
  if (spec.rows.length === 1) {
    const row = buildSupportDismountRow(spec.rows[0]);
    return baseMeta(spec.id, 'pb_dismount_side_v3', {
      rig: row.rig,
      camera: row.camera,
      segments: row.segments,
      arrows: row.arrows,
    });
  }
  return baseMeta(spec.id, 'pb_dismount_side_v3', {
    layout: { rowGapPx: 16, paddingPx: 10 },
    rows: spec.rows.map(buildSupportDismountRow),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY B (5 skills): Group IV Hang-on-End Backward Salto Dismounts
// Extends: pb_dismount_hang_v3 (inspired by hb_dismount_v3 & PB-IV.48)
// ─────────────────────────────────────────────────────────────────────────────

function buildHangDismountRow({ rowId, rotations, shape, twistDeg = 0, twistLabelOverride = null }) {
  const railY = 1.66;
  const stations = [-2.75, -1.35, 0.15];
  const isDouble = rotations >= 2;
  const isLongShape = shape === 'pike' || shape === 'straight';
  const startPitch = -92;
  const somDeg = isDouble ? -672 : -268;
  const minFramesTwist = Math.abs(twistDeg) > 0 ? Math.max(4, Math.ceil(Math.abs(twistDeg) / 130) + 1) : 3;
  const flightFrames = Math.max(isDouble ? 4 : 3, minFramesTwist);
  const tValues = Array.from({ length: flightFrames }, (_, i) => r2(0.14 + (i / (flightFrames - 1)) * 0.74));
  const flStartX = 1.25;
  const flSpan = flightFrames >= 5
    ? (isLongShape ? 5.85 : 5.25)
    : (flightFrames === 4
      ? (isLongShape ? 5.55 : 4.65)
      : (isLongShape ? 4.25 : 3.55));
  const flEndX = r2(flStartX + flSpan);
  const landX = r2(flEndX + 0.65);
  const apexY = isDouble ? 3.58 : 3.36;

  const segments = [
    handstandPhase(`${rowId}_hs`, 0, stations[0], railY, 180, 0, { role: 'entry' }),
    {
      type: 'PbSwingSegment',
      id: `${rowId}_sw`,
      mode: 'under-rail',
      stations: [1, 2],
      angles: [-136, -24],
      radius: 0.9,
      twist: 0,
      legsTogether: true,
      roles: ['setup', 'core'],
    },
    {
      type: 'ParabolicFlightSegment',
      id: `${rowId}_fl`,
      startPos: [flStartX, 2.46, 0],
      endPos: [flEndX, 1.04, 0],
      apexY,
      direction: 'CCW',
      startPitch,
      somersaultDeg: somDeg,
      startTwist: 0,
      twistDeg,
      twistStartT: 0.14,
      twistEndT: 0.86,
      tValues,
      legsTogether: true,
      keyPoses: saltoKeyPoses(tValues, shape, { twisting: twistDeg !== 0, archLayout: isDouble && shape === 'straight' && twistDeg === 0 }),
    },
    floorLandingPhase(`${rowId}_land`, landX, 0, startPitch + somDeg, twistDeg),
  ];

  const arrows = [
    { id: `${rowId}_dir`, type: 'swingArc', pivot: [-0.6, railY, 0], radius: 0.96, startDeg: -148, endDeg: -32 },
  ];
  if (isDouble && twistDeg === 0) {
    arrows.push({ id: `${rowId}_rot`, type: 'swingArc', pivot: [r2((flStartX + flEndX) * 0.5), r2(apexY + 0.18), 0], radius: 0.58, startDeg: 52, endDeg: 128 });
  }
  if (twistDeg !== 0) {
    arrows.push({
      id: `${rowId}_tw`,
      type: 'twistArrow',
      phase: 3 + Math.floor(flightFrames / 2),
      turns: twistLabelOverride ?? twistLabel(twistDeg),
      dir: twistDeg >= 0 ? 1 : -1,
      radius: 0.28,
      labelOffset: 'auto',
    });
  }

  return {
    id: rowId,
    rig: makeRig({ xStart: -3.45, xEnd: 0.65, railY, stations, floorY: 0 }),
    camera: { yaw: 12, pitch: 7, scale: flightFrames >= 5 || isLongShape ? 56 : 62 },
    segments,
    arrows,
  };
}

const FAMILY_B_SPECS = [
  { id: 'cop-mag-PB-IV.43', rows: [{ rowId: 'iv43', rotations: 1, shape: 'straight', twistDeg: 0 }] },
  { id: 'cop-mag-PB-IV.45', rows: [{ rowId: 'iv45', rotations: 2, shape: 'tuck', twistDeg: 0 }] },
  { id: 'cop-mag-PB-IV.46', rows: [{ rowId: 'iv46', rotations: 2, shape: 'pike', twistDeg: 0 }] },
  { id: 'cop-mag-PB-IV.47', rows: [{ rowId: 'iv47', rotations: 2, shape: 'straight', twistDeg: 0 }] },
  {
    id: 'cop-mag-PB-IV.53',
    rows: [
      { rowId: 'iv53_1', rotations: 2, shape: 'tuck', twistDeg: 360, twistLabelOverride: '1/1' },
      { rowId: 'iv53_half', rotations: 2, shape: 'tuck', twistDeg: 180, twistLabelOverride: '½' },
    ],
  },
];

function compileFamilyB(spec) {
  if (spec.rows.length === 1) {
    const row = buildHangDismountRow(spec.rows[0]);
    return baseMeta(spec.id, 'pb_dismount_hang_v3', {
      rig: row.rig,
      camera: row.camera,
      segments: row.segments,
      arrows: row.arrows,
    });
  }
  return baseMeta(spec.id, 'pb_dismount_hang_v3', {
    layout: { rowGapPx: 16, paddingPx: 10 },
    rows: spec.rows.map(buildHangDismountRow),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY C (14 skills): Group II Support-Swing Saltos (Forward & Backward)
// Extends: pb_support_salto_v3
// ─────────────────────────────────────────────────────────────────────────────

function compileFamilyC(cfg) {
  const railY = 1.76;
  const {
    id,
    startFacing,      // 'right' (0) | 'left' (180)
    entryStart = 'swing', // 'swing' | 'hs'
    saltoDir,         // 'CCW' | 'CW'
    saltoDeg,         // total somersault degrees in flight (signed)
    shape,            // 'tuck' | 'pike' | 'straight' | 'straddle'
    twistDeg = 0,
    twistTiming = 'mid',
    exitType,         // 'ua-hang' | 'support' | 'bent-support' | 'hs' | 'hang'
    exitLegDir = 'back', // 'back' | 'fwd' | 'down'
    special = null,   // 'ii39-direct-hs' | 'ii40-straddle-cut'
  } = cfg;

  const startTwist = startFacing === 'right' ? 0 : 180;
  const segments = [];
  const arrows = [];

  if (special === 'ii39-direct-hs' || special === 'ii40-straddle-cut') {
    // II.39 & II.40 share identical Frames 1–5: HS -> backswing -> bottom -> straight forward swing -> straight aerial rise!
    const is40 = special === 'ii40-straddle-cut';
    const stations = is40
      ? [-4.35, -2.95, -1.65, -0.45, 1.20, 2.50, 3.75, 5.05]
      : [-3.85, -2.35, -1.05, 0.05, 1.95, 3.25];
    const p = is40 ? 's40' : 's39';
    segments.push(
      handstandPhase(`${p}_hs0`, 0, stations[0], railY, 180, 0, { role: 'entry' }),
      {
        type: 'PbSwingSegment',
        id: `${p}_sw`,
        mode: 'support',
        stations: [1, 2, 3],
        pitches: [112, 8, -78],
        twist: 0,
        legsTogether: true,
        roles: ['setup', 'setup', 'core'],
        keyPoses: [
          { t: 0, arch: 0, headTilt: 10, lHip: [0, 0, 0], rHip: [0, 0, 0] },
          { t: 0.5, arch: -4, headTilt: 4, lHip: [6, 0, 0], rHip: [6, 0, 0] },
          { t: 1, arch: 2, headTilt: 6, lHip: [4, 0, 0], rHip: [4, 0, 0] },
        ],
      },
      {
        type: 'StaticPhaseSegment',
        id: `${p}_air`,
        role: 'core',
        station: 4,
        pos: [stations[4], 2.74, 0],
        pitch: -136,
        twist: 0,
        arch: 4,
        headTilt: 14,
        lSh: [164, 12, 0],
        rSh: [164, 12, 0],
        lElb: 4,
        rElb: 4,
        lHip: [-4, 0, 0],
        rHip: [-4, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
      },
    );
    if (is40) {
      segments.push(
        {
          type: 'StaticPhaseSegment',
          id: 's40_over',
          role: 'core',
          station: 5,
          pos: [stations[5], 2.95, 0],
          pitch: -255,
          twist: 0,
          arch: -14,
          headTilt: 4,
          lSh: [96, 18, 0],
          rSh: [96, 18, 0],
          lElb: 8,
          rElb: 8,
          lHip: [74, 46, 12],
          rHip: [74, 46, 12],
          lKnee: 0,
          rKnee: 0,
          legsTogether: false,
        },
        {
          type: 'StaticPhaseSegment',
          id: 's40_cut',
          role: 'core',
          station: 6,
          pos: [stations[6], 2.46, 0],
          pitch: -334,
          twist: 0,
          arch: -16,
          headTilt: 4,
          lSh: [42, 16, 0],
          rSh: [42, 16, 0],
          lElb: 6,
          rElb: 6,
          lHip: [92, 54, 14],
          rHip: [92, 54, 14],
          lKnee: 0,
          rKnee: 0,
          legsTogether: false,
        },
        supportFrontHighPhase('s40_sup', 7, stations[7], railY, -360, 0),
      );
      arrows.push(
        { id: 's40_dir', type: 'swingArc', pivot: [stations[2], railY, 0], radius: 0.92, startDeg: -146, endDeg: -34 },
        { id: 's40_rot', type: 'swingArc', pivot: [stations[5], 3.36, 0], radius: 0.54, startDeg: 48, endDeg: 132 },
      );
      return baseMeta(id, 'pb_support_salto_v3', {
        rig: makeRig({ xStart: stations[0] - 0.65, xEnd: stations[7] + 0.85, railY, stations, floorY: 0.65 }),
        camera: { yaw: 12, pitch: 6, scale: 56 },
        segments,
        arrows,
      });
    }
    segments.push(handstandPhase('s39_hs1', 5, stations[5], railY, -180, 0, { role: 'exit' }));
    arrows.push({ id: 's39_dir', type: 'swingArc', pivot: [stations[2], railY, 0], radius: 0.92, startDeg: -146, endDeg: -34 });
    return baseMeta(id, 'pb_support_salto_v3', {
      rig: makeRig({ xStart: -4.25, xEnd: 3.95, railY, stations, floorY: 0.65 }),
      camera: { yaw: 8, pitch: 6, scale: 66 },
      segments,
      arrows,
    });
  }

  // Entry pitches + anatomical leg-above-rail keyPoses!
  const isHsEntry = entryStart === 'hs';
  let entryPitches;
  let entryKeyPoses;
  let swArcStart = -148;
  let swArcEnd = -36;
  let flStartPitch;
  if (saltoDir === 'CW' && startFacing === 'right') {
    // MIRRORED II.111 & II.119: facing-right, high fwd swing (-14, hipFlex 110) -> bottom -> high backswing (+116), CW!
    if (cfg.id === 'cop-mag-PB-II.119') {
      entryPitches = [18, 114];
      entryKeyPoses = [
        { t: 0, arch: -4, headTilt: 4, lHip: [8, 0, 0], rHip: [8, 0, 0] },
        { t: 1, arch: 2, headTilt: 12, lHip: [0, 0, 0], rHip: [0, 0, 0] },
      ];
    } else {
      entryPitches = [-52, 12, 108];
      entryKeyPoses = [
        { t: 0, arch: -2, headTilt: 4, lHip: [32, 0, 0], rHip: [32, 0, 0] },
        { t: 0.5, arch: -4, headTilt: 4, lHip: [6, 0, 0], rHip: [6, 0, 0] },
        { t: 1, arch: 0, headTilt: 10, lHip: [0, 0, 0], rHip: [0, 0, 0] },
      ];
    }
    swArcStart = -38;
    swArcEnd = -146;
    flStartPitch = 132;
  } else if (startFacing === 'left') {
    // Standard Group II forward salto: facing-left, open straight fwd swing (+52, hipFlex 32) -> high backswing (-122), CCW!
    entryPitches = [52, -122];
    entryKeyPoses = [
      { t: 0, arch: -2, headTilt: 4, lHip: [32, 0, 0], rHip: [32, 0, 0] },
      { t: 1, arch: 2, headTilt: 10, lHip: [0, 0, 0], rHip: [0, 0, 0] },
    ];
    flStartPitch = -102;
  } else {
    // Standard Group II backward salto: facing-right, (HS ->) backswing (+120) -> open straight fwd swing (-52, hipFlex 32), CCW!
    entryPitches = isHsEntry ? [176, 106, -52] : [120, 4, -52];
    entryKeyPoses = isHsEntry
      ? [
        { t: 0, arch: 0, headTilt: 16, lHip: [0, 0, 0], rHip: [0, 0, 0] },
        { t: 0.5, arch: 0, headTilt: 10, lHip: [0, 0, 0], rHip: [0, 0, 0] },
        { t: 1, arch: -2, headTilt: 4, lHip: [32, 0, 0], rHip: [32, 0, 0] },
      ]
      : [
        { t: 0, arch: 0, headTilt: 10, lHip: [0, 0, 0], rHip: [0, 0, 0] },
        { t: 0.5, arch: -4, headTilt: 4, lHip: [6, 0, 0], rHip: [6, 0, 0] },
        { t: 1, arch: -2, headTilt: 4, lHip: [32, 0, 0], rHip: [32, 0, 0] },
      ];
    flStartPitch = -84;
  }

  const entryCount = entryPitches.length;
  const isDouble = Math.abs(saltoDeg) > 480;
  const isLongShape = shape === 'pike' || shape === 'straight' || shape === 'straddle';
  const minFramesPitch = Math.ceil(Math.abs(saltoDeg) / 172);
  const minFramesTwist = Math.abs(twistDeg) > 0 ? Math.max(3, Math.ceil(Math.abs(twistDeg) / 130) + 1) : 3;
  const flightFrames = Math.max(isDouble ? 4 : 3, minFramesPitch, minFramesTwist);

  const exitCount = exitType === 'hang' ? 2 : 1;
  const entryStep = (saltoDir === 'CW' && startFacing === 'right') ? 1.32 : 1.15;
  const entryStations = Array.from({ length: entryCount }, (_, i) => r2(-3.55 + i * entryStep));
  const flStartX = r2(entryStations[entryCount - 1] + 1.28);
  const flSpan = flightFrames >= 4 ? (isLongShape ? 5.95 : 5.65) : (isLongShape ? 4.15 : 3.55);
  const flEndX = r2(flStartX + flSpan);
  const exitStation0 = r2(flEndX + (exitType === 'hang' ? 1.35 : 0.95));
  const stations = [...entryStations, r2((flStartX + flEndX) * 0.5), exitStation0];
  if (exitCount === 2) stations.push(r2(exitStation0 + 1.90));

  segments.push({
    type: 'PbSwingSegment',
    id: `${id.slice(-5)}_sw`,
    mode: 'support',
    stations: Array.from({ length: entryCount }, (_, i) => i),
    pitches: entryPitches,
    twist: startTwist,
    legsTogether: true,
    roles: entryPitches.map((_, i) => (i === 0 ? 'entry' : 'setup')),
    keyPoses: entryKeyPoses,
  });

  const tValues = Array.from({ length: flightFrames }, (_, i) => r2(0.14 + (i / (flightFrames - 1)) * 0.72));
  const keyPoses = saltoKeyPoses(tValues, shape, { twisting: twistDeg !== 0, openLast: true });

  // II.40: final aerial frame shows explicit straddle cut forward
  if (special === 'ii40-straddle-cut') {
    keyPoses[keyPoses.length - 1] = {
      t: tValues[tValues.length - 1],
      arch: -16,
      headTilt: 4,
      lSh: [42, 16, 0],
      rSh: [42, 16, 0],
      lElb: 6,
      rElb: 6,
      lHip: [92, 54, 14],
      rHip: [92, 54, 14],
      lKnee: 0,
      rKnee: 0,
      legsTogether: false,
    };
  }

  let twistStartT = 0.14;
  let twistEndT = 0.88;
  if (twistTiming === 'late') { twistStartT = 0.34; twistEndT = 0.90; }

  segments.push({
    type: 'ParabolicFlightSegment',
    id: `${id.slice(-5)}_fl`,
    startPos: [flStartX, 2.38, 0],
    endPos: [flEndX, 2.18, 0],
    apexY: isDouble ? 3.46 : 3.16,
    direction: saltoDir,
    startPitch: r2(flStartPitch),
    somersaultDeg: r2(saltoDeg),
    startTwist,
    twistDeg,
    twistStartT,
    twistEndT,
    tValues,
    legsTogether: shape !== 'straddle' && special !== 'ii40-straddle-cut',
    keyPoses,
  });

  const endPitch = flStartPitch + saltoDeg;
  const endTwist = startTwist + twistDeg;
  const base360 = Math.round(endPitch / 360) * 360;
  const endCos = Math.cos(endTwist * DEG);
  const exitStIdx = entryCount + 1;

  if (exitType === 'ua-hang') {
    // Higher horizontal backswing legs on 5/4 forward saltos while keeping pelvis safely below railY - 0.12!
    let localP = 0;
    let hipFlex = 6;
    if (exitLegDir === 'back') {
      localP = endCos >= 0 ? 52 : -52;
      hipFlex = -28;
    } else if (exitLegDir === 'fwd') {
      localP = endCos >= 0 ? -42 : 42;
      hipFlex = 14;
    } else {
      localP = endCos >= 0 ? 22 : -22;
    }
    segments.push(uaHangPhase(`${id.slice(-5)}_ua`, exitStIdx, stations[exitStIdx], railY, base360 + localP, endTwist, { hipFlex }));
  } else if (exitType === 'support') {
    segments.push(supportFrontHighPhase(`${id.slice(-5)}_sup`, exitStIdx, stations[exitStIdx], railY, base360, endTwist));
  } else if (exitType === 'bent-support') {
    // II.107: Low bent-arm support push-up catch (facing-left, legs horizontal back-right!)
    const localP = endCos >= 0 ? 78 : -78;
    segments.push(supportPhase(`${id.slice(-5)}_bsup`, exitStIdx, stations[exitStIdx], railY, base360 + localP, endTwist, {
      pos: [r2(stations[exitStIdx]), r2(railY + 0.14), 0],
      lSh: [58, 22, 0],
      rSh: [58, 22, 0],
      elb: 62,
      hipFlex: 4,
      allowBentArms: true,
    }));
  } else if (exitType === 'hang') {
    // II.101 & II.111: forward-reaching prone catch -> collinear swinging hang below rails (feet left when facing right, right when facing left)!
    segments.push(proneCatchPhase(`${id.slice(-5)}_catch`, exitStIdx, stations[exitStIdx], railY, base360, endTwist));
    const hangLocalP = endCos >= 0 ? 20 : -20;
    segments.push(hangPhase(`${id.slice(-5)}_hang`, exitStIdx + 1, stations[exitStIdx + 1], railY, base360 + hangLocalP, endTwist, {
      hipFlex: 6,
    }));
    arrows.push({
      id: `${id.slice(-5)}_drop`,
      type: 'swingArc',
      pivot: [stations[exitStIdx], railY, 0],
      radius: 0.72,
      startDeg: endCos >= 0 ? -160 : -20,
      endDeg: endCos >= 0 ? -108 : -72,
    });
  }

  // Swing arrow under entry
  const swPivotX = entryCount >= 2 ? r2((entryStations[0] + entryStations[1]) * 0.5) : entryStations[0];
  arrows.push({ id: `${id.slice(-5)}_dir`, type: 'swingArc', pivot: [swPivotX, railY, 0], radius: 0.88, startDeg: swArcStart, endDeg: swArcEnd });

  // Aerial rotation arrow
  arrows.push({
    id: `${id.slice(-5)}_rot`,
    type: 'swingArc',
    pivot: [r2((flStartX + flEndX) * 0.5), r2(isDouble ? 3.62 : 3.36), 0],
    radius: 0.54,
    startDeg: saltoDir === 'CCW' ? 48 : 132,
    endDeg: saltoDir === 'CCW' ? 132 : 48,
  });

  if (twistDeg !== 0) {
    const twIdx = entryCount + (twistTiming === 'late' ? Math.max(1, flightFrames - 2) : Math.floor(flightFrames / 2));
    arrows.push({
      id: `${id.slice(-5)}_tw`,
      type: 'twistArrow',
      phase: twIdx,
      turns: twistLabel(twistDeg),
      dir: twistDeg >= 0 ? 1 : -1,
      radius: 0.28,
      labelOffset: 'auto',
    });
  }

  const lastSt = stations[stations.length - 1];
  return baseMeta(id, 'pb_support_salto_v3', {
    rig: makeRig({ xStart: stations[0] - 0.7, xEnd: lastSt + 0.85, railY, stations, floorY: 0.55 }),
    camera: { yaw: 8, pitch: 6, scale: flightFrames >= 4 || exitCount === 2 ? 60 : 64 },
    segments,
    arrows,
  });
}

const FAMILY_C_SPECS = [
  // Backward saltos from support (facing-right, CCW)
  { id: 'cop-mag-PB-II.39', startFacing: 'right', saltoDir: 'CCW', special: 'ii39-direct-hs' },
  { id: 'cop-mag-PB-II.40', startFacing: 'right', entryStart: 'swing', saltoDir: 'CCW', saltoDeg: -315, shape: 'pike', exitType: 'support', special: 'ii40-straddle-cut' },
  { id: 'cop-mag-PB-II.47', startFacing: 'right', entryStart: 'hs', saltoDir: 'CCW', saltoDeg: -600, shape: 'tuck', exitType: 'ua-hang', exitLegDir: 'back' },
  { id: 'cop-mag-PB-II.52', startFacing: 'right', entryStart: 'swing', saltoDir: 'CCW', saltoDeg: -455, shape: 'tuck', twistDeg: 180, twistTiming: 'late', exitType: 'ua-hang', exitLegDir: 'back' },
  { id: 'cop-mag-PB-II.54', startFacing: 'right', entryStart: 'hs', saltoDir: 'CCW', saltoDeg: -620, shape: 'tuck', twistDeg: 180, twistTiming: 'late', exitType: 'ua-hang', exitLegDir: 'fwd' },
  // Forward saltos from support (standard: facing-left, CCW)
  { id: 'cop-mag-PB-II.101', startFacing: 'left', entryStart: 'swing', saltoDir: 'CCW', saltoDeg: -356, shape: 'straddle', exitType: 'hang' },
  { id: 'cop-mag-PB-II.105', startFacing: 'left', entryStart: 'swing', saltoDir: 'CCW', saltoDeg: -292, shape: 'pike', exitType: 'support' },
  { id: 'cop-mag-PB-II.106', startFacing: 'left', entryStart: 'swing', saltoDir: 'CCW', saltoDeg: -362, shape: 'straddle', exitType: 'ua-hang', exitLegDir: 'back' },
  { id: 'cop-mag-PB-II.107', startFacing: 'left', entryStart: 'swing', saltoDir: 'CCW', saltoDeg: -356, shape: 'straddle', exitType: 'bent-support' },
  { id: 'cop-mag-PB-II.113', startFacing: 'left', entryStart: 'swing', saltoDir: 'CCW', saltoDeg: -618, shape: 'tuck', exitType: 'ua-hang', exitLegDir: 'fwd' },
  { id: 'cop-mag-PB-II.114', startFacing: 'left', entryStart: 'swing', saltoDir: 'CCW', saltoDeg: -618, shape: 'pike', exitType: 'ua-hang', exitLegDir: 'fwd' },
  { id: 'cop-mag-PB-II.117', startFacing: 'left', entryStart: 'swing', saltoDir: 'CCW', saltoDeg: -360, shape: 'straight', exitType: 'ua-hang', exitLegDir: 'back' },
  // MIRRORED Forward saltos from support (facing-right, CW!)
  { id: 'cop-mag-PB-II.111', startFacing: 'right', entryStart: 'swing', saltoDir: 'CW', saltoDeg: 356, shape: 'pike', exitType: 'hang' },
  { id: 'cop-mag-PB-II.119', startFacing: 'right', entryStart: 'swing', saltoDir: 'CW', saltoDeg: 278, shape: 'straight', twistDeg: 360, twistTiming: 'mid', exitType: 'ua-hang', exitLegDir: 'fwd' },
];

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY D (5 skills): Group III Moy Variants
// Extends: pb_moy_v2 (EXISTING PB family!)
// ─────────────────────────────────────────────────────────────────────────────

function moyUnderRailEntry(prefix, railY, { kneeBend = 0, straddleUnder = false } = {}) {
  return [
    handstandPhase(`${prefix}_hs`, 0, -3.25, railY, 180, 0, { role: 'entry' }),
    {
      type: 'BarSwingSegment',
      id: `${prefix}_sw`,
      station: 1,
      pivot: 'pbMid',
      direction: 'CCW',
      twist: 0,
      gripHalfGap: 0.24,
      radius: 0.9,
      legsTogether: !straddleUnder,
      angles: [-152, -92, -34],
      exactAngles: true,
      roles: ['setup', 'setup', 'core'],
      keyPoses: [
        { t: 0, arch: 6, headTilt: 8, lSh: [168, 12, 0], rSh: [168, 12, 0], lHip: [-6, 0, 0], rHip: [-6, 0, 0], lKnee: 0, rKnee: 0 },
        {
          t: 0.5,
          arch: -14,
          headTilt: -6,
          lSh: [168, 12, 0],
          rSh: [168, 12, 0],
          lHip: straddleUnder ? [44, 48, 12] : [44, 0, 0],
          rHip: straddleUnder ? [44, 48, 12] : [44, 0, 0],
          lKnee: kneeBend,
          rKnee: kneeBend,
          ...(kneeBend > 0 ? { allowBentLegs: true } : {}),
        },
        {
          t: 1,
          arch: -20,
          headTilt: -10,
          lSh: [158, 12, 0],
          rSh: [158, 12, 0],
          lHip: straddleUnder ? [86, 52, 14] : [96, 0, 0],
          rHip: straddleUnder ? [86, 52, 14] : [96, 0, 0],
          lKnee: kneeBend > 0 ? Math.round(kneeBend * 0.7) : 0,
          rKnee: kneeBend > 0 ? Math.round(kneeBend * 0.7) : 0,
          ...(kneeBend > 0 ? { allowBentLegs: true } : {}),
        },
      ],
    },
  ];
}

function compileFamilyD(id) {
  const railY = 1.76;
  if (id === 'cop-mag-PB-III.8') {
    // Moy piked + straddled cut backward & 1/2 turn to upper arm hang (6 crisp frames matching CoP, clean spacing!)
    const stations = [-3.35, -1.90, -0.25, 1.35, 3.40];
    const segments = [
      handstandPhase('m8_hs', 0, stations[0], railY, 180, 0, { role: 'entry' }),
      {
        type: 'BarSwingSegment',
        id: 'm8_sw',
        station: 1,
        pivot: 'pbMid',
        direction: 'CCW',
        twist: 0,
        gripHalfGap: 0.24,
        radius: 0.9,
        legsTogether: true,
        angles: [-142, -46],
        exactAngles: true,
        roles: ['setup', 'setup'],
        keyPoses: [
          { t: 0, arch: -4, headTilt: 4, lSh: [168, 12, 0], rSh: [168, 12, 0], lHip: [18, 0, 0], rHip: [18, 0, 0], lKnee: 0, rKnee: 0 },
          { t: 1, arch: -18, headTilt: -8, lSh: [162, 12, 0], rSh: [162, 12, 0], lHip: [74, 0, 0], rHip: [74, 0, 0], lKnee: 0, rKnee: 0 },
        ],
      },
      {
        type: 'StaticPhaseSegment',
        id: 'm8_rise',
        role: 'core',
        station: 2,
        pos: [stations[2], r2(railY + 0.36), 0],
        pitch: -18,
        twist: 0,
        arch: -14,
        headTilt: 4,
        lSh: [24, 18, 0],
        rSh: [24, 18, 0],
        lElb: 12,
        rElb: 12,
        lHip: [92, 42, 12],
        rHip: [92, 42, 12],
        lKnee: 0,
        rKnee: 0,
        legsTogether: false,
      },
      {
        type: 'StaticPhaseSegment',
        id: 'm8_cut',
        role: 'core',
        station: 3,
        pos: [stations[3], r2(railY + 0.56), 0],
        pitch: 12,
        twist: 90,
        activeTwistDeg: 90,
        arch: -14,
        headTilt: 4,
        lSh: [72, 22, 0],
        rSh: [42, 22, 0],
        lElb: 16,
        rElb: 16,
        lHip: [82, 54, 14],
        rHip: [82, 54, 14],
        lKnee: 0,
        rKnee: 0,
        legsTogether: false,
      },
      uaHangPhase('m8_ua', 4, stations[4], railY, 54, 180, { activeTwistDeg: 90, hipFlex: 78, arch: -10 }),
    ];
    return baseMeta(id, 'pb_moy_v2', {
      rig: makeRig({ xStart: -4.05, xEnd: 4.15, railY, stations, floorY: 0.45 }),
      camera: { yaw: 10, pitch: 8, scale: 64 },
      segments,
      arrows: [
        { id: 'm8_dir', type: 'swingArc', pivot: [stations[1], railY, 0], radius: 0.98, startDeg: -148, endDeg: -34 },
        { id: 'm8_tw', type: 'twistArrow', phase: 4, turns: '½', dir: 1, radius: 0.28, labelOffset: 'auto' },
      ],
    });
  }

  if (id === 'cop-mag-PB-III.9') {
    // Moy piked + 1/1 turn to upper arm hang (ends facing-right, legs back-left!)
    const stations = [-3.35, -1.85, 0.15, 1.35, 2.55, 3.75];
    const segments = [
      ...moyUnderRailEntry('m9', railY),
      {
        type: 'StaticPhaseSegment',
        id: 'm9_t1',
        role: 'core',
        station: 2,
        pos: [0.15, 2.48, 0],
        pitch: -18,
        twist: 110,
        activeTwistDeg: 110,
        arch: 4,
        headTilt: 8,
        lSh: [152, 24, 0],
        rSh: [36, 22, 0],
        lElb: 10,
        rElb: 14,
        lHip: [8, 0, 0],
        rHip: [8, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
      },
      {
        type: 'StaticPhaseSegment',
        id: 'm9_t2',
        role: 'core',
        station: 3,
        pos: [1.35, 2.56, 0],
        pitch: 10,
        twist: 235,
        activeTwistDeg: 125,
        arch: 2,
        headTilt: 8,
        lSh: [42, 18, 0],
        rSh: [148, 22, 0],
        lElb: 14,
        rElb: 10,
        lHip: [6, 0, 0],
        rHip: [6, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
      },
      {
        type: 'StaticPhaseSegment',
        id: 'm9_t3',
        role: 'core',
        station: 4,
        pos: [2.55, 2.16, 0],
        pitch: 32,
        twist: 355,
        activeTwistDeg: 120,
        arch: 4,
        headTilt: 10,
        lSh: [48, 36, 0],
        rSh: [48, 36, 0],
        lElb: 42,
        rElb: 42,
        lHip: [4, 0, 0],
        rHip: [4, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
      },
      uaHangPhase('m9_ua', 5, stations[5], railY, 48, 360, { activeTwistDeg: 5, hipFlex: -10 }),
    ];
    return baseMeta(id, 'pb_moy_v2', {
      rig: makeRig({ xStart: -4.05, xEnd: 4.55, railY, stations, floorY: 0.45 }),
      camera: { yaw: 10, pitch: 8, scale: 62 },
      segments,
      arrows: [
        { id: 'm9_dir', type: 'swingArc', pivot: [-1.85, railY, 0], radius: 0.98, startDeg: -148, endDeg: -34 },
        { id: 'm9_tw', type: 'twistArrow', phase: 5, turns: '1/1', dir: 1, radius: 0.28, labelOffset: 'auto' },
      ],
    });
  }

  if (id === 'cop-mag-PB-III.10') {
    // 2 rows: Row 1 tucked, Row 2 piked — Moy (CCW) -> arched release (butt & shoulders above bars, feet low) -> CW forward salto to UA hang!
    const buildMoySaltoRow = (rowId, shape) => {
      const isPike = shape === 'pike';
      const flStartX = 0.45;
      const flEndX = isPike ? 4.25 : 3.85;
      const uaX = r2(flEndX + 0.95);
      const stations = [-3.65, -2.20, -0.75, r2((flStartX + flEndX) * 0.5), uaX];
      const tValues = [0.14, 0.50, 0.86];
      const flPoses = saltoKeyPoses(tValues, shape, { openLast: true });
      if (isPike) {
        flPoses[flPoses.length - 1] = {
          t: tValues[tValues.length - 1],
          arch: -10,
          headTilt: 4,
          lSh: [116, 16, 0],
          rSh: [116, 16, 0],
          lElb: 10,
          rElb: 10,
          lHip: [74, 0, 0],
          rHip: [74, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
        };
      }
      return {
        id: rowId,
        rig: makeRig({ xStart: -4.25, xEnd: uaX + 0.75, railY, stations, floorY: 0.45 }),
        camera: { yaw: 8, pitch: 7, scale: 54 },
        segments: [
          handstandPhase(`${rowId}_hs`, 0, stations[0], railY, 180, 0, { role: 'entry' }),
          {
            type: 'BarSwingSegment',
            id: `${rowId}_sw`,
            station: 1,
            pivot: 'pbMid',
            direction: 'CCW',
            twist: 0,
            gripHalfGap: 0.24,
            radius: 0.9,
            legsTogether: true,
            angles: [-148, -76],
            exactAngles: true,
            roles: ['setup', 'setup'],
            keyPoses: [
              { t: 0, arch: 6, headTilt: 8, lSh: [168, 12, 0], rSh: [168, 12, 0], lHip: [-6, 0, 0], rHip: [-6, 0, 0], lKnee: 0, rKnee: 0 },
              { t: 1, arch: 6, headTilt: 2, lSh: [168, 12, 0], rSh: [168, 12, 0], lHip: [12, 0, 0], rHip: [12, 0, 0], lKnee: 0, rKnee: 0 },
            ],
          },
          {
            type: 'StaticPhaseSegment',
            id: `${rowId}_arch`,
            role: 'core',
            station: 2,
            pos: [stations[2], r2(railY + 0.42), 0],
            pitch: -108,
            twist: 0,
            arch: 34,
            headTilt: 10,
            lSh: [162, 12, 0],
            rSh: [162, 12, 0],
            lElb: 14,
            rElb: 14,
            lHip: [-36, 0, 0],
            rHip: [-36, 0, 0],
            lKnee: 10,
            rKnee: 10,
            legsTogether: true,
          },
          {
            type: 'ParabolicFlightSegment',
            id: `${rowId}_fl`,
            startPos: [flStartX, 2.38, 0],
            endPos: [flEndX, 2.38, 0],
            apexY: 3.28,
            direction: 'CW',
            counterRotationRelease: true,
            startPitch: 42,
            somersaultDeg: 284,
            startTwist: 0,
            twistDeg: 0,
            tValues,
            legsTogether: true,
            keyPoses: flPoses,
          },
          uaHangPhase(`${rowId}_ua`, 4, stations[4], railY, 326, 0, { hipFlex: 18 }),
        ],
        arrows: [
          { id: `${rowId}_dir`, type: 'swingArc', pivot: [stations[1], railY, 0], radius: 0.96, startDeg: -148, endDeg: -34 },
          { id: `${rowId}_rot`, type: 'swingArc', pivot: [r2((flStartX + flEndX) * 0.5), 3.12, 0], radius: 0.54, startDeg: 132, endDeg: 48 },
        ],
      };
    };
    return baseMeta(id, 'pb_moy_v2', {
      layout: { rowGapPx: 14, paddingPx: 10 },
      rows: [buildMoySaltoRow('m10_tuck', 'tuck'), buildMoySaltoRow('m10_pike', 'pike')],
    });
  }

  // III.14 (bent legs) & III.15 (straight legs together — CoP drawing shows straight legs!) — diagonal pull-through Frame 5!
  const isBent = id === 'cop-mag-PB-III.14';
  const p = isBent ? 'm14' : 'm15';
  const stations = isBent ? [-3.35, -1.75, -0.15, 1.55, 2.85] : [-3.35, -1.75, -0.15, 1.55, 3.25];
  const entrySegs = isBent
    ? moyUnderRailEntry(p, railY, { kneeBend: 88, straddleUnder: false })
    : [
      handstandPhase(`${p}_hs`, 0, stations[0], railY, 180, 0, { role: 'entry' }),
      {
        type: 'BarSwingSegment',
        id: `${p}_sw`,
        station: 1,
        pivot: 'pbMid',
        direction: 'CCW',
        twist: 0,
        gripHalfGap: 0.24,
        radius: 0.9,
        legsTogether: true,
        angles: [-146, -42],
        exactAngles: true,
        roles: ['setup', 'core'],
        keyPoses: [
          { t: 0, arch: 4, headTilt: 6, lSh: [168, 12, 0], rSh: [168, 12, 0], lHip: [-4, 0, 0], rHip: [-4, 0, 0], lKnee: 0, rKnee: 0 },
          { t: 1, arch: -16, headTilt: -6, lSh: [160, 12, 0], rSh: [160, 12, 0], lHip: [84, 0, 0], rHip: [84, 0, 0], lKnee: 0, rKnee: 0 },
        ],
      },
    ];
  const segments = [
    ...entrySegs,
    supportPhase(`${p}_rise`, 2, stations[2], railY, isBent ? -82 : -74, 0, {
      role: 'core',
      pos: [r2(stations[2] + (isBent ? 0.72 : 0.68)), r2(railY + (isBent ? 0.42 : 0.36)), 0],
      lSh: [isBent ? 148 : 142, 12, 0],
      rSh: [isBent ? 148 : 142, 12, 0],
      hipFlex: isBent ? 52 : 40,
      arch: isBent ? -10 : -8,
      headTilt: 6,
    }),
    supportFrontHighPhase(`${p}_fwd`, 3, stations[3], railY, 0, 0, { role: 'core' }),
    supportPhase(`${p}_end`, 4, stations[4], railY, 6, 0, { role: 'exit', hipFlex: 8 }),
  ];
  return baseMeta(id, 'pb_moy_v2', {
    rig: makeRig({ xStart: -3.95, xEnd: 3.85, railY, stations, floorY: 0.45 }),
    camera: { yaw: 8, pitch: 7, scale: 64 },
    segments,
    arrows: [
      { id: `${p}_dir`, type: 'swingArc', pivot: [stations[1], railY, 0], radius: 0.98, startDeg: -148, endDeg: -34 },
    ],
  });
}

const FAMILY_D_IDS = [
  'cop-mag-PB-III.8',
  'cop-mag-PB-III.9',
  'cop-mag-PB-III.10',
  'cop-mag-PB-III.14',
  'cop-mag-PB-III.15',
];

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY E (16 skills): Group III Giant Swing Backward Variants
// Extends: pb_giant_v3 (inspired by PB-III.21, PB-III.59, hb_giant_v3)
// ─────────────────────────────────────────────────────────────────────────────

function giantEntryPhases(prefix, railY, st0, st1, st2, { includeHs = false, stHs = null } = {}) {
  const out = [];
  if (includeHs && stHs != null) {
    out.push({
      type: 'PbSwingSegment',
      id: `${prefix}_drop`,
      mode: 'to-handstand',
      stations: [stHs, st0],
      pitches: [180, 126],
      twist: 0,
      legsTogether: true,
      roles: ['entry', 'setup'],
    });
  } else {
    out.push({
      type: 'PbSwingSegment',
      id: `${prefix}_drop`,
      mode: 'to-handstand',
      stations: [st0],
      pitches: [132],
      twist: 0,
      legsTogether: true,
      roles: ['entry'],
    });
  }
  out.push(
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_u1`,
      role: 'setup',
      station: st1,
      pos: [0, railY - 0.62, 0], // x overwritten by caller
      pitch: 10,
      twist: 0,
      arch: -6,
      headTilt: 0,
      lSh: [144, 4, 0],
      rSh: [144, 4, 0],
      lElb: 0,
      rElb: 0,
      lHip: [18, 0, 0],
      rHip: [18, 0, 0],
      lKnee: 34,
      rKnee: 34,
      legsTogether: true,
      allowBentLegs: true,
      straightArms: [-0.72, -0.69, 0],
      pins: { lHand: { anchor: 'pbRailL' }, rHand: { anchor: 'pbRailR' } },
    },
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_u2`,
      role: 'setup',
      station: st2,
      pos: [0, railY - 0.62, 0], // x overwritten by caller
      pitch: -52,
      twist: 0,
      arch: -6,
      headTilt: 0,
      lSh: [126, 4, 0],
      rSh: [126, 4, 0],
      lElb: 0,
      rElb: 0,
      lHip: [-4, 0, 0],
      rHip: [-4, 0, 0],
      lKnee: 32,
      rKnee: 32,
      legsTogether: true,
      allowBentLegs: true,
      straightArms: [-0.26, -0.97, 0],
      pins: { lHand: { anchor: 'pbRailL' }, rHand: { anchor: 'pbRailR' } },
    },
  );
  return out;
}

function compileFamilyE(cfg) {
  const railY = 1.78;
  const { id, mode, shape = 'tuck', twistDeg = 0, exitType = 'ua-hang', exitLegDir = 'back', includeHs = false } = cfg;
  const pfx = id.replace(/[^a-zA-Z0-9]/g, '').slice(-5);

  if (mode === 'to-hs-1rail' || mode === 'swing-down-salto-hang') {
    const stations = [-3.65, -2.15, -0.98, 0.14, 1.42, 2.75];
    const entry = giantEntryPhases(pfx, railY, 1, 2, 3, { includeHs: true, stHs: 0 });
    entry[1].pos[0] = stations[2];
    entry[2].pos[0] = stations[3];

    if (mode === 'to-hs-1rail') {
      // III.22: Giant swing bwd -> airborne hop -> 1-rail handstand (facing-left/chest -X on 1 rail)
      const segments = [
        ...entry,
        {
          type: 'StaticPhaseSegment',
          id: `${pfx}_hop`,
          role: 'core',
          station: 4,
          pos: [stations[4], 2.52, -0.16],
          pitch: -148,
          twist: 0,
          arch: -4,
          headTilt: 10,
          lSh: [162, 10, 0],
          rSh: [162, 10, 0],
          lElb: 6,
          rElb: 6,
          lHip: [6, 0, 0],
          rHip: [6, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
        },
        handstandPhase(`${pfx}_hs1`, 5, stations[5], railY, -180, 0, {
          oneRail: true,
          rail: 'pbRailL',
        }),
      ];
      return baseMeta(id, 'pb_giant_v3', {
        rig: makeRig({ xStart: -4.25, xEnd: 3.45, railY, stations, floorY: 0.5 }),
        camera: { yaw: 12, pitch: 8, scale: 66 },
        segments,
        arrows: [{ id: `${pfx}_dir`, type: 'swingArc', pivot: [-0.42, railY, 0], radius: 1.06, startDeg: -150, endDeg: -28 }],
      });
    }

    // III.38: Swing down with salto backward straight to hang (clearly airborne salto past inverted -> aligned hang)
    const stations38 = [-3.65, -2.15, -0.98, 0.14, 1.50, 2.95];
    const segments = [
      ...entry,
      {
        type: 'StaticPhaseSegment',
        id: `${pfx}_air`,
        role: 'core',
        station: 4,
        pos: [stations38[4], 3.14, 0],
        pitch: -210,
        twist: 0,
        arch: 4,
        headTilt: 8,
        lSh: [134, 18, 0],
        rSh: [134, 18, 0],
        lElb: 24,
        rElb: 24,
        lHip: [0, 0, 0],
        rHip: [0, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
        allowBentArms: true,
      },
      hangPhase(`${pfx}_hang`, 5, stations38[5], railY, -340, 0, { hipFlex: 6 }),
    ];
    return baseMeta(id, 'pb_giant_v3', {
      rig: makeRig({ xStart: -4.0, xEnd: 3.65, railY, stations: stations38, floorY: 0.5 }),
      camera: { yaw: 8, pitch: 6, scale: 66 },
      segments,
      arrows: [
        { id: `${pfx}_dir`, type: 'swingArc', pivot: [-0.42, railY, 0], radius: 1.06, startDeg: -150, endDeg: 18 },
        { id: `${pfx}_rot`, type: 'swingArc', pivot: [stations38[4], 3.22, 0], radius: 0.56, startDeg: 45, endDeg: 135 },
      ],
    });
  }

  if (mode === 'half-turn-hs') {
    // III.39 (to UA: F5 clearly airborne!) & III.40 (to support: F4 clearly airborne + F6 right hand on pbRailL!)
    const isSupExit = exitType === 'support';
    const stations = [-3.65, -2.50, -1.35, -0.15, 1.05, 2.25, 3.45];
    const entry = giantEntryPhases(pfx, railY, 0, 1, 2);
    entry[1].pos[0] = stations[1];
    entry[2].pos[0] = stations[2];
    const segments = [
      ...entry,
      isSupExit
        ? {
          type: 'StaticPhaseSegment',
          id: `${pfx}_rise`,
          role: 'core',
          station: 3,
          pos: [stations[3], r2(railY + 1.08), 0],
          pitch: -146,
          twist: 25,
          activeTwistDeg: 25,
          arch: -2,
          headTilt: 12,
          lSh: [164, 12, 0],
          rSh: [164, 12, 0],
          lElb: 10,
          rElb: 10,
          lHip: [4, 0, 0],
          rHip: [4, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
        }
        : {
          type: 'StaticPhaseSegment',
          id: `${pfx}_rise`,
          role: 'core',
          station: 3,
          pos: [stations[3], r2(railY + 0.86), 0],
          pitch: -146,
          twist: 25,
          activeTwistDeg: 25,
          arch: -2,
          headTilt: 12,
          lSh: [168, 10, 0],
          rSh: [168, 10, 0],
          lElb: 0,
          rElb: 0,
          lHip: [4, 0, 0],
          rHip: [4, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
          straightArms: 'up',
          pins: twoRailHandPins(25),
        },
      isSupExit
        ? oneArmHsTurnPhase(`${pfx}_pir`, 4, stations[4], railY, -184, 105, 80, {
          hand: 'left',
          rail: 'pbRailL',
          hipTwist: -14,
          shoulderTwist: 16,
        })
        : {
          type: 'StaticPhaseSegment',
          id: `${pfx}_pir`,
          role: 'core',
          station: 4,
          pos: [stations[4], 2.96, 0],
          pitch: -192,
          twist: 105,
          activeTwistDeg: 80,
          hipTwist: -14,
          shoulderTwist: 16,
          arch: 0,
          headTilt: 14,
          lSh: [132, 26, 0],
          rSh: [118, 32, 0],
          lElb: 28,
          rElb: 38,
          lHip: [6, 0, 0],
          rHip: [6, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
          allowBentArms: true,
        },
      isSupExit
        ? {
          type: 'StaticPhaseSegment',
          id: `${pfx}_over`,
          role: 'core',
          station: 5,
          pos: [stations[5], r2(railY + 0.55), 0],
          pitch: -268,
          twist: 180,
          activeTwistDeg: 75,
          arch: -12,
          headTilt: 6,
          lSh: [54, 18, 0],
          rSh: [88, 10, 0],
          lElb: 16,
          rElb: 0,
          lHip: [78, 0, 0],
          rHip: [78, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
          allowBentArms: true,
          pins: { rHand: { anchor: 'pbRailL', offset: [0.38, 0, 0] } },
        }
        : {
          type: 'StaticPhaseSegment',
          id: `${pfx}_over`,
          role: 'core',
          station: 5,
          pos: [stations[5], 2.32, 0],
          pitch: -275,
          twist: 180,
          activeTwistDeg: 75,
          arch: -16,
          headTilt: 6,
          lSh: [84, 14, 0],
          rSh: [84, 14, 0],
          lElb: 14,
          rElb: 14,
          lHip: [84, 0, 0],
          rHip: [84, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
        },
      isSupExit
        ? supportFrontHighPhase(`${pfx}_sup`, 6, stations[6], railY, -360, 180)
        : uaHangPhase(`${pfx}_ua`, 6, stations[6], railY, -318, 180, { hipFlex: 58 }),
    ];
    return baseMeta(id, 'pb_giant_v3', {
      rig: makeRig({ xStart: -4.25, xEnd: 4.15, railY, stations, floorY: 0.5 }),
      camera: { yaw: 10, pitch: 7, scale: 60 },
      segments,
      arrows: [
        { id: `${pfx}_dir`, type: 'swingArc', pivot: [-1.92, railY, 0], radius: 1.04, startDeg: -150, endDeg: -28 },
        { id: `${pfx}_tw`, type: 'twistArrow', phase: 4, turns: '½', dir: 1, radius: 0.3, labelOffset: 'auto' },
      ],
    });
  }

  if (mode === 'upright-half-support') {
    // III.77: Giant bwd -> upright hop 1/2 turn with legs strictly BETWEEN the rails (F4) -> high dive (F5) -> lower support catch (F6)!
    const stations = [-3.35, -2.15, -0.95, 0.45, 1.85, 3.15];
    const entry = giantEntryPhases(pfx, railY, 0, 1, 2);
    entry[1].pos[0] = stations[1];
    entry[2].pos[0] = stations[2];
    const segments = [
      ...entry,
      {
        type: 'StaticPhaseSegment',
        id: `${pfx}_hop`,
        role: 'core',
        station: 3,
        pos: [stations[3], 2.58, 0],
        pitch: -16,
        twist: 105,
        activeTwistDeg: 105,
        arch: -4,
        headTilt: 8,
        lSh: [108, 28, 0],
        rSh: [116, 32, 0],
        lElb: 22,
        rElb: 26,
        lHip: [16, 0, 0],
        rHip: [16, 0, 0],
        lKnee: 46,
        rKnee: 46,
        legsTogether: true,
        allowBentArms: true,
        allowBentLegs: true,
      },
      {
        type: 'StaticPhaseSegment',
        id: `${pfx}_dive`,
        role: 'core',
        station: 4,
        pos: [stations[4], 2.54, 0],
        pitch: -56,
        twist: 180,
        activeTwistDeg: 75,
        arch: 4,
        headTilt: 10,
        lSh: [54, 14, 0],
        rSh: [54, 14, 0],
        lElb: 12,
        rElb: 12,
        lHip: [18, 0, 0],
        rHip: [18, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
      },
      supportPhase(`${pfx}_sup`, 5, stations[5], railY, -38, 180, { hipFlex: 4, arch: -4, lSh: [42, 12, 0], rSh: [42, 12, 0] }),
    ];
    return baseMeta(id, 'pb_giant_v3', {
      rig: makeRig({ xStart: -4.0, xEnd: 3.85, railY, stations, floorY: 0.5 }),
      camera: { yaw: 10, pitch: 7, scale: 66 },
      segments,
      arrows: [
        { id: `${pfx}_dir`, type: 'swingArc', pivot: [-1.55, railY, 0], radius: 1.04, startDeg: -150, endDeg: -28 },
        { id: `${pfx}_tw`, type: 'twistArrow', phase: 3, turns: '½', dir: 1, radius: 0.28, labelOffset: 'auto' },
      ],
    });
  }

  // Salto / Belle / Straddle-Cut / Half-turn Salto from Giant Swing Backward!
  // Entry: [optional HS] -> drop -> u1 -> u2 -> (flight) -> exit
  const isEndHang = exitType === 'hang-on-end';
  const entrySt = includeHs ? [-4.35, -3.25, -2.08, -0.95] : [-3.75, -2.55, -1.38];
  const entry = includeHs
    ? giantEntryPhases(pfx, railY, 1, 2, 3, { includeHs: true, stHs: 0 })
    : giantEntryPhases(pfx, railY, 0, 1, 2);
  if (includeHs) {
    entry[1].pos[0] = entrySt[2];
    entry[2].pos[0] = entrySt[3];
  } else {
    entry[1].pos[0] = entrySt[1];
    entry[2].pos[0] = entrySt[2];
  }
  const entryPhaseCount = includeHs ? 4 : 3;

  const isDouble = mode === 'belle' || mode === 'half-32-fwd';
  const isLongShape = shape === 'pike' || shape === 'straight' || shape === 'straddle';
  const somDeg = cfg.somDeg ?? (isDouble ? -568 : -296);
  const startFlightPitch = cfg.startFlightPitch ?? -128;
  const isEarlyTwist = cfg.twistTiming === 'early';
  const twStartT = isEarlyTwist ? 0.08 : 0.14;
  const twEndT = isEarlyTwist ? (Math.abs(twistDeg) >= 300 ? 0.78 : 0.64) : 0.88;
  const twSpan = Math.max(0.25, twEndT - twStartT);
  const minFramesPitch = Math.ceil(Math.abs(somDeg) / 172);
  const minFramesTwist = Math.abs(twistDeg) > 0 ? Math.max(3, Math.ceil((Math.abs(twistDeg) / 128) * (0.72 / twSpan)) + 1) : 3;
  const flightFrames = Math.max(isDouble ? 4 : 3, minFramesPitch, minFramesTwist);
  const flStartX = r2(entrySt[entrySt.length - 1] + 1.05);
  const flEndX = r2(flStartX + (flightFrames >= 5 ? 5.65 : (flightFrames === 4 ? (isLongShape ? 5.25 : 4.75) : (isLongShape ? 4.15 : 3.55))));
  const needTwoExits = exitType === 'hang' || isEndHang;
  const exitX0 = r2(flEndX + (needTwoExits ? 1.35 : 0.95));
  const stations = [...entrySt, r2((flStartX + flEndX) * 0.5), exitX0];
  if (needTwoExits) stations.push(r2(exitX0 + 1.90));

  const tValues = Array.from({ length: flightFrames }, (_, i) => r2(0.14 + (i / (flightFrames - 1)) * 0.72));
  const segments = [
    ...entry,
    {
      type: 'ParabolicFlightSegment',
      id: `${pfx}_fl`,
      startPos: [flStartX, 2.42, 0],
      endPos: [flEndX, 2.24, 0],
      apexY: isDouble ? 3.52 : 3.24,
      direction: 'CCW',
      startPitch: startFlightPitch,
      somersaultDeg: somDeg,
      startTwist: 0,
      twistDeg,
      twistStartT: twStartT,
      twistEndT: twEndT,
      tValues,
      legsTogether: shape !== 'straddle',
      keyPoses: saltoKeyPoses(tValues, shape, { twisting: twistDeg !== 0, openLast: true }),
    },
  ];

  const endPitch = startFlightPitch + somDeg;
  const base360 = Math.round(endPitch / 360) * 360;
  const endCos = Math.cos(twistDeg * DEG);
  const exitStIdx = entrySt.length + 1;

  if (exitType === 'ua-hang') {
    const localP = exitLegDir === 'fwd' ? (endCos >= 0 ? -42 : 42) : (endCos >= 0 ? 48 : -48);
    segments.push(uaHangPhase(`${pfx}_ua`, exitStIdx, stations[exitStIdx], railY, base360 + localP, twistDeg, {
      hipFlex: exitLegDir === 'fwd' ? 14 : -14,
    }));
  } else if (exitType === 'support') {
    segments.push(supportFrontHighPhase(`${pfx}_sup`, exitStIdx, stations[exitStIdx], railY, base360, twistDeg));
  } else if (exitType === 'bent-support') {
    const localP = endCos >= 0 ? 74 : -74;
    segments.push(supportPhase(`${pfx}_bsup`, exitStIdx, stations[exitStIdx], railY, base360 + localP, twistDeg, {
      pos: [r2(stations[exitStIdx]), r2(railY + 0.16), 0],
      lSh: [58, 20, 0],
      rSh: [58, 20, 0],
      elb: 58,
      hipFlex: 4,
      allowBentArms: true,
    }));
  } else if (exitType === 'hang' || isEndHang) {
    segments.push(proneCatchPhase(`${pfx}_catch`, exitStIdx, stations[exitStIdx], railY, base360, twistDeg));
    const hangP = endCos >= 0 ? 20 : -20;
    segments.push(hangPhase(`${pfx}_hang`, exitStIdx + 1, stations[exitStIdx + 1], railY, base360 + hangP, twistDeg, {
      hipFlex: 6,
    }));
  }

  const arrows = [
    { id: `${pfx}_dir`, type: 'swingArc', pivot: [r2((entrySt[entrySt.length - 2] + entrySt[entrySt.length - 1]) * 0.5), railY, 0], radius: 1.04, startDeg: -150, endDeg: -28 },
    { id: `${pfx}_rot`, type: 'swingArc', pivot: [r2((flStartX + flEndX) * 0.5), isDouble ? 3.55 : 3.34, 0], radius: 0.58, startDeg: 45, endDeg: 135 },
  ];
  if (twistDeg !== 0) {
    arrows.push({
      id: `${pfx}_tw`,
      type: 'twistArrow',
      phase: entryPhaseCount + (isEarlyTwist ? 0 : Math.floor(flightFrames / 2)),
      turns: twistLabel(twistDeg),
      dir: twistDeg >= 0 ? 1 : -1,
      radius: 0.28,
      labelOffset: 'auto',
    });
  }

  const lastSt = stations[stations.length - 1];
  const xEnd = isEndHang ? r2(lastSt + 0.28) : r2(lastSt + 0.8);
  return baseMeta(id, 'pb_giant_v3', {
    rig: makeRig({ xStart: stations[0] - 0.65, xEnd, railY, stations, floorY: 0.5 }),
    camera: { yaw: shape === 'straddle' ? 12 : 8, pitch: 6, scale: flightFrames >= 4 || includeHs ? 56 : 62 },
    segments,
    arrows,
  });
}

const FAMILY_E_SPECS = [
  { id: 'cop-mag-PB-III.22', mode: 'to-hs-1rail' },
  { id: 'cop-mag-PB-III.38', mode: 'swing-down-salto-hang' },
  { id: 'cop-mag-PB-III.39', mode: 'half-turn-hs', exitType: 'ua-hang' },
  { id: 'cop-mag-PB-III.40', mode: 'half-turn-hs', exitType: 'support' },
  { id: 'cop-mag-PB-III.50', mode: 'salto', shape: 'straddle', somDeg: -268, twistDeg: 0, exitType: 'ua-hang', exitLegDir: 'back' },
  { id: 'cop-mag-PB-III.52', mode: 'salto', shape: 'straddle', somDeg: -268, twistDeg: 0, exitType: 'support' },
  { id: 'cop-mag-PB-III.53', mode: 'salto', shape: 'straddle', somDeg: -286, twistDeg: 180, twistTiming: 'early', exitType: 'ua-hang', exitLegDir: 'back', includeHs: true },
  { id: 'cop-mag-PB-III.60', mode: 'belle', shape: 'pike', somDeg: -568, twistDeg: 0, exitType: 'ua-hang', exitLegDir: 'back' },
  { id: 'cop-mag-PB-III.66', mode: 'belle', shape: 'tuck', somDeg: -568, twistDeg: 360, twistTiming: 'early', exitType: 'ua-hang', exitLegDir: 'back' },
  { id: 'cop-mag-PB-III.69', mode: 'salto', shape: 'pike', somDeg: -282, twistDeg: 180, twistTiming: 'mid', exitType: 'hang-on-end' },
  { id: 'cop-mag-PB-III.70', mode: 'salto', shape: 'bent-salto', somDeg: -268, twistDeg: 180, twistTiming: 'early', exitType: 'ua-hang', exitLegDir: 'back' },
  { id: 'cop-mag-PB-III.71', mode: 'salto', shape: 'bent-salto', somDeg: -268, twistDeg: 180, twistTiming: 'early', exitType: 'hang' },
  { id: 'cop-mag-PB-III.72', mode: 'half-32-fwd', shape: 'tuck', somDeg: -544, twistDeg: 180, twistTiming: 'early', exitType: 'ua-hang', exitLegDir: 'fwd' },
  { id: 'cop-mag-PB-III.77', mode: 'upright-half-support' },
  { id: 'cop-mag-PB-III.78', mode: 'half-32-fwd', shape: 'pike', somDeg: -544, twistDeg: 180, twistTiming: 'early', exitType: 'ua-hang', exitLegDir: 'fwd' },
  { id: 'cop-mag-PB-III.83', mode: 'salto', shape: 'straight', somDeg: -288, twistDeg: 180, twistTiming: 'early', exitType: 'ua-hang', exitLegDir: 'back', includeHs: true },
];

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY F (16 skills): Group III Felge (Backward & Forward) + Cast Variants
// Extends: pb_felge_v3 (13 Felge skills) & pb_upper_arm_v3 (3 Cast skills)
// ─────────────────────────────────────────────────────────────────────────────

function felgeBwdEntry(pfx, railY, stations) {
  return [
    {
      type: 'PbSwingSegment',
      id: `${pfx}_e0`,
      mode: 'support',
      stations: [0],
      pitches: [104],
      twist: 0,
      legsTogether: true,
      roles: ['entry'],
    },
    {
      type: 'StaticPhaseSegment',
      id: `${pfx}_under`,
      role: 'setup',
      station: 1,
      pos: [stations[1], railY - 0.42, 0],
      pitch: -92,
      twist: 0,
      arch: -16,
      headTilt: -6,
      lSh: [92, 8, 0],
      rSh: [92, 8, 0],
      lElb: 0,
      rElb: 0,
      lHip: [78, 0, 0],
      rHip: [78, 0, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: true,
      straightArms: 'down',
      pins: { lHand: { anchor: 'pbRailL' }, rHand: { anchor: 'pbRailR' } },
    },
    {
      type: 'StaticPhaseSegment',
      id: `${pfx}_inv`,
      role: 'core',
      station: 2,
      pos: [stations[2], railY - 0.28, 0],
      pitch: -156,
      twist: 0,
      arch: -14,
      headTilt: -8,
      lSh: [122, 8, 0],
      rSh: [122, 8, 0],
      lElb: 0,
      rElb: 0,
      lHip: [72, 0, 0],
      rHip: [72, 0, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: true,
      straightArms: [0.22, -0.97, 0],
      pins: { lHand: { anchor: 'pbRailL' }, rHand: { anchor: 'pbRailR' } },
    },
  ];
}

function compileFamilyF(cfg) {
  const railY = 1.76;
  const { id, skillType } = cfg;
  const pfx = id.replace(/[^a-zA-Z0-9]/g, '').slice(-5);

  // ── 1. Cast variants (extends existing pb_upper_arm_v3) ──
  if (skillType === 'cast') {
    if (id === 'cop-mag-PB-III.111') {
      // Cast to straddle cut backward to handstand (airborne high pike -> CW pitch to piked HS)
      const stations = [-2.95, -1.75, -0.55, 0.65, 1.85, 3.05];
      const segments = [
        { type: 'PbSwingSegment', id: `${pfx}_e`, mode: 'support', stations: [0], pitches: [58], twist: 0, legsTogether: true, roles: ['entry'] },
        {
          type: 'StaticPhaseSegment', id: `${pfx}_u1`, role: 'setup', station: 1,
          pos: [stations[1], 1.22, 0], pitch: -116, twist: 0, arch: -18, headTilt: -8,
          lSh: [148, 8, 0], rSh: [148, 8, 0], lElb: 0, rElb: 0, lHip: [110, 0, 0], rHip: [110, 0, 0], lKnee: 0, rKnee: 0,
          legsTogether: true, straightArms: 'down', pins: twoRailHandPins(0),
        },
        {
          type: 'StaticPhaseSegment', id: `${pfx}_sh`, role: 'core', station: 2,
          pos: [stations[2], 1.44, 0], pitch: -146, twist: 0, arch: -14, headTilt: -4,
          lSh: [152, 8, 0], rSh: [152, 8, 0], lElb: 0, rElb: 0, lHip: [58, 0, 0], rHip: [58, 0, 0], lKnee: 0, rKnee: 0,
          legsTogether: true, straightArms: 'down', pins: twoRailHandPins(0),
        },
        {
          type: 'StaticPhaseSegment', id: `${pfx}_cut`, role: 'core', station: 3,
          pos: [stations[3], 2.28, 0], pitch: -14, twist: 0, arch: -18, headTilt: -4,
          lSh: [46, 20, 0], rSh: [46, 20, 0], lElb: 10, rElb: 10, lHip: [104, 52, 14], rHip: [104, 52, 14], lKnee: 0, rKnee: 0,
        },
        {
          type: 'StaticPhaseSegment', id: `${pfx}_press`, role: 'core', station: 4,
          pos: [stations[4], 2.48, 0], pitch: 118, twist: 0, arch: -16, headTilt: 10,
          lSh: [118, 10, 0], rSh: [118, 10, 0], lElb: 0, rElb: 0, lHip: [92, 0, 0], rHip: [92, 0, 0], lKnee: 0, rKnee: 0,
          legsTogether: true, straightArms: 'up', pins: twoRailHandPins(0),
        },
        handstandPhase(`${pfx}_hs`, 5, stations[5], railY, 180, 0, { hipFlex: 24 }),
      ];
      return baseMeta(id, 'pb_upper_arm_v3', {
        rig: makeRig({ xStart: -3.6, xEnd: 3.75, railY, stations, floorY: 0.55 }),
        camera: { yaw: 10, pitch: 7, scale: 68 },
        segments,
        arrows: [{ id: `${pfx}_dir`, type: 'swingArc', pivot: [-1.15, railY, 0], radius: 1.05, startDeg: -145, endDeg: -38 }],
      });
    }

    // III.104 (Cast 1/2 to UA) & III.105 (Cast 1/2 to support): facing-right -> under pike -> high shoot + 1/2 turn -> bent-arm high catch (III.105) -> exit!
    const toUa = id === 'cop-mag-PB-III.104';
    const stations = [-2.55, -1.25, 0.15, 1.45, 2.75];
    const segments = [
      { type: 'PbSwingSegment', id: `${pfx}_e`, mode: 'support', stations: [0], pitches: [68], twist: 0, legsTogether: true, roles: ['entry'] },
      {
        type: 'StaticPhaseSegment', id: `${pfx}_u1`, role: 'setup', station: 1,
        pos: [stations[1], 1.2, 0], pitch: -116, twist: 0, arch: -18, headTilt: -8,
        lSh: [152, 8, 0], rSh: [152, 8, 0], lElb: 0, rElb: 0, lHip: [110, 0, 0], rHip: [110, 0, 0], lKnee: 0, rKnee: 0,
        legsTogether: true, straightArms: 'down', pins: twoRailHandPins(0),
      },
      toUa
        ? {
          type: 'StaticPhaseSegment', id: `${pfx}_tw`, role: 'core', station: 2,
          pos: [stations[2], 2.08, 0], pitch: -82, twist: 90, activeTwistDeg: 90, arch: -6, headTilt: 6,
          lSh: [76, 18, 0], rSh: [76, 18, 0], lElb: 10, rElb: 10, lHip: [18, 0, 0], rHip: [18, 0, 0], lKnee: 0, rKnee: 0,
          legsTogether: true,
        }
        : {
          type: 'StaticPhaseSegment', id: `${pfx}_tw`, role: 'core', station: 2,
          pos: [stations[2], r2(railY + 0.94), 0], pitch: -146, twist: 95, activeTwistDeg: 95, arch: -4, headTilt: 8,
          lSh: [118, 22, 0], rSh: [118, 22, 0], lElb: 48, rElb: 48, lHip: [6, 0, 0], rHip: [6, 0, 0], lKnee: 0, rKnee: 0,
          legsTogether: true, allowBentArms: true,
        },
      toUa
        ? {
          type: 'StaticPhaseSegment', id: `${pfx}_fl`, role: 'core', station: 3,
          pos: [stations[3], 2.12, 0], pitch: -68, twist: 180, activeTwistDeg: 90, arch: 4, headTilt: 10,
          lSh: [64, 16, 0], rSh: [64, 16, 0], lElb: 10, rElb: 10, lHip: [4, 0, 0], rHip: [4, 0, 0], lKnee: 0, rKnee: 0,
          legsTogether: true,
        }
        : {
          type: 'StaticPhaseSegment', id: `${pfx}_fl`, role: 'core', station: 3,
          pos: [stations[3], r2(railY + 0.46), 0], pitch: -148, twist: 180, activeTwistDeg: 85, arch: -2, headTilt: 10,
          lSh: [118, 16, 0], rSh: [118, 16, 0], lElb: 72, rElb: 72, lHip: [4, 0, 0], rHip: [4, 0, 0], lKnee: 0, rKnee: 0,
          legsTogether: true, allowBentArms: true, pins: twoRailHandPins(180),
        },
      toUa
        ? uaHangPhase(`${pfx}_ua`, 4, stations[4], railY, -50, 180, { hipFlex: -24 })
        : supportPhase(`${pfx}_sup`, 4, stations[4], railY, -108, 180, { hipFlex: 0, lSh: [96, 12, 0], rSh: [96, 12, 0] }),
    ];
    return baseMeta(id, 'pb_upper_arm_v3', {
      rig: makeRig({ xStart: -3.25, xEnd: 3.45, railY, stations, floorY: 0.55 }),
      camera: { yaw: 10, pitch: 7, scale: 72 },
      segments,
      arrows: [
        { id: `${pfx}_dir`, type: 'swingArc', pivot: [-1.25, railY, 0], radius: 1.02, startDeg: -146, endDeg: -38 },
        { id: `${pfx}_twa`, type: 'twistArrow', phase: 2, turns: '½', dir: 1, radius: 0.28, labelOffset: 'auto' },
      ],
    });
  }

  // ── 2. Forward Felge (CW dive over bar + CW roll under bar: III.127 & III.128) ──
  if (skillType === 'felge-fwd') {
    const hasHalf = id === 'cop-mag-PB-III.128';
    const stations = hasHalf ? [-3.30, -2.00, -0.70, 0.62, 2.02, 3.32] : [-2.45, -1.05, 0.35, 1.75, 2.95];
    const segments = [
      supportPhase(`${pfx}_e`, 0, stations[0], railY, 12, 0, { role: 'entry', hipFlex: 4 }),
      {
        type: 'StaticPhaseSegment', id: `${pfx}_dive`, role: 'setup', station: 1,
        pos: [stations[1], railY + 0.24, 0], pitch: 82, twist: 0, arch: 12, headTilt: 14,
        lSh: [58, 12, 0], rSh: [58, 12, 0], lElb: 28, rElb: 28, lHip: [-8, 0, 0], rHip: [-8, 0, 0], lKnee: 0, rKnee: 0,
        legsTogether: true, allowBentArms: true, pins: twoRailHandPins(0),
      },
      {
        type: 'StaticPhaseSegment', id: `${pfx}_under`, role: 'core', station: 2,
        pos: [stations[2], railY - 0.54, 0], pitch: 224, twist: 0, arch: -18, headTilt: -10,
        lSh: [148, 8, 0], rSh: [148, 8, 0], lElb: 0, rElb: 0, lHip: [104, 0, 0], rHip: [104, 0, 0], lKnee: 0, rKnee: 0,
        legsTogether: true, straightArms: 'down', pins: twoRailHandPins(0),
      },
      hasHalf
        ? {
          type: 'StaticPhaseSegment', id: `${pfx}_rise`, role: 'core', station: 3,
          pos: [stations[3], r2(railY + 0.50), 0], pitch: 278, twist: 95, activeTwistDeg: 95,
          hipTwist: -10, shoulderTwist: 10, arch: 4, headTilt: 10,
          lSh: [84, 22, 0], rSh: [68, 18, 0], lElb: 22, rElb: 26, lHip: [2, 0, 0], rHip: [2, 0, 0], lKnee: 0, rKnee: 0,
          legsTogether: true, allowBentArms: true,
        }
        : {
          type: 'StaticPhaseSegment', id: `${pfx}_rise`, role: 'core', station: 3,
          pos: [stations[3], r2(railY + 0.26), 0], pitch: 314, twist: 0,
          arch: -10, headTilt: 8,
          lSh: [52, 16, 0], rSh: [52, 16, 0], lElb: 12, rElb: 12, lHip: [42, 0, 0], rHip: [42, 0, 0], lKnee: 0, rKnee: 0,
          legsTogether: true,
        },
    ];
    if (hasHalf) {
      segments.push(
        {
          type: 'StaticPhaseSegment', id: `${pfx}_turn`, role: 'core', station: 4,
          pos: [stations[4], r2(railY + 0.34), 0], pitch: 308, twist: 180, activeTwistDeg: 85,
          arch: 4, headTilt: 10,
          lSh: [44, 14, 0], rSh: [44, 14, 0], lElb: 8, rElb: 8, lHip: [6, 0, 0], rHip: [6, 0, 0], lKnee: 0, rKnee: 0,
          legsTogether: true,
        },
        supportPhase(`${pfx}_sup`, 5, stations[5], railY, 344, 180, { hipFlex: 6, lSh: [20, 10, 0], rSh: [20, 10, 0] }),
      );
    } else {
      segments.push(
        supportFrontHighPhase(`${pfx}_sup`, 4, stations[4], railY, 360, 0),
      );
    }
    const arrows = [
      { id: `${pfx}_cw1`, type: 'swingArc', pivot: [r2(stations[1] - 0.14), railY, 0], radius: 0.78, startDeg: 45, endDeg: -45 },
      { id: `${pfx}_cw2`, type: 'swingArc', pivot: [stations[2], railY, 0], radius: 0.92, startDeg: -45, endDeg: -145 },
    ];
    if (hasHalf) {
      arrows.push({ id: `${pfx}_tw`, type: 'twistArrow', phase: 3, turns: '½', dir: 1, radius: 0.28, labelOffset: 'auto' });
    }
    return baseMeta(id, 'pb_felge_v3', {
      rig: makeRig({ xStart: stations[0] - 0.65, xEnd: stations[stations.length - 1] + 0.75, railY, stations, floorY: 0.45 }),
      camera: { yaw: 9, pitch: 6, scale: 68 },
      segments,
      arrows,
    });
  }

  // ── 3. Backward Felge (CCW under-bar) variants ──
  const { felgeMode, twistDeg = 0, oneRailExit = false, shape = 'tuck', exitType = 'hs' } = cfg;

  if (felgeMode === 'rear-support') {
    // III.100: Felge with 1/2 turn to rear support — smooth Felge entry (F1–F3) -> straight shoot (F4) -> 1/2 turn (F5) -> open high support (F6) -> upright support (F7)!
    const stations = [-3.95, -2.65, -1.35, -0.05, 1.30, 2.95, 4.25];
    const segments = [
      ...felgeBwdEntry(pfx, railY, stations),
      {
        type: 'StaticPhaseSegment',
        id: `${pfx}_shoot`,
        role: 'core',
        station: 3,
        pos: [stations[3], r2(railY + 0.90), 0],
        pitch: -216,
        twist: 0,
        arch: -4,
        headTilt: 10,
        lSh: [148, 12, 0],
        rSh: [148, 12, 0],
        lElb: 12,
        rElb: 12,
        lHip: [8, 0, 0],
        rHip: [8, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
      },
      {
        type: 'StaticPhaseSegment',
        id: `${pfx}_tw`,
        role: 'core',
        station: 4,
        pos: [stations[4], r2(railY + 0.83), 0.20],
        pitch: -248,
        twist: 115,
        activeTwistDeg: 115,
        arch: -4,
        headTilt: 8,
        lSh: [116, 12, 0],
        rSh: [84, 24, 0],
        lElb: 0,
        rElb: 28,
        lHip: [12, 0, 0],
        rHip: [12, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
        straightArms: 'up',
        pins: { lHand: { anchor: 'pbRailR' } },
      },
      supportFrontHighPhase(`${pfx}_hi`, 5, stations[5], railY, -360, 180, {
        role: 'core',
        activeTwistDeg: 65,
      }),
      supportPhase(`${pfx}_end`, 6, stations[6], railY, -360, 180, {
        hipFlex: 20,
        lSh: [10, 10, 0],
        rSh: [10, 10, 0],
      }),
    ];
    return baseMeta(id, 'pb_felge_v3', {
      rig: makeRig({ xStart: stations[0] - 0.65, xEnd: stations[6] + 0.75, railY, stations, floorY: 0.45 }),
      camera: { yaw: 10, pitch: 7, scale: 56 },
      segments,
      arrows: [
        { id: `${pfx}_dir`, type: 'swingArc', pivot: [stations[1], railY, 0], radius: 0.94, startDeg: -146, endDeg: -34 },
        { id: `${pfx}_twa`, type: 'twistArrow', phase: 4, turns: '½', dir: 1, radius: 0.28, labelOffset: 'auto' },
      ],
    });
  }

  if (felgeMode === 'to-hs-2row') {
    // III.106: 2 rows — Row 1 straight Felge to HS (hands on/at rails in F4, never drooping below!); Row 2 piked Felge press to HS
    const makeRow = (rowId, piked) => {
      const stations = [-2.75, -1.4, -0.05, 1.35, 2.75];
      return {
        id: rowId,
        rig: makeRig({ xStart: -3.45, xEnd: 3.45, railY, stations, floorY: 0.45 }),
        camera: { yaw: 8, pitch: 6, scale: 74 },
        segments: [
          ...felgeBwdEntry(rowId, railY, stations),
          {
            type: 'StaticPhaseSegment',
            id: `${rowId}_shoot`,
            role: 'core',
            station: 3,
            pos: [stations[3], piked ? 2.38 : r2(railY + 0.96), 0],
            pitch: piked ? -196 : -204,
            twist: 0,
            arch: piked ? -16 : -4,
            headTilt: 10,
            lSh: [piked ? 142 : 162, 10, 0],
            rSh: [piked ? 142 : 162, 10, 0],
            lElb: 0,
            rElb: 0,
            lHip: [piked ? 68 : 6, 0, 0],
            rHip: [piked ? 68 : 6, 0, 0],
            lKnee: 0,
            rKnee: 0,
            legsTogether: true,
            straightArms: 'up',
            pins: twoRailHandPins(0),
          },
          handstandPhase(`${rowId}_hs`, 4, stations[4], railY, -180, 0),
        ],
        arrows: [{ id: `${rowId}_dir`, type: 'swingArc', pivot: [stations[1], railY, 0], radius: 0.94, startDeg: -146, endDeg: -34 }],
      };
    };
    return baseMeta(id, 'pb_felge_v3', {
      layout: { rowGapPx: 14, paddingPx: 10 },
      rows: [makeRow('f106_str', false), makeRow('f106_pike', true)],
    });
  }

  if (felgeMode === 'hs-turn') {
    // III.107 (-180), III.108 (-360), III.114 (-450 to 1-rail), III.119 (0 to 1-rail):
    // ALWAYS turns on the SAME hand (left hand pinned on pbRailL) in the CoP direction (dir: -1), with F4 cleanly ON/ABOVE rails!
    const turnTwists = cfg.turnTwists ?? (twistDeg === 0 ? [0] : []);
    const totalStations = 3 + turnTwists.length + 1;
    const stations = Array.from({ length: totalStations }, (_, i) => r2(-3.15 + i * 1.18));
    const segments = [...felgeBwdEntry(pfx, railY, stations)];
    let prevT = 0;
    for (let s = 0; s < turnTwists.length; s += 1) {
      const stIdx = 3 + s;
      const curT = turnTwists[s];
      const dT = curT - prevT;
      prevT = curT;
      if (twistDeg === 0) {
        // III.119: straight airborne rise cleanly ABOVE rails before 1-rail HS
        segments.push({
          type: 'StaticPhaseSegment',
          id: `${pfx}_t${s}`,
          role: 'core',
          station: stIdx,
          pos: [stations[stIdx], r2(railY + 1.10), 0],
          pitch: -196,
          twist: 0,
          arch: 0,
          headTilt: 14,
          lSh: [138, 14, 0],
          rSh: [138, 14, 0],
          lElb: 22,
          rElb: 22,
          lHip: [4, 0, 0],
          rHip: [4, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
          allowBentArms: true,
        });
      } else {
        segments.push(
          oneArmHsTurnPhase(`${pfx}_t${s}`, stIdx, stations[stIdx], railY, s === 0 ? -184 : -180, curT, dT, {
            hand: 'left',
            rail: 'pbRailL',
            hipFlex: s === 0 ? 4 : 0,
          }),
        );
      }
    }
    const finalDT = twistDeg - prevT;
    segments.push(
      handstandPhase(`${pfx}_hs`, totalStations - 1, stations[totalStations - 1], railY, -180, twistDeg, {
        oneRail: oneRailExit,
        rail: 'pbRailL',
        ...(finalDT !== 0 ? { activeTwistDeg: finalDT } : {}),
      }),
    );
    const arrows = [{ id: `${pfx}_dir`, type: 'swingArc', pivot: [stations[1], railY, 0], radius: 0.94, startDeg: -146, endDeg: -34 }];
    if (twistDeg !== 0) {
      arrows.push({
        id: `${pfx}_tw`,
        type: 'twistArrow',
        phase: 3,
        turns: cfg.twistLabelOverride ?? twistLabel(twistDeg),
        dir: twistDeg >= 0 ? 1 : -1,
        radius: 0.28,
        labelOffset: 'auto',
      });
    }
    return baseMeta(id, 'pb_felge_v3', {
      rig: makeRig({ xStart: stations[0] - 0.65, xEnd: stations[stations.length - 1] + 0.7, railY, stations, floorY: 0.45 }),
      camera: { yaw: oneRailExit || twistDeg ? 11 : 8, pitch: 7, scale: totalStations >= 7 ? 60 : 66 },
      segments,
      arrows,
    });
  }

  if (felgeMode === 'half-exit') {
    // III.99 (to UA, legs up-left), III.122 (tucked 1/2 to UA), III.123 (straight 1/2 to UA) — F4 cleanly in flight ABOVE rails with bent arms, zero F4/F5/F6 overlaps!
    const isTuck = shape === 'tuck';
    const stations = [-3.35, -2.05, -0.75, 0.55, 2.15, 3.65];
    const segments = [
      ...felgeBwdEntry(pfx, railY, stations),
      {
        type: 'StaticPhaseSegment',
        id: `${pfx}_rel`,
        role: 'core',
        station: 3,
        pos: [stations[3], isTuck ? 2.42 : 2.74, 0],
        pitch: isTuck ? -214 : -198,
        twist: 70,
        activeTwistDeg: 70,
        arch: isTuck ? -26 : -4,
        headTilt: isTuck ? -10 : 8,
        lSh: isTuck ? [78, 16, 0] : [42, 26, 0],
        rSh: isTuck ? [78, 16, 0] : [42, 26, 0],
        lElb: isTuck ? 56 : 64,
        rElb: isTuck ? 56 : 64,
        lHip: [isTuck ? 112 : 8, 0, 0],
        rHip: [isTuck ? 112 : 8, 0, 0],
        lKnee: isTuck ? 108 : 0,
        rKnee: isTuck ? 108 : 0,
        legsTogether: true,
        allowBentArms: true,
        ...(isTuck ? { allowBentLegs: true } : {}),
      },
      {
        type: 'StaticPhaseSegment',
        id: `${pfx}_tw`,
        role: 'core',
        station: 4,
        pos: [stations[4], 2.28, 0],
        pitch: -292,
        twist: 165,
        activeTwistDeg: 95,
        arch: -8,
        headTilt: 8,
        lSh: [108, 28, 0],
        rSh: [108, 28, 0],
        lElb: 24,
        rElb: 24,
        lHip: [isTuck ? 44 : 18, 0, 0],
        rHip: [isTuck ? 44 : 18, 0, 0],
        lKnee: isTuck ? 24 : 0,
        rKnee: isTuck ? 24 : 0,
        legsTogether: true,
        allowBentArms: true,
        ...(isTuck ? { allowBentLegs: true } : {}),
      },
      exitType === 'ua-hang'
        ? uaHangPhase(`${pfx}_ua`, 5, stations[5], railY, cfg.exitLegDir === 'fwd' ? -318 : -408, 180, {
          activeTwistDeg: 15,
          hipFlex: cfg.exitLegDir === 'fwd' ? 58 : -18,
        })
        : supportFrontHighPhase(`${pfx}_sup`, 5, stations[5], railY, -360, 180, {
          activeTwistDeg: 15,
        }),
    ];
    return baseMeta(id, 'pb_felge_v3', {
      rig: makeRig({ xStart: -3.85, xEnd: 4.0, railY, stations, floorY: 0.45 }),
      camera: { yaw: 10, pitch: 7, scale: 64 },
      segments,
      arrows: [
        { id: `${pfx}_dir`, type: 'swingArc', pivot: [stations[1], railY, 0], radius: 0.94, startDeg: -146, endDeg: -34 },
        { id: `${pfx}_twa`, type: 'twistArrow', phase: 4, turns: '½', dir: 1, radius: 0.28, labelOffset: 'auto' },
      ],
    });
  }

  // felgeMode === 'salto-ua': III.125 (Felge + salto bwd tucked to UA) & III.126 (piked to UA)
  const isPike = shape === 'pike';
  const flSpan = isPike ? 4.25 : 3.55;
  const flStartX = -0.35;
  const flEndX = r2(flStartX + flSpan);
  const stations = [-3.95, -2.75, -1.55, r2((flStartX + flEndX) * 0.5), r2(flEndX + 0.95)];
  const tValues = [0.14, 0.5, 0.86];
  const segments = [
    ...felgeBwdEntry(pfx, railY, stations),
    {
      type: 'ParabolicFlightSegment',
      id: `${pfx}_fl`,
      startPos: [flStartX, 2.42, 0],
      endPos: [flEndX, 2.24, 0],
      apexY: 3.38,
      direction: 'CCW',
      startPitch: -206,
      somersaultDeg: -454,
      startTwist: 0,
      twistDeg: 0,
      tValues,
      legsTogether: true,
      keyPoses: saltoKeyPoses(tValues, shape, { openLast: true }),
    },
    uaHangPhase(`${pfx}_ua`, 4, stations[4], railY, -674, 0, { hipFlex: -12 }),
  ];
  return baseMeta(id, 'pb_felge_v3', {
    rig: makeRig({ xStart: -4.6, xEnd: stations[4] + 0.8, railY, stations, floorY: 0.45 }),
    camera: { yaw: 8, pitch: 6, scale: 58 },
    segments,
    arrows: [
      { id: `${pfx}_dir`, type: 'swingArc', pivot: [stations[1], railY, 0], radius: 0.94, startDeg: -146, endDeg: -34 },
      { id: `${pfx}_rot`, type: 'swingArc', pivot: [r2((flStartX + flEndX) * 0.5), 3.22, 0], radius: 0.58, startDeg: 45, endDeg: 135 },
    ],
  });
}

const FAMILY_F_SPECS = [
  // Cast variants (pb_upper_arm_v3)
  { id: 'cop-mag-PB-III.104', skillType: 'cast' },
  { id: 'cop-mag-PB-III.105', skillType: 'cast' },
  { id: 'cop-mag-PB-III.111', skillType: 'cast' },
  // Backward Felge (pb_felge_v3)
  { id: 'cop-mag-PB-III.99', skillType: 'felge-bwd', felgeMode: 'half-exit', shape: 'straight', exitType: 'ua-hang', exitLegDir: 'fwd' },
  { id: 'cop-mag-PB-III.100', skillType: 'felge-bwd', felgeMode: 'rear-support' },
  { id: 'cop-mag-PB-III.106', skillType: 'felge-bwd', felgeMode: 'to-hs-2row' },
  { id: 'cop-mag-PB-III.107', skillType: 'felge-bwd', felgeMode: 'hs-turn', twistDeg: -180, turnTwists: [-85, -145], twistLabelOverride: '½' },
  { id: 'cop-mag-PB-III.108', skillType: 'felge-bwd', felgeMode: 'hs-turn', twistDeg: -360, turnTwists: [-105, -220, -320], twistLabelOverride: '1/1' },
  { id: 'cop-mag-PB-III.114', skillType: 'felge-bwd', felgeMode: 'hs-turn', twistDeg: -450, turnTwists: [-120, -250, -380], oneRailExit: true, twistLabelOverride: '5/4' },
  { id: 'cop-mag-PB-III.119', skillType: 'felge-bwd', felgeMode: 'hs-turn', twistDeg: 0, oneRailExit: true },
  { id: 'cop-mag-PB-III.122', skillType: 'felge-bwd', felgeMode: 'half-exit', shape: 'tuck', exitType: 'ua-hang', exitLegDir: 'back' },
  { id: 'cop-mag-PB-III.123', skillType: 'felge-bwd', felgeMode: 'half-exit', shape: 'straight', exitType: 'ua-hang', exitLegDir: 'back' },
  { id: 'cop-mag-PB-III.125', skillType: 'felge-bwd', felgeMode: 'salto-ua', shape: 'tuck' },
  { id: 'cop-mag-PB-III.126', skillType: 'felge-bwd', felgeMode: 'salto-ua', shape: 'pike' },
  // Forward Felge (CW!)
  { id: 'cop-mag-PB-III.127', skillType: 'felge-fwd' },
  { id: 'cop-mag-PB-III.128', skillType: 'felge-fwd' },
];

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY G (24 skills): Group I Forward Uprise, Backward Roll & Backward Uprise
// Extends: pb_uprise_v3 (inspired by PB-I.1, PB-I.5, PB-I.38, sr_uprise_v3)
// ─────────────────────────────────────────────────────────────────────────────

function compileFamilyG(cfg) {
  const railY = 1.72;
  const { id, subtype, action } = cfg;
  const pfx = id.replace(/[^a-zA-Z0-9]/g, '').slice(-5);

  // ── G1: Forward Uprise (facing-right twist=0, upper-arm backswing +52 -> fwd swing -40, CCW) ──
  if (subtype === 'fwd-uprise') {
    if (action === 'straddle-cut-hs') {
      // I.2: Forward uprise -> straddle cut -> land in straddle L-sit (hands in between!) -> straddle press to HS -> HS
      const stations = [-4.05, -2.85, -1.65, -0.35, 1.30, 2.85, 4.15];
      const segments = [
        uaHangPhase(`${pfx}_e0`, 0, stations[0], railY, 50, 0, { role: 'entry', hipFlex: -8 }),
        uaHangPhase(`${pfx}_e1`, 1, stations[1], railY, -38, 0, { role: 'setup', hipFlex: 16 }),
        supportPhase(`${pfx}_up`, 2, stations[2], railY, -42, 0, {
          role: 'core', hipFlex: 52, lSh: [-16, 12, 0], rSh: [-16, 12, 0],
        }),
        {
          type: 'StaticPhaseSegment', id: `${pfx}_cut`, role: 'core', station: 3,
          pos: [stations[3], r2(railY + 0.66), 0], pitch: -44, twist: 0, arch: -12, headTilt: 4,
          lSh: [48, 22, 0], rSh: [48, 22, 0], lElb: 14, rElb: 14, lHip: [58, 54, 14], rHip: [58, 54, 14], lKnee: 0, rKnee: 0,
          legsTogether: false,
        },
        supportPhase(`${pfx}_lsit`, 4, stations[4], railY, 22, 0, {
          role: 'core', arch: -4, lHip: [114, 54, 14], rHip: [114, 54, 14], legsTogether: false, lSh: [24, 14, 0], rSh: [24, 14, 0],
        }),
        supportPhase(`${pfx}_press`, 5, stations[5], railY, 118, 0, {
          role: 'core', lHip: [72, 48, 12], rHip: [72, 48, 12], legsTogether: false, lSh: [124, 10, 0], rSh: [124, 10, 0],
        }),
        handstandPhase(`${pfx}_hs`, 6, stations[6], railY, 180, 0),
      ];
      return baseMeta(id, 'pb_uprise_v3', {
        rig: makeRig({ xStart: -4.70, xEnd: 4.85, railY, stations, floorY: 0.5 }),
        camera: { yaw: 12, pitch: 7, scale: 54 },
        segments,
        arrows: [
          { id: `${pfx}_dir`, type: 'swingArc', pivot: [r2((stations[0] + stations[1]) * 0.5), railY, 0], radius: 0.92, startDeg: -146, endDeg: -34 },
        ],
      });
    }

    if (action === 'straddle-cut-hang') {
      const stations = [-3.45, -2.15, -0.85, 0.65, 2.25, 3.65];
      const segments = [
        uaHangPhase(`${pfx}_e0`, 0, stations[0], railY, 50, 0, { role: 'entry', hipFlex: -8 }),
        uaHangPhase(`${pfx}_e1`, 1, stations[1], railY, -38, 0, { role: 'setup', hipFlex: 16 }),
        supportPhase(`${pfx}_up`, 2, stations[2], railY, -40, 0, {
          role: 'core', hipFlex: 22, lSh: [-22, 12, 0], rSh: [-22, 12, 0],
        }),
        {
          type: 'StaticPhaseSegment', id: `${pfx}_cut`, role: 'core', station: 3,
          pos: [stations[3], 2.28, 0], pitch: 18, twist: 0, arch: -18, headTilt: -4,
          lSh: [52, 24, 0], rSh: [52, 24, 0], lElb: 12, rElb: 12, lHip: [104, 56, 14], rHip: [104, 56, 14], lKnee: 0, rKnee: 0,
        },
        supportPhase(`${pfx}_catch`, 4, stations[4], railY, 76, 0, { role: 'core', hipFlex: 4, lSh: [72, 12, 0], rSh: [72, 12, 0] }),
        hangPhase(`${pfx}_hang`, 5, stations[5], railY, 20, 0, { hipFlex: 6 }),
      ];
      return baseMeta(id, 'pb_uprise_v3', {
        rig: makeRig({ xStart: -4.10, xEnd: 4.35, railY, stations, floorY: 0.5 }),
        camera: { yaw: 11, pitch: 7, scale: 60 },
        segments,
        arrows: [
          { id: `${pfx}_dir`, type: 'swingArc', pivot: [r2((stations[0] + stations[1]) * 0.5), railY, 0], radius: 0.92, startDeg: -146, endDeg: -34 },
          { id: `${pfx}_cut_a`, type: 'swingArc', pivot: [stations[3], 2.15, 0], radius: 0.68, startDeg: 118, endDeg: 28 },
        ],
      });
    }

    if (action === 'quarter-1rail-hang') {
      // I.7: Forward uprise with 1/4 turn to hang on 1 rail
      const stations = [-2.55, -1.25, 0.05, 1.35, 2.65];
      const segments = [
        uaHangPhase(`${pfx}_e0`, 0, stations[0], railY, 48, 0, { role: 'entry', hipFlex: -8 }),
        uaHangPhase(`${pfx}_e1`, 1, stations[1], railY, -36, 0, { role: 'setup', hipFlex: 14 }),
        {
          type: 'StaticPhaseSegment', id: `${pfx}_up`, role: 'core', station: 2,
          pos: [stations[2], railY + 0.12, 0], pitch: -28, twist: 35, activeTwistDeg: 35, arch: -8, headTilt: 6,
          lSh: [24, 16, 0], rSh: [24, 16, 0], lElb: 28, rElb: 28, lHip: [74, 0, 0], rHip: [74, 0, 0], lKnee: 0, rKnee: 0,
          legsTogether: true, allowBentArms: true, pins: twoRailHandPins(0),
        },
        {
          type: 'StaticPhaseSegment', id: `${pfx}_turn`, role: 'core', station: 3,
          pos: [stations[3], 2.06, -0.14], pitch: -24, twist: 90, activeTwistDeg: 55, arch: 4, headTilt: 8,
          lSh: [148, 22, 0], rSh: [148, 22, 0], lElb: 12, rElb: 12, lHip: [10, 0, 0], rHip: [10, 0, 0], lKnee: 0, rKnee: 0,
          legsTogether: true,
        },
        {
          type: 'StaticPhaseSegment', id: `${pfx}_hang1`, role: 'exit', station: 4,
          pos: [stations[4], railY - 0.72, -0.24], pitch: 6, twist: 90, arch: -4, headTilt: 4,
          lSh: [172, 10, 0], rSh: [172, 10, 0], lElb: 0, rElb: 0, lHip: [8, 0, 0], rHip: [8, 0, 0], lKnee: 0, rKnee: 0,
          legsTogether: true, straightArms: 'down',
          pins: { lHand: { anchor: 'pbRailL', offset: [0.15, 0, 0] }, rHand: { anchor: 'pbRailL', offset: [-0.15, 0, 0] } },
        },
      ];
      return baseMeta(id, 'pb_uprise_v3', {
        rig: makeRig({ xStart: -3.25, xEnd: 3.35, railY, stations, floorY: 0.45 }),
        camera: { yaw: 12, pitch: 8, scale: 68 },
        segments,
        arrows: [
          { id: `${pfx}_dir`, type: 'swingArc', pivot: [-1.9, railY, 0], radius: 0.92, startDeg: -146, endDeg: -34 },
          { id: `${pfx}_tw`, type: 'twistArrow', phase: 2, turns: '1/4', dir: 1, radius: 0.28, labelOffset: 'auto' },
        ],
      });
    }

    // I.17 (-360 to HS) & I.18 (3/2 turn finishing sideways on 1 rail with BACK to viewer at -450): ALWAYS turning on LEFT arm pinned on pbRailL!
    const twistDeg = cfg.twistDeg;
    const isThreeHalves = Math.abs(twistDeg) === 540;
    const finalHsTwist = isThreeHalves ? -450 : twistDeg;
    const turnTwists = isThreeHalves ? [-115, -240, -355] : [-115, -255];
    const totalSt = 7;
    const stations = isThreeHalves
      ? [-3.75, -2.55, -1.40, 0.05, 1.25, 2.45, 3.65]
      : [-4.05, -2.85, -1.65, -0.45, 1.25, 2.45, 3.65];
    const segments = isThreeHalves
      ? [
        uaHangPhase(`${pfx}_e0`, 0, stations[0], railY, 52, 0, { role: 'entry', hipFlex: -8 }),
        uaHangPhase(`${pfx}_e1`, 1, stations[1], railY, -28, 0, { role: 'setup', hipFlex: 32 }),
        supportPhase(`${pfx}_push`, 2, stations[2], railY, -40, 0, {
          role: 'core', hipFlex: 52, arch: -6, lSh: [-14, 12, 0], rSh: [-14, 12, 0],
        }),
      ]
      : [
        uaHangPhase(`${pfx}_e0`, 0, stations[0], railY, 52, 0, { role: 'entry', hipFlex: -8 }),
        uaHangPhase(`${pfx}_e1`, 1, stations[1], railY, 18, 0, { role: 'setup', hipFlex: 6 }),
        uaHangPhase(`${pfx}_e2`, 2, stations[2], railY, -28, 0, { role: 'setup', hipFlex: 36 }),
        supportPhase(`${pfx}_push`, 3, stations[3], railY, -40, 0, {
          role: 'core', hipFlex: 52, arch: -6, lSh: [-14, 12, 0], rSh: [-14, 12, 0],
        }),
      ];
    const turnStartIdx = segments.length;
    let prevT = 0;
    for (let s = 0; s < turnTwists.length; s += 1) {
      const stIdx = turnStartIdx + s;
      const curT = turnTwists[s];
      const dT = curT - prevT;
      prevT = curT;
      segments.push(
        oneArmHsTurnPhase(`${pfx}_t${s}`, stIdx, stations[stIdx], railY, s === 0 ? -168 : -180, curT, dT, {
          hand: 'left',
          rail: 'pbRailL',
        }),
      );
    }
    segments.push(
      handstandPhase(`${pfx}_hs`, totalSt - 1, stations[totalSt - 1], railY, -180, finalHsTwist, {
        activeTwistDeg: finalHsTwist - prevT,
        oneRail: isThreeHalves,
        rail: 'pbRailL',
      }),
    );
    return baseMeta(id, 'pb_uprise_v3', {
      rig: makeRig({ xStart: stations[0] - 0.65, xEnd: stations[totalSt - 1] + 0.7, railY, stations, floorY: 0.5 }),
      camera: { yaw: 11, pitch: 7, scale: 60 },
      segments,
      arrows: [
        { id: `${pfx}_dir`, type: 'swingArc', pivot: [r2((stations[0] + stations[1]) * 0.5), railY, 0], radius: 0.92, startDeg: -146, endDeg: -34 },
        { id: `${pfx}_tw`, type: 'twistArrow', phase: turnStartIdx, turns: twistLabel(twistDeg), dir: -1, radius: 0.3, labelOffset: 'auto' },
      ],
    });
  }

  // ── G2: Roll Backward from Upper Arm (6 facing-right CCW + I.35 MIRRORED facing-left CW!) ──
  if (subtype === 'roll-bwd') {
    if (action === 'roll-to-hs') {
      // I.14: Roll backward to handstand with straight arms (Frame 3 in flight w/ slightly bent arms!)
      const stations = [-2.25, -0.78, 0.78, 2.25];
      const segments = [
        uaHangPhase(`${pfx}_e0`, 0, stations[0], railY, 52, 0, { role: 'entry', hipFlex: -12 }),
        uaHangPhase(`${pfx}_e1`, 1, stations[1], railY, -16, 0, { role: 'setup', hipFlex: 12 }),
        {
          type: 'StaticPhaseSegment', id: `${pfx}_roll`, role: 'core', station: 2,
          pos: [r2(stations[2] + 0.28), r2(railY + 0.72), 0], pitch: -135, twist: 0, arch: -4, headTilt: 14,
          lSh: [54, 16, 0], rSh: [54, 16, 0], lElb: 32, rElb: 32, lHip: [4, 0, 0], rHip: [4, 0, 0], lKnee: 0, rKnee: 0,
          legsTogether: true, allowBentArms: true,
        },
        handstandPhase(`${pfx}_hs`, 3, stations[3], railY, -180, 0),
      ];
      return baseMeta(id, 'pb_uprise_v3', {
        rig: makeRig({ xStart: -2.95, xEnd: 2.95, railY, stations, floorY: 0.6 }),
        camera: { yaw: 8, pitch: 6, scale: 78 },
        segments,
        arrows: [{ id: `${pfx}_dir`, type: 'swingArc', pivot: [-0.78, railY, 0], radius: 0.94, startDeg: -146, endDeg: -34 }],
      });
    }

    if (action === 'mirrored-dalton-hang') {
      // I.35 (Dalton): MIRRORED! Starts facing-left (180), UA backswing (-46), CW swing under bar -> CW salto bwd 1/2 tucked -> prone forward catch facing-right -> aligned hang!
      const stations = [-4.55, -2.55, -0.95, 0.85, 2.65, 4.10, 5.60];
      const tValues = [0.12, 0.48, 0.86];
      const segments = [
        uaHangPhase(`${pfx}_e0`, 0, stations[0], railY, -46, 180, { role: 'entry', hipFlex: -10 }),
        uaHangPhase(`${pfx}_e1`, 1, stations[1], railY, 48, 180, { role: 'setup', hipFlex: 38 }),
        {
          type: 'ParabolicFlightSegment',
          id: `${pfx}_fl`,
          startPos: [-1.15, 2.34, 0],
          endPos: [2.75, 2.22, 0],
          apexY: 3.22,
          direction: 'CW',
          startPitch: 112,
          somersaultDeg: 274,
          startTwist: 180,
          twistDeg: -180,
          twistStartT: 0.18,
          twistEndT: 0.84,
          tValues,
          legsTogether: true,
          keyPoses: saltoKeyPoses(tValues, 'tuck', { twisting: true, openLast: true }),
        },
        proneCatchPhase(`${pfx}_catch`, 5, stations[5], railY, 360, 0),
        hangPhase(`${pfx}_hang`, 6, stations[6], railY, 380, 0, { hipFlex: 6 }),
      ];
      return baseMeta(id, 'pb_uprise_v3', {
        rig: makeRig({ xStart: -5.15, xEnd: 6.25, railY, stations, floorY: 0.45 }),
        camera: { yaw: 9, pitch: 7, scale: 54 },
        segments,
        arrows: [
          { id: `${pfx}_dir`, type: 'swingArc', pivot: [-3.55, railY, 0], radius: 0.9, startDeg: -34, endDeg: -146 },
          { id: `${pfx}_tw`, type: 'twistArrow', phase: 3, turns: '½', dir: -1, radius: 0.28, labelOffset: 'auto' },
          { id: `${pfx}_drop`, type: 'swingArc', pivot: [stations[5], railY, 0], radius: 0.7, startDeg: -158, endDeg: -108 },
        ],
      });
    }

    // Standard facing-right CCW roll-bwd saltos: I.20 (straddle->UA), I.21 (straddle->support), I.24 (dbl tuck->UA), I.30 (dbl pike->UA), I.34 (1/2 tuck->UA)
    const { shape, somDeg, twistDeg = 0, exitType = 'ua-hang' } = cfg;
    const isDouble = Math.abs(somDeg) > 480;
    const isLongShape = shape === 'pike' || shape === 'straddle';
    const flightFrames = isDouble ? 4 : 3;
    const tValues = Array.from({ length: flightFrames }, (_, i) => r2(0.14 + (i / (flightFrames - 1)) * 0.72));
    const flStartX = -0.95;
    const flSpan = isDouble ? (isLongShape ? 5.95 : 5.55) : (isLongShape ? 4.05 : 3.45);
    const flEndX = r2(flStartX + flSpan);
    const stations = [-3.65, -2.2, r2((flStartX + flEndX) * 0.5), r2(flEndX + 0.95)];
    const segments = [
      uaHangPhase(`${pfx}_e0`, 0, stations[0], railY, 50, 0, { role: 'entry', hipFlex: -24 }),
      uaHangPhase(`${pfx}_e1`, 1, stations[1], railY, -44, 0, { role: 'setup', hipFlex: 28 }),
      {
        type: 'ParabolicFlightSegment',
        id: `${pfx}_fl`,
        startPos: [flStartX, 2.34, 0],
        endPos: [flEndX, 2.22, 0],
        apexY: isDouble ? 3.48 : 3.2,
        direction: 'CCW',
        startPitch: -96,
        somersaultDeg: somDeg,
        startTwist: 0,
        twistDeg,
        twistStartT: 0.25,
        twistEndT: 0.88,
        tValues,
        legsTogether: shape !== 'straddle',
        keyPoses: saltoKeyPoses(tValues, shape, { twisting: twistDeg !== 0, openLast: true }),
      },
    ];
    const endPitch = -96 + somDeg;
    const base360 = Math.round(endPitch / 360) * 360;
    const endCos = Math.cos(twistDeg * DEG);
    if (exitType === 'support') {
      segments.push(supportFrontHighPhase(`${pfx}_sup`, 3, stations[3], railY, base360, twistDeg));
    } else {
      const localP = endCos >= 0 ? 48 : -48;
      segments.push(uaHangPhase(`${pfx}_ua`, 3, stations[3], railY, base360 + localP, twistDeg, { hipFlex: -12 }));
    }
    const arrows = [
      { id: `${pfx}_dir`, type: 'swingArc', pivot: [r2((stations[0] + stations[1]) * 0.5), railY, 0], radius: 0.92, startDeg: -146, endDeg: -34 },
      { id: `${pfx}_rot`, type: 'swingArc', pivot: [r2((flStartX + flEndX) * 0.5), isDouble ? 3.32 : 3.04, 0], radius: 0.56, startDeg: 45, endDeg: 135 },
    ];
    if (twistDeg !== 0) {
      arrows.push({ id: `${pfx}_tw`, type: 'twistArrow', phase: 2 + Math.floor(flightFrames / 2), turns: twistLabel(twistDeg), dir: 1, radius: 0.28, labelOffset: 'auto' });
    }
    return baseMeta(id, 'pb_uprise_v3', {
      rig: makeRig({ xStart: stations[0] - 0.65, xEnd: stations[3] + 0.8, railY, stations, floorY: 0.5 }),
      camera: { yaw: shape === 'straddle' ? 12 : 8, pitch: 6, scale: isDouble ? 56 : 62 },
      segments,
      arrows,
    });
  }

  // ── G3: Backward Uprise (ALL 12 start facing-left twist=180, UA fwd swing +48 -> bwd swing -48, CCW!) ──
  if (action === 'hop-hs') {
    // I.39 (1/2 hop to HS) & I.40 (3/4 hop to 1-rail HS)
    const twistDeg = cfg.twistDeg; // -180 or -270 (or +180 / +270; use -180 -> 0 or +90 -> 270)
    const isThreeQuarter = Math.abs(twistDeg) === 270;
    const stations = isThreeQuarter ? [-3.45, -2.25, -1.05, 0.25, 1.55, 2.85] : [-2.85, -1.55, -0.25, 1.05, 2.45];
    const segments = [
      uaHangPhase(`${pfx}_e0`, 0, stations[0], railY, 46, 180, { role: 'entry', hipFlex: 14 }),
      uaHangPhase(`${pfx}_e1`, 1, stations[1], railY, -42, 180, { role: 'setup', hipFlex: -8 }),
      {
        type: 'StaticPhaseSegment', id: `${pfx}_push`, role: 'core', station: 2,
        pos: [stations[2], 2.28, 0], pitch: -124, twist: 180, arch: 0, headTilt: 12,
        lSh: [148, 12, 0], rSh: [148, 12, 0], lElb: 26, rElb: 26, lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0,
        legsTogether: true, allowBentArms: true, pins: twoRailHandPins(180),
      },
      {
        type: 'StaticPhaseSegment', id: `${pfx}_hop1`, role: 'core', station: 3,
        pos: [stations[3], 2.84, 0], pitch: -172, twist: 90, activeTwistDeg: -90, arch: 0, headTilt: 14,
        lSh: [164, 12, 0], rSh: [164, 12, 0], lElb: 8, rElb: 8, lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0,
        legsTogether: true,
      },
    ];
    if (isThreeQuarter) {
      segments.push(
        {
          type: 'StaticPhaseSegment', id: `${pfx}_hop2`, role: 'core', station: 4,
          pos: [stations[4], 2.76, -0.16], pitch: -180, twist: -10, activeTwistDeg: -100, arch: 0, headTilt: 14,
          lSh: [132, 32, 0], rSh: [174, 8, 0], lElb: 18, rElb: 0, lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0,
          legsTogether: true, straightArms: 'up', pins: { rHand: { anchor: 'pbRailL' } },
        },
        handstandPhase(`${pfx}_hs1`, 5, stations[5], railY, -180, -90, { activeTwistDeg: -80, oneRail: true, rail: 'pbRailL' }),
      );
    } else {
      segments.push(
        handstandPhase(`${pfx}_hs`, 4, stations[4], railY, -180, 0, { activeTwistDeg: -90 }),
      );
    }
    return baseMeta(id, 'pb_uprise_v3', {
      rig: makeRig({ xStart: stations[0] - 0.65, xEnd: stations[stations.length - 1] + 0.7, railY, stations, floorY: 0.55 }),
      camera: { yaw: 11, pitch: 7, scale: isThreeQuarter ? 62 : 68 },
      segments,
      arrows: [
        { id: `${pfx}_dir`, type: 'swingArc', pivot: [r2((stations[0] + stations[1]) * 0.5), railY, 0], radius: 0.92, startDeg: -146, endDeg: -34 },
        { id: `${pfx}_tw`, type: 'twistArrow', phase: 3, turns: twistLabel(twistDeg), dir: -1, radius: 0.28, labelOffset: 'auto' },
      ],
    });
  }

  if (action === 'half-support') {
    // I.50: Backward uprise with 1/2 turn to support (facing-left -> HIGH bwd uprise above rail -> 1/2 turn on 1 arm above rail -> high L-support facing-right!)
    const stations = [-3.05, -1.65, -0.15, 1.35, 2.85];
    const segments = [
      uaHangPhase(`${pfx}_e0`, 0, stations[0], railY, 48, 180, { role: 'entry', hipFlex: 62 }),
      uaHangPhase(`${pfx}_e1`, 1, stations[1], railY, -34, 180, { role: 'setup', hipFlex: -8 }),
      supportPhase(`${pfx}_bwd`, 2, stations[2], railY, -124, 180, { role: 'core', hipFlex: 0, lSh: [118, 12, 0], rSh: [118, 12, 0] }),
      {
        type: 'StaticPhaseSegment', id: `${pfx}_tw`, role: 'core', station: 3,
        pos: [stations[3], 2.32, -0.16], pitch: -112, twist: 90, activeTwistDeg: -90, arch: 2, headTilt: 12,
        lSh: [96, 32, 0], rSh: [108, 12, 0], lElb: 24, rElb: 0, lHip: [4, 0, 0], rHip: [4, 0, 0], lKnee: 0, rKnee: 0,
        legsTogether: true, straightArms: 'up', pins: { rHand: { anchor: 'pbRailL' } },
      },
      supportFrontHighPhase(`${pfx}_sup`, 4, stations[4], railY, 0, 0, {
        activeTwistDeg: -90,
      }),
    ];
    return baseMeta(id, 'pb_uprise_v3', {
      rig: makeRig({ xStart: -3.75, xEnd: 3.6, railY, stations, floorY: 0.55 }),
      camera: { yaw: 10, pitch: 7, scale: 68 },
      segments,
      arrows: [
        { id: `${pfx}_dir`, type: 'swingArc', pivot: [-2.35, railY, 0], radius: 0.92, startDeg: -146, endDeg: -34 },
        { id: `${pfx}_tw`, type: 'twistArrow', phase: 3, turns: '½', dir: -1, radius: 0.28, labelOffset: 'auto' },
      ],
    });
  }

  if (action === 'half-straddle-cut' || action === 'straddle-cut-fwd') {
    // I.44 (1/2 + straddle cut to UA), I.45 (1/2 + straddle cut to support), I.61 (straddle cut bent arm), I.62 (straddle cut straight arm)
    const hasHalf = action === 'half-straddle-cut';
    const stations = [-3.35, -2.00, -0.75, 1.15, 2.75];
    const segments = [
      uaHangPhase(`${pfx}_e0`, 0, stations[0], railY, 48, 180, { role: 'entry', hipFlex: 58 }),
      uaHangPhase(`${pfx}_e1`, 1, stations[1], railY, -34, 180, { role: 'setup', hipFlex: -8 }),
      supportPhase(`${pfx}_bwd`, 2, stations[2], railY, -118, 180, { role: 'core', hipFlex: 0, lSh: [112, 12, 0], rSh: [112, 12, 0] }),
    ];
    if (hasHalf) {
      segments.push(
        {
          type: 'StaticPhaseSegment', id: `${pfx}_cut`, role: 'core', station: 3,
          pos: [stations[3], 2.28, 0], pitch: -24, twist: 90, activeTwistDeg: -90, arch: -14, headTilt: 4,
          lSh: [58, 26, 0], rSh: [58, 26, 0], lElb: 14, rElb: 14, lHip: [96, 56, 14], rHip: [96, 56, 14], lKnee: 0, rKnee: 0,
        },
        cfg.exitType === 'ua-hang'
          ? uaHangPhase(`${pfx}_ua`, 4, stations[4], railY, 44, 0, { activeTwistDeg: -90, hipFlex: -10 })
          : supportFrontHighPhase(`${pfx}_sup`, 4, stations[4], railY, 0, 0, { activeTwistDeg: -90 }),
      );
    } else {
      const bentExit = cfg.bentArm === true;
      segments.push(
        {
          type: 'StaticPhaseSegment', id: `${pfx}_cut`, role: 'core', station: 3,
          pos: [stations[3], 2.26, 0], pitch: -16, twist: 180, arch: -18, headTilt: -6,
          lSh: [48, 24, 0], rSh: [48, 24, 0], lElb: 12, rElb: 12, lHip: [104, 56, 14], rHip: [104, 56, 14], lKnee: 0, rKnee: 0,
        },
        bentExit
          ? supportPhase(`${pfx}_sup`, 4, stations[4], railY, 10, 180, {
            pos: [stations[4], railY - 0.02, 0],
            hipFlex: 96,
            lSh: [26, 20, 0],
            rSh: [26, 20, 0],
            elb: 64,
            allowBentArms: true,
          })
          : supportFrontHighPhase(`${pfx}_sup`, 4, stations[4], railY, 0, 180),
      );
    }
    const arrows = [{ id: `${pfx}_dir`, type: 'swingArc', pivot: [-2.55, railY, 0], radius: 0.92, startDeg: -146, endDeg: -34 }];
    if (hasHalf) arrows.push({ id: `${pfx}_tw`, type: 'twistArrow', phase: 3, turns: '½', dir: -1, radius: 0.28, labelOffset: 'auto' });
    return baseMeta(id, 'pb_uprise_v3', {
      rig: makeRig({ xStart: -3.9, xEnd: 3.3, railY, stations, floorY: 0.55 }),
      camera: { yaw: 12, pitch: 7, scale: 66 },
      segments,
      arrows,
    });
  }

  // Backward uprise + Forward Salto (CCW, facing-left!): I.51 (2 rows tuck+pike), I.52 (pike->support), I.54 (dbl tuck->UA), I.59 (5/4 straddle->UA), I.60 (5/4 straddle->hang)
  const buildBwdUpriseSaltoRow = (rowId, shape) => {
    const isDouble = Math.abs(cfg.somDeg) > 480;
    const isLongShape = shape === 'pike' || shape === 'straddle';
    const flightFrames = isDouble ? 4 : 3;
    const tValues = Array.from({ length: flightFrames }, (_, i) => r2(0.14 + (i / (flightFrames - 1)) * 0.72));
    const flStartX = -0.95;
    const flEndX = r2(flStartX + (isDouble ? (isLongShape ? 5.35 : 4.85) : (isLongShape ? 4.35 : 3.85)));
    const needTwoExits = cfg.exitType === 'hang';
    const exitX0 = r2(flEndX + (needTwoExits ? 1.35 : 0.95));
    const stations = [-3.55, -2.15, r2((flStartX + flEndX) * 0.5), exitX0];
    if (needTwoExits) stations.push(r2(exitX0 + 1.90));

    const segments = [
      uaHangPhase(`${rowId}_e0`, 0, stations[0], railY, 48, 180, { role: 'entry', hipFlex: 58 }),
      uaHangPhase(`${rowId}_e1`, 1, stations[1], railY, -48, 180, { role: 'setup', hipFlex: -24 }),
      {
        type: 'ParabolicFlightSegment',
        id: `${rowId}_fl`,
        startPos: [flStartX, 2.38, 0],
        endPos: [flEndX, 2.22, 0],
        apexY: isDouble ? 3.48 : 3.2,
        direction: 'CCW',
        startPitch: -96,
        somersaultDeg: cfg.somDeg,
        startTwist: 180,
        twistDeg: 0,
        tValues,
        legsTogether: shape !== 'straddle',
        keyPoses: saltoKeyPoses(tValues, shape, { openLast: true }),
      },
    ];

    const endPitch = -96 + cfg.somDeg;
    const base360 = Math.round(endPitch / 360) * 360;
    if (cfg.exitType === 'support') {
      segments.push(supportFrontHighPhase(`${rowId}_sup`, 3, stations[3], railY, base360, 180));
    } else if (cfg.exitType === 'hang') {
      segments.push(
        proneCatchPhase(`${rowId}_catch`, 3, stations[3], railY, base360, 180),
        hangPhase(`${rowId}_hang`, 4, stations[4], railY, base360 - 20, 180, { hipFlex: 6 }),
      );
    } else {
      const localP = cfg.exitLegDir === 'fwd' ? 42 : -52;
      segments.push(uaHangPhase(`${rowId}_ua`, 3, stations[3], railY, base360 + localP, 180, { hipFlex: cfg.exitLegDir === 'fwd' ? 14 : -26 }));
    }

    const arrows = [
      { id: `${rowId}_dir`, type: 'swingArc', pivot: [-2.85, railY, 0], radius: 0.92, startDeg: -146, endDeg: -34 },
      { id: `${rowId}_rot`, type: 'swingArc', pivot: [r2((flStartX + flEndX) * 0.5), isDouble ? 3.58 : 3.30, 0], radius: 0.54, startDeg: 45, endDeg: 135 },
    ];
    if (needTwoExits) {
      arrows.push({ id: `${rowId}_drop`, type: 'swingArc', pivot: [stations[3], railY, 0], radius: 0.72, startDeg: -22, endDeg: -72 });
    }

    return {
      id: rowId,
      rig: makeRig({ xStart: stations[0] - 0.65, xEnd: stations[stations.length - 1] + 0.85, railY, stations, floorY: 0.5 }),
      camera: { yaw: shape === 'straddle' ? 12 : 8, pitch: 6, scale: isDouble || needTwoExits ? 56 : 62 },
      segments,
      arrows,
    };
  };

  if (id === 'cop-mag-PB-I.51') {
    return baseMeta(id, 'pb_uprise_v3', {
      layout: { rowGapPx: 14, paddingPx: 10 },
      rows: [buildBwdUpriseSaltoRow('i51_tuck', 'tuck'), buildBwdUpriseSaltoRow('i51_pike', 'pike')],
    });
  }
  const row = buildBwdUpriseSaltoRow(pfx, cfg.shape);
  return baseMeta(id, 'pb_uprise_v3', {
    rig: row.rig,
    camera: row.camera,
    segments: row.segments,
    arrows: row.arrows,
  });
}

const FAMILY_G_SPECS = [
  // Forward Uprise (5)
  { id: 'cop-mag-PB-I.2', subtype: 'fwd-uprise', action: 'straddle-cut-hs' },
  { id: 'cop-mag-PB-I.3', subtype: 'fwd-uprise', action: 'straddle-cut-hang' },
  { id: 'cop-mag-PB-I.7', subtype: 'fwd-uprise', action: 'quarter-1rail-hang' },
  { id: 'cop-mag-PB-I.17', subtype: 'fwd-uprise', action: 'turn-hs', twistDeg: -360 },
  { id: 'cop-mag-PB-I.18', subtype: 'fwd-uprise', action: 'turn-hs', twistDeg: -540 },
  // Roll Backward from Upper Arm (7)
  { id: 'cop-mag-PB-I.14', subtype: 'roll-bwd', action: 'roll-to-hs' },
  { id: 'cop-mag-PB-I.20', subtype: 'roll-bwd', action: 'salto', shape: 'straddle', somDeg: -268, exitType: 'ua-hang' },
  { id: 'cop-mag-PB-I.21', subtype: 'roll-bwd', action: 'salto', shape: 'straddle', somDeg: -268, exitType: 'support' },
  { id: 'cop-mag-PB-I.24', subtype: 'roll-bwd', action: 'salto', shape: 'tuck', somDeg: -566, exitType: 'ua-hang' },
  { id: 'cop-mag-PB-I.30', subtype: 'roll-bwd', action: 'salto', shape: 'pike', somDeg: -566, exitType: 'ua-hang' },
  { id: 'cop-mag-PB-I.34', subtype: 'roll-bwd', action: 'salto', shape: 'tuck', somDeg: -286, twistDeg: 180, exitType: 'ua-hang' },
  { id: 'cop-mag-PB-I.35', subtype: 'roll-bwd', action: 'mirrored-dalton-hang' },
  // Backward Uprise (12)
  { id: 'cop-mag-PB-I.39', subtype: 'bwd-uprise', action: 'hop-hs', twistDeg: -180 },
  { id: 'cop-mag-PB-I.40', subtype: 'bwd-uprise', action: 'hop-hs', twistDeg: -270 },
  { id: 'cop-mag-PB-I.44', subtype: 'bwd-uprise', action: 'half-straddle-cut', exitType: 'ua-hang' },
  { id: 'cop-mag-PB-I.45', subtype: 'bwd-uprise', action: 'half-straddle-cut', exitType: 'support' },
  { id: 'cop-mag-PB-I.50', subtype: 'bwd-uprise', action: 'half-support' },
  { id: 'cop-mag-PB-I.51', subtype: 'bwd-uprise', action: 'salto', shape: 'tuck', somDeg: -348, exitType: 'ua-hang', exitLegDir: 'back' },
  { id: 'cop-mag-PB-I.52', subtype: 'bwd-uprise', action: 'salto', shape: 'pike', somDeg: -288, exitType: 'support' },
  { id: 'cop-mag-PB-I.54', subtype: 'bwd-uprise', action: 'salto', shape: 'tuck', somDeg: -608, exitType: 'ua-hang', exitLegDir: 'fwd' },
  { id: 'cop-mag-PB-I.59', subtype: 'bwd-uprise', action: 'salto', shape: 'straddle', somDeg: -348, exitType: 'ua-hang', exitLegDir: 'back' },
  { id: 'cop-mag-PB-I.60', subtype: 'bwd-uprise', action: 'salto', shape: 'straddle', somDeg: -348, exitType: 'hang' },
  { id: 'cop-mag-PB-I.61', subtype: 'bwd-uprise', action: 'straddle-cut-fwd', bentArm: true },
  { id: 'cop-mag-PB-I.62', subtype: 'bwd-uprise', action: 'straddle-cut-fwd', bentArm: false },
];

// ─────────────────────────────────────────────────────────────────────────────
// Registry & CLI Runner
// ─────────────────────────────────────────────────────────────────────────────

const SAMPLE_IDS = new Set([
  'cop-mag-PB-IV.5',    // Family A: side dismount, facing-left, CCW double fwd tuck
  'cop-mag-PB-IV.34',   // Family A: side dismount, facing-right, CCW double bwd pike
  'cop-mag-PB-IV.15',   // Family A: end-of-bars dismount, facing-right, CW double fwd tuck
  'cop-mag-PB-IV.46',   // Family B: hang-on-end dismount, facing-right, CCW double bwd pike
  'cop-mag-PB-II.106',  // Family C: support salto, facing-left, CCW 5/4 fwd straddle to UA
  'cop-mag-PB-II.111',  // Family C: MIRRORED support salto, facing-right, CW fwd pike to hang
  'cop-mag-PB-III.10',  // Family D: pb_moy_v2 2-row Moy + CW fwd salto tuck/pike to UA
  'cop-mag-PB-III.52',  // Family E: pb_giant_v3 giant bwd + straddle cut to support
  'cop-mag-PB-III.106', // Family F: pb_felge_v3 2-row bwd Felge to HS (straight vs piked)
  'cop-mag-PB-III.127', // Family F: pb_felge_v3 FORWARD Felge CW to support
  'cop-mag-PB-I.50',    // Family G: pb_uprise_v3 bwd uprise facing-left + 1/2 to support facing-right
  'cop-mag-PB-I.35',    // Family G: pb_uprise_v3 MIRRORED roll bwd facing-left CW 1/2 to hang facing-right
]);

function buildAllSpecs() {
  const entries = [];
  for (const s of FAMILY_A_SPECS) entries.push({ family: 'A', id: s.id, build: () => compileFamilyA(s) });
  for (const s of FAMILY_B_SPECS) entries.push({ family: 'B', id: s.id, build: () => compileFamilyB(s) });
  for (const s of FAMILY_C_SPECS) entries.push({ family: 'C', id: s.id, build: () => compileFamilyC(s) });
  for (const id of FAMILY_D_IDS) entries.push({ family: 'D', id, build: () => compileFamilyD(id) });
  for (const s of FAMILY_E_SPECS) entries.push({ family: 'E', id: s.id, build: () => compileFamilyE(s) });
  for (const s of FAMILY_F_SPECS) entries.push({ family: 'F', id: s.id, build: () => compileFamilyF(s) });
  for (const s of FAMILY_G_SPECS) entries.push({ family: 'G', id: s.id, build: () => compileFamilyG(s) });
  return entries;
}

const args = process.argv.slice(2);
const isSample = args.includes('--sample');
const famIdx = args.indexOf('--family');
const famFilter = famIdx >= 0 ? new Set(args[famIdx + 1].split(',').map((s) => s.trim().toUpperCase())) : null;
const skillIdx = args.indexOf('--skill');
const skillFilter = skillIdx >= 0 ? new Set(args[skillIdx + 1].split(',').map((s) => s.trim())) : null;

fs.mkdirSync(outDir, { recursive: true });
const allEntries = buildAllSpecs();
const selected = allEntries.filter((e) => {
  if (skillFilter) return skillFilter.has(e.id);
  if (isSample) return SAMPLE_IDS.has(e.id);
  if (famFilter) return famFilter.has(e.family);
  return true;
});

const countsByFam = {};
for (const e of selected) {
  const spec = e.build();
  fs.writeFileSync(path.join(outDir, `${e.id}.json`), `${JSON.stringify(spec, null, 2)}\n`, 'utf8');
  countsByFam[e.family] = (countsByFam[e.family] ?? 0) + 1;
}

const modeLabel = skillFilter ? '--skill' : (isSample ? '--sample' : (famFilter ? `--family ${[...famFilter].join(',')}` : 'ALL'));
console.log(`Compiled ${selected.length} PB skill(s) [${modeLabel}] -> ${path.relative(repoRoot, outDir)}`);
console.log(`Breakdown: ${Object.entries(countsByFam).map(([k, v]) => `${k}:${v}`).join('  ')}`);
