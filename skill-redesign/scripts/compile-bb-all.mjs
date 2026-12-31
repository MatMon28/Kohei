/**
 * Kohei FIG 2025–2028 WAG Balance Beam (BB) — Deterministic Compiler (89 Active Skills, 39 Deferred)
 *
 * Generates all 89 active WAG BB engineVersion: 2 JSONs organized into 12 lettered families (A–L)
 * so entire families can be addressed and refined by letter during review.
 * 39 complex/specialized skills are explicitly deferred for dedicated individual authoring later.
 *
 * Usage:
 *   node scripts/compile-bb-all.mjs               # emit all 89 active skills
 *   node scripts/compile-bb-all.mjs --sample      # emit 12 representative sample skills (1 per family A–L)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const metaPath = path.join(rootDir, 'src/kohei/target-metadata.json');
const outDir = path.join(rootDir, 'src/kohei/skills/base_bb_all');
const manifestOutPath = path.join(rootDir, 'src/kohei/bb-family-groups.json');
const deferredOutPath = path.join(rootDir, 'src/kohei/bb-deferred-skills.json');

const targetMeta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
const metaById = new Map(targetMeta.map((m) => [m.id, m]));

const BEAM_Y = 1.25;

// ─────────────────────────────────────────────────────────────────────────────
// Deferred Skills (39 skills removed from batch & visualization — to be reworked individually later)
// ─────────────────────────────────────────────────────────────────────────────
export const DEFERRED_BY_FAMILY = [
  {
    letter: 'A',
    ids: [
      'cop-wag-BB-1.102', 'cop-wag-BB-1.103', 'cop-wag-BB-1.204', 'cop-wag-BB-1.304', 'cop-wag-BB-1.105',
    ],
  },
  {
    letter: 'B',
    ids: [
      'cop-wag-BB-1.108', 'cop-wag-BB-1.208', 'cop-wag-BB-1.308', 'cop-wag-BB-1.210',
      'cop-wag-BB-1.310', 'cop-wag-BB-1.111', 'cop-wag-BB-1.211', 'cop-wag-BB-1.311',
      'cop-wag-BB-1.411', 'cop-wag-BB-1.312', 'cop-wag-BB-1.313', 'cop-wag-BB-1.413',
      'cop-wag-BB-1.314',
    ],
  },
  {
    letter: 'C',
    ids: [
      'cop-wag-BB-1.315',
    ],
  },
  {
    letter: 'G',
    ids: [
      'cop-wag-BB-4.203', 'cop-wag-BB-4.305', 'cop-wag-BB-4.208', 'cop-wag-BB-4.308',
      'cop-wag-BB-4.309', 'cop-wag-BB-4.210', 'cop-wag-BB-4.310',
    ],
  },
  {
    letter: 'H',
    ids: [
      'cop-wag-BB-5.405', 'cop-wag-BB-5.505', 'cop-wag-BB-5.206', 'cop-wag-BB-5.306',
      'cop-wag-BB-5.406', 'cop-wag-BB-5.207', 'cop-wag-BB-5.307',
    ],
  },
  {
    letter: 'I',
    ids: [
      'cop-wag-BB-5.408', 'cop-wag-BB-5.411', 'cop-wag-BB-5.511',
    ],
  },
  {
    letter: 'J',
    ids: [
      'cop-wag-BB-6.101', 'cop-wag-BB-6.201', 'cop-wag-BB-6.301', 'cop-wag-BB-6.501',
    ],
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Active Lettered Family Manifest (A–L, exact 88 skills)
// ─────────────────────────────────────────────────────────────────────────────
export const FAMILY_GROUPS = [
  {
    letter: 'A',
    title: 'Mounts: Leaps, Jumps & Split-Sit Mounts',
    ids: [
      'cop-wag-BB-1.101', 'cop-wag-BB-1.201', 'cop-wag-BB-1.401',
      'cop-wag-BB-1.302', 'cop-wag-BB-1.402', 'cop-wag-BB-1.305', 'cop-wag-BB-1.405',
    ],
    sampleId: 'cop-wag-BB-1.302',
  },
  {
    letter: 'B',
    title: 'Mounts: Roll, Handspring & Jump-to-Handstand Mounts',
    ids: [
      'cop-wag-BB-1.207', 'cop-wag-BB-1.309', 'cop-wag-BB-1.114',
    ],
    sampleId: 'cop-wag-BB-1.114',
  },
  {
    letter: 'C',
    title: 'Mounts: Round-Off & Salto Mounts',
    ids: [
      'cop-wag-BB-1.416', 'cop-wag-BB-1.516', 'cop-wag-BB-1.616', 'cop-wag-BB-1.716',
      'cop-wag-BB-1.317', 'cop-wag-BB-1.417', 'cop-wag-BB-1.517',
      'cop-wag-BB-1.518', 'cop-wag-BB-1.618', 'cop-wag-BB-1.718',
    ],
    sampleId: 'cop-wag-BB-1.317',
  },
  {
    letter: 'D',
    title: 'Dance: Split, Switch, Straddle & Pike Leaps/Jumps',
    ids: [
      'cop-wag-BB-2.302', 'cop-wag-BB-2.402', 'cop-wag-BB-2.303', 'cop-wag-BB-2.403',
      'cop-wag-BB-2.204', 'cop-wag-BB-2.404', 'cop-wag-BB-2.105', 'cop-wag-BB-2.405',
      'cop-wag-BB-2.206', 'cop-wag-BB-2.306', 'cop-wag-BB-2.207', 'cop-wag-BB-2.407',
    ],
    sampleId: 'cop-wag-BB-2.204',
  },
  {
    letter: 'E',
    title: 'Dance: Ring, Sheep, Stretched, Cat, Tuck & Wolf Jumps',
    ids: [
      'cop-wag-BB-2.208', 'cop-wag-BB-2.308', 'cop-wag-BB-2.408', 'cop-wag-BB-2.209',
      'cop-wag-BB-2.110', 'cop-wag-BB-2.210', 'cop-wag-BB-2.310', 'cop-wag-BB-2.211',
      'cop-wag-BB-2.311', 'cop-wag-BB-2.411', 'cop-wag-BB-2.112', 'cop-wag-BB-2.412',
    ],
    sampleId: 'cop-wag-BB-2.411',
  },
  {
    letter: 'F',
    title: 'Dance: Pirouette Turns',
    ids: [
      'cop-wag-BB-3.401', 'cop-wag-BB-3.501', 'cop-wag-BB-3.405', 'cop-wag-BB-3.505',
    ],
    sampleId: 'cop-wag-BB-3.401',
  },
  {
    letter: 'G',
    title: 'Acro Non-Flight: Backward Walkovers',
    ids: [
      'cop-wag-BB-4.109', 'cop-wag-BB-4.209',
    ],
    sampleId: 'cop-wag-BB-4.109',
  },
  {
    letter: 'H',
    title: 'Acro Flight: Handsprings & Flic-Flacs',
    ids: [
      'cop-wag-BB-5.201', 'cop-wag-BB-5.301', 'cop-wag-BB-5.401', 'cop-wag-BB-5.501',
      'cop-wag-BB-5.402', 'cop-wag-BB-5.303', 'cop-wag-BB-5.403', 'cop-wag-BB-5.304',
      'cop-wag-BB-5.404', 'cop-wag-BB-5.407',
    ],
    sampleId: 'cop-wag-BB-5.401',
  },
  {
    letter: 'I',
    title: 'Acro Flight: On-Beam Forward, Arabian & Backward Saltos',
    ids: [
      'cop-wag-BB-5.410', 'cop-wag-BB-5.510', 'cop-wag-BB-5.611', 'cop-wag-BB-5.612',
      'cop-wag-BB-5.712',
    ],
    sampleId: 'cop-wag-BB-5.612',
  },
  {
    letter: 'J',
    title: 'Dismounts: Forward & Arabian Saltos',
    ids: [
      'cop-wag-BB-6.102', 'cop-wag-BB-6.202', 'cop-wag-BB-6.302', 'cop-wag-BB-6.602',
      'cop-wag-BB-6.203', 'cop-wag-BB-6.303', 'cop-wag-BB-6.403', 'cop-wag-BB-6.703',
    ],
    sampleId: 'cop-wag-BB-6.302',
  },
  {
    letter: 'K',
    title: 'Dismounts: Backward Saltos & Doubles',
    ids: [
      'cop-wag-BB-6.104', 'cop-wag-BB-6.304', 'cop-wag-BB-6.404', 'cop-wag-BB-6.604',
      'cop-wag-BB-6.505', 'cop-wag-BB-6.705', 'cop-wag-BB-6.805',
    ],
    sampleId: 'cop-wag-BB-6.404',
  },
  {
    letter: 'L',
    title: 'Dismounts: Gainer Saltos Side & End of Beam',
    ids: [
      'cop-wag-BB-6.206', 'cop-wag-BB-6.306', 'cop-wag-BB-6.406', 'cop-wag-BB-6.606',
      'cop-wag-BB-6.207', 'cop-wag-BB-6.307', 'cop-wag-BB-6.407', 'cop-wag-BB-6.507',
    ],
    sampleId: 'cop-wag-BB-6.307',
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Shared Geometric & Kinematic Primitives
// ─────────────────────────────────────────────────────────────────────────────
const round2 = (n) => Math.round(n * 100) / 100;
const round3 = (n) => Math.round(n * 1000) / 1000;

function baseSpec(id, payload) {
  const m = metaById.get(id);
  if (!m) throw new Error(`Unknown metadata ID: ${id}`);
  return {
    id,
    engineVersion: 2,
    discipline: 'WAG',
    apparatus: 'BB',
    nameEn: m.nameEn,
    originalRef: m.originalRef,
    ...payload,
  };
}

function sideRig(xStart, xEnd, floorY = 0.85, opts = null) {
  const r = { type: 'BB', view: 'side', xStart: round2(xStart), xEnd: round2(xEnd), beamY: BEAM_Y, floorY };
  if (Array.isArray(opts)) {
    r.stations = opts.map(round2);
  } else if (opts && typeof opts === 'object') {
    if (Array.isArray(opts.stations)) r.stations = opts.stations.map(round2);
    if (opts.springboardX != null) r.springboardX = round2(opts.springboardX);
    if (opts.springboardDir != null) r.springboardDir = opts.springboardDir;
    if (opts.singleLeg !== undefined) r.singleLeg = opts.singleLeg;
    if (opts.floorXStart != null) r.floorXStart = round2(opts.floorXStart);
    if (opts.floorXEnd != null) r.floorXEnd = round2(opts.floorXEnd);
  }
  return r;
}

function endRig(stations, springboardX = null) {
  const r = { type: 'BB', view: 'end', stations: stations.map(round2), beamY: BEAM_Y, floorY: 0 };
  if (springboardX != null) r.springboardX = round2(springboardX);
  return r;
}

function phase(id, opts) {
  return { type: 'StaticPhaseSegment', id, ...opts };
}

/**
 * Uncrossed flat hand pins for ANY twist AND pitch angle on a horizontal surface (beam or floor).
 * Accounts for pitch inversion (rotPitch(180) negates X so pCos = cos(pitch) keeps lHand/rHand
 * aligned with lShoulder/rShoulder in both upright supports and inverted side handstands!).
 */
function handPins(x, y, twistDeg, {
  pitch = 0,
  halfSpan = 0.10,
  oneArm = null,
  staggerX = 0.035,
  surfaceNormal = [0, 1, 0],
} = {}) {
  const rad = (twistDeg * Math.PI) / 180;
  const pCos = Math.cos((pitch * Math.PI) / 180);
  // Right shoulder world XZ direction under rotPitch(pitch) * rotY(twist):
  // [-sin(t)*cos(p), 0, cos(t)]
  const rx = -Math.sin(rad) * pCos;
  const rz = Math.cos(rad);
  // Forward vector in world XZ: [cos(t)*cos(p), 0, sin(t)]
  const fx = Math.cos(rad) * pCos;
  const fz = Math.sin(rad);
  // Clamp Z span to beam width (~0.045) when shoulders face along X so hands sit neatly on the beam
  const zScale = Math.abs(rz) > 0.6 ? Math.min(halfSpan, 0.045) : halfSpan;
  const xStag = Math.abs(rz) > 0.6 ? staggerX : 0;

  const rPos = [round3(x + rx * halfSpan + fx * xStag), round3(y), round3(rz * zScale + fz * xStag * 0.2)];
  const lPos = [round3(x - rx * halfSpan - fx * xStag), round3(y), round3(-rz * zScale - fz * xStag * 0.2)];
  const pins = {};
  if (oneArm !== 'r') pins.lHand = { pos: oneArm === 'l' ? [round3(x), round3(y), 0] : lPos, flat: true, surfaceNormal };
  if (oneArm !== 'l') pins.rHand = { pos: oneArm === 'r' ? [round3(x), round3(y), 0] : rPos, flat: true, surfaceNormal };
  return pins;
}

/** Nearest multiple of 360 to a reference pitch (for continuous somersault landing pitch). */
function nearestTurnBase(pitchVal = 0) {
  return Math.round(pitchVal / 360) * 360;
}

/** Balanced facing sign along X: +1 when facing right (cos >= 0), -1 when facing left (cos < 0). */
function facingSignX(twistDeg) {
  const c = Math.cos((twistDeg * Math.PI) / 180);
  // Front/back-facing (±90°) stands must NOT tilt sideways in XY (return 0)
  return Math.abs(c) < 0.25 ? 0 : (c >= 0 ? 1 : -1);
}

function standBeam(id, x, twist = 0, extra = {}) {
  return phase(id, {
    role: extra.role || 'entry',
    emphasis: extra.emphasis || extra.role || 'entry',
    pos: [round2(x), 2.04, 0],
    pitch: extra.pitch ?? 0,
    twist,
    arch: extra.arch ?? 4,
    lSh: extra.lSh ?? [158, 12, 0],
    rSh: extra.rSh ?? [158, 12, 0],
    lElb: extra.lElb ?? 6,
    rElb: extra.rElb ?? 6,
    lHip: extra.lHip ?? [0, 0, 0],
    rHip: extra.rHip ?? [0, 0, 0],
    lKnee: extra.lKnee ?? 0,
    rKnee: extra.rKnee ?? 0,
    legsTogether: extra.legsTogether ?? true,
    lFootFlat: true,
    rFootFlat: true,
    anchor: { joint: 'feetMid', to: [round2(x), BEAM_Y, 0] },
    ...extra,
  });
}

/**
 * Balanced two-foot gymnastics landing:
 * - Shoulders sit directly over the feet line (thorax.x ≈ ankle.x, ±2.5cm)
 * - Exact mirror for facing-left (twist = ±180, -540, -900) via facingSignX(twist)
 * - Grounded feet rest 100% parallel to the floor/beam
 */
function landBeam(id, x, twist = 0, extra = {}) {
  const y = extra.floorY ?? BEAM_Y;
  const z = extra.z ?? 0;
  const base360 = extra.pitchBase != null ? extra.pitchBase : nearestTurnBase(extra.pitch ?? 0);
  const fSign = facingSignX(twist);
  const { pitchBase: _pb, floorY: _fy, z: _z, ...rest } = extra;
  return phase(id, {
    role: 'exit',
    emphasis: 'exit',
    pos: [round2(x), round2(y + 0.78), z],
    pitch: base360 + 16 * fSign,
    twist,
    arch: -6,
    headTilt: 4,
    lSh: [118, 16, 0],
    rSh: [118, 16, 0],
    lElb: 8,
    rElb: 8,
    lHip: [36, 0, 0],
    rHip: [36, 0, 0],
    lKnee: 24,
    rKnee: 24,
    legsTogether: rest.legsTogether ?? true,
    lFootFlat: true,
    rFootFlat: true,
    allowBentLegs: true,
    anchor: { joint: 'feetMid', to: [round2(x), y, z] },
    ...rest,
    // Always preserve facing-correct balanced pitch unless caller explicitly overrides rawPitch
    ...(rest.rawPitch != null ? { pitch: rest.rawPitch } : { pitch: base360 + 16 * fSign }),
  });
}

