import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const targetMeta = JSON.parse(fs.readFileSync(path.join(rootDir, 'src/kohei/target-metadata.json'), 'utf8'));
const metaById = new Map(targetMeta.map((m) => [m.id, m]));

const outDir = path.join(rootDir, 'src/kohei/skills/base_vt_last33');
const isSample = process.argv.includes('--sample');
const SAMPLE_IDS = new Set([
  'cop-mag-VT-225',
  'cop-mag-VT-228',
  'cop-mag-VT-321',
  'cop-mag-VT-416',
  'cop-mag-VT-519',
  'cop-wag-VT-1.31',
  'cop-wag-VT-4.52',
  'cop-wag-VT-5.11',
]);

const MAT_Y = 0.14;

function r2(n) {
  return Math.round(n * 100) / 100;
}

function r3(n) {
  return Math.round(n * 1000) / 1000;
}

function metaBase(id, ext = undefined) {
  const m = metaById.get(id);
  if (!m) throw new Error(`Missing target metadata for ${id}`);
  const out = {
    id,
    engineVersion: 2,
    discipline: m.discipline,
    apparatus: 'VT',
    nameEn: m.nameEn,
    originalRef: m.originalRef,
  };
  if (ext) out.extends = ext;
  return out;
}

function tableHandPins(x, twistDeg, halfSpan = 0.085) {
  // Compute uncrossed left/right hand offsets matching shoulder lateral axis for twistDeg.
  // At pitch=180, rotPitch flips local X while leaving Z unchanged; at twist=0 (facing +X),
  // anatomical left shoulder sits at -Z and right at +Z.
  const rad = ((twistDeg % 360) * Math.PI) / 180;
  const sinT = Math.sin(rad);
  const cosT = Math.cos(rad);
  // Left vector rotated by twist around +Y (Kohei right-handed convention): (-sinT, 0, -cosT)
  const lx = r3(-sinT * halfSpan);
  const lz = r3(-cosT * halfSpan);
  return {
    lHand: { anchor: 'vaultTable', offset: [lx, 0, lz], flat: true, surfaceNormal: [0, 1, 0] },
    rHand: { anchor: 'vaultTable', offset: [-lx, 0, -lz], flat: true, surfaceNormal: [0, 1, 0] },
  };
}

function landFeetPins(x, twistDeg, zSep = 0.028) {
  const rad = ((twistDeg % 360) * Math.PI) / 180;
  const sinT = Math.sin(rad);
  const cosT = Math.cos(rad);
  const lx = r3(-sinT * zSep);
  const lz = r3(-cosT * zSep);
  return {
    lFoot: { to: [r2(x + lx), MAT_Y, lz], flat: true, surfaceNormal: [0, 1, 0] },
    rFoot: { to: [r2(x - lx), MAT_Y, -lz], flat: true, surfaceNormal: [0, 1, 0] },
  };
}

function facingSignX(twistDeg) {
  const c = Math.cos(((twistDeg % 360) * Math.PI) / 180);
  if (Math.abs(c) < 0.25) return 0;
  return c > 0 ? 1 : -1;
}

function landingSegment(id, x, basePitch, twist, y = 0.88, leanDeg = 16) {
  // Snap base pitch to nearest upright multiple of 360°, then apply forward shoulder lean along facing direction.
  const base360 = Math.round(basePitch / 360) * 360;
  const pitch = base360 + facingSignX(twist) * leanDeg;
  return {
    type: 'StaticPhaseSegment',
    id,
    role: 'exit',
    emphasis: 'exit',
    pos: [r2(x), y, 0],
    pitch,
    twist,
    arch: -8,
    headTilt: 10,
    lSh: [118, 14, 0],
    rSh: [118, 14, 0],
    lElb: 8,
    rElb: 8,
    lHip: [34, 0, 0],
    rHip: [34, 0, 0],
    lKnee: 44,
    rKnee: 44,
    legsTogether: true,
    allowBentLegs: true,
    lFootFlat: true,
    rFootFlat: true,
    pins: landFeetPins(x, twist),
  };
}

function tuckPose(t, wrapping = false) {
  return {
    t: r3(t),
    arch: wrapping ? -30 : -28,
    headTilt: -14,
    lSh: wrapping ? [46, 12, 10] : [56, 14, 0],
    rSh: wrapping ? [46, 12, 10] : [56, 14, 0],
    lElb: wrapping ? 98 : 88,
    rElb: wrapping ? 98 : 88,
    lHip: [124, 0, 0],
    rHip: [124, 0, 0],
    lKnee: 120,
    rKnee: 120,
  };
}

function pikePose(t, hipDeg = 122, wrapping = false) {
  return {
    t: r3(t),
    arch: -24,
    headTilt: -16,
    lSh: wrapping ? [44, 10, 12] : [92, 10, 0],
    rSh: wrapping ? [44, 10, 12] : [92, 10, 0],
    lElb: wrapping ? 104 : 12,
    rElb: wrapping ? 104 : 12,
    lHip: [hipDeg, 0, 0],
    rHip: [hipDeg, 0, 0],
    lKnee: 0,
    rKnee: 0,
  };
}

function openOutPose(t, shape = 'tuck', dir = 'fwd') {
  if (shape === 'layout') {
    return {
      t: r3(t),
      arch: dir === 'fwd' ? 14 : -4,
      headTilt: 8,
      lSh: [128, 16, 0],
      rSh: [128, 16, 0],
      lElb: 8,
      rElb: 8,
      lHip: dir === 'fwd' ? [-8, 0, 0] : [14, 0, 0],
      rHip: dir === 'fwd' ? [-8, 0, 0] : [14, 0, 0],
      lKnee: 0,
      rKnee: 0,
    };
  }
  return {
    t: r3(t),
    arch: -8,
    headTilt: 8,
    lSh: [124, 18, 0],
    rSh: [124, 18, 0],
    lElb: 8,
    rElb: 8,
    lHip: [22, 0, 0],
    rHip: [22, 0, 0],
    lKnee: shape === 'tuck' ? 14 : 8,
    rKnee: shape === 'tuck' ? 14 : 8,
  };
}

