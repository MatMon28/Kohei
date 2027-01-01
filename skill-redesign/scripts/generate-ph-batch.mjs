import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const targetMeta = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src/kohei/target-metadata.json'), 'utf8'),
);
const metaById = new Map(targetMeta.map((m) => [m.id, m]));

const TARGET_DIR_NAME = 'ph_lib_30';
const OUT_DIR = path.join(rootDir, 'src/kohei/skills', TARGET_DIR_NAME);

// Helper: evenly spaced stations centered at 0
function makeStations(count, spacing = 1.80) {
  const half = (count - 1) / 2;
  return Array.from({ length: count }, (_, i) => Number(((i - half) * spacing).toFixed(2)));
}

// Helper: continuous-strip PH rig with generous end leather padding so end-zone hands sit cleanly on the horse
function makeStripRig(count, {
  spacing = 1.80,
  pommelHalfGap = 0.22,
  pommelOffsets = undefined,
  bodyHeight = 0.18,
  showStubLegs = false,
  stripPadLeft = 0.96,
  stripPadRight = 0.96,
  leatherEndOffset = 0.26,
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

// Verified anatomically lower support-hand & uncrossed upper free-arm lookup for PH 1-hand poses.
// CRITICAL: In side flanks, the LOWER shoulder supports straight down on the pommel/leather,
// while the UPPER shoulder extends cleanly along the upper hip/thigh (zero arm crossing, tall shoulders).
const SINGLE_HAND_POSE_META = {
  // Side support flanks (facing viewer, twist=90)
  ph_side_flank_r: {
    sup: 'rHand', supShKey: 'rSh', supSh: [-80, 10, 0],
    freeShKey: 'lSh', freeSh: [0, -52, 0],
    alwaysOverrides: { pitch: -82 },
  },
  ph_side_flank_l: {
    sup: 'lHand', supShKey: 'lSh', supSh: [-80, 10, 0],
    freeShKey: 'rSh', freeSh: [0, -52, 0],
    alwaysOverrides: { pitch: 82 },
  },
  // Side support flanks (facing away, twist=-90)
  ph_side_flank_r_back: {
    sup: 'lHand', supShKey: 'lSh', supSh: [-80, 10, 0],
    freeShKey: 'rSh', freeSh: [0, -52, 0],
    alwaysOverrides: { pitch: -82 },
  },
  ph_side_flank_l_back: {
    sup: 'rHand', supShKey: 'rSh', supSh: [-80, 10, 0],
    freeShKey: 'lSh', freeSh: [0, -52, 0],
    alwaysOverrides: { pitch: 82 },
  },
  // Travel flank shifts (facing viewer, twist=90)
  ph_travel_flank_shift_r: {
    sup: 'rHand', supShKey: 'rSh', supSh: [-80, 10, 0],
    freeShKey: 'lSh', freeSh: [0, -52, 0],
    alwaysOverrides: { pitch: -82 },
  },
  ph_travel_flank_shift_l: {
    sup: 'lHand', supShKey: 'lSh', supSh: [-80, 10, 0],
    freeShKey: 'rSh', freeSh: [0, -52, 0],
    alwaysOverrides: { pitch: 82 },
  },
  // Flair flanks: pure frontal plane (hipTwist=0, shoulderTwist=0, roll=0, lateralFlex=0)
  // so body faces squarely toward/away from viewer and legs form a crisp L-shape at equal Z depth!
  ph_flair_flank_r: {
    sup: 'rHand',
    alwaysOverrides: {
      pitch: -74, roll: 0, hipTwist: 0, shoulderTwist: 0, lateralFlex: 0,
      rSh: [0, 74, 0], lSh: [0, -52, 0],
      lHip: [0, 100, 0], rHip: [0, 2, 0],
    },
  },
  ph_flair_flank_l: {
    sup: 'lHand',
    alwaysOverrides: {
      pitch: 74, roll: 0, hipTwist: 0, shoulderTwist: 0, lateralFlex: 0,
      lSh: [0, 74, 0], rSh: [0, -52, 0],
      lHip: [0, 2, 0], rHip: [0, 100, 0],
    },
  },
  ph_flair_flank_r_back: {
    sup: 'lHand',
    alwaysOverrides: {
      pitch: -74, roll: 0, hipTwist: 0, shoulderTwist: 0, lateralFlex: 0,
      lSh: [0, 74, 0], rSh: [0, -52, 0],
      lHip: [0, 2, 0], rHip: [0, 100, 0],
    },
  },
  ph_flair_flank_l_back: {
    sup: 'rHand',
    alwaysOverrides: {
      pitch: 74, roll: 0, hipTwist: 0, shoulderTwist: 0, lateralFlex: 0,
      rSh: [0, 74, 0], lSh: [0, -52, 0],
      lHip: [0, 100, 0], rHip: [0, 2, 0],
    },
  },
  ph_flair_travel_shift_r: {
    sup: 'rHand',
  },
  ph_flair_travel_shift_l: {
    sup: 'lHand',
  },
  ph_flair_rot_inward_135: {
    sup: 'rHand',
  },
  ph_flair_rot_outward_135: {
    sup: 'rHand',
  },
  // Upright quarter-turn transitions (tall shoulders >= 1.78m, legs clear horse >= 1.30m)
  ph_rot_inward_45: {
    sup: 'lHand', supShKey: 'lSh', supSh: [72, 10, 0],
    freeShKey: 'rSh', freeSh: [10, -28, 0],
    alwaysOverrides: { pitch: 74, roll: 0, lHip: [-6, 0, 0], rHip: [-6, 0, 0] },
  },
  ph_rot_inward_135: {
    sup: 'lHand', supShKey: 'lSh', supSh: [-72, 10, 0],
    freeShKey: 'rSh', freeSh: [0, -58, 0],
    alwaysOverrides: { pitch: -74, roll: 0, lHip: [6, 0, 0], rHip: [6, 0, 0] },
  },
  ph_rot_outward_135: {
    sup: 'rHand', supShKey: 'rSh', supSh: [-72, 10, 0],
    freeShKey: 'lSh', freeSh: [0, -48, 0],
    alwaysOverrides: { pitch: -74, roll: 0, lHip: [6, 0, 0], rHip: [6, 0, 0] },
  },
};

const SINGLE_HAND_GRIPS = new Set([
  'pommel-l', 'pommel-r', 'leather-left-1', 'leather-center-1', 'leather-right-1',
  'cross-leather-l-1', 'cross-center-1', 'cross-leather-r-1',
]);

const BRIDGE_GRIPS = new Set([
  'leather-to-pommel-l', 'pommel-l-to-center', 'center-to-pommel-r', 'pommel-to-leather-r',
]);

const SIDE_TWO_HAND_POSES = new Set([
  'ph_side_front', 'ph_side_rear', 'ph_side_front_back', 'ph_side_rear_back',
]);

const FLAIR_FRONT_POSES = new Set([
  'ph_flair_front', 'ph_flair_front_back',
]);

const CLOSED_LEG_POSES = new Set([
  'ph_side_front', 'ph_side_rear', 'ph_side_front_back', 'ph_side_rear_back',
  'ph_side_flank_r', 'ph_side_flank_l', 'ph_side_flank_r_back', 'ph_side_flank_l_back',
  'ph_travel_flank_shift_r', 'ph_travel_flank_shift_l',
  'ph_cross_front', 'ph_cross_rear', 'ph_cross_front_l', 'ph_cross_rear_l',
  'ph_cross_flank_r', 'ph_cross_flank_l',
  'ph_travel_cross_bridge_front', 'ph_travel_cross_bridge_rear',
  'ph_rot_inward_45', 'ph_rot_inward_90', 'ph_rot_inward_135',
  'ph_rot_outward_90', 'ph_rot_outward_135',
]);

const FLAT_PALM = { flat: true, surfaceNormal: [0, 1, 0] };

// Helper: flat-leather 2-hand pins where hands straddle pommel 1, pommel 2, or both pommels
// without EVER touching a pommel or placing hands between pommels (when over-both).
function makeStraddlePins(mode, twistDeg = 90) {
  const normTw = (((twistDeg % 360) + 360) % 360);
  const isFacingAway = normTw > 180 && normTw < 360;
  let leftPin, rightPin;
  if (mode === 'straddle-pommel-l') {
    leftPin = { anchor: 'leftLeather', offset: [0.06, 0, 0], ...FLAT_PALM };
    rightPin = { anchor: 'centerLeather', offset: [0.0, 0, 0], ...FLAT_PALM };
  } else if (mode === 'straddle-pommel-r') {
    leftPin = { anchor: 'centerLeather', offset: [0.0, 0, 0], ...FLAT_PALM };
    rightPin = { anchor: 'rightLeather', offset: [-0.06, 0, 0], ...FLAT_PALM };
  } else if (mode === 'over-both-pommels') {
    leftPin = { anchor: 'leftLeather', offset: [0.06, 0, 0], ...FLAT_PALM };
    rightPin = { anchor: 'rightLeather', offset: [-0.06, 0, 0], ...FLAT_PALM };
  } else if (mode === 'straddle-pommel-l-lcenter') {
    // Stationary pivot lHand stays on centerLeather (-Z matching lSh at twist=360/0);
    // external rHand lands on leftLeather (+Z matching rSh) — zero arm crossing!
    return {
      lHand: { anchor: 'centerLeather', offset: [0.0, 0, -0.05], ...FLAT_PALM },
      rHand: { anchor: 'leftLeather', offset: [0.06, 0, 0.05], ...FLAT_PALM },
    };
  } else if (mode === 'straddle-pommel-r-lcenter') {
    // Stationary pivot lHand stays on centerLeather (+Z matching lSh at twist=180);
    // external rHand lands on rightLeather (-Z matching rSh) — zero arm crossing!
    return {
      lHand: { anchor: 'centerLeather', offset: [0.0, 0, 0.05], ...FLAT_PALM },
      rHand: { anchor: 'rightLeather', offset: [-0.06, 0, -0.05], ...FLAT_PALM },
    };
  } else if (mode === 'straddle-pommel-r-rcenter') {
    // Stationary pivot rHand stays on centerLeather (+Z matching rSh at twist=360/0);
    // external lHand lands on rightLeather (-Z matching lSh) — zero arm crossing!
    return {
      rHand: { anchor: 'centerLeather', offset: [0.0, 0, 0.05], ...FLAT_PALM },
      lHand: { anchor: 'rightLeather', offset: [-0.04, 0, -0.05], ...FLAT_PALM },
    };
  } else if (mode === 'straddle-pommel-l-rcenter') {
    // Stationary pivot rHand stays on centerLeather (-Z matching rSh at twist=540/180);
    // external lHand lands on leftLeather (+Z matching lSh) — zero arm crossing!
    return {
      rHand: { anchor: 'centerLeather', offset: [0.0, 0, -0.05], ...FLAT_PALM },
      lHand: { anchor: 'leftLeather', offset: [0.04, 0, 0.05], ...FLAT_PALM },
    };
  } else if (mode === 'straddle-pommel-l-cross') {
    leftPin = { anchor: 'leftLeather', offset: [0.06, 0, -0.05], ...FLAT_PALM };
    rightPin = { anchor: 'centerLeather', offset: [0.0, 0, 0.05], ...FLAT_PALM };
    const isFacingLeft = normTw > 90 && normTw < 270;
    return isFacingLeft ? { rHand: leftPin, lHand: rightPin } : { lHand: leftPin, rHand: rightPin };
  } else if (mode === 'straddle-pommel-r-cross') {
    leftPin = { anchor: 'centerLeather', offset: [0.0, 0, -0.05], ...FLAT_PALM };
    rightPin = { anchor: 'rightLeather', offset: [-0.06, 0, 0.05], ...FLAT_PALM };
    const isFacingLeft = normTw > 90 && normTw < 270;
    return isFacingLeft ? { rHand: leftPin, lHand: rightPin } : { lHand: leftPin, rHand: rightPin };
  } else if (mode === 'over-both-pommels-cross') {
    leftPin = { anchor: 'leftLeather', offset: [0.06, 0, -0.05], ...FLAT_PALM };
    rightPin = { anchor: 'rightLeather', offset: [-0.06, 0, 0.05], ...FLAT_PALM };
    const isFacingLeft = normTw > 90 && normTw < 270;
    return isFacingLeft ? { rHand: leftPin, lHand: rightPin } : { lHand: leftPin, rHand: rightPin };
  } else {
    return null;
  }
  return isFacingAway
    ? { lHand: leftPin, rHand: rightPin }
    : { rHand: leftPin, lHand: rightPin };
}

// Calibrated 1-hand Cross Flank builders (matching gold-standard cop-mag-PH-II.13.json kinematics)
function fwdCrossFlankR(phGrip, extra = {}) {
  return {
    pose: 'ph_cross_flank_r',
    phGrip,
    phSupportHand: 'rHand',
    pitch: 24,
    roll: 34,
    twist: 40,
    lSh: [24, 24, 0],
    rSh: [24, 6, 0],
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    ...extra,
  };
}
function fwdCrossFlankL(phGrip, extra = {}) {
  return {
    pose: 'ph_cross_flank_l',
    phGrip,
    phSupportHand: 'lHand',
    pitch: -24,
    roll: -34,
    twist: -40,
    lSh: [24, 6, 0],
    rSh: [4, 8, 0],
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    ...extra,
  };
}
// CW-spindle forward cross flank at twist=+40 (legs sweep FRONT +Z in CCW circle while body turns CW +40°)
function cwCrossFlank40(phGrip, extra = {}) {
  return {
    pose: 'ph_cross_flank_l',
    phGrip,
    phSupportHand: 'lHand',
    pitch: -12,
    roll: -48,
    twist: 40,
    lSh: [24, 6, 0],
    rSh: [6, 12, 0],
    lHip: [16, -2, 0],
    rHip: [16, -2, 0],
    ...extra,
  };
}
// CW-spindle forward cross flank at twist=+320 (legs sweep BACK-LEFT in CCW circle while body completes CW spindle)
function cwCrossFlank320(phGrip, extra = {}) {
  return {
    pose: 'ph_cross_flank_r',
    phGrip,
    phSupportHand: 'rHand',
    pitch: 14,
    roll: 42,
    twist: 320,
    lSh: [-10, 6, 0],
    rSh: [24, 6, 0],
    lHip: [16, -2, 0],
    rHip: [16, -2, 0],
    ...extra,
  };
}
function bwdCrossFlankA(phGrip, extra = {}) {
  return {
    pose: 'ph_cross_flank_r',
    phGrip,
    phSupportHand: 'rHand',
    pitch: 24,
    roll: 34,
    twist: 220,
    lSh: [4, 8, 0],
    rSh: [24, 6, 0],
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    ...extra,
  };
}
function bwdCrossFlankB(phGrip, extra = {}) {
  return {
    pose: 'ph_cross_flank_l',
    phGrip,
    phSupportHand: 'rHand',
    pitch: -24,
    roll: -34,
    twist: 140,
    lSh: [4, 8, 0],
    rSh: [24, 6, 0],
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    ...extra,
  };
}

// Helper: build StaticPhaseSegment steps using calibrated PH poses & phGrip presets
function buildPhSteps(steps, prefix = 'f') {
  return steps.map((step, idx) => {
    const seg = {
      type: 'StaticPhaseSegment',
      id: `${prefix}${idx}`,
      station: step.station ?? idx,
      role: step.role ?? (idx === 0 ? 'entry' : idx === steps.length - 1 ? 'exit' : 'core'),
      pose: step.pose,
    };
    const gripName = typeof step.phGrip === 'string' ? step.phGrip : step.phGrip?.preset;
    const poseMeta = SINGLE_HAND_POSE_META[step.pose];

    if (poseMeta?.alwaysOverrides && !step.isHop) {
      for (const [ok, ov] of Object.entries(poseMeta.alwaysOverrides)) {
        if (step[ok] === undefined) seg[ok] = ov;
      }
    }

    // Global flair front-support calibration ("flair in the back"):
    // Visible torso, high pelvis nearly level with shoulders (roll ±60°), and crisp elevated diagonal flair V (no flat wings)!
    if (FLAIR_FRONT_POSES.has(step.pose) && !step.isHop) {
      const isBack = step.pose === 'ph_flair_front_back';
      if (step.roll === undefined) seg.roll = isBack ? -60 : 60;
      if (step.lSh === undefined) seg.lSh = [58, 14, 0];
      if (step.rSh === undefined) seg.rSh = [58, 14, 0];
      if (step.lHip === undefined) seg.lHip = [-10, 48, 8];
      if (step.rHip === undefined) seg.rHip = [-10, 48, 8];
    }

    // Global foot-crossing prevention: disable skeleton's aggressive legsTogether ankle pinch
    // (which crosses toe tips into an X in front/rear views!) and keep closed legs neatly parallel (abd: -2).
    if (CLOSED_LEG_POSES.has(step.pose)) {
      seg.legsTogether = false;
      const defaultFlex = (
        step.pose === 'ph_side_front' || step.pose === 'ph_side_front_back' ||
        step.pose === 'ph_cross_front' || step.pose === 'ph_cross_front_l' ||
        step.pose === 'ph_travel_cross_bridge_front'
      ) ? -6 : (step.pose === 'ph_side_rear_back') ? 16 : 8;
      if (step.lHip === undefined && seg.lHip === undefined) seg.lHip = [defaultFlex, -2, 0];
      if (step.rHip === undefined && seg.rHip === undefined) seg.rHip = [defaultFlex, -2, 0];
    }

    // Custom flat-leather straddle / over-both-pommels grips (never touching pommels!)
    if (gripName && (gripName.startsWith('straddle-pommel-') || gripName.startsWith('over-both-pommels'))) {
      const tw = step.twist ?? (step.pose.endsWith('_back') ? -90 : 90);
      const customPins = makeStraddlePins(gripName, tw);
      if (customPins) {
        seg.pins = customPins;
        if (step.straightArms === undefined) seg.straightArms = 'up';
      }
    } else if (step.phGrip) {
      seg.phGrip = step.phGrip;
      // On leather<->pommel bridges, match shoulder tilt (-26° when left hand is on 1.15m leather,
      // +26° when right hand is on 1.15m leather) to the 12cm leather-to-pommel height step so
      // straightArms: "up" centers the torso squarely between both hands with zero sideways skew.
      if (BRIDGE_GRIPS.has(gripName) && SIDE_TWO_HAND_POSES.has(step.pose)) {
        const isLeftLow = gripName === 'leather-to-pommel-l' || gripName === 'center-to-pommel-r';
        if (step.pitch === undefined) seg.pitch = isLeftLow ? -26 : 26;
      }
      if (poseMeta && SINGLE_HAND_GRIPS.has(gripName)) {
        const sup = step.phSupportHand || poseMeta.sup;
        const freeShKey = poseMeta.freeShKey;
        const freeSh = poseMeta.freeSh;
        const supShKey = poseMeta.supShKey;
        const supSh = poseMeta.supSh;
        if (!step.phSupportHand) seg.phSupportHand = sup;
        if (supSh && supShKey && step[supShKey] === undefined) seg[supShKey] = supSh;
        if (freeSh && freeShKey && step[freeShKey] === undefined) seg[freeShKey] = freeSh;
      }
      if (step.pose === 'ph_flair_front' && BRIDGE_GRIPS.has(gripName)) {
        if (step.pitch === undefined) seg.pitch = 0;
        if (step.roll === undefined) seg.roll = 54;
      }
    }

    if (step.phSupportHand) seg.phSupportHand = step.phSupportHand;
    if (step.pitch !== undefined) seg.pitch = step.pitch;
    if (step.roll !== undefined) seg.roll = step.roll;
    if (step.twist !== undefined) seg.twist = step.twist;
    if (step.hipTwist !== undefined) seg.hipTwist = step.hipTwist;
    if (step.shoulderTwist !== undefined) seg.shoulderTwist = step.shoulderTwist;
    if (step.activeTwistDeg !== undefined) seg.activeTwistDeg = step.activeTwistDeg;
    if (step.pos !== undefined) seg.pos = step.pos;
    if (step.pins !== undefined) seg.pins = step.pins;
    if (step.straightArms !== undefined) seg.straightArms = step.straightArms;
    if (step.lSh !== undefined) seg.lSh = step.lSh;
    if (step.rSh !== undefined) seg.rSh = step.rSh;
    if (step.lElb !== undefined) seg.lElb = step.lElb;
    if (step.rElb !== undefined) seg.rElb = step.rElb;
    if (step.lHip !== undefined) seg.lHip = step.lHip;
    if (step.rHip !== undefined) seg.rHip = step.rHip;
    if (step.lKnee !== undefined) seg.lKnee = step.lKnee;
    if (step.rKnee !== undefined) seg.rKnee = step.rKnee;
    if (step.legsTogether !== undefined) seg.legsTogether = step.legsTogether;
    if (step.arch !== undefined) seg.arch = step.arch;
    if (step.lateralFlex !== undefined) seg.lateralFlex = step.lateralFlex;
    if (step.allowOverlap !== undefined) seg.allowOverlap = step.allowOverlap;
    return seg;
  });
}

// Helper: realistic athletic airborne hop phase — crisp 12-18cm daylight above 1.27m pommels
// (NOT exaggerated) with asymmetric arm movement (trailing hand pushing off, leading hand reaching forward!).
function makeSideRearHop(station, stations, { xOffset = 0 } = {}) {
  return {
    isHop: true,
    pose: 'ph_side_rear',
    station,
    role: 'core',
    pos: [Number((stations[station] + xOffset).toFixed(2)), 1.76, 0],
    pitch: -10,
    roll: -54,
    twist: 90,
    straightArms: false,
    // Dynamic asymmetric flight: trailing rArm (screen-left) lifted wide pushing off, leading lArm (screen-right) reaching down toward target
    rSh: [-10, 58, 0],
    lSh: [-74, 14, 0],
    lElb: 0,
    rElb: 0,
    lHip: [16, -2, 0],
    rHip: [16, -2, 0],
    legsTogether: false,
  };
}

// Back-view front-support hop (CoP III.4 row 2, III.8 row 1, III.9):
// Camera shows the gymnast's BACK (twist: -90, no face), legs trail BEHIND the body (+Z), with asymmetric arm push-off/reach!
function makeSideFrontBackHop(station, stations, { xOffset = 0 } = {}) {
  return {
    isHop: true,
    pose: 'ph_side_front_back',
    station,
    role: 'core',
    pos: [Number((stations[station] + xOffset).toFixed(2)), 1.78, 0],
    pitch: -8,
    roll: -36,
    twist: -90,
    straightArms: false,
    // Facing away (-Z): lArm is screen-LEFT (trailing push-off lifted wide), rArm is screen-RIGHT (leading arm reaching down-right toward landing)
    lSh: [-12, 56, 0],
    rSh: [20, 22, 0],
    lElb: 0,
    rElb: 0,
    lHip: [-6, -2, 0],
    rHip: [-6, -2, 0],
    legsTogether: false,
  };
}

function makeSideFlankHop(station, stations, { xOffset = 0 } = {}) {
  return {
    isHop: true,
    pose: 'ph_travel_flank_shift_r',
    station,
    role: 'core',
    pos: [Number((stations[station] + xOffset).toFixed(2)), 1.84, 0],
    pitch: -82,
    roll: 0,
    twist: 90,
    straightArms: false,
    // Dynamic flank hop (matches CoP III.11): trailing rArm pushing off down-left (+76), leading lArm reaching forward-right along flank (+14)
    rSh: [76, 14, 0],
    lSh: [14, 16, 0],
    lElb: 0,
    rElb: 0,
    lHip: [8, -2, 0],
    rHip: [8, -2, 0],
    legsTogether: false,
  };
}

function makeCrossFwdHop(station, stations, { xOffset = 0 } = {}) {
  return {
    isHop: true,
    pose: 'ph_cross_rear',
    station,
    role: 'core',
    pos: [Number((stations[station] + xOffset).toFixed(2)), 1.80, 0],
    pitch: -70,
    roll: 0,
    twist: 0,
    straightArms: false,
    // Asymmetric reach: trailing rArm back/pushing off, leading lArm reaching forward toward landing zone
    rSh: [-38, 22, 0],
    lSh: [-74, 14, 0],
    lElb: 0,
    rElb: 0,
    lHip: [10, -2, 0],
    rHip: [10, -2, 0],
    legsTogether: false,
  };
}

function makeCrossBwdHop(station, stations, { xOffset = 0 } = {}) {
  return {
    isHop: true,
    pose: 'ph_cross_rear_l',
    station,
    role: 'core',
    pos: [Number((stations[station] + xOffset).toFixed(2)), 1.80, 0],
    pitch: 70,
    roll: 0,
    twist: 180,
    straightArms: false,
    // Asymmetric reach: trailing lArm pushing off, leading rArm reaching toward landing zone
    lSh: [-38, 22, 0],
    rSh: [-74, 14, 0],
    lElb: 0,
    rElb: 0,
    lHip: [10, -2, 0],
    rHip: [10, -2, 0],
    legsTogether: false,
  };
}

// Helper: rightward travel arc arrow above stations [fromIdx..toIdx]
function makeTravelArc(id, stations, fromIdx, toIdx, { y = 1.72, radius = 0.78 } = {}) {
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

// Helper: twist arrow at phase index (dir = +1 for CW spindles opposite to CCW circles)
function makeTwistArrow(id, phase, turns, dir = 1, radius = 0.26) {
  return {
    id,
    type: 'twistArrow',
    phase,
    turns,
    dir,
    radius,
    labelOffset: 'auto',
  };
}

// Helper: build base metadata envelope
function wrapSkill(id, body) {
  const meta = metaById.get(id);
  if (!meta) throw new Error(`Unknown target metadata ID: ${id}`);
  return {
    id: meta.id,
    engineVersion: 2,
    discipline: meta.discipline,
    apparatus: meta.apparatus,
    nameEn: meta.nameEn,
    originalRef: meta.originalRef,
    ...body,
  };
}

// Helper: 2-circle side-support flair 1/1 spindle — TRUE CW spindle (+Δtwist, opposite to CCW circle!)
// Uses calibrated poses.json flair poses (tall vertical + horizontal flair splits) and continuous
// stationary pivot hands (no teleporting across pommels).
// Used by II.28, II.29, II.30
function buildFlairFullSpindleRows({
  row1Grips,
  row2Grips,
  row1Step3Pose = 'ph_flair_flank_l_back',
  row2Step3Pose = 'ph_flair_flank_r',
  rigOpts1 = {},
  rigOpts2 = {},
  row1Label = 'First Circle — ½ Spindle (Flair)',
  row2Label = 'Second Circle — 1/1 Spindle Completion (Flair)',
  withTravelArrows = false,
}) {
  const rig1 = makeStripRig(5, { spacing: 1.88, ...rigOpts1 });
  const rig2 = makeStripRig(5, { spacing: 1.88, ...rigOpts2 });

  // CCW flair circle paired with CW spindle (+90 -> +90 -> +180 -> +270 -> +270 -> +270 -> +360 -> +450 -> +450)!
  // Frames 2 & 4 are pure frontal L-shape side flairs (body squarely facing viewer/away, equal Z leg depth).
  // Frame 3 uses cross support on the same outer side (or center between pommels for II.29) — never straddling a pommel!
  const row1Steps = [
    { pose: 'ph_flair_front', phGrip: row1Grips[0], twist: 90 },
    { pose: 'ph_flair_flank_l', phGrip: row1Grips[1], twist: 90 },
    { pose: 'ph_flair_rot_outward_90', phGrip: row1Grips[2], twist: 180, activeTwistDeg: 90, pitch: 52, hipTwist: 0, shoulderTwist: 0, lHip: [108, 62, 14], rHip: [128, 66, 16] },
    { pose: row1Step3Pose, phGrip: row1Grips[3], twist: 270, activeTwistDeg: 90 },
    { pose: 'ph_flair_front_back', phGrip: row1Grips[4], twist: 270 },
  ];

  const row2Steps = [
    { pose: 'ph_flair_rear_back', phGrip: row2Grips[0], twist: 270 },
    { pose: 'ph_flair_flank_r_back', phGrip: row2Grips[1], twist: 270 },
    { pose: 'ph_flair_rot_inward_90', phGrip: row2Grips[2], twist: 360, activeTwistDeg: 90, pitch: -52, hipTwist: 0, shoulderTwist: 0, lHip: [128, 66, 16], rHip: [108, 62, 14] },
    { pose: row2Step3Pose, phGrip: row2Grips[3], twist: 450, activeTwistDeg: 90 },
    { pose: 'ph_flair_front', phGrip: row2Grips[4], twist: 450 },
  ];

  const arrows1 = [{ ...makeTwistArrow('r1_tw', 2, '½', 1, 0.28), labelOffset: [-0.52, 0.34] }];
  const arrows2 = [{ ...makeTwistArrow('r2_tw', 2, '1/1', 1, 0.28), labelOffset: [0.52, 0.34] }];
  if (withTravelArrows) {
    arrows1.push(makeTravelArc('r1_tr', rig1.stations, 0, 2, { y: 1.86, radius: 0.78 }));
    arrows2.push(makeTravelArc('r2_tr', rig2.stations, 2, 4, { y: 1.86, radius: 0.78 }));
  }

  return [
    {
      id: 'spindle_r1',
      label: row1Label,
      rig: rig1,
      segments: buildPhSteps(row1Steps, 's1_'),
      arrows: arrows1,
    },
    {
      id: 'spindle_r2',
      label: row2Label,
      rig: rig2,
      segments: buildPhSteps(row2Steps, 's2_'),
      arrows: arrows2,
    },
  ];
}

// Helper: 2-circle cross-support 1/1 spindle — TRUE CW spindle (0 -> +360, opposite to CCW circle!)
// Used by II.34 (on end) & II.36 (between pommels)
function buildCrossFullSpindleRows({
  crossGrip,
  crossGrip1,
  sideGrip,
  sideGrip1,
  rigOpts = {},
  row1Label = 'First Circle — ½ Spindle (Cross Support)',
  row2Label = 'Second Circle — 1/1 Spindle Completion',
}) {
  const rig1 = makeStripRig(5, { spacing: 1.82, ...rigOpts });
  const rig2 = makeStripRig(4, { spacing: 1.84, ...rigOpts });

  // CCW cross circle (legs: -X -> +Z front -> +X -> -Z back)
  // paired with CW spindle (0 -> +40 -> +90 facing viewer -> +135 -> +180 -> +270 facing away -> +320 -> +360)!
  const row1Steps = [
    { pose: 'ph_cross_front', phGrip: crossGrip, twist: 0 },
    cwCrossFlank40(crossGrip1, { activeTwistDeg: 45 }),
    { pose: 'ph_side_rear', phGrip: sideGrip, twist: 90, activeTwistDeg: 45 },
    { pose: 'ph_rot_inward_135', phGrip: sideGrip1, phSupportHand: 'rHand', rSh: [-72, 10, 0], lSh: [0, -52, 0], twist: 135, activeTwistDeg: 45 },
    { pose: 'ph_cross_front_l', phGrip: crossGrip, twist: 180, activeTwistDeg: 45 },
  ];

  const row2Steps = [
    { pose: 'ph_cross_rear_l', phGrip: crossGrip, twist: 180 },
    { pose: 'ph_side_rear_back', phGrip: sideGrip, twist: 270, activeTwistDeg: 90 },
    cwCrossFlank320(crossGrip1, { activeTwistDeg: 45 }),
    { pose: 'ph_cross_front', phGrip: crossGrip, twist: 360, activeTwistDeg: 45 },
  ];

  return [
    {
      id: 'cross_sp_r1',
      label: row1Label,
      rig: rig1,
      segments: buildPhSteps(row1Steps, 'cs1_'),
      arrows: [makeTwistArrow('cs1_tw', 2, '½', 1, 0.26)],
    },
    {
      id: 'cross_sp_r2',
      label: row2Label,
      rig: rig2,
      segments: buildPhSteps(row2Steps, 'cs2_'),
      arrows: [makeTwistArrow('cs2_tw', 1, '1/1', 1, 0.26)],
    },
  ];
}

// ---------------------------------------------------------------------------
// All 30 Target PH Skill Builders
// ---------------------------------------------------------------------------
const BUILDERS = {
  // 1. Circle in side support outside pommels or between the pommels (2 rows, CoP Page 1 top: Front -> Flank L -> Rear -> Flank R -> Front)
  'cop-mag-PH-II.2': () => wrapSkill('cop-mag-PH-II.2', {
    camera: { yaw: 2, pitch: 10, scale: 72 },
    layout: { rowGapPx: 18, paddingPx: 14 },
    rows: [
      {
        id: 'outside_pommels',
        label: 'Outside Pommels (Wide Leather)',
        rig: makeStripRig(5, { spacing: 1.82, pommelHalfGap: 0.14, leatherEndOffset: 0.20 }),
        segments: buildPhSteps([
          { pose: 'ph_side_front', phGrip: 'wide-leather' },
          { pose: 'ph_side_flank_l', phGrip: 'leather-right-1' },
          { pose: 'ph_side_rear', phGrip: 'wide-leather' },
          { pose: 'ph_side_flank_r', phGrip: 'leather-left-1' },
          { pose: 'ph_side_front', phGrip: 'wide-leather' },
        ], 'out_'),
        arrows: [
          { id: 'out_orb', type: 'orbitArrow', layer: 'back', station: 2, center: 'centerLeather', offset: [0, 0.28, 0], rx: 0.90, rz: 0.42, startDeg: 330, endDeg: 35 },
        ],
      },
      {
        id: 'between_pommels',
        label: 'Between the Pommels (Center Leather)',
        rig: makeStripRig(5, { spacing: 1.82, pommelHalfGap: 0.26 }),
        segments: buildPhSteps([
          { pose: 'ph_side_front', phGrip: 'leather-center' },
          { pose: 'ph_side_flank_l', phGrip: 'leather-center-1' },
          { pose: 'ph_side_rear', phGrip: 'leather-center' },
          { pose: 'ph_side_flank_r', phGrip: 'leather-center-1' },
          { pose: 'ph_side_front', phGrip: 'leather-center' },
        ], 'mid_'),
        arrows: [
          { id: 'mid_orb', type: 'orbitArrow', layer: 'back', station: 2, center: 'centerLeather', offset: [0, 0.28, 0], rx: 0.90, rz: 0.42, startDeg: 330, endDeg: 35 },
        ],
      },
    ],
  }),

  // 2. Circles in cross support on 1 pommel (from or to 1/4 turn forward)
  'cop-mag-PH-II.8': () => wrapSkill('cop-mag-PH-II.8', {
    camera: { yaw: 3, pitch: 10, scale: 72 },
    layout: { rowGapPx: 18, paddingPx: 14 },
    rows: [
      {
        id: 'from_quarter_turn',
        label: 'From ¼ Turn Forward to Cross Support on 1 Pommel',
        rig: makeStripRig(5, { spacing: 1.80 }),
        segments: buildPhSteps([
          { pose: 'ph_side_front', phGrip: 'pommels', twist: 90 },
          { pose: 'ph_rot_inward_45', phGrip: 'pommel-r', twist: 45, activeTwistDeg: -45 },
          { pose: 'ph_cross_rear', phGrip: 'cross-pommel-r', twist: 0, activeTwistDeg: -45 },
          fwdCrossFlankL('pommel-r'),
          { pose: 'ph_cross_front', phGrip: 'cross-pommel-r', twist: 0 },
        ], 'fq_'),
        arrows: [makeTwistArrow('fq_tw', 1, '¼', -1, 0.24)],
      },
      {
        id: 'to_quarter_turn',
        label: 'Cross Support on 1 Pommel to ¼ Turn Forward',
        rig: makeStripRig(5, { spacing: 2.28 }),
        segments: buildPhSteps([
          { pose: 'ph_cross_front', phGrip: 'cross-pommel-r', twist: 0 },
          fwdCrossFlankR('pommel-r'),
          { pose: 'ph_cross_rear', phGrip: 'cross-pommel-r', twist: 0 },
          { pose: 'ph_rot_inward_45', phGrip: 'pommel-r', twist: 45, activeTwistDeg: 45 },
          { pose: 'ph_side_front', phGrip: 'pommels', twist: 90, activeTwistDeg: 45 },
        ], 'tq_'),
        arrows: [makeTwistArrow('tq_tw', 3, '¼', 1, 0.24)],
      },
    ],
  }),

  // 3. Circles in cross support between the pommels (CoP Page 2 top)
  'cop-mag-PH-II.14': () => wrapSkill('cop-mag-PH-II.14', {
    camera: { yaw: 3, pitch: 10, scale: 74 },
    rig: makeStripRig(5, { spacing: 1.80, pommelHalfGap: 0.26 }),
    segments: buildPhSteps([
      { pose: 'ph_cross_front', phGrip: 'cross-center' },
      fwdCrossFlankR('cross-center-1'),
      { pose: 'ph_cross_rear', phGrip: 'cross-center' },
      fwdCrossFlankL('cross-center-1'),
      { pose: 'ph_cross_front', phGrip: 'cross-center' },
    ], 'cc_'),
    arrows: [
      { id: 'cc_orb', type: 'orbitArrow', layer: 'back', station: 2, center: 'centerLeather', offset: [0, 0.26, 0], rx: 0.90, rz: 0.36, startDeg: 330, endDeg: 35 },
    ],
  }),

  // 4. Side support, pommel between hands, 1/1 spindle with legs straddled inside max 2 circles
  'cop-mag-PH-II.28': () => wrapSkill('cop-mag-PH-II.28', {
    camera: { yaw: 2, pitch: 10, scale: 70 },
    layout: { rowGapPx: 18, paddingPx: 14 },
    rows: buildFlairFullSpindleRows({
      row1Grips: ['over-both-pommels', 'leather-right-1', 'cross-leather-r', 'leather-right-1', 'over-both-pommels'],
      row2Grips: ['over-both-pommels', 'leather-left-1', 'cross-leather-l', 'leather-left-1', 'over-both-pommels'],
      rigOpts1: { pommelOffsets: [0], pommelHalfGap: 0.14, leatherEndOffset: 0.18 },
      rigOpts2: { pommelOffsets: [0], pommelHalfGap: 0.14, leatherEndOffset: 0.18 },
      row1Label: 'First Flair — ½ Spindle (Pommel Between Hands)',
      row2Label: 'Second Flair — 1/1 Spindle Completion',
    }),
  }),

  // 5. Side support 1/1 spindle with hand support to the other side and return (max 2 flairs/circles)
  // Starts BACK to viewer (matching CoP ref II.29: twist 270 -> 450 -> 630)!
  // Stationary pivot rHand STAYS BETWEEN THE POMMELS (Zone 3 centerLeather) through ALL 10 frames,
  // while the external lHand NEVER goes between the pommels — moving directly Zone 1 -> Zone 5 (Row 1)
  // and back Zone 5 -> Zone 1 (Row 2)!
  'cop-mag-PH-II.29': () => {
    const rigOpts = { pommelHalfGap: 0.18, leatherEndOffset: 0.22 };
    const rig1 = makeStripRig(5, { spacing: 1.88, ...rigOpts });
    const rig2 = makeStripRig(5, { spacing: 1.88, ...rigOpts });
    const row1Steps = [
      { pose: 'ph_flair_front_back', phGrip: 'straddle-pommel-l', twist: 270 },
      { pose: 'ph_flair_flank_l_back', phGrip: 'leather-center-1', twist: 270 },
      // Single-hand pivot support ONLY on rHand between pommels; free lHand has not landed on rightLeather yet, shoulders aligned over rHand!
      {
        pose: 'ph_flair_rot_inward_90',
        pins: { rHand: { anchor: 'centerLeather', offset: [0, 0, 0.05], ...FLAT_PALM } },
        phSupportHand: 'rHand',
        straightArms: 'up',
        twist: 360,
        activeTwistDeg: 90,
        pitch: -52,
        roll: 0,
        hipTwist: 0,
        shoulderTwist: 0,
        rSh: [-48, 14, 0],
        lSh: [14, -18, 0],
        lHip: [128, 66, 16],
        rHip: [108, 62, 14],
      },
      { pose: 'ph_flair_flank_r', phGrip: 'leather-center-1', twist: 450, activeTwistDeg: 90 },
      { pose: 'ph_flair_front', phGrip: 'straddle-pommel-r', twist: 450 },
    ];
    const row2Steps = [
      { pose: 'ph_flair_rear', phGrip: 'straddle-pommel-r', twist: 450 },
      { pose: 'ph_flair_flank_r', phGrip: 'leather-center-1', twist: 450 },
      // Single-hand pivot support ONLY on rHand between pommels; free lHand has not landed on leftLeather yet, shoulders aligned over rHand!
      {
        pose: 'ph_flair_rot_outward_90',
        pins: { rHand: { anchor: 'centerLeather', offset: [0, 0, -0.05], ...FLAT_PALM } },
        phSupportHand: 'rHand',
        straightArms: 'up',
        twist: 540,
        activeTwistDeg: 90,
        pitch: 52,
        roll: 0,
        hipTwist: 0,
        shoulderTwist: 0,
        rSh: [48, 14, 0],
        lSh: [14, -18, 0],
        lHip: [108, 62, 14],
        rHip: [128, 66, 16],
      },
      { pose: 'ph_flair_flank_l_back', phGrip: 'leather-center-1', twist: 630, activeTwistDeg: 90 },
      { pose: 'ph_flair_front_back', phGrip: 'straddle-pommel-l', twist: 630 },
    ];
    return wrapSkill('cop-mag-PH-II.29', {
      camera: { yaw: 2, pitch: 10, scale: 70 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'spindle_r1',
          label: 'First Flair — ½ Spindle (Back Start, Pommel 1 → Pommel 2 Between Hands)',
          rig: rig1,
          segments: buildPhSteps(row1Steps, 's1_'),
          arrows: [
            { ...makeTwistArrow('r1_tw', 2, '½', 1, 0.28), labelOffset: [-0.52, 0.34] },
            makeTravelArc('r1_tr', rig1.stations, 0, 2, { y: 1.86, radius: 0.78 }),
          ],
        },
        {
          id: 'spindle_r2',
          label: 'Second Flair — 1/1 Spindle Return (Pommel 2 → Pommel 1)',
          rig: rig2,
          segments: buildPhSteps(row2Steps, 's2_'),
          arrows: [
            { ...makeTwistArrow('r2_tw', 2, '1/1', 1, 0.28), labelOffset: [0.52, 0.34] },
            makeTravelArc('r2_tr', rig2.stations, 2, 4, { y: 1.86, radius: 0.78 }),
          ],
        },
      ],
    });
  },

  // 6. Any 1/1 spindle with both pommels between the hands (flair or circle)
  // BOTH pommels ALWAYS strictly between the hands (NEVER placing hands between pommels!)
  'cop-mag-PH-II.30': () => wrapSkill('cop-mag-PH-II.30', {
    camera: { yaw: 2, pitch: 10, scale: 70 },
    layout: { rowGapPx: 18, paddingPx: 14 },
    rows: buildFlairFullSpindleRows({
      row1Grips: ['over-both-pommels', 'leather-right-1', 'cross-leather-r', 'leather-right-1', 'over-both-pommels'],
      row2Grips: ['over-both-pommels', 'leather-left-1', 'cross-leather-l', 'leather-left-1', 'over-both-pommels'],
      rigOpts1: { pommelHalfGap: 0.13, leatherEndOffset: 0.18 },
      rigOpts2: { pommelHalfGap: 0.13, leatherEndOffset: 0.18 },
      row1Label: 'First Flair — ½ Spindle (Both Pommels Between Hands)',
      row2Label: 'Second Flair — 1/1 Spindle Completion',
    }),
  }),

  // 7. Any 1/1 spindle within max 2 circles on the end
  'cop-mag-PH-II.34': () => wrapSkill('cop-mag-PH-II.34', {
    camera: { yaw: 3, pitch: 10, scale: 70 },
    layout: { rowGapPx: 18, paddingPx: 14 },
    rows: buildCrossFullSpindleRows({
      crossGrip: 'cross-leather-l',
      crossGrip1: 'cross-leather-l-1',
      sideGrip: 'leather-left',
      sideGrip1: 'leather-left-1',
      rigOpts: { pommelOffsets: [0.22, 0.62], leatherEndOffset: 0.34 },
      row1Label: 'First Circle — ½ Spindle on Horse End',
      row2Label: 'Second Circle — 1/1 Spindle Completion on End',
    }),
  }),

  // 8. Cross support, 1/1 spindle with hands between the pommels, max 2 circles
  'cop-mag-PH-II.36': () => wrapSkill('cop-mag-PH-II.36', {
    camera: { yaw: 3, pitch: 10, scale: 70 },
    layout: { rowGapPx: 18, paddingPx: 14 },
    rows: buildCrossFullSpindleRows({
      crossGrip: 'cross-center',
      crossGrip1: 'cross-center-1',
      sideGrip: 'leather-center',
      sideGrip1: 'leather-center-1',
      rigOpts: { pommelHalfGap: 0.26 },
      row1Label: 'First Circle — ½ Spindle Between Pommels',
      row2Label: 'Second Circle — 1/1 Spindle Completion',
    }),
  }),

  // 9. Circles with any travel in side support (3/3) (CoP Page 5 top)
  // Seamless monotonic continuation: Row 1 (1-1 -> 1-2 -> 2-4 ending rear on pommels),
  // Row 2 continues directly (flank R on pommel R -> front 4-5 -> flank L on right end -> rear 5-5)!
  'cop-mag-PH-III.2': () => {
    const rig1 = makeStripRig(5, { spacing: 1.80 });
    const rig2 = makeStripRig(4, { spacing: 1.82 });
    return wrapSkill('cop-mag-PH-III.2', {
      camera: { yaw: 2, pitch: 10, scale: 70 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'travel_33_r1',
          label: 'Side Support Travel (3/3) — Left End to Pommels',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_side_rear', phGrip: 'leather-left' },
            { pose: 'ph_travel_flank_shift_r', phGrip: 'leather-left-1' },
            { pose: 'ph_side_front', phGrip: 'leather-to-pommel-l' },
            { pose: 'ph_travel_flank_shift_l', phGrip: 'pommel-l' },
            { pose: 'ph_side_rear', phGrip: 'pommels' },
          ], 't2a_'),
          arrows: [makeTravelArc('t2a_arc', rig1.stations, 1, 3, { y: 1.78, radius: 0.80 })],
        },
        {
          id: 'travel_33_r2',
          label: 'Continuation — Pommels to Right End',
          rig: rig2,
          segments: buildPhSteps([
            { pose: 'ph_travel_flank_shift_r', phGrip: 'pommel-r' },
            { pose: 'ph_side_front', phGrip: 'pommel-to-leather-r' },
            { pose: 'ph_travel_flank_shift_l', phGrip: 'leather-right-1' },
            { pose: 'ph_side_rear', phGrip: 'leather-right' },
          ], 't2b_'),
          arrows: [makeTravelArc('t2b_arc', rig2.stations, 0, 2, { y: 1.78, radius: 0.80 })],
        },
      ],
    });
  },

  // 10. Any travel in side support (3/3), hands between pommels (CoP Page 5 bottom)
  // NEVER touches either pommel: left leather -> straddle pommel 1 -> center leather -> straddle pommel 2 -> right leather!
  'cop-mag-PH-III.3': () => {
    const rig1 = makeStripRig(5, { spacing: 1.80, pommelHalfGap: 0.24 });
    const rig2 = makeStripRig(4, { spacing: 1.82, pommelHalfGap: 0.24 });
    return wrapSkill('cop-mag-PH-III.3', {
      camera: { yaw: 2, pitch: 10, scale: 70 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'travel_mid_r1',
          label: 'Left End to Center Leather Between Pommels (No Pommel Touch)',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_side_rear', phGrip: 'leather-left' },
            { pose: 'ph_travel_flank_shift_r', phGrip: 'leather-left-1' },
            { pose: 'ph_side_front', phGrip: 'straddle-pommel-l' },
            { pose: 'ph_travel_flank_shift_l', phGrip: 'leather-center-1' },
            { pose: 'ph_side_rear', phGrip: 'leather-center' },
          ], 't3a_'),
          arrows: [makeTravelArc('t3a_arc', rig1.stations, 2, 4, { y: 1.78, radius: 0.80 })],
        },
        {
          id: 'travel_mid_r2',
          label: 'Center Leather to Right End (No Pommel Touch)',
          rig: rig2,
          segments: buildPhSteps([
            { pose: 'ph_travel_flank_shift_r', phGrip: 'leather-center-1' },
            { pose: 'ph_side_front', phGrip: 'straddle-pommel-r' },
            { pose: 'ph_travel_flank_shift_l', phGrip: 'leather-right-1' },
            { pose: 'ph_side_rear', phGrip: 'leather-right' },
          ], 't3b_'),
          arrows: [makeTravelArc('t3b_arc', rig2.stations, 0, 2, { y: 1.78, radius: 0.80 })],
        },
      ],
    });
  },

  // 11. Any travel in side support (3/3) over both pommels (also with hop) (3 rows matching CoP Page 6 top)
  // NEVER touches pommels AND NEVER places hands between pommels!
  'cop-mag-PH-III.4': () => {
    const rig1 = makeStripRig(5, { spacing: 1.80, pommelHalfGap: 0.13, leatherEndOffset: 0.18 });
    const rig2 = makeStripRig(4, { spacing: 1.82, pommelHalfGap: 0.16, leatherEndOffset: 0.22 });
    const rig3 = makeStripRig(5, { spacing: 1.80, pommelHalfGap: 0.13, leatherEndOffset: 0.18 });
    return wrapSkill('cop-mag-PH-III.4', {
      camera: { yaw: 2, pitch: 10, scale: 68 },
      layout: { rowGapPx: 16, paddingPx: 14 },
      rows: [
        {
          id: 'over_both_direct',
          label: 'Travel Over Both Pommels (3/3 — 1-1 to 5-5)',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_side_rear', phGrip: 'leather-left' },
            { pose: 'ph_travel_flank_shift_r', phGrip: 'leather-left-1' },
            { pose: 'ph_side_front', phGrip: 'over-both-pommels' },
            { pose: 'ph_travel_flank_shift_l', phGrip: 'leather-right-1' },
            { pose: 'ph_side_rear', phGrip: 'leather-right' },
          ], 't4a_'),
          arrows: [makeTravelArc('t4a_arc', rig1.stations, 1, 3, { y: 1.78, radius: 0.82 })],
        },
        {
          id: 'over_both_hop',
          label: 'Hop Travel Over Both Pommels (Back View, Legs Behind)',
          rig: rig2,
          segments: buildPhSteps([
            { pose: 'ph_side_front_back', phGrip: 'leather-left', roll: -32, lSh: [-30, 14, 0], rSh: [-30, 14, 0] },
            makeSideFrontBackHop(1, rig2.stations),
            { pose: 'ph_side_front_back', phGrip: 'leather-right', roll: -32, lSh: [-30, 14, 0], rSh: [-30, 14, 0] },
            { pose: 'ph_side_rear_back', phGrip: 'leather-right' },
          ], 't4b_'),
          arrows: [makeTravelArc('t4b_arc', rig2.stations, 0, 2, { y: 1.84, radius: 0.90 })],
        },
        {
          id: 'over_both_circle',
          label: 'Flank-Hop Travel Over Both Pommels',
          rig: rig3,
          segments: buildPhSteps([
            { pose: 'ph_side_rear', phGrip: 'leather-left' },
            makeSideFlankHop(1, rig3.stations),
            { pose: 'ph_side_front', phGrip: 'over-both-pommels' },
            { pose: 'ph_side_flank_l', phGrip: 'leather-right-1' },
            { pose: 'ph_side_rear', phGrip: 'leather-right' },
          ], 't4c_'),
          arrows: [makeTravelArc('t4c_arc', rig3.stations, 0, 2, { y: 1.86, radius: 0.84 })],
        },
      ],
    });
  },

  // 12. Circles with any hop travel in side support (1/3) (CoP Page 6 bottom)
  // Row 1 matches CoP back view: front-support hop (legs BEHIND, showing gymnast's BACK!)
  'cop-mag-PH-III.8': () => {
    const rig1 = makeStripRig(4, { spacing: 1.82 });
    const rig2 = makeStripRig(5, { spacing: 1.80 });
    return wrapSkill('cop-mag-PH-III.8', {
      camera: { yaw: 2, pitch: 10, scale: 70 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'hop_13_direct',
          label: 'Side Support Hop Travel (1/3 — Back View, Legs Behind)',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_side_front_back', phGrip: 'leather-left', roll: -32, lSh: [-30, 14, 0], rSh: [-30, 14, 0] },
            makeSideFrontBackHop(1, rig1.stations),
            { pose: 'ph_side_front_back', phGrip: 'pommels', roll: -32, lSh: [-30, 14, 0], rSh: [-30, 14, 0] },
            { pose: 'ph_side_rear_back', phGrip: 'pommels' },
          ], 'h8a_'),
          arrows: [makeTravelArc('h8a_arc', rig1.stations, 0, 2, { y: 1.84, radius: 0.90 })],
        },
        {
          id: 'hop_13_circle',
          label: 'Circle With Hop Travel (1/3)',
          rig: rig2,
          segments: buildPhSteps([
            { pose: 'ph_side_rear', phGrip: 'leather-left' },
            makeSideFlankHop(1, rig2.stations),
            { pose: 'ph_side_front', phGrip: 'pommels' },
            { pose: 'ph_side_flank_l', phGrip: 'pommel-r' },
            { pose: 'ph_side_rear', phGrip: 'pommels' },
          ], 'h8b_'),
          arrows: [makeTravelArc('h8b_arc', rig2.stations, 0, 2, { y: 1.84, radius: 0.88 })],
        },
      ],
    });
  },

  // 13. Circles with any hop travel 2x in side support (3/3) (CoP Page 7 top)
  // Both hops performed with legs BEHIND viewed from the BACK (matching CoP Page 7 top!)
  'cop-mag-PH-III.9': () => {
    const rig1 = makeStripRig(5, { spacing: 1.80 });
    const rig2 = makeStripRig(4, { spacing: 1.82 });
    return wrapSkill('cop-mag-PH-III.9', {
      camera: { yaw: 2, pitch: 10, scale: 70 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'hop2x_r1',
          label: 'First Hop — Left End to Pommels (Back View, Legs Behind)',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_side_front_back', phGrip: 'leather-left', roll: -32, lSh: [-30, 14, 0], rSh: [-30, 14, 0] },
            makeSideFrontBackHop(1, rig1.stations),
            { pose: 'ph_side_front_back', phGrip: 'pommels', roll: -32, lSh: [-30, 14, 0], rSh: [-30, 14, 0] },
            { pose: 'ph_side_flank_l_back', phGrip: 'pommel-r' },
            { pose: 'ph_side_rear_back', phGrip: 'pommels' },
          ], 'h9a_'),
          arrows: [makeTravelArc('h9a_arc', rig1.stations, 0, 2, { y: 1.84, radius: 0.88 })],
        },
        {
          id: 'hop2x_r2',
          label: 'Second Hop — Pommels to Right End (Back View, Legs Behind)',
          rig: rig2,
          segments: buildPhSteps([
            { pose: 'ph_side_flank_r_back', phGrip: 'pommel-l' },
            { pose: 'ph_side_front_back', phGrip: 'pommels', roll: -32, lSh: [-30, 14, 0], rSh: [-30, 14, 0] },
            makeSideFrontBackHop(2, rig2.stations),
            { pose: 'ph_side_front_back', phGrip: 'leather-right', roll: -32, lSh: [-30, 14, 0], rSh: [-30, 14, 0] },
          ], 'h9b_'),
          arrows: [makeTravelArc('h9b_arc', rig2.stations, 1, 3, { y: 1.84, radius: 0.88 })],
        },
      ],
    });
  },

  // 14. From side support beside pommel, travel hop over 2 pommels to support forward on other end (1-1 to 5-5) (CoP Page 7 bottom)
  'cop-mag-PH-III.11': () => {
    const rig = makeStripRig(5, { spacing: 1.82 });
    return wrapSkill('cop-mag-PH-III.11', {
      camera: { yaw: 2, pitch: 10, scale: 72 },
      rig,
      segments: buildPhSteps([
        { pose: 'ph_side_front', phGrip: 'leather-left' },
        { pose: 'ph_side_flank_l', phGrip: 'leather-left-1' },
        { pose: 'ph_side_rear', phGrip: 'leather-left' },
        makeSideFlankHop(3, rig.stations),
        { pose: 'ph_side_front', phGrip: 'leather-right' },
      ], 'h11_'),
      arrows: [makeTravelArc('h11_arc', rig.stations, 2, 4, { y: 1.86, radius: 0.92 })],
    });
  },

  // 15. Travel forward or backward with 1/4 spindle to side support on 2 pommels (CoP Page 8 top)
  // CW spindle (+Δtwist, dir:+1) opposite to CCW circle rotation!
  'cop-mag-PH-III.14': () => {
    const rig1 = makeStripRig(5, { spacing: 1.80 });
    const rig2 = makeStripRig(5, { spacing: 1.80 });
    return wrapSkill('cop-mag-PH-III.14', {
      camera: { yaw: 3, pitch: 10, scale: 70 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'fwd_qspindle',
          label: 'Travel Forward + ¼ Spindle to Side Support on 2 Pommels',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_cross_front', phGrip: 'cross-leather-l', twist: 0 },
            cwCrossFlank40('pommel-l'),
            { pose: 'ph_rot_inward_45', phGrip: 'pommel-l', twist: 45, activeTwistDeg: 45 },
            { pose: 'ph_side_flank_r', phGrip: 'pommel-l', twist: 90, activeTwistDeg: 45 },
            { pose: 'ph_side_front', phGrip: 'pommels', twist: 90 },
          ], 'q14a_'),
          arrows: [
            makeTwistArrow('q14a_tw', 2, '¼', 1, 0.24),
            makeTravelArc('q14a_arc', rig1.stations, 0, 2, { y: 1.76, radius: 0.78 }),
          ],
        },
        {
          id: 'bwd_qspindle',
          label: 'Travel Backward + ¼ Spindle to Side Support on 2 Pommels',
          rig: rig2,
          segments: buildPhSteps([
            { pose: 'ph_cross_front_l', phGrip: 'cross-leather-l', twist: 180 },
            { pose: 'ph_cross_rear_l', phGrip: 'cross-pommel-l', twist: 180 },
            { pose: 'ph_rot_inward_135', phGrip: 'pommel-l', phSupportHand: 'lHand', lSh: [-72, 10, 0], rSh: [0, -52, 0], twist: 225, activeTwistDeg: 45 },
            { pose: 'ph_side_flank_l_back', phGrip: 'pommel-r', twist: 270, activeTwistDeg: 45 },
            { pose: 'ph_side_rear_back', phGrip: 'pommels', twist: 270 },
          ], 'q14b_'),
          arrows: [
            makeTwistArrow('q14b_tw', 2, '¼', 1, 0.24),
            makeTravelArc('q14b_arc', rig2.stations, 0, 2, { y: 1.76, radius: 0.78 }),
          ],
        },
      ],
    });
  },

  // 16. All travels with 1/2 spindle in side support (CoP Page 8 bottom) — CW spindle (+90 -> +270)
  'cop-mag-PH-III.15': () => {
    const rig1 = makeStripRig(5, { spacing: 1.80 });
    const rig2 = makeStripRig(4, { spacing: 1.82 });
    return wrapSkill('cop-mag-PH-III.15', {
      camera: { yaw: 2, pitch: 10, scale: 70 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'side_tr_half_r1',
          label: 'Side Travel With ½ Spindle',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_side_rear', phGrip: 'leather-left', twist: 90 },
            { pose: 'ph_travel_flank_shift_l', phGrip: 'pommel-l', twist: 135, activeTwistDeg: 45 },
            { pose: 'ph_rot_outward_90', phGrip: 'cross-center', twist: 180, activeTwistDeg: 45 },
            { pose: 'ph_rot_inward_135', phGrip: 'pommel-r', phSupportHand: 'lHand', lSh: [-72, 10, 0], rSh: [0, -52, 0], twist: 225, activeTwistDeg: 45 },
            { pose: 'ph_side_front_back', phGrip: 'pommel-to-leather-r', twist: 270, activeTwistDeg: 45 },
          ], 't15a_'),
          arrows: [
            makeTwistArrow('t15a_tw', 2, '½', 1, 0.26),
            makeTravelArc('t15a_arc', rig1.stations, 0, 2, { y: 1.80, radius: 0.80 }),
          ],
        },
        {
          id: 'side_tr_half_r2',
          label: 'Completion Circle on Right Side',
          rig: rig2,
          segments: buildPhSteps([
            { pose: 'ph_side_flank_l_back', phGrip: 'pommel-r' },
            { pose: 'ph_side_rear_back', phGrip: 'pommel-to-leather-r' },
            { pose: 'ph_side_flank_r_back', phGrip: 'leather-right-1' },
            { pose: 'ph_side_front_back', phGrip: 'leather-right' },
          ], 't15b_'),
          arrows: [],
        },
      ],
    });
  },

  // 17. From an end, side travel with 2x 1/2 spindle to other end (3 rows matching CoP Page 9 top) — CW spindles!
  'cop-mag-PH-III.17': () => {
    const rig1 = makeStripRig(5, { spacing: 1.80 });
    const rig2 = makeStripRig(5, { spacing: 1.80 });
    const rig3 = makeStripRig(4, { spacing: 1.82 });
    return wrapSkill('cop-mag-PH-III.17', {
      camera: { yaw: 2, pitch: 10, scale: 68 },
      layout: { rowGapPx: 16, paddingPx: 14 },
      rows: [
        {
          id: 'sp2x_r1',
          label: '1st ½ Spindle — Left End to Pommels',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_side_rear', phGrip: 'leather-left', twist: 90 },
            { pose: 'ph_travel_flank_shift_l', phGrip: 'pommel-l', twist: 135, activeTwistDeg: 45 },
            { pose: 'ph_rot_outward_90', phGrip: 'cross-center', twist: 180, activeTwistDeg: 45 },
            { pose: 'ph_rot_inward_135', phGrip: 'pommel-r', phSupportHand: 'lHand', lSh: [-72, 10, 0], rSh: [0, -52, 0], twist: 225, activeTwistDeg: 45 },
            { pose: 'ph_side_front_back', phGrip: 'pommels', twist: 270, activeTwistDeg: 45 },
          ], 't17a_'),
          arrows: [
            makeTwistArrow('t17a_tw', 2, '½', 1, 0.26),
            makeTravelArc('t17a_arc', rig1.stations, 0, 2, { y: 1.80, radius: 0.80 }),
          ],
        },
        {
          id: 'sp2x_r2',
          label: '2nd ½ Spindle — Pommels to Right End',
          rig: rig2,
          segments: buildPhSteps([
            { pose: 'ph_side_flank_l_back', phGrip: 'pommel-r', twist: 270 },
            { pose: 'ph_side_rear_back', phGrip: 'pommels', twist: 315, activeTwistDeg: 45 },
            { pose: 'ph_rot_inward_90', phGrip: 'cross-pommel-r', twist: 360, activeTwistDeg: 45 },
            { pose: 'ph_side_flank_r', phGrip: 'leather-right-1', twist: 405, activeTwistDeg: 45 },
            { pose: 'ph_side_front', phGrip: 'leather-right', twist: 450, activeTwistDeg: 45 },
          ], 't17b_'),
          arrows: [
            makeTwistArrow('t17b_tw', 2, '½', 1, 0.26),
            makeTravelArc('t17b_arc', rig2.stations, 2, 4, { y: 1.80, radius: 0.80 }),
          ],
        },
        {
          id: 'sp2x_r3',
          label: 'Completion Circle on Right End',
          rig: rig3,
          segments: buildPhSteps([
            { pose: 'ph_side_flank_l', phGrip: 'leather-right-1', twist: 90 },
            { pose: 'ph_side_rear', phGrip: 'leather-right', twist: 90 },
            { pose: 'ph_side_flank_r', phGrip: 'leather-right-1', twist: 90 },
            { pose: 'ph_side_front', phGrip: 'leather-right', twist: 90 },
          ], 't17c_'),
          arrows: [],
        },
      ],
    });
  },

  // 18. Any travel forward 3/3 with 1/2 spindle from one pommel over the other pommel (CoP Page 9 bottom) — CW spindle!
  'cop-mag-PH-III.22': () => {
    const rig1 = makeStripRig(5, { spacing: 1.80 });
    const rig2 = makeStripRig(5, { spacing: 1.80 });
    return wrapSkill('cop-mag-PH-III.22', {
      camera: { yaw: 3, pitch: 10, scale: 70 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'fwd33_sp_r1',
          label: 'Forward Travel Onto First Pommel — Start ½ Spindle',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_cross_front', phGrip: 'cross-leather-l', twist: 0 },
            cwCrossFlank40('pommel-l'),
            { pose: 'ph_cross_rear', phGrip: 'cross-pommel-l', twist: 0 },
            { pose: 'ph_rot_inward_45', phGrip: 'pommel-l', twist: 45, activeTwistDeg: 45 },
            { pose: 'ph_side_rear', phGrip: 'pommels', twist: 90, activeTwistDeg: 45 },
          ], 't22a_'),
          arrows: [makeTravelArc('t22a_arc', rig1.stations, 0, 3, { y: 1.78, radius: 0.82 })],
        },
        {
          id: 'fwd33_sp_r2',
          label: 'Complete ½ Spindle Over Second Pommel to Far End',
          rig: rig2,
          segments: buildPhSteps([
            { pose: 'ph_side_flank_r', phGrip: 'pommel-r', twist: 90 },
            { pose: 'ph_rot_inward_135', phGrip: 'pommel-r', phSupportHand: 'rHand', rSh: [-72, 10, 0], lSh: [0, -52, 0], twist: 135, activeTwistDeg: 45 },
            { pose: 'ph_cross_front_l', phGrip: 'cross-pommel-r', twist: 180, activeTwistDeg: 45 },
            { pose: 'ph_cross_rear_l', phGrip: 'cross-leather-r', twist: 180 },
            { pose: 'ph_cross_front_l', phGrip: 'cross-leather-r', twist: 180 },
          ], 't22b_'),
          arrows: [makeTwistArrow('t22b_tw', 1, '½', 1, 0.26)],
        },
      ],
    });
  },

  // 19. Travel 3/3 over both pommels with 1/2 spindle (Row 1: Circle, Row 2: Flair) (CoP Page 10 top)
  // STARTS IN CROSS SUPPORT (NOT side support!), travels over both pommels without touching pommels/center, CW ½ spindle!
  'cop-mag-PH-III.23': () => {
    const rig1 = makeStripRig(5, { spacing: 1.82, pommelHalfGap: 0.13, leatherEndOffset: 0.18 });
    const rig2 = makeStripRig(5, { spacing: 1.88, pommelHalfGap: 0.13, leatherEndOffset: 0.18 });
    return wrapSkill('cop-mag-PH-III.23', {
      camera: { yaw: 3, pitch: 10, scale: 70 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'tr33_half_circle',
          label: 'Cross Circle Travel (3/3) Over Both Pommels With ½ Spindle',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_cross_front', phGrip: 'cross-leather-l', twist: 0 },
            cwCrossFlank40('cross-leather-l-1', { activeTwistDeg: 45 }),
            { pose: 'ph_side_rear', phGrip: 'over-both-pommels', twist: 90, activeTwistDeg: 45 },
            { pose: 'ph_rot_inward_135', phGrip: 'leather-right-1', phSupportHand: 'rHand', rSh: [-72, 10, 0], lSh: [0, -52, 0], twist: 135, activeTwistDeg: 45 },
            { pose: 'ph_cross_front_l', phGrip: 'cross-leather-r', twist: 180, activeTwistDeg: 45 },
          ], 't23c_'),
          arrows: [
            makeTwistArrow('t23c_tw', 2, '½', 1, 0.26),
            makeTravelArc('t23c_arc', rig1.stations, 1, 3, { y: 1.80, radius: 0.82 }),
          ],
        },
        {
          id: 'tr33_half_flair',
          label: 'Cross Flair Travel (3/3) Over Both Pommels With ½ Spindle',
          rig: rig2,
          segments: buildPhSteps([
            { pose: 'ph_cross_flair_front', phGrip: 'cross-leather-l', twist: 0 },
            { pose: 'ph_flair_travel_shift_r', phGrip: 'leather-left-1', twist: 45, activeTwistDeg: 45 },
            { pose: 'ph_flair_rear', phGrip: 'over-both-pommels', twist: 90, activeTwistDeg: 45 },
            { pose: 'ph_flair_flank_l', phGrip: 'leather-right-1', twist: 90 },
            { pose: 'ph_cross_flair_front', phGrip: 'cross-leather-r', pitch: -82, twist: 180, activeTwistDeg: 90 },
          ], 't23f_'),
          arrows: [
            makeTwistArrow('t23f_tw', 2, '½', 1, 0.28),
            makeTravelArc('t23f_arc', rig2.stations, 1, 3, { y: 1.88, radius: 0.82 }),
          ],
        },
      ],
    });
  },

  // 20. Any 3/3 travel in flairs with 1/1 spindle inside 2 circles (CoP Page 10 bottom)
  // STARTS IN CROSS SUPPORT FLAIR (NOT side support!), NEVER touches the pommels — ALWAYS on flat leather!
  'cop-mag-PH-III.29': () => {
    const rig1 = makeStripRig(5, { spacing: 2.08, pommelHalfGap: 0.24 });
    const rig2 = makeStripRig(5, { spacing: 1.94, pommelHalfGap: 0.24 });
    return wrapSkill('cop-mag-PH-III.29', {
      camera: { yaw: 3, pitch: 10, scale: 70 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'fl33_sp_r1',
          label: 'First Flair — Cross 3/3 Travel + ½ Spindle (Left Leather to Center Leather)',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_cross_flair_front', phGrip: 'cross-leather-l', twist: 0 },
            { pose: 'ph_flair_travel_shift_r', phGrip: 'leather-left-1', twist: 45, activeTwistDeg: 45 },
            { pose: 'ph_flair_rear', phGrip: 'straddle-pommel-l', twist: 90, activeTwistDeg: 45 },
            { pose: 'ph_flair_flank_l', phGrip: 'leather-center-1', twist: 90 },
            { pose: 'ph_cross_flair_front', phGrip: 'cross-center', pitch: -82, twist: 180, activeTwistDeg: 90 },
          ], 't29a_'),
          arrows: [
            makeTwistArrow('t29a_tw', 2, '½', 1, 0.28),
            makeTravelArc('t29a_tr', rig1.stations, 0, 2, { y: 1.86, radius: 0.78 }),
          ],
        },
        {
          id: 'fl33_sp_r2',
          label: 'Second Flair — Cross 3/3 Travel + 1/1 Spindle (Center Leather to Right Leather)',
          rig: rig2,
          segments: buildPhSteps([
            { pose: 'ph_cross_flair_rear', phGrip: 'cross-center', pitch: 54, twist: 180, lHip: [68, 64, 14], rHip: [128, 64, 14] },
            { pose: 'ph_flair_flank_r_back', phGrip: 'leather-center-1', twist: 270, activeTwistDeg: 90 },
            { pose: 'ph_flair_rear_back', phGrip: 'straddle-pommel-r', twist: 270 },
            // Sideways flair travel shift on right leather with BOTH legs clearly on the viewer side (+Z)
            { pose: 'ph_flair_travel_shift_r', phGrip: 'leather-right-1', phSupportHand: 'rHand', pitch: -48, roll: 0, hipTwist: 55, shoulderTwist: 0, rSh: [-44, 14, 0], lSh: [14, -22, 0], lHip: [120, 24, 10], rHip: [78, 18, 8], twist: 360, activeTwistDeg: 90 },
            { pose: 'ph_cross_flair_front', phGrip: 'cross-leather-r', twist: 360 },
          ], 't29b_'),
          arrows: [
            makeTwistArrow('t29b_tw', 2, '1/1', 1, 0.28),
            makeTravelArc('t29b_tr', rig2.stations, 2, 4, { y: 1.86, radius: 0.78 }),
          ],
        },
      ],
    });
  },

  // 21. Travel forward in cross support (1/2 or 2/3) (CoP Page 11 top)
  'cop-mag-PH-III.32': () => {
    const rig = makeStripRig(6, { spacing: 1.56, stripPadLeft: 0.78, stripPadRight: 0.78 });
    return wrapSkill('cop-mag-PH-III.32', {
      camera: { yaw: 3, pitch: 10, scale: 68 },
      rig,
      segments: buildPhSteps([
        { pose: 'ph_cross_front', phGrip: 'cross-leather-l' },
        fwdCrossFlankR('cross-leather-l-1'),
        { pose: 'ph_cross_rear', phGrip: 'cross-pommel-l' },
        fwdCrossFlankL('cross-center-1'),
        { pose: 'ph_travel_cross_bridge_front', phGrip: 'cross-center' },
        { pose: 'ph_cross_rear', phGrip: 'cross-pommel-r' },
      ], 'cf32_'),
      arrows: [
        makeTravelArc('cf32_a1', rig.stations, 1, 3, { y: 1.76, radius: 0.78 }),
        makeTravelArc('cf32_a2', rig.stations, 3, 5, { y: 1.76, radius: 0.78 }),
      ],
    });
  },

  // 22. Travel forward in cross support with support on leather, pommel, pommel, leather (3/3) (1-2-4-5) (CoP Page 11 bottom)
  'cop-mag-PH-III.33': () => {
    const rig1 = makeStripRig(5, { spacing: 1.80 });
    const rig2 = makeStripRig(5, { spacing: 1.80 });
    return wrapSkill('cop-mag-PH-III.33', {
      camera: { yaw: 3, pitch: 10, scale: 70 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'fwd_1245_r1',
          label: 'Zones 1 → 2 (Left Leather to Pommel L)',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_cross_front', phGrip: 'cross-leather-l' },
            fwdCrossFlankR('cross-leather-l-1'),
            { pose: 'ph_cross_rear', phGrip: 'cross-pommel-l' },
            fwdCrossFlankL('pommel-l'),
            { pose: 'ph_travel_cross_bridge_front', phGrip: 'pommel-to-pommel-r' },
          ], 'cf33a_'),
          arrows: [makeTravelArc('cf33a_arc', rig1.stations, 1, 3, { y: 1.76, radius: 0.80 })],
        },
        {
          id: 'fwd_1245_r2',
          label: 'Zones 4 → 5 (Pommel R to Right Leather)',
          rig: rig2,
          segments: buildPhSteps([
            fwdCrossFlankR('pommel-r'),
            { pose: 'ph_cross_rear', phGrip: 'cross-pommel-r' },
            fwdCrossFlankL('cross-leather-r-1'),
            { pose: 'ph_cross_front', phGrip: 'cross-leather-r' },
            { pose: 'ph_cross_rear', phGrip: 'cross-leather-r' },
          ], 'cf33b_'),
          arrows: [makeTravelArc('cf33b_arc', rig2.stations, 1, 3, { y: 1.76, radius: 0.80 })],
        },
      ],
    });
  },

  // 23. Any other travel forward in cross support to other end (3/3) (CoP Page 12 top)
  'cop-mag-PH-III.34': () => {
    const rig1 = makeStripRig(6, { spacing: 1.76 });
    const rig2 = makeStripRig(5, { spacing: 1.80 });
    return wrapSkill('cop-mag-PH-III.34', {
      camera: { yaw: 3, pitch: 10, scale: 68 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'fwd_other_r1',
          label: 'Forward Cross Travel — Left End to Center Leather',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_cross_front', phGrip: 'cross-leather-l' },
            fwdCrossFlankR('cross-leather-l-1'),
            { pose: 'ph_cross_rear', phGrip: 'cross-center' },
            fwdCrossFlankL('cross-center-1'),
            { pose: 'ph_travel_cross_bridge_front', phGrip: 'cross-center' },
            fwdCrossFlankR('pommel-r'),
          ], 'cf34a_'),
          arrows: [makeTravelArc('cf34a_arc', rig1.stations, 1, 3, { y: 1.76, radius: 0.80 })],
        },
        {
          id: 'fwd_other_r2',
          label: 'Forward Cross Travel — Center to Right End',
          rig: rig2,
          segments: buildPhSteps([
            { pose: 'ph_cross_rear', phGrip: 'cross-pommel-r' },
            fwdCrossFlankL('pommel-r'),
            { pose: 'ph_travel_cross_bridge_front', phGrip: 'cross-leather-r' },
            fwdCrossFlankR('cross-leather-r-1'),
            { pose: 'ph_cross_front', phGrip: 'cross-leather-r' },
          ], 'cf34b_'),
          arrows: [makeTravelArc('cf34b_arc', rig2.stations, 1, 3, { y: 1.76, radius: 0.80 })],
        },
      ],
    });
  },

  // 24. Travel forward in cross support over both pommels (also with hop) (CoP Page 12 bottom)
  // NEVER touches pommels AND NEVER places hands between them!
  'cop-mag-PH-III.35': () => {
    const rig1 = makeStripRig(5, { spacing: 1.82, pommelHalfGap: 0.13, leatherEndOffset: 0.18 });
    const rig2 = makeStripRig(5, { spacing: 1.82, pommelHalfGap: 0.16, leatherEndOffset: 0.22 });
    return wrapSkill('cop-mag-PH-III.35', {
      camera: { yaw: 3, pitch: 10, scale: 70 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'fwd_over_both',
          label: 'Forward Cross Travel Over Both Pommels (1-1 to 5-5)',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_cross_front', phGrip: 'cross-leather-l' },
            fwdCrossFlankR('cross-leather-l-1'),
            { pose: 'ph_cross_rear', phGrip: 'over-both-pommels-cross', twist: 0 },
            fwdCrossFlankL('cross-leather-r-1'),
            { pose: 'ph_cross_front', phGrip: 'cross-leather-r' },
          ], 'cf35a_'),
          arrows: [makeTravelArc('cf35a_arc', rig1.stations, 1, 3, { y: 1.76, radius: 0.82 })],
        },
        {
          id: 'fwd_over_both_hop',
          label: 'Forward Cross Hop Over Both Pommels',
          rig: rig2,
          segments: buildPhSteps([
            { pose: 'ph_cross_front', phGrip: 'cross-leather-l' },
            fwdCrossFlankR('cross-leather-l-1'),
            makeCrossFwdHop(2, rig2.stations),
            fwdCrossFlankL('cross-leather-r-1'),
            { pose: 'ph_cross_front', phGrip: 'cross-leather-r' },
          ], 'cf35b_'),
          arrows: [makeTravelArc('cf35b_arc', rig2.stations, 1, 3, { y: 1.84, radius: 0.88 })],
        },
      ],
    });
  },

  // 25. Travel backward in cross support from one horse part or pommel to another (1/3) (CoP Page 13 top)
  'cop-mag-PH-III.37': () => {
    const rig = makeStripRig(5, { spacing: 1.80 });
    return wrapSkill('cop-mag-PH-III.37', {
      camera: { yaw: 3, pitch: 10, scale: 72 },
      rig,
      segments: buildPhSteps([
        { pose: 'ph_cross_front_l', phGrip: 'cross-leather-l' },
        bwdCrossFlankA('cross-leather-l-1'),
        { pose: 'ph_cross_rear_l', phGrip: 'cross-pommel-l' },
        bwdCrossFlankB('pommel-l'),
        { pose: 'ph_cross_front_l', phGrip: 'cross-pommel-l' },
      ], 'cb37_'),
      arrows: [makeTravelArc('cb37_arc', rig.stations, 1, 3, { y: 1.76, radius: 0.80 })],
    });
  },

  // 26. Travel backward in cross support (1/2 or 2/3) (CoP Page 13 bottom)
  // Goes DIRECTLY from pommel 1 to pommel 2 without touching the center leather in between!
  'cop-mag-PH-III.38': () => {
    const rig = makeStripRig(6, { spacing: 1.66 });
    return wrapSkill('cop-mag-PH-III.38', {
      camera: { yaw: 3, pitch: 10, scale: 68 },
      rig,
      segments: buildPhSteps([
        { pose: 'ph_cross_front_l', phGrip: 'cross-leather-l' },
        bwdCrossFlankA('cross-leather-l-1'),
        { pose: 'ph_cross_rear_l', phGrip: 'cross-pommel-l' },
        bwdCrossFlankB('pommel-l'),
        { pose: 'ph_travel_cross_bridge_rear', phGrip: 'pommel-to-pommel-r' },
        { pose: 'ph_cross_front_l', phGrip: 'cross-pommel-r' },
      ], 'cb38_'),
      arrows: [
        makeTravelArc('cb38_a1', rig.stations, 1, 3, { y: 1.76, radius: 0.78 }),
        makeTravelArc('cb38_a2', rig.stations, 3, 5, { y: 1.76, radius: 0.78 }),
      ],
    });
  },

  // 27. Travel backward in cross support with support on leather, pommel, pommel, leather (3/3) (5-4-2-1) (CoP Page 14 top)
  'cop-mag-PH-III.39': () => {
    const rig1 = makeStripRig(5, { spacing: 1.80 });
    const rig2 = makeStripRig(5, { spacing: 1.80 });
    return wrapSkill('cop-mag-PH-III.39', {
      camera: { yaw: 3, pitch: 10, scale: 70 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'bwd_5421_r1',
          label: 'Zones 5 → 4 (Leather to Pommel)',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_cross_front_l', phGrip: 'cross-leather-l' },
            bwdCrossFlankA('cross-leather-l-1'),
            { pose: 'ph_cross_rear_l', phGrip: 'cross-pommel-l' },
            bwdCrossFlankB('pommel-l'),
            { pose: 'ph_travel_cross_bridge_rear', phGrip: 'pommel-to-pommel-r' },
          ], 'cb39a_'),
          arrows: [makeTravelArc('cb39a_arc', rig1.stations, 1, 3, { y: 1.76, radius: 0.80 })],
        },
        {
          id: 'bwd_5421_r2',
          label: 'Zones 2 → 1 (Pommel to Far Leather)',
          rig: rig2,
          segments: buildPhSteps([
            bwdCrossFlankA('pommel-r'),
            { pose: 'ph_cross_rear_l', phGrip: 'cross-pommel-r' },
            bwdCrossFlankB('cross-leather-r-1'),
            { pose: 'ph_cross_front_l', phGrip: 'cross-leather-r' },
            { pose: 'ph_cross_rear_l', phGrip: 'cross-leather-r' },
          ], 'cb39b_'),
          arrows: [makeTravelArc('cb39b_arc', rig2.stations, 1, 3, { y: 1.76, radius: 0.80 })],
        },
      ],
    });
  },

  // 28. Any other travel backward in cross support to other end (3/3) (CoP Page 14 bottom)
  'cop-mag-PH-III.40': () => {
    const rig1 = makeStripRig(6, { spacing: 1.76 });
    const rig2 = makeStripRig(5, { spacing: 1.80 });
    return wrapSkill('cop-mag-PH-III.40', {
      camera: { yaw: 3, pitch: 10, scale: 68 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'bwd_other_r1',
          label: 'Backward Cross Travel — End to Center Leather',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_cross_front_l', phGrip: 'cross-leather-l' },
            bwdCrossFlankA('cross-leather-l-1'),
            { pose: 'ph_cross_rear_l', phGrip: 'cross-center' },
            bwdCrossFlankB('cross-center-1'),
            { pose: 'ph_travel_cross_bridge_rear', phGrip: 'cross-center' },
            bwdCrossFlankA('pommel-r'),
          ], 'cb40a_'),
          arrows: [makeTravelArc('cb40a_arc', rig1.stations, 1, 3, { y: 1.76, radius: 0.80 })],
        },
        {
          id: 'bwd_other_r2',
          label: 'Backward Cross Travel — Center to Far End',
          rig: rig2,
          segments: buildPhSteps([
            { pose: 'ph_cross_rear_l', phGrip: 'cross-pommel-r' },
            bwdCrossFlankB('pommel-r'),
            { pose: 'ph_travel_cross_bridge_rear', phGrip: 'cross-leather-r' },
            bwdCrossFlankA('cross-leather-r-1'),
            { pose: 'ph_cross_front_l', phGrip: 'cross-leather-r' },
          ], 'cb40b_'),
          arrows: [makeTravelArc('cb40b_arc', rig2.stations, 1, 3, { y: 1.76, radius: 0.80 })],
        },
      ],
    });
  },

  // 29. Travel backward in cross support over both pommels (also with hop) — Row 1 Hop + Row 2 Flair (CoP Page 15 top)
  // NEVER touches pommels AND NEVER places hands between pommels!
  'cop-mag-PH-III.41': () => {
    const rig1 = makeStripRig(5, { spacing: 1.82, pommelHalfGap: 0.16, leatherEndOffset: 0.22 });
    const rig2 = makeStripRig(5, { spacing: 1.88, pommelHalfGap: 0.13, leatherEndOffset: 0.18 });
    return wrapSkill('cop-mag-PH-III.41', {
      camera: { yaw: 3, pitch: 10, scale: 70 },
      layout: { rowGapPx: 18, paddingPx: 14 },
      rows: [
        {
          id: 'bwd_over_both_hop',
          label: 'Backward Cross Travel / Hop Over Both Pommels',
          rig: rig1,
          segments: buildPhSteps([
            { pose: 'ph_cross_front_l', phGrip: 'cross-leather-l' },
            bwdCrossFlankA('cross-leather-l-1'),
            makeCrossBwdHop(2, rig1.stations),
            bwdCrossFlankB('cross-leather-r-1'),
            { pose: 'ph_cross_front_l', phGrip: 'cross-leather-r' },
          ], 'cb41a_'),
          arrows: [makeTravelArc('cb41a_arc', rig1.stations, 1, 3, { y: 1.84, radius: 0.88 })],
        },
        {
          id: 'bwd_over_both_flair',
          label: 'Backward Cross Flair Over Both Pommels (1-1 to 5-5)',
          rig: rig2,
          segments: buildPhSteps([
            { pose: 'ph_cross_flair_front', phGrip: 'cross-leather-l', pitch: -82, twist: 180, lHip: [14, 68, 14], rHip: [14, 68, 14] },
            // Sideways flair flank on left leather (facing viewer, equal-depth L-shape)
            { pose: 'ph_flair_flank_r', phGrip: 'leather-left-1', twist: 90, activeTwistDeg: -90 },
            { pose: 'ph_cross_flair_rear', phGrip: 'cross-leather-r', pitch: 54, twist: 180, activeTwistDeg: 90, lHip: [58, 72, 14], rHip: [58, 72, 14] },
            // Sideway profile cross-flair flank on right leather (facing LEFT, NOT facing viewer!)
            { pose: 'ph_cross_flair_flank_l', phGrip: 'cross-leather-r-1', phSupportHand: 'lHand', pitch: 52, roll: 0, twist: 180, lSh: [-52, 12, 0], rSh: [-24, 18, 0], lHip: [122, 48, 12], rHip: [22, 42, 12] },
            { pose: 'ph_cross_flair_front', phGrip: 'cross-leather-r', pitch: -82, twist: 180, lHip: [14, 68, 14], rHip: [14, 68, 14] },
          ], 'cb41b_'),
          arrows: [makeTravelArc('cb41b_arc', rig2.stations, 1, 3, { y: 1.84, radius: 0.88 })],
        },
      ],
    });
  },

  // 30. Wende from circle (also from Russian wendeswing 180° or 270°) — Dismount off RIGHT END LEATHER (CoP Page 15 bottom)
  // ZERO hands on pommels: half Russian turning RIGHT (CW, +Δtwist) on end leather -> BOTH hands flat on leather with feet WELL ABOVE shoulders
  // -> keep OTHER hand (lHand) on leather while releasing rHand as feet drop BELOW shoulders -> standing landing!
  'cop-mag-PH-IV.1': () => {
    const stations = [-3.3, -1.65, 0.0, 1.65];
    return wrapSkill('cop-mag-PH-IV.1', {
      camera: { yaw: 3, pitch: 10, scale: 72 },
      rig: {
        type: 'PH',
        layout: 'stations',
        stations,
        horseTopY: 1.15,
        bodyLength: 1.18,
        pommelOffsets: [-0.36, -0.02],
        leatherEndOffset: 0.34,
        showFloor: true,
        floorY: 0,
      },
      segments: buildPhSteps([
        // f0: Entry front support on right end leather (both hands flat on leather, head left, legs extending down-right off end!)
        {
          pose: 'ph_cross_front_l',
          phGrip: 'cross-leather-r',
          station: 0,
          role: 'entry',
          twist: 180,
          pitch: -64,
          lHip: [-6, -2, 0],
          rHip: [-6, -2, 0],
        },
        // f1: Russian wendeswing turning to face viewer/front (+Z) with shoulders vertical over hands and legs BEHIND the horse (-Z!)
        {
          pose: 'ph_side_front',
          phGrip: 'leather-right',
          station: 1,
          role: 'setup',
          twist: 90,
          activeTwistDeg: -90,
          roll: 44,
          pitch: 0,
          lSh: [44, 0, 0],
          rSh: [44, 0, 0],
          lHip: [-6, -2, 0],
          rHip: [-6, -2, 0],
        },
        // f2: High Wende peak — BOTH hands flat on right end leather, feet WELL ABOVE shoulder level!
        {
          pose: 'ph_cross_front',
          phGrip: 'cross-leather-r',
          station: 2,
          role: 'core',
          pitch: 132,
          roll: 0,
          twist: -15,
          activeTwistDeg: -105,
          lSh: [128, 12, 0],
          rSh: [128, 12, 0],
          lHip: [-4, -2, 0],
          rHip: [-4, -2, 0],
          arch: 2,
        },
        // f3: Release / descent — OTHER hand (lHand) STILL flat on right end leather, rHand lifted/removed,
        // straight body lowered in front of the horse (+Z) so feet are clearly BELOW shoulder level!
        {
          pose: 'ph_cross_front',
          pins: { lHand: { anchor: 'rightLeather', offset: [0.10, 0, -0.06], ...FLAT_PALM } },
          straightArms: 'up',
          station: 3,
          role: 'core',
          pitch: 44,
          roll: -24,
          twist: 15,
          activeTwistDeg: 30,
          lSh: [46, 8, 0],
          rSh: [118, 24, 0],
          lElb: 0,
          rElb: 0,
          lHip: [4, -2, 0],
          rHip: [4, -2, 0],
        },
        // f4: Clean standing stick on floor mat off right end of horse
        {
          pose: 'stand_arms_up',
          station: 3,
          role: 'exit',
          pos: [3.26, 0.84, 0.24],
          pitch: 0,
          roll: 0,
          twist: 0,
          activeTwistDeg: -15,
          straightArms: false,
          lSh: [152, 14, 0],
          rSh: [152, 14, 0],
          lElb: 0,
          rElb: 0,
          lHip: [0, -2, 0],
          rHip: [0, -2, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: false,
          pins: {
            lFoot: { anchor: 'floorY', offset: [1.61, 0, 0.18], flat: true },
            rFoot: { anchor: 'floorY', offset: [1.61, 0, 0.30], flat: true },
          },
        },
      ], 'wd_'),
      arrows: [
        makeTwistArrow('wd_tw', 1, '½', -1, 0.26),
        { id: 'wd_exit', type: 'swingArc', pivot: [1.05, 1.56, 0], radius: 0.96, startDeg: 132, endDeg: 40 },
      ],
    });
  },
};