/**
 * Balanced one-foot landing / arabesque:
 * - Support knee slightly bent (16–18°)
 * - Arched torso with shoulders forward over support foot (exact mirror for left-facing!)
 * - Arms swept BACK (not forward) on arabesque & mirrored landings (D5/D6/A1–A3)
 */
function landOneFoot(id, x, twist = 0, { y = BEAM_Y, arabesque = false, extra = {} } = {}) {
  const base360 = extra.pitchBase != null ? extra.pitchBase : nearestTurnBase(extra.pitch ?? 0);
  const fSign = facingSignX(twist);
  const { pitchBase: _pb, pitch: _p, ...rest } = extra;
  return phase(id, {
    role: 'exit',
    emphasis: 'exit',
    pos: [round2(x), round2(y + 0.80), 0],
    pitch: base360 + (arabesque ? 14 : 12) * fSign,
    twist,
    arch: arabesque ? 22 : 12,
    headTilt: arabesque ? 8 : 4,
    // Arms raised HIGH and swept slightly BACK (flex > 180° -> wrist ~+35cm above, ~33cm behind shoulder)
    lSh: arabesque ? [214, 22, 0] : [202, 20, 0],
    rSh: arabesque ? [214, 22, 0] : [202, 20, 0],
    lElb: 8,
    rElb: 8,
    lHip: arabesque ? [-90, 2, 0] : [-44, 0, 0],
    rHip: [18, 0, 0],
    lKnee: 0,
    rKnee: arabesque ? 18 : 16,
    allowBentLegs: true,
    rFootFlat: true,
    lFootFlat: false,
    anchor: { joint: 'rFoot', to: [round2(x), y, 0] },
    ...rest,
  });
}

/** End pose for Cat leap (front leg raised & bent in front) and Scissors leap (front leg raised & stretched in front).
 *  Plants rFoot (near/support leg) on beam and holds lLeg (far/high leg from apex) raised in front — matches CoP E5/E6/E7!
 */
function landFrontLeg(id, x, twist = 0, { bent = true, y = BEAM_Y, extra = {} } = {}) {
  const fSign = facingSignX(twist);
  return phase(id, {
    role: 'exit',
    emphasis: 'exit',
    pos: [round2(x), round2(y + 0.82), 0],
    pitch: 4 * fSign,
    twist,
    arch: 6,
    headTilt: 4,
    lSh: [108, 42, 0],
    rSh: [108, 42, 0],
    lElb: 8,
    rElb: 8,
    lHip: [bent ? 76 : 78, 0, 0],
    rHip: [4, 0, 0],
    lKnee: bent ? 96 : 0,
    rKnee: 12,
    allowBentLegs: true,
    lFootFlat: false,
    rFootFlat: true,
    anchor: { joint: 'rFoot', to: [round2(x), y, 0] },
    ...extra,
  });
}

function prepRunFloor(id, x, y = 0, extra = {}) {
  const z = extra.z ?? 0;
  const { z: _z, ...rest } = extra;
  return phase(id, {
    role: 'entry',
    emphasis: 'entry',
    pos: [round2(x), round2(y + 0.78), z],
    pitch: 14,
    twist: 0,
    arch: 4,
    lSh: [-30, 18, 0],
    rSh: [64, 20, 0],
    lElb: 14,
    rElb: 14,
    lHip: [-34, 0, 0],
    rHip: [34, 0, 0],
    lKnee: 16,
    rKnee: 22,
    allowBentLegs: true,
    rFootFlat: true,
    lFootFlat: false,
    anchor: { joint: 'rFoot', to: [round2(x), y, z] },
    ...rest,
  });
}

function boardTakeoff(id, x, { y = 0.21, z = 0, twist = 0, oneLeg = false, pitch = 10, extra = {} } = {}) {
  const fSign = facingSignX(twist);
  return phase(id, {
    role: 'setup',
    emphasis: 'setup',
    pos: [round2(x), round2(y + 0.84), z],
    pitch: pitch * fSign,
    twist,
    arch: 8,
    lSh: [152, 14, 0],
    rSh: [152, 14, 0],
    lElb: 6,
    rElb: 6,
    lHip: oneLeg ? [-24, 0, 0] : [20, 0, 0],
    rHip: oneLeg ? [58, 0, 0] : [20, 0, 0],
    lKnee: oneLeg ? 0 : 18,
    rKnee: oneLeg ? 0 : 18,
    legsTogether: !oneLeg,
    allowBentLegs: !oneLeg,
    lFootFlat: true,
    rFootFlat: !oneLeg,
    anchor: { joint: oneLeg ? 'lFoot' : 'feetMid', to: [round2(x), y, z] },
    ...extra,
  });
}

function handstandBeam(id, x, twist = 180, {
  y = BEAM_Y,
  oneArm = null,
  pitch = 180,
  lHip = [0, 0, 0],
  rHip = [0, 0, 0],
  legsTogether = true,
  arch = 2,
  extra = {},
} = {}) {
  const rad = (twist * Math.PI) / 180;
  // Front-facing or back-facing handstands (twist ≈ ±90°): keep headTilt small (4°) so renderer
  // renders true front/back view instead of flipping into sideways profile (f2Len > 0.28)!
  const isFrontOrBack = Math.abs(Math.sin(rad)) > 0.7;
  const freeArm = oneArm === 'l'
    ? { rSh: [42, 74, 0], rElb: 10, lSh: [176, 4, 0], lElb: 0 }
    : (oneArm === 'r' ? { lSh: [42, 74, 0], lElb: 10, rSh: [176, 4, 0], rElb: 0 } : { lSh: [176, 5, 0], rSh: [176, 5, 0], lElb: 0, rElb: 0 });
  return phase(id, {
    role: 'core',
    emphasis: 'core',
    pos: [round2(x), round2(y + 0.96), 0],
    pitch,
    twist,
    arch,
    headTilt: isFrontOrBack ? 4 : 18,
    ...freeArm,
    lHip,
    rHip,
    lKnee: 0,
    rKnee: 0,
    legsTogether,
    handFlat: true,
    straightArms: 'up',
    pins: handPins(x, y, twist, { pitch, oneArm }),
    ...extra,
  });
}

function splitSitBeam(id, x, twist = 0, { y = BEAM_Y, extra = {} } = {}) {
  return phase(id, {
    role: 'exit',
    emphasis: 'exit',
    // Pelvis close to beam top (y + 0.09 = 1.34m, above solidBounds maxY=1.22m) with 180° flat split resting along beam
    pos: [round2(x), round2(y + 0.09), 0],
    pitch: 2 * facingSignX(twist),
    twist,
    arch: 8,
    headTilt: 4,
    lSh: [142, 34, 0],
    rSh: [142, 34, 0],
    lElb: 8,
    rElb: 8,
    lHip: [-90, 2, 0],
    rHip: [90, 2, 0],
    lKnee: 0,
    rKnee: 0,
    legsTogether: false,
    ...extra,
  });
}

/**
 * Cross straddle sit on beam:
 * - Legs straddling BEHIND the gymnast (lHip/rHip negative flexion [-38, 36, 0])
 * - Hands planted IN FRONT of the gymnast on the beam (x + 0.26 * fwd)
 * - Works identically for facing-right (twist=0) and facing-left (twist=±180)!
 */
function crossStraddleSit(id, x, twist = 0, { y = BEAM_Y, extra = {} } = {}) {
  const fwd = facingSignX(twist);
  return phase(id, {
    role: 'exit',
    emphasis: 'exit',
    pos: [round2(x), round2(y + 0.16), 0],
    pitch: 22 * fwd,
    twist,
    arch: 6,
    headTilt: 6,
    lSh: [34, 14, 0],
    rSh: [34, 14, 0],
    lElb: 0,
    rElb: 0,
    lHip: [-38, 36, 0],
    rHip: [-38, 36, 0],
    lKnee: 0,
    rKnee: 0,
    legsTogether: false,
    handFlat: true,
    straightArms: 'up',
    pins: handPins(x + fwd * 0.26, y, twist, { pitch: 22 * fwd, halfSpan: 0.05 }),
    ...extra,
  });
}

function rearSupportEnd(id, x, { y = BEAM_Y, twist = 0, extra = {} } = {}) {
  const fwd = facingSignX(twist);
  return phase(id, {
    role: 'exit',
    emphasis: 'exit',
    pos: [round2(x + 0.06 * fwd), round2(y + 0.22), 0],
    pitch: -8 * fwd,
    twist,
    arch: -4,
    lSh: [-18, 12, 0],
    rSh: [-18, 12, 0],
    lElb: 0,
    rElb: 0,
    lHip: [96, 4, 0],
    rHip: [96, 4, 0],
    lKnee: 0,
    rKnee: 0,
    legsTogether: true,
    handFlat: true,
    straightArms: 'up',
    pins: handPins(x, y, twist, { halfSpan: 0.06 }),
    ...extra,
  });
}

function crossSitThigh(id, x, { y = BEAM_Y, extra = {} } = {}) {
  return phase(id, {
    role: 'exit',
    emphasis: 'exit',
    pos: [round2(x), round2(y + 0.12), 0],
    pitch: 4,
    twist: 90,
    arch: 6,
    lSh: [20, 48, 0],
    rSh: [20, 48, 0],
    lElb: 8,
    rElb: 8,
    lHip: [42, 16, 0],
    rHip: [36, 12, 0],
    lKnee: 12,
    rKnee: 14,
    allowBentLegs: true,
    legsTogether: false,
    ...extra,
  });
}

/** Bent-arm pose overrides applied during twisting flight phases (L, K, J, I, C). */
function twistArmOverride(shape) {
  if (shape === 'tuck') {
    return { lSh: [64, 14, 0], rSh: [64, 14, 0], lElb: 96, rElb: 96, allowBentArms: true };
  }
  if (shape === 'pike') {
    return { lSh: [72, 16, 0], rSh: [72, 16, 0], lElb: 88, rElb: 88, allowBentArms: true };
  }
  // Stretched / layout twist: arms bent neatly tight across chest
  return { lSh: [34, 14, 0], rSh: [34, 14, 0], lElb: 108, rElb: 108, allowBentArms: true };
}

function twistArrow(phaseIdx, turns, { dir = -1, radius = 0.25, labelOffset = 'auto', extra = {} } = {}) {
  return { id: `tw_${phaseIdx}_${turns.replace('/', '_')}`, type: 'twistArrow', phase: phaseIdx, turns, dir, radius, labelOffset, ...extra };
}

function holdBadge(phaseIdx, { text = '2s', offset = [0.36, 0.24, 0] } = {}) {
  return { id: `hold_${phaseIdx}`, type: 'holdBadge', phase: phaseIdx, text, offset };
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY A — Mounts: Leaps, Jumps & Split-Sit Mounts (7 active skills)
// ─────────────────────────────────────────────────────────────────────────────
function buildLeapMountRow(pfx, { switchLeg = false, split180 = false, arabesqueEnd = false, twist180 = false, splitSit = false, diagonal = false, twoFoot = false }) {
  const segs = [];
  const arrows = [];
  if (splitSit) {
    // A11 (1.305) & A12 (1.405): flight frame closer to beam, final split sit touching beam, springboard shown
    const rig = sideRig(-0.4, 3.6, 0, { springboardX: -0.85, singleLeg: 'left', floorXStart: -2.35, floorXEnd: 3.7 });
    segs.push(prepRunFloor(`${pfx}_0`, -1.95, 0));
    if (twoFoot) {
      segs.push(boardTakeoff(`${pfx}_1`, -0.95, { y: 0.21, oneLeg: false }));
    } else {
      segs.push(boardTakeoff(`${pfx}_1`, -0.95, { y: 0.21, oneLeg: true, pitch: 8 }));
    }
    if (switchLeg && twist180) {
      segs.push(phase(`${pfx}_2`, {
        role: 'setup', emphasis: 'setup', pos: [0.25, 2.04, 0], pitch: 4, twist: 0, activeTwistDeg: -180,
        arch: 8, lSh: [132, 34, 0], rSh: [132, 34, 0], lElb: 8, rElb: 8,
        lHip: [-42, 2, 0], rHip: [62, 2, 0], lKnee: 0, rKnee: 0,
      }));
      segs.push(phase(`${pfx}_3`, {
        role: 'core', emphasis: 'core', pos: [1.35, 2.12, 0], pitch: 4, twist: -90, activeTwistDeg: -180,
        arch: 12, lSh: [148, 30, 0], rSh: [148, 30, 0], lElb: 8, rElb: 8,
        lHip: [84, 4, 0], rHip: [-84, 4, 0], lKnee: 0, rKnee: 0,
      }));
      segs.push(splitSitBeam(`${pfx}_4`, 2.65, -180, { extra: { activeTwistDeg: -180 } }));
      arrows.push(twistArrow(3, '1/2', { dir: -1, radius: 0.28, labelOffset: [0, -1.15] }));
    } else if (switchLeg) {
      segs.push(phase(`${pfx}_2`, {
        role: 'setup', emphasis: 'setup', pos: [0.20, 2.04, 0], pitch: 4, twist: 0,
        arch: 10, lSh: [128, 34, 0], rSh: [128, 34, 0], lElb: 8, rElb: 8,
        lHip: [-36, 2, 0], rHip: [56, 2, 0], lKnee: 0, rKnee: 0,
      }));
      segs.push(phase(`${pfx}_3`, {
        role: 'core', emphasis: 'core', pose: 'split_leap', pos: [1.38, 2.12, 0], pitch: 4, twist: 0,
        arch: 16, lSh: [148, 28, 0], rSh: [148, 28, 0], lElb: 8, rElb: 8,
        lHip: [86, 4, 0], rHip: [-86, 4, 0], lKnee: 0, rKnee: 0,
      }));
      segs.push(splitSitBeam(`${pfx}_4`, 2.75, 0));
    } else {
      segs.push(phase(`${pfx}_2`, {
        role: 'core', emphasis: 'core', pose: 'split_leap', pos: [0.65, 2.10, 0], pitch: 4, twist: 0,
        arch: 16, lSh: [146, 28, 0], rSh: [146, 28, 0], lElb: 8, rElb: 8,
        lHip: [-86, 4, 0], rHip: [86, 4, 0], lKnee: 0, rKnee: 0,
      }));
      segs.push(splitSitBeam(`${pfx}_3`, 2.35, 0));
    }
    return { rig, camera: { yaw: diagonal ? 12 : 6, pitch: 2, scale: 68 }, segments: segs, arrows };
  }

  // End-of-beam leap mount to stand / arabesque (springboard + single left leg on short beam + slightly bent landing leg)
  const rig = sideRig(1.05, 3.35, 0, { springboardX: -0.72, singleLeg: 'left', floorXStart: -2.35, floorXEnd: 3.45 });
  segs.push(prepRunFloor(`${pfx}_0`, -1.95, 0));
  segs.push(boardTakeoff(`${pfx}_1`, -0.82, { y: 0.21, oneLeg: true, pitch: 8 }));
  if (switchLeg) {
    segs.push(phase(`${pfx}_2`, {
      role: 'setup', emphasis: 'setup', pos: [0.22, 2.18, 0], pitch: 4, twist: 0,
      arch: 10, lSh: [134, 28, 0], rSh: [134, 28, 0], lElb: 8, rElb: 8,
      lHip: [-32, 2, 0], rHip: [58, 2, 0], lKnee: 0, rKnee: 0,
    }));
    segs.push(phase(`${pfx}_3`, {
      role: 'core', emphasis: 'core', pose: 'split_leap', pos: [1.45, 2.54, 0], pitch: 4, twist: 0,
      arch: 18, lSh: [152, 26, 0], rSh: [152, 26, 0], lElb: 8, rElb: 8,
      lHip: [88, 4, 0], rHip: [-88, 4, 0], lKnee: 0, rKnee: 0,
    }));
    segs.push(landOneFoot(`${pfx}_4`, 2.72, 0, { arabesque: true }));
  } else {
    segs.push(phase(`${pfx}_2`, {
      role: 'core', emphasis: 'core', pose: 'split_leap', pos: [0.62, 2.46, 0], pitch: 4, twist: 0,
      arch: 16, lSh: [150, 26, 0], rSh: [150, 26, 0], lElb: 8, rElb: 8,
      lHip: split180 ? [-88, 4, 0] : [-66, 2, 0],
      rHip: split180 ? [88, 4, 0] : [74, 2, 0],
      lKnee: 0, rKnee: 0,
    }));
    segs.push(landOneFoot(`${pfx}_3`, 2.25, 0, { arabesque: arabesqueEnd || !split180 }));
  }
  return { rig, camera: { yaw: 5, pitch: 2, scale: 70 }, segments: segs, arrows };
}

/**
 * A5 (1.302) & A6 (1.402): Side/diagonal straight jump mount with 1/2 or 1/1 turn.
 * Shows the beam running right next to the gymnast when on the springboard (approach at z = +0.28 in front of beam).
 */
function buildStraightJumpMount(id, turnDeg) {
  const turnsLabel = turnDeg === 360 ? '1/1' : '1/2';
  const landX = turnDeg === 360 ? 3.12 : 1.98;
  const rig = sideRig(-1.95, landX + 0.65, 0, {
    springboardX: -0.78,
    singleLeg: 'right',
    floorXStart: -2.45,
    floorXEnd: landX + 0.75,
  });
  const segs = [
    prepRunFloor('m_run', -2.05, 0, { z: 0.28 }),
    boardTakeoff('m_to', -0.88, { y: 0.21, z: 0.28, oneLeg: false, pitch: 6 }),
  ];
  const steps = turnDeg === 360 ? [90, 180, 270] : [90];
  steps.forEach((tw, i) => {
    const x = 0.28 + i * 0.88;
    const y = 2.46 + (i === Math.floor(steps.length / 2) ? 0.20 : 0.08);
    segs.push(phase(`m_tw_${i}`, {
      role: 'core', emphasis: 'core', pos: [round2(x), round2(y), 0],
      pitch: 0, twist: -tw, activeTwistDeg: -turnDeg,
      arch: 4, lSh: [168, 12, 0], rSh: [168, 12, 0], lElb: 4, rElb: 4,
      lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
    }));
  });
  segs.push(landBeam('m_land', landX, -turnDeg, { activeTwistDeg: -turnDeg }));
  return baseSpec(id, {
    rig,
    camera: { yaw: 10, pitch: 4, scale: 68 },
    segments: segs,
    arrows: [twistArrow(turnDeg === 360 ? 3 : 2, turnsLabel, { dir: -1, radius: 0.26, labelOffset: [0, -1.65] })],
  });
}

function buildFamilyA() {
  const out = {};
  // A1: 1.101 Leap to arabesque
  out['cop-wag-BB-1.101'] = baseSpec('cop-wag-BB-1.101', buildLeapMountRow('m101', { split180: false, arabesqueEnd: true }));

  // A2: 1.201 Split leap (180°) — 2 rows (end-of-beam + diagonal)
  out['cop-wag-BB-1.201'] = baseSpec('cop-wag-BB-1.201', {
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'split_leap_end', ...buildLeapMountRow('r0', { split180: true, arabesqueEnd: true }) },
      { id: 'split_leap_diag', ...buildLeapMountRow('r1', { split180: true, arabesqueEnd: true, diagonal: true }) },
    ],
  });

  // A3: 1.401 Leap forward with leg change to cross split
  out['cop-wag-BB-1.401'] = baseSpec('cop-wag-BB-1.401', buildLeapMountRow('m401', { switchLeg: true, split180: true, arabesqueEnd: true }));

  // A5: 1.302 Straight jump 1/2 turn
  out['cop-wag-BB-1.302'] = buildStraightJumpMount('cop-wag-BB-1.302', 180);

  // A6: 1.402 Jump 1/1 turn
  out['cop-wag-BB-1.402'] = buildStraightJumpMount('cop-wag-BB-1.402', 360);

  // A11: 1.305 Free jump to cross split sit (2 rows: two-foot jump + change-leg leap Dick)
  out['cop-wag-BB-1.305'] = baseSpec('cop-wag-BB-1.305', {
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'free_jump_split_sit', ...buildLeapMountRow('m305a', { splitSit: true, twoFoot: true, diagonal: true }) },
      { id: 'dick_switch_split_sit', ...buildLeapMountRow('m305b', { splitSit: true, switchLeg: true, diagonal: true }) },
    ],
  });

  // A12: 1.405 Leap with leg change and 1/2 turn (180°) to free cross split sit
  out['cop-wag-BB-1.405'] = baseSpec('cop-wag-BB-1.405', buildLeapMountRow('m405', { splitSit: true, switchLeg: true, twist180: true, diagonal: true }));

  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY B — Mounts: Roll, Handspring & Jump-to-Handstand Mounts (3 active skills)