function straightTwistPoses(tVals, totalTwist) {
  const n = tVals.length;
  return tVals.map((t, i) => {
    const isStart = i === 0;
    const isEnd = i === n - 1;
    const isTwisting = totalTwist > 0 && !isStart && !isEnd;
    if (isStart) {
      return {
        t: r3(t),
        arch: 18,
        headTilt: 10,
        lSh: [158, 12, 0],
        rSh: [158, 12, 0],
        lElb: 6,
        rElb: 6,
        lHip: [-10, 0, 0],
        rHip: [-10, 0, 0],
        lKnee: 0,
        rKnee: 0,
      };
    }
    if (isEnd) {
      return {
        t: r3(t),
        arch: 8,
        headTilt: 8,
        lSh: [126, 18, 0],
        rSh: [126, 18, 0],
        lElb: 8,
        rElb: 8,
        lHip: [12, 0, 0],
        rHip: [12, 0, 0],
        lKnee: 0,
        rKnee: 0,
      };
    }
    return {
      t: r3(t),
      arch: isTwisting ? 4 : 24,
      headTilt: isTwisting ? 6 : 12,
      lSh: isTwisting ? [32, -6, 16] : [144, 14, 0],
      rSh: isTwisting ? [32, -6, 16] : [144, 14, 0],
      lElb: isTwisting ? 108 : 6,
      rElb: isTwisting ? 108 : 6,
      lHip: isTwisting ? [-4, 0, 0] : [-14, 0, 0],
      rHip: isTwisting ? [-4, 0, 0] : [-14, 0, 0],
      lKnee: 0,
      rKnee: 0,
    };
  });
}

function roundOffSeg(id, x) {
  return {
    type: 'StaticPhaseSegment',
    id,
    role: 'entry',
    emphasis: 'entry',
    pos: [r2(x), 0.96, 0],
    pitch: -194,
    twist: 180,
    hipTwist: 18,
    shoulderTwist: -8,
    arch: 8,
    headTilt: 14,
    lSh: [176, 6, 0],
    rSh: [176, 6, 0],
    lElb: 0,
    rElb: 0,
    lHip: [-16, 14, 0],
    rHip: [18, 12, 0],
    lKnee: 0,
    rKnee: 0,
    legsTogether: false,
    handFlat: true,
    straightArms: 'up',
    anchor: { joint: 'handsMid', to: [r2(x), 0, 0] },
    pins: {
      lHand: { pos: [r2(x), 0, 0.08], flat: true, surfaceNormal: [0, 1, 0] },
      rHand: { pos: [r2(x), 0, -0.08], flat: true, surfaceNormal: [0, 1, 0] },
    },
  };
}

function boardTakeoffSeg(id, x, twist = 180, pitch = -14) {
  return {
    type: 'StaticPhaseSegment',
    id,
    role: 'setup',
    emphasis: 'setup',
    pos: [r2(x), 1.06, 0],
    pitch,
    twist,
    arch: twist === 180 && pitch > 0 ? 14 : -6,
    headTilt: 8,
    lSh: [158, 10, 0],
    rSh: [158, 10, 0],
    lElb: 6,
    rElb: 6,
    lHip: [18, 0, 0],
    rHip: [18, 0, 0],
    lKnee: 16,
    rKnee: 16,
    legsTogether: true,
    allowBentLegs: true,
    lFootFlat: true,
    rFootFlat: true,
    anchor: { joint: 'feetMid', to: 'springboard' },
  };
}

// ============================================================
// Group A: Handspring Double Saltos (MAG Gr.2: 225,226,228,231,232)
// ============================================================
function buildHandspringDouble({ id, shape, twistDeg = 0, label = null, midTwist = false }) {
  const isTuck = shape === 'tuck';
  const endX = twistDeg > 0 ? 7.35 : 7.15;
  const landX = r2(endX + 0.38);
  const tValues = [0.10, 0.24, 0.465, 0.635, 0.785, 0.905];
  const isPikeTwist = !isTuck && twistDeg > 0;
  const keyPoses = tValues.map((t, i) => {
    if (isPikeTwist) {
      // Twist strictly AFTER opening out from the pike (P3-P6 pure pike, P7-P8 open straight twist).
      if (i <= 3) return pikePose(t, i === 0 ? 106 : 124, false);
      return {
        t: r3(t),
        arch: 4,
        headTilt: 8,
        lSh: i === 4 ? [36, -6, 16] : [118, 18, 0],
        rSh: i === 4 ? [36, -6, 16] : [118, 18, 0],
        lElb: i === 4 ? 102 : 20,
        rElb: i === 4 ? 102 : 20,
        lHip: [i === 4 ? 12 : 6, 0, 0],
        rHip: [i === 4 ? 12 : 6, 0, 0],
        lKnee: 0,
        rKnee: 0,
      };
    }
    if (i === 5) return openOutPose(t, shape, 'fwd');
    if (midTwist) {
      // 228: 1st fwd tuck, mid-flight 1/2 twist around i=2..3, 2nd bwd tuck
      const isTw = i === 2 || i === 3;
      return tuckPose(t, isTw);
    }
    const isLateWrap = twistDeg > 0 && (i === 3 || i === 4);
    return isTuck ? tuckPose(t, isLateWrap) : pikePose(t, i === 0 ? 106 : 124, isLateWrap);
  });

  const postSeg = {
    type: 'ParabolicFlightSegment',
    id: 'hs_double_post',
    startPos: [0.35, 2.38, 0],
    endPos: [endX, 1.02, 0],
    apexY: 4.18,
    direction: 'CW',
    startPitch: 196,
    somersaultDeg: 896,
    pitchCurve: 'linear',
    startTwist: 0,
    twistDeg,
    twistStartT: midTwist ? 0.38 : isPikeTwist ? 0.70 : twistDeg > 0 ? 0.56 : 0,
    twistEndT: midTwist ? 0.62 : isPikeTwist ? 0.94 : twistDeg > 0 ? 0.90 : 0,
    tValues,
    legsTogether: true,
    keyPoses,
  };

  const landPitch = 1080;
  const arrows = [];
  if (label) {
    arrows.push({
      id: 'tw_off',
      type: 'twistArrow',
      phase: midTwist ? 6 : 7,
      turns: label,
      dir: 1,
      radius: 0.26,
      labelOffset: 'auto',
    });
  }

  return {
    ...metaBase(id, 'vt_handspring_v3'),
    rig: {
      type: 'VT',
      springboardX: -2.05,
      tableX: -0.32,
      tableY: 1.35,
      matStart: 0.85,
      matEnd: r2(landX + 0.55),
    },
    camera: { yaw: 5, pitch: 2, scale: 50 },
    segments: [
      {
        type: 'VaultEntrySegment',
        id: 'hs_entry',
        entryStyle: 'handspring',
        preFlightX: -1.36,
        preFlightY: 2.02,
        blockPitch: 186,
      },
      postSeg,
      landingSegment('land', landX, landPitch, twistDeg),
    ],
    arrows,
  };
}

