/**
 * Kohei Skill Graphics Redesign — Continuous Physics Kinematics Engine (v2)
 * Pure ESM (works identically in Node CLI and browser gallery).
 *
 * Replaces isolated hand-guessed Euler angles with connected physical motion
 * segments that pass continuous kinematic state:
 *   { pos, vel, pitch (unwrapped CW deg), roll, twist (unwrapped deg), station }
 * from segment to segment and sample CoP-density (5–9) continuous frames.
 *
 * Segments:
 *   - BarSwingSegment:        Continuous circular swing around exact bar pivot (IK-locked hands)
 *   - ParabolicFlightSegment: Constant-gravity parabola + monotonic pitch & twist integration
 *   - VaultEntrySegment:      Continuous Yurchenko / vault entry (round-off -> board -> flic-flac -> table block)
 *   - PhOrbitSegment:         Continuous 360° pommel-horse leg orbit (closed circle / straddled flair + optional spindle)
 *   - StaticPhaseSegment:     Single anchored/pinned pose preserving continuous state from previous segment
 *
 * Multi-Variation Composition:
 *   - expandMultiRowSpec / composeRows: supports stacking multiple variation rows cleanly inside one SVG
 */

import {
  DEG,
  RAD,
  add3,
  clamp,
  dist3,
  getProportions,
  lerp,
  norm3,
  solveSkeleton,
  solveStraightArmPelvis,
  resolveTarget3D,
} from './skeleton.mjs';

function deepClone(obj) {
  return obj == null ? obj : JSON.parse(JSON.stringify(obj));
}

function lerpAngleArr(a, b, t) {
  const arrA = Array.isArray(a) ? a : [a ?? 0, 0, 0];
  const arrB = Array.isArray(b) ? b : [b ?? 0, 0, 0];
  return [
    lerp(arrA[0] ?? 0, arrB[0] ?? 0, t),
    lerp(arrA[1] ?? 0, arrB[1] ?? 0, t),
    lerp(arrA[2] ?? 0, arrB[2] ?? 0, t),
  ];
}

function smoothstep(t) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/**
 * Evaluate a monotonic progress curve in [0, 1] -> [0, 1].
 * Supports: 'linear', 'easeInOut' (gentle, strictly positive slope), 'frontLoaded', 'backLoaded'.
 */
function evalMonotonicCurve(t, curve = 'linear') {
  const c = clamp(t, 0, 1);
  switch (curve) {
    case 'gentleEase':
      return lerp(c, smoothstep(c), 0.45);
    case 'frontLoaded':
      // Faster early rotation (e.g. off vault block), gentler open-out near landing
      return 1 - Math.pow(1 - c, 1.28);
    case 'backLoaded':
      return Math.pow(c, 1.22);
    case 'linear':
    default:
      return c;
  }
}

/**
 * Sample an array of `{ t, pose?, ...props }` keyPoses smoothly at parameter `t`.
 * Expands optional named `pose` presets from `posesLibrary` before interpolating.
 */
function sampleKeyPoses(keyPoses, t, posesLibrary = {}) {
  if (!Array.isArray(keyPoses) || keyPoses.length === 0) return {};
  const expandKp = (kp) => {
    if (kp?.pose && posesLibrary[kp.pose]) {
      const base = deepClone(posesLibrary[kp.pose]);
      // Don't let named pose override trajectory-driven root pitch/roll/twist unless explicit
      delete base.pitch; delete base.roll; delete base.twist;
      const merged = { ...base, ...stripMeta(kp) };
      delete merged.pose;
      merged.t = kp.t ?? 0;
      return merged;
    }
    const clean = { ...kp };
    delete clean.pose;
    return clean;
  };
  const sorted = keyPoses.map(expandKp).sort((a, b) => (a.t ?? 0) - (b.t ?? 0));
  if (t <= (sorted[0].t ?? 0)) return stripMeta(sorted[0]);
  const last = sorted[sorted.length - 1];
  if (t >= (last.t ?? 1)) return stripMeta(last);

  let i = 0;
  while (i < sorted.length - 2 && t > (sorted[i + 1].t ?? 1)) i += 1;
  const k0 = sorted[i];
  const k1 = sorted[i + 1];
  const span = Math.max(1e-6, (k1.t ?? 1) - (k0.t ?? 0));
  const u = clamp((t - (k0.t ?? 0)) / span, 0, 1);

  const out = {};
  const keys = new Set([...Object.keys(k0), ...Object.keys(k1)]);
  for (const k of keys) {
    if (k === 't') continue;
    const v0 = k0[k];
    const v1 = k1[k];
    if (v0 === undefined) { out[k] = deepClone(v1); continue; }
    if (v1 === undefined) { out[k] = deepClone(v0); continue; }
    if (typeof v0 === 'number' && typeof v1 === 'number') {
      out[k] = Number(lerp(v0, v1, u).toFixed(2));
    } else if (Array.isArray(v0) || Array.isArray(v1)) {
      out[k] = lerpAngleArr(v0, v1, u).map((n) => Number(n.toFixed(2)));
    } else {
      out[k] = u < 0.5 ? deepClone(v0) : deepClone(v1);
    }
  }
  return out;
}

function stripMeta(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 't') continue;
    out[k] = deepClone(v);
  }
  return out;
}

/**
 * Resolve exact world-space Z hand offsets on a bar running along the Z axis,
 * matching the gymnast's longitudinal twist so arms never cross awkwardly.
 */
function barGripOffsets(twistDeg, halfGap = 0.10) {
  const c = Math.cos(twistDeg * DEG);
  // At twist=0, right side = +Z, left side = -Z. At twist=180, right side = -Z, left side = +Z.
  const sgn = c >= 0 ? 1 : -1;
  return {
    lHand: [0, 0, -sgn * halfGap],
    rHand: [0, 0, +sgn * halfGap],
  };
}

/**
 * Unwrap `targetDeg` relative to `startDeg` so it moves strictly in `direction` ('CW' or 'CCW').
 * Note: For `barAngle` in standard XY polar coordinates, CW means decreasing angle, CCW means increasing.
 */
function unwrapBarAngle(startDeg, endDeg, direction) {
  let e = endDeg;
  if (direction === 'CW') {
    while (e >= startDeg) e -= 360;
  } else {
    while (e <= startDeg) e += 360;
  }
  return e;
}

/**
 * Compute an exact constant-gravity parabola passing through (0, y0) and (1, y1)
 * with peak height `apexY >= max(y0, y1)`.
 */
function evalParabolaY(y0, y1, apexY, t) {
  const peak = Math.max(apexY, y0 + 0.02, y1 + 0.02);
  const h0 = Math.max(0, peak - y0);
  const h1 = Math.max(0, peak - y1);
  const s0 = Math.sqrt(h0);
  const s1 = Math.sqrt(h1);
  const denom = s0 + s1;
  if (denom < 1e-6) return lerp(y0, y1, t);
  const tApex = s0 / denom;
  const a = denom * denom;
  return peak - a * (t - tApex) * (t - tApex);
}

/**
 * Segment 1: BarSwingSegment
 * Rotates continuously around an exact bar pivot with hands IK-locked (0.000 error).
 *
 * Physics:
 *   barAngle θ = direction from bar pivot -> pelvis in XY plane (-90° = hanging straight down).
 *   Because hands grip overhead (+Y_body points from pelvis -> bar pivot):
 *     pitch = -(θ + 90°)
 *   - CW bar swing (θ decreasing, e.g. -105° -> -196°): pitch strictly INCREASES (+15° -> +106°, CW).
 *   - CCW bar swing (θ increasing, e.g. -150° -> -30°): pitch strictly DECREASES (+60° -> -60°, CCW).
 */
export function buildBarSwingSegment(cfg, prevState, context) {
  const { anchors = {}, segmentIndex = 0, discipline = 'MAG', styleConfig = null } = context;
  const props = getProportions(discipline, styleConfig);
  const defaultStation = cfg.station ?? prevState?.station ?? 0;
  const pivotSpec = cfg.pivot ?? 'highBar';
  const contact = String(cfg.contact ?? 'hands').toLowerCase(); // 'hands' | 'sole-circle' | 'stalder'

  // v3.2 Body-frame rotation semantics:
  //   dirSign = (direction === 'CCW') ? +1 : -1  (CCW increases bar angle θ)
  //   facingSign = cos(twist) >= 0 ? +1 : -1     (+1 = chest +X at bottom, -1 = chest -X at bottom)
  //   dirSign * facingSign === +1 => 'backward' (bwd giant / bwd sole circle / fwd tap -> bwd flyaway)
  //   dirSign * facingSign === -1 => 'forward'  (fwd giant / fwd sole circle / bwd tap -> fwd salto)
  const reqRot = cfg.rotation ? String(cfg.rotation).toLowerCase() : null;
  if (reqRot && reqRot !== 'forward' && reqRot !== 'backward') {
    throw new Error(`BarSwingSegment "${cfg.id ?? segmentIndex}": invalid rotation "${cfg.rotation}" (use "forward" or "backward")`);
  }
  const hasDir = cfg.direction != null;
  const hasTwist = cfg.twist != null;
  let direction;
  let twist;
  if (reqRot) {
    const prod = reqRot === 'backward' ? 1 : -1;
    if (hasDir && hasTwist) {
      direction = String(cfg.direction).toUpperCase() === 'CCW' ? 'CCW' : 'CW';
      twist = cfg.twist;
      const dS = direction === 'CCW' ? 1 : -1;
      const fS = Math.cos(twist * DEG) >= 0 ? 1 : -1;
      if (dS * fS !== prod) {
        throw new Error(
          `BarSwingSegment "${cfg.id ?? segmentIndex}": rotation="${reqRot}" conflicts with direction="${direction}" & twist=${twist}° (expected dir*facing=${prod > 0 ? '+1' : '-1'})`,
        );
      }
    } else if (hasDir) {
      direction = String(cfg.direction).toUpperCase() === 'CCW' ? 'CCW' : 'CW';
      const dS = direction === 'CCW' ? 1 : -1;
      twist = (dS * prod) > 0 ? 0 : 180;
    } else if (hasTwist) {
      twist = cfg.twist;
      const fS = Math.cos(twist * DEG) >= 0 ? 1 : -1;
      direction = (fS * prod) > 0 ? 'CCW' : 'CW';
    } else {
      // Natural left-to-right flow under the bar: CCW!
      direction = 'CCW';
      twist = prod > 0 ? 0 : 180;
    }
  } else {
    direction = String(cfg.direction ?? 'CW').toUpperCase() === 'CCW' ? 'CCW' : 'CW';
    twist = cfg.twist ?? prevState?.twist ?? (direction === 'CW' ? 180 : 0);
  }
  const dirSign = direction === 'CCW' ? 1 : -1;
  const facingSign = Math.cos(twist * DEG) >= 0 ? 1 : -1;
  const bodyRotation = (dirSign * facingSign) > 0 ? 'backward' : 'forward';

  const startAngle = cfg.startAngle ?? -105;
  const endAngle = cfg.endAngle != null
    ? (cfg.exactAngles ? cfg.endAngle : unwrapBarAngle(startAngle, cfg.endAngle, direction))
    : (direction === 'CW' ? startAngle - 90 : startAngle + 90);

  const isSole = contact === 'sole-circle';
  const isStalder = contact === 'stalder';

  // Exact Law-of-Cosines rigid straight-arm + straight-leg sole-circle triangle
  let soleRadius = null;
  let soleTorsoOffsetDeg = 0;
  let soleHipFlexDeg = 122;
  if (isSole) {
    const legLen = props.thigh + props.shin;
    const armLen = props.upperArm + props.forearm + props.gripOffset;
    const torsoLen = props.pelvisToLumbar + props.lumbarToThorax;
    const a = legLen + props.footFlatDrop - 0.004;
    const b = armLen - 0.004;
    const c = torsoLen;
    const cosSHP = clamp((a * a + c * c - b * b) / (2 * a * c), -1, 1);
    const angleSHPDeg = Math.acos(cosSHP) * RAD;
    soleRadius = a;
    // With facingSign=+1 (twist=0), shoulders swing toward +angleSHP from (H->P) so chest faces legs/bar.
    soleTorsoOffsetDeg = -facingSign * angleSHPDeg;
    soleHipFlexDeg = clamp(180 - angleSHPDeg, 120, 158);
  }

  const radius = cfg.radius ?? (isSole ? soleRadius : (isStalder ? 0.74 : 0.96));
  const gripHalfGap = cfg.gripHalfGap ?? 0.10;
  const footHalfGap = cfg.footHalfGap ?? 0.055;
  const offsets = barGripOffsets(twist, gripHalfGap);
  const footOffsets = barGripOffsets(twist, footHalfGap);

  const angles = Array.isArray(cfg.angles)
    ? cfg.angles
    : (() => {
        const count = Math.max(2, cfg.samples ?? 3);
        const list = [];
        for (let i = 0; i < count; i += 1) {
          const frac = count === 1 ? 0 : i / (count - 1);
          list.push(lerp(startAngle, endAngle, frac));
        }
        return list;
      })();

  const somersaultDir = direction; // CW swing increases pitch (CW), CCW swing decreases pitch (CCW)
  const phases = [];
  let lastState = prevState;

  angles.forEach((theta, idx) => {
    const station = Array.isArray(cfg.stations) ? (cfg.stations[idx] ?? defaultStation) : defaultStation;
    const pivot3 = resolveTarget3D(pivotSpec, anchors, station);
    const frac = angles.length === 1 ? 0 : idx / (angles.length - 1);
    const rad = theta * DEG;
    const isLast = idx === angles.length - 1;
    const releaseFeet = isSole && isLast && cfg.releaseFeetOnLast === true;
    const soleTorsoLean = isSole && !releaseFeet
      ? (cfg.soleTorsoLean ?? soleTorsoOffsetDeg)
      : (isStalder ? (cfg.stalderTorsoLean ?? (direction === 'CW' ? -24 : 24)) : 0);
    const pitch = -(theta + 90) + soleTorsoLean;
    const curRadius = releaseFeet ? (cfg.releaseRadius ?? 0.88) : radius;
    const pos = [
      Number((pivot3[0] + Math.cos(rad) * curRadius).toFixed(3)),
      Number((pivot3[1] + Math.sin(rad) * curRadius).toFixed(3)),
      Number((pivot3[2]).toFixed(3)),
    ];

    const keyPose = sampleKeyPoses(cfg.keyPoses, frac, context.poses);
    const phaseRole = Array.isArray(cfg.roles)
      ? cfg.roles[idx]
      : (isLast ? (cfg.endRole ?? 'setup') : (idx === 0 ? (cfg.startRole ?? 'entry') : 'setup'));
    const emphasis = Array.isArray(cfg.emphasis) ? cfg.emphasis[idx] : undefined;

    // Optional release offset on final frame (e.g. hands just separating from bar by 0..0.04m)
    const releaseOffset = (isLast && cfg.releaseHandOffset) ? cfg.releaseHandOffset : [0, 0, 0];
    const isPinned = !(isLast && cfg.unpinLast === true);
    const pinFeetNow = isSole && !releaseFeet && isPinned;

    const defaultHip = isSole
      ? (releaseFeet ? [38, 0, 0] : [Number(soleHipFlexDeg.toFixed(1)), 0, 0])
      : (isStalder ? [116, 56, 16] : [12, 2, 0]);
    const defaultArch = isSole ? 0 : (isStalder ? -18 : -10);

    const pins = {};
    if (isPinned) {
      pins.lHand = { anchor: pivotSpec, offset: add3(offsets.lHand, releaseOffset) };
      pins.rHand = { anchor: pivotSpec, offset: add3(offsets.rHand, releaseOffset) };
      if (pinFeetNow) {
        const radialNormal = [Number(Math.cos(rad).toFixed(4)), Number(Math.sin(rad).toFixed(4)), 0];
        pins.lFoot = { anchor: pivotSpec, offset: add3(footOffsets.lHand, [0, 0, 0]), flat: true, surfaceNormal: radialNormal };
        pins.rFoot = { anchor: pivotSpec, offset: add3(footOffsets.rHand, [0, 0, 0]), flat: true, surfaceNormal: radialNormal };
      }
    }

    const phase = {
      id: `${cfg.id ?? `swing${segmentIndex}`}_${idx}`,
      role: phaseRole,
      ...(emphasis != null ? { emphasis } : {}),
      station,
      allowOverlap: cfg.allowOverlap !== false,
      pos,
      pitch: Number(pitch.toFixed(2)),
      roll: keyPose.roll ?? 0,
      twist: Number((twist + (keyPose.twistOffset ?? 0)).toFixed(2)),
      arch: keyPose.arch ?? defaultArch,
      headTilt: keyPose.headTilt ?? (isSole ? -6 : 0),
      lSh: keyPose.lSh ?? [168, 6, 0],
      rSh: keyPose.rSh ?? [168, 6, 0],
      lElb: keyPose.lElb ?? 0,
      rElb: keyPose.rElb ?? 0,
      lHip: keyPose.lHip ?? defaultHip,
      rHip: keyPose.rHip ?? defaultHip,
      lKnee: keyPose.lKnee ?? 0,
      rKnee: keyPose.rKnee ?? 0,
      ...(Boolean(keyPose.legsTogether ?? cfg.legsTogether ?? isSole) ? { legsTogether: true } : {}),
      ...(Boolean(keyPose.handFlat ?? cfg.handFlat) ? { handFlat: true } : {}),
      ...(isPinned && !pinFeetNow
        ? { anchor: { joint: 'handsMid', to: pivotSpec, offset: releaseOffset } }
        : {}),
      ...(isPinned ? { pins } : {}),
      _kinematic: {
        segmentType: 'BarSwingSegment',
        segmentIndex,
        somersaultDir,
        rotation: bodyRotation,
        contact,
        activeTwistDeg: 0,
        barAngle: Number(theta.toFixed(2)),
        ...(cfg.counterRotationRelease ? { counterRotationRelease: true } : {}),
      },
    };
    phases.push(phase);

    // Tangent velocity direction for continuous handoff to next flight segment
    const signVel = direction === 'CW' ? -1 : 1;
    const tang = [-Math.sin(rad) * signVel, Math.cos(rad) * signVel, 0];
    lastState = {
      pos,
      vel: tang,
      pitch,
      roll: phase.roll,
      twist: phase.twist,
      station,
    };
  });

  return { phases, state: lastState };
}