// ─────────────────────────────────────────────────────────────────────────────
function buildFamilyB() {
  const out = {};

  // B1: 1.207 Jump to roll forward (2 rows) — with springboard
  out['cop-wag-BB-1.207'] = baseSpec('cop-wag-BB-1.207', {
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      {
        id: 'jump_roll_fwd',
        rig: sideRig(-0.2, 4.2, 0, { springboardX: -0.85, singleLeg: 'left', floorXStart: -1.85, floorXEnd: 4.3 }),
        camera: { yaw: 6, pitch: 2, scale: 64 },
        segments: [
          boardTakeoff('r207a_0', -0.95, { y: 0.21, pitch: 22 }),
          phase('r207a_1', {
            role: 'setup', emphasis: 'setup', pos: [0.35, 1.88, 0], pitch: 122, twist: 0,
            arch: -16, headTilt: -22, lSh: [124, 24, 0], rSh: [124, 24, 0], lElb: 64, rElb: 64,
            lHip: [84, 0, 0], rHip: [84, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
            allowBentArms: true, handFlat: true, pins: handPins(0.35, BEAM_Y, 0, { pitch: 122 }),
          }),
          phase('r207a_2', {
            role: 'core', emphasis: 'core', pos: [1.55, 1.72, 0], pitch: 215, twist: 0,
            arch: -28, headTilt: -24, lSh: [76, 18, 0], rSh: [76, 18, 0], lElb: 72, rElb: 72,
            lHip: [118, 0, 0], rHip: [118, 0, 0], lKnee: 112, rKnee: 112, allowBentLegs: true, legsTogether: true,
          }),
          phase('r207a_3', {
            role: 'core', emphasis: 'core', pos: [2.65, 1.36, 0], pitch: 350, twist: 0,
            arch: -14, lSh: [92, 18, 0], rSh: [92, 18, 0], lElb: 28, rElb: 28,
            lHip: [112, 0, 0], rHip: [112, 0, 0], lKnee: 96, rKnee: 96, allowBentLegs: true, legsTogether: true,
          }),
          standBeam('r207a_4', 3.72, 0, { role: 'exit', pitch: 360 }),
        ],
        arrows: [],
      },
      {
        id: 'straddle_swing_roll_fwd',
        rig: sideRig(-0.2, 4.4, 0, { springboardX: -0.85, singleLeg: 'left', floorXStart: -1.85, floorXEnd: 4.5 }),
        camera: { yaw: 10, pitch: 4, scale: 62 },
        segments: [
          boardTakeoff('r207b_0', -0.95, { y: 0.21, pitch: 14 }),
          phase('r207b_1', {
            role: 'setup', emphasis: 'setup', pos: [0.35, 1.66, 0], pitch: 6, twist: 0,
            arch: -8, lSh: [12, 12, 0], rSh: [12, 12, 0], lElb: 0, rElb: 0,
            lHip: [96, 52, 14], rHip: [96, 52, 14], lKnee: 0, rKnee: 0, legsTogether: false,
            handFlat: true, straightArms: 'up', pins: handPins(0.35, BEAM_Y, 0),
          }),
          phase('r207b_2', {
            role: 'core', emphasis: 'core', pos: [1.55, 1.88, 0], pitch: 132, twist: 0,
            arch: -10, headTilt: -20, lSh: [132, 22, 0], rSh: [132, 22, 0], lElb: 56, rElb: 56,
            lHip: [62, 0, 0], rHip: [62, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
            allowBentArms: true, handFlat: true, pins: handPins(1.55, BEAM_Y, 0, { pitch: 132 }),
          }),
          phase('r207b_3', {
            role: 'core', emphasis: 'core', pos: [2.72, 1.38, 0], pitch: 344, twist: 0,
            arch: -14, lSh: [96, 18, 0], rSh: [96, 18, 0], lElb: 28, rElb: 28,
            lHip: [112, 0, 0], rHip: [112, 0, 0], lKnee: 96, rKnee: 96, allowBentLegs: true, legsTogether: true,
          }),
          standBeam('r207b_4', 3.82, 0, { role: 'exit', pitch: 360 }),
        ],
        arrows: [],
      },
    ],
  });

  // B5: 1.309 Jump to HS w/ pike -> handspring forward (2 rows) — springboard + handspring fixes + balanced landing
  const hsHandspringMountRow = (pfx, twoFeet) => {
    const rig = sideRig(-0.2, 4.4, 0, { springboardX: -0.95, singleLeg: 'left', floorXStart: -1.95, floorXEnd: 4.5 });
    return {
      rig,
      camera: { yaw: 5, pitch: 2, scale: 62 },
      segments: [
        boardTakeoff(`${pfx}_0`, -1.05, { y: 0.21, pitch: 18 }),
        phase(`${pfx}_1`, {
          role: 'setup', emphasis: 'setup', pos: [0.35, 2.04, 0], pitch: 148, twist: 0,
          arch: -8, headTilt: 18, lSh: [170, 6, 0], rSh: [170, 6, 0], lElb: 0, rElb: 0,
          lHip: [62, 0, 0], rHip: [62, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
          handFlat: true, straightArms: 'up', pins: handPins(0.35, BEAM_Y, 0, { pitch: 148 }),
        }),
        handstandBeam(`${pfx}_2`, 1.45, 0, { pitch: 184, arch: 14 }),
        phase(`${pfx}_3`, {
          role: 'core', emphasis: 'core', pos: [2.62, 2.26, 0], pitch: 306, twist: 0,
          arch: 34, headTilt: 28, lSh: [164, 10, 0], rSh: [164, 10, 0], lElb: 0, rElb: 0,
          lHip: twoFeet ? [-24, 0, 0] : [-52, 0, 0], rHip: twoFeet ? [-24, 0, 0] : [22, 0, 0],
          lKnee: 0, rKnee: 0, legsTogether: twoFeet,
        }),
        twoFeet
          ? landBeam(`${pfx}_4`, 3.85, 0, { pitchBase: 360 })
          : landOneFoot(`${pfx}_4`, 3.85, 0, { extra: { pitchBase: 360 } }),
      ],
      arrows: [],
    };
  };
  out['cop-wag-BB-1.309'] = baseSpec('cop-wag-BB-1.309', {
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'hs_handspring_stepout', ...hsHandspringMountRow('m309a', false) },
      { id: 'hs_handspring_2feet', ...hsHandspringMountRow('m309b', true) },
    ],
  });

  // B15: 1.114 Jump to HS bent or straight legs – lower (2 rows) — springboard + added frame after HS + legs-back crossStraddleSit
  const jumpHsRow = (pfx, bent) => ({
    rig: sideRig(-0.2, 4.4, 0, { springboardX: -0.95, singleLeg: 'left', floorXStart: -1.95, floorXEnd: 4.5 }),
    camera: { yaw: 6, pitch: 2, scale: 62 },
    segments: [
      boardTakeoff(`${pfx}_0`, -1.05, { y: 0.21, pitch: 18 }),
      phase(`${pfx}_1`, {
        role: 'setup', emphasis: 'setup', pos: [0.30, 2.00, 0], pitch: 144, twist: 0,
        arch: -8, headTilt: 16, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 0, rElb: 0,
        lHip: [bent ? 92 : 66, 0, 0], rHip: [bent ? 92 : 66, 0, 0],
        lKnee: bent ? 104 : 0, rKnee: bent ? 104 : 0, allowBentLegs: bent, legsTogether: true,
        handFlat: true, straightArms: 'up', pins: handPins(0.30, BEAM_Y, 0, { pitch: 144 }),
      }),
      handstandBeam(`${pfx}_2`, 1.42, 0),
      phase(`${pfx}_3`, {
        role: 'setup', emphasis: 'setup', pos: [2.56, 1.84, 0], pitch: 112, twist: 0,
        arch: 12, headTilt: 14, lSh: [112, 12, 0], rSh: [112, 12, 0], lElb: 0, rElb: 0,
        lHip: [-16, 26, 0], rHip: [-16, 26, 0], lKnee: 0, rKnee: 0, legsTogether: false,
        handFlat: true, straightArms: 'up', pins: handPins(2.56, BEAM_Y, 0, { pitch: 112 }),
      }),
      crossStraddleSit(`${pfx}_4`, 3.72, 0),
    ],
    arrows: [],
  });
  out['cop-wag-BB-1.114'] = baseSpec('cop-wag-BB-1.114', {
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'jump_hs_bent', ...jumpHsRow('m114a', true) },
      { id: 'jump_hs_straight', ...jumpHsRow('m114b', false) },
    ],
  });

  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY C — Mounts: Aerial & Round-Off / Salto Mounts (11 active skills)
// ─────────────────────────────────────────────────────────────────────────────
function buildSaltoMountRow(pfx, { forward = true, shape = 'tuck', twistDeg = 0, arabian = false, roundOff = false }) {
  const segs = [];
  const arrows = [];
  const startTwist = (forward && !arabian) ? 0 : 180;

  if (roundOff) {
    segs.push(phase(`${pfx}_ro`, {
      role: 'entry', emphasis: 'entry', pos: [-2.45, 0.96, 0], pitch: 180, twist: 180,
      arch: 6, headTilt: 18, lSh: [176, 6, 0], rSh: [176, 6, 0], lElb: 0, rElb: 0,
      lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
      handFlat: true, straightArms: 'up', pins: handPins(-2.45, 0, 180, { pitch: 180 }),
    }));
  }

  segs.push(boardTakeoff(`${pfx}_to`, -1.15, {
    y: 0.21,
    twist: startTwist,
    pitch: forward && !arabian ? 14 : 12,
    extra: arabian ? { activeTwistDeg: -180 } : (twistDeg ? { activeTwistDeg: -twistDeg } : {}),
  }));

  const dir = 'CW';
  const totalTwist = arabian ? 180 : twistDeg;
  const endTwist = startTwist - totalTwist;
  const poseCfg = shape === 'tuck'
    ? { pose: 'tuck', arch: -30, lHip: [122, 0, 0], rHip: [122, 0, 0], lKnee: 120, rKnee: 120, allowBentLegs: true, allowBentArms: true }
    : shape === 'pike'
      ? { pose: 'pike', arch: -20, lHip: [114, 0, 0], rHip: [114, 0, 0], lKnee: 0, rKnee: 0 }
      : { pose: 'layout', arch: 6, lHip: [-4, 0, 0], rHip: [-4, 0, 0], lKnee: 0, rKnee: 0 };

  const twistStartT = arabian ? 0.05 : 0.12;
  const twistEndT = arabian ? 0.34 : 0.86;
  const tVals = totalTwist >= 360 ? [0.14, 0.40, 0.66, 0.88] : [0.22, 0.52, 0.80];
  const flEndX = totalTwist >= 360 ? 3.22 : 2.52;
  segs.push({
    type: 'ParabolicFlightSegment',
    id: `${pfx}_fl`,
    startPos: [-0.88, 1.38, 0],
    endPos: [flEndX, 2.24, 0],
    apexY: shape === 'layout' ? 3.32 : 3.12,
    direction: dir,
    startPitch: 24,
    somersaultDeg: 312,
    startTwist,
    twistDeg: -totalTwist,
    twistStartT,
    twistEndT,
    legsTogether: true,
    tValues: tVals,
    keyPoses: tVals.map((t, idx) => {
      const isTwisting = totalTwist > 0 && t >= twistStartT && t <= twistEndT + 0.04;
      const armFix = isTwisting ? twistArmOverride(shape) : {};
      if (idx === tVals.length - 1) {
        return {
          t, ...poseCfg, ...armFix,
          arch: -6, lHip: [32, 0, 0], rHip: [32, 0, 0],
          lKnee: shape === 'tuck' ? 36 : 0, rKnee: shape === 'tuck' ? 36 : 0,
        };
      }
      return { t, ...poseCfg, ...armFix };
    }),
  });

  const landX = round2(flEndX + 0.35);
  segs.push(landBeam(`${pfx}_land`, landX, endTwist, {
    pitchBase: 360,
    ...(totalTwist ? { activeTwistDeg: -totalTwist } : {}),
  }));

  if (totalTwist > 0) {
    const label = totalTwist === 180 ? '1/2' : '1/1';
    const twIdx = (roundOff ? 2 : 1) + (arabian ? 0 : 1);
    arrows.push(twistArrow(twIdx, label, { dir: -1, radius: 0.25 }));
  }

  return {
    rig: sideRig(0.35, round2(flEndX + 0.95), 0, {
      springboardX: -1.05,
      singleLeg: 'left',
      floorXStart: roundOff ? -2.95 : -2.15,
      floorXEnd: round2(flEndX + 1.05),
    }),
    camera: { yaw: 6, pitch: 2, scale: 58 },
    segments: segs,
    arrows,
  };
}