// ============================================================
// Group B: Tsukahara Double Saltos (MAG Gr.3: 319,320,321)
// ============================================================
function buildTsukaharaDouble({ id, shape, twistDeg = 0, label = null }) {
  const isTuck = shape === 'tuck';
  const endX = twistDeg > 0 ? 5.95 : 5.35;
  const landX = r2(endX + 0.36);
  const tValues = [0.13, 0.27, 0.42, 0.57, 0.72, 0.87];
  const keyPoses = tValues.map((t, i) => {
    if (i === 5) return openOutPose(t, shape, 'bwd');
    const isTw = twistDeg > 0 && (i === 3 || i === 4);
    return isTuck ? tuckPose(t, isTw) : pikePose(t, i === 0 ? 108 : 124, isTw);
  });

  const arrows = [
    {
      id: 'tw_entry',
      type: 'twistArrow',
      phase: 3,
      turns: '¼',
      dir: 1,
      radius: 0.24,
      labelOffset: 'auto',
    },
  ];
  if (label) {
    arrows.push({
      id: 'tw_off',
      type: 'twistArrow',
      phase: 7,
      turns: label,
      dir: 1,
      radius: 0.26,
      labelOffset: 'auto',
    });
  }

  return {
    ...metaBase(id, 'vt_tsukahara_v3'),
    rig: {
      type: 'VT',
      springboardX: -2.2,
      tableX: -0.25,
      tableY: 1.35,
      matStart: 0.95,
      matEnd: r2(landX + 0.55),
    },
    camera: { yaw: 5, pitch: 2, scale: 52 },
    segments: [
      {
        type: 'VaultEntrySegment',
        id: 'tsuk_entry',
        entryStyle: 'tsukahara',
        preFlightX: -1.68,
        preFlightY: 2.02,
        blockPitch: 176,
      },
      {
        type: 'ParabolicFlightSegment',
        id: 'tsuk_double_post',
        startPos: [0.32, 2.38, 0],
        endPos: [endX, 1.02, 0],
        apexY: 3.92,
        direction: 'CW',
        startPitch: 184,
        somersaultDeg: 896,
        pitchCurve: 'linear',
        startTwist: 180,
        twistDeg,
        twistStartT: twistDeg > 0 ? 0.50 : 0,
        twistEndT: twistDeg > 0 ? 0.88 : 0,
        tValues,
        legsTogether: true,
        keyPoses,
      },
      landingSegment('land', landX, 1080 - 12, 180 + twistDeg),
    ],
    arrows,
  };
}