/**
 * Segment 2: ParabolicFlightSegment
 * Integrates continuous parabolic flight (x(t), y(t)), monotonic somersault rotation pitch(t),
 * and monotonic longitudinal spin twist(t) from the previous segment's exact exit state.
 */
export function buildParabolicFlightSegment(cfg, prevState, context) {
  const { anchors = {}, segmentIndex = 0 } = context;

  const startPos = cfg.startPos
    ? resolveTarget3D(cfg.startPos, anchors, cfg.startStation ?? prevState?.station ?? null)
    : (prevState?.pos ? add3(prevState.pos, cfg.startOffset ?? [0, 0, 0]) : [0, 1.8, 0]);
  const endPos = cfg.endPos
    ? resolveTarget3D(cfg.endPos, anchors, cfg.endStation ?? null)
    : add3(startPos, cfg.deltaPos ?? [2.8, -0.4, 0]);
  const apexY = cfg.apexY ?? (Math.max(startPos[1], endPos[1]) + 1.0);

  const startPitch = cfg.startPitch ?? prevState?.pitch ?? 0;
  let somersaultDeg;
  if (cfg.somersaultDeg != null) {
    somersaultDeg = cfg.somersaultDeg;
  } else if (cfg.endPitch != null) {
    somersaultDeg = cfg.endPitch - startPitch;
  } else {
    somersaultDeg = 360;
  }
  const somersaultDir = cfg.direction
    ? String(cfg.direction).toUpperCase()
    : (somersaultDeg >= 0 ? 'CW' : 'CCW');
  // Auto-normalize magnitude sign when explicit direction is declared (eliminates CW/CCW sign typos)
  if (cfg.direction) {
    if (cfg.somersaultDeg != null) {
      if (somersaultDir === 'CW' && somersaultDeg < 0) somersaultDeg = Math.abs(somersaultDeg);
      if (somersaultDir === 'CCW' && somersaultDeg > 0) somersaultDeg = -Math.abs(somersaultDeg);
    } else if (cfg.endPitch != null) {
      if (somersaultDir === 'CW') {
        while (somersaultDeg < 0) somersaultDeg += 360;
      } else if (somersaultDir === 'CCW') {
        while (somersaultDeg > 0) somersaultDeg -= 360;
      }
    }
  }

  const startTwist = cfg.startTwist ?? prevState?.twist ?? 0;
  const twistDeg = cfg.twistDeg ?? 0;
  const twistStartT = cfg.twistStartT ?? 0.05;
  const twistEndT = cfg.twistEndT ?? 0.92;
  const pitchCurve = cfg.pitchCurve ?? 'linear';
  const twistCurve = cfg.twistCurve ?? 'linear';
  const torsionLead = cfg.torsionLead ?? (Math.abs(twistDeg) >= 90 ? 18 : 0);

  const tValues = Array.isArray(cfg.tValues)
    ? cfg.tValues
    : (() => {
        const count = Math.max(2, cfg.samples ?? 4);
        const t0 = cfg.tStart ?? (cfg.includeStart ? 0 : 1 / (count + 1));
        const t1 = cfg.tEnd ?? (cfg.includeEnd ? 1 : count / (count + 1));
        const list = [];
        for (let i = 0; i < count; i += 1) {
          const frac = count === 1 ? 0.5 : i / (count - 1);
          list.push(lerp(t0, t1, frac));
        }
        return list;
      })();

  const phases = [];
  let lastState = prevState;

  tValues.forEach((t, idx) => {
    const px = lerp(startPos[0], endPos[0], t);
    const py = evalParabolaY(startPos[1], endPos[1], apexY, t);
    const pz = lerp(startPos[2], endPos[2], t);
    const pos = [Number(px.toFixed(3)), Number(py.toFixed(3)), Number(pz.toFixed(3))];

    const pitch = startPitch + somersaultDeg * evalMonotonicCurve(t, pitchCurve);

    // Twist integration inside [twistStartT, twistEndT]
    let twistFrac = 0;
    let twistingNow = false;
    if (Math.abs(twistDeg) > 1e-3) {
      const span = Math.max(1e-4, twistEndT - twistStartT);
      twistFrac = clamp((t - twistStartT) / span, 0, 1);
      twistingNow = t >= twistStartT - 0.05 && t <= twistEndT + 0.05 && twistFrac > 0 && twistFrac < 1;
    }
    const twist = startTwist + twistDeg * evalMonotonicCurve(twistFrac, twistCurve);

    // Natural dynamic spinal torsion (shoulders lead hips slightly during active twist)
    const twistSign = twistDeg >= 0 ? 1 : -1;
    const torsionWeight = twistingNow ? Math.sin(twistFrac * Math.PI) : 0;
    const defaultShoulderTwist = Number((twistSign * torsionLead * torsionWeight).toFixed(1));
    const defaultHipTwist = Number((-twistSign * torsionLead * 0.78 * torsionWeight).toFixed(1));

    const keyPose = sampleKeyPoses(cfg.keyPoses, t, context.poses);
    const phaseRole = Array.isArray(cfg.roles)
      ? cfg.roles[idx]
      : (keyPose.role ?? 'flight');
    const emphasis = Array.isArray(cfg.emphasis) ? cfg.emphasis[idx] : (keyPose.emphasis ?? undefined);

    const phase = {
      id: Array.isArray(cfg.phaseIds) && cfg.phaseIds[idx]
        ? cfg.phaseIds[idx]
        : `${cfg.id ?? `flight${segmentIndex}`}_${idx}`,
      role: phaseRole,
      ...(emphasis != null ? { emphasis } : {}),
      allowOverlap: cfg.allowOverlap ?? true,
      pos,
      pitch: Number(pitch.toFixed(2)),
      roll: keyPose.roll ?? 0,
      twist: Number(twist.toFixed(2)),
      hipTwist: keyPose.hipTwist ?? defaultHipTwist,
      shoulderTwist: keyPose.shoulderTwist ?? defaultShoulderTwist,
      arch: keyPose.arch ?? 0,
      lateralFlex: keyPose.lateralFlex ?? 0,
      headTilt: keyPose.headTilt ?? 0,
      headYaw: keyPose.headYaw ?? 0,
      lSh: keyPose.lSh ?? [140, 12, 0],
      rSh: keyPose.rSh ?? [140, 12, 0],
      lElb: keyPose.lElb ?? 6,
      rElb: keyPose.rElb ?? 6,
      lHip: keyPose.lHip ?? [0, 2, 0],
      rHip: keyPose.rHip ?? [0, 2, 0],
      lKnee: keyPose.lKnee ?? 0,
      rKnee: keyPose.rKnee ?? 0,
      ...(Boolean(keyPose.legsTogether ?? cfg.legsTogether) ? { legsTogether: true } : {}),
      ...(Boolean(keyPose.handFlat ?? cfg.handFlat) ? { handFlat: true } : {}),
      _kinematic: {
        segmentType: 'ParabolicFlightSegment',
        segmentIndex,
        somersaultDir,
        activeTwistDeg: twistDeg,
        ...(cfg.counterRotationRelease ? { counterRotationRelease: true } : {}),
        t: Number(t.toFixed(3)),
      },
    };
    phases.push(phase);
    lastState = {
      pos,
      vel: [endPos[0] - startPos[0], 0, endPos[2] - startPos[2]],
      pitch,
      roll: phase.roll,
      twist,
      station: null,
    };
  });

  // Final segment state at t = 1.0 for seamless handoff to landing / recatch
  const finalState = {
    pos: endPos.slice(),
    vel: [endPos[0] - startPos[0], -1, endPos[2] - startPos[2]],
    pitch: startPitch + somersaultDeg,
    roll: 0,
    twist: startTwist + twistDeg,
    station: cfg.endStation ?? null,
  };

  return { phases, state: finalState };
}

/**
 * Segment 3: VaultEntrySegment
 * Models authentic continuous vault entry:
 *   style = 'yurchenko': Round-off handstand -> snap-down onto springboard (facing LEFT, twist=180)
 *                        -> arched flic-flac back-handspring (CW, chest UP-RIGHT) -> vault table repulsion block
 * Guarantees continuous clockwise rotation and consistent backward entry (twist = 180° throughout,
 * mathematically preventing front-handspring flips!).
 */