/**
 * C5 (1.317), C6 (1.417), C7 (1.517): Round-off flic-flac mounts.
 * - Springboard shown on floor
 * - Legs spread cleanly from handstand position through the following swing-down / step-out frames
 * - Fixed crossStraddleSit (legs back, hands in front) & balanced landings
 */
function buildRoFlicMountRow(pfx, { twistDeg = 0, oneArm = false, endKind = 'stand' }) {
  const segs = [
    boardTakeoff(`${pfx}_to`, -1.05, { y: 0.21, twist: 180, pitch: 12, extra: twistDeg ? { activeTwistDeg: -twistDeg } : {} }),
  ];
  const arrows = [];
  let hsX = 1.15;
  if (twistDeg === 0) {
    segs.push(phase(`${pfx}_arch`, {
      role: 'setup', emphasis: 'setup', pos: [-0.05, 2.28, 0], pitch: 88, twist: 180,
      arch: 24, headTilt: 24, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 0, rElb: 0,
      lHip: [-16, 0, 0], rHip: [-16, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
    }));
  } else {
    const steps = twistDeg >= 360 ? 3 : 2;
    const stepDeg = twistDeg / steps;
    for (let s = 1; s <= steps; s++) {
      const x = round2(-0.15 + (s - 1) * 1.02);
      const frac = s / (steps + 1);
      segs.push(phase(`${pfx}_tw${s}`, {
        role: 'core', emphasis: 'core', pos: [x, round2(2.26 + frac * 0.14), 0],
        pitch: Math.round(62 + frac * 98),
        twist: 180 - Math.round(stepDeg * s),
        activeTwistDeg: -twistDeg,
        arch: 10, headTilt: 16, lSh: [168, 10, 0], rSh: [168, 10, 0], lElb: 0, rElb: 0,
        lHip: [-6, 0, 0], rHip: [-6, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
      }));
    }
    hsX = round2(-0.15 + steps * 1.02);
    arrows.push(twistArrow(Math.ceil(steps / 2), twistDeg === 270 ? '3/4' : '1/1', { dir: -1, radius: 0.25 }));
  }

  const endTw = 180 - twistDeg;
  const isSideHandstand = Math.abs(Math.sin((endTw * Math.PI) / 180)) > 0.7;
  // Spread legs already in handstand (straddle for crossStraddleSit, split/stride for cross stand;
  // on 270° side handstand like 1.517 top row, arrive legs-together in F4 then wide V-straddle hands-on-beam in F5!)
  const hsHips = endKind === 'straddleSit'
    ? { lHip: [-14, 34, 0], rHip: [-14, 34, 0], legsTogether: false }
    : isSideHandstand
      ? { lHip: [0, 0, 0], rHip: [0, 0, 0], legsTogether: true }
      : { lHip: [-44, 0, 0], rHip: [44, 0, 0], legsTogether: false };
  segs.push(handstandBeam(`${pfx}_hs`, hsX, endTw, {
    oneArm: oneArm ? 'l' : null,
    pitch: isSideHandstand ? 174 : 182,
    ...hsHips,
    extra: twistDeg ? { activeTwistDeg: -twistDeg } : {},
  }));

  if (endKind === 'straddleSit') {
    segs.push(phase(`${pfx}_sw`, {
      role: 'setup', emphasis: 'setup', pos: [round2(hsX + 1.02), 1.88, 0], pitch: 242, twist: endTw,
      ...(twistDeg ? { activeTwistDeg: -twistDeg } : {}),
      arch: 12, lSh: [122, 12, 0], rSh: [122, 12, 0], lElb: 0, rElb: 0,
      lHip: [-24, 38, 0], rHip: [-24, 38, 0], lKnee: 0, rKnee: 0, legsTogether: false,
      handFlat: true, straightArms: 'up', pins: handPins(hsX + 1.02, BEAM_Y, endTw, { pitch: 242 }),
    }));
    segs.push(crossStraddleSit(`${pfx}_end`, hsX + 2.02, endTw, { extra: twistDeg ? { activeTwistDeg: -twistDeg } : {} }));
  } else if (isSideHandstand) {
    // 1.517 (top row frame 5): hands pinned cleanly on beam with wide side V-straddle spread legs (CoP p.18)
    const f5X = round2(hsX + 1.02);
    segs.push(phase(`${pfx}_snap`, {
      role: 'core', emphasis: 'core', pos: [f5X, 2.20, 0], pitch: 180, twist: endTw,
      ...(twistDeg ? { activeTwistDeg: -twistDeg } : {}),
      arch: 0, headTilt: 4, lSh: [176, 8, 0], rSh: [176, 8, 0], lElb: 0, rElb: 0,
      lHip: [0, 52, 0], rHip: [0, 52, 0], lKnee: 0, rKnee: 0, legsTogether: false,
      handFlat: true, straightArms: 'up', pins: handPins(f5X, BEAM_Y, endTw, { pitch: 180 }),
    }));
    segs.push(landBeam(`${pfx}_end`, hsX + 2.05, endTw, { pitchBase: 360, ...(twistDeg ? { activeTwistDeg: -twistDeg } : {}) }));
  } else {
    segs.push(phase(`${pfx}_snap`, {
      role: 'setup', emphasis: 'setup', pos: [round2(hsX + 1.02), 2.18, 0], pitch: 292, twist: endTw,
      ...(twistDeg ? { activeTwistDeg: -twistDeg } : {}),
      arch: 16, lSh: [158, 10, 0], rSh: [158, 10, 0], lElb: 0, rElb: 0,
      lHip: [-46, 0, 0], rHip: [34, 0, 0], lKnee: 0, rKnee: 0, legsTogether: false,
    }));
    segs.push(landBeam(`${pfx}_end`, hsX + 2.05, endTw, { pitchBase: 360, ...(twistDeg ? { activeTwistDeg: -twistDeg } : {}) }));
  }
  return {
    rig: sideRig(0.35, hsX + 2.65, 0, {
      springboardX: -0.95,
      singleLeg: 'left',
      floorXStart: -1.95,
      floorXEnd: hsX + 2.75,
    }),
    camera: { yaw: 6, pitch: 2, scale: 62 },
    segments: segs,
    arrows,
  };
}

function buildFamilyC() {
  const out = {};
  // C1 (1.315) deferred to DEFERRED_BY_FAMILY for dedicated individual authoring later.

  // C1–C4 (now 1.416–1.716): Forward & Arabian salto mounts
  out['cop-wag-BB-1.416'] = baseSpec('cop-wag-BB-1.416', buildSaltoMountRow('m416', { forward: true, shape: 'tuck' }));
  out['cop-wag-BB-1.516'] = baseSpec('cop-wag-BB-1.516', buildSaltoMountRow('m516', { forward: true, shape: 'pike' }));
  out['cop-wag-BB-1.616'] = baseSpec('cop-wag-BB-1.616', buildSaltoMountRow('m616', { forward: true, shape: 'tuck', twistDeg: 180 }));
  out['cop-wag-BB-1.716'] = baseSpec('cop-wag-BB-1.716', buildSaltoMountRow('m716', { forward: false, shape: 'tuck', arabian: true, roundOff: true }));

  // C6–C8: Round-off flic-flac mounts (spread legs from HS onwards!)
  out['cop-wag-BB-1.317'] = baseSpec('cop-wag-BB-1.317', buildRoFlicMountRow('m317', { endKind: 'straddleSit' }));
  out['cop-wag-BB-1.417'] = baseSpec('cop-wag-BB-1.417', {
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'ro_ff_2arm', ...buildRoFlicMountRow('m417a', { oneArm: false, endKind: 'stand' }) },
      { id: 'ro_ff_1arm', ...buildRoFlicMountRow('m417b', { oneArm: true, endKind: 'stand' }) },
    ],
  });
  out['cop-wag-BB-1.517'] = baseSpec('cop-wag-BB-1.517', {
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'ro_ff_270_stand', ...buildRoFlicMountRow('m517a', { twistDeg: 270, endKind: 'stand' }) },
      { id: 'ro_ff_360_straddle_sit', ...buildRoFlicMountRow('m517b', { twistDeg: 360, endKind: 'straddleSit' }) },
    ],
  });

  // C9–C11: Round-off backward salto mounts
  out['cop-wag-BB-1.518'] = baseSpec('cop-wag-BB-1.518', buildSaltoMountRow('m518', { forward: false, shape: 'layout', roundOff: true }));
  out['cop-wag-BB-1.618'] = baseSpec('cop-wag-BB-1.618', buildSaltoMountRow('m618', { forward: false, shape: 'tuck', twistDeg: 360, roundOff: true }));
  out['cop-wag-BB-1.718'] = baseSpec('cop-wag-BB-1.718', buildSaltoMountRow('m718', { forward: false, shape: 'layout', twistDeg: 360, roundOff: true }));

  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY D & E — Dance Leaps & Jumps (24 active skills, extending bb_leap_v3)