// ============================================================
// Group C: Round-Off 1/2 Handspring Fwd Saltos (MAG Gr.4: 413-420)
// ============================================================
function buildRoHalfHsFwd({ id, shape, twistDeg = 0, label = '½' }) {
  const isPikeTwist = shape === 'pike' && twistDeg > 0;
  const nFrames = isPikeTwist ? 4 : twistDeg <= 180 ? 3 : twistDeg <= 360 ? 4 : twistDeg <= 540 ? 5 : twistDeg <= 720 ? 6 : 8;
  const tValues = isPikeTwist
    ? [0.20, 0.42, 0.64, 0.84]
    : Array.from({ length: nFrames }, (_, i) => r3((i + 1) / (nFrames + 1)));
  const endX = r2(3.45 + nFrames * 0.62);
  const landX = r2(endX + 0.36);
  const apexY = r2(3.32 + Math.max(0, nFrames - 3) * 0.24);

  let keyPoses;
  if (shape === 'tuck') {
    keyPoses = tValues.map((t, i) => (i === nFrames - 1 ? openOutPose(t, 'tuck', 'fwd') : tuckPose(t, i >= 1 && twistDeg > 0)));
  } else if (isPikeTwist) {
    // Pure pike first (P4, P5), then open out straight & twist (P6, P7).
    keyPoses = [
      pikePose(tValues[0], 122, false),
      pikePose(tValues[1], 128, false),
      {
        t: tValues[2],
        arch: 4,
        headTilt: 6,
        lSh: [34, -6, 16],
        rSh: [34, -6, 16],
        lElb: 102,
        rElb: 102,
        lHip: [12, 0, 0],
        rHip: [12, 0, 0],
        lKnee: 0,
        rKnee: 0,
      },
      {
        t: tValues[3],
        arch: 4,
        headTilt: 8,
        lSh: [118, 18, 0],
        rSh: [118, 18, 0],
        lElb: 20,
        rElb: 20,
        lHip: [6, 0, 0],
        rHip: [6, 0, 0],
        lKnee: 0,
        rKnee: 0,
      },
    ];
  } else if (shape === 'pike') {
    keyPoses = tValues.map((t, i) => (i === nFrames - 1 ? openOutPose(t, 'pike', 'fwd') : pikePose(t, 122, false)));
  } else {
    keyPoses = straightTwistPoses(tValues, twistDeg);
  }

  return {
    ...metaBase(id, 'vt_handspring_v3'),
    rig: {
      type: 'VT',
      springboardX: -2.35,
      tableX: -0.25,
      tableY: 1.35,
      matStart: 0.9,
      matEnd: r2(landX + 0.55),
    },
    camera: { yaw: 5, pitch: 2, scale: Math.max(40, Math.round(62 - (nFrames - 3) * 5.2)) },
    segments: [
      roundOffSeg('ro_runway', -3.18),
      boardTakeoffSeg('board', -2.35, 180, -14),
      {
        type: 'StaticPhaseSegment',
        id: 'pre_half',
        role: 'setup',
        emphasis: 'setup',
        pos: [-1.38, 1.88, 0],
        pitch: 56,
        twist: 90,
        activeTwistDeg: -90,
        arch: 8,
        headTilt: 8,
        lSh: [164, 16, 0],
        rSh: [164, 16, 0],
        lElb: 6,
        rElb: 6,
        lHip: [-4, 0, 0],
        rHip: [-4, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
      },
      {
        type: 'StaticPhaseSegment',
        id: 'block',
        role: 'core',
        emphasis: 'core',
        pos: [-0.22, 2.34, 0],
        pitch: 176,
        twist: 0,
        activeTwistDeg: -90,
        arch: 6,
        headTilt: 10,
        lSh: [174, 6, 0],
        rSh: [174, 6, 0],
        lElb: 0,
        rElb: 0,
        lHip: [-4, 0, 0],
        rHip: [-4, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
        handFlat: true,
        straightArms: 'up',
        pins: tableHandPins(-0.22, 0, 0.09),
      },
      {
        type: 'ParabolicFlightSegment',
        id: 'fwd_salto_post',
        startPos: [0.38, 2.38, 0],
        endPos: [endX, 1.04, 0],
        apexY,
        direction: 'CW',
        startPitch: 194,
        somersaultDeg: 526,
        pitchCurve: 'linear',
        startTwist: 0,
        twistDeg,
        twistStartT: isPikeTwist ? 0.48 : 0.08,
        twistEndT: isPikeTwist ? 0.90 : 0.92,
        tValues,
        legsTogether: true,
        keyPoses,
      },
      landingSegment('land', landX, 720, twistDeg),
    ],
    arrows: [
      { id: 'tw_pre', type: 'twistArrow', phase: 2, turns: '½', dir: -1, radius: 0.26, labelOffset: 'auto' },
      { id: 'tw_post', type: 'twistArrow', phase: isPikeTwist ? 6 : 4 + Math.max(1, Math.floor(nFrames / 2)), turns: label, dir: 1, radius: 0.26, labelOffset: 'auto' },
    ],
  };
}

// ============================================================
// Group D: Yurchenko Double Salto (MAG Gr.5: 519)
// ============================================================
function buildYurchenkoDoubleTucked(id) {
  const tValues = [0.14, 0.29, 0.44, 0.59, 0.74, 0.89];
  const keyPoses = tValues.map((t, i) => (i === 5 ? openOutPose(t, 'tuck', 'bwd') : tuckPose(t, false)));
  return {
    ...metaBase(id, 'vt_yurchenko_v3'),
    rig: {
      type: 'VT',
      floorY: 0,
      springboardX: -2.08,
      tableX: -0.32,
      tableY: 1.35,
      matStart: 0.62,
      matEnd: 5.95,
    },
    camera: { yaw: 5, pitch: 0, scale: 56 },
    segments: [
      {
        type: 'VaultEntrySegment',
        id: 'yurchenko_entry',
        entryStyle: 'yurchenko',
        roundOffX: -3.28,
        flicFlacX: -1.36,
        flicFlacY: 1.98,
        blockPitch: 164,
        emphasis: ['entry', 'setup', 'setup', 'core'],
      },
      {
        type: 'ParabolicFlightSegment',
        id: 'double_tuck_post',
        endPos: [5.22, 0.98, 0],
        apexY: 3.92,
        direction: 'CW',
        somersaultDeg: 896,
        pitchCurve: 'linear',
        twistDeg: 0,
        legsTogether: true,
        tValues,
        keyPoses,
      },
      landingSegment('land', 5.56, 1080 - 12, 180),
    ],
    arrows: [],
  };
}

// ============================================================
// Group E: Handspring 1/2 & 1/1 Turn On (WAG Gr.1-2)
// ============================================================
function buildHsTurnOn({ id, entryTurns, offType, offTwist = 0, offLabel = null }) {
  const isFullOn = entryTurns === 360;
  const entryLabel = isFullOn ? '1/1' : '½';
  const entrySegs = [];

  if (!isFullOn) {
    entrySegs.push(
      boardTakeoffSeg('board', -2.32, 0, 14),
      {
        type: 'StaticPhaseSegment',
        id: 'pre_twist_1',
        role: 'setup',
        emphasis: 'setup',
        pos: [-1.36, 1.84, 0],
        pitch: 66,
        twist: 90,
        activeTwistDeg: 90,
        arch: 8,
        headTilt: 8,
        lSh: [164, 14, 0],
        rSh: [164, 14, 0],
        lElb: 4,
        rElb: 4,
        lHip: [-4, 0, 0],
        rHip: [-4, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
      },
      {
        type: 'StaticPhaseSegment',
        id: 'block',
        role: 'core',
        emphasis: 'core',
        pos: [-0.26, 2.24, 0],
        pitch: 176,
        twist: 180,
        activeTwistDeg: 90,
        arch: 6,
        headTilt: 10,
        lSh: [174, 6, 0],
        rSh: [174, 6, 0],
        lElb: 0,
        rElb: 0,
        lHip: [-4, 0, 0],
        rHip: [-4, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
        handFlat: true,
        straightArms: 'up',
        pins: tableHandPins(-0.26, 180, 0.085),
      },
    );
  } else {
    entrySegs.push(
      boardTakeoffSeg('board', -3.05, 0, 14),
      {
        type: 'StaticPhaseSegment',
        id: 'pre_twist_1',
        role: 'setup',
        emphasis: 'setup',
        pos: [-2.12, 1.72, 0],
        pitch: 56,
        twist: 120,
        activeTwistDeg: 120,
        arch: 8,
        headTilt: 8,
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
      {
        type: 'StaticPhaseSegment',
        id: 'pre_twist_2',
        role: 'setup',
        emphasis: 'setup',
        pos: [-1.18, 2.18, 0],
        pitch: 118,
        twist: 240,
        activeTwistDeg: 120,
        arch: 6,
        headTilt: 8,
        lSh: [168, 10, 0],
        rSh: [168, 10, 0],
        lElb: 4,
        rElb: 4,
        lHip: [-4, 0, 0],
        rHip: [-4, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
      },
      {
        type: 'StaticPhaseSegment',
        id: 'block',
        role: 'core',
        emphasis: 'core',
        pos: [-0.26, 2.24, 0],
        pitch: 176,
        twist: 360,
        activeTwistDeg: 120,
        arch: 6,
        headTilt: 10,
        lSh: [174, 6, 0],
        rSh: [174, 6, 0],
        lElb: 0,
        rElb: 0,
        lHip: [-4, 0, 0],
        rHip: [-4, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
        handFlat: true,
        straightArms: 'up',
        pins: tableHandPins(-0.26, 360, 0.085),
      },
    );
  }

  const blockPhaseIdx = entrySegs.length - 1;
  const isSalto = offType === 'tuck' || offType === 'pike';
  const nFrames = isSalto ? 4 : offTwist >= 540 ? 5 : offTwist >= 360 ? 4 : offTwist >= 180 ? 3 : 2;
  const tValues = Array.from({ length: nFrames }, (_, i) => r3((i + 1) / (nFrames + 1)));
  const endX = r2(isSalto ? 4.15 : 2.95 + nFrames * 0.52);
  const landX = r2(endX + 0.36);
  const apexY = isSalto ? 3.55 : r2(2.88 + Math.max(0, nFrames - 2) * 0.24);
  const somersaultDeg = isSalto ? 526 : 168;
  const endTwist = entryTurns + offTwist;
  const landPitch = isSalto ? 732 : 348;

  let keyPoses;
  if (offType === 'tuck') {
    keyPoses = tValues.map((t, i) => (i === nFrames - 1 ? openOutPose(t, 'tuck', 'fwd') : tuckPose(t, false)));
  } else if (offType === 'pike') {
    keyPoses = tValues.map((t, i) => (i === nFrames - 1 ? openOutPose(t, 'pike', 'fwd') : pikePose(t, 124, false)));
  } else {
    keyPoses = straightTwistPoses(tValues, offTwist);
  }

  const arrows = [
    {
      id: 'tw_on',
      type: 'twistArrow',
      phase: 1,
      turns: entryLabel,
      dir: 1,
      radius: 0.25,
      labelOffset: 'auto',
    },
  ];
  if (offLabel) {
    arrows.push({
      id: 'tw_off',
      type: 'twistArrow',
      phase: blockPhaseIdx + Math.max(1, Math.ceil(nFrames / 2)),
      turns: offLabel,
      dir: 1,
      radius: 0.25,
      labelOffset: 'auto',
    });
  }

  return {
    ...metaBase(id, 'vt_handspring_v3'),
    rig: {
      type: 'VT',
      floorY: 0,
      springboardX: isFullOn ? -3.05 : -2.32,
      tableX: -0.26,
      tableY: 1.25,
      matStart: 0.72,
      matEnd: r2(landX + 0.55),
    },
    camera: { yaw: 5, pitch: 2, scale: isFullOn ? 50 : Math.max(48, 66 - nFrames * 3) },
    segments: [
      ...entrySegs,
      {
        type: 'ParabolicFlightSegment',
        id: 'post_flight',
        startPos: [0.32, 2.30, 0],
        endPos: [endX, 1.02, 0],
        apexY,
        direction: 'CW',
        startPitch: 184,
        somersaultDeg,
        pitchCurve: 'linear',
        startTwist: entryTurns,
        twistDeg: offTwist,
        twistStartT: offTwist > 0 ? 0.14 : 0,
        twistEndT: offTwist > 0 ? 0.88 : 0,
        tValues,
        legsTogether: true,
        keyPoses,
      },
      landingSegment('land', landX, landPitch, endTwist),
    ],
    arrows,
  };
}

// ============================================================
// Group F: Round-Off Flic-Flac 3/4 Turn (270°) On (WAG Gr.4)
// ============================================================
function buildYurchenko3QuarterOn({ id, shape, extraTwist = 0, offLabel = null }) {
  // Entry: RO (180) -> board (180) -> flic_1 (315) -> table_block (450, +270° turn on)
  // Post: +90° settling into backward salto plane (540 ≡ 180 facing table) + extraTwist
  const totalPostTwist = 90 + extraTwist;
  const nFrames = extraTwist >= 360 ? 5 : extraTwist >= 180 ? 4 : 3;
  const tValues = Array.from({ length: nFrames }, (_, i) => r3((i + 1) / (nFrames + 1)));
  const endX = r2(3.65 + (nFrames - 3) * 0.65);
  const landX = r2(endX + 0.38);
  const apexY = r2(3.45 + (shape === 'layout' ? 0.18 : 0) + (nFrames - 3) * 0.22);

  let keyPoses;
  if (shape === 'tuck') {
    keyPoses = tValues.map((t, i) => (i === nFrames - 1 ? openOutPose(t, 'tuck', 'bwd') : tuckPose(t, extraTwist > 0 && i >= 1)));
  } else if (shape === 'pike') {
    keyPoses = tValues.map((t, i) => (i === nFrames - 1 ? openOutPose(t, 'pike', 'bwd') : pikePose(t, 122, false)));
  } else {
    keyPoses = straightTwistPoses(tValues, extraTwist);
  }

  const arrows = [
    {
      id: 'tw_on',
      type: 'twistArrow',
      phase: 2,
      turns: '270°',
      dir: 1,
      radius: 0.26,
      labelOffset: [0.1, -0.78],
    },
  ];
  if (offLabel) {
    arrows.push({
      id: 'tw_off',
      type: 'twistArrow',
      phase: 4 + Math.max(1, Math.floor(nFrames / 2)),
      turns: offLabel,
      dir: 1,
      radius: 0.25,
      labelOffset: 'auto',
    });
  }

  return {
    ...metaBase(id, 'vt_yurchenko_v3'),
    rig: {
      type: 'VT',
      floorY: 0,
      springboardX: -2.95,
      tableX: -0.26,
      tableY: 1.25,
      matStart: 0.72,
      matEnd: r2(landX + 0.55),
    },
    camera: { yaw: 5, pitch: 2, scale: Math.max(44, Math.round(52 - (nFrames - 3) * 4)) },
    segments: [
      roundOffSeg('roundoff_hs', -4.08),
      boardTakeoffSeg('board_takeoff', -2.95, 180, 18),
      {
        type: 'StaticPhaseSegment',
        id: 'flic_twist_1',
        role: 'setup',
        emphasis: 'setup',
        pos: [-1.72, 1.88, 0],
        pitch: 92,
        twist: 315,
        activeTwistDeg: 135,
        arch: 8,
        headTilt: 10,
        lSh: [168, 8, 0],
        rSh: [168, 8, 0],
        lElb: 4,
        rElb: 4,
        lHip: [-6, 0, 0],
        rHip: [-6, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
      },
      {
        type: 'StaticPhaseSegment',
        id: 'table_block',
        role: 'core',
        emphasis: 'core',
        pos: [-0.46, 2.18, 0],
        pitch: 160,
        twist: 450,
        activeTwistDeg: 135,
        arch: 4,
        headTilt: 8,
        lSh: [170, 6, 0],
        rSh: [170, 6, 0],
        lElb: 0,
        rElb: 0,
        lHip: [-4, 0, 0],
        rHip: [-4, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
        handFlat: true,
        anchor: { joint: 'handsMid', to: 'vaultTable', offset: [0, 0, 0] },
      },
      {
        type: 'ParabolicFlightSegment',
        id: 'bwd_salto_post',
        startPos: [0.30, 2.28, 0],
        endPos: [endX, 1.02, 0],
        apexY,
        direction: 'CW',
        startPitch: 174,
        somersaultDeg: 534,
        pitchCurve: 'linear',
        startTwist: 450,
        twistDeg: totalPostTwist,
        twistStartT: 0.12,
        twistEndT: 0.88,
        tValues,
        legsTogether: true,
        keyPoses,
      },
      landingSegment('land', landX, 708, 450 + totalPostTwist),
    ],
    arrows,
  };
}

// ============================================================
// Group G: Cuervo 2-Row Variations (WAG Gr.5: 5.11, 5.21)
// Reuses partner logic of MAG 413/414 + 2nd variation row per CoP p.16-17
// ============================================================
function buildCuervoTwoRow({ id, shape }) {
  const isTuck = shape === 'tuck';
  const tValues = [0.22, 0.48, 0.78];
  const commonRig = {
    type: 'VT',
    floorY: 0,
    springboardX: -2.42,
    tableX: -0.26,
    tableY: 1.25,
    matStart: 0.72,
    matEnd: 4.65,
  };
  const commonEntry = [
    roundOffSeg('roundoff_hs', -3.58),
    boardTakeoffSeg('board_takeoff', -2.42, 180, 18),
    {
      type: 'StaticPhaseSegment',
      id: 'flic_half',
      role: 'setup',
      emphasis: 'setup',
      pos: [-1.36, 1.56, 0],
      pitch: 56,
      twist: 90,
      activeTwistDeg: -90,
      arch: 8,
      headTilt: 8,
      lSh: [168, 8, 0],
      rSh: [168, 8, 0],
      lElb: 4,
      rElb: 4,
      lHip: [-6, 0, 0],
      rHip: [-6, 0, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: true,
    },
    {
      type: 'StaticPhaseSegment',
      id: 'table_block',
      role: 'core',
      emphasis: 'core',
      pos: [-0.26, 2.21, 0],
      pitch: 174,
      twist: 0,
      activeTwistDeg: -90,
      arch: 6,
      headTilt: 10,
      lSh: [172, 6, 0],
      rSh: [172, 6, 0],
      lElb: 0,
      rElb: 0,
      lHip: [-4, 0, 0],
      rHip: [-4, 0, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: true,
      handFlat: true,
      straightArms: 'up',
      pins: tableHandPins(-0.26, 0, 0.08),
    },
  ];

  // Row 1: fwd salto with late 1/2 twist (0 -> 180)
  // For piked vault (5.21), keep pure pike first (P4-P5) and twist strictly AFTER opening (P6-P7).
  const r1TValues = isTuck ? tValues : [0.20, 0.42, 0.64, 0.84];
  const r1KeyPoses = isTuck
    ? tValues.map((t, i) => (i === 2 ? openOutPose(t, shape, 'fwd') : tuckPose(t, i === 1)))
    : [
        pikePose(r1TValues[0], 122, false),
        pikePose(r1TValues[1], 128, false),
        {
          t: r1TValues[2],
          arch: 4,
          headTilt: 6,
          lSh: [34, -6, 16],
          rSh: [34, -6, 16],
          lElb: 102,
          rElb: 102,
          lHip: [12, 0, 0],
          rHip: [12, 0, 0],
          lKnee: 0,
          rKnee: 0,
        },
        {
          t: r1TValues[3],
          arch: 4,
          headTilt: 8,
          lSh: [118, 18, 0],
          rSh: [118, 18, 0],
          lElb: 20,
          rElb: 20,
          lHip: [6, 0, 0],
          rHip: [6, 0, 0],
          lKnee: 0,
          rKnee: 0,
        },
      ];
  const r1EndX = isTuck ? 3.85 : 4.45;
  const r1LandX = isTuck ? 4.18 : 4.78;
  const row1 = {
    id: 'row1_fwd_half',
    rig: { ...commonRig, matEnd: isTuck ? 4.65 : 5.25 },
    camera: { yaw: 5, pitch: 2, scale: isTuck ? 56 : 52 },
    segments: [
      ...commonEntry,
      {
        type: 'ParabolicFlightSegment',
        id: 'fwd_salto_half',
        startPos: [0.32, 2.30, 0],
        endPos: [r1EndX, 1.02, 0],
        apexY: isTuck ? 3.42 : 3.56,
        direction: 'CW',
        startPitch: 192,
        somersaultDeg: 528,
        pitchCurve: 'linear',
        startTwist: 0,
        twistDeg: 180,
        twistStartT: isTuck ? 0.42 : 0.48,
        twistEndT: isTuck ? 0.88 : 0.90,
        tValues: r1TValues,
        legsTogether: true,
        keyPoses: r1KeyPoses,
      },
      landingSegment('land1', r1LandX, 720, 180),
    ],
    arrows: [
      { id: 'tw_on_1', type: 'twistArrow', phase: 2, turns: '½', dir: -1, radius: 0.25, labelOffset: 'auto' },
      { id: 'tw_off_1', type: 'twistArrow', phase: isTuck ? 5 : 6, turns: '½', dir: 1, radius: 0.25, labelOffset: 'auto' },
    ],
  };

  // Row 2: early 1/2 turn off table (0 -> 180) + bwd salto off
  // For piked vault (5.21), complete the 1/2 turn straight (P4) BEFORE entering the pure pike (P5-P6).
  const r2TValues = isTuck ? tValues : [0.20, 0.44, 0.66, 0.85];
  const r2KeyPoses = isTuck
    ? tValues.map((t, i) => (i === 2 ? openOutPose(t, shape, 'bwd') : tuckPose(t, i === 0)))
    : [
        {
          t: r2TValues[0],
          arch: 4,
          headTilt: 8,
          lSh: [34, -6, 16],
          rSh: [34, -6, 16],
          lElb: 102,
          rElb: 102,
          lHip: [4, 0, 0],
          rHip: [4, 0, 0],
          lKnee: 0,
          rKnee: 0,
        },
        pikePose(r2TValues[1], 124, false),
        pikePose(r2TValues[2], 128, false),
        openOutPose(r2TValues[3], 'pike', 'bwd'),
      ];
  const row2 = {
    id: 'row2_half_bwd',
    rig: { ...commonRig, matEnd: isTuck ? 4.65 : 5.25 },
    camera: { yaw: 5, pitch: 2, scale: isTuck ? 56 : 52 },
    segments: [
      ...commonEntry,
      {
        type: 'ParabolicFlightSegment',
        id: 'half_turn_bwd_salto',
        startPos: [0.32, 2.30, 0],
        endPos: [r1EndX, 1.02, 0],
        apexY: isTuck ? 3.42 : 3.56,
        direction: 'CW',
        startPitch: 192,
        somersaultDeg: 528,
        pitchCurve: 'linear',
        startTwist: 0,
        twistDeg: 180,
        twistStartT: isTuck ? 0.06 : 0.04,
        twistEndT: isTuck ? 0.36 : 0.30,
        tValues: r2TValues,
        legsTogether: true,
        keyPoses: r2KeyPoses,
      },
      landingSegment('land2', r1LandX, 720, 180),
    ],
    arrows: [
      { id: 'tw_on_2', type: 'twistArrow', phase: 2, turns: '½', dir: -1, radius: 0.25, labelOffset: 'auto' },
      { id: 'tw_off_2', type: 'twistArrow', phase: 4, turns: '½', dir: 1, radius: 0.25, labelOffset: 'auto' },
    ],
  };

  return {
    ...metaBase(id),
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [row1, row2],
  };
}

const specs = [
  // Group A — Handspring double saltos (MAG Gr.2)
  buildHandspringDouble({ id: 'cop-mag-VT-225', shape: 'tuck', twistDeg: 0 }),
  buildHandspringDouble({ id: 'cop-mag-VT-226', shape: 'tuck', twistDeg: 180, label: '½' }),
  buildHandspringDouble({ id: 'cop-mag-VT-228', shape: 'tuck', twistDeg: 180, label: '½', midTwist: true }),
  buildHandspringDouble({ id: 'cop-mag-VT-231', shape: 'pike', twistDeg: 0 }),
  buildHandspringDouble({ id: 'cop-mag-VT-232', shape: 'pike', twistDeg: 180, label: '½' }),

  // Group B — Tsukahara double saltos (MAG Gr.3)
  buildTsukaharaDouble({ id: 'cop-mag-VT-319', shape: 'tuck', twistDeg: 0 }),
  buildTsukaharaDouble({ id: 'cop-mag-VT-320', shape: 'pike', twistDeg: 0 }),
  buildTsukaharaDouble({ id: 'cop-mag-VT-321', shape: 'tuck', twistDeg: 360, label: '1/1' }),

  // Group C — RO 1/2 Handspring forward saltos (MAG Gr.4)
  buildRoHalfHsFwd({ id: 'cop-mag-VT-413', shape: 'tuck', twistDeg: 180, label: '½' }),
  buildRoHalfHsFwd({ id: 'cop-mag-VT-414', shape: 'pike', twistDeg: 180, label: '½' }),
  buildRoHalfHsFwd({ id: 'cop-mag-VT-415', shape: 'layout', twistDeg: 180, label: '½' }),
  buildRoHalfHsFwd({ id: 'cop-mag-VT-416', shape: 'layout', twistDeg: 360, label: '1/1' }),
  buildRoHalfHsFwd({ id: 'cop-mag-VT-417', shape: 'layout', twistDeg: 540, label: '3/2' }),
  buildRoHalfHsFwd({ id: 'cop-mag-VT-419', shape: 'layout', twistDeg: 720, label: '2/1' }),
  buildRoHalfHsFwd({ id: 'cop-mag-VT-420', shape: 'layout', twistDeg: 900, label: '5/2' }),

  // Group D — Yurchenko double salto (MAG Gr.5)
  buildYurchenkoDoubleTucked('cop-mag-VT-519'),

  // Group E — Handspring 1/2 & 1/1 turn on (WAG Gr.1-2)
  buildHsTurnOn({ id: 'cop-wag-VT-1.20', entryTurns: 180, offType: 'repulsion', offTwist: 0 }),
  buildHsTurnOn({ id: 'cop-wag-VT-1.21', entryTurns: 180, offType: 'repulsion', offTwist: 180, offLabel: '½' }),
  buildHsTurnOn({ id: 'cop-wag-VT-1.22', entryTurns: 180, offType: 'repulsion', offTwist: 360, offLabel: '1/1' }),
  buildHsTurnOn({ id: 'cop-wag-VT-1.23', entryTurns: 180, offType: 'repulsion', offTwist: 540, offLabel: '3/2' }),
  buildHsTurnOn({ id: 'cop-wag-VT-1.30', entryTurns: 360, offType: 'repulsion', offTwist: 0 }),
  buildHsTurnOn({ id: 'cop-wag-VT-1.31', entryTurns: 360, offType: 'repulsion', offTwist: 360, offLabel: '1/1' }),
  buildHsTurnOn({ id: 'cop-wag-VT-2.40', entryTurns: 360, offType: 'tuck', offTwist: 0 }),
  buildHsTurnOn({ id: 'cop-wag-VT-2.41', entryTurns: 360, offType: 'pike', offTwist: 0 }),

  // Group F — RO flic-flac 3/4 turn (270°) on (WAG Gr.4)
  buildYurchenko3QuarterOn({ id: 'cop-wag-VT-4.40', shape: 'tuck', extraTwist: 0 }),
  buildYurchenko3QuarterOn({ id: 'cop-wag-VT-4.41', shape: 'tuck', extraTwist: 180, offLabel: '½' }),
  buildYurchenko3QuarterOn({ id: 'cop-wag-VT-4.42', shape: 'tuck', extraTwist: 360, offLabel: '1/1' }),
  buildYurchenko3QuarterOn({ id: 'cop-wag-VT-4.50', shape: 'pike', extraTwist: 0 }),
  buildYurchenko3QuarterOn({ id: 'cop-wag-VT-4.51', shape: 'layout', extraTwist: 0 }),
  buildYurchenko3QuarterOn({ id: 'cop-wag-VT-4.52', shape: 'layout', extraTwist: 180, offLabel: '½' }),
  buildYurchenko3QuarterOn({ id: 'cop-wag-VT-4.53', shape: 'layout', extraTwist: 360, offLabel: '1/1' }),

  // Group G — Cuervo 2-row variations (WAG Gr.5)
  buildCuervoTwoRow({ id: 'cop-wag-VT-5.11', shape: 'tuck' }),
  buildCuervoTwoRow({ id: 'cop-wag-VT-5.21', shape: 'pike' }),
];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

let count = 0;
for (const spec of specs) {
  if (isSample && !SAMPLE_IDS.has(spec.id)) continue;
  fs.writeFileSync(path.join(outDir, `${spec.id}.json`), JSON.stringify(spec, null, 2) + '\n', 'utf8');
  count++;
}

console.log(`Emitted ${count} VT skill JSONs to ${path.relative(rootDir, outDir)}${isSample ? ' (sample mode)' : ''}.`);
