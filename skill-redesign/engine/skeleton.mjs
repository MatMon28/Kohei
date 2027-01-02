/**
 * Kohei Skill Graphics Redesign — Biomechanical 3D Rig & 2-Bone Analytical IK
 * Pure ESM (works identically in Node CLI and browser gallery).
 *
 * World coordinate system (right-handed, ~meters where standing height ~1.60):
 *   +X = right along movement direction
 *   +Y = up (floorY = 0)
 *   +Z = toward camera (near side); -Z = away from camera (far side)
 *
 * Neutral pose (all angles 0):
 *   Standing upright, facing +X (right profile), arms straight down, legs straight down.
 *   Right side of body = local +Z (near camera); Left side = local -Z (far from camera).
 *
 * Root orientation order: R_pitch(pitch) * R_roll(roll) * R_twist(twist)
 *   pitch: clockwise sagittal tilt in degrees (0=upright, +90=face-down head right, -90=face-up head left, 180=inverted)
 *   roll:  tilt of spine toward +Z (positive) or -Z (negative)
 *   twist: longitudinal spin around own spine (0=face +X, 90=face viewer +Z, 180=face -X, -90/270=back to viewer -Z)
 */

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function v3(x = 0, y = 0, z = 0) {
  return [x, y, z];
}

export function add3(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function sub3(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function scale3(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function len3(a) {
  return Math.hypot(a[0], a[1], a[2]);
}

export function dist3(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function norm3(a, fallback = [0, 1, 0]) {
  const l = len3(a);
  return l > 1e-8 ? [a[0] / l, a[1] / l, a[2] / l] : fallback.slice();
}

/** 3x3 column-major basis stored as { x: vec3, y: vec3, z: vec3 } (local +X forward, +Y up, +Z right). */
export function identityBasis() {
  return { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
}

export function basisTransform(basis, localVec) {
  return [
    basis.x[0] * localVec[0] + basis.y[0] * localVec[1] + basis.z[0] * localVec[2],
    basis.x[1] * localVec[0] + basis.y[1] * localVec[1] + basis.z[1] * localVec[2],
    basis.x[2] * localVec[0] + basis.y[2] * localVec[1] + basis.z[2] * localVec[2],
  ];
}

export function basisMul(A, B) {
  return {
    x: basisTransform(A, B.x),
    y: basisTransform(A, B.y),
    z: basisTransform(A, B.z),
  };
}

/** Clockwise rotation in XY plane (around -Z): +90 maps +Y -> +X and +X -> -Y. */
export function rotPitch(deg) {
  const r = deg * DEG;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return {
    x: [c, -s, 0],
    y: [s, c, 0],
    z: [0, 0, 1],
  };
}

/** Rotation around local +X: +roll tilts +Y toward +Z. */
export function rotRoll(deg) {
  const r = deg * DEG;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return {
    x: [1, 0, 0],
    y: [0, c, s],
    z: [0, -s, c],
  };
}

/**
 * Longitudinal twist around local +Y (spine):
 *   0   -> forward = +X, right = +Z
 *   90  -> forward = +Z (facing viewer), right = -X
 *   180 -> forward = -X, right = -Z
 */
export function rotTwist(deg) {
  const r = deg * DEG;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return {
    x: [c, 0, s],
    y: [0, 1, 0],
    z: [-s, 0, c],
  };
}

/** Rodrigues rotation of vector v around unit axis k by angle deg. */
export function rotateAroundAxis(v, axis, deg) {
  const k = norm3(axis);
  const r = deg * DEG;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const kxv = cross3(k, v);
  const kdv = dot3(k, v);
  return [
    v[0] * c + kxv[0] * s + k[0] * kdv * (1 - c),
    v[1] * c + kxv[1] * s + k[1] * kdv * (1 - c),
    v[2] * c + kxv[2] * s + k[2] * kdv * (1 - c),
  ];
}

/**
 * Orthographic 3D camera projection (parallel projection preserves consistent scale
 * and dead-straight horizontal bars/beams across multi-phase CoP strips).
 *
 * camera: { yaw = 0, pitch = 0, scale = 90 }
 *   yaw > 0: camera orbited toward +X (right), so +Z shifts slightly left and -Z right.
 *   pitch > 0: camera elevated above, looking slightly down, so +Z projects slightly lower in screen Y.
 * Returns { x, y, z } where x, y are SVG pixel coordinates (Y down) and z is camera depth (+Z closer).
 */
export function projectPoint(p3, camera = {}) {
  const yaw = (camera.yaw ?? 0) * DEG;
  const pitch = (camera.pitch ?? 0) * DEG;
  const scale = camera.scale ?? 90;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);

  const x1 = p3[0] * cy - p3[2] * sy;
  const z1 = p3[0] * sy + p3[2] * cy;

  const y2 = p3[1] * cp - z1 * sp;
  const z2 = p3[1] * sp + z1 * cp;

  return {
    x: x1 * scale,
    y: -y2 * scale,
    z: z2,
  };
}

/** Project a pure 3D direction vector (no translation, normalized in 3D before projection). */
export function projectDir(dir3, camera = {}) {
  const p = projectPoint(dir3, { yaw: camera.yaw ?? 0, pitch: camera.pitch ?? 0, scale: 1 });
  return p;
}

/** Normalize limb angle spec: number -> [flex, 0, 0], array -> [f, a, r], object -> [flex, abd, rot]. */
export function parseLimbAngles(val) {
  if (val == null) return [0, 0, 0];
  if (typeof val === 'number') return [val, 0, 0];
  if (Array.isArray(val)) return [val[0] ?? 0, val[1] ?? 0, val[2] ?? 0];
  return [val.flex ?? 0, val.abd ?? 0, val.rot ?? 0];
}

/** Anthropometric bone lengths for MAG / WAG (read width ratios from styleConfig). */
export function getProportions(discipline = 'MAG', styleConfig = null) {
  const key = String(discipline).toLowerCase() === 'wag' ? 'wag' : 'mag';
  const cfg = styleConfig?.proportions?.[key] ?? (key === 'wag'
    ? { shoulderHalfWidth: 0.088, hipHalfWidth: 0.072, shortsLengthRatio: 0, legWidthScale: 0.91, armWidthScale: 0.85 }
    : { shoulderHalfWidth: 0.106, hipHalfWidth: 0.068, shortsLengthRatio: 0.42, legWidthScale: 1.0, armWidthScale: 1.0 });

  const isWag = key === 'wag';
  const headScale = cfg.headScale ?? 1.0;
  return {
    discipline: isWag ? 'WAG' : 'MAG',
    pelvisToLumbar: isWag ? 0.195 : 0.21,
    lumbarToThorax: isWag ? 0.225 : 0.24,
    thoraxToNeck: 0.052,
    neckToHead: isWag ? 0.128 : 0.134,
    headRadius: (isWag ? 0.082 : 0.086) * headScale,
    shoulderHalfWidth: cfg.shoulderHalfWidth,
    hipHalfWidth: cfg.hipHalfWidth,
    shortsLengthRatio: cfg.shortsLengthRatio,
    legWidthScale: cfg.legWidthScale,
    armWidthScale: cfg.armWidthScale,
    torsoWidthScale: cfg.torsoWidthScale ?? 1.0,
    minLimbHalfWidthPx: cfg.minLimbHalfWidthPx ?? 0,
    upperArm: isWag ? 0.255 : 0.275,
    forearm: isWag ? 0.24 : 0.26,
    handLength: isWag ? 0.115 : 0.125,
    gripOffset: 0.042,
    handFlatDrop: 0.026,
    thigh: isWag ? 0.39 : 0.405,
    shin: isWag ? 0.38 : 0.395,
    footLength: isWag ? 0.175 : 0.19,
    footFlatDrop: 0.048,
  };
}

/**
 * Compute FK arm bone vectors from thorax basis.
 * side = -1 for left (-Z), +1 for right (+Z).
 * Neutral (0,0,0): hangs straight down (-Y); flex=+90 points +X; flex=+180 points +Y.
 * abd > 0 lifts arm laterally away from midline (side * +Z).
 */
function solveArmFK(shoulderPos, thoraxBasis, side, shSpec, elbDeg, wristSpec, handFlat, props) {
  const [flex, abd, rot] = parseLimbAngles(shSpec);

  // Start with local downward vector (0, -1, 0), flexion forward (+X), abduction outward (side * +Z).
  // Build local upper-arm basis:
  //   1. Flex in sagittal plane: -Y rotated toward +X by flex deg.
  //      Wait: rotPitch(-flex) rotates (0,-1,0) -> (sin(flex), -cos(flex), 0).
  //      Check: flex=0 -> (0,-1,0); flex=90 -> (+1,0,0); flex=180 -> (0,+1,0); flex=-45 -> (-0.707,-0.707,0)!
  //   2. Abduct laterally: rotate around local +X by (-side * abd) so (0,-1,0) moves toward (0, 0, side)!
  //      Check: rotRoll(r) sends (0,-1,0) -> (0, -cos r, -sin r). So r = -side * abd sends (0,-1,0) -> (0, -cos, +side*sin)!
  //   3. Axial rotation around the bone axis (-Y_bone) by (side * rot).
  let localBasis = basisMul(rotPitch(-flex), rotRoll(-side * abd));
  if (Math.abs(rot) > 1e-6) {
    localBasis = basisMul(localBasis, rotTwist(side * rot));
  }
  const upperWorld = basisMul(thoraxBasis, localBasis);
  const upperDir = scale3(upperWorld.y, -1); // points shoulder -> elbow
  const elbowPos = add3(shoulderPos, scale3(upperDir, props.upperArm));

  // Natural elbow flexion bends forearm toward local +X of upperWorld (forward when arm hangs down,
  // inward/toward face when arm is overhead).
  const bendDir = upperWorld.x;
  const foreDir = norm3(add3(
    scale3(upperDir, Math.cos(elbDeg * DEG)),
    scale3(bendDir, Math.sin(elbDeg * DEG)),
  ));
  const wristPos = add3(elbowPos, scale3(foreDir, props.forearm));

  const isFlat = Boolean(handFlat);
  const wristFlex = typeof wristSpec === 'number' ? wristSpec : (wristSpec?.flex ?? 0);
  let handDir;
  let palmNormal = null;
  let gripPos;
  let handTip;

  if (isFlat) {
    // Flex palm cleanly ~75° flat onto the supporting surface along the anatomical
    // dorsal-wrist extension axis (`upperWorld.x`): back/dorsal side in handstands & blocks
    // (-thoraxBasis.x), forward toward head in push-ups/planches (+thoraxBasis.y).
    palmNormal = norm3(scale3(foreDir, -1), [0, 1, 0]);
    const rawExt = sub3(upperWorld.x, scale3(palmNormal, dot3(upperWorld.x, palmNormal)));
    const flatFwd = norm3(rawExt, norm3(sub3(scale3(thoraxBasis.x, -1), scale3(palmNormal, dot3(scale3(thoraxBasis.x, -1), palmNormal))), [1, 0, 0]));
    handDir = flatFwd;
    gripPos = add3(wristPos, scale3(foreDir, props.handFlatDrop));
    handTip = add3(gripPos, scale3(handDir, props.handLength * 0.92));
  } else {
    handDir = Math.abs(wristFlex) > 1e-6
      ? norm3(add3(scale3(foreDir, Math.cos(wristFlex * DEG)), scale3(bendDir, Math.sin(wristFlex * DEG))))
      : foreDir;
    handTip = add3(wristPos, scale3(handDir, props.handLength));
    gripPos = add3(wristPos, scale3(handDir, props.gripOffset));
  }

  // Pole vector hint = direction elbow points when bent (opposite of bendDir = -upperWorld.x)
  const poleHint = scale3(bendDir, -1);

  return {
    shoulder: shoulderPos,
    elbow: elbowPos,
    wrist: wristPos,
    handTip,
    gripPos,
    handDir,
    handFlat: isFlat,
    palmNormal,
    poleHint,
    elbowAngle: elbDeg,
    upperBasis: upperWorld,
  };
}

/**
 * Compute FK leg bone vectors from pelvis basis.
 * side = -1 for left (-Z), +1 for right (+Z).
 * Neutral (0,0,0): hangs straight down (-Y); flex=+90 points +X (L-sit/pike); flex=-30 points -X (split back leg).
 * abd > 0 straddles leg laterally away from midline (side * +Z).
 * kneeDeg > 0 bends shin BACKWARD (-X in neutral stance, natural anatomical knee flexion!).
 */
function solveLegFK(hipPos, pelvisBasis, side, hipSpec, kneeDeg, footFlat, footAngle, legsTogether, props) {
  let [flex, abd, rot] = parseLimbAngles(hipSpec);
  // When legsTogether is enabled (and not actively straddled), actively adduct toward local midline z=0
  // so knees, calves, and ankles press cleanly together across side, 3/4, and front/back views!
  if (legsTogether && abd <= 8) {
    const legLen = props.thigh + props.shin;
    const targetAnkleHalfZ = 0.006;
    const convergeAbd = -Math.asin(clamp((props.hipHalfWidth - targetAnkleHalfZ) / legLen, 0, 0.25)) * RAD;
    abd = convergeAbd;
  }
  // Apply lateral straddle (abduction) then sagittal flexion? Wait:
  // In a piked straddle (like PH flair or straddle Tkatchev), flexing hips forward (+flex) AND straddling (+abd):
  // rotPitch(-flex) * rotRoll(-side * abd):
  //   At flex=90, abd=60: rotRoll moves (0,-1,0) -> (0, -0.5, +side*0.866), then rotPitch(-90) moves it -> (+0.5, 0, +side*0.866)!
  //   Notice the leg points BOTH forward (+0.5) AND wide out to the side (+0.866) — EXACT real straddle/flair geometry!
  let localBasis = basisMul(rotPitch(-flex), rotRoll(-side * abd));
  if (Math.abs(rot) > 1e-6) {
    localBasis = basisMul(localBasis, rotTwist(side * rot));
  }
  const thighWorld = basisMul(pelvisBasis, localBasis);
  const thighDir = scale3(thighWorld.y, -1); // hip -> knee
  const kneePos = add3(hipPos, scale3(thighDir, props.thigh));

  // Natural anatomical knee flexion bends shin toward -thighWorld.x (posteriorly, heel toward glute!).
  const posteriorDir = scale3(thighWorld.x, -1);
  const shinDir = norm3(add3(
    scale3(thighDir, Math.cos(kneeDeg * DEG)),
    scale3(posteriorDir, Math.sin(kneeDeg * DEG)),
  ));
  const anklePos = add3(kneePos, scale3(shinDir, props.shin));

  // Anterior direction of shin (for knee pole & instep/toes direction)
  const shinAnterior = norm3(add3(
    scale3(thighWorld.x, Math.cos(kneeDeg * DEG)),
    scale3(thighDir, Math.sin(kneeDeg * DEG)),
  ));

  // Foot tip direction: flat rests horizontally on ground/beam plane (zero bent-knee/front-view floor dip);
  // pointed continues shinDir (with slight anterior arch).
  let footDir;
  if (footFlat) {
    const horizFwd = [shinAnterior[0], 0, shinAnterior[2]];
    const hLen = len3(horizFwd);
    if (hLen > 0.12) {
      footDir = scale3(horizFwd, 1 / hLen);
    } else {
      const pelFwd = [pelvisBasis.x[0], 0, pelvisBasis.x[2]];
      footDir = len3(pelFwd) > 0.08 ? norm3(pelFwd) : [1, 0, 0];
    }
  } else {
    const extraPoint = (footAngle ?? 0) * DEG;
    footDir = norm3(add3(
      scale3(shinDir, Math.cos(extraPoint + 0.16)),
      scale3(shinAnterior, Math.sin(extraPoint + 0.16)),
    ));
  }
  const toePos = add3(anklePos, scale3(footDir, props.footLength));
  const solePos = footFlat
    ? add3(anklePos, [0, -props.footFlatDrop, 0])
    : toePos;

  // Knee pole points forward (anterior = +thighWorld.x)
  const poleHint = thighWorld.x;

  return {
    hip: hipPos,
    knee: kneePos,
    ankle: anklePos,
    toe: toePos,
    solePos,
    footDir,
    shinAnterior,
    footFlat: Boolean(footFlat),
    poleHint,
    kneeAngle: kneeDeg,
    thighBasis: thighWorld,
  };
}

/**
 * Analytical 2-bone IK solver.
 * Solves for mid joint M and end joint E given root A, target T, bone lengths L1, L2, and pole direction P.
 * Returns { mid, end, angleDeg, targetDist, maxReach, reachError }.
 */
export function solveTwoBoneIK(A, T, L1, L2, poleDir) {
  const D = sub3(T, A);
  const dist = len3(D);
  const minR = Math.abs(L1 - L2) + 1e-4;
  const maxR = L1 + L2 - 1e-4;
  const clamped = clamp(dist, minR, maxR);
  const u = dist > 1e-7 ? scale3(D, 1 / dist) : [0, -1, 0];

  // Project pole perpendicular to u
  let vRaw = sub3(poleDir, scale3(u, dot3(poleDir, u)));
  if (len3(vRaw) < 1e-5) {
    const fallback = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    vRaw = cross3(u, fallback);
  }
  const v = norm3(vRaw);

  const cosAlpha = clamp((L1 * L1 + clamped * clamped - L2 * L2) / (2 * L1 * clamped), -1, 1);
  const along = L1 * cosAlpha;
  const perp = Math.sqrt(Math.max(0, L1 * L1 - along * along));

  const mid = add3(A, add3(scale3(u, along), scale3(v, perp)));
  const end = add3(A, scale3(u, clamped));

  // Bend angle (0 = straight, 180 = fully folded back on itself)
  const b1 = norm3(sub3(mid, A));
  const b2 = norm3(sub3(end, mid));
  const angleDeg = Math.acos(clamp(dot3(b1, b2), -1, 1)) * RAD;
  const reachError = dist > maxR ? dist - maxR : (dist < minR ? minR - dist : 0);

  return { mid, end, angleDeg, targetDist: dist, maxReach: L1 + L2, reachError };
}

/**
 * Resolve a target specification (either [x,y,z] or anchor name string or { anchor, offset })
 * against the apparatus anchors dictionary and optional phase station index.
 */
export function resolveTarget3D(targetSpec, anchors = {}, station = null) {
  if (targetSpec == null) return null;
  if (Array.isArray(targetSpec)) {
    return [targetSpec[0] ?? 0, targetSpec[1] ?? 0, targetSpec[2] ?? 0];
  }
  if (typeof targetSpec === 'string') {
    const scopedKey = station != null ? `s${station}.${targetSpec}` : null;
    if (scopedKey && anchors[scopedKey]) return anchors[scopedKey].slice();
    if (anchors[targetSpec]) return anchors[targetSpec].slice();
    throw new Error(`Unknown apparatus anchor "${targetSpec}" (station=${station})`);
  }
  if (typeof targetSpec === 'object') {
    const base = targetSpec.pos
      ? targetSpec.pos.slice()
      : resolveTarget3D(targetSpec.anchor ?? targetSpec.to, anchors, targetSpec.station ?? station);
    const off = targetSpec.offset ?? [0, 0, 0];
    return add3(base, off);
  }
  return null;
}

/** Build the core spine & FK limbs for a given pelvis world position. */
function buildSkeletonAt(phase, props, pelvisPos) {
  const pitch = phase.pitch ?? 0;
  const roll = phase.roll ?? 0;
  const twist = phase.twist ?? 0;
  const hipTwist = phase.hipTwist ?? 0;
  const shoulderTwist = phase.shoulderTwist ?? 0;
  const arch = phase.arch ?? 0;
  const lateralFlex = phase.lateralFlex ?? 0;
  const headTilt = phase.headTilt ?? 0;
  const headYaw = phase.headYaw ?? 0;

  // Root frame before spinal torsion
  const baseFrame = basisMul(rotPitch(pitch), rotRoll(roll));

  // Pelvis frame
  const pelvisBasis = basisMul(baseFrame, rotTwist(twist + hipTwist));

  // Lumbar frame (mid-torso): halfway arch, lateral bend, and torsion
  const lumbarTwist = lerp(hipTwist, shoulderTwist, 0.45);
  const lumbarLocal = basisMul(
    basisMul(rotPitch(-arch * 0.5), rotRoll(lateralFlex * 0.45)),
    rotTwist(lumbarTwist - hipTwist),
  );
  const lumbarBasis = basisMul(pelvisBasis, lumbarLocal);
  const lumbarPos = add3(pelvisPos, scale3(pelvisBasis.y, props.pelvisToLumbar));

  // Thorax frame (shoulder line): full arch, lateral bend, and shoulderTwist
  const thoraxLocal = basisMul(
    basisMul(rotPitch(-arch * 0.5), rotRoll(lateralFlex * 0.55)),
    rotTwist(shoulderTwist - lumbarTwist),
  );
  const thoraxBasis = basisMul(lumbarBasis, thoraxLocal);
  const thoraxPos = add3(lumbarPos, scale3(lumbarBasis.y, props.lumbarToThorax));

  // Neck & Head
  const neckBase = add3(thoraxPos, scale3(thoraxBasis.y, props.thoraxToNeck));
  const headLocal = basisMul(rotPitch(-headTilt), rotTwist(headYaw));
  const headBasis = basisMul(thoraxBasis, headLocal);
  const headCenter = add3(neckBase, scale3(headBasis.y, props.neckToHead));
  const headCrown = add3(headCenter, scale3(headBasis.y, props.headRadius));

  // Shoulder and Hip sockets
  const lShoulder = add3(thoraxPos, scale3(thoraxBasis.z, -props.shoulderHalfWidth));
  const rShoulder = add3(thoraxPos, scale3(thoraxBasis.z, +props.shoulderHalfWidth));
  const lHip = add3(pelvisPos, scale3(pelvisBasis.z, -props.hipHalfWidth));
  const rHip = add3(pelvisPos, scale3(pelvisBasis.z, +props.hipHalfWidth));

  // FK arms & legs
  const lHandFlat = Boolean(phase.lHandFlat ?? phase.handFlat);
  const rHandFlat = Boolean(phase.rHandFlat ?? phase.handFlat);
  const legsTogether = Boolean(phase.legsTogether);
  const lArm = solveArmFK(lShoulder, thoraxBasis, -1, phase.lSh, phase.lElb ?? 0, phase.lWrist, lHandFlat, props);
  const rArm = solveArmFK(rShoulder, thoraxBasis, +1, phase.rSh, phase.rElb ?? 0, phase.rWrist, rHandFlat, props);
  const lLeg = solveLegFK(lHip, pelvisBasis, -1, phase.lHip, phase.lKnee ?? 0, phase.lFootFlat, phase.lFootAngle, legsTogether, props);
  const rLeg = solveLegFK(rHip, pelvisBasis, +1, phase.rHip, phase.rKnee ?? 0, phase.rFootFlat, phase.rFootAngle, legsTogether, props);

  return {
    props,
    pelvis: pelvisPos,
    pelvisBasis,
    lumbar: lumbarPos,
    lumbarBasis,
    thorax: thoraxPos,
    thoraxBasis,
    neckBase,
    headCenter,
    headCrown,
    headBasis,
    lArm,
    rArm,
    lLeg,
    rLeg,
  };
}

/** Get named joint 3D position from a solved skeleton (for anchors, arrows, COM). */
export function getJoint3D(skel, jointName) {
  switch (jointName) {
    case 'pelvis': return skel.pelvis;
    case 'lumbar': return skel.lumbar;
    case 'thorax': return skel.thorax;
    case 'head':
    case 'headCenter': return skel.headCenter;
    case 'headCrown': return skel.headCrown;
    case 'lShoulder': return skel.lArm.shoulder;
    case 'rShoulder': return skel.rArm.shoulder;
    case 'lElbow': return skel.lArm.elbow;
    case 'rElbow': return skel.rArm.elbow;
    case 'lWrist': return skel.lArm.wrist;
    case 'rWrist': return skel.rArm.wrist;
    case 'lHand': return skel.lArm.gripPos;
    case 'rHand': return skel.rArm.gripPos;
    case 'handsMid': return scale3(add3(skel.lArm.gripPos, skel.rArm.gripPos), 0.5);
    case 'lHip': return skel.lLeg.hip;
    case 'rHip': return skel.rLeg.hip;
    case 'lKnee': return skel.lLeg.knee;
    case 'rKnee': return skel.rLeg.knee;
    case 'lAnkle': return skel.lLeg.ankle;
    case 'rAnkle': return skel.rLeg.ankle;
    case 'lFoot': return skel.lLeg.solePos;
    case 'rFoot': return skel.rLeg.solePos;
    case 'feetMid': return scale3(add3(skel.lLeg.solePos, skel.rLeg.solePos), 0.5);
    case 'com': {
      // Weighted approximate center of mass
      const p = skel.pelvis;
      const t = skel.thorax;
      const lk = skel.lLeg.knee;
      const rk = skel.rLeg.knee;
      return [
        p[0] * 0.38 + t[0] * 0.34 + (lk[0] + rk[0]) * 0.14,
        p[1] * 0.38 + t[1] * 0.34 + (lk[1] + rk[1]) * 0.14,
        p[2] * 0.38 + t[2] * 0.34 + (lk[2] + rk[2]) * 0.14,
      ];
    }
    default: return skel.pelvis;
  }
}

/**
 * Semantic body orientation diagnostics from a solved skeleton.
 * Neutral pose: chest (+thoraxBasis.x) = +X, spineUp (+pelvisBasis.y) = +Y.
 */
export function getBodyFacing(skel) {
  const chest = norm3(skel.thoraxBasis.x, [1, 0, 0]);
  const spineUp = norm3(skel.pelvisBasis.y, [0, 1, 0]);
  return {
    chest,
    spineUp,
    supine: chest[1] > 0.55,
    prone: chest[1] < -0.55,
    inverted: spineUp[1] < -0.55,
    upright: spineUp[1] > 0.55,
    facingRight: chest[0] > 0.45,
    facingLeft: chest[0] < -0.45,
    frontToViewer: chest[2] > 0.45,
    backToViewer: chest[2] < -0.45,
  };
}

/** Exact straight-arm shoulder-to-grip reach (meters) at a slight natural micro-softness angle. */
export function getStraightArmReach(props, elbowSoftDeg = 4) {
  const armLen = props.upperArm + props.forearm;
  const wristReach = armLen * Math.cos((elbowSoftDeg * 0.5) * DEG);
  return wristReach + props.gripOffset;
}

/**
 * Compute exact pelvis world position so every pinned supporting hand sits at exact straight-arm
 * reach (`targetElbowDeg`, default 4°, reachError = 0) along unit push direction `dir` from `basePoint`.
 */
export function solveStraightArmPelvis(phase, {
  discipline = 'MAG',
  styleConfig = null,
  anchors = {},
  dir = null,
  basePoint = null,
  hands = null,
  targetElbowDeg = 4,
  balanceTwoHands = false,
} = {}) {
  const props = getProportions(discipline, styleConfig);
  const station = phase.station ?? null;
  const pins = phase.pins ?? {};
  const activeHands = (hands ?? ['lHand', 'rHand']).filter((k) => {
    const p = pins[k];
    return p && !p.isFreeHand && p.style !== 'hover' && !p.allowBent;
  });
  if (activeHands.length === 0) return phase.pos ? phase.pos.slice() : [0, 0.9, 0];

  const probe = buildSkeletonAt(phase, props, [0, 0, 0]);
  const pelvisToThorax = probe.thorax; // since probe.pelvis === [0, 0, 0]
  const armLen = props.upperArm + props.forearm;
  const wristReach = armLen * Math.cos((targetElbowDeg * 0.5) * DEG);

  const items = activeHands.map((k) => {
    const pinSpec = pins[k];
    const rawTarget = resolveTarget3D(pinSpec, anchors, station);
    const isFlat = Boolean(pinSpec?.flat ?? pinSpec?.handFlat ?? (k === 'lHand' ? (phase.lHandFlat ?? phase.handFlat) : (phase.rHandFlat ?? phase.handFlat)));
    const arm = k === 'lHand' ? probe.lArm : probe.rArm;
    const shOff = sub3(arm.shoulder, probe.thorax);
    if (isFlat) {
      const surfNormal = pinSpec?.surfaceNormal ? norm3(pinSpec.surfaceNormal) : [0, 1, 0];
      return { target: add3(rawTarget, scale3(surfNormal, props.handFlatDrop)), shOff, reach: wristReach };
    }
    return { target: rawTarget, shOff, reach: wristReach + props.gripOffset };
  });

  const targetMid = items.reduce((acc, it) => add3(acc, it.target), [0, 0, 0]).map((v) => v / items.length);
  const baseThorax = basePoint ? basePoint.slice() : targetMid;

  let u;
  if (dir === 'up') u = [0, 1, 0];
  else if (dir === 'down') u = [0, -1, 0];
  else if (Array.isArray(dir)) u = norm3(dir, [0, 1, 0]);
  else {
    const curPelvis = phase.pos ? phase.pos.slice() : [0, 0.9, 0];
    const curThorax = add3(curPelvis, pelvisToThorax);
    u = norm3(sub3(curThorax, baseThorax), [0, 1, 0]);
  }

  // Exact two-hand equal-elbow-angle sphere-intersection solve (handles both equal AND mixed pommel+flat-leather radii!)
  if (balanceTwoHands && items.length === 2) {
    const A = sub3(items[0].target, items[0].shOff);
    const B = sub3(items[1].target, items[1].shOff);
    const R0 = items[0].reach;
    const R1 = items[1].reach;
    const ab = sub3(B, A);
    const abLen = len3(ab);
    if (abLen > 1e-4 && abLen < (R0 + R1) * 0.992 && abLen > Math.abs(R0 - R1) + 1e-4) {
      const eAb = scale3(ab, 1 / abLen);
      const uRaw = sub3(u, scale3(eAb, dot3(u, eAb)));
      if (len3(uRaw) > 1e-4) {
        const uPerp = norm3(uRaw);
        const along = (abLen * abLen + R0 * R0 - R1 * R1) / (2 * abLen);
        const h = Math.sqrt(Math.max(0, R0 * R0 - along * along));
        const basePt = add3(A, scale3(eAb, along));
        const desiredThorax = add3(basePt, scale3(uPerp, h));
        const desiredPelvis = sub3(desiredThorax, pelvisToThorax);
        return desiredPelvis.map((n) => Number(n.toFixed(4)));
      }
    }
  }

  let bestS = Infinity;
  for (const it of items) {
    const w = sub3(add3(baseThorax, it.shOff), it.target);
    const b = dot3(w, u);
    const c = dot3(w, w);
    const disc = b * b - c + it.reach * it.reach;
    const s = disc >= 0 ? (-b + Math.sqrt(disc)) : -b;
    if (s < bestS) bestS = s;
  }

  const desiredThorax = add3(baseThorax, scale3(u, bestS));
  const desiredPelvis = sub3(desiredThorax, pelvisToThorax);
  return desiredPelvis.map((n) => Number(n.toFixed(4)));
}

/**
 * Full biomechanical pose solve:
 * 1. Build initial FK skeleton at phase.pos.
 * 2. If phase.anchor is provided ({ joint, to, offset }), snap whole body cleanly so `joint` lands on `to`.
 * 3. Apply 2-bone analytical IK for every pin in phase.pins ({ lHand, rHand, lUpperArm, rUpperArm, lFoot, rFoot }).
 *    Records `ikDiagnostics` for automated validation!
 */
export function solveSkeleton(phase, { discipline = 'MAG', styleConfig = null, anchors = {} } = {}) {
  const props = getProportions(discipline, styleConfig);
  const station = phase.station ?? null;
  let pelvisPos = phase.pos ? phase.pos.slice() : [0, 0.9, 0];

  let skel = buildSkeletonAt(phase, props, pelvisPos);

  // Step 1: Optional whole-body translation snap (`anchor: { joint, to, offset }`)
  if (phase.anchor) {
    const target = resolveTarget3D(phase.anchor.to ?? phase.anchor, anchors, station);
    const offset = phase.anchor.offset ?? [0, 0, 0];
    const desired = add3(target, offset);
    const current = getJoint3D(skel, phase.anchor.joint ?? 'pelvis');
    // Optional axis-selective snap (e.g. `axis: "y"` snaps only vertical height onto floorY)
    const axis = phase.anchor.axis ?? 'xyz';
    const delta = [
      axis.includes('x') ? desired[0] - current[0] : 0,
      axis.includes('y') ? desired[1] - current[1] : 0,
      axis.includes('z') ? desired[2] - current[2] : 0,
    ];
    pelvisPos = add3(pelvisPos, delta);
    skel = buildSkeletonAt(phase, props, pelvisPos);
  }

  // Step 1b: Optional exact straight-arm snap (`straightArms: true | "up" | "down" | [ux,uy,uz] | { dir, base, targetElbowDeg }`)
  if (phase.straightArms && phase.pins) {
    const sa = phase.straightArms;
    const saDir = typeof sa === 'string' || Array.isArray(sa) ? sa : (sa?.dir ?? null);
    const saBase = sa && typeof sa === 'object' && !Array.isArray(sa) && sa.base
      ? resolveTarget3D(sa.base, anchors, station)
      : null;
    const saElbow = sa && typeof sa === 'object' && !Array.isArray(sa) && sa.targetElbowDeg != null
      ? sa.targetElbowDeg
      : 4;
    pelvisPos = solveStraightArmPelvis({ ...phase, pos: pelvisPos }, {
      discipline,
      styleConfig,
      anchors,
      dir: saDir,
      basePoint: saBase,
      targetElbowDeg: saElbow,
      balanceTwoHands: !(sa && typeof sa === 'object' && !Array.isArray(sa) && sa.balanceTwoHands === false),
    });
    skel = buildSkeletonAt(phase, props, pelvisPos);
  }

  // Step 2: 2-Bone Analytical IK for pinned hands & feet
  const ikDiagnostics = [];
  const pins = phase.pins ?? {};

  const solveHandPin = (sideKey, arm) => {
    const pinSpec = pins[sideKey];
    if (!pinSpec) return;
    const rawTarget = resolveTarget3D(pinSpec, anchors, station);
    const isFlat = Boolean(pinSpec?.flat ?? pinSpec?.handFlat ?? arm.handFlat);

    if (isFlat) {
      // Flat palm resting cleanly on horizontal/angled surface (runway, vault table, floor, beam)
      const surfNormal = pinSpec?.surfaceNormal ? norm3(pinSpec.surfaceNormal) : [0, 1, 0];
      const wristTarget = add3(rawTarget, scale3(surfNormal, props.handFlatDrop));
      const pole = pinSpec?.pole ? norm3(pinSpec.pole) : arm.poleHint;
      const res = solveTwoBoneIK(arm.shoulder, wristTarget, props.upperArm, props.forearm, pole);

      arm.elbow = res.mid;
      arm.wrist = res.end;
      const foreDir = norm3(sub3(arm.wrist, arm.elbow));

      // Fingers point along surface projection of the anatomical wrist-extension axis
      // (`arm.upperBasis.x` — dorsal/back side in handstands & vault blocks, forward toward head
      // in push-ups/planches), or explicit pinSpec.palmDir.
      let palmDir;
      if (pinSpec?.palmDir) {
        palmDir = norm3(pinSpec.palmDir);
      } else {
        const extAxis = arm.upperBasis?.x ?? scale3(skel.thoraxBasis.x, -1);
        const projExt = sub3(extAxis, scale3(surfNormal, dot3(extAxis, surfNormal)));
        const backAxis = scale3(skel.thoraxBasis.x, -1);
        const projBack = sub3(backAxis, scale3(surfNormal, dot3(backAxis, surfNormal)));
        palmDir = norm3(projExt, norm3(projBack, [1, 0, 0]));
      }

      arm.handFlat = true;
      arm.palmNormal = surfNormal;
      arm.handDir = palmDir;
      arm.gripPos = sub3(arm.wrist, scale3(surfNormal, props.handFlatDrop));
      arm.handTip = add3(arm.gripPos, scale3(palmDir, props.handLength * 0.94));
      arm.elbowAngle = res.angleDeg;
      arm.pinned = true;
      arm.pinGripStyle = 'flat';

      const contactError = dist3(arm.gripPos, rawTarget);
      ikDiagnostics.push({
        limb: sideKey,
        target: rawTarget,
        actual: arm.gripPos,
        contactError,
        reachError: res.reachError,
        bendAngle: res.angleDeg,
        foreDir,
      });
      return;
    }

    // Target is the grip/palm contact point; place wrist slightly back along shoulder->target
    // (or along explicit gripDir if supplied) so palm wraps cleanly around the apparatus anchor.
    const toTarget = sub3(rawTarget, arm.shoulder);
    const approachDir = pinSpec?.gripDir ? norm3(pinSpec.gripDir) : norm3(toTarget, [0, -1, 0]);
    const wristTarget = sub3(rawTarget, scale3(approachDir, props.gripOffset));

    // Pole vector: explicit pin pole, or FK natural elbow-bend direction
    const pole = pinSpec?.pole ? norm3(pinSpec.pole) : arm.poleHint;
    const res = solveTwoBoneIK(arm.shoulder, wristTarget, props.upperArm, props.forearm, pole);

    arm.elbow = res.mid;
    arm.wrist = res.end;
    const foreDir = norm3(sub3(arm.wrist, arm.elbow));
    arm.handDir = pinSpec?.gripDir ? norm3(pinSpec.gripDir) : approachDir;
    arm.gripPos = add3(arm.wrist, scale3(arm.handDir, props.gripOffset));
    arm.handTip = add3(arm.wrist, scale3(arm.handDir, props.handLength * 0.72)); // curled around grip
    arm.elbowAngle = res.angleDeg;
    arm.pinned = true;
    arm.pinGripStyle = pinSpec?.style ?? 'grip';

    const contactError = dist3(arm.gripPos, rawTarget);
    ikDiagnostics.push({
      limb: sideKey,
      target: rawTarget,
      actual: arm.gripPos,
      contactError,
      reachError: res.reachError,
      bendAngle: res.angleDeg,
      foreDir,
    });
  };

  const solveFootPin = (sideKey, leg) => {
    const pinSpec = pins[sideKey];
    if (!pinSpec) return;
    const rawTarget = resolveTarget3D(pinSpec, anchors, station);
    const isFlat = pinSpec?.flat !== false;
    const surfNormal = pinSpec?.surfaceNormal ? norm3(pinSpec.surfaceNormal) : [0, 1, 0];
    const ankleTarget = isFlat
      ? add3(rawTarget, scale3(surfNormal, props.footFlatDrop))
      : sub3(rawTarget, scale3(leg.footDir, props.footLength));

    const pole = pinSpec?.pole ? norm3(pinSpec.pole) : leg.poleHint;
    const res = solveTwoBoneIK(leg.hip, ankleTarget, props.thigh, props.shin, pole);

    leg.knee = res.mid;
    leg.ankle = res.end;
    leg.footFlat = isFlat;
    const shinDir = norm3(sub3(leg.ankle, leg.knee));

    // Compute clean anterior direction for foot pointing (projected onto contact surface plane)
    const pelvisFwd = skel.pelvisBasis.x;
    const projFwd = sub3(pelvisFwd, scale3(surfNormal, dot3(pelvisFwd, surfNormal)));
    const flatFwd = norm3(projFwd, [1, 0, 0]);
    leg.shinAnterior = norm3(sub3(pelvisFwd, scale3(shinDir, dot3(pelvisFwd, shinDir))), flatFwd);
    leg.footDir = isFlat ? flatFwd : shinDir;
    leg.solePos = isFlat
      ? sub3(leg.ankle, scale3(surfNormal, props.footFlatDrop))
      : add3(leg.ankle, scale3(leg.footDir, props.footLength));
    leg.toe = isFlat
      ? add3(leg.solePos, scale3(leg.footDir, props.footLength * 0.78))
      : leg.solePos;
    leg.kneeAngle = res.angleDeg;
    leg.pinned = true;

    const contactError = dist3(leg.solePos, rawTarget);
    ikDiagnostics.push({
      limb: sideKey,
      target: rawTarget,
      actual: leg.solePos,
      contactError,
      reachError: res.reachError,
      bendAngle: res.angleDeg,
    });
  };

  const solveUpperArmPin = (sideKey, arm, sideSign) => {
    const pinSpec = pins[sideKey];
    if (!pinSpec) return;
    const rawTarget = resolveTarget3D(pinSpec, anchors, station);
    const chestX = skel.thoraxBasis.x[0];
    const defaultDir = [chestX >= -0.05 ? 1 : -1, 0, 0];
    const railDir = norm3(pinSpec?.forearmDir ?? defaultDir, [1, 0, 0]);
    const reachFwd = pinSpec?.forearmReach ?? 0.22;
    const railTop = add3(rawTarget, [0, 0.028, 0]);
    const handTarget = add3(railTop, scale3(railDir, reachFwd));
    const wristTarget = sub3(handTarget, scale3(railDir, props.gripOffset));
    const pole = pinSpec?.pole
      ? norm3(pinSpec.pole)
      : norm3([-railDir[0] * 0.72, -0.22, sideSign * 0.65]);

    const res = solveTwoBoneIK(arm.shoulder, wristTarget, props.upperArm, props.forearm, pole);
    arm.elbow = res.mid;
    arm.wrist = res.end;
    const foreDir = norm3(sub3(arm.wrist, arm.elbow), railDir);
    arm.handDir = railDir;
    arm.gripPos = add3(arm.wrist, scale3(railDir, props.gripOffset));
    arm.handTip = add3(arm.wrist, scale3(railDir, props.handLength * 0.78));
    arm.elbowAngle = res.angleDeg;
    arm.pinned = true;
    arm.pinGripStyle = pinSpec?.style ?? 'grip';
    arm.upperArmContact = rawTarget;

    const contactError = dist3(arm.gripPos, handTarget);
    ikDiagnostics.push({
      limb: sideKey,
      target: handTarget,
      actual: arm.gripPos,
      contactError,
      reachError: res.reachError,
      bendAngle: res.angleDeg,
      foreDir,
    });
  };

  solveHandPin('lHand', skel.lArm);
  solveHandPin('rHand', skel.rArm);
  solveUpperArmPin('lUpperArm', skel.lArm, -1);
  solveUpperArmPin('rUpperArm', skel.rArm, +1);
  solveFootPin('lFoot', skel.lLeg);
  solveFootPin('rFoot', skel.rLeg);

  skel.ikDiagnostics = ikDiagnostics;
  return skel;
}