// ─────────────────────────────────────────────────────────────────────────────
function buildDanceJumpRow(pfx, {
  entry = 'twoFoot', // 'twoFoot' | 'leap' | 'hop'
  apexKind = 'split', // 'split' | 'straddle' | 'sideSplit' | 'pike' | 'wolf' | 'tuck' | 'stretched' | 'stretchedHoriz' | 'ring' | 'stagRing' | 'sheep' | 'yangBo' | 'cat' | 'scissors' | 'sissoneRing' | 'fouette' | 'tourJete'
  switchLeg = false,
  turnDeg = 0, // 0, 90, 180, 360, 540
  turnDir = null, // explicit +1 or -1 override (defaults to +1 for 90° viewer-facing turns, -1 otherwise)
  endView = false, // D3 (2.303) & D4 (2.403): end-of-beam pedestal POV matching CoP pp. 21–22
  swapEntryLegs = false, // D7 (2.105) & D8 (2.405): switch legs in 1st frame ONLY so near leg swings forward into F2
  landMode = 'twoFoot', // 'twoFoot' | 'oneFoot' | 'arabesque' | 'catEnd' | 'scissorsEnd'
  keepShapeAllFlight = false, // E10 (2.411): keep tucked bent legs on ALL flying frames
}) {
  const segs = [];
  const arrows = [];
  const twSign = turnDir != null ? turnDir : (endView && turnDeg === 180 ? 1 : (turnDeg === 90 ? 1 : -1));
  const activeTw = turnDeg ? { activeTwistDeg: twSign * turnDeg } : {};

  let startTw = 0;
  let midTwists;
  let apexSlot;
  if (endView) {
    // End-of-beam POV (D3 180° & D4 360°): straddle pike apex and final landing face viewer (+90° mod 360)
    if (turnDeg === 180) {
      startTw = -90;
      midTwists = [0, 90];
      apexSlot = 1;
    } else {
      startTw = 90;
      midTwists = [-30, -150, -270];
      apexSlot = 2;
    }
  } else {
    // Side-view twist schedules keeping EVERY step <= 135° AND apex cleanly SIDEWAYS (or +90° facing viewer for 1/4 turns)
    midTwists = turnDeg === 0
      ? [0]
      : turnDeg === 90
        ? [twSign * 90]
        : turnDeg === 180
          ? [-45, -180] // F1 turning, F2 APEX SIDEWAYS LEFT (-180°)
          : turnDeg === 360
            ? [-120, -180, -300] // F1 turn, F2 APEX SIDEWAYS LEFT (-180°), F3 turn
            : [-135, -180, -315, -450]; // 540°: 4 mid-air frames, F2 APEX SIDEWAYS LEFT (-180°)
    apexSlot = turnDeg === 180 ? 1 : (turnDeg >= 360 ? 1 : 0);
  }

  const hasPreSwitch = switchLeg || apexKind === 'cat' || apexKind === 'scissors' || apexKind === 'tourJete';
  const count = 2 + (hasPreSwitch ? 1 : 0) + midTwists.length;
  const stepX = (apexKind === 'split' || apexKind === 'ring' || apexKind === 'yangBo') ? 1.20 : 1.04;
  const startX = -((count - 1) * stepX) / 2;
  const xs = Array.from({ length: count }, (_, i) => round2(startX + i * stepX));
  const rig = endView ? endRig(xs) : sideRig(xs[0] - 0.65, xs[xs.length - 1] + 0.65, 0.85, xs);

  // Frame 0: Entry
  if (entry === 'leap' || entry === 'hop') {
    const entryLegs = swapEntryLegs
      ? {
        lHip: [28, 0, 0], rHip: [-24, 0, 0], lKnee: 16, rKnee: 4,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[0], BEAM_Y, 0] },
      }
      : {
        lHip: [-24, 0, 0], rHip: [28, 0, 0], lKnee: 4, rKnee: 16,
        lFootFlat: false, rFootFlat: true, anchor: { joint: 'rFoot', to: [xs[0], BEAM_Y, 0] },
      };
    segs.push(phase(`${pfx}_0`, {
      role: 'entry', emphasis: 'entry', pos: [xs[0], 2.04, 0], pitch: 8 * facingSignX(startTw), twist: startTw, ...activeTw,
      arch: 4, lSh: [64, 24, 0], rSh: [-24, 20, 0], lElb: 12, rElb: 12,
      allowBentLegs: true, ...entryLegs,
    }));
  } else {
    segs.push(phase(`${pfx}_0`, {
      role: 'entry', emphasis: 'entry', pos: [xs[0], 1.98, 0], pitch: 10 * facingSignX(startTw), twist: startTw, ...activeTw,
      arch: -4, lSh: [-28, 18, 0], rSh: [-28, 18, 0], lElb: 12, rElb: 12,
      lHip: [40, 0, 0], rHip: [40, 0, 0], lKnee: 46, rKnee: 46, allowBentLegs: true, legsTogether: true,
      lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [xs[0], BEAM_Y, 0] },
    }));
  }

  let idx = 1;
  // Optional pre-switch / first leg swing / cat knee / tour jete takeoff
  if (hasPreSwitch) {
    const prePose = apexKind === 'cat'
      ? { lHip: [-12, 0, 0], rHip: [96, 2, 0], lKnee: 0, rKnee: 104, allowBentLegs: true, lSh: [128, 28, 0], rSh: [128, 28, 0] }
      : apexKind === 'scissors'
        ? { lHip: [-18, 0, 0], rHip: [96, 2, 0], lKnee: 0, rKnee: 0, lSh: [128, 28, 0], rSh: [128, 28, 0] }
        : { lHip: [-24, 2, 0], rHip: [58, 2, 0], lKnee: 0, rKnee: 0, lSh: [132, 28, 0], rSh: [132, 28, 0] };
    const preTw = apexKind === 'tourJete' ? -45 : (turnDeg === 90 ? twSign * 35 : 0);
    segs.push(phase(`${pfx}_${idx}`, {
      role: 'setup', emphasis: 'setup', pos: [xs[idx], 2.26, 0], pitch: turnDeg === 90 ? 0 : 4,
      twist: preTw,
      ...activeTw,
      arch: 8, lElb: 8, rElb: 8, ...prePose,
    }));
    idx++;
  }

  // Apex poses: upright untitled torso (pitch: 0) on hops/jumps; wolf jump leans shoulders slightly forward along facing direction
  const apexPoses = {
    split: { pose: 'split_leap', pitch: 2, arch: 18, lSh: [152, 28, 0], rSh: [152, 28, 0], lElb: 8, rElb: 8, lHip: [88, 4, 0], rHip: [-88, 4, 0], lKnee: 0, rKnee: 0 },
    straddle: { pitch: 0, arch: -4, lSh: [112, 34, 0], rSh: [112, 34, 0], lElb: 8, rElb: 8, lHip: [96, 58, 14], rHip: [96, 58, 14], lKnee: 0, rKnee: 0 },
    sideSplit: { pitch: 0, arch: 6, lSh: [136, 48, 0], rSh: [136, 48, 0], lElb: 8, rElb: 8, lHip: [12, 86, 0], rHip: [12, 86, 0], lKnee: 0, rKnee: 0 },
    pike: { pitch: 0, arch: -10, lSh: [98, 12, 0], rSh: [98, 12, 0], lElb: 8, rElb: 8, lHip: [108, 0, 0], rHip: [108, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true },
    wolf: { pose: 'wolf_jump', pitch: 18, arch: -14, lSh: [94, 16, 0], rSh: [94, 16, 0], lElb: 8, rElb: 8, lHip: [108, 2, 0], rHip: [112, 12, 0], lKnee: 0, rKnee: 112, allowBentLegs: true },
    tuck: { pitch: 0, arch: -8, lSh: [148, 18, 0], rSh: [148, 18, 0], lElb: 12, rElb: 12, lHip: [118, 0, 0], rHip: [118, 0, 0], lKnee: 124, rKnee: 124, allowBentLegs: true, legsTogether: true },
    stretched: { pitch: 0, arch: 4, lSh: [170, 10, 0], rSh: [170, 10, 0], lElb: 4, rElb: 4, lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true },
    // E4 (2.209 top row): 1/2 twist hop with leg stretched horizontal forward (lLeg raised, flows into rFoot landFrontLeg)
    stretchedHoriz: { pitch: 0, arch: 4, lSh: [164, 14, 0], rSh: [164, 14, 0], lElb: 6, rElb: 6, lHip: [90, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0, legsTogether: false },
    ring: { pose: 'ring_leap', pitch: 4, arch: 36, headTilt: 36, lSh: [152, 26, 0], rSh: [152, 26, 0], lElb: 10, rElb: 10, lHip: [86, 4, 0], rHip: [-78, 4, 0], lKnee: 0, rKnee: 114, allowBentLegs: true },
    stagRing: { pose: 'stag_ring', pitch: 4, arch: 36, headTilt: 36, lSh: [150, 28, 0], rSh: [150, 28, 0], lElb: 10, rElb: 10, lHip: [84, 4, 0], rHip: [-78, 4, 0], lKnee: 72, rKnee: 116, allowBentLegs: true },
    sissoneRing: { pose: 'ring_leap', pitch: 12, arch: 36, headTilt: 36, lSh: [150, 26, 0], rSh: [150, 26, 0], lElb: 10, rElb: 10, lHip: [58, 4, 0], rHip: [-84, 4, 0], lKnee: 0, rKnee: 114, allowBentLegs: true },
    sheep: { pose: 'sheep_jump', pitch: 4, arch: 40, headTilt: 38, lSh: [154, 24, 0], rSh: [154, 24, 0], lElb: 10, rElb: 10, lHip: [-54, 0, 0], rHip: [-54, 0, 0], lKnee: 124, rKnee: 124, allowBentLegs: true, legsTogether: true },
    // E3 (2.408 bottom row Yang Bo): exact 180° flat horizontal split (72 + 108 = 180°) with deep upper-back arch & head drop
    yangBo: { pitch: -18, arch: 66, headTilt: 58, lSh: [152, 30, 0], rSh: [152, 30, 0], lElb: 10, rElb: 10, lHip: [72, 4, 0], rHip: [-108, 4, 0], lKnee: 0, rKnee: 0 },
    cat: { pitch: 0, arch: 6, lSh: [156, 20, 0], rSh: [156, 20, 0], lElb: 12, rElb: 12, lHip: [104, 2, 0], rHip: [28, 2, 0], lKnee: 110, rKnee: 94, allowBentLegs: true },
    scissors: { pitch: 0, arch: 8, lSh: [152, 22, 0], rSh: [152, 22, 0], lElb: 8, rElb: 8, lHip: [102, 2, 0], rHip: [18, 2, 0], lKnee: 0, rKnee: 0 },
    fouette: { pitch: 4, arch: 16, lSh: [146, 26, 0], rSh: [146, 26, 0], lElb: 8, rElb: 8, lHip: [10, 0, 0], rHip: [-82, 2, 0], lKnee: 0, rKnee: 0 },
    tourJete: { pose: 'split_leap', pitch: 2, arch: 18, lSh: [152, 28, 0], rSh: [152, 28, 0], lElb: 8, rElb: 8, lHip: [88, 4, 0], rHip: [-88, 4, 0], lKnee: 0, rKnee: 0 },
  };
  const ap = apexPoses[apexKind] || apexPoses.split;

  let twistArrowPhase = idx;
  for (let m = 0; m < midTwists.length; m++) {
    const tw = midTwists[m];
    const isApex = m === apexSlot;
    if (isApex) twistArrowPhase = idx;

    let poseFields;
    if (isApex || keepShapeAllFlight) {
      poseFields = apexKind === 'wolf'
        ? { ...ap, pitch: 18 * facingSignX(tw) }
        : ap;
    } else if (apexKind === 'stretchedHoriz') {
      // Keep horizontal stretched leg throughout hop flight
      poseFields = ap;
    } else if (m < apexSlot) {
      poseFields = { pitch: 0, arch: 4, lSh: [164, 14, 0], rSh: [164, 14, 0], lElb: 6, rElb: 6, lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true };
    } else {
      poseFields = { pitch: 0, arch: 4, lSh: [152, 22, 0], rSh: [152, 22, 0], lElb: 8, rElb: 8, lHip: [10, 0, 0], rHip: [10, 0, 0], lKnee: 6, rKnee: 6, allowBentLegs: true, legsTogether: true };
    }

    segs.push(phase(`${pfx}_${idx}`, {
      role: 'core', emphasis: 'core',
      pos: [xs[idx], isApex ? 2.66 : 2.50, 0],
      twist: tw,
      ...activeTw,
      ...poseFields,
    }));
    idx++;
  }

  // Final landing frame
  const endTw = startTw + twSign * turnDeg;
  if (landMode === 'arabesque') {
    segs.push(landOneFoot(`${pfx}_${idx}`, xs[idx], endTw, { arabesque: true, extra: activeTw }));
  } else if (landMode === 'oneFoot') {
    segs.push(landOneFoot(`${pfx}_${idx}`, xs[idx], endTw, { arabesque: false, extra: activeTw }));
  } else if (landMode === 'catEnd') {
    segs.push(landFrontLeg(`${pfx}_${idx}`, xs[idx], endTw, { bent: true, extra: activeTw }));
  } else if (landMode === 'scissorsEnd') {
    segs.push(landFrontLeg(`${pfx}_${idx}`, xs[idx], endTw, { bent: false, extra: activeTw }));
  } else {
    segs.push(landBeam(`${pfx}_${idx}`, xs[idx], endTw, activeTw));
  }

  if (turnDeg > 0 && !(turnDeg === 90 && (apexKind === 'sideSplit' || pfx.startsWith('d306')))) {
    const tLabel = turnDeg === 90 ? '1/4' : (turnDeg === 180 ? '1/2' : (turnDeg === 360 ? '1/1' : '3/2'));
    arrows.push(twistArrow(twistArrowPhase, tLabel, { dir: twSign, radius: 0.25, labelOffset: [0, -1.68] }));
  }

  return { rig, camera: { yaw: 5, pitch: 2, scale: count >= 6 ? 60 : 72 }, segments: segs, arrows };
}

function buildFamilyD() {
  const out = {};
  out['cop-wag-BB-2.302'] = baseSpec('cop-wag-BB-2.302', { extends: 'bb_leap_v3', ...buildDanceJumpRow('d302', { entry: 'twoFoot', apexKind: 'split', turnDeg: 180 }) });
  out['cop-wag-BB-2.402'] = baseSpec('cop-wag-BB-2.402', { extends: 'bb_leap_v3', ...buildDanceJumpRow('d402', { entry: 'twoFoot', apexKind: 'split', turnDeg: 360 }) });
  // D3 & D4: end-of-beam POV matching CoP pp. 21–22 (front-facing straddle pike apex & landing)
  out['cop-wag-BB-2.303'] = baseSpec('cop-wag-BB-2.303', { extends: 'bb_leap_v3', ...buildDanceJumpRow('d303', { entry: 'twoFoot', apexKind: 'straddle', turnDeg: 180, endView: true }) });
  out['cop-wag-BB-2.403'] = baseSpec('cop-wag-BB-2.403', { extends: 'bb_leap_v3', ...buildDanceJumpRow('d403', { entry: 'twoFoot', apexKind: 'straddle', turnDeg: 360, endView: true }) });
  // D5 & D6: mirrored arched arabesque landing (shoulders forward over foot, arms high and back)
  out['cop-wag-BB-2.204'] = baseSpec('cop-wag-BB-2.204', { extends: 'bb_leap_v3', ...buildDanceJumpRow('d204', { entry: 'hop', apexKind: 'fouette', turnDeg: 180, landMode: 'arabesque' }) });
  out['cop-wag-BB-2.404'] = baseSpec('cop-wag-BB-2.404', { extends: 'bb_leap_v3', ...buildDanceJumpRow('d404', { entry: 'leap', apexKind: 'tourJete', turnDeg: 180, landMode: 'arabesque' }) });
  // D7 & D8: switch legs in 1st frame ONLY (swapEntryLegs: true); D7 lands on both feet; wolf jump leans shoulders forward
  out['cop-wag-BB-2.105'] = baseSpec('cop-wag-BB-2.105', { extends: 'bb_leap_v3', ...buildDanceJumpRow('d105', { entry: 'leap', apexKind: 'wolf', switchLeg: true, swapEntryLegs: true, landMode: 'twoFoot' }) });
  out['cop-wag-BB-2.405'] = baseSpec('cop-wag-BB-2.405', { extends: 'bb_leap_v3', ...buildDanceJumpRow('d405', { entry: 'leap', apexKind: 'split', switchLeg: true, swapEntryLegs: true, turnDeg: 180, landMode: 'oneFoot' }) });
  // D9 & D10: turn +90° to face viewer cleanly, zero sideways tilt on landing
  out['cop-wag-BB-2.206'] = baseSpec('cop-wag-BB-2.206', { extends: 'bb_leap_v3', ...buildDanceJumpRow('d206', { entry: 'leap', apexKind: 'straddle', turnDeg: 90, turnDir: 1, landMode: 'twoFoot' }) });
  out['cop-wag-BB-2.306'] = baseSpec('cop-wag-BB-2.306', {
    extends: 'bb_leap_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'switch_side_split', ...buildDanceJumpRow('d306a', { entry: 'leap', apexKind: 'sideSplit', switchLeg: true, turnDeg: 90, turnDir: 1 }) },
      { id: 'switch_straddle_pike', ...buildDanceJumpRow('d306b', { entry: 'leap', apexKind: 'straddle', switchLeg: true, turnDeg: 90, turnDir: 1 }) },
    ],
  });
  out['cop-wag-BB-2.207'] = baseSpec('cop-wag-BB-2.207', { extends: 'bb_leap_v3', ...buildDanceJumpRow('d207', { entry: 'twoFoot', apexKind: 'pike', turnDeg: 180 }) });
  out['cop-wag-BB-2.407'] = baseSpec('cop-wag-BB-2.407', { extends: 'bb_leap_v3', ...buildDanceJumpRow('d407', { entry: 'twoFoot', apexKind: 'pike', turnDeg: 360 }) });
  return out;
}