export function buildVaultEntrySegment(cfg, _prevState, context) {
  const { anchors = {}, segmentIndex = 0 } = context;
  const style = cfg.entryStyle ?? 'yurchenko';
  const board = resolveTarget3D('springboard', anchors);
  const table = resolveTarget3D('vaultTable', anchors);
  const floorY = anchors.floorY?.[1] ?? 0;

  if (style === 'handspring') {
    // Authentic forward handspring vault entry: springboard punch facing RIGHT (twist=0)
    // -> diving forward pre-flight cleanly ABOVE the vault tongue -> explosive flat-palm block off table!
    const preX = cfg.preFlightX ?? lerp(board[0], table[0], 0.34);
    const preY = cfg.preFlightY ?? (Math.max(board[1], table[1]) + 0.56);
    const twist = 0;

    const hsPhases = [
      {
        id: 'board_punch',
        role: 'entry',
        emphasis: cfg.emphasis?.[0] ?? 'entry',
        allowOverlap: true,
        pos: [board[0], board[1] + 0.88, 0],
        pitch: 20,
        roll: 0,
        twist,
        arch: -6,
        headTilt: -4,
        lSh: [158, 8, 0],
        rSh: [158, 8, 0],
        lElb: 4,
        rElb: 4,
        lHip: [12, 0, 0],
        rHip: [12, 0, 0],
        lKnee: 16,
        rKnee: 16,
        legsTogether: true,
        lFootFlat: true,
        rFootFlat: true,
        anchor: { joint: 'feetMid', to: 'springboard', offset: [0, 0, 0] },
        pins: {
          lFoot: { anchor: 'springboard', offset: [-0.015, 0, -0.032], flat: true },
          rFoot: { anchor: 'springboard', offset: [0.015, 0, 0.032], flat: true },
        },
        _kinematic: { segmentType: 'VaultEntrySegment', segmentIndex, somersaultDir: 'CW', activeTwistDeg: 0 },
      },
      {
        id: 'pre_flight',
        role: 'setup',
        emphasis: cfg.emphasis?.[1] ?? 'setup',
        allowOverlap: true,
        pos: [preX, preY, 0],
        pitch: 108,
        roll: 0,
        twist,
        arch: 8,
        headTilt: 14,
        lSh: [172, 6, 0],
        rSh: [172, 6, 0],
        lElb: 0,
        rElb: 0,
        lHip: [-6, 0, 0],
        rHip: [-6, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
        _kinematic: { segmentType: 'VaultEntrySegment', segmentIndex, somersaultDir: 'CW', activeTwistDeg: 0 },
      },
      {
        id: 'table_block',
        role: 'core',
        emphasis: cfg.emphasis?.[2] ?? 'core',
        allowOverlap: true,
        pos: [table[0] + 0.08, table[1] + 0.96, 0],
        pitch: cfg.blockPitch ?? 194,
        roll: 0,
        twist,
        arch: 4,
        headTilt: 18,
        lSh: [168, 6, 0],
        rSh: [168, 6, 0],
        lElb: 0,
        rElb: 0,
        lHip: [-4, 0, 0],
        rHip: [-4, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
        handFlat: true,
        anchor: { joint: 'handsMid', to: 'vaultTable', offset: [0, 0, 0] },
        pins: {
          lHand: { anchor: 'vaultTable', offset: [0, 0, -0.08], flat: true, surfaceNormal: [0, 1, 0] },
          rHand: { anchor: 'vaultTable', offset: [0, 0, 0.08], flat: true, surfaceNormal: [0, 1, 0] },
        },
        _kinematic: { segmentType: 'VaultEntrySegment', segmentIndex, somersaultDir: 'CW', activeTwistDeg: 0 },
      },
    ];
    const block = hsPhases[hsPhases.length - 1];
    return {
      phases: hsPhases,
      state: {
        pos: [table[0] + 0.14, table[1] + 1.04, 0],
        vel: [1, 1.35, 0],
        pitch: block.pitch,
        roll: 0,
        twist,
        station: null,
      },
    };
  }

  if (style === 'tsukahara') {
    // Tsukahara vault entry: springboard punch facing RIGHT (twist=0) -> quarter-turn pre-flight cleanly ABOVE table ->
    // side handstand block (twist=90, flat palms side-by-side) repelling into backward post-flight (twist=180)!
    const preX = cfg.preFlightX ?? lerp(board[0], table[0], 0.34);
    const preY = cfg.preFlightY ?? (Math.max(board[1], table[1]) + 0.56);
    const tsPhases = [
      {
        id: 'board_punch',
        role: 'entry',
        emphasis: cfg.emphasis?.[0] ?? 'entry',
        allowOverlap: true,
        pos: [board[0], board[1] + 0.88, 0],
        pitch: 18,
        roll: 0,
        twist: 0,
        arch: -6,
        headTilt: -4,
        lSh: [158, 8, 0],
        rSh: [158, 8, 0],
        lElb: 4,
        rElb: 4,
        lHip: [12, 0, 0],
        rHip: [12, 0, 0],
        lKnee: 16,
        rKnee: 16,
        legsTogether: true,
        lFootFlat: true,
        rFootFlat: true,
        anchor: { joint: 'feetMid', to: 'springboard', offset: [0, 0, 0] },
        pins: {
          lFoot: { anchor: 'springboard', offset: [-0.015, 0, -0.032], flat: true },
          rFoot: { anchor: 'springboard', offset: [0.015, 0, 0.032], flat: true },
        },
        _kinematic: { segmentType: 'VaultEntrySegment', segmentIndex, somersaultDir: 'CW', activeTwistDeg: 180 },
      },
      {
        id: 'pre_flight_turn',
        role: 'setup',
        emphasis: cfg.emphasis?.[1] ?? 'setup',
        allowOverlap: true,
        pos: [preX, preY, 0],
        pitch: 102,
        roll: 0,
        twist: 48,
        hipTwist: -14,
        shoulderTwist: 18,
        arch: 6,
        headTilt: 12,
        lSh: [172, 6, 0],
        rSh: [172, 6, 0],
        lElb: 0,
        rElb: 0,
        lHip: [-4, 0, 0],
        rHip: [-4, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
        _kinematic: { segmentType: 'VaultEntrySegment', segmentIndex, somersaultDir: 'CW', activeTwistDeg: 180 },
      },
      {
        id: 'table_block',
        role: 'core',
        emphasis: cfg.emphasis?.[2] ?? 'core',
        allowOverlap: true,
        pos: [table[0], table[1] + 0.96, 0],
        pitch: cfg.blockPitch ?? 172,
        roll: 0,
        twist: 95,
        hipTwist: -12,
        shoulderTwist: 14,
        arch: 4,
        headTilt: 14,
        lSh: [168, 6, 0],
        rSh: [168, 6, 0],
        lElb: 0,
        rElb: 0,
        lHip: [-4, 0, 0],
        rHip: [-4, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
        handFlat: true,
        straightArms: 'up',
        anchor: { joint: 'handsMid', to: 'vaultTable', offset: [0, 0, 0] },
        pins: {
          lHand: { anchor: 'vaultTable', offset: [-0.09, 0, 0], flat: true, surfaceNormal: [0, 1, 0] },
          rHand: { anchor: 'vaultTable', offset: [0.09, 0, 0], flat: true, surfaceNormal: [0, 1, 0] },
        },
        _kinematic: { segmentType: 'VaultEntrySegment', segmentIndex, somersaultDir: 'CW', activeTwistDeg: 180 },
      },
    ];
    const block = tsPhases[tsPhases.length - 1];
    return {
      phases: tsPhases,
      state: {
        pos: [table[0] + 0.14, table[1] + 1.04, 0],
        vel: [1, 1.35, 0],
        pitch: block.pitch,
        roll: 0,
        twist: 180,
        station: null,
      },
    };
  }

  if (style !== 'yurchenko') {
    throw new Error(`Unsupported VaultEntrySegment entryStyle "${style}"`);
  }

  // Round-off hands MUST land clearly on the runway BEFORE the springboard tail (springboard length = 0.85m)!
  const boardTailX = anchors.springboardTail?.[0] ?? (board[0] - 0.77);
  const roX = cfg.roundOffX != null ? Math.min(cfg.roundOffX, boardTailX - 0.24) : (boardTailX - 0.36);
  const flicX = cfg.flicFlacX ?? lerp(board[0], table[0], 0.34);
  const flicY = cfg.flicFlacY ?? (Math.max(board[1], table[1]) + 0.50);
  const twist = 180; // Backward-facing onto springboard & table throughout Yurchenko entry!

  const phases = [
    // Frame 0: Round-off handstand snapping down clockwise toward springboard
    {
      id: 'roundoff_hs',
      role: 'entry',
      emphasis: cfg.emphasis?.[0] ?? 'entry',
      allowOverlap: true,
      pos: [roX, floorY + 0.96, 0],
      pitch: -194, // ≡ +166° (feet up-left, snapping clockwise over top toward springboard!)
      roll: 0,
      twist,
      hipTwist: 18,
      shoulderTwist: -8,
      arch: 8,
      headTilt: 14,
      lSh: [176, 6, 0],
      rSh: [176, 6, 0],
      lElb: 0,
      rElb: 0,
      lHip: [-16, 14, 0], // classic round-off leg close/scissor
      rHip: [18, 12, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: false,
      handFlat: true,
      anchor: { joint: 'handsMid', to: [roX, floorY, 0] },
      pins: {
        lHand: { pos: [roX, floorY, 0.08], flat: true, surfaceNormal: [0, 1, 0] },
        rHand: { pos: [roX, floorY, -0.08], flat: true, surfaceNormal: [0, 1, 0] },
      },
      _kinematic: {
        segmentType: 'VaultEntrySegment',
        segmentIndex,
        somersaultDir: 'CW',
        activeTwistDeg: 0,
        contactTransition: true,
      },
    },
    // Frame 1: Snap-down / springboard takeoff facing LEFT (-X) rebounding backward toward table
    {
      id: 'board_takeoff',
      role: 'setup',
      emphasis: cfg.emphasis?.[1] ?? 'setup',
      allowOverlap: true,
      pos: [board[0], board[1] + 0.88, 0],
      pitch: 18, // monotonic CW from -194 -> +18 (leaning back toward vault table!)
      roll: 0,
      twist,
      arch: 14,
      headTilt: 10,
      lSh: [172, 8, 0],
      rSh: [172, 8, 0],
      lElb: 3,
      rElb: 3,
      lHip: [14, 0, 0],
      rHip: [14, 0, 0],
      lKnee: 16,
      rKnee: 16,
      legsTogether: true,
      lFootFlat: true,
      rFootFlat: true,
      anchor: { joint: 'feetMid', to: 'springboard', offset: [0, -0.01, 0] },
      pins: {
        lFoot: { anchor: 'springboard', offset: [0.015, 0, 0.032], flat: true },
        rFoot: { anchor: 'springboard', offset: [-0.015, 0, -0.032], flat: true },
      },
      _kinematic: {
        segmentType: 'VaultEntrySegment',
        segmentIndex,
        somersaultDir: 'CW',
        activeTwistDeg: 0,
      },
    },
    // Frame 2: Arched flic-flac (back-handspring) flight onto vault table (chest facing UP-RIGHT!)
    {
      id: 'flic_flac_flight',
      role: 'setup',
      emphasis: cfg.emphasis?.[2] ?? 'setup',
      allowOverlap: true,
      pos: [flicX, flicY, 0],
      pitch: 104, // monotonic CW (+18 -> +104); chest faces UP-RIGHT!
      roll: 0,
      twist,
      arch: 28,
      headTilt: 24,
      lSh: [174, 7, 0],
      rSh: [174, 7, 0],
      lElb: 0,
      rElb: 0,
      lHip: [-16, 0, 0],
      rHip: [-16, 0, 0],
      lKnee: 4,
      rKnee: 4,
      legsTogether: true,
      _kinematic: {
        segmentType: 'VaultEntrySegment',
        segmentIndex,
        somersaultDir: 'CW',
        activeTwistDeg: 0,
      },
    },
    // Frame 3: Repulsion block on vault table (hips elevated, pushed-out straight shoulders at ~162°!)
    {
      id: 'table_block',
      role: 'core',
      emphasis: cfg.emphasis?.[3] ?? 'core',
      allowOverlap: true,
      pos: [table[0] - 0.08, table[1] + 0.96, 0],
      pitch: cfg.blockPitch ?? 164, // monotonic CW (+104 -> +164); explosive elevated-hip block!
      roll: 0,
      twist,
      arch: 5,
      headTilt: 14,
      lSh: [162, 6, 0],
      rSh: [162, 6, 0],
      lElb: 0,
      rElb: 0,
      lHip: [-4, 0, 0],
      rHip: [-4, 0, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: true,
      handFlat: true,
      anchor: { joint: 'handsMid', to: 'vaultTable', offset: [0, 0, 0] },
      pins: {
        lHand: { anchor: 'vaultTable', offset: [0, 0, 0.08], flat: true, surfaceNormal: [0, 1, 0] },
        rHand: { anchor: 'vaultTable', offset: [0, 0, -0.08], flat: true, surfaceNormal: [0, 1, 0] },
      },
      _kinematic: {
        segmentType: 'VaultEntrySegment',
        segmentIndex,
        somersaultDir: 'CW',
        activeTwistDeg: 0,
      },
    },
  ];

  const blockPhase = phases[phases.length - 1];
  const exitState = {
    pos: [table[0] + 0.06, table[1] + 1.02, 0],
    vel: [1, 1.3, 0],
    pitch: blockPhase.pitch,
    roll: 0,
    twist,
    station: null,
  };

  return { phases, state: exitState };
}

/**
 * Segment 4: PhOrbitSegment
 * Continuously drives hips & legs around a full 360° pommel-horse orbit (5–6 frames)
 * along a single continuous unified horse strip, in either:
 *   - form = 'circle' (closed straight legs)
 *   - form = 'flair'  (wide dynamic straddled Thomas flair)
 * with optional continuous `spindleDeg`.
 *
 * Enforces authentic PH biomechanics:
 *   - Chest stays facing viewer (baseTwist = 90 + spindleDeg * t) — NEVER false 180° flips
 *   - Shoulders counter-lean naturally over the supporting arm
 *   - Releasing free hand hovers just ~0.16–0.22m above its pommel (NEVER overhead!)
 */
export function buildPhOrbitSegment(cfg, _prevState, context) {
  const { anchors = {}, segmentIndex = 0, discipline = 'MAG', styleConfig = null } = context;
  const form = cfg.form === 'flair' ? 'flair' : 'circle';
  const count = Math.max(5, cfg.samples ?? 5);
  const startOrbitDeg = cfg.startOrbitDeg ?? 0;
  const totalOrbitDeg = cfg.totalOrbitDeg ?? 360;
  const orbitDir = cfg.orbitDir ?? 1; // +1: behind(-Z) -> right(+X) -> front(+Z) -> left(-X) -> behind(-Z)
  const spindleDeg = cfg.spindleDeg ?? 0;
  const baseTwist = cfg.startTwist ?? cfg.baseTwist ?? 90;

  const phases = [];
  let lastState = null;

  for (let i = 0; i < count; i += 1) {
    const frac = count === 1 ? 0 : i / (count - 1);
    const orbitDeg = startOrbitDeg + orbitDir * totalOrbitDeg * frac;
    const rad = orbitDeg * DEG;
    const s = Math.sin(rad); // +1 at right flank (+X), -1 at left flank (-X), 0 at front/rear
    const c = Math.cos(rad); // +1 at front support (-Z), -1 at rear support (+Z)
    const rearFactor = Math.max(0, -c); // 0 at front/flank, 1 at rear support (180°)
    const frontFactor = Math.max(0, c); // 1 at front support (0°/360°)
    const flankAbs = Math.abs(s);       // 1 at 90°/270° flanks

    const station = Array.isArray(cfg.stations) ? cfg.stations[i] : i;
    const pomL = resolveTarget3D('pommelL', anchors, station);
    const pomR = resolveTarget3D('pommelR', anchors, station);
    const pomMid = resolveTarget3D('pommelMid', anchors, station);

    // Smooth spindle twist progression (supports optional spindleCurve override without over-stretching hands)
    const twistFrac = cfg.spindleCurve ? evalMonotonicCurve(frac, cfg.spindleCurve) : frac;
    const twist = baseTwist + spindleDeg * twistFrac;
    const isFlair = form === 'flair';

    // Counter-lean over supporting arm when legs swing laterally (+s => legs right => shoulders lean left, pitch < 0)
    // Closed-leg circle keeps a STRAIGHT, extended athletic body line throughout (never piked!),
    // leaning deeply sideways on flanks and leaning back into a straight reverse-plank in rear support (front of horse).
    // During an active mid-spindle quarter turn, keep the torso higher over the supporting pommel so shoulders stay above the horse!
    const isQuarterSpindleEarly = Math.abs(Math.sin(twist * DEG)) < 0.45 && Math.abs(spindleDeg) > 45;
    const isBackSpindle = Math.sin(twist * DEG) < -0.45 && Math.abs(spindleDeg) > 120;
    const leanMax = isFlair ? 44 : (isQuarterSpindleEarly ? 38 : 68);
    const pitch = Number((-s * leanMax).toFixed(2));
    // Front support leans subtly forward (+roll; gentler on flair so torso stays more vertical);
    // rear support leans strongly back (-roll) so closed-leg circles extend straight forward across front of horse.
    const rearRollMax = isFlair ? 38 : ((isQuarterSpindleEarly || isBackSpindle) ? 32 : 74);
    const roll = Number((frontFactor * (isFlair ? 10 : 16) - rearFactor * rearRollMax).toFixed(2));
    // Dynamic 3/4 hip & shoulder counter-rotation so flairs read sculpted in 3D rather than flat front-facing
    const hipTwist = Number((-s * (isFlair ? 52 : 28) + (isQuarterSpindleEarly ? 24 : 0)).toFixed(2));
    const shoulderTwist = Number((s * (isFlair ? 14 : 10) - (isQuarterSpindleEarly ? 14 : 0)).toFixed(2));
    const lateralFlex = Number((-s * (isFlair ? 17 : 8)).toFixed(2));
    const arch = Number((frontFactor * (isFlair ? 2 : 6) + (!isFlair ? (rearFactor * 4 + flankAbs * 4) : (-rearFactor * 22 + flankAbs * 4))).toFixed(2));

    // Leg posture smoothly driven by continuous orbit (c, s):
    let lHip;
    let rHip;
    if (!isFlair) {
      // Straight-body closed-leg circle (legs together, open hips throughout — never piked!):
      // Front (c=+1): straight front support behind horse (flex -8°);
      // Flanks (|s|=1): extended straight body sweeping horizontally (+4°);
      // Rear (c=-1, front of horse): straight extended body sweeping high in front of horse (+6°, zero pike)!
      const flexBase = frontFactor * (-8) + flankAbs * 4 + rearFactor * ((isQuarterSpindleEarly || isBackSpindle) ? 30 : 6);
      const fx = Number(flexBase.toFixed(1));
      lHip = [fx, 0, 0];
      rHip = [fx, 0, 0];
    } else {
      // Wide straddled Thomas flair:
      // Front (c=+1): elevated wide crisp straddle clearing well above horse ends (abd 76°, flex +22°)
      // Right flank (s=+1): left leg (+X side) whips HIGH UP-RIGHT, right leg sweeps forward-right ABOVE horse!
      // Rear (c=-1): iconic high dramatic rear flair V (flex 132°, abd 50°) soaring above shoulder height!
      // Left flank (s=-1): right leg (-X side) whips HIGH UP-LEFT, left leg sweeps forward-left ABOVE horse!
      const lFlex = frontFactor * 22 + rearFactor * 132 + Math.max(0, s) * 104 + Math.max(0, -s) * 94;
      const rFlex = frontFactor * 22 + rearFactor * 132 + Math.max(0, -s) * 104 + Math.max(0, s) * 94;
      const lAbd = frontFactor * 76 + rearFactor * 50 + Math.max(0, s) * 62 + Math.max(0, -s) * 34;
      const rAbd = frontFactor * 76 + rearFactor * 50 + Math.max(0, -s) * 62 + Math.max(0, s) * 34;
      lHip = [Number(lFlex.toFixed(1)), Number(lAbd.toFixed(1)), 16];
      rHip = [Number(rFlex.toFixed(1)), Number(rAbd.toFixed(1)), 16];
    }

    // Determine support hands & exact low-clearance free hand on flanks (spindle-aware so hands NEVER cross!)
    const facingViewer = Math.sin(twist * DEG) >= -0.05;
    const isQuarterSpindle = Math.abs(Math.sin(twist * DEG)) < 0.45 && Math.abs(spindleDeg) > 45;
    // Facing viewer (+Z): right shoulder is at -X (pommelL), left shoulder is at +X (pommelR).
    // Facing away (-Z, after 1/2 spindle): right shoulder is at +X (pommelR), left shoulder is at -X (pommelL)!
    const handAtPomL = facingViewer ? 'rHand' : 'lHand';
    const handAtPomR = facingViewer ? 'lHand' : 'rHand';
    const pins = {};
    let anchor;
    let lSh = [-14, 16, 0];
    let rSh = [-14, 16, 0];
    let lElb = 4;
    let rElb = 4;
    let freeHandSide = null;
    let freeTargetPom = null;
    let freeSideSign = 1;
    let phaseStraightArmBase = null;

    if (isQuarterSpindle) {
      // Mid-spindle quarter turn (body perpendicular to horse): pivot cleanly on one pommel while free hand shifts low!
      const supportOnL = s >= 0;
      const supHand = supportOnL ? handAtPomL : handAtPomR;
      const supPom = supportOnL ? 'pommelL' : 'pommelR';
      freeHandSide = supHand === 'rHand' ? 'lHand' : 'rHand';
      freeTargetPom = supportOnL ? pomR : pomL;
      freeSideSign = supportOnL ? 1 : -1;
      anchor = { joint: supHand, to: supPom, offset: [0, 0, 0] };
      pins[supHand] = { anchor: supPom, pole: [supportOnL ? -0.3 : 0.3, 0.15, -1] };
    } else if (flankAbs < 0.35) {
      // Front support (0°/360°) or Rear support (180°): BOTH hands IK-locked on uncrossed pommels!
      // Use exact straight-arm snap instead of downward yOff so supporting elbows stay locked straight (<= 10°).
      const zOff = rearFactor > 0.5 ? -0.02 : 0.02;
      if (!isFlair && rearFactor > 0.5) {
        lSh = [-72, 14, 0];
        rSh = [-72, 14, 0];
      }
      anchor = null;
      const poleZ = (rearFactor > 0.5 ? 1 : -1) * (facingViewer ? 1 : -1);
      pins[handAtPomL] = { anchor: 'pommelL', pole: [-0.25, 0.15, poleZ] };
      pins[handAtPomR] = { anchor: 'pommelR', pole: [0.25, 0.15, poleZ] };
      phaseStraightArmBase = [pomMid[0], pomMid[1], pomMid[2] + zOff];
    } else if (s > 0) {
      // Right flank (legs sweeping +X): support on pommelL (-X); opposite hand lifts JUST above pommelR!
      const supHand = handAtPomL;
      freeHandSide = handAtPomR;
      freeTargetPom = pomR;
      freeSideSign = 1;
      if (!isFlair) {
        if (supHand === 'rHand') rSh = [0, 68, 0];
        else lSh = [0, 68, 0];
      }
      anchor = { joint: supHand, to: 'pommelL', offset: [0, 0, 0] };
      pins[supHand] = { anchor: 'pommelL', pole: [-0.35, 0.15, facingViewer ? -1 : 1] };
      if (freeHandSide === 'lHand') { lSh = [10, 26, 0]; lElb = 34; }
      else { rSh = [10, 26, 0]; rElb = 34; }
    } else {
      // Left flank (legs sweeping -X): support on pommelR (+X); opposite hand lifts JUST above pommelL!
      const supHand = handAtPomR;
      freeHandSide = handAtPomL;
      freeTargetPom = pomL;
      freeSideSign = -1;
      if (!isFlair) {
        if (supHand === 'lHand') lSh = [0, 68, 0];
        else rSh = [0, 68, 0];
      }
      anchor = { joint: supHand, to: 'pommelR', offset: [0, 0, 0] };
      pins[supHand] = { anchor: 'pommelR', pole: [0.35, 0.15, facingViewer ? -1 : 1] };
      if (freeHandSide === 'rHand') { rSh = [10, 26, 0]; rElb = 34; }
      else { lSh = [10, 26, 0]; lElb = 34; }
    }

    // Subtle phase emphasis progression: entry/exit (0°, 360°) = entry/exit; flanks & rear peak = core!
    const emphasis = Array.isArray(cfg.emphasis)
      ? cfg.emphasis[i]
      : (i === 0 ? 'entry' : (i === count - 1 ? 'exit' : (rearFactor > 0.5 ? 'core' : 'setup')));

    const phase = {
      id: `${cfg.id ?? form}_${i}`,
      role: i === 0 ? 'entry' : (i === count - 1 ? 'exit' : (rearFactor > 0.5 ? 'peak' : 'flank')),
      emphasis,
      station,
      allowOverlap: true,
      pos: [
        Number((pomMid[0] - s * 0.12).toFixed(3)),
        Number((pomMid[1] + (isFlair ? 0.37 : 0.28) + rearFactor * (isFlair ? 0.12 : 0.08)).toFixed(3)),
        Number((pomMid[2] + (rearFactor * 0.18 - frontFactor * 0.08)).toFixed(3)),
      ],
      pitch,
      roll,
      twist: Number(twist.toFixed(2)),
      hipTwist,
      shoulderTwist,
      arch,
      lateralFlex,
      headTilt: Number((rearFactor * (isFlair ? 12 : 24) + flankAbs * 6).toFixed(1)),
      lSh,
      rSh,
      lElb,
      rElb,
      lHip,
      rHip,
      lKnee: 0,
      rKnee: 0,
      legsTogether: !isFlair,
      ...(anchor ? { anchor } : {}),
      pins,
      _kinematic: {
        segmentType: 'PhOrbitSegment',
        segmentIndex,
        form,
        orbitDeg: Number(orbitDeg.toFixed(1)),
        somersaultDir: 'ORBIT',
        activeTwistDeg: spindleDeg,
        freeHandSide,
        pommelY: pomMid[1],
      },
    };

    if (phaseStraightArmBase) {
      phase.pos = solveStraightArmPelvis(phase, {
        discipline,
        styleConfig,
        anchors,
        dir: [0, 1, 0],
        basePoint: phaseStraightArmBase,
        targetElbowDeg: 4,
        balanceTwoHands: true,
      });
    }

    // Exact low-clearance placement for the releasing free hand on flanks:
    // Keep the lifted hand poised effortlessly ~12–16 cm over its pommel (NEVER overhead!)
    if (freeHandSide) {
      const targetPom = freeTargetPom ?? (freeHandSide === 'lHand' ? pomR : pomL);
      const sideSign = freeSideSign;
      const testSkel = solveSkeleton(phase, { discipline, styleConfig, anchors });
      const arm = freeHandSide === 'lHand' ? testSkel.lArm : testSkel.rArm;
      const fullReach = testSkel.props.upperArm + testSkel.props.forearm + testSkel.props.gripOffset;
      const maxReach = fullReach * 0.995;
      const minStraightReach = fullReach * 0.993;
      let desiredHand = [
        targetPom[0] - sideSign * 0.04,
        targetPom[1] + (isFlair ? 0.15 : 0.13),
        targetPom[2] + 0.05,
      ];
      const d = dist3(arm.shoulder, desiredHand);
      if (d > maxReach) {
        const dx = desiredHand[0] - arm.shoulder[0];
        const dy = desiredHand[1] - arm.shoulder[1];
        const dz = desiredHand[2] - arm.shoulder[2];
        const scale = maxReach / d;
        desiredHand = [
          arm.shoulder[0] + dx * scale,
          Math.min(targetPom[1] + 0.20, arm.shoulder[1] + dy * scale),
          arm.shoulder[2] + dz * scale,
        ];
      } else if (d < minStraightReach) {
        const dy = desiredHand[1] - arm.shoulder[1];
        const clampedY = Math.abs(dy) >= minStraightReach * 0.95 ? arm.shoulder[1] - minStraightReach * 0.92 : desiredHand[1];
        const rem = Math.sqrt(Math.max(0.01, minStraightReach * minStraightReach - (clampedY - arm.shoulder[1]) ** 2));
        desiredHand = [
          arm.shoulder[0] + sideSign * rem * 0.925,
          clampedY,
          arm.shoulder[2] + rem * 0.38,
        ];
      }
      // Guarantee reachable final pin after y-clamp (unit horizontal direction sqrt(0.968^2 + 0.25^2) = 1.0)
      const d2 = dist3(arm.shoulder, desiredHand);
      if (d2 > maxReach) {
        const dy = desiredHand[1] - arm.shoulder[1];
        const rem = Math.sqrt(Math.max(0.01, maxReach * maxReach - dy * dy));
        desiredHand[0] = arm.shoulder[0] + sideSign * rem * 0.968;
        desiredHand[2] = arm.shoulder[2] - rem * 0.25;
      }

      phase.pins[freeHandSide] = {
        pos: desiredHand.map((n) => Number(n.toFixed(3))),
        pole: [sideSign * 0.35, 0.20, -0.85],
        style: 'hover',
        isFreeHand: true,
      };
    }

    phases.push(phase);
    lastState = {
      pos: phase.pos.slice(),
      vel: [0, 0, 0],
      pitch: phase.pitch,
      roll: phase.roll,
      twist: phase.twist,
      station,
    };
  }

  return { phases, state: lastState };
}

/**
 * Declarative Pommel Horse grip shorthand resolver (`phGrip`).
 * Maps named 5-zone PH grips (pommels, leather, cross support, zone transitions) to uncrossed
 * `lHand`/`rHand` pins (with `flat: true` on leather), auto-defaulting `straightArms: "up"`.
 */
const PH_FLAT = { flat: true, surfaceNormal: [0, 1, 0] };

export function resolvePhGrip(gripSpec, phaseProbe, { anchors = {}, station = null, discipline = 'MAG', styleConfig = null } = {}) {
  const gripName = typeof gripSpec === 'string' ? gripSpec : gripSpec?.preset;
  if (!gripName) return null;
  const explicitHand = typeof gripSpec === 'object' ? gripSpec.hand : null;

  const skel = solveSkeleton({
    ...phaseProbe,
    pos: [0, 1.7, 0],
    pins: {},
    anchor: null,
    straightArms: null,
  }, { discipline, styleConfig, anchors });
  const shL = skel.lArm.shoulder;
  const shR = skel.rArm.shoulder;

  const shMid = [(shL[0] + shR[0]) * 0.5, (shL[1] + shR[1]) * 0.5, (shL[2] + shR[2]) * 0.5];
  const shLRel = [shL[0] - shMid[0], shL[1] - shMid[1], shL[2] - shMid[2]];
  const shRRel = [shR[0] - shMid[0], shR[1] - shMid[1], shR[2] - shMid[2]];

  const assignPair = (pinA, pinB) => {
    const pA = resolveTarget3D(pinA, anchors, station);
    const pB = resolveTarget3D(pinB, anchors, station);
    const mid = [(pA[0] + pB[0]) * 0.5, (pA[1] + pB[1]) * 0.5, (pA[2] + pB[2]) * 0.5];
    const pARel = [pA[0] - mid[0], pA[1] - mid[1], pA[2] - mid[2]];
    const pBRel = [pB[0] - mid[0], pB[1] - mid[1], pB[2] - mid[2]];
    const dDirect = dist3(shLRel, pARel) ** 2 + dist3(shRRel, pBRel) ** 2;
    const dSwapped = dist3(shLRel, pBRel) ** 2 + dist3(shRRel, pARel) ** 2;
    const pins = dDirect <= dSwapped
      ? { lHand: deepClone(pinA), rHand: deepClone(pinB) }
      : { lHand: deepClone(pinB), rHand: deepClone(pinA) };
    return { pins, mid, freeHandSide: null };
  };

  const assignSingle = (pin, sideRule = 'leftX') => {
    const p = resolveTarget3D(pin, anchors, station);
    let supHand;
    if (explicitHand === 'lHand' || explicitHand === 'rHand') {
      supHand = explicitHand;
    } else if (sideRule === 'leftX') {
      supHand = Math.abs(shL[0] - shR[0]) > 0.03 ? (shL[0] <= shR[0] ? 'lHand' : 'rHand') : (shL[1] <= shR[1] ? 'lHand' : 'rHand');
    } else if (sideRule === 'rightX') {
      supHand = Math.abs(shL[0] - shR[0]) > 0.03 ? (shL[0] >= shR[0] ? 'lHand' : 'rHand') : (shL[1] <= shR[1] ? 'lHand' : 'rHand');
    } else if (sideRule === 'lowerY') {
      supHand = shL[1] <= shR[1] ? 'lHand' : 'rHand';
    } else if (sideRule === 'nearZ') {
      supHand = shL[2] >= shR[2] ? 'lHand' : 'rHand';
    } else {
      supHand = shL[2] <= shR[2] ? 'lHand' : 'rHand';
    }
    const freeHandSide = supHand === 'lHand' ? 'rHand' : 'lHand';
    return { pins: { [supHand]: deepClone(pin) }, mid: p, freeHandSide };
  };

  const isCrossSh = Math.abs(shL[2] - shR[2]) > Math.abs(shL[0] - shR[0]);

  switch (gripName) {
    // Pommel grips
    case 'pommels':
      return assignPair({ anchor: 'pommelL' }, { anchor: 'pommelR' });
    case 'pommel-l':
      return assignSingle({ anchor: 'pommelL' }, 'leftX');
    case 'pommel-r':
      return assignSingle({ anchor: 'pommelR' }, 'rightX');
    case 'one-pommel-l':
      return isCrossSh
        ? assignPair({ anchor: 'pommelLBack' }, { anchor: 'pommelLFront' })
        : assignPair({ anchor: 'pommelL', offset: [-0.07, 0, 0] }, { anchor: 'pommelL', offset: [0.07, 0, 0] });
    case 'one-pommel-r':
      return isCrossSh
        ? assignPair({ anchor: 'pommelRBack' }, { anchor: 'pommelRFront' })
        : assignPair({ anchor: 'pommelR', offset: [-0.07, 0, 0] }, { anchor: 'pommelR', offset: [0.07, 0, 0] });

    // Side leather grips (flat palms on horse top)
    case 'leather-left':
      return assignPair(
        { anchor: 'leftLeather', offset: [-0.14, 0, 0], ...PH_FLAT },
        { anchor: 'leftLeather', offset: [0.14, 0, 0], ...PH_FLAT },
      );
    case 'leather-center':
      return assignPair(
        { anchor: 'centerLeather', offset: [-0.12, 0, 0], ...PH_FLAT },
        { anchor: 'centerLeather', offset: [0.12, 0, 0], ...PH_FLAT },
      );
    case 'leather-right':
      return assignPair(
        { anchor: 'rightLeather', offset: [-0.14, 0, 0], ...PH_FLAT },
        { anchor: 'rightLeather', offset: [0.14, 0, 0], ...PH_FLAT },
      );
    case 'wide-leather':
      return assignPair(
        { anchor: 'centerLeather', offset: [-0.22, 0, 0], ...PH_FLAT },
        { anchor: 'centerLeather', offset: [0.22, 0, 0], ...PH_FLAT },
      );
    case 'leather-left-1':
      return assignSingle({ anchor: 'leftLeather', ...PH_FLAT }, 'leftX');
    case 'leather-center-1':
      return assignSingle({ anchor: 'centerLeather', ...PH_FLAT }, 'lowerY');
    case 'leather-right-1':
      return assignSingle({ anchor: 'rightLeather', ...PH_FLAT }, 'rightX');

    // Cross support grips (along Z across horse or single pommel)
    case 'cross-leather-l':
      return assignPair(
        { anchor: 'leftLeather', offset: [0, 0, -0.14], ...PH_FLAT },
        { anchor: 'leftLeather', offset: [0, 0, 0.14], ...PH_FLAT },
      );
    case 'cross-leather-r':
      return assignPair(
        { anchor: 'rightLeather', offset: [0, 0, -0.14], ...PH_FLAT },
        { anchor: 'rightLeather', offset: [0, 0, 0.14], ...PH_FLAT },
      );
    case 'cross-center':
      return assignPair(
        { anchor: 'centerLeather', offset: [0, 0, -0.14], ...PH_FLAT },
        { anchor: 'centerLeather', offset: [0, 0, 0.14], ...PH_FLAT },
      );
    case 'cross-pommel-l':
      return assignPair({ anchor: 'pommelLBack' }, { anchor: 'pommelLFront' });
    case 'cross-pommel-r':
      return assignPair({ anchor: 'pommelRBack' }, { anchor: 'pommelRFront' });
    case 'cross-leather-l-1':
      return assignSingle({ anchor: 'leftLeather', offset: [0, 0, shL[1] <= shR[1] ? (shL[2] >= 0 ? 0.04 : -0.04) : (shR[2] >= 0 ? 0.04 : -0.04)], ...PH_FLAT }, 'lowerY');
    case 'cross-leather-r-1':
      return assignSingle({ anchor: 'rightLeather', offset: [0, 0, shL[1] <= shR[1] ? (shL[2] >= 0 ? 0.04 : -0.04) : (shR[2] >= 0 ? 0.04 : -0.04)], ...PH_FLAT }, 'lowerY');
    case 'cross-center-1':
      return assignSingle({ anchor: 'centerLeather', offset: [0, 0, shL[1] <= shR[1] ? (shL[2] >= 0 ? 0.04 : -0.04) : (shR[2] >= 0 ? 0.04 : -0.04)], ...PH_FLAT }, 'lowerY');

    // Zone transitions (leather <-> pommel & pommel <-> pommel)
    case 'leather-to-pommel-l':
      return {
        ...assignPair(
          { anchor: 'leftLeather', offset: [-0.16, 0, 0], ...PH_FLAT },
          { anchor: 'pommelL' },
        ),
        bridgePitchTilt: -10,
      };
    case 'pommel-l-to-center':
      return {
        ...assignPair(
          { anchor: 'pommelL' },
          { anchor: 'centerLeather', offset: [0.16, 0, 0], ...PH_FLAT },
        ),
        bridgePitchTilt: 10,
      };
    case 'center-to-pommel-r':
      return {
        ...assignPair(
          { anchor: 'centerLeather', offset: [-0.16, 0, 0], ...PH_FLAT },
          { anchor: 'pommelR' },
        ),
        bridgePitchTilt: -10,
      };
    case 'pommel-to-leather-r':
      return {
        ...assignPair(
          { anchor: 'pommelR' },
          { anchor: 'rightLeather', offset: [0.16, 0, 0], ...PH_FLAT },
        ),
        bridgePitchTilt: 10,
      };
    case 'pommel-to-pommel-r':
      if (isCrossSh) {
        return assignPair(
          { anchor: 'pommelL', offset: [0, 0, shL[2] <= shR[2] ? -0.05 : 0.05] },
          { anchor: 'pommelR', offset: [0, 0, shL[2] <= shR[2] ? 0.05 : -0.05] },
        );
      }
      return assignSingle({ anchor: 'pommelR' }, 'rightX');
    case 'pommel-to-pommel-l':
      if (isCrossSh) {
        return assignPair(
          { anchor: 'pommelL', offset: [0, 0, shL[2] <= shR[2] ? -0.05 : 0.05] },
          { anchor: 'pommelR', offset: [0, 0, shL[2] <= shR[2] ? 0.05 : -0.05] },
        );
      }
      return assignSingle({ anchor: 'pommelL' }, 'leftX');
    default:
      throw new Error(`Unknown phGrip preset "${gripName}"`);
  }
}

/**
 * Segment 5: StaticPhaseSegment
 * Emits a single cleanly anchored/pinned pose (e.g. stuck landing on mat, or double el-grip re-catch hang).
 * Pose-first inheritance: when `pose` is provided, omitting `pitch`/`twist` inherits them from `poses.json`
 * unless `alignPitchToPrev`/`alignTwistToPrev` is explicitly set.
 * Supports declarative `phGrip` presets for Pommel Horse 5-zone anchors.
 */
export function buildStaticPhaseSegment(cfg, prevState, context) {
  const { anchors = {}, segmentIndex = 0, discipline = 'MAG', styleConfig = null, poses = {} } = context;
  const station = cfg.station ?? prevState?.station ?? null;
  const posePreset = (cfg.pose && poses[cfg.pose]) ? poses[cfg.pose] : null;

  // Pose-first pitch/twist inheritance unless align*ToPrev is explicitly requested
  let pitch = cfg.pitch ?? (cfg.alignPitchToPrev
    ? (prevState?.pitch ?? posePreset?.pitch ?? 0)
    : (posePreset?.pitch ?? prevState?.pitch ?? 0));
  if (cfg.alignPitchToPrev && prevState != null) {
    // Shift pitch by multiples of 360° to land strictly forward along prevState direction
    const dir = cfg.direction === 'CCW' ? -1 : 1;
    while (dir > 0 && pitch < prevState.pitch - 5) pitch += 360;
    while (dir < 0 && pitch > prevState.pitch + 5) pitch -= 360;
  }

  let twist = cfg.twist ?? (cfg.alignTwistToPrev
    ? (prevState?.twist ?? posePreset?.twist ?? 0)
    : (posePreset?.twist ?? prevState?.twist ?? 0));
  if (cfg.alignTwistToPrev && prevState != null) {
    // Pick the equivalent twist (mod 360) closest to prevState.twist
    while (twist - prevState.twist > 180) twist -= 360;
    while (twist - prevState.twist < -180) twist += 360;
  }

  const roll = cfg.roll ?? posePreset?.roll ?? 0;

  // Optional auto bar-grip or declarative PH grip pins so left/right hands never cross
  let pins = deepClone(cfg.pins ?? {});
  let phGripRes = null;
  if (cfg.autoBarGrip) {
    const offsets = barGripOffsets(twist, cfg.gripHalfGap ?? 0.10);
    const pivotSpec = cfg.autoBarGrip.anchor ?? 'highBar';
    const extraOff = cfg.autoBarGrip.offset ?? [0, 0, 0];
    pins = {
      lHand: { anchor: pivotSpec, offset: add3(offsets.lHand, extraOff) },
      rHand: { anchor: pivotSpec, offset: add3(offsets.rHand, extraOff) },
    };
  } else if (cfg.phGrip) {
    const probePhase = {
      ...(posePreset ? deepClone(posePreset) : {}),
      ...stripMeta(cfg),
      pitch,
      roll,
      twist,
    };
    const gripArg = cfg.phSupportHand && typeof cfg.phGrip === 'string'
      ? { preset: cfg.phGrip, hand: cfg.phSupportHand }
      : cfg.phGrip;
    phGripRes = resolvePhGrip(gripArg, probePhase, { anchors, station, discipline, styleConfig });
    pins = { ...phGripRes.pins, ...pins };
    if (phGripRes.bridgePitchTilt && cfg.pitch == null && Math.abs(pitch) < 18) {
      pitch += phGripRes.bridgePitchTilt;
    }
  }

  const pos = cfg.pos
    ? (Array.isArray(cfg.pos) ? cfg.pos.slice() : resolveTarget3D(cfg.pos, anchors, station))
    : (phGripRes
      ? [Number(phGripRes.mid[0].toFixed(3)), Number((phGripRes.mid[1] + 0.45).toFixed(3)), Number(phGripRes.mid[2].toFixed(3))]
      : (prevState?.pos ? prevState.pos.slice() : [0, 1.0, 0]));

  const straightArms = cfg.straightArms !== undefined
    ? cfg.straightArms
    : (phGripRes ? 'up' : undefined);

  const phase = {
    ...stripMeta(cfg),
    id: cfg.id ?? `static_${segmentIndex}`,
    role: cfg.role ?? 'exit',
    ...(station != null ? { station } : {}),
    allowOverlap: cfg.allowOverlap ?? true,
    pos,
    pitch: Number(pitch.toFixed(2)),
    roll: Number(roll.toFixed(2)),
    twist: Number(twist.toFixed(2)),
    ...(straightArms !== undefined && straightArms !== false ? { straightArms } : {}),
    pins,
    _kinematic: {
      segmentType: 'StaticPhaseSegment',
      segmentIndex,
      somersaultDir: cfg.direction ?? 'STATIC',
      activeTwistDeg: cfg.activeTwistDeg ?? 0,
      ...(phGripRes?.freeHandSide ? { freeHandSide: phGripRes.freeHandSide, pommelY: phGripRes.mid[1] } : {}),
    },
  };
  delete phase.type;
  delete phase.alignPitchToPrev;
  delete phase.alignTwistToPrev;
  delete phase.autoBarGrip;
  delete phase.gripHalfGap;
  delete phase.phGrip;
  delete phase.phSupportHand;
  delete phase.direction;
  delete phase.activeTwistDeg;

  const nextState = {
    pos,
    vel: [0, 0, 0],
    pitch,
    roll: phase.roll ?? 0,
    twist,
    station,
  };
  return { phases: [phase], state: nextState };
}

/** Helper: compute pelvis position so thorax sits at exact target world coordinates for a given sagittal pitch. */
function pelvisForThorax(thoraxTarget, pitchDeg, spineLen = 0.45) {
  const rad = pitchDeg * DEG;
  return [
    Number((thoraxTarget[0] - spineLen * Math.sin(rad)).toFixed(3)),
    Number((thoraxTarget[1] - spineLen * Math.cos(rad)).toFixed(3)),
    Number((thoraxTarget[2]).toFixed(3)),
  ];
}

/**
 * Segment 6: PbSwingSegment (NEW in v3)
 * Models Parallel Bars support swings, under-rail swings, swing-to-handstand, and upper-arm swings
 * with automatic pbRailL/pbRailR pinning (0.000 IK error) and near-rail 3D occlusion compatibility.
 *
 * Modes:
 *   - 'support' | 'to-handstand': hands grip pbRailL/pbRailR; shoulders stay supported at railY + armSupportHeight
 *   - 'under-rail': circular swing underneath rails around pbMid (feeds Moy/Belle releases)
 *   - 'upper-arm': shoulders sit near railY, pelvis hangs/swings below rails, pins lUpperArm/rUpperArm onto rails
 */
export function buildPbSwingSegment(cfg, prevState, context) {
  const { anchors = {}, segmentIndex = 0, discipline = 'MAG', styleConfig = null } = context;
  const mode = String(cfg.mode ?? 'support').toLowerCase();
  const spineLen = String(discipline).toLowerCase() === 'wag' ? 0.42 : 0.45;
  const twist = cfg.twist ?? prevState?.twist ?? 0;
  const stations = Array.isArray(cfg.stations) ? cfg.stations : null;

  if (mode === 'under-rail') {
    const station = cfg.station ?? (stations ? stations[0] : (prevState?.station ?? 0));
    const pbMid = resolveTarget3D('pbMid', anchors, station);
    const direction = String(cfg.direction ?? 'CCW').toUpperCase() === 'CW' ? 'CW' : 'CCW';
    const startAngle = cfg.startAngle ?? -145;
    const endAngle = cfg.endAngle != null
      ? (cfg.exactAngles ? cfg.endAngle : unwrapBarAngle(startAngle, cfg.endAngle, direction))
      : (direction === 'CW' ? startAngle - 80 : startAngle + 80);
    const radius = cfg.radius ?? 0.90;
    const angles = Array.isArray(cfg.angles)
      ? cfg.angles
      : (() => {
          const count = Math.max(2, cfg.samples ?? (stations ? stations.length : 3));
          return Array.from({ length: count }, (_, i) => lerp(startAngle, endAngle, count === 1 ? 0 : i / (count - 1)));
        })();

    const cosT = Math.cos(twist * DEG);
    const lRail = cosT >= 0 ? 'pbRailL' : 'pbRailR';
    const rRail = cosT >= 0 ? 'pbRailR' : 'pbRailL';
    const phases = [];
    let lastState = prevState;

    angles.forEach((theta, idx) => {
      const st = stations ? (stations[idx] ?? station) : station;
      const mid = resolveTarget3D('pbMid', anchors, st);
      const frac = angles.length === 1 ? 0 : idx / (angles.length - 1);
      const rad = theta * DEG;
      const pitch = -(theta + 90);
      const pos = [
        Number((mid[0] + Math.cos(rad) * radius).toFixed(3)),
        Number((mid[1] + Math.sin(rad) * radius).toFixed(3)),
        0,
      ];
      const kp = sampleKeyPoses(cfg.keyPoses, frac, context.poses);
      const isLast = idx === angles.length - 1;
      const isPinned = !(isLast && cfg.unpinLast === true);
      const phase = {
        id: `${cfg.id ?? `pbswing${segmentIndex}`}_${idx}`,
        role: Array.isArray(cfg.roles) ? cfg.roles[idx] : (idx === 0 ? 'entry' : 'setup'),
        station: st,
        allowOverlap: cfg.allowOverlap !== false,
        pos,
        pitch: Number(pitch.toFixed(2)),
        roll: kp.roll ?? 0,
        twist: Number((twist + (kp.twistOffset ?? 0)).toFixed(2)),
        arch: kp.arch ?? -8,
        headTilt: kp.headTilt ?? 4,
        lSh: kp.lSh ?? [172, 12, 0],
        rSh: kp.rSh ?? [172, 12, 0],
        lElb: kp.lElb ?? 0,
        rElb: kp.rElb ?? 0,
        lHip: kp.lHip ?? [10, 0, 0],
        rHip: kp.rHip ?? [10, 0, 0],
        lKnee: kp.lKnee ?? 0,
        rKnee: kp.rKnee ?? 0,
        legsTogether: kp.legsTogether ?? (cfg.legsTogether !== false),
        ...(isPinned ? {
          anchor: { joint: 'handsMid', to: 'pbMid' },
          pins: {
            lHand: { anchor: lRail },
            rHand: { anchor: rRail },
          },
        } : {}),
        _kinematic: {
          segmentType: 'PbSwingSegment',
          segmentIndex,
          mode,
          somersaultDir: direction,
          activeTwistDeg: 0,
        },
      };
      phases.push(phase);
      const signVel = direction === 'CW' ? -1 : 1;
      lastState = {
        pos,
        vel: [-Math.sin(rad) * signVel, Math.cos(rad) * signVel, 0],
        pitch,
        roll: phase.roll,
        twist: phase.twist,
        station: st,
      };
    });
    return { phases, state: lastState };
  }

  // Support / to-handstand / upper-arm swing modes
  const pitches = Array.isArray(cfg.pitches)
    ? cfg.pitches
    : (() => {
        const count = Math.max(1, cfg.samples ?? (stations ? stations.length : 3));
        const p0 = cfg.startPitch ?? (mode === 'to-handstand' ? -38 : 0);
        const p1 = cfg.endPitch ?? (mode === 'to-handstand' ? 180 : 38);
        return Array.from({ length: count }, (_, i) => lerp(p0, p1, count === 1 ? 0 : i / (count - 1)));
      })();

  const isUpperArm = mode === 'upper-arm';
  const explicitSupportH = cfg.armSupportHeight ?? (isUpperArm ? 0.04 : null);
  const somersaultDir = pitches.length > 1
    ? (pitches[pitches.length - 1] >= pitches[0] ? 'CW' : 'CCW')
    : 'STATIC';
  const phases = [];
  let lastState = prevState;

  pitches.forEach((pitchVal, idx) => {
    const st = stations ? (stations[idx] ?? stations[stations.length - 1]) : (cfg.station ?? idx);
    const pbMid = resolveTarget3D('pbMid', anchors, st);
    const frac = pitches.length === 1 ? 0 : idx / (pitches.length - 1);
    const kp = sampleKeyPoses(cfg.keyPoses, frac, context.poses);
    const curTwist = Number((twist + (kp.twistOffset ?? 0)).toFixed(2));
    const thoraxBase = [pbMid[0] + (kp.xOffset ?? 0), pbMid[1], 0];
    const thoraxTarget = [thoraxBase[0], pbMid[1] + (explicitSupportH ?? 0.55), 0];
    let pos = pelvisForThorax(thoraxTarget, pitchVal, spineLen);

    // Choose uncrossed rail pins using actual FK shoulder Z ordering
    const probe = solveSkeleton({
      pos, pitch: pitchVal, roll: kp.roll ?? 0, twist: curTwist,
      lSh: [0, 10, 0], rSh: [0, 10, 0], lHip: [0, 0, 0], rHip: [0, 0, 0],
    }, { discipline, styleConfig, anchors });
    const lIsFar = probe.lArm.shoulder[2] <= probe.rArm.shoulder[2];
    const lRail = lIsFar ? 'pbRailL' : 'pbRailR';
    const rRail = lIsFar ? 'pbRailR' : 'pbRailL';

    const pins = isUpperArm
      ? {
          lUpperArm: { anchor: lRail, forearmReach: cfg.forearmReach ?? 0.22 },
          rUpperArm: { anchor: rRail, forearmReach: cfg.forearmReach ?? 0.22 },
        }
      : {
          lHand: { anchor: lRail },
          rHand: { anchor: rRail },
        };

    const defaultSh = isUpperArm
      ? [28, 62, 0]
      : [Math.abs(pitchVal) > 120 ? 172 : 12, 10, 0];

    const phase = {
      id: `${cfg.id ?? `pb_${mode}${segmentIndex}`}_${idx}`,
      role: Array.isArray(cfg.roles) ? cfg.roles[idx] : (idx === 0 ? 'entry' : (idx === pitches.length - 1 ? (cfg.endRole ?? 'exit') : 'setup')),
      station: st,
      allowOverlap: cfg.allowOverlap !== false,
      pos,
      pitch: Number(pitchVal.toFixed(2)),
      roll: kp.roll ?? 0,
      twist: curTwist,
      arch: kp.arch ?? (isUpperArm ? -6 : -4),
      headTilt: kp.headTilt ?? (Math.abs(pitchVal) > 120 ? 18 : 6),
      lSh: kp.lSh ?? defaultSh,
      rSh: kp.rSh ?? defaultSh,
      lElb: kp.lElb ?? (isUpperArm ? 108 : 0),
      rElb: kp.rElb ?? (isUpperArm ? 108 : 0),
      lHip: kp.lHip ?? [6, 0, 0],
      rHip: kp.rHip ?? [6, 0, 0],
      lKnee: kp.lKnee ?? 0,
      rKnee: kp.rKnee ?? 0,
      legsTogether: kp.legsTogether ?? (cfg.legsTogether !== false),
      pins,
      _kinematic: {
        segmentType: 'PbSwingSegment',
        segmentIndex,
        mode,
        somersaultDir: cfg.direction ?? somersaultDir,
        activeTwistDeg: 0,
        railY: pbMid[1],
      },
    };
    if (!isUpperArm && explicitSupportH == null) {
      phase.pos = solveStraightArmPelvis(phase, {
        discipline,
        styleConfig,
        anchors,
        dir: [0, 1, 0],
        basePoint: thoraxBase,
        targetElbowDeg: 4,
      });
      pos = phase.pos;
    }
    phases.push(phase);
    lastState = {
      pos,
      vel: [1, 0.4, 0],
      pitch: pitchVal,
      roll: phase.roll,
      twist: curTwist,
      station: st,
    };
  });

  return { phases, state: lastState };
}

/**
 * Segment 7: PirouetteSegment (NEW in v3)
 * Models 1-arm handstand pirouettes on Parallel Bars (Diamidov 1/4, 1/2, 1/1; Healy; Stutz)
 * or High Bar, with progressive twist frames, weight shift onto supporting rail, lifted free arm,
 * and automatic uncrossed re-grasp on final handstand (`same-rail` for 1/4 turn, `two-rails` for 1/2 turn).
 */
export function buildPirouetteSegment(cfg, prevState, context) {
  const { anchors = {}, segmentIndex = 0, discipline = 'MAG', styleConfig = null } = context;
  const spineLen = String(discipline).toLowerCase() === 'wag' ? 0.42 : 0.45;
  const stations = Array.isArray(cfg.stations) ? cfg.stations : [0, 1, 2, 3];
  const count = Math.max(2, cfg.samples ?? stations.length);
  const startPitch = cfg.startPitch ?? prevState?.pitch ?? 148;
  const endPitch = cfg.endPitch ?? 180;
  const startTwist = cfg.startTwist ?? prevState?.twist ?? 0;
  const twistDeg = cfg.twistDeg ?? 180;
  const supportRail = cfg.supportRail ?? 'pbRailL';
  const supportHand = cfg.supportHand ?? 'lHand';
  const freeHand = supportHand === 'lHand' ? 'rHand' : 'lHand';
  const explicitSupportH = cfg.armSupportHeight ?? null;
  const finalGrip = cfg.finalGrip ?? 'auto';
  const regraspLast = cfg.regraspLast !== false;

  const phases = [];
  let lastState = prevState;

  for (let i = 0; i < count; i += 1) {
    const frac = count === 1 ? 1 : i / (count - 1);
    const st = stations[Math.min(i, stations.length - 1)];
    const pbMid = resolveTarget3D('pbMid', anchors, st);
    const supPos = resolveTarget3D(supportRail, anchors, st);
    const pitchVal = lerp(startPitch, endPitch, evalMonotonicCurve(frac, 'frontLoaded'));
    const twistVal = startTwist + twistDeg * evalMonotonicCurve(frac, cfg.twistCurve ?? 'linear');
    const isFirst = i === 0;
    const isLast = i === count - 1;
    const isSingleArm = !isLast && (i > 0 || cfg.singleArmFromStart === true);

    const wantSameRail = isLast && regraspLast && (
      finalGrip === 'same-rail' ||
      (finalGrip === 'auto' && Math.abs(Math.sin(twistVal * DEG)) > 0.72)
    );

    // Shift weight naturally over supporting rail during 1-arm pirouette or same-rail handstand frames
    const shiftZ = isSingleArm ? supPos[2] * 0.65 : (wantSameRail ? supPos[2] : 0);
    const thoraxBase = [pbMid[0], pbMid[1], shiftZ];
    const thoraxTarget = [pbMid[0], pbMid[1] + (explicitSupportH ?? 0.55), shiftZ];
    let pos = pelvisForThorax(thoraxTarget, pitchVal, spineLen);
    const kp = sampleKeyPoses(cfg.keyPoses, frac, context.poses);

    const probe = solveSkeleton({
      pos, pitch: pitchVal, roll: kp.roll ?? 0, twist: twistVal,
      lSh: [176, 6, 0], rSh: [176, 6, 0], lHip: [0, 0, 0], rHip: [0, 0, 0],
    }, { discipline, styleConfig, anchors });

    const pins = {};
    let lSh = kp.lSh ?? [174, 8, 0];
    let rSh = kp.rSh ?? [174, 8, 0];
    let lElb = kp.lElb ?? 0;
    let rElb = kp.rElb ?? 0;

    if (isSingleArm) {
      pins[supportHand] = { anchor: supportRail };
      // Lift free arm cleanly off the opposite rail in an athletic reach/hop
      const liftAngle = [132, 34, 0];
      if (freeHand === 'rHand') { rSh = kp.rSh ?? liftAngle; rElb = kp.rElb ?? 22; }
      else { lSh = kp.lSh ?? liftAngle; lElb = kp.lElb ?? 22; }
    } else if (isLast && regraspLast) {
      if (wantSameRail) {
        const lIsLeftX = probe.lArm.shoulder[0] <= probe.rArm.shoulder[0];
        const sideGap = 0.14;
        pins.lHand = { anchor: supportRail, offset: [lIsLeftX ? -sideGap : sideGap, 0, 0] };
        pins.rHand = { anchor: supportRail, offset: [lIsLeftX ? sideGap : -sideGap, 0, 0] };
      } else {
        const lIsFar = probe.lArm.shoulder[2] <= probe.rArm.shoulder[2];
        pins.lHand = { anchor: lIsFar ? 'pbRailL' : 'pbRailR' };
        pins.rHand = { anchor: lIsFar ? 'pbRailR' : 'pbRailL' };
      }
    } else {
      // Entry frame (two-rail push into pirouette)
      const lIsFar = probe.lArm.shoulder[2] <= probe.rArm.shoulder[2];
      pins.lHand = { anchor: lIsFar ? 'pbRailL' : 'pbRailR' };
      pins.rHand = { anchor: lIsFar ? 'pbRailR' : 'pbRailL' };
    }

    const phase = {
      id: `${cfg.id ?? `pirouette${segmentIndex}`}_${i}`,
      role: Array.isArray(cfg.roles) ? cfg.roles[i] : (isLast ? 'exit' : (isFirst ? 'setup' : 'core')),
      station: st,
      allowOverlap: true,
      pos,
      pitch: Number(pitchVal.toFixed(2)),
      roll: kp.roll ?? 0,
      twist: Number(twistVal.toFixed(2)),
      hipTwist: isSingleArm ? Number((Math.sign(twistDeg || 1) * -14).toFixed(1)) : 0,
      shoulderTwist: isSingleArm ? Number((Math.sign(twistDeg || 1) * 16).toFixed(1)) : 0,
      arch: kp.arch ?? (isLast ? 0 : 4),
      headTilt: kp.headTilt ?? 18,
      lSh,
      rSh,
      lElb,
      rElb,
      lHip: kp.lHip ?? [0, 0, 0],
      rHip: kp.rHip ?? [0, 0, 0],
      lKnee: kp.lKnee ?? 0,
      rKnee: kp.rKnee ?? 0,
      legsTogether: kp.legsTogether ?? (cfg.legsTogether !== false),
      pins,
      _kinematic: {
        segmentType: 'PirouetteSegment',
        segmentIndex,
        somersaultDir: endPitch >= startPitch ? 'CW' : 'CCW',
        activeTwistDeg: twistDeg,
        railY: pbMid[1],
      },
    };
    if (explicitSupportH == null) {
      phase.pos = solveStraightArmPelvis(phase, {
        discipline,
        styleConfig,
        anchors,
        dir: [0, 1, 0],
        basePoint: thoraxBase,
        targetElbowDeg: 4,
        balanceTwoHands: !isSingleArm,
      });
      pos = phase.pos;
    }
    phases.push(phase);
    lastState = {
      pos,
      vel: [0, 0, 0],
      pitch: pitchVal,
      roll: phase.roll,
      twist: twistVal,
      station: st,
    };
  }

  return { phases, state: lastState };
}

/**
 * Segment 8: PhHandstandSegment (NEW in v3)
 * Models Pommel Horse flair/circle sideways rise through handstand (with optional 1/2 turn)
 * and controlled lower back to flair or circle across continuous-strip PH stations.
 * Auto-solves inverted pommel hand-pin polarity so arms never cross!
 */
export function buildPhHandstandSegment(cfg, _prevState, context) {
  const { anchors = {}, segmentIndex = 0, discipline = 'MAG', styleConfig = null } = context;
  const form = cfg.form === 'circle' ? 'circle' : 'flair';
  const isFlair = form === 'flair';
  const stations = Array.isArray(cfg.stations) ? cfg.stations : [0, 1, 2, 3, 4, 5];
  const count = stations.length;
  const startTwist = cfg.startTwist ?? 90;
  const turnDeg = cfg.turnDeg ?? 0;
  const spineLen = String(discipline).toLowerCase() === 'wag' ? 0.42 : 0.45;
  const explicitSupportH = cfg.armSupportHeight ?? null;

  // Canonical rise -> handstand (optional turn) -> lower profile
  const profiles = count <= 5
    ? [
        { role: 'entry', pitch: -54, roll: 6, twistFrac: 0, straddle: isFlair ? 62 : 0, flex: isFlair ? 68 : 4, oneHand: 'L' },
        { role: 'setup', pitch: -124, roll: 0, twistFrac: 0.2, straddle: isFlair ? 48 : 0, flex: isFlair ? 26 : 0, oneHand: null },
        { role: 'core', pitch: -180, roll: 0, twistFrac: 0.55, straddle: isFlair ? 22 : 0, flex: 0, oneHand: null },
        { role: 'setup', pitch: -122, roll: 0, twistFrac: 0.9, straddle: isFlair ? 52 : 0, flex: isFlair ? 30 : 0, oneHand: null },
        { role: 'exit', pitch: -52, roll: 8, twistFrac: 1.0, straddle: isFlair ? 64 : 0, flex: isFlair ? 62 : 4, oneHand: 'R' },
      ]
    : [
        { role: 'entry', pitch: -54, roll: 6, twistFrac: 0, straddle: isFlair ? 64 : 0, flex: isFlair ? 66 : 4, oneHand: 'L' },
        { role: 'setup', pitch: -126, roll: 0, twistFrac: 0.15, straddle: isFlair ? 50 : 0, flex: isFlair ? 28 : 0, oneHand: null },
        { role: 'core', pitch: -180, roll: 0, twistFrac: 0.40, straddle: isFlair ? 26 : 0, flex: 0, oneHand: null },
        { role: 'core', pitch: -180, roll: 0, twistFrac: 0.78, straddle: isFlair ? 18 : 0, flex: 0, oneHand: null },
        { role: 'setup', pitch: -122, roll: 0, twistFrac: 1.0, straddle: isFlair ? 52 : 0, flex: isFlair ? 30 : 0, oneHand: null },
        { role: 'exit', pitch: -50, roll: 8, twistFrac: 1.0, straddle: isFlair ? 64 : 0, flex: isFlair ? 60 : 4, oneHand: 'R' },
      ];

  const phases = [];
  let lastState = null;

  for (let i = 0; i < count; i += 1) {
    const st = stations[i];
    const pomL = resolveTarget3D('pommelL', anchors, st);
    const pomR = resolveTarget3D('pommelR', anchors, st);
    const pomMid = resolveTarget3D('pommelMid', anchors, st);
    const pr = profiles[Math.min(i, profiles.length - 1)];
    const twistVal = startTwist + turnDeg * pr.twistFrac;
    const isInverted = Math.abs(pr.pitch) >= 150;
    const baseX = pr.oneHand === 'L'
      ? lerp(pomMid[0], pomL[0], 0.55)
      : (pr.oneHand === 'R' ? lerp(pomMid[0], pomR[0], 0.55) : pomMid[0]);
    const thoraxBase = [baseX, pomMid[1], pomMid[2]];
    const thoraxTarget = [baseX, pomMid[1] + (explicitSupportH ?? 0.55), 0];
    let pos = pelvisForThorax(thoraxTarget, pr.pitch, spineLen);

    // Automatically match shoulders to pommelL (-X) / pommelR (+X) so arms NEVER cross in upright OR inverted HS!
    const probe = solveSkeleton({
      pos, pitch: pr.pitch, roll: pr.roll, twist: twistVal,
      lSh: [isInverted ? 174 : 0, 12, 0], rSh: [isInverted ? 174 : 0, 12, 0],
      lHip: [0, 0, 0], rHip: [0, 0, 0],
    }, { discipline, styleConfig, anchors });
    const lIsLeft = probe.lArm.shoulder[0] <= probe.rArm.shoulder[0];
    const handAtL = lIsLeft ? 'lHand' : 'rHand';
    const handAtR = lIsLeft ? 'rHand' : 'lHand';

    const pins = {};
    let freeHandSide = null;
    let freeTargetPom = null;
    let freeSideSign = 1;
    if (pr.oneHand === 'L') {
      pins[handAtL] = { anchor: 'pommelL' };
      freeHandSide = handAtR;
      freeTargetPom = pomR;
      freeSideSign = 1;
    } else if (pr.oneHand === 'R') {
      pins[handAtR] = { anchor: 'pommelR' };
      freeHandSide = handAtL;
      freeTargetPom = pomL;
      freeSideSign = -1;
    } else {
      pins[handAtL] = { anchor: 'pommelL' };
      pins[handAtR] = { anchor: 'pommelR' };
    }

    const phase = {
      id: `${cfg.id ?? `ph_hs${segmentIndex}`}_${i}`,
      role: pr.role,
      station: st,
      allowOverlap: true,
      pos,
      pitch: Number(pr.pitch.toFixed(2)),
      roll: pr.roll,
      twist: Number(twistVal.toFixed(2)),
      arch: isInverted ? 2 : -4,
      headTilt: isInverted ? 20 : 8,
      lSh: [isInverted ? 174 : 18, 12, 0],
      rSh: [isInverted ? 174 : 18, 12, 0],
      lElb: 0,
      rElb: 0,
      lHip: [pr.flex, pr.straddle, pr.straddle > 10 ? 14 : 0],
      rHip: [pr.flex, pr.straddle, pr.straddle > 10 ? 14 : 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: pr.straddle <= 4,
      pins,
      _kinematic: {
        segmentType: 'PhHandstandSegment',
        segmentIndex,
        form,
        somersaultDir: 'ORBIT',
        activeTwistDeg: turnDeg,
        freeHandSide,
        pommelY: pomMid[1],
      },
    };
    if (explicitSupportH == null) {
      phase.pos = solveStraightArmPelvis(phase, {
        discipline,
        styleConfig,
        anchors,
        dir: [0, 1, 0],
        basePoint: thoraxBase,
        targetElbowDeg: 4,
        balanceTwoHands: !freeHandSide,
      });
      pos = phase.pos;
    }
    if (freeHandSide) {
      const testSkel = solveSkeleton(phase, { discipline, styleConfig, anchors });
      const arm = freeHandSide === 'lHand' ? testSkel.lArm : testSkel.rArm;
      const fullReach = testSkel.props.upperArm + testSkel.props.forearm + testSkel.props.gripOffset;
      const maxReach = fullReach * 0.995;
      const minStraightReach = fullReach * 0.993;
      let desiredHand = [
        freeTargetPom[0] - freeSideSign * 0.04,
        freeTargetPom[1] + 0.14,
        freeTargetPom[2] + 0.05,
      ];
      const d = dist3(arm.shoulder, desiredHand);
      if (d > maxReach) {
        const sc = maxReach / d;
        desiredHand = [
          arm.shoulder[0] + (desiredHand[0] - arm.shoulder[0]) * sc,
          Math.min(freeTargetPom[1] + 0.20, arm.shoulder[1] + (desiredHand[1] - arm.shoulder[1]) * sc),
          arm.shoulder[2] + (desiredHand[2] - arm.shoulder[2]) * sc,
        ];
      } else if (d < minStraightReach) {
        const dy = desiredHand[1] - arm.shoulder[1];
        const clampedY = Math.abs(dy) >= minStraightReach * 0.95 ? arm.shoulder[1] - minStraightReach * 0.92 : desiredHand[1];
        const rem = Math.sqrt(Math.max(0.01, minStraightReach * minStraightReach - (clampedY - arm.shoulder[1]) ** 2));
        desiredHand = [
          arm.shoulder[0] + freeSideSign * rem * 0.925,
          clampedY,
          arm.shoulder[2] + rem * 0.38,
        ];
      }
      const d2 = dist3(arm.shoulder, desiredHand);
      if (d2 > maxReach) {
        const dy = desiredHand[1] - arm.shoulder[1];
        const rem = Math.sqrt(Math.max(0.01, maxReach * maxReach - dy * dy));
        desiredHand[0] = arm.shoulder[0] + freeSideSign * rem * 0.968;
        desiredHand[2] = arm.shoulder[2] - rem * 0.25;
      }
      phase.pins[freeHandSide] = {
        pos: desiredHand.map((n) => Number(n.toFixed(3))),
        pole: [freeSideSign * 0.35, 0.20, -0.85],
        style: 'hover',
        isFreeHand: true,
      };
    }
    phases.push(phase);
    lastState = { pos, vel: [0, 0, 0], pitch: pr.pitch, roll: pr.roll, twist: twistVal, station: st };
  }

  return { phases, state: lastState };
}

/**
 * Segment 9: RingTransitionSegment (NEW in v3)
 * Models Still Rings dynamic transitions (hang -> Azarian backward roll / Honma forward roll / uprise
 * -> supine or prone strength hold) at constant ringY with verified chest polarity & clean strap clearances!
 */
export function buildRingTransitionSegment(cfg, _prevState, context) {
  const { anchors = {}, segmentIndex = 0, discipline = 'MAG', styleConfig = null } = context;
  const spineLen = String(discipline).toLowerCase() === 'wag' ? 0.42 : 0.45;
  const stations = Array.isArray(cfg.stations) ? cfg.stations : [0, 1, 2, 3, 4];
  const rollDir = String(cfg.rollDir ?? 'backward').toLowerCase(); // 'backward' (Azarian) | 'forward' (Honma/uprise)
  const targetHold = String(cfg.targetHold ?? 'inverted_swallow').toLowerCase();
  const wantSupine = cfg.facing
    ? String(cfg.facing).toLowerCase() === 'supine'
    : /inverted_swallow|victorian|front_lever/.test(targetHold);
  const twist = cfg.twist ?? 0;

  // Build progressive trajectory across stations keeping constant ringY and guaranteed target facing!
  const count = Math.max(3, stations.length);
  const keyframes = rollDir === 'forward'
    ? [
        { role: 'entry', pitch: 0, thoraxOff: [0, -0.52, 0], lSh: [176, 8, 0], rSh: [176, 8, 0], hip: [4, 0, 0], arch: -4 },
        { role: 'setup', pitch: 44, thoraxOff: [-0.22, -0.40, 0], lSh: [132, 16, 0], rSh: [132, 16, 0], hip: [16, 0, 0], arch: -10 },
        { role: 'setup', pitch: 128, thoraxOff: [-0.32, -0.22, 0], lSh: [42, 22, 0], rSh: [42, 22, 0], hip: [26, 0, 0], arch: -12 },
        { role: 'core', pitch: 102, thoraxOff: [0.36, 0.04, 0], lSh: [-18, 28, 0], rSh: [-18, 28, 0], hip: [4, 0, 0], arch: 2 },
        { role: 'exit', pitch: 90, thoraxOff: [0.45, 0.05, 0], lSh: [-24, 34, 0], rSh: [-24, 34, 0], hip: [-2, 0, 0], arch: 4, facing: wantSupine ? 'supine' : 'prone' },
      ]
    : [
        // Azarian backward roll -> supine inverted swallow (head LEFT -X, chest UP +Y, twist=0!)
        { role: 'entry', pitch: 0, thoraxOff: [0, -0.52, 0], lSh: [176, 8, 0], rSh: [176, 8, 0], hip: [4, 0, 0], arch: -4 },
        { role: 'setup', pitch: -36, thoraxOff: [0.18, -0.44, 0], lSh: [136, 16, 0], rSh: [136, 16, 0], hip: [18, 0, 0], arch: -10 },
        { role: 'setup', pitch: -136, thoraxOff: [0.24, -0.28, 0], lSh: [54, 24, 0], rSh: [54, 24, 0], hip: [20, 0, 0], arch: -8 },
        { role: 'core', pitch: -112, thoraxOff: [-0.36, 0.02, 0], lSh: [-12, 30, 0], rSh: [-12, 30, 0], hip: [4, 0, 0], arch: -4 },
        { role: 'exit', pitch: -90, thoraxOff: [-0.45, 0.06, 0], lSh: [-26, 36, 0], rSh: [-26, 36, 0], hip: [2, 0, 0], arch: -4, facing: wantSupine ? 'supine' : 'prone' },
      ];

  const phases = [];
  let lastState = null;

  for (let i = 0; i < count; i += 1) {
    const st = stations[i];
    const rMid = resolveTarget3D('ringsMid', anchors, st);
    const rL = resolveTarget3D('ringL', anchors, st);
    const rR = resolveTarget3D('ringR', anchors, st);
    const kfIdx = Math.min(keyframes.length - 1, Math.round((i / Math.max(1, count - 1)) * (keyframes.length - 1)));
    const kf = keyframes[kfIdx];

    // Derive exact straight-arm pelvis along keyframe direction from ringsMid (elbows stay <= 10°)
    const pushDir = norm3(kf.thoraxOff, [0, -1, 0]);
    const approxThorax = add3(rMid, kf.thoraxOff);
    let pos = pelvisForThorax(approxThorax, kf.pitch, spineLen);

    const probe = solveSkeleton({
      pos, pitch: kf.pitch, roll: 0, twist,
      lSh: kf.lSh, rSh: kf.rSh, lHip: kf.hip, rHip: kf.hip,
    }, { discipline, styleConfig, anchors });
    const lIsFar = probe.lArm.shoulder[2] <= probe.rArm.shoulder[2];

    const phase = {
      id: `${cfg.id ?? `ring_trans${segmentIndex}`}_${i}`,
      role: kf.role,
      station: st,
      allowOverlap: true,
      pos,
      pitch: kf.pitch,
      roll: 0,
      twist,
      arch: kf.arch,
      headTilt: kf.role === 'exit' ? (wantSupine ? -10 : 16) : 4,
      lSh: kf.lSh,
      rSh: kf.rSh,
      lElb: 0,
      rElb: 0,
      lHip: kf.hip,
      rHip: kf.hip,
      lKnee: 0,
      rKnee: 0,
      legsTogether: true,
      ...(kf.facing ? { facing: kf.facing } : {}),
      pins: {
        lHand: { anchor: lIsFar ? 'ringL' : 'ringR' },
        rHand: { anchor: lIsFar ? 'ringR' : 'ringL' },
      },
      _kinematic: {
        segmentType: 'RingTransitionSegment',
        segmentIndex,
        rollDir,
        targetHold,
        somersaultDir: 'TRANSITION',
        activeTwistDeg: 0,
      },
    };
    phase.pos = solveStraightArmPelvis(phase, {
      discipline,
      styleConfig,
      anchors,
      dir: pushDir,
      basePoint: rMid,
      targetElbowDeg: 4,
    });
    pos = phase.pos;
    phases.push(phase);
    lastState = { pos, vel: [0, 0, 0], pitch: kf.pitch, roll: 0, twist, station: st };
  }

  return { phases, state: lastState };
}

/**
 * Segment 10: PhRotationSegment (NEW in v3.4)
 * Composes verified Pommel Horse poses from `library/poses.json` into full rotational
 * position-change sequences:
 *   style: "dsa" | "dsb" | "reverse_stockli" | "kehr" | "sohn" | "bezugo" | "czechkehre"
 *   form: "circle" | "flair"
 *   turnDeg: 180 | 270 | 360
 *   fromGrip, pivotAnchor, toGrip, stations
 * Manages unwrapped continuous `twist`, hand release/re-grasp via `phGrip`, and matching turn arrows.
 */
const PH_ROTATION_RECIPES = {
  dsa: {
    defaultTurnDeg: 180,
    defaultFromGrip: 'pommels',
    defaultPivot: 'pommel-r',
    defaultToGrip: 'pommels',
    twistDir: -1, // inward/forward turn (90 -> 0 -> -90) matching PH-II.38
    circleSteps: [
      { pose: 'ph_side_front', grip: 'from', role: 'entry', twistFrac: 0 },
      { pose: 'ph_rot_inward_45', grip: 'pivot', role: 'setup', twistFrac: 0.25 },
      { pose: 'ph_rot_inward_90', grip: 'pivot', role: 'core', twistFrac: 0.5 },
      { pose: 'ph_rot_inward_180', grip: 'pivot', role: 'core', twistFrac: 0.8 },
      { pose: 'ph_side_front_back', grip: 'to', role: 'exit', twistFrac: 1.0 },
    ],
    flairSteps: [
      { pose: 'ph_flair_front', grip: 'from', role: 'entry', twistFrac: 0 },
      { pose: 'ph_flair_rot_inward_90', grip: 'pivot', role: 'setup', twistFrac: 0.4 },
      { pose: 'ph_flair_rot_inward_135', grip: 'pivot', role: 'core', twistFrac: 0.75 },
      { pose: 'ph_flair_front_back', grip: 'to', role: 'exit', twistFrac: 1.0 },
    ],
  },
  dsb: {
    defaultTurnDeg: 180,
    defaultFromGrip: 'pommels',
    defaultPivot: 'pommel-r',
    defaultToGrip: 'pommels',
    twistDir: -1, // matching PH-II.44
    circleSteps: [
      { pose: 'ph_side_front', grip: 'from', role: 'entry', twistFrac: 0 },
      { pose: 'ph_rot_inward_45', grip: 'pivot', role: 'setup', twistFrac: 0.25 },
      { pose: 'ph_rot_inward_90', grip: 'pivot', role: 'core', twistFrac: 0.55 },
      { pose: 'ph_rot_inward_180', grip: 'pivot', role: 'core', twistFrac: 0.85 },
      { pose: 'ph_side_front_back', grip: 'to', role: 'exit', twistFrac: 1.0 },
    ],
    flairSteps: [
      { pose: 'ph_flair_front', grip: 'from', role: 'entry', twistFrac: 0 },
      { pose: 'ph_flair_rot_inward_90', grip: 'pivot', role: 'setup', twistFrac: 0.4 },
      { pose: 'ph_flair_rot_inward_135', grip: 'pivot', role: 'core', twistFrac: 0.75 },
      { pose: 'ph_flair_front_back', grip: 'to', role: 'exit', twistFrac: 1.0 },
    ],
  },
  reverse_stockli: {
    defaultTurnDeg: 180,
    defaultFromGrip: 'pommels',
    defaultPivot: 'pommel-l',
    defaultToGrip: 'pommels',
    twistDir: 1, // blind/outward turn (-90 -> 0 -> +90) matching PH-II.68
    circleSteps: [
      { pose: 'ph_side_front_back', grip: 'from', role: 'entry', twistFrac: 0 },
      { pose: 'ph_rot_outward_45', grip: 'pivot', role: 'setup', twistFrac: 0.25 },
      { pose: 'ph_rot_outward_90', grip: 'pivot', role: 'core', twistFrac: 0.55 },
      { pose: 'ph_rot_outward_135', grip: 'pivot', role: 'core', twistFrac: 0.8 },
      { pose: 'ph_side_front', grip: 'to', role: 'exit', twistFrac: 1.0 },
    ],
    flairSteps: [
      { pose: 'ph_flair_front_back', grip: 'from', role: 'entry', twistFrac: 0 },
      { pose: 'ph_flair_rot_outward_90', grip: 'pivot', role: 'setup', twistFrac: 0.4 },
      { pose: 'ph_flair_rot_outward_135', grip: 'pivot', role: 'core', twistFrac: 0.75 },
      { pose: 'ph_flair_front', grip: 'to', role: 'exit', twistFrac: 1.0 },
    ],
  },
  kehr: {
    defaultTurnDeg: 180,
    defaultFromGrip: 'pommels',
    defaultPivot: 'pommel-l',
    defaultToGrip: 'pommels',
    twistDir: -1, // double rear inward pivot (90 -> 0 -> -90) matching PH-II.55
    circleSteps: [
      { pose: 'ph_side_front', grip: 'from', role: 'entry', twistFrac: 0 },
      { pose: 'ph_rot_inward_45', grip: 'pivot', role: 'setup', twistFrac: 0.28 },
      { pose: 'ph_rot_inward_90', grip: 'pivot', role: 'core', twistFrac: 0.55 },
      { pose: 'ph_rot_inward_180', grip: 'pivot', role: 'core', twistFrac: 0.85 },
      { pose: 'ph_side_front_back', grip: 'to', role: 'exit', twistFrac: 1.0 },
    ],
    flairSteps: [
      { pose: 'ph_flair_front', grip: 'from', role: 'entry', twistFrac: 0 },
      { pose: 'ph_flair_rot_inward_90', grip: 'pivot', role: 'setup', twistFrac: 0.4 },
      { pose: 'ph_flair_rot_inward_135', grip: 'pivot', role: 'core', twistFrac: 0.75 },
      { pose: 'ph_flair_front_back', grip: 'to', role: 'exit', twistFrac: 1.0 },
    ],
  },
  sohn: {
    defaultTurnDeg: 270,
    defaultFromGrip: 'cross-pommel-l',
    defaultPivot: 'pommel-l',
    defaultToGrip: 'pommels',
    twistDir: -1, // 270° cross -> side on 1 pommel (0 -> -90 -> -180 -> -270) matching PH-II.56
    circleSteps: [
      { pose: 'ph_cross_front', grip: 'from', role: 'entry', twistFrac: 0 },
      { pose: 'ph_rot_inward_135', grip: 'pivot', role: 'setup', twistFrac: 0.33 },
      { pose: 'ph_rot_inward_270', grip: 'pivot', role: 'core', twistFrac: 0.66 },
      { pose: 'ph_side_flank_r', grip: 'pivot', role: 'core', twistFrac: 0.88 },
      { pose: 'ph_side_front', grip: 'to', role: 'exit', twistFrac: 1.0 },
    ],
    flairSteps: [
      { pose: 'ph_cross_flair_front', grip: 'from', role: 'entry', twistFrac: 0 },
      { pose: 'ph_flair_rot_inward_90', grip: 'pivot', role: 'setup', twistFrac: 0.33 },
      { pose: 'ph_flair_rot_inward_135', grip: 'pivot', role: 'core', twistFrac: 0.66 },
      { pose: 'ph_flair_front', grip: 'to', role: 'exit', twistFrac: 1.0 },
    ],
  },
  bezugo: {
    defaultTurnDeg: 270,
    defaultFromGrip: 'pommels',
    defaultPivot: 'pommel-l',
    defaultToGrip: 'cross-pommel-l',
    twistDir: 1, // blind 270° side -> cross on 1 pommel (-90 -> 0 -> +90 -> +180) matching PH-II.69
    circleSteps: [
      { pose: 'ph_side_front_back', grip: 'from', role: 'entry', twistFrac: 0 },
      { pose: 'ph_rot_outward_90', grip: 'pivot', role: 'setup', twistFrac: 0.33 },
      { pose: 'ph_rot_outward_180', grip: 'pivot', role: 'core', twistFrac: 0.66 },
      { pose: 'ph_rot_outward_270', grip: 'pivot', role: 'core', twistFrac: 0.88 },
      { pose: 'ph_cross_front_l', grip: 'to', role: 'exit', twistFrac: 1.0 },
    ],
    flairSteps: [
      { pose: 'ph_flair_front_back', grip: 'from', role: 'entry', twistFrac: 0 },
      { pose: 'ph_flair_rot_outward_90', grip: 'pivot', role: 'setup', twistFrac: 0.33 },
      { pose: 'ph_flair_rot_outward_135', grip: 'pivot', role: 'core', twistFrac: 0.66 },
      { pose: 'ph_cross_flair_front', grip: 'to', role: 'exit', twistFrac: 1.0 },
    ],
  },
  czechkehre: {
    defaultTurnDeg: 360,
    defaultFromGrip: 'pommels',
    defaultPivot: 'pommel-l',
    defaultToGrip: 'pommels',
    twistDir: 1, // full 360° Czechkehre (-90 -> 0 -> +90 -> +180 -> +270) matching PH-II.74
    circleSteps: [
      { pose: 'ph_side_front_back', grip: 'from', role: 'entry', twistFrac: 0 },
      { pose: 'ph_rot_outward_90', grip: 'pivot', role: 'setup', twistFrac: 0.25 },
      { pose: 'ph_rot_outward_180', grip: 'pivot', role: 'core', twistFrac: 0.50 },
      { pose: 'ph_rot_outward_270', grip: 'pivot', role: 'core', twistFrac: 0.75 },
      { pose: 'ph_side_front_back', grip: 'to', role: 'exit', twistFrac: 1.0 },
    ],
    flairSteps: [
      { pose: 'ph_flair_front_back', grip: 'from', role: 'entry', twistFrac: 0 },
      { pose: 'ph_flair_rot_outward_90', grip: 'pivot', role: 'setup', twistFrac: 0.33 },
      { pose: 'ph_flair_rot_outward_135', grip: 'pivot', role: 'core', twistFrac: 0.66 },
      { pose: 'ph_flair_front_back', grip: 'to', role: 'exit', twistFrac: 1.0 },
    ],
  },
};

function phTurnsLabel(deg) {
  const a = Math.abs(Math.round(deg));
  if (a >= 350 && a <= 370) return '1/1';
  if (a >= 255 && a <= 285) return '¾';
  if (a >= 165 && a <= 195) return '½';
  if (a >= 75 && a <= 105) return '¼';
  return `${a}°`;
}

export function buildPhRotationSegment(cfg, prevState, context) {
  const { anchors = {}, segmentIndex = 0, discipline = 'MAG', styleConfig = null, poses = {} } = context;
  const styleKey = String(cfg.style ?? 'dsa').toLowerCase();
  const recipe = PH_ROTATION_RECIPES[styleKey];
  if (!recipe) {
    throw new Error(`PhRotationSegment: unknown style "${cfg.style}" (use dsa|dsb|reverse_stockli|kehr|sohn|bezugo|czechkehre)`);
  }
  const form = cfg.form === 'flair' ? 'flair' : 'circle';
  const rawSteps = form === 'flair' ? recipe.flairSteps : recipe.circleSteps;
  const turnDeg = cfg.turnDeg ?? recipe.defaultTurnDeg;
  const twistDir = cfg.twistDir ?? recipe.twistDir;
  const signedTurnDeg = Math.abs(turnDeg) * (twistDir >= 0 ? 1 : -1);

  const fromGrip = cfg.fromGrip ?? recipe.defaultFromGrip;
  const pivotGrip = cfg.pivotAnchor ?? cfg.pivotGrip ?? recipe.defaultPivot;
  const toGrip = cfg.toGrip ?? recipe.defaultToGrip;
  const stations = Array.isArray(cfg.stations)
    ? cfg.stations
    : rawSteps.map((_, i) => i);

  // Pick step subset matching station count when fewer stations are passed
  const steps = stations.length < rawSteps.length
    ? stations.map((_, i) => rawSteps[Math.round((i / Math.max(1, stations.length - 1)) * (rawSteps.length - 1))])
    : rawSteps;

  const firstPose = poses[steps[0].pose] ?? {};
  const startTwist = cfg.startTwist ?? firstPose.twist ?? 90;

  const phases = [];
  let curState = prevState;

  steps.forEach((step, idx) => {
    const st = stations[Math.min(idx, stations.length - 1)];
    const grip = step.grip === 'from' ? fromGrip : (step.grip === 'to' ? toGrip : pivotGrip);
    const unwrappedTwist = startTwist + signedTurnDeg * step.twistFrac;
    const poseData = poses[step.pose];
    if (!poseData) {
      throw new Error(`PhRotationSegment "${styleKey}": missing pose "${step.pose}" in library/poses.json`);
    }
    const emphasis = Array.isArray(cfg.emphasis)
      ? cfg.emphasis[idx]
      : (idx === 0 ? 'entry' : (idx === steps.length - 1 ? 'exit' : (step.role === 'core' ? 'core' : 'setup')));

    const staticCfg = {
      type: 'StaticPhaseSegment',
      id: `${cfg.id ?? `${styleKey}_${form}`}_${idx}`,
      role: step.role,
      emphasis,
      station: st,
      pose: step.pose,
      twist: Number(unwrappedTwist.toFixed(2)),
      phGrip: grip,
      activeTwistDeg: signedTurnDeg,
      ...(cfg.phSupportHand && step.grip === 'pivot' ? { phSupportHand: cfg.phSupportHand } : {}),
    };

    const res = buildStaticPhaseSegment(staticCfg, curState, {
      anchors,
      segmentIndex,
      discipline,
      styleConfig,
      poses,
    });
    const ph = res.phases[0];
    ph._kinematic = {
      ...ph._kinematic,
      segmentType: 'PhRotationSegment',
      style: styleKey,
      form,
      somersaultDir: 'ORBIT',
      activeTwistDeg: signedTurnDeg,
    };
    phases.push(ph);
    curState = res.state;
  });

  const arrows = [];
  if (cfg.emitArrows !== false) {
    const midIdx = Math.floor(phases.length / 2);
    arrows.push({
      id: `${cfg.id ?? styleKey}_twist`,
      type: 'twistArrow',
      phase: midIdx,
      turns: phTurnsLabel(turnDeg),
      dir: twistDir >= 0 ? 1 : -1,
      radius: 0.26,
      labelOffset: 'auto',
    });
  }

  return { phases, arrows, state: curState };
}

/**
 * Evaluate a sequential array of kinematic segments into continuous phases,
 * passing continuous physical state from each segment to the next.
 */
export function evaluateSegments(segments = [], context = {}) {
  const allPhases = [];
  const allArrows = [];
  let state = context.initialState ?? null;

  segments.forEach((seg, segmentIndex) => {
    const segCtx = { ...context, segmentIndex };
    const phaseBaseIdx = allPhases.length;
    let res;
    switch (seg.type) {
      case 'BarSwingSegment':
      case 'barSwing':
        res = buildBarSwingSegment(seg, state, segCtx);
        break;
      case 'ParabolicFlightSegment':
      case 'parabolicFlight':
        res = buildParabolicFlightSegment(seg, state, segCtx);
        break;
      case 'VaultEntrySegment':
      case 'vaultEntry':
        res = buildVaultEntrySegment(seg, state, segCtx);
        break;
      case 'PhOrbitSegment':
      case 'phOrbit':
        res = buildPhOrbitSegment(seg, state, segCtx);
        break;
      case 'PhRotationSegment':
      case 'phRotation':
        res = buildPhRotationSegment(seg, state, segCtx);
        break;
      case 'PbSwingSegment':
      case 'pbSwing':
        res = buildPbSwingSegment(seg, state, segCtx);
        break;
      case 'PirouetteSegment':
      case 'pirouette':
        res = buildPirouetteSegment(seg, state, segCtx);
        break;
      case 'PhHandstandSegment':
      case 'phHandstand':
        res = buildPhHandstandSegment(seg, state, segCtx);
        break;
      case 'RingTransitionSegment':
      case 'ringTransition':
        res = buildRingTransitionSegment(seg, state, segCtx);
        break;
      case 'StaticPhaseSegment':
      case 'static':
        res = buildStaticPhaseSegment(seg, state, segCtx);
        break;
      default:
        throw new Error(`Unknown kinematic segment type "${seg.type}"`);
    }
    allPhases.push(...res.phases);
    if (Array.isArray(res.arrows) && res.arrows.length > 0) {
      for (const a of res.arrows) {
        const copy = deepClone(a);
        if (typeof copy.phase === 'number' && copy.phase >= 0) {
          copy.phase += phaseBaseIdx;
        }
        allArrows.push(copy);
      }
    }
    state = res.state;
  });

  return { phases: allPhases, arrows: allArrows, finalState: state };
}

/**
 * MultiRowComposer:
 * Stacks multiple independently rendered variation rows (e.g. Top Row = PH Circle, Bottom Row = PH Flair)
 * cleanly inside ONE unified tight-framed SVG with aligned horizontal centering and zero row collisions.
 */
export function composeRenderedRows(
  rowResults,
  { rowGapPx = 10, paddingPx = 14, minViewHeight = 160, align = 'center', sidePadPx = 0 } = {},
) {
  const positioned = [];
  let cursorY = 0;

  // Center-align independent multi-variation stacks, or left-align wrapped continuation rows
  for (let r = 0; r < rowResults.length; r += 1) {
    const row = rowResults[r];
    const b = row.bounds;
    const w = b.maxX - b.minX;
    const h = b.maxY - b.minY;
    const dx = align === 'left' ? -b.minX : -(b.minX + b.maxX) * 0.5;
    const dy = cursorY - b.minY;

    positioned.push({
      rowIndex: r,
      rowId: row.rowId ?? `row${r}`,
      dx: Number(dx.toFixed(1)),
      dy: Number(dy.toFixed(1)),
      width: w,
      height: h,
      bounds: {
        minX: b.minX + dx,
        minY: b.minY + dy,
        maxX: b.maxX + dx,
        maxY: b.maxY + dy,
      },
      row,
    });
    cursorY += h + rowGapPx;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of positioned) {
    if (p.bounds.minX < minX) minX = p.bounds.minX;
    if (p.bounds.minY < minY) minY = p.bounds.minY;
    if (p.bounds.maxX > maxX) maxX = p.bounds.maxX;
    if (p.bounds.maxY > maxY) maxY = p.bounds.maxY;
  }
  if (!Number.isFinite(minX)) {
    minX = -100; minY = -100; maxX = 100; maxY = 100;
  }

  const vbX = Math.floor(minX - paddingPx - sidePadPx);
  const vbY = Math.floor(minY - paddingPx);
  const vbW = Math.ceil(maxX - minX + (paddingPx + sidePadPx) * 2);
  const rawH = Math.ceil(maxY - minY + paddingPx * 2);
  const vbH = Math.max(minViewHeight, rawH);
  const extraY = vbH > rawH ? Math.floor((vbH - rawH) / 2) : 0;

  return {
    positioned,
    viewBox: { x: vbX, y: vbY - extraY, width: vbW, height: vbH },
  };
}
