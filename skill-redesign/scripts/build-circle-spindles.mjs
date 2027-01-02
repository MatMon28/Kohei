/**
 * Deterministic generator for the 7 MAG PH Circle Spindle skills:
 *   - base24_b2/cop-mag-PH-II.25  (Any 1/4 spindle)
 *   - ph_lib_30/cop-mag-PH-II.34  (Any 1/1 spindle within max 2 circles on the end)
 *   - ph_lib_30/cop-mag-PH-II.36  (Cross support, 1/1 spindle with hands between the pommels, max 2 circles)
 *   - ph_lib_30/cop-mag-PH-III.14 (Travel forward or backward with 1/4 spindle to side support on 2 pommels)
 *   - ph_lib_30/cop-mag-PH-III.15 (All travels with 1/2 spindle in side support)
 *   - ph_lib_30/cop-mag-PH-III.17 (From an end, side travel with 2x 1/2 spindle to other end)
 *   - ph_lib_30/cop-mag-PH-III.22 (Any travel forward 3/3 with 1/2 spindle from one pommel over the other pommel)
 *
 * Kinematics & Pose Invariants:
 *   - Circle legs orbit strictly COUNTER-CLOCKWISE (CCW) viewed from above:
 *       North (-Z) -> West (-X) -> South (+Z) -> East (+X) -> North (-Z)
 *   - Spindle turns body strictly CLOCKWISE (CW) viewed from above (+Δtwist, twistArrow dir: +1):
 *       East (0°) -> South (90° facing viewer) -> West (180°) -> North (270° back to viewer) -> East (360°)
 *   - Side supports (`ph_side_front`, `ph_side_front_back`, `ph_side_rear`, `ph_side_rear_back`),
 *     mixed pommel+leather bridges (`pitch: 0`, `±0.16m` leather offset), side flanks
 *     (`pitch: ±82`, `supSh: [-80, 10, 0]`, `freeSh: [0, -52, 0]`, keeping `poses.json` torso twist),
 *     and cross flanks (`pitch: ±24, roll: ±34`) match the verified `ph_script_32` / `ph_lib_30` library
 *     so shoulders stay squarely aligned over support hands and side-position bodies stay full & readable.
 *
 * Usage:
 *   node skill-redesign/scripts/build-circle-spindles.mjs
 *   node skill-redesign/scripts/build-circle-spindles.mjs --skill cop-mag-PH-II.25,cop-mag-PH-II.34
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const redesignRoot = path.join(repoRoot, 'skill-redesign');

const copMag = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'public/data/cop-mag-2025.json'), 'utf8'),
);
const metaById = new Map(copMag.map((m) => [m.id, m]));

function makeStations(count, spacing = 1.84) {
  const half = (count - 1) / 2;
  return Array.from({ length: count }, (_, i) => Number(((i - half) * spacing).toFixed(2)));
}

function makeStripRig(count, {
  spacing = 1.84,
  pommelHalfGap = 0.22,
  pommelOffsets = undefined,
  leatherEndOffset = 0.28,
  bodyHeight = 0.18,
  showStubLegs = false,
  stripPadLeft = 0.96,
  stripPadRight = 0.96,
} = {}) {
  const rig = {
    type: 'PH',
    layout: 'continuous-strip',
    stations: makeStations(count, spacing),
    horseTopY: 1.15,
    pommelHalfGap,
    leatherEndOffset,
    bodyHeight,
    showStubLegs,
    stripPadLeft,
    stripPadRight,
  };
  if (pommelOffsets !== undefined) rig.pommelOffsets = pommelOffsets;
  return rig;
}

function makeTravelArc(id, stations, fromIdx, toIdx, { y = 1.82, radius = 0.78 } = {}) {
  const midX = Number(((stations[fromIdx] + stations[toIdx]) * 0.5).toFixed(2));
  return {
    id,
    type: 'swingArc',
    pivot: [midX, y, 0],
    radius,
    startDeg: 132,
    endDeg: 48,
  };
}

function makeTwistArrow(id, phase, turns, { dir = 1, radius = 0.26, labelOffset = 'auto' } = {}) {
  return {
    id,
    type: 'twistArrow',
    phase,
    turns,
    dir,
    radius,
    labelOffset,
  };
}

function wrapSkill(id, targetDir, body) {
  const meta = metaById.get(id);
  if (!meta) throw new Error(`Unknown CoP skill ID: ${id}`);
  const originalRef = meta.skillImagePath
    ? `public/${meta.skillImagePath.replace(/^\.\//, '')}`
    : undefined;
  return {
    targetDir,
    spec: {
      id: meta.id,
      engineVersion: 2,
      discipline: meta.discipline,
      apparatus: meta.apparatus,
      nameEn: meta.nameEn,
      ...(originalRef ? { originalRef } : {}),
      ...body,
    },
  };
}

// ---------------------------------------------------------------------------
// Verified PH Pose Primitives (matching ph_script_32 & ph_lib_30 canonical poses)
// ---------------------------------------------------------------------------

function bridgePitchFor(phGrip) {
  return phGrip === 'leather-to-pommel-l' ? -22
    : phGrip === 'pommel-to-leather-r' ? 22 : 0;
}

// Canonical Side Front Support (facing viewer, twist 90°, full upright torso from poses.json: roll +16°)
function sideFront(phGrip, extra = {}) {
  const bp = bridgePitchFor(phGrip);
  return {
    pose: 'ph_side_front',
    phGrip,
    ...(bp ? { pitch: bp } : {}),
    twist: 90,
    lHip: [-6, -2, 0],
    rHip: [-6, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

// Canonical Side Front Support Back to Viewer (twist 270°, full upright back from poses.json: roll -16°)
function sideFrontBack(phGrip, extra = {}) {
  const bp = bridgePitchFor(phGrip);
  return {
    pose: 'ph_side_front_back',
    phGrip,
    ...(bp ? { pitch: bp } : {}),
    twist: 270,
    lHip: [-6, -2, 0],
    rHip: [-6, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

// Canonical Side Rear Support (facing viewer, twist 90°, poses.json roll -64° with full chest & collar)
function sideRear(phGrip, extra = {}) {
  const bp = bridgePitchFor(phGrip);
  return {
    pose: 'ph_side_rear',
    phGrip,
    ...(bp ? { pitch: bp } : {}),
    twist: 90,
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

// Canonical Side Rear Support Back to Viewer (twist 270°, poses.json roll +44° with full upright back;
// matches 12cm leather<->pommel height step with pitch ±22° so straightArms centers torso cleanly over both hands)
function sideRearBack(phGrip, extra = {}) {
  const bp = bridgePitchFor(phGrip);
  return {
    pose: 'ph_side_rear_back',
    phGrip,
    ...(bp ? { pitch: bp } : {}),
    twist: 270,
    lHip: [16, -2, 0],
    rHip: [16, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

// Canonical Side Flanks (matching ph_script_32 II.68/II.74 & ph_lib_30 II.2: preserves poses.json hipTwist/shoulderTwist/lateralFlex!)
// Horizontal Side Flank Right (facing viewer, twist ~90°, head LEFT -X, legs horiz RIGHT +X, lower rHand sup)
function sideFlankR(phGrip, extra = {}) {
  return {
    pose: 'ph_side_flank_r',
    phGrip,
    phSupportHand: 'rHand',
    pitch: -82,
    twist: 90,
    rSh: [-80, 10, 0],
    lSh: [0, -52, 0],
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

// Horizontal Side Flank Left (facing viewer, twist ~90°, head RIGHT +X, legs horiz LEFT -X, lower lHand sup)
function sideFlankL(phGrip, extra = {}) {
  return {
    pose: 'ph_side_flank_l',
    phGrip,
    phSupportHand: 'lHand',
    pitch: 82,
    twist: 90,
    lSh: [-80, 10, 0],
    rSh: [0, -52, 0],
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

// Horizontal Side Flank Right Back (back to viewer, twist ~270°, head LEFT -X, legs horiz RIGHT +X, lower lHand sup)
function sideFlankRBack(phGrip, extra = {}) {
  return {
    pose: 'ph_side_flank_r_back',
    phGrip,
    phSupportHand: 'lHand',
    pitch: -82,
    twist: 270,
    lSh: [-80, 10, 0],
    rSh: [0, -52, 0],
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

// Horizontal Side Flank Left Back (back to viewer, twist ~270°, head RIGHT +X, legs horiz LEFT -X, lower rHand sup)
function sideFlankLBack(phGrip, extra = {}) {
  return {
    pose: 'ph_side_flank_l_back',
    phGrip,
    phSupportHand: 'rHand',
    pitch: 82,
    twist: 270,
    rSh: [-80, 10, 0],
    lSh: [0, -52, 0],
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

// Cross Front Facing Right (twist 0°/360°, head RIGHT +X, legs straight back-left -X)
function crossFrontR(phGrip, extra = {}) {
  return {
    pose: 'ph_cross_front',
    phGrip,
    pitch: 68,
    roll: 0,
    twist: 0,
    lSh: [64, 10, 0],
    rSh: [64, 10, 0],
    lHip: [-6, -2, 0],
    rHip: [-6, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

// Cross Rear Facing Right (twist 0°/360°, head LEFT -X, belly up, legs horiz RIGHT +X)
function crossRearR(phGrip, extra = {}) {
  return {
    pose: 'ph_cross_rear',
    phGrip,
    pitch: -78,
    roll: 0,
    twist: 0,
    lSh: [-74, 10, 0],
    rSh: [-74, 10, 0],
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

// Cross Front Facing Left (twist 180°, head LEFT -X, legs straight back-right +X)
function crossFrontL(phGrip, extra = {}) {
  return {
    pose: 'ph_cross_front_l',
    phGrip,
    pitch: -68,
    roll: 0,
    twist: 180,
    lSh: [64, 10, 0],
    rSh: [64, 10, 0],
    lHip: [-6, -2, 0],
    rHip: [-6, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

// Cross Rear Facing Left (twist 180°, head RIGHT +X, belly up, legs horiz LEFT -X)
function crossRearL(phGrip, extra = {}) {
  return {
    pose: 'ph_cross_rear_l',
    phGrip,
    pitch: 78,
    roll: 0,
    twist: 180,
    lSh: [-74, 10, 0],
    rSh: [-74, 10, 0],
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

// Canonical Cross Flanks (matching gold-standard PH-II.13 / II.14 / III.32: pitch ±24, roll ±34, level shoulders, uncrushed torso!)
// Cross Flank Near Facing Right (legs sweeping +Z toward viewer, lHand far sup)
function crossFlankNearR(phGrip, extra = {}) {
  return {
    pose: 'ph_cross_flank_l',
    phGrip,
    phSupportHand: 'lHand',
    pitch: -24,
    roll: -36,
    twist: 20,
    lSh: [24, 6, 0],
    rSh: [4, 8, 0],
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

// Cross Flank Far Facing Right (legs sweeping -Z behind horse, rHand near sup)
function crossFlankFarR(phGrip, extra = {}) {
  return {
    pose: 'ph_cross_flank_r',
    phGrip,
    phSupportHand: 'rHand',
    pitch: 24,
    roll: 36,
    twist: 350,
    rSh: [24, 6, 0],
    lSh: [8, 12, 0],
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

// Cross Flank Near Facing Left (legs sweeping +Z toward viewer, rHand far sup)
function crossFlankNearL(phGrip, extra = {}) {
  return {
    pose: 'ph_cross_flank_r',
    phGrip,
    phSupportHand: 'rHand',
    pitch: 24,
    roll: -36,
    twist: 200,
    rSh: [24, 6, 0],
    lSh: [4, 8, 0],
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

// Cross Flank Far Facing Left (legs sweeping -Z behind horse, lHand near sup)
function crossFlankFarL(phGrip, extra = {}) {
  return {
    pose: 'ph_cross_flank_l',
    phGrip,
    phSupportHand: 'lHand',
    pitch: -24,
    roll: 36,
    twist: 195,
    lSh: [24, 6, 0],
    rSh: [24, 24, 0],
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    legsTogether: false,
    ...extra,
  };
}

function buildSteps(steps, prefix) {
  return steps.map((step, idx) => ({
    type: 'StaticPhaseSegment',
    id: `${prefix}${idx}`,
    station: step.station ?? idx,
    role: step.role ?? (idx === 0 ? 'entry' : idx === steps.length - 1 ? 'exit' : 'core'),
    ...step,
  }));
}

// Helper for 2-circle Cross-Support 1/1 CW Spindle (6f Row 1 + 4f Row 2 — exact CoP II.34 & II.36 match!)
function buildCrossFullSpindleRows({
  crossGrip,
  crossGrip1,
  sideGrip,
  sideGrip1,
  rigOpts = {},
  row1Label,
  row2Label,
  r1EndPose = 'slanted',
}) {
  const rig1 = makeStripRig(6, { spacing: 1.92, ...rigOpts });
  const rig2 = makeStripRig(4, { spacing: 1.92, ...rigOpts });

  // Row 1 (6f): Cross Front (0°, -X) -> Cross Flank Near (+20°, +Z) -> Side Flank R (90°, +X)
  //          -> Side Front upright (105°, -Z) -> Cross Rear L (180°, -X) -> Side Flank L Back (245°/255°, -X)
  const r1Last = r1EndPose === 'horizontal'
    ? sideFlankLBack(sideGrip1, { twist: 255, activeTwistDeg: 75 })
    : sideFlankLBack(sideGrip1, { pitch: 70, roll: -14, twist: 245, activeTwistDeg: 65 });

  const row1Steps = [
    crossFrontR(crossGrip, { twist: 0 }),
    crossFlankNearR(crossGrip1, { twist: 20, activeTwistDeg: 20 }),
    sideFlankR(sideGrip1, { twist: 90, activeTwistDeg: 70 }),
    sideFront(sideGrip, { twist: 90 }),
    crossRearL(crossGrip, { twist: 180, activeTwistDeg: 90 }),
    r1Last,
  ];

  // Row 2 (4f): Side Front Back (270°, +Z) -> Side Flank R Back (285°, +X)
  //          -> Cross Flank Far turning (340°, -Z) -> Cross Front R (360°, -X)
  const row2Steps = [
    sideFrontBack(sideGrip, { twist: 270 }),
    sideFlankRBack(sideGrip1, { twist: 285, activeTwistDeg: 15 }),
    crossFlankFarR(crossGrip1, { twist: 340, activeTwistDeg: 55 }),
    crossFrontR(crossGrip, { twist: 360, activeTwistDeg: 20 }),
  ];

  return [
    {
      id: 'cross_sp_r1',
      label: row1Label,
      rig: rig1,
      segments: buildSteps(row1Steps, 'cs1_'),
      arrows: [makeTwistArrow('cs1_tw', 4, '½', { dir: 1, radius: 0.26, labelOffset: [-0.48, 0.34] })],
    },
    {
      id: 'cross_sp_r2',
      label: row2Label,
      rig: rig2,
      segments: buildSteps(row2Steps, 'cs2_'),
      arrows: [makeTwistArrow('cs2_tw', 1, '1/1', { dir: 1, radius: 0.26, labelOffset: [0.48, 0.34] })],
    },
  ];
}

// ---------------------------------------------------------------------------
// All 7 Circle Spindle Builders
// ---------------------------------------------------------------------------
const BUILDERS = {
  // 1. Any 1/4 spindle (base24_b2) — 2 canonical rows matching CoP II.25 Row 1 (Side->Cross) & Row 3 (Cross->Side)
  'cop-mag-PH-II.25': () => wrapSkill('cop-mag-PH-II.25', 'base24_b2', {
    camera: { yaw: 2, pitch: 10, scale: 70 },
    layout: { rowGapPx: 18, paddingPx: 14 },
    rows: [
      {
        id: 'qsp_side_to_cross',
        label: 'Side Support to Cross Support — ¼ Spindle',
        rig: makeStripRig(5, { spacing: 1.84, pommelOffsets: [0.22, 0.62], leatherEndOffset: 0.34 }),
        segments: buildSteps([
          sideFrontBack('leather-left', { twist: 270 }),
          sideFlankRBack('leather-left-1', { twist: 285, activeTwistDeg: 15 }),
          crossRearR('cross-leather-l', { twist: 360, activeTwistDeg: 75 }),
          crossFlankFarR('cross-leather-l-1', { twist: 360 }),
          crossFrontR('cross-leather-l', { twist: 360 }),
        ], 'qsc_'),
        arrows: [makeTwistArrow('qsc_tw', 1, '¼', { dir: 1, radius: 0.24, labelOffset: [0.46, 0.34] })],
      },
      {
        id: 'qsp_cross_to_side',
        label: 'Cross Support to Side Support — ¼ Spindle',
        rig: makeStripRig(5, { spacing: 1.84, pommelOffsets: [0.22, 0.62], leatherEndOffset: 0.34 }),
        segments: buildSteps([
          crossFrontR('cross-leather-l', { twist: 0 }),
          crossFlankNearR('cross-leather-l-1', { twist: 30, activeTwistDeg: 30 }),
          sideRear('leather-left', { twist: 90, activeTwistDeg: 60 }),
          sideFlankR('leather-left-1', { twist: 90 }),
          sideFront('leather-left', { twist: 90 }),
        ], 'qcs_'),
        arrows: [makeTwistArrow('qcs_tw', 1, '¼', { dir: 1, radius: 0.24, labelOffset: [0.46, 0.34] })],
      },
    ],
  }),

  // 2. Any 1/1 spindle within max 2 circles on the end (ph_lib_30)
  'cop-mag-PH-II.34': () => wrapSkill('cop-mag-PH-II.34', 'ph_lib_30', {
    camera: { yaw: 2, pitch: 10, scale: 70 },
    layout: { rowGapPx: 18, paddingPx: 14 },
    rows: buildCrossFullSpindleRows({
      crossGrip: 'cross-leather-l',
      crossGrip1: 'cross-leather-l-1',
      sideGrip: 'leather-left',
      sideGrip1: 'leather-left-1',
      rigOpts: { pommelOffsets: [0.22, 0.62], leatherEndOffset: 0.34 },
      row1Label: 'First Circle — ½ Spindle on Horse End',
      row2Label: 'Second Circle — 1/1 Spindle Completion on End',
      r1EndPose: 'slanted',
    }),
  }),

  // 3. Cross support, 1/1 spindle with hands between the pommels, max 2 circles (ph_lib_30)
  'cop-mag-PH-II.36': () => wrapSkill('cop-mag-PH-II.36', 'ph_lib_30', {
    camera: { yaw: 2, pitch: 10, scale: 70 },
    layout: { rowGapPx: 18, paddingPx: 14 },
    rows: buildCrossFullSpindleRows({
      crossGrip: 'cross-center',
      crossGrip1: 'cross-center-1',
      sideGrip: 'leather-center',
      sideGrip1: 'leather-center-1',
      rigOpts: { pommelHalfGap: 0.26 },
      row1Label: 'First Circle — ½ Spindle Between Pommels',
      row2Label: 'Second Circle — 1/1 Spindle Completion',
      r1EndPose: 'horizontal',
    }),
  }),

  // 4. Travel forward or backward with 1/4 spindle to side support on 2 pommels (ph_lib_30)
  'cop-mag-PH-III.14': () => {
    const rig1 = makeStripRig(5, { spacing: 1.84 });
    const rig2 = makeStripRig(5, { spacing: 1.84 });
    return wrapSkill('cop-mag-PH-III.14', 'ph_lib_30', {
      camera: { yaw: 2, pitch: 10, scale: 70 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'fwd_qspindle',
          label: 'Travel Forward + ¼ Spindle to Side Support on 2 Pommels',
          rig: rig1,
          segments: buildSteps([
            crossFrontR('cross-leather-l', { twist: 0 }),
            crossFlankNearR('pommel-l', { twist: 0 }),
            crossRearR('cross-pommel-l', { twist: 0 }),
            sideFlankR('pommel-l', { twist: 90, activeTwistDeg: 90 }),
            sideFront('pommels', { twist: 90 }),
          ], 'q14a_'),
          arrows: [
            makeTwistArrow('q14a_tw', 3, '¼', { dir: 1, radius: 0.24, labelOffset: [0.46, 0.34] }),
            makeTravelArc('q14a_arc', rig1.stations, 0, 2, { y: 1.82, radius: 0.78 }),
          ],
        },
        {
          id: 'bwd_qspindle',
          label: 'Travel Backward + ¼ Spindle to Side Support on 2 Pommels',
          rig: rig2,
          segments: buildSteps([
            crossFrontL('cross-leather-l', { twist: 180 }),
            crossFlankFarL('pommel-l', { twist: 180 }),
            crossRearL('cross-pommel-l', { twist: 180 }),
            sideFlankLBack('pommel-r', { twist: 270, activeTwistDeg: 90 }),
            sideFrontBack('pommels', { twist: 270 }),
          ], 'q14b_'),
          arrows: [
            makeTwistArrow('q14b_tw', 3, '¼', { dir: 1, radius: 0.24, labelOffset: [-0.46, 0.34] }),
            makeTravelArc('q14b_arc', rig2.stations, 0, 2, { y: 1.82, radius: 0.78 }),
          ],
        },
      ],
    });
  },

  // 5. All travels with 1/2 spindle in side support (ph_lib_30) — exact 8 frames from CoP III.15 balanced 4 + 4
  'cop-mag-PH-III.15': () => {
    const rig1 = makeStripRig(4, { spacing: 1.92 });
    const rig2 = makeStripRig(4, { spacing: 1.92 });
    return wrapSkill('cop-mag-PH-III.15', 'ph_lib_30', {
      camera: { yaw: 2, pitch: 10, scale: 70 },
      layout: { rowFlow: 'continuation', rowGapPx: 24, paddingPx: 14 },
      rows: [
        {
          id: 'side_tr_half_r1',
          label: 'Side Travel With ½ Spindle — Initiation',
          rig: rig1,
          segments: buildSteps([
            sideFrontBack('leather-left', { twist: 270 }),
            sideFlankRBack('leather-left-1', { twist: 270 }),
            sideRearBack('leather-to-pommel-l', { twist: 270 }),
            sideFlankLBack('pommel-l', { twist: 315, activeTwistDeg: 45 }),
          ], 't15a_'),
          arrows: [
            makeTravelArc('t15a_arc', rig1.stations, 2, 3, { y: 1.88, radius: 0.72 }),
            makeTwistArrow('t15a_tw', 3, '½', { dir: 1, radius: 0.26, labelOffset: [-0.48, 0.34] }),
          ],
        },
        {
          id: 'side_tr_half_r2',
          label: 'Side Travel With ½ Spindle — Completion on Right Side',
          rig: rig2,
          segments: buildSteps([
            crossFrontR('cross-pommel-l', { twist: 360 }),
            crossFlankNearR('pommel-r', { twist: 395, activeTwistDeg: 35 }),
            sideFlankR('pommel-r', { twist: 450, activeTwistDeg: 55 }),
            sideFront('leather-right', { twist: 450 }),
          ], 't15b_'),
          arrows: [],
        },
      ],
    });
  },

  // 6. From an end, side travel with 2x 1/2 spindle to other end (ph_lib_30) — 3 rows matching CoP III.17 (6f + 5f + 4f)
  'cop-mag-PH-III.17': () => {
    const rig1 = makeStripRig(6, { spacing: 1.92 });
    const rig2 = makeStripRig(5, { spacing: 1.92 });
    const rig3 = makeStripRig(4, { spacing: 1.92 });
    return wrapSkill('cop-mag-PH-III.17', 'ph_lib_30', {
      camera: { yaw: 2, pitch: 10, scale: 68 },
      layout: { rowFlow: 'continuation', rowGapPx: 22, paddingPx: 14 },
      rows: [
        {
          id: 'sp2x_r1',
          label: '1st ½ Spindle — Left End to Pommels',
          rig: rig1,
          segments: buildSteps([
            sideFrontBack('leather-left', { twist: 270 }),
            sideFlankRBack('leather-left-1', { twist: 270 }),
            sideRearBack('leather-to-pommel-l', { twist: 270 }),
            sideFlankLBack('pommel-l', { twist: 315, activeTwistDeg: 45 }),
            crossFrontR('cross-pommel-l', { twist: 360, activeTwistDeg: 45 }),
            crossFlankNearR('pommel-r', { twist: 395, activeTwistDeg: 35 }),
          ], 't17a_'),
          arrows: [
            makeTravelArc('t17a_arc', rig1.stations, 2, 4, { y: 1.88, radius: 0.78 }),
            makeTwistArrow('t17a_tw', 3, '½', { dir: 1, radius: 0.25, labelOffset: [-0.46, 0.34] }),
          ],
        },
        {
          id: 'sp2x_r2',
          label: '2nd ½ Spindle — Pommels to Right End',
          rig: rig2,
          segments: buildSteps([
            sideFlankR('pommel-l', { twist: 90 }),
            sideFront('pommels', { twist: 90 }),
            sideFlankL('pommel-r', { twist: 115, activeTwistDeg: 25 }),
            crossRearL('cross-pommel-r', { twist: 180, activeTwistDeg: 65 }),
            crossFlankNearL('leather-right-1', { twist: 215, activeTwistDeg: 35 }),
          ], 't17b_'),
          arrows: [
            makeTravelArc('t17b_arc', rig2.stations, 1, 3, { y: 1.88, radius: 0.78 }),
            makeTwistArrow('t17b_tw', 2, '½', { dir: 1, radius: 0.25, labelOffset: [-0.46, 0.34] }),
          ],
        },
        {
          id: 'sp2x_r3',
          label: 'Completion Circle on Right End',
          rig: rig3,
          segments: buildSteps([
            sideFlankRBack('pommel-r', { twist: 270 }),
            sideRearBack('pommel-to-leather-r', { twist: 270 }),
            sideFlankLBack('leather-right-1', { twist: 270 }),
            sideFrontBack('leather-right', { twist: 270 }),
          ], 't17c_'),
          arrows: [],
        },
      ],
    });
  },

  // 7. Any travel forward 3/3 with 1/2 spindle from one pommel over the other pommel (ph_lib_30)
  'cop-mag-PH-III.22': () => {
    const rig1 = makeStripRig(5, { spacing: 1.88 });
    const rig2 = makeStripRig(5, { spacing: 1.88 });
    return wrapSkill('cop-mag-PH-III.22', 'ph_lib_30', {
      camera: { yaw: 2, pitch: 10, scale: 70 },
      layout: { rowFlow: 'continuation', rowGapPx: 24, paddingPx: 14 },
      rows: [
        {
          id: 'fwd33_sp_r1',
          label: 'Forward Travel Onto First Pommel (Cross Support)',
          rig: rig1,
          segments: buildSteps([
            crossFrontR('cross-leather-l', { twist: 0 }),
            crossFlankNearR('pommel-l', { twist: 0 }),
            crossRearR('cross-pommel-l', { twist: 0 }),
            crossFlankFarR('pommel-l', { twist: 0 }),
            crossFrontR('cross-pommel-l', { twist: 0 }),
          ], 't22a_'),
          arrows: [makeTravelArc('t22a_arc', rig1.stations, 0, 2, { y: 1.84, radius: 0.78 })],
        },
        {
          id: 'fwd33_sp_r2',
          label: '½ Spindle Over Second Pommel to Right End',
          rig: rig2,
          segments: buildSteps([
            crossRearR('cross-pommel-l', { twist: 0 }),
            sideFront('pommels', { twist: 90, activeTwistDeg: 90 }),
            crossRearL('cross-pommel-r', { twist: 180, activeTwistDeg: 90 }),
            crossFlankNearL('leather-right-1', { twist: 180 }),
            crossFrontL('cross-leather-r', { twist: 180 }),
          ], 't22b_'),
          arrows: [
            makeTwistArrow('t22b_tw', 2, '½', { dir: 1, radius: 0.26, labelOffset: [-0.48, 0.34] }),
            makeTravelArc('t22b_arc', rig2.stations, 0, 2, { y: 1.84, radius: 0.78 }),
          ],
        },
      ],
    });
  },
};

// Parse optional --skill filter
const argv = process.argv.slice(2);
let filter = null;
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--skill' && argv[i + 1]) {
    filter = new Set(argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
  }
}

let written = 0;
for (const [id, build] of Object.entries(BUILDERS)) {
  if (filter && !filter.has(id)) continue;
  const { targetDir, spec } = build();
  const outPath = path.join(redesignRoot, 'skills', targetDir, `${id}.json`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(spec, null, 2)}\n`, 'utf8');
  console.log(`WROTE  ${path.relative(repoRoot, outPath)}`);
  written += 1;
}

if (written === 0) {
  console.error('No skills matched filter.');
  process.exit(1);
}