function buildFamilyE() {
  const out = {};
  out['cop-wag-BB-2.208'] = baseSpec('cop-wag-BB-2.208', {
    extends: 'bb_leap_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'sissone_ring', ...buildDanceJumpRow('e208a', { entry: 'twoFoot', apexKind: 'sissoneRing', landMode: 'oneFoot' }) },
      { id: 'stag_ring', ...buildDanceJumpRow('e208b', { entry: 'twoFoot', apexKind: 'stagRing', landMode: 'twoFoot' }) },
    ],
  });
  out['cop-wag-BB-2.308'] = baseSpec('cop-wag-BB-2.308', { extends: 'bb_leap_v3', ...buildDanceJumpRow('e308', { entry: 'twoFoot', apexKind: 'sheep', landMode: 'twoFoot' }) });
  // E3: bottom row (Yang Bo) deeply arched so head almost touches back leg
  out['cop-wag-BB-2.408'] = baseSpec('cop-wag-BB-2.408', {
    extends: 'bb_leap_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'split_jump_ring', ...buildDanceJumpRow('e408a', { entry: 'twoFoot', apexKind: 'ring', landMode: 'twoFoot' }) },
      { id: 'split_ring_leap', ...buildDanceJumpRow('e408b', { entry: 'leap', apexKind: 'ring', landMode: 'oneFoot' }) },
      { id: 'yang_bo', ...buildDanceJumpRow('e408c', { entry: 'twoFoot', apexKind: 'yangBo', landMode: 'twoFoot' }) },
    ],
  });
  // E4: top row = 1/2 twist hop with leg stretched horizontal; bottom row = 360° stretched jump
  out['cop-wag-BB-2.209'] = baseSpec('cop-wag-BB-2.209', {
    extends: 'bb_leap_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'stretched_hop_180_horiz', ...buildDanceJumpRow('e209a', { entry: 'hop', apexKind: 'stretchedHoriz', turnDeg: 180, landMode: 'scissorsEnd' }) },
      { id: 'stretched_jump_360', ...buildDanceJumpRow('e209b', { entry: 'twoFoot', apexKind: 'stretched', turnDeg: 360, landMode: 'twoFoot' }) },
    ],
  });
  // E5–E7: Cat leap ends w/ front leg bent in front; Scissors leap ends w/ front leg stretched in front
  out['cop-wag-BB-2.110'] = baseSpec('cop-wag-BB-2.110', {
    extends: 'bb_leap_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'cat_leap', ...buildDanceJumpRow('e110a', { entry: 'leap', apexKind: 'cat', landMode: 'catEnd' }) },
      { id: 'scissors_leap', ...buildDanceJumpRow('e110b', { entry: 'leap', apexKind: 'scissors', landMode: 'scissorsEnd' }) },
    ],
  });
  out['cop-wag-BB-2.210'] = baseSpec('cop-wag-BB-2.210', { extends: 'bb_leap_v3', ...buildDanceJumpRow('e210', { entry: 'leap', apexKind: 'cat', turnDeg: 180, landMode: 'catEnd' }) });
  out['cop-wag-BB-2.310'] = baseSpec('cop-wag-BB-2.310', { extends: 'bb_leap_v3', ...buildDanceJumpRow('e310', { entry: 'leap', apexKind: 'cat', turnDeg: 360, landMode: 'catEnd' }) });
  // E8–E10: Upright untitled tuck hops/jumps seen sideways; E10 keeps legs bent during ALL flying frames
  out['cop-wag-BB-2.211'] = baseSpec('cop-wag-BB-2.211', { extends: 'bb_leap_v3', ...buildDanceJumpRow('e211', { entry: 'twoFoot', apexKind: 'tuck', turnDeg: 180 }) });
  out['cop-wag-BB-2.311'] = baseSpec('cop-wag-BB-2.311', { extends: 'bb_leap_v3', ...buildDanceJumpRow('e311', { entry: 'twoFoot', apexKind: 'tuck', turnDeg: 360 }) });
  out['cop-wag-BB-2.411'] = baseSpec('cop-wag-BB-2.411', { extends: 'bb_leap_v3', ...buildDanceJumpRow('e411', { entry: 'twoFoot', apexKind: 'tuck', turnDeg: 540, keepShapeAllFlight: true }) });
  // E11–E12: Wolf hop/jump (switched entry legs, untitled body, sideways view)
  out['cop-wag-BB-2.112'] = baseSpec('cop-wag-BB-2.112', {
    extends: 'bb_leap_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'wolf_hop', ...buildDanceJumpRow('e112a', { entry: 'hop', apexKind: 'wolf', landMode: 'twoFoot' }) },
      { id: 'wolf_jump', ...buildDanceJumpRow('e112b', { entry: 'twoFoot', apexKind: 'wolf', landMode: 'twoFoot' }) },
    ],
  });
  out['cop-wag-BB-2.412'] = baseSpec('cop-wag-BB-2.412', { extends: 'bb_leap_v3', ...buildDanceJumpRow('e412', { entry: 'twoFoot', apexKind: 'wolf', turnDeg: 540 }) });
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY F — Dance: Pirouette Turns (4 active skills, extending bb_turn_v3)
// ─────────────────────────────────────────────────────────────────────────────
function buildTurnSkill(id, { turnDeg, splitUp = false }) {
  const turnsLabel = turnDeg === 540 ? '3/2' : (turnDeg === 720 ? '2/1' : '3/1');
  // Carefully chosen profile-locked twist schedules:
  // - Frame 1 (2nd frame) & ALL core frames have |cos(tw)| >= 0.83 (clean sideways profile, NEVER weird oblique!)
  // - Every consecutive delta |Δtw| <= 148° (passes validate.mjs continuity)
  // - Head f2Len >= 0.83 >> 0.28 so head ALWAYS looks forward with respect to the torso (never at viewer!)
  const coreTwists = turnDeg === 540
    ? [-18, -166, -314, -392]              // 4 core + prep(0) + fin(-540) = 6 frames
    : turnDeg === 720
      ? [-16, -164, -214, -362, -510, -572] // 6 core + prep(0) + fin(-720) = 8 frames
      : [-16, -164, -214, -362, -510, -572, -720, -868, -932]; // 9 core + prep(0) + fin(-1080) = 11 frames

  const totalCount = coreTwists.length + 2;
  const stepX = totalCount >= 10 ? 0.78 : 0.86;
  const startX = -((totalCount - 1) * stepX) / 2;
  const xs = Array.from({ length: totalCount }, (_, i) => round2(startX + i * stepX));

  const segs = [
    phase('t_prep', {
      role: 'entry', emphasis: 'entry', station: 0, pos: [xs[0], 2.02, 0],
      pitch: 4, twist: 0, activeTwistDeg: -turnDeg, arch: 4,
      lSh: [76, 34, 0], rSh: [-44, 28, 0], lElb: 18, rElb: 16,
      lHip: [22, 0, 0], rHip: [-24, 0, 0], lKnee: 16, rKnee: 0, allowBentLegs: true,
      lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: 'beamTop' },
    }),
  ];

  coreTwists.forEach((tw, idx) => {
    const station = idx + 1;
    segs.push(phase(`t_c${station}`, {
      role: 'core', emphasis: 'core', station, pos: [xs[station], 2.08, 0],
      pitch: 0, twist: tw, activeTwistDeg: -turnDeg,
      ...(splitUp
        ? {
          arch: 4, headTilt: 0,
          lSh: [158, 16, 0], rSh: [132, 8, 0], lElb: 10, rElb: 12,
          lHip: [0, 0, 0], rHip: [164, 14, 0], lKnee: 0, rKnee: 0,
        }
        : {
          // Clean side-profile passé (low abduction so knee points crisply forward along torso, overhead curved arms)
          arch: 4, headTilt: 0,
          lSh: [156, 18, 0], rSh: [156, 18, 0], lElb: 48, rElb: 48, allowBentArms: true,
          lHip: [0, 0, 0], rHip: [74, 8, 0], lKnee: 0, rKnee: 116, allowBentLegs: true,
        }),
      lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: 'beamTop' },
    }));
  });

  segs.push(phase('t_fin', {
    role: 'exit', emphasis: 'exit', pose: 'stand_arms_up', station: totalCount - 1, pos: [xs[totalCount - 1], 2.05, 0],
    pitch: 0, twist: -turnDeg, activeTwistDeg: -turnDeg, legsTogether: true,
    lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: 'beamTop' },
  }));

  const arrowPhase = Math.max(1, Math.floor(coreTwists.length / 2));
  return baseSpec(id, {
    extends: 'bb_turn_v3',
    rig: sideRig(xs[0] - 0.55, xs[xs.length - 1] + 0.55, 0.85, xs),
    camera: { yaw: 4, pitch: 2, scale: totalCount >= 10 ? 54 : (totalCount >= 8 ? 60 : 70) },
    segments: segs,
    // Place turn label cleanly BELOW the beam so it is NEVER covered by the figure or beam!
    arrows: [twistArrow(arrowPhase, turnsLabel, { dir: -1, radius: 0.25, labelOffset: [0, -1.42] })],
  });
}

function buildFamilyF() {
  return {
    'cop-wag-BB-3.401': buildTurnSkill('cop-wag-BB-3.401', { turnDeg: 720, splitUp: false }),
    'cop-wag-BB-3.501': buildTurnSkill('cop-wag-BB-3.501', { turnDeg: 1080, splitUp: false }),
    'cop-wag-BB-3.405': buildTurnSkill('cop-wag-BB-3.405', { turnDeg: 540, splitUp: true }),
    'cop-wag-BB-3.505': buildTurnSkill('cop-wag-BB-3.505', { turnDeg: 720, splitUp: true }),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY G — Acro Non-Flight: Backward Walkovers (2 active skills)
// ─────────────────────────────────────────────────────────────────────────────
function buildBackWalkoverRow(pfx, { oneArm = false, endSit = false }) {
  const startTw = 180;
  const xs = [-2.15, -0.75, 0.65, 2.05];
  const segs = [
    phase(`${pfx}_0`, {
      role: 'entry', emphasis: 'entry', pos: [xs[0], 2.04, 0], pitch: -8, twist: startTw,
      arch: 12, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 0, rElb: 0,
      lHip: [0, 0, 0], rHip: [64, 0, 0], lKnee: 0, rKnee: 0,
      lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[0], BEAM_Y, 0] },
    }),
    // Frame 1 closer to handstand (pitch: 142)
    phase(`${pfx}_1`, {
      role: 'setup', emphasis: 'setup', pos: [xs[1], 1.98, 0], pitch: 142, twist: startTw,
      arch: 26, headTilt: 24, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 0, rElb: 0,
      lHip: [-42, 0, 0], rHip: [48, 0, 0], lKnee: 0, rKnee: 0,
      handFlat: true, straightArms: 'up', pins: handPins(xs[1], BEAM_Y, startTw, { pitch: 142, oneArm: oneArm ? 'l' : null }),
    }),
    // Handstand split
    handstandBeam(`${pfx}_hs`, xs[2], startTw, {
      oneArm: oneArm ? 'l' : null,
      pitch: 180,
      lHip: [-76, 2, 0],
      rHip: [76, 2, 0],
      legsTogether: false,
      arch: 14,
    }),
    // Direct to final frame (intermediate _step frame removed per user review!)
    endSit
      ? crossStraddleSit(`${pfx}_end`, xs[3], startTw)
      : landOneFoot(`${pfx}_end`, xs[3], startTw, { extra: { pitchBase: 360 } }),
  ];

  return {
    rig: sideRig(xs[0] - 0.65, xs[3] + 0.65, 0.72),
    camera: { yaw: 5, pitch: 2, scale: 68 },
    segments: segs,
    arrows: [],
  };
}

function buildFamilyG() {
  const out = {};
  // G5: 4.109 Walkover backward (3 rows: standard, alternate hands, swing down to cross sit)
  out['cop-wag-BB-4.109'] = baseSpec('cop-wag-BB-4.109', {
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'wo_bwd_std', ...buildBackWalkoverRow('g109a', { oneArm: false, endSit: false }) },
      { id: 'wo_bwd_alt', ...buildBackWalkoverRow('g109b', { oneArm: true, endSit: false }) },
      { id: 'wo_bwd_sit', ...buildBackWalkoverRow('g109c', { oneArm: false, endSit: true }) },
    ],
  });
  // G6: 4.209 Walkover backward w/ 1-arm support
  out['cop-wag-BB-4.209'] = baseSpec('cop-wag-BB-4.209', buildBackWalkoverRow('g209', { oneArm: true, endSit: false }));
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY H — Acro Flight: Handsprings & Flic-Flacs (10 active skills)
// ─────────────────────────────────────────────────────────────────────────────
function buildHandspringRow(pfx, { oneArm = false, legChange = false, landTwoFeet = true }) {
  const xs = legChange ? [-3.3, -2.1, -0.85, 0.35, 1.55, 2.75] : [-2.6, -1.3, 0.0, 1.3, 2.6];
  const segs = [
    phase(`${pfx}_0`, {
      role: 'entry', emphasis: 'entry', pos: [xs[0], 2.04, 0], pitch: 12, twist: 0,
      arch: 6, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 0, rElb: 0,
      lHip: [0, 0, 0], rHip: [54, 0, 0], lKnee: 0, rKnee: 0,
      lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[0], BEAM_Y, 0] },
    }),
    // Frame 2 closer to handstand (pitch: 146)
    phase(`${pfx}_1`, {
      role: 'setup', emphasis: 'setup', pos: [xs[1], 2.02, 0], pitch: 146, twist: 0,
      arch: 8, headTilt: 18, lSh: [172, 6, 0], rSh: [172, 6, 0], lElb: 0, rElb: 0,
      lHip: [-54, 0, 0], rHip: [22, 0, 0], lKnee: 0, rKnee: 0,
      handFlat: true, straightArms: 'up', pins: handPins(xs[1], BEAM_Y, 0, { pitch: 146, oneArm: oneArm ? 'l' : null }),
    }),
    handstandBeam(`${pfx}_2`, xs[2], 0, {
      oneArm: oneArm ? 'l' : null, pitch: 184, arch: 14,
      lHip: legChange ? [-42, 0, 0] : [-12, 0, 0],
      rHip: legChange ? [42, 0, 0] : [12, 0, 0],
      legsTogether: !legChange,
    }),
    // Post-HS flight closer to landing (pitch: 306) and strongly arched (arch: 34)
    phase(`${pfx}_3`, {
      role: 'core', emphasis: 'core', pos: [xs[3], 2.26, 0], pitch: 306, twist: 0,
      arch: 34, headTilt: 28, lSh: [164, 12, 0], rSh: [164, 12, 0], lElb: 0, rElb: 0,
      lHip: legChange ? [56, 0, 0] : (landTwoFeet ? [-24, 0, 0] : [-52, 0, 0]),
      rHip: legChange ? [-56, 0, 0] : (landTwoFeet ? [-24, 0, 0] : [22, 0, 0]),
      lKnee: 0, rKnee: 0, legsTogether: landTwoFeet && !legChange,
    }),
  ];
  if (legChange) {
    segs.push(phase(`${pfx}_4`, {
      role: 'setup', emphasis: 'setup', pos: [xs[4], 2.14, 0], pitch: 338, twist: 0,
      arch: 20, lSh: [154, 14, 0], rSh: [154, 14, 0], lElb: 6, rElb: 6,
      lHip: [42, 0, 0], rHip: [-56, 0, 0], lKnee: 0, rKnee: 0,
    }));
  }
  const endX = xs[xs.length - 1];
  segs.push(landTwoFeet && !legChange
    ? landBeam(`${pfx}_end`, endX, 0, { pitchBase: 360 })
    : landOneFoot(`${pfx}_end`, endX, 0, { extra: { pitchBase: 360 } }));

  return { rig: sideRig(xs[0] - 0.65, endX + 0.65, 0.72), camera: { yaw: 5, pitch: 2, scale: legChange ? 60 : 68 }, segments: segs, arrows: [] };
}