const SAMPLE_IDS = new Set([
  'cop-mag-PH-II.2',
  'cop-mag-PH-II.8',
  'cop-mag-PH-II.14',
  'cop-mag-PH-II.28',
  'cop-mag-PH-II.34',
  'cop-mag-PH-III.2',
  'cop-mag-PH-III.4',
  'cop-mag-PH-III.11',
  'cop-mag-PH-III.15',
  'cop-mag-PH-III.33',
  'cop-mag-PH-III.35',
  'cop-mag-PH-III.37',
  'cop-mag-PH-III.41',
  'cop-mag-PH-IV.1',
]);

const isSampleOnly = process.argv.includes('--sample');
fs.mkdirSync(OUT_DIR, { recursive: true });

let written = 0;
for (const meta of targetMeta) {
  if (isSampleOnly && !SAMPLE_IDS.has(meta.id)) continue;
  const builder = BUILDERS[meta.id];
  if (!builder) throw new Error(`Missing builder for ${meta.id}`);
  const spec = builder();
  fs.writeFileSync(path.join(OUT_DIR, `${meta.id}.json`), JSON.stringify(spec, null, 2) + '\n');
  written++;
}
console.log(`Generated ${written} PH skill JSONs into src/kohei/skills/${TARGET_DIR_NAME}/ (${isSampleOnly ? 'SAMPLE' : 'FULL BATCH'})`);