function buildFlicFlacRow(pfx, {
  twistBefore = 0, // 0, 90, 180, 270, 360
  twistAfter = 0,  // 0, 180
  endMode = 'stand', // 'stand' | 'hsHold' | 'straddleSit' | 'walkoverFwd' | 'ticToc' | 'handspringFwd'
  sideView = false,
}) {
  const totalTwist = twistBefore + twistAfter;
  const activeTw = totalTwist ? { activeTwistDeg: -totalTwist } : {};
  const startTw = 180;
  const segs = [];
  const arrows = [];
  let x = -2.8;
  const dx = 1.18;

  // Frame 0: Takeoff
  segs.push(phase(`${pfx}_0`, {
    role: 'entry', emphasis: 'entry', pos: [x, 1.98, 0], pitch: -14, twist: startTw, ...activeTw,
    arch: -6, lSh: [-24, 12, 0], rSh: [-24, 12, 0], lElb: 12, rElb: 12,
    lHip: [42, 0, 0], rHip: [42, 0, 0], lKnee: 46, rKnee: 46, allowBentLegs: true, legsTogether: true,
    lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [x, BEAM_Y, 0] },
  }));
  x += dx;

  // Flight before hands (with optional twistBefore)
  if (twistBefore === 0) {
    segs.push(phase(`${pfx}_arch`, {
      role: 'setup', emphasis: 'setup', pos: [round2(x), 2.38, 0], pitch: 94, twist: startTw, ...activeTw,
      arch: 26, headTilt: 24, lSh: [170, 8, 0], rSh: [170, 8, 0], lElb: 0, rElb: 0,
      lHip: [-16, 0, 0], rHip: [-16, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
    }));
    x += dx;
  } else {
    const steps = twistBefore <= 90 ? 1 : (twistBefore <= 180 ? 2 : 3);
    const stepDeg = twistBefore / steps;
    for (let s = 1; s <= steps; s++) {
      const tw = startTw - Math.round(stepDeg * s);
      const frac = s / (steps + 1);
      const p = Math.round(52 + 100 * frac);
      segs.push(phase(`${pfx}_tb${s}`, {
        role: 'core', emphasis: 'core', pos: [round2(x), 2.38, 0], pitch: p, twist: tw, ...activeTw,
        arch: 12, headTilt: 16, lSh: [168, 10, 0], rSh: [168, 10, 0], lElb: 0, rElb: 0,
        lHip: [-6, 0, 0], rHip: [-6, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
      }));
      x += 1.08;
    }
    const label = twistBefore === 90 ? '1/4' : (twistBefore === 180 ? '1/2' : (twistBefore === 270 ? '3/4' : '1/1'));
    arrows.push(twistArrow(Math.max(1, Math.ceil(steps / 2)), label, { dir: -1, radius: 0.25 }));
  }

  const hsTw = startTw - twistBefore;
  const hsPitch = 180;

  // Handstand phase (with uncrossed handPins & proper back/front head view!)
  segs.push(handstandBeam(`${pfx}_hs`, x, hsTw, {
    pitch: hsPitch,
    lHip: endMode === 'walkoverFwd' || endMode === 'ticToc' ? [-54, 0, 0] : [0, 0, 0],
    rHip: endMode === 'walkoverFwd' || endMode === 'ticToc' ? [54, 0, 0] : [0, 0, 0],
    legsTogether: !(endMode === 'walkoverFwd' || endMode === 'ticToc'),
    extra: activeTw,
  }));

  if (endMode === 'hsHold') {
    arrows.push(holdBadge(segs.length - 1));
  } else if (endMode === 'straddleSit') {
    x += dx;
    segs.push(phase(`${pfx}_sw`, {
      role: 'setup', emphasis: 'setup', pos: [round2(x), 1.90, 0], pitch: 242, twist: hsTw, ...activeTw,
      arch: 12, lSh: [122, 12, 0], rSh: [122, 12, 0], lElb: 0, rElb: 0,
      lHip: [-22, 34, 0], rHip: [-22, 34, 0], lKnee: 0, rKnee: 0, legsTogether: false,
      handFlat: true, straightArms: 'up', pins: handPins(x, BEAM_Y, hsTw, { pitch: 242 }),
    }));
    x += dx;
    segs.push(crossStraddleSit(`${pfx}_end`, x, hsTw, { extra: activeTw }));
  } else if (endMode === 'walkoverFwd') {
    // H3 top row frame 5: walkover bridge transition — hands pinned on beam, rFoot planted on beam (y=1.25), lLeg vertical up (CoP p.40)
    x += dx;
    segs.push(phase(`${pfx}_wo_step`, {
      role: 'core', emphasis: 'core', pos: [round2(x), 1.82, 0], pitch: 256, twist: hsTw, ...activeTw,
      arch: 48, headTilt: 34, lSh: [172, 8, 0], rSh: [172, 8, 0], lElb: 0, rElb: 0,
      lHip: [64, 0, 0], rHip: [-62, 0, 0], lKnee: 0, rKnee: 18, allowBentLegs: true,
      handFlat: true, straightArms: 'up',
      pins: { ...handPins(x - 0.32, BEAM_Y, hsTw, { pitch: 256 }), rFoot: [round2(x + 0.48), BEAM_Y, 0] },
      rFootFlat: true, lFootFlat: false,
    }));
    x += dx;
    segs.push(landOneFoot(`${pfx}_end`, x, hsTw, { extra: { pitchBase: 360, ...activeTw } }));
  } else if (endMode === 'ticToc') {
    // H3 bottom row (tic-toc): frame 5 touches foot on beam in bridge, THEN kicks BACK through HS instead of going forward!
    x += dx;
    segs.push(phase(`${pfx}_tt_touch`, {
      role: 'core', emphasis: 'core', pos: [round2(x), 1.98, 0], pitch: 238, twist: hsTw, ...activeTw,
      arch: 30, headTilt: 26, lSh: [164, 10, 0], rSh: [164, 10, 0], lElb: 0, rElb: 0,
      lHip: [-66, 0, 0], rHip: [58, 0, 0], lKnee: 0, rKnee: 0,
      handFlat: true, straightArms: 'up', pins: handPins(x, BEAM_Y, hsTw, { pitch: 238 }),
    }));
    // Kick BACK through split handstand (legs reversed — going back!)
    x += dx;
    segs.push(handstandBeam(`${pfx}_tt_back_hs`, x, hsTw, {
      pitch: 176,
      lHip: [56, 0, 0],
      rHip: [-56, 0, 0],
      legsTogether: false,
      arch: 14,
      extra: activeTw,
    }));
    // Step back down toward starting direction (pitch back toward upright 14° instead of continuing forward past 360°!)
    x += dx;
    segs.push(phase(`${pfx}_tt_end`, {
      role: 'exit', emphasis: 'exit', pos: [round2(x), 2.04, 0], pitch: 12, twist: hsTw, ...activeTw,
      arch: 14, headTilt: 6, lSh: [158, 12, 0], rSh: [158, 12, 0], lElb: 6, rElb: 6,
      lHip: [52, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 14, allowBentLegs: true,
      rFootFlat: true, lFootFlat: false,
      anchor: { joint: 'rFoot', to: [round2(x), BEAM_Y, 0] },
    }));
  } else if (twistAfter > 0) {
    x += dx;
    segs.push(phase(`${pfx}_ta1`, {
      role: 'core', emphasis: 'core', pos: [round2(x), 2.28, 0], pitch: 292, twist: hsTw - 90, ...activeTw,
      arch: -8, lSh: [160, 10, 0], rSh: [160, 10, 0], lElb: 0, rElb: 0,
      lHip: [18, 0, 0], rHip: [18, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
    }));
    arrows.push(twistArrow(segs.length - 1, '1/2', { dir: -1, radius: 0.25 }));
    x += dx;
    segs.push(landBeam(`${pfx}_end`, x, hsTw - 180, { pitchBase: 360, ...activeTw }));
  } else if (twistBefore === 270 && endMode === 'stand') {
    // H9 (5.404 frame 6): arms straight & perpendicular to beam/floor, right leg vertical up, left leg stepping down (CoP p.43)
    x += dx;
    segs.push(phase(`${pfx}_snap`, {
      role: 'core', emphasis: 'core', pos: [round2(x), 2.20, 0],
      pitch: 180, twist: hsTw, ...activeTw,
      arch: 0, headTilt: 4,
      lSh: [176, 8, 0], rSh: [176, 8, 0], lElb: 0, rElb: 0,
      lHip: [0, 138, 0], rHip: [0, 0, 0],
      lKnee: 0, rKnee: 0, legsTogether: false,
      handFlat: true, straightArms: 'up', pins: handPins(x, BEAM_Y, hsTw, { pitch: 180 }),
    }));
    x += dx;
    segs.push(landBeam(`${pfx}_end`, x, hsTw, { pitchBase: 360, ...activeTw }));
  } else {
    // HandspringFwd (H4) or standard flic-flac snap-down
    const isHsFwd = endMode === 'handspringFwd';
    x += dx;
    segs.push(phase(`${pfx}_snap`, {
      role: 'setup', emphasis: 'setup', pos: [round2(x), isHsFwd ? 2.26 : 2.28, 0],
      pitch: isHsFwd ? 306 : 284, twist: hsTw, ...activeTw,
      arch: isHsFwd ? 34 : -10, headTilt: isHsFwd ? 28 : 12,
      lSh: [164, 10, 0], rSh: [164, 10, 0], lElb: 0, rElb: 0,
      lHip: isHsFwd ? [-24, 0, 0] : [18, 0, 0],
      rHip: isHsFwd ? [-24, 0, 0] : [18, 0, 0],
      lKnee: 0, rKnee: 0, legsTogether: true,
    }));
    x += dx;
    segs.push(landBeam(`${pfx}_end`, x, hsTw, { pitchBase: 360, ...activeTw }));
  }

  const rig = sideView
    ? endRig(segs.map((s) => s.pos[0]))
    : sideRig(segs[0].pos[0] - 0.65, segs[segs.length - 1].pos[0] + 0.65, 0.72);
  return { rig, camera: { yaw: 5, pitch: 2, scale: segs.length >= 6 ? 56 : 66 }, segments: segs, arrows };
}

function buildFamilyH() {
  const out = {};
  out['cop-wag-BB-5.201'] = baseSpec('cop-wag-BB-5.201', {
    extends: 'bb_acro_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'hs_fwd_2arm', ...buildHandspringRow('h201a', { oneArm: false, landTwoFeet: true }) },
      { id: 'hs_fwd_1arm', ...buildHandspringRow('h201b', { oneArm: true, landTwoFeet: false }) },
    ],
  });
  out['cop-wag-BB-5.301'] = baseSpec('cop-wag-BB-5.301', { extends: 'bb_acro_v3', ...buildHandspringRow('h301', { legChange: true, landTwoFeet: false }) });
  out['cop-wag-BB-5.401'] = baseSpec('cop-wag-BB-5.401', {
    extends: 'bb_acro_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'ff_half_wo_fwd', ...buildFlicFlacRow('h401a', { twistBefore: 180, endMode: 'walkoverFwd' }) },
      { id: 'ff_half_tictoc', ...buildFlicFlacRow('h401b', { twistBefore: 180, endMode: 'ticToc' }) },
    ],
  });
  out['cop-wag-BB-5.501'] = baseSpec('cop-wag-BB-5.501', { extends: 'bb_acro_v3', ...buildFlicFlacRow('h501', { twistBefore: 180, endMode: 'handspringFwd' }) });
  out['cop-wag-BB-5.402'] = baseSpec('cop-wag-BB-5.402', { extends: 'bb_acro_v3', ...buildFlicFlacRow('h402', { twistBefore: 180, endMode: 'hsHold', sideView: true }) });
  out['cop-wag-BB-5.303'] = baseSpec('cop-wag-BB-5.303', { extends: 'bb_acro_v3', ...buildFlicFlacRow('h303', { twistBefore: 90, endMode: 'hsHold' }) });
  out['cop-wag-BB-5.403'] = baseSpec('cop-wag-BB-5.403', { extends: 'bb_acro_v3', ...buildFlicFlacRow('h403', { twistBefore: 270, endMode: 'hsHold' }) });
  out['cop-wag-BB-5.304'] = baseSpec('cop-wag-BB-5.304', { extends: 'bb_acro_v3', ...buildFlicFlacRow('h304', { twistAfter: 180, endMode: 'stand' }) });
  out['cop-wag-BB-5.404'] = baseSpec('cop-wag-BB-5.404', { extends: 'bb_acro_v3', ...buildFlicFlacRow('h404', { twistBefore: 270, endMode: 'stand' }) });
  out['cop-wag-BB-5.407'] = baseSpec('cop-wag-BB-5.407', { extends: 'bb_acro_v3', ...buildFlicFlacRow('h407', { twistBefore: 360, endMode: 'straddleSit' }) });
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY I — Acro Flight: On-Beam Saltos (5 active skills — aerials & sideway saltos deferred)
// ─────────────────────────────────────────────────────────────────────────────
function buildOnBeamSalto(id, { forward = false, shape = 'tuck', twistDeg = 0, arabian = false, oneLegTo = false, landOne = false }) {
  const startTw = forward ? 0 : 180;
  const totalTwist = arabian ? 180 : twistDeg;
  const endTw = startTw - totalTwist;
  const activeTw = totalTwist ? { activeTwistDeg: -totalTwist } : {};

  const rig = sideRig(totalTwist >= 270 ? -3.45 : -2.95, totalTwist >= 270 ? 3.45 : 2.95, 0.72);
  const toX = totalTwist >= 270 ? -2.65 : -2.15;
  const segs = [
    phase('s_to', {
      role: 'entry', emphasis: 'entry', pos: [toX, 2.04, 0], pitch: (forward ? 14 : 12) * facingSignX(startTw), twist: startTw, ...activeTw,
      arch: forward ? -6 : 10, lSh: [152, 12, 0], rSh: [152, 12, 0], lElb: 6, rElb: 6,
      lHip: oneLegTo ? [0, 0, 0] : [18, 0, 0], rHip: oneLegTo ? [42, 0, 0] : [18, 0, 0],
      lKnee: oneLegTo ? 0 : 18, rKnee: oneLegTo ? 0 : 18,
      allowBentLegs: !oneLegTo, legsTogether: !oneLegTo,
      lFootFlat: true, rFootFlat: !oneLegTo,
      anchor: { joint: oneLegTo ? 'lFoot' : 'feetMid', to: [toX, BEAM_Y, 0] },
    }),
  ];

  const poseCfg = shape === 'tuck'
    ? { pose: 'tuck', arch: -30, lHip: [122, 0, 0], rHip: [122, 0, 0], lKnee: 120, rKnee: 120, allowBentLegs: true, allowBentArms: true }
    : { pose: 'layout', arch: 6, lHip: [-4, 0, 0], rHip: [-4, 0, 0], lKnee: 0, rKnee: 0 };

  const twistStartT = arabian ? 0.06 : 0.12;
  const twistEndT = arabian ? 0.36 : 0.88;
  const tVals = totalTwist >= 270 ? [0.14, 0.40, 0.66, 0.88] : [0.22, 0.50, 0.78];
  const flSpan = totalTwist >= 270 ? 2.38 : 1.85;
  segs.push({
    type: 'ParabolicFlightSegment',
    id: 's_fl',
    startPos: [-flSpan, 2.28, 0],
    endPos: [flSpan, 2.24, 0],
    apexY: shape === 'layout' ? 3.62 : 3.42,
    direction: 'CW',
    startPitch: 20,
    somersaultDeg: 316,
    startTwist: startTw,
    twistDeg: -totalTwist,
    twistStartT,
    twistEndT,
    legsTogether: true,
    tValues: tVals,
    keyPoses: tVals.map((t, i) => {
      const isTwisting = totalTwist > 0 && t >= twistStartT && t <= twistEndT + 0.04;
      const armFix = isTwisting ? twistArmOverride(shape) : {};
      if (i === tVals.length - 1) {
        return {
          t, ...poseCfg, ...armFix,
          arch: -6, lHip: [32, 0, 0], rHip: [32, 0, 0],
          lKnee: shape === 'tuck' ? 34 : 0, rKnee: shape === 'tuck' ? 34 : 0,
        };
      }
      return { t, ...poseCfg, ...armFix };
    }),
  });

  segs.push(landOne
    ? landOneFoot('s_land', -toX, endTw, { extra: { pitchBase: 360, ...activeTw } })
    : landBeam('s_land', -toX, endTw, { pitchBase: 360, ...activeTw }));

  const arrows = [];
  if (arabian || twistDeg > 0) {
    const label = (arabian || twistDeg === 180) ? '1/2' : '1/1';
    arrows.push(twistArrow(arabian ? 1 : 2, label, { dir: -1, radius: 0.25 }));
  }

  return baseSpec(id, {
    extends: 'bb_acro_v3',
    rig,
    camera: { yaw: 5, pitch: 2, scale: totalTwist >= 270 ? 60 : 68 },
    segments: segs,
    arrows,
  });
}

function buildFamilyI() {
  return {
    'cop-wag-BB-5.410': buildOnBeamSalto('cop-wag-BB-5.410', { forward: true, shape: 'tuck', oneLegTo: false, landOne: false }),
    'cop-wag-BB-5.510': buildOnBeamSalto('cop-wag-BB-5.510', { forward: true, shape: 'tuck', oneLegTo: false, landOne: false }),
    'cop-wag-BB-5.611': buildOnBeamSalto('cop-wag-BB-5.611', { forward: false, shape: 'tuck', arabian: true }),
    'cop-wag-BB-5.612': buildOnBeamSalto('cop-wag-BB-5.612', { forward: false, shape: 'tuck', twistDeg: 360 }),
    'cop-wag-BB-5.712': buildOnBeamSalto('cop-wag-BB-5.712', { forward: false, shape: 'layout', twistDeg: 360 }),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY J, K, L — Group 6 Dismounts (23 active skills — J1–J4 aerials deferred)
// ─────────────────────────────────────────────────────────────────────────────
function buildDismountRow(pfx, {
  mode = 'back', // 'fwd' | 'back' | 'arabian' | 'gainerSide' | 'gainerEnd' | 'jump360Fwd'
  shape = 'tuck', // 'tuck' | 'pike' | 'layout'
  somersaults = 1,
  twistDeg = 0,
}) {
  const isGainerSide = mode === 'gainerSide';
  const isGainerEnd = mode === 'gainerEnd';
  const isForward = mode === 'fwd' || mode === 'jump360Fwd';
  const isArabian = mode === 'arabian';

  const startTw = (isForward || isGainerSide || isGainerEnd) ? 0 : 180;
  const totalTwist = isArabian ? 180 : (mode === 'jump360Fwd' ? 360 : twistDeg);
  const endTw = startTw - totalTwist;
  const activeTw = totalTwist ? { activeTwistDeg: -totalTwist } : {};

  const toX = isGainerSide ? -1.95 : -2.28;
  const segs = [];
  const arrows = [];

  // Entry / Takeoff on beam
  if (isGainerSide || isGainerEnd) {
    segs.push(phase(`${pfx}_to`, {
      role: 'entry', emphasis: 'entry', pos: [toX, 2.08, 0], pitch: -10, twist: 0, ...activeTw,
      arch: 12, headTilt: 6, lSh: [152, 12, 0], rSh: [152, 12, 0], lElb: 6, rElb: 6,
      lHip: [0, 0, 0], rHip: [70, 0, 0], lKnee: 0, rKnee: 0, legsTogether: false,
      lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [toX, BEAM_Y, 0] },
    }));
  } else {
    segs.push(phase(`${pfx}_to`, {
      role: 'entry', emphasis: 'entry',
      pose: isForward ? 'takeoff_front' : 'takeoff_back',
      pos: [toX, 2.08, 0], pitch: 12 * facingSignX(startTw), twist: startTw, ...activeTw,
      legsTogether: true, allowBentLegs: true, lFootFlat: true, rFootFlat: true,
      anchor: { joint: 'feetMid', to: [toX, BEAM_Y, 0] },
    }));
  }

  // Parabolic flight segment — bend arms during twisting window!
  const poseCfg = shape === 'tuck'
    ? { pose: 'tuck', arch: -30, lHip: [122, 0, 0], rHip: [122, 0, 0], lKnee: 120, rKnee: 120, allowBentLegs: true, allowBentArms: true }
    : shape === 'pike'
      ? { pose: 'pike', arch: -20, lHip: [114, 0, 0], rHip: [114, 0, 0], lKnee: 0, rKnee: 0 }
      : { pose: 'layout', arch: 6, lHip: [-4, 0, 0], rHip: [-4, 0, 0], lKnee: 0, rKnee: 0 };

  const nFlight = totalTwist >= 1080
    ? 9
    : (totalTwist >= 900
      ? 8
      : (somersaults === 2
        ? (totalTwist >= 720 ? 7 : 6)
        : (totalTwist >= 720 ? 7 : (totalTwist >= 540 ? 5 : (mode === 'jump360Fwd' ? 5 : 4)))));
  const tVals = Array.from({ length: nFlight }, (_, i) => round2(0.10 + (0.78 * i) / (nFlight - 1)));

  const flStartX = isGainerSide ? -2.15 : -1.92;
  const flEndX = isGainerSide
    ? (nFlight >= 9 ? 6.65 : (nFlight >= 8 ? 5.95 : (nFlight >= 7 ? 5.05 : (nFlight >= 5 ? 3.85 : 2.85))))
    : (nFlight >= 9 ? 6.85 : (nFlight >= 8 ? 6.15 : (nFlight >= 7 ? 5.45 : (nFlight >= 6 ? 4.55 : (nFlight >= 5 ? 3.75 : 2.75)))));
  const apexY = somersaults === 2 ? 4.30 : (nFlight >= 8 ? 4.15 : (nFlight >= 6 ? 3.82 : 3.40));
  const somDeg = somersaults === 2 ? 660 : 318;
  const flDir = (isGainerSide || isGainerEnd) ? 'CCW' : 'CW';
  const startPitch = flDir === 'CCW' ? -20 : 18;
  const landZ = isGainerSide ? 0.24 : 0;
  const twistStartT = isArabian ? 0.06 : (mode === 'jump360Fwd' ? 0.05 : 0.06);
  const twistEndT = isArabian ? 0.44 : (mode === 'jump360Fwd' ? 0.72 : 0.90);

  segs.push({
    type: 'ParabolicFlightSegment',
    id: `${pfx}_fl`,
    startPos: [flStartX, 2.32, 0],
    endPos: [flEndX, 1.18, landZ],
    apexY,
    direction: flDir,
    startPitch,
    somersaultDeg: somDeg,
    startTwist: startTw,
    twistDeg: -totalTwist,
    twistStartT,
    twistEndT,
    legsTogether: true,
    tValues: tVals,
    keyPoses: tVals.map((t, i) => {
      const isTwisting = totalTwist > 0 && t >= twistStartT && t <= twistEndT + 0.04;
      if ((isArabian || mode === 'jump360Fwd') && i === 0) {
        return {
          t, pose: 'layout', arch: 4, lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0,
          ...(isTwisting ? twistArmOverride('layout') : {}),
        };
      }
      if (i === tVals.length - 1) {
        return {
          t, pose: 'layout', arch: -6, lHip: [28, 0, 0], rHip: [28, 0, 0],
          lKnee: shape === 'tuck' ? 28 : 0, rKnee: shape === 'tuck' ? 28 : 0,
          allowBentLegs: shape === 'tuck',
          ...(isTwisting && totalTwist >= 360 ? twistArmOverride('layout') : {}),
        };
      }
      return {
        t, ...poseCfg,
        ...(isTwisting ? twistArmOverride(shape) : {}),
      };
    }),
  });

  const endPitchBase = flDir === 'CCW' ? (somersaults === 2 ? -720 : -360) : (somersaults === 2 ? 720 : 360);
  const landX = round2(flEndX + 0.36);
  segs.push(landBeam(`${pfx}_land`, landX, endTw, {
    floorY: 0,
    z: landZ,
    pitchBase: endPitchBase,
    ...activeTw,
  }));

  if (totalTwist > 0) {
    const labelMap = { 180: '1/2', 360: '1/1', 540: '3/2', 720: '2/1', 900: '2 ½', 1080: '3/1' };
    const tLabel = labelMap[totalTwist] || '1/1';
    const twIdx = isArabian || mode === 'jump360Fwd' ? 1 : Math.max(1, Math.floor(segs.length / 2));
    arrows.push(twistArrow(twIdx, tLabel, { dir: -1, radius: 0.25 }));
  }

  // Short beam stub on end-of-beam dismounts gets ONLY ONE leg (singleLeg: 'right') + clean landing floor mat!
  const rig = isGainerSide
    ? sideRig(-2.75, Math.max(2.65, flEndX + 0.5), 0, {
      singleLeg: 'right',
      floorXStart: -2.85,
      floorXEnd: landX + 0.65,
    })
    : sideRig(-3.45, -2.05, 0, {
      singleLeg: 'right',
      floorXStart: -3.55,
      floorXEnd: landX + 0.65,
    });

  return {
    rig,
    camera: { yaw: isGainerSide ? 10 : 5, pitch: isGainerSide ? 6 : 2, scale: nFlight >= 8 ? 44 : (nFlight >= 6 ? 50 : 58) },
    segments: segs,
    arrows,
  };
}

function buildFamilyJ() {
  const out = {};
  out['cop-wag-BB-6.102'] = baseSpec('cop-wag-BB-6.102', {
    extends: 'bb_acro_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'fwd_tuck', ...buildDismountRow('j102a', { mode: 'fwd', shape: 'tuck' }) },
      { id: 'fwd_pike_half', ...buildDismountRow('j102b', { mode: 'fwd', shape: 'pike', twistDeg: 180 }) },
    ],
  });
  out['cop-wag-BB-6.202'] = baseSpec('cop-wag-BB-6.202', {
    extends: 'bb_acro_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'fwd_layout_half', ...buildDismountRow('j202a', { mode: 'fwd', shape: 'layout', twistDeg: 180 }) },
      { id: 'fwd_tuck_full', ...buildDismountRow('j202b', { mode: 'fwd', shape: 'tuck', twistDeg: 360 }) },
    ],
  });
  out['cop-wag-BB-6.302'] = baseSpec('cop-wag-BB-6.302', {
    extends: 'bb_acro_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'fwd_layout_360', ...buildDismountRow('j302a', { mode: 'fwd', shape: 'layout', twistDeg: 360 }) },
      { id: 'fwd_layout_540', ...buildDismountRow('j302b', { mode: 'fwd', shape: 'layout', twistDeg: 540 }) },
    ],
  });
  out['cop-wag-BB-6.602'] = baseSpec('cop-wag-BB-6.602', { extends: 'bb_acro_v3', ...buildDismountRow('j602', { mode: 'fwd', shape: 'tuck', somersaults: 2 }) });

  out['cop-wag-BB-6.203'] = baseSpec('cop-wag-BB-6.203', {
    extends: 'bb_acro_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'arabian_tuck', ...buildDismountRow('j203a', { mode: 'arabian', shape: 'tuck' }) },
      { id: 'arabian_pike', ...buildDismountRow('j203b', { mode: 'arabian', shape: 'pike' }) },
    ],
  });
  out['cop-wag-BB-6.303'] = baseSpec('cop-wag-BB-6.303', {
    extends: 'bb_acro_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'jump360_fwd_tuck', ...buildDismountRow('j303a', { mode: 'jump360Fwd', shape: 'tuck' }) },
      { id: 'jump360_fwd_pike', ...buildDismountRow('j303b', { mode: 'jump360Fwd', shape: 'pike' }) },
    ],
  });
  out['cop-wag-BB-6.403'] = baseSpec('cop-wag-BB-6.403', { extends: 'bb_acro_v3', ...buildDismountRow('j403', { mode: 'jump360Fwd', shape: 'layout' }) });
  out['cop-wag-BB-6.703'] = baseSpec('cop-wag-BB-6.703', { extends: 'bb_acro_v3', ...buildDismountRow('j703', { mode: 'arabian', shape: 'tuck', somersaults: 2 }) });
  return out;
}

function buildFamilyK() {
  const out = {};
  out['cop-wag-BB-6.104'] = baseSpec('cop-wag-BB-6.104', {
    extends: 'bb_acro_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'back_tuck', ...buildDismountRow('k104a', { mode: 'back', shape: 'tuck' }) },
      { id: 'back_layout_half', ...buildDismountRow('k104b', { mode: 'back', shape: 'layout', twistDeg: 180 }) },
    ],
  });
  out['cop-wag-BB-6.304'] = baseSpec('cop-wag-BB-6.304', {
    extends: 'bb_acro_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'back_layout_540', ...buildDismountRow('k304a', { mode: 'back', shape: 'layout', twistDeg: 540 }) },
      { id: 'back_tuck_720', ...buildDismountRow('k304b', { mode: 'back', shape: 'tuck', twistDeg: 720 }) },
    ],
  });
  out['cop-wag-BB-6.404'] = baseSpec('cop-wag-BB-6.404', { extends: 'bb_acro_v3', ...buildDismountRow('k404', { mode: 'back', shape: 'layout', twistDeg: 900 }) });
  out['cop-wag-BB-6.604'] = baseSpec('cop-wag-BB-6.604', { extends: 'bb_acro_v3', ...buildDismountRow('k604', { mode: 'back', shape: 'layout', twistDeg: 1080 }) });
  out['cop-wag-BB-6.505'] = baseSpec('cop-wag-BB-6.505', { extends: 'bb_acro_v3', ...buildDismountRow('k505', { mode: 'back', shape: 'pike', somersaults: 2 }) });
  out['cop-wag-BB-6.705'] = baseSpec('cop-wag-BB-6.705', {
    extends: 'bb_acro_v3',
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'dbl_back_tuck_360', ...buildDismountRow('k705a', { mode: 'back', shape: 'tuck', somersaults: 2, twistDeg: 360 }) },
      { id: 'dbl_back_pike_360', ...buildDismountRow('k705b', { mode: 'back', shape: 'pike', somersaults: 2, twistDeg: 360 }) },
    ],
  });
  out['cop-wag-BB-6.805'] = baseSpec('cop-wag-BB-6.805', { extends: 'bb_acro_v3', ...buildDismountRow('k805', { mode: 'back', shape: 'tuck', somersaults: 2, twistDeg: 720 }) });
  return out;
}

function buildFamilyL() {
  const out = {};
  out['cop-wag-BB-6.206'] = baseSpec('cop-wag-BB-6.206', {
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'gainer_side_tuck_360', ...buildDismountRow('l206a', { mode: 'gainerSide', shape: 'tuck', twistDeg: 360 }) },
      { id: 'gainer_side_layout_360', ...buildDismountRow('l206b', { mode: 'gainerSide', shape: 'layout', twistDeg: 360 }) },
    ],
  });
  out['cop-wag-BB-6.306'] = baseSpec('cop-wag-BB-6.306', {
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'gainer_side_540', ...buildDismountRow('l306a', { mode: 'gainerSide', shape: 'layout', twistDeg: 540 }) },
      { id: 'gainer_side_720', ...buildDismountRow('l306b', { mode: 'gainerSide', shape: 'layout', twistDeg: 720 }) },
    ],
  });
  out['cop-wag-BB-6.406'] = baseSpec('cop-wag-BB-6.406', buildDismountRow('l406', { mode: 'gainerSide', shape: 'layout', twistDeg: 900 }));
  out['cop-wag-BB-6.606'] = baseSpec('cop-wag-BB-6.606', buildDismountRow('l606', { mode: 'gainerSide', shape: 'layout', twistDeg: 1080 }));

  out['cop-wag-BB-6.207'] = baseSpec('cop-wag-BB-6.207', {
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'gainer_end_tuck', ...buildDismountRow('l207a', { mode: 'gainerEnd', shape: 'tuck' }) },
      { id: 'gainer_end_pike', ...buildDismountRow('l207b', { mode: 'gainerEnd', shape: 'pike' }) },
    ],
  });
  out['cop-wag-BB-6.307'] = baseSpec('cop-wag-BB-6.307', {
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'gainer_end_layout', ...buildDismountRow('l307a', { mode: 'gainerEnd', shape: 'layout' }) },
      { id: 'gainer_end_kim_tuck_360', ...buildDismountRow('l307b', { mode: 'gainerEnd', shape: 'tuck', twistDeg: 360 }) },
    ],
  });
  out['cop-wag-BB-6.407'] = baseSpec('cop-wag-BB-6.407', {
    layout: { rowGapPx: 14, paddingPx: 10 },
    rows: [
      { id: 'gainer_end_steingruber_360', ...buildDismountRow('l407a', { mode: 'gainerEnd', shape: 'layout', twistDeg: 360 }) },
      { id: 'gainer_end_olafsdottir_540', ...buildDismountRow('l407b', { mode: 'gainerEnd', shape: 'tuck', twistDeg: 540 }) },
    ],
  });
  out['cop-wag-BB-6.507'] = baseSpec('cop-wag-BB-6.507', buildDismountRow('l507', { mode: 'gainerEnd', shape: 'layout', twistDeg: 720 }));
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Execution
// ─────────────────────────────────────────────────────────────────────────────
const allSpecs = {
  ...buildFamilyA(),
  ...buildFamilyB(),
  ...buildFamilyC(),
  ...buildFamilyD(),
  ...buildFamilyE(),
  ...buildFamilyF(),
  ...buildFamilyG(),
  ...buildFamilyH(),
  ...buildFamilyI(),
  ...buildFamilyJ(),
  ...buildFamilyK(),
  ...buildFamilyL(),
};

// Verify exact partition: active (89) + deferred (39) === targetMeta (128), zero overlap!
const allGroupIds = FAMILY_GROUPS.flatMap((g) => g.ids);
const allDeferredIds = DEFERRED_BY_FAMILY.flatMap((g) => g.ids);
const expectedIds = targetMeta.map((m) => m.id);
const activeSet = new Set(allGroupIds);
const deferredSet = new Set(allDeferredIds);
const overlap = allGroupIds.filter((id) => deferredSet.has(id));
const unaccounted = expectedIds.filter((id) => !activeSet.has(id) && !deferredSet.has(id));
const missingSpecs = allGroupIds.filter((id) => !allSpecs[id]);
const extraSpecs = Object.keys(allSpecs).filter((id) => !activeSet.has(id));

if (overlap.length || unaccounted.length || missingSpecs.length || extraSpecs.length) {
  console.error('Partition mismatch:', {
    active: allGroupIds.length,
    deferred: allDeferredIds.length,
    expected: expectedIds.length,
    overlap,
    unaccounted,
    missingSpecs,
    extraSpecs,
  });
  process.exit(1);
}

const sampleOnly = process.argv.includes('--sample');
const sampleIds = new Set(FAMILY_GROUPS.map((g) => g.sampleId));
const emitIds = sampleOnly ? allGroupIds.filter((id) => sampleIds.has(id)) : allGroupIds;

if (!sampleOnly) {
  fs.rmSync(outDir, { recursive: true, force: true });
}
fs.mkdirSync(outDir, { recursive: true });

for (const id of emitIds) {
  const spec = allSpecs[id];
  fs.writeFileSync(path.join(outDir, `${id}.json`), JSON.stringify(spec, null, 2) + '\n', 'utf8');
}

const deferredManifest = DEFERRED_BY_FAMILY.map((g) => ({
  letter: g.letter,
  skills: g.ids.map((id) => {
    const m = metaById.get(id);
    return { id, nameEn: m?.nameEn ?? id, group: m?.group ?? null, difficulty: m?.difficulty ?? null };
  }),
}));

fs.writeFileSync(manifestOutPath, JSON.stringify(FAMILY_GROUPS, null, 2) + '\n', 'utf8');
fs.writeFileSync(deferredOutPath, JSON.stringify(deferredManifest, null, 2) + '\n', 'utf8');
console.log(`Emitted ${emitIds.length} active BB skill JSONs (${allDeferredIds.length} deferred -> bb-deferred-skills.json) -> ${path.relative(rootDir, outDir)}`);
