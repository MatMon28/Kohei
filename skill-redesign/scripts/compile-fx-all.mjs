#!/usr/bin/env node
/**
 * Kohei FIG 2025–2028 Floor Exercise (FX) — Deterministic Compiler (103 Active Skills, 22 Deferred)
 *
 * Uses the 7 newly cross-apparatus-derived FX families (fx_leap_v3, fx_turn_v3, fx_acro_v3,
 * fx_hs_turn_v3, fx_arabian_v3, fx_circle_flair_v3, fx_russian_v3) plus the 4 existing FX
 * families (fx_hold_v3, fx_salto_fwd_v3, fx_salto_bwd_v3, fx_double_back_v2) to deterministically
 * generate 103 pending unique MAG + WAG FX skill specs (engineVersion: 2).
 *
 * 22 unique pending FX skills (+ 1 alias twin) that remain too far from existing/cross-apparatus
 * families are explicitly deferred into `skill-redesign/manifests/fx-deferred-skills.json`.
 *
 * Usage:
 *   node skill-redesign/scripts/compile-fx-all.mjs           # emit all 103 active FX skills
 *   node skill-redesign/scripts/compile-fx-all.mjs --sample  # emit 11 representative samples (A–K)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const redesignRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(redesignRoot, '..');
const outDir = path.join(redesignRoot, 'skills', 'fx_script_batch');
const manifestDir = path.join(redesignRoot, 'manifests');
const familyManifestPath = path.join(manifestDir, 'fx-family-groups.json');
const deferredManifestPath = path.join(manifestDir, 'fx-deferred-skills.json');

// ─────────────────────────────────────────────────────────────────────────────
// Load CoP Catalog Metadata (MAG + WAG)
// ─────────────────────────────────────────────────────────────────────────────
function loadCatalogMeta() {
  const map = new Map();
  for (const rel of ['public/data/cop-mag-2025.json', 'public/data/cop-wag-2025.json']) {
    const fp = path.join(repoRoot, rel);
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
    const list = Array.isArray(parsed) ? parsed : (parsed.skills ?? []);
    for (const item of list) {
      if (String(item.apparatus).toUpperCase() === 'FX') {
        const cleanImg = (item.skillImagePath || '').replace(/^\.\//, '').replace(/^\//, '');
        const originalRef = cleanImg ? (cleanImg.startsWith('public/') ? cleanImg : `public/${cleanImg}`) : null;
        map.set(item.id, {
          id: item.id,
          discipline: String(item.discipline || (item.id.includes('-mag-') ? 'MAG' : 'WAG')).toUpperCase(),
          apparatus: 'FX',
          elementGroup: item.elementGroup,
          codeNumber: item.codeNumber,
          difficultyLetter: item.difficultyLetter,
          nameEn: item.nameEn,
          originalRef,
        });
      }
    }
  }
  return map;
}

const metaById = loadCatalogMeta();

// ─────────────────────────────────────────────────────────────────────────────
// Explicitly Deferred Pending FX Skills (22 unique + 1 alias twin — too far from other families)
// ─────────────────────────────────────────────────────────────────────────────
export const DEFERRED_BY_GROUP = [
  {
    category: 'Flair Spindles & Flair Hops (PH spindles flagged Needs Rework)',
    ids: [
      'cop-mag-FX-I.82', 'cop-mag-FX-I.91', 'cop-mag-FX-I.92',
      'cop-mag-FX-I.93', 'cop-mag-FX-I.98', 'cop-mag-FX-I.100',
    ],
  },
  {
    category: 'Butterflies (no equivalent family on any apparatus)',
    ids: [
      'cop-mag-FX-I.73', 'cop-mag-FX-I.74', 'cop-mag-FX-I.75', 'cop-wag-FX-1.203',
    ],
  },
  {
    category: 'Supine Kip-Position Back Spin (distinct from BB prone stomach spin)',
    ids: ['cop-wag-FX-2.208'],
  },
  {
    category: 'Sideward Salto (BB sideward saltos also deferred)',
    ids: ['cop-wag-FX-4.105'],
  },
  {
    category: 'Specialized Mixed Combos & Thomas Straddled Double Salto',
    ids: ['cop-wag-FX-3.207', 'cop-mag-FX-III.29'],
  },
  {
    category: 'Specialized Floor Rolls, Prone Rock, Manna Dislocation & Jump-to-Front-Support',
    ids: [
      'cop-mag-FX-I.13', 'cop-mag-FX-I.16', 'cop-mag-FX-I.37', 'cop-mag-FX-I.45',
      'cop-mag-FX-I.67', 'cop-mag-FX-I.68', 'cop-mag-FX-II.7', 'cop-mag-FX-III.31',
    ],
    aliasTwins: ['cop-wag-FX-3.102'],
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Active Lettered Family Manifest (A–K, exact 103 pending unique FX skills)
// ─────────────────────────────────────────────────────────────────────────────
export const FAMILY_GROUPS = [
  {
    letter: 'A',
    family: 'fx_leap_v3',
    derivedFrom: 'bb_leap_v3 + cop-wag-FX-1.101/1.104',
    title: 'WAG Floor Dance Leaps (Split, Switch, Tour Jeté, Fouetté, Cat, Scissors & Ring Leaps)',
    ids: [
      'cop-wag-FX-1.103', 'cop-wag-FX-1.105', 'cop-wag-FX-1.111', 'cop-wag-FX-1.112',
      'cop-wag-FX-1.201', 'cop-wag-FX-1.202', 'cop-wag-FX-1.204', 'cop-wag-FX-1.205',
      'cop-wag-FX-1.211', 'cop-wag-FX-1.212', 'cop-wag-FX-1.301', 'cop-wag-FX-1.302',
      'cop-wag-FX-1.304', 'cop-wag-FX-1.305', 'cop-wag-FX-1.311', 'cop-wag-FX-1.402',
      'cop-wag-FX-1.404', 'cop-wag-FX-1.405', 'cop-wag-FX-1.409', 'cop-wag-FX-1.509',
    ],
    sampleId: 'cop-wag-FX-1.302',
  },
  {
    letter: 'B',
    family: 'fx_leap_v3',
    derivedFrom: 'bb_leap_v3 + floor front-lying-support landing',
    title: 'WAG Floor Dance Jumps (Pike, Straddle, Side Split, Stag/Sissone, Ring/Sheep, Tuck, Wolf & Front-Lying-Support)',
    ids: [
      'cop-wag-FX-1.106', 'cop-wag-FX-1.107', 'cop-wag-FX-1.108', 'cop-wag-FX-1.109',
      'cop-wag-FX-1.110', 'cop-wag-FX-1.114', 'cop-wag-FX-1.206', 'cop-wag-FX-1.207',
      'cop-wag-FX-1.208', 'cop-wag-FX-1.209', 'cop-wag-FX-1.213', 'cop-wag-FX-1.214',
      'cop-wag-FX-1.306', 'cop-wag-FX-1.307', 'cop-wag-FX-1.309', 'cop-wag-FX-1.310',
      'cop-wag-FX-1.313', 'cop-wag-FX-1.407',
    ],
    sampleId: 'cop-wag-FX-1.108',
  },
  {
    letter: 'C',
    family: 'fx_turn_v3',
    derivedFrom: 'bb_turn_v3 + BB-3.207/3.304/3.305/3.402/3.403/3.406',
    title: 'WAG Floor Pirouette Turns (Passé, Horizontal Heel, 180° Split, Attitude/Berar, Scale, Illusion & Wolf Turns)',
    ids: [
      'cop-wag-FX-2.101', 'cop-wag-FX-2.201', 'cop-wag-FX-2.301',
      'cop-wag-FX-2.202', 'cop-wag-FX-2.402',
      'cop-wag-FX-2.203', 'cop-wag-FX-2.403', 'cop-wag-FX-2.503',
      'cop-wag-FX-2.204', 'cop-wag-FX-2.404',
      'cop-wag-FX-2.205', 'cop-wag-FX-2.206',
      'cop-wag-FX-2.207', 'cop-wag-FX-2.307', 'cop-wag-FX-2.407', 'cop-wag-FX-2.507',
    ],
    sampleId: 'cop-wag-FX-2.307',
  },
  {
    letter: 'D',
    family: 'fx_acro_v3',
    derivedFrom: 'bb_acro_v3 + BB-4.107/4.108/5.208/5.409',
    title: 'Floor Tumbling Acro (Handsprings, Flysprings, Flic-Flacs, Round-Off, Forward Walkover & Aerials)',
    ids: [
      'cop-mag-FX-I.49', 'cop-mag-FX-II.1', 'cop-mag-FX-III.13',
      'cop-wag-FX-3.105', 'cop-wag-FX-3.106', 'cop-wag-FX-3.107',
      'cop-wag-FX-4.103', 'cop-wag-FX-4.104',
    ],
    sampleId: 'cop-wag-FX-3.105',
  },
  {
    letter: 'E',
    family: 'fx_hs_turn_v3',
    derivedFrom: 'fx_hold_v3 + BB-4.103/4.105/4.109 + PB-II.91',
    title: 'Floor Handstand Pirouette Turns & Back-Roll / Walkover-to-Handstand Turns',
    ids: [
      'cop-mag-FX-I.31', 'cop-mag-FX-I.109', 'cop-mag-FX-I.110',
      'cop-wag-FX-3.101', 'cop-wag-FX-3.103', 'cop-wag-FX-3.104',
      'cop-wag-FX-3.201', 'cop-wag-FX-3.203',
    ],
    sampleId: 'cop-wag-FX-3.104',
  },
  {
    letter: 'F',
    family: 'fx_arabian_v3',
    derivedFrom: 'BB-5.611/6.203/6.703 + fx_salto_bwd_v3 + FX-4.605/4.805',
    title: 'Floor Single & Double Arabian Saltos',
    ids: [
      'cop-wag-FX-4.205', 'cop-wag-FX-4.505',
      'cop-mag-FX-III.10', 'cop-mag-FX-III.11', 'cop-mag-FX-III.41',
    ],
    sampleId: 'cop-mag-FX-III.10',
  },
  {
    letter: 'G',
    family: 'fx_circle_flair_v3',
    derivedFrom: 'ph_circle_flair_v2 + cop-mag-FX-I.80',
    title: 'MAG Floor Non-Spindle Circles & Flairs',
    ids: ['cop-mag-FX-I.79', 'cop-mag-FX-I.81', 'cop-mag-FX-I.86'],
    sampleId: 'cop-mag-FX-I.81',
  },
  {
    letter: 'H',
    family: 'fx_russian_v3',
    derivedFrom: 'ph_script_32 Russian wendeswings',
    title: 'MAG Floor Russian Wendeswings (360°–1080°+)',
    ids: ['cop-mag-FX-I.103', 'cop-mag-FX-I.104', 'cop-mag-FX-I.105'],
    sampleId: 'cop-mag-FX-I.104',
  },
  {
    letter: 'I',
    family: 'fx_hold_v3',
    derivedFrom: 'fx_hold_v3 + FX-I.1/I.2/I.7/I.19/I.25/I.27',
    title: 'MAG Floor Strength Holds, Presses to Handstand / Japanese Handstand, Splits & Standing Scales',
    ids: [
      'cop-mag-FX-I.3', 'cop-mag-FX-I.8', 'cop-mag-FX-I.9', 'cop-mag-FX-I.10',
      'cop-mag-FX-I.14', 'cop-mag-FX-I.20', 'cop-mag-FX-I.21', 'cop-mag-FX-I.32',
      'cop-mag-FX-I.34', 'cop-mag-FX-I.55', 'cop-mag-FX-I.61', 'cop-mag-FX-I.62',
    ],
    sampleId: 'cop-mag-FX-I.32',
  },
  {
    letter: 'J',
    family: 'fx_salto_fwd_v3',
    derivedFrom: 'fx_salto_fwd_v3 + fx_acro_v3 + front-lying-support',
    title: 'Floor Forward Saltos & Variations (Handspring Salto, Front-Support Landing, Twists & Doubles)',
    ids: ['cop-mag-FX-II.4', 'cop-mag-FX-II.38', 'cop-wag-FX-4.201', 'cop-wag-FX-4.601'],
    sampleId: 'cop-mag-FX-II.38',
  },
  {
    letter: 'K',
    family: 'fx_double_back_v2',
    derivedFrom: 'fx_double_back_v2 + fx_salto_bwd_v3',
    title: 'Floor Double & Triple Backward Saltos',
    ids: [
      'cop-mag-FX-II.46', 'cop-mag-FX-III.5', 'cop-mag-FX-III.18',
      'cop-mag-FX-III.24', 'cop-wag-FX-5.602', 'cop-wag-FX-5.802',
    ],
    sampleId: 'cop-mag-FX-III.18',
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Shared Geometric & Kinematic Primitives (Floor y = 0)
// ─────────────────────────────────────────────────────────────────────────────
const r2 = (n) => Math.round(n * 100) / 100;
const r3 = (n) => Math.round(n * 1000) / 1000;

function fxSpec(id, payload) {
  const m = metaById.get(id);
  if (!m) throw new Error(`Unknown FX catalog ID: ${id}`);
  return {
    id,
    engineVersion: 2,
    discipline: m.discipline,
    apparatus: 'FX',
    nameEn: m.nameEn,
    ...(m.originalRef ? { originalRef: m.originalRef } : {}),
    ...payload,
  };
}

function fxRig(xStart, xEnd) {
  return { type: 'FX', xStart: r2(xStart), xEnd: r2(xEnd), floorY: 0 };
}

function phase(id, opts) {
  return { type: 'StaticPhaseSegment', id, ...opts };
}

function nearestTurnBase(pitchVal = 0) {
  return Math.round(pitchVal / 360) * 360;
}

function facingSignX(twistDeg) {
  const c = Math.cos((twistDeg * Math.PI) / 180);
  return Math.abs(c) < 0.25 ? 0 : (c >= 0 ? 1 : -1);
}

/**
 * Uncrossed flat-palm hand pins on the floor (y = 0) for any pitch & twist angle.
 * Accounts for pitch inversion via cos(pitch) so lHand/rHand always align with lShoulder/rShoulder.
 */
function floorHandPins(x, twistDeg, {
  pitch = 0,
  halfSpan = 0.11,
  oneArm = null,
  staggerX = 0,
  surfaceNormal = [0, 1, 0],
} = {}) {
  const rad = (twistDeg * Math.PI) / 180;
  const pCos = Math.cos((pitch * Math.PI) / 180);
  const rx = -Math.sin(rad) * pCos;
  const rz = Math.cos(rad);
  const fx = Math.cos(rad) * pCos;
  const fz = Math.sin(rad);
  const rPos = [r3(x + rx * halfSpan + fx * staggerX), 0, r3(rz * halfSpan + fz * staggerX * 0.2)];
  const lPos = [r3(x - rx * halfSpan - fx * staggerX), 0, r3(-rz * halfSpan - fz * staggerX * 0.2)];
  const pins = {};
  if (oneArm !== 'r') pins.lHand = { pos: oneArm === 'l' ? [r3(x), 0, 0] : lPos, flat: true, surfaceNormal };
  if (oneArm !== 'l') pins.rHand = { pos: oneArm === 'r' ? [r3(x), 0, 0] : rPos, flat: true, surfaceNormal };
  return pins;
}

function twistArrow(phaseIdx, turns, { dir = -1, radius = 0.25, labelOffset = [0, -1.16] } = {}) {
  return { id: `tw_${phaseIdx}`, type: 'twistArrow', phase: phaseIdx, turns, dir, radius, labelOffset };
}

function holdBadgeAt(x, text = '2s', yOff = -0.26) {
  return { id: `hold_${r2(x)}`, type: 'holdBadge', pos: [r2(x), 0, 0], offset: [0, yOff, 0], text };
}

function labelForTurn(deg) {
  const a = Math.abs(deg);
  if (a === 90) return '¼';
  if (a === 180) return '½';
  if (a === 270) return '¾';
  if (a === 360) return '1/1';
  if (a === 540) return '1½';
  if (a === 720) return '2/1';
  if (a === 900) return '2½';
  if (a === 1080) return '3/1';
  return `${a}°`;
}

/** Athletic flat-foot tumbling/salto floor landing (verified lock in authoring-checklist.md). */
function athleticFloorLand(id, x, twist = 0, { pitchBase = 0, extra = {} } = {}) {
  const fSign = facingSignX(twist);
  const p = pitchBase + 20 * fSign;
  return phase(id, {
    role: 'exit',
    emphasis: 'exit',
    pos: [r2(x), 0.86, 0],
    pitch: p,
    twist,
    arch: -4,
    headTilt: 8,
    lSh: [104, 14, 0],
    rSh: [104, 14, 0],
    lElb: 8,
    rElb: 8,
    lHip: [50, 0, 0],
    rHip: [50, 0, 0],
    lKnee: 46,
    rKnee: 46,
    legsTogether: true,
    allowBentLegs: true,
    lFootFlat: false,
    rFootFlat: false,
    lFootAngle: 97,
    rFootAngle: 97,
    anchor: { joint: 'feetMid', to: [r2(x), 0, 0] },
    ...extra,
  });
}

/** Balanced two-foot floor dance/acro landing (open/swept-back CoP arms, razor-flat feet). */
function danceLandTwoFoot(id, x, twist = 0, { pitchBase = 0, armsUp = false, extra = {} } = {}) {
  const fSign = facingSignX(twist);
  return phase(id, {
    role: 'exit',
    emphasis: 'exit',
    pos: [r2(x), 0.78, 0],
    pitch: pitchBase + 10 * fSign,
    twist,
    arch: -2,
    headTilt: 4,
    lSh: fSign === 0 ? [24, 54, 0] : (armsUp ? [152, 16, 0] : [-108, 18, 0]),
    rSh: fSign === 0 ? [24, 54, 0] : (armsUp ? [152, 16, 0] : [-108, 18, 0]),
    lElb: 8,
    rElb: 8,
    lHip: [34, 0, 0],
    rHip: [34, 0, 0],
    lKnee: 32,
    rKnee: 32,
    legsTogether: true,
    allowBentLegs: true,
    lFootFlat: true,
    rFootFlat: true,
    anchor: { joint: 'feetMid', to: [r2(x), 0, 0] },
    ...extra,
  });
}

/** Balanced one-foot floor leap/arabesque landing (leadFoot='l' keeps switch-leap lead-leg continuity!). */
function danceLandOneFoot(id, x, twist = 0, { arabesque = false, leadFoot = 'l', pitchBase = 0, extra = {} } = {}) {
  const fSign = facingSignX(twist);
  const standL = leadFoot === 'l';
  return phase(id, {
    role: 'exit',
    emphasis: 'exit',
    pos: [r2(x), 0.82, 0],
    pitch: pitchBase + (arabesque ? 14 : 10) * fSign,
    twist,
    arch: arabesque ? 22 : 12,
    headTilt: arabesque ? 8 : 4,
    lSh: [-106, 22, 0],
    rSh: [-106, 22, 0],
    lElb: 8,
    rElb: 8,
    lHip: standL ? [18, 0, 0] : (arabesque ? [-88, 2, 0] : [-48, 0, 0]),
    rHip: standL ? (arabesque ? [-88, 2, 0] : [-48, 0, 0]) : [18, 0, 0],
    lKnee: standL ? (arabesque ? 18 : 16) : 0,
    rKnee: standL ? 0 : (arabesque ? 18 : 16),
    allowBentLegs: true,
    lFootFlat: standL,
    rFootFlat: !standL,
    anchor: { joint: standL ? 'lFoot' : 'rFoot', to: [r2(x), 0, 0] },
    ...extra,
  });
}

/** Cat/Scissors/Hop front-leg-raised landing on floor (bent high knee or crisp horizontal leg!). */
function danceLandFrontLeg(id, x, twist = 0, { bent = true, horiz = false, extra = {} } = {}) {
  const fSign = facingSignX(twist);
  return phase(id, {
    role: 'exit',
    emphasis: 'exit',
    pos: [r2(x), 0.84, 0],
    pitch: 4 * fSign,
    twist,
    arch: 6,
    headTilt: 4,
    lSh: [-96, 28, 0],
    rSh: [-96, 28, 0],
    lElb: 8,
    rElb: 8,
    lHip: [bent ? 104 : (horiz ? 94 : 62), 0, 0],
    rHip: [4, 0, 0],
    lKnee: bent ? 108 : 0,
    rKnee: 12,
    allowBentLegs: true,
    lFootFlat: false,
    rFootFlat: true,
    anchor: { joint: 'rFoot', to: [r2(x), 0, 0] },
    ...extra,
  });
}

/** Floor cross split sit (Produnova / splits). */
function floorSplitSit(id, x, twist = 0, { sideSplit = false, handsOnFloor = true, extra = {} } = {}) {
  const base = {
    role: 'exit',
    emphasis: 'exit',
    pos: [r2(x), 0.14, 0],
    pitch: 0,
    twist,
    arch: 6,
    headTilt: 4,
    lSh: handsOnFloor ? [0, 18, 0] : [14, 82, 0],
    rSh: handsOnFloor ? [0, 18, 0] : [14, 82, 0],
    lElb: 6,
    rElb: 6,
    lHip: sideSplit ? [0, 88, 0] : [-88, 0, 0],
    rHip: sideSplit ? [0, 88, 0] : [88, 0, 0],
    lKnee: 0,
    rKnee: 0,
    legsTogether: false,
    lFootFlat: false,
    rFootFlat: false,
    ...extra,
  };
  return phase(id, base);
}

/**
 * Verified Floor Front-Lying-Support Landing Pair (2 frames: straight-arm plank dive catch + flat prone support).
 * Used across WAG G1 front-lying-support jumps, WAG 3.107 Row 4, and MAG II.38!
 */
function frontLyingSupportPair(pfx, xCatch, xProne, twist = 0, { pitchBase = 0, catchTwist = null, catchAngle = 68, catchY = 0.68, extra = {} } = {}) {
  const cTw = catchTwist ?? twist;
  const fSign = facingSignX(twist) || 1;
  const catchPitch = pitchBase + catchAngle * fSign;
  const pronePitch = pitchBase + 88 * fSign;
  const catchHandX = r2(xCatch + 0.32 * fSign);
  const proneHandX = r2(xProne + 0.46 * fSign);
  const poleX = r2(xProne + 0.22 * fSign);
  const zSign = fSign >= 0 ? 1 : -1;
  return [
    phase(`${pfx}_catch`, {
      role: 'setup',
      emphasis: 'setup',
      pos: [r2(xCatch), catchY, 0],
      pitch: catchPitch,
      twist: cTw,
      arch: 2,
      headTilt: 16,
      lSh: [catchAngle + 6, 10, 0],
      rSh: [catchAngle + 6, 10, 0],
      lElb: 0,
      rElb: 0,
      lHip: [-6, 0, 0],
      rHip: [-6, 0, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: true,
      handFlat: true,
      straightArms: 'up',
      pins: floorHandPins(catchHandX, cTw, { pitch: catchPitch, halfSpan: 0.11 }),
      ...extra,
    }),
    phase(`${pfx}_prone`, {
      role: 'exit',
      emphasis: 'exit',
      pos: [r2(xProne), 0.14, 0],
      pitch: pronePitch,
      twist,
      arch: 8,
      headTilt: 22,
      lSh: [44, 20, 0],
      rSh: [44, 20, 0],
      lElb: 98,
      rElb: 98,
      allowBentArms: true,
      lHip: [-2, 0, 0],
      rHip: [-2, 0, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: true,
      handFlat: true,
      pins: {
        lHand: { pos: [proneHandX, 0, r3(-0.16 * zSign)], flat: true, surfaceNormal: [0, 1, 0], pole: [poleX, 0.44, r3(-0.20 * zSign)] },
        rHand: { pos: [proneHandX, 0, r3(0.16 * zSign)], flat: true, surfaceNormal: [0, 1, 0], pole: [poleX, 0.44, r3(0.20 * zSign)] },
      },
      ...extra,
    }),
  ];
}

/** Floor handstand with uncrossed flat palms. */
function floorHandstand(id, x, twist = 0, {
  pitch = 180,
  oneArm = null,
  arch = null,
  headTilt = 22,
  lHip = [0, 0, 0],
  rHip = [0, 0, 0],
  legsTogether = true,
  wideArms = false,
  extra = {},
} = {}) {
  const isProfile = Math.abs(Math.round(twist)) % 180 === 0;
  // Crisp narrow stacked-arm profile on 0°/180°/360° handstands; Japanese wide-arm HS keeps head hovering just off the floor!
  const halfSpan = wideArms ? 0.68 : (isProfile ? 0.04 : 0.10);
  const shAbd = wideArms ? 62 : (isProfile ? 3 : 6);
  const shFlex = wideArms ? 122 : 176;
  const effArch = arch != null ? arch : (isProfile ? 8 : 0);
  const base = {
    role: 'core',
    emphasis: 'core',
    pose: 'handstand',
    pos: [r2(x), wideArms ? 0.68 : 1.0, 0],
    pitch,
    twist,
    arch: effArch,
    headTilt,
    lSh: oneArm === 'r' ? [152, 22, 0] : [shFlex, shAbd, 0],
    rSh: oneArm === 'l' ? [152, 22, 0] : [shFlex, shAbd, 0],
    lElb: oneArm === 'r' ? 12 : 0,
    rElb: oneArm === 'l' ? 12 : 0,
    lHip,
    rHip,
    lKnee: 0,
    rKnee: 0,
    legsTogether,
    lHandFlat: oneArm !== 'r',
    rHandFlat: oneArm !== 'l',
    straightArms: 'up',
    pins: floorHandPins(x, twist, { pitch, halfSpan, oneArm }),
    ...extra,
  };
  return phase(id, base);
}

function twistArmOverride(shape) {
  if (shape === 'tuck') return { lSh: [44, -8, 12], rSh: [44, -8, 12], lElb: 112, rElb: 112, allowBentArms: true };
  if (shape === 'pike') return { lSh: [52, -6, 10], rSh: [52, -6, 10], lElb: 102, rElb: 102, allowBentArms: true };
  return { lSh: [28, -10, 18], rSh: [28, -10, 18], lElb: 108, rElb: 108, allowBentArms: true };
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY A & B — Floor Dance Leaps & Jumps (38 WAG G1 skills, extending fx_leap_v3)
// ─────────────────────────────────────────────────────────────────────────────
const DANCE_APEX_POSES = {
  split: { pose: 'split_leap', pitch: 2, arch: 16, headTilt: 6, lSh: [132, 44, 0], rSh: [132, 44, 0], lElb: 6, rElb: 6, lHip: [88, 2, 0], rHip: [-88, 2, 0], lKnee: 0, rKnee: 0 },
  // Stag jump: front bent leg heel tucked tightly back close to glute!
  stag: { pitch: 2, arch: 16, headTilt: 6, lSh: [132, 42, 0], rSh: [132, 42, 0], lElb: 6, rElb: 6, lHip: [-84, 2, 0], rHip: [84, 2, 0], lKnee: 0, rKnee: 138, allowBentLegs: true },
  // Sissone: BOTH legs aligned straight 180° along a single 45° diagonal line!
  sissone: { pitch: 18, arch: 14, headTilt: 6, lSh: [132, 42, 0], rSh: [132, 42, 0], lElb: 6, rElb: 6, lHip: [-112, 2, 0], rHip: [68, 2, 0], lKnee: 0, rKnee: 0 },
  // Deep forward-folded front-view straddle pike (shoulders dropped low right beside the horizontal legs/feet line!)
  straddle: { pitch: 0, roll: 64, arch: -10, headTilt: 46, lSh: [66, 86, 0], rSh: [66, 86, 0], lElb: 4, rElb: 4, lHip: [74, 86, 0], rHip: [74, 86, 0], lKnee: 0, rKnee: 0 },
  // Deep forward-folded side-view straddle pike (shoulders low close to horizontal legs/feet line!)
  straddleSide: { pitch: 66, arch: -16, headTilt: 24, lSh: [106, 12, 0], rSh: [106, 12, 0], lElb: 4, rElb: 4, lHip: [152, 22, 0], rHip: [152, 22, 0], lKnee: 0, rKnee: 0 },
  // Crisp upright 180° side split / Popa (front or back view!)
  sideSplit: { pitch: 0, roll: 0, arch: 6, headTilt: 0, lSh: [132, 46, 0], rSh: [132, 46, 0], lElb: 6, rElb: 6, lHip: [0, 88, 0], rHip: [0, 88, 0], lKnee: 0, rKnee: 0 },
  // Clean forward-folded pike jump (moderate lean so oblique twisting frames never tip sideways!)
  pike: { pitch: 32, arch: -14, headTilt: 8, lSh: [102, 10, 0], rSh: [102, 10, 0], lElb: 4, rElb: 4, lHip: [132, 0, 0], rHip: [132, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true },
  // Upright wolf jump: knees together above horizontal, torso nearly vertical, bent shin tucked cleanly back!
  wolf: { pitch: 10, arch: -6, headTilt: 4, lSh: [84, 18, 0], rSh: [84, 18, 0], lElb: 8, rElb: 8, lHip: [116, 0, 0], rHip: [114, 6, 0], lKnee: 0, rKnee: 126, allowBentLegs: true },
  // Upright compact tuck jump (ZERO torso tilt, knees pulled high!)
  tuck: { pitch: 0, arch: -6, headTilt: 0, lSh: [76, 16, 0], rSh: [76, 16, 0], lElb: 14, rElb: 14, lHip: [128, 0, 0], rHip: [128, 0, 0], lKnee: 138, rKnee: 138, allowBentLegs: true, legsTogether: true },
  stretched: { pitch: 0, arch: 4, headTilt: 0, lSh: [164, 10, 0], rSh: [164, 10, 0], lElb: 6, rElb: 6, lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true },
  stretchedWrap: { pitch: 0, arch: 2, headTilt: 0, lSh: [42, -8, 12], rSh: [42, -8, 12], lElb: 108, rElb: 108, allowBentArms: true, lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true },
  horizLeg: { pitch: 0, arch: 4, headTilt: 0, lSh: [148, 22, 0], rSh: [148, 22, 0], lElb: 6, rElb: 6, lHip: [94, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0 },
  fouetteBack: { pitch: 6, arch: 16, headTilt: 6, lSh: [148, 24, 0], rSh: [148, 24, 0], lElb: 6, rElb: 6, lHip: [0, 0, 0], rHip: [-92, 2, 0], lKnee: 0, rKnee: 0 },
  // True deep-arch Ring, Stag Ring, Sissone Ring & Sheep jump (stagRing front heel tucked closer to glute!)
  ring: { pose: 'ring_leap', pitch: 6, arch: 62, headTilt: 50, lSh: [214, 14, 0], rSh: [214, 14, 0], lElb: 14, rElb: 14, lHip: [88, 2, 0], rHip: [-84, 2, 0], lKnee: 0, rKnee: 118, allowBentLegs: true },
  stagRing: { pose: 'stag_ring', pitch: 6, arch: 62, headTilt: 50, lSh: [214, 14, 0], rSh: [214, 14, 0], lElb: 14, rElb: 14, lHip: [84, 2, 0], rHip: [-84, 2, 0], lKnee: 126, rKnee: 124, allowBentLegs: true },
  sissoneRing: { pose: 'ring_leap', pitch: 14, arch: 58, headTilt: 48, lSh: [210, 14, 0], rSh: [210, 14, 0], lElb: 14, rElb: 14, lHip: [58, 2, 0], rHip: [-86, 2, 0], lKnee: 0, rKnee: 118, allowBentLegs: true },
  sheep: { pitch: -18, arch: 48, headTilt: 44, lSh: [192, 16, 0], rSh: [192, 16, 0], lElb: 12, rElb: 12, lHip: [-36, 0, 0], rHip: [-36, 0, 0], lKnee: 124, rKnee: 124, allowBentLegs: true, legsTogether: true },
  // Open-knee high cat-leap & cat takeoff prep (distinct from tight tuck jump!)
  catPrep: { pitch: 0, arch: 6, headTilt: 0, lSh: [148, 24, 0], rSh: [148, 24, 0], lElb: 10, rElb: 10, lHip: [96, 2, 0], rHip: [16, 2, 0], lKnee: 94, rKnee: 36, allowBentLegs: true },
  cat: { pitch: 0, arch: 6, headTilt: 0, lSh: [148, 24, 0], rSh: [148, 24, 0], lElb: 12, rElb: 12, lHip: [108, 2, 0], rHip: [34, 2, 0], lKnee: 98, rKnee: 92, allowBentLegs: true },
  scissors: { pitch: 0, arch: 8, headTilt: 0, lSh: [146, 26, 0], rSh: [146, 26, 0], lElb: 8, rElb: 8, lHip: [124, 2, 0], rHip: [18, 2, 0], lKnee: 0, rKnee: 0 },
  // Horizontal twisting flight for 1.208 R2 (540° hop to front lying support; constant diving pitch!)
  horizTwist: { pitch: 66, arch: 6, headTilt: 14, lSh: [42, -8, 12], rSh: [42, -8, 12], lElb: 108, rElb: 108, allowBentArms: true, lHip: [-4, 0, 0], rHip: [-4, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true },
  horizTwistLeft: { pitch: -62, noFlipPitch: true, arch: 4, headTilt: 14, lSh: [42, -8, 12], rSh: [42, -8, 12], lElb: 108, rElb: 108, allowBentArms: true, lHip: [-4, 0, 0], rHip: [-4, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true },
};

function signedDancePose(poseKey, tw) {
  const ap = DANCE_APEX_POSES[poseKey] || DANCE_APEX_POSES.split;
  const { noFlipPitch, ...rest } = ap;
  const out = { ...rest };
  const rad = (tw * Math.PI) / 180;
  if (ap.pitch && !noFlipPitch) {
    // True 3D projection of sagittal forward lean onto screen X (pitch) and depth Z (roll) so oblique twists NEVER tip sideways!
    out.pitch = Math.round(ap.pitch * Math.cos(rad));
    out.roll = (ap.roll || 0) + Math.round(ap.pitch * Math.sin(rad));
  } else if (ap.roll) {
    // At twist=+90 (facing viewer), +roll leans forward toward viewer; at twist=-90 (back to viewer), -roll leans forward away from viewer!
    out.roll = ap.roll * (Math.sin(rad) >= 0 ? 1 : -1);
  }
  return out;
}

/**
 * Clean declarative Floor Dance Sequence Builder (camera.pitch = 0, zero floor penetration, zero torso-smudge arrows!).
 * frames: Array of { kind: 'twoFoot'|'lunge'|'kick'|'preTuck'|'switchKick'|'turn'|'turnOpen'|'apex'|'land', tw, y?, pose?, arrow?, label?, switchArrow? }
 */
function buildDanceSequence(pfx, {
  frames,
  activeTwistDeg = 0,
  landMode = 'twoFoot', // 'twoFoot'|'oneFoot'|'arabesque'|'catEnd'|'scissorsEnd'|'horizEnd'|'frontLying'|'splitSit'
  stepX = 1.44,
  scale = null,
}) {
  const landCount = landMode === 'frontLying' ? 2 : 1;
  const total = frames.length + landCount;
  const startX = -((total - 1) * stepX) / 2;
  const xs = Array.from({ length: total }, (_, i) => r2(startX + i * stepX));
  const act = activeTwistDeg ? { activeTwistDeg } : {};
  const segs = [];
  const arrows = [];

  frames.forEach((f, i) => {
    const x = xs[i];
    const tw = f.tw ?? 0;
    const fSign = facingSignX(tw);
    if (f.kind === 'twoFoot') {
      segs.push(phase(`${pfx}_${i}`, {
        role: 'entry', emphasis: 'entry', pos: [x, 0.74, 0], pitch: 10 * fSign, twist: tw, ...act,
        arch: -4, lSh: fSign === 0 ? [20, 52, 0] : [-42, 16, 0], rSh: fSign === 0 ? [20, 52, 0] : [-42, 16, 0],
        lElb: 8, rElb: 8, lHip: [40, 0, 0], rHip: [40, 0, 0], lKnee: 46, rKnee: 46, allowBentLegs: true, legsTogether: true,
        lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [x, 0, 0] },
      }));
    } else if (f.kind === 'lunge') {
      segs.push(phase(`${pfx}_${i}`, {
        role: 'entry', emphasis: 'entry', pos: [x, 0.80, 0], pitch: 10 * (fSign || 1), twist: tw, ...act,
        arch: 4, lSh: [-48, 16, 0], rSh: [-48, 16, 0], lElb: 8, rElb: 8,
        lHip: [34, 0, 0], rHip: [-36, 0, 0], lKnee: 32, rKnee: 12, allowBentLegs: true,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [x, 0, 0] },
      }));
    } else if (f.kind === 'kick') {
      // Grounded horizontal front kick-off (rLeg horizontal forward, lFoot pushing off!)
      segs.push(phase(`${pfx}_${i}`, {
        role: i === 0 ? 'entry' : 'setup', emphasis: i === 0 ? 'entry' : 'setup',
        pos: [x, 0.86, 0], pitch: 2 * (fSign || 1), twist: tw, ...act,
        arch: 6, lSh: [92, 42, 0], rSh: [-48, 22, 0], lElb: 6, rElb: 6,
        lHip: [0, 0, 0], rHip: [88, 0, 0], lKnee: 6, rKnee: 0, allowBentLegs: true,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [x, 0, 0] },
      }));
    } else if (f.kind === 'switchKick') {
      // Airborne first-leg forward kick right before leg switch!
      segs.push(phase(`${pfx}_${i}`, {
        role: 'setup', emphasis: 'setup', pos: [x, f.y ?? 1.24, 0], pitch: 4 * (fSign || 1), twist: tw, ...act,
        arch: 8, lSh: [118, 38, 0], rSh: [118, 38, 0], lElb: 6, rElb: 6,
        lHip: [-26, 2, 0], rHip: [74, 2, 0], lKnee: 0, rKnee: 0,
      }));
    } else if (f.kind === 'preTuck') {
      segs.push(phase(`${pfx}_${i}`, {
        role: 'setup', emphasis: 'setup', pos: [x, f.y ?? 1.24, 0], pitch: 0, twist: tw, ...act,
        arch: -6, lSh: [96, 20, 0], rSh: [96, 20, 0], lElb: 12, rElb: 12,
        lHip: [122, 0, 0], rHip: [122, 0, 0], lKnee: 128, rKnee: 128, allowBentLegs: true, legsTogether: true,
      }));
    } else if (f.kind === 'turn' || f.kind === 'turnOpen') {
      const open = f.kind === 'turnOpen';
      segs.push(phase(`${pfx}_${i}`, {
        role: 'core', emphasis: 'core', pos: [x, f.y ?? 1.38, 0], pitch: 0, twist: tw, ...act,
        arch: 4, headTilt: 0,
        lSh: open ? [136, 42, 0] : [156, 14, 0], rSh: open ? [136, 42, 0] : [156, 14, 0], lElb: 6, rElb: 6,
        lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
      }));
    } else {
      // 'apex' or any named dance pose
      segs.push(phase(`${pfx}_${i}`, {
        role: 'core', emphasis: 'core', pos: [x, f.y ?? 1.54, 0], twist: tw, ...act,
        ...signedDancePose(f.pose || 'split', tw),
      }));
    }

    if (f.arrow) {
      const dir = f.arrowDir ?? (activeTwistDeg >= 0 ? 1 : -1);
      const arrY = f.arrowY ?? (f.kind === 'kick' ? 0.96 : 1.04);
      const lblX = f.labelAtX != null ? r2(f.labelAtX - x) : 0;
      arrows.push({
        id: `${pfx}_tw_${i}`, type: 'twistArrow', phase: i,
        center: [x, arrY, 0], turns: f.label ?? '', dir, radius: 0.28, aspect: 0.34, strokeWidth: 2.5,
        ...(f.label ? { labelOffset: [lblX, r2(-(arrY + 0.34))] } : {}),
      });
    }
    if (f.switchArrow) {
      arrows.push({
        id: `${pfx}_sw_${i}`, type: 'flightArc',
        fromPos: [r2(x - 0.50), 0.34, 0], toPos: [r2(x + 0.48), 0.52, 0],
        lift: -0.14, dashed: false, trimStart: 2, trimEnd: 2,
      });
    }
  });

  const endTw = frames[frames.length - 1].endTw ?? (frames[0].tw ?? 0) + activeTwistDeg;
  const idx = frames.length;
  if (landMode === 'frontLying') {
    // Generous gap between plank catch & flat prone so catch feet NEVER touch prone hands!
    segs.push(...frontLyingSupportPair(`${pfx}_fl`, xs[idx], r2(xs[idx + 1] + 0.38), endTw, { extra: act }));
  } else if (landMode === 'splitSit') {
    segs.push(floorSplitSit(`${pfx}_end`, xs[idx], endTw, { handsOnFloor: true, extra: act }));
  } else if (landMode === 'arabesque') {
    segs.push(danceLandOneFoot(`${pfx}_end`, xs[idx], endTw, { arabesque: true, leadFoot: 'l', extra: act }));
  } else if (landMode === 'oneFoot') {
    segs.push(danceLandOneFoot(`${pfx}_end`, xs[idx], endTw, { arabesque: false, leadFoot: 'l', extra: act }));
  } else if (landMode === 'catEnd') {
    segs.push(danceLandFrontLeg(`${pfx}_end`, xs[idx], endTw, { bent: true, extra: act }));
  } else if (landMode === 'scissorsEnd') {
    segs.push(danceLandFrontLeg(`${pfx}_end`, xs[idx], endTw, { bent: false, horiz: false, extra: act }));
  } else if (landMode === 'horizEnd') {
    segs.push(danceLandFrontLeg(`${pfx}_end`, xs[idx], endTw, { bent: false, horiz: true, extra: act }));
  } else if (landMode === 'twoFootUp') {
    segs.push(danceLandTwoFoot(`${pfx}_end`, xs[idx], endTw, { armsUp: true, extra: act }));
  } else {
    segs.push(danceLandTwoFoot(`${pfx}_end`, xs[idx], endTw, { extra: act }));
  }

  const lastX = landMode === 'frontLying' ? xs[total - 1] + 1.10 : xs[total - 1] + 0.72;
  const autoScale = total >= 7 ? 52 : (total >= 6 ? 58 : (total >= 5 ? 66 : (total >= 4 ? 74 : 84)));
  return {
    rig: fxRig(xs[0] - 0.68, lastX),
    camera: { yaw: 5, pitch: 0, scale: scale ?? autoScale },
    segments: segs,
    arrows,
  };
}

function buildFamilyA() {
  const out = {};
  const mk = (id, cfg) => { out[id] = fxSpec(id, { extends: 'fx_leap_v3', ...cfg }); };

  // 1.103: Tuck-to-split leap (5f wide spacing matching CoP: twoFoot -> vertical push -> preTuck -> high-V split -> oneFoot!)
  mk('cop-wag-FX-1.103', buildDanceSequence('a103', {
    stepX: 1.72, landMode: 'oneFoot',
    frames: [
      { kind: 'twoFoot', tw: 0 },
      { kind: 'turnOpen', tw: 0, y: 1.18 },
      { kind: 'preTuck', tw: 0, y: 1.38 },
      { kind: 'apex', pose: 'split', tw: 0, y: 1.56 },
    ],
  }));

  // 1.105: Switch wolf leap (5f exact CoP order: lunge -> swing kick -> vertical leg-change -> 3/4 wolf apex -> landing!)
  mk('cop-wag-FX-1.105', buildDanceSequence('a105', {
    stepX: 1.58, landMode: 'twoFoot',
    frames: [
      { kind: 'lunge', tw: 0 },
      { kind: 'kick', tw: 0, switchArrow: true },
      { kind: 'switchKick', tw: 14, y: 1.32 },
      { kind: 'apex', pose: 'wolf', tw: 26, y: 1.54, endTw: 0 },
    ],
  }));

  // 1.111: Cat leap & Scissors leap (high knees/legs above horizontal, open grounded stride landing!)
  mk('cop-wag-FX-1.111', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'cat_leap',
        ...buildDanceSequence('a111a', {
          stepX: 1.42, landMode: 'catEnd',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'apex', pose: 'cat', tw: 0, y: 1.32 },
            { kind: 'apex', pose: 'cat', tw: 0, y: 1.56 },
          ],
        }),
      },
      {
        id: 'scissors_leap',
        ...buildDanceSequence('a111b', {
          stepX: 1.48, landMode: 'scissorsEnd',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'switchKick', tw: 0, y: 1.26 },
            { kind: 'apex', pose: 'scissors', tw: 0, y: 1.56 },
          ],
        }),
      },
    ],
  });

  // 1.112: Fouetté hop 1/2 to arabesque / Hop 1/2 with free leg horizontal (4f wide spacing, horizontal F2 hop, bold 1/2 arrow!)
  mk('cop-wag-FX-1.112', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'fouette_hop_arabesque',
        ...buildDanceSequence('a112a', {
          stepX: 1.72, activeTwistDeg: -180, landMode: 'arabesque',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'apex', pose: 'horizLeg', tw: -45, y: 1.34, arrow: true, label: '½', labelAtX: 0 },
            { kind: 'apex', pose: 'fouetteBack', tw: -180, y: 1.52 },
          ],
        }),
      },
      {
        id: 'hop_180_horiz_leg',
        ...buildDanceSequence('a112b', {
          stepX: 1.72, activeTwistDeg: -180, landMode: 'horizEnd',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'apex', pose: 'horizLeg', tw: -45, y: 1.34, arrow: true, label: '½', labelAtX: 0 },
            { kind: 'apex', pose: 'horizLeg', tw: -180, y: 1.52 },
          ],
        }),
      },
    ],
  });

  // 1.201: Split leap 1/2 (5f: lunge -> horizontal kick -> rising Back turn w/ 1/2 arrow -> LEFT split -> LEFT oneFoot!)
  mk('cop-wag-FX-1.201', buildDanceSequence('a201', {
    stepX: 1.52, activeTwistDeg: -180, landMode: 'oneFoot',
    frames: [
      { kind: 'lunge', tw: 0 },
      { kind: 'kick', tw: 0 },
      { kind: 'turnOpen', tw: -90, y: 1.44, arrow: true, label: '½', labelAtX: 0 },
      { kind: 'apex', pose: 'split', tw: -180, y: 1.56 },
    ],
  }));

  // 1.202: Tour jeté (split or ring) — exact CoP 5f: lunge -> kick w/ 1/2 arrow -> rising Back -> LEFT split/ring -> LEFT oneFoot!
  mk('cop-wag-FX-1.202', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'tour_jete_split',
        ...buildDanceSequence('a202a', {
          stepX: 1.54, activeTwistDeg: -180, landMode: 'oneFoot',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'kick', tw: 0, arrow: true, label: '½', labelAtX: 0 },
            { kind: 'turnOpen', tw: -90, y: 1.44 },
            { kind: 'apex', pose: 'split', tw: -180, y: 1.56 },
          ],
        }),
      },
      {
        id: 'tour_jete_ring',
        ...buildDanceSequence('a202b', {
          stepX: 1.54, activeTwistDeg: -180, landMode: 'oneFoot',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'kick', tw: 0, arrow: true, label: '½', labelAtX: 0 },
            { kind: 'turnOpen', tw: -90, y: 1.44 },
            { kind: 'apex', pose: 'ring', tw: -180, y: 1.56 },
          ],
        }),
      },
    ],
  });

  // 1.204: Switch side split / straddle pike 1/4 (5f exact CoP order: lunge -> kick -> 1/4 turn leg-change w/ turn arrow -> peak sideSplit/straddle -> front landing!)
  mk('cop-wag-FX-1.204', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'switch_side_split',
        ...buildDanceSequence('a204a', {
          stepX: 1.72, activeTwistDeg: 90, landMode: 'twoFoot',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'kick', tw: 0, switchArrow: true },
            { kind: 'turnOpen', tw: 45, y: 1.34, arrow: true, label: '¼', labelAtX: 0 },
            { kind: 'apex', pose: 'sideSplit', tw: 90, y: 1.56 },
          ],
        }),
      },
      {
        id: 'switch_straddle_pike',
        ...buildDanceSequence('a204b', {
          stepX: 1.72, activeTwistDeg: 90, landMode: 'twoFoot',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'kick', tw: 0, switchArrow: true },
            { kind: 'turnOpen', tw: 45, y: 1.34, arrow: true, label: '¼', labelAtX: 0 },
            { kind: 'apex', pose: 'straddle', tw: 90, y: 1.56 },
          ],
        }),
      },
    ],
  });

  // 1.205: Switch split leap (5f exact CoP: lunge -> kick -> mid-air scissor switch -> 180° split apex -> oneFoot landing!)
  mk('cop-wag-FX-1.205', buildDanceSequence('a205', {
    stepX: 1.58, landMode: 'oneFoot',
    frames: [
      { kind: 'lunge', tw: 0 },
      { kind: 'kick', tw: 0, switchArrow: true },
      { kind: 'switchKick', tw: 0, y: 1.34 },
      { kind: 'apex', pose: 'split', tw: 0, y: 1.56 },
    ],
  }));

  // 1.211: Cat leap 1/1 (5f matching CoP — OPEN-KNEE CAT LEAP ON EVERY AERIAL FRAME!)
  mk('cop-wag-FX-1.211', buildDanceSequence('a211', {
    stepX: 1.48, activeTwistDeg: -360, landMode: 'catEnd',
    frames: [
      { kind: 'lunge', tw: 0 },
      { kind: 'apex', pose: 'catPrep', tw: -90, y: 1.38, arrow: true, label: '1/1', labelAtX: 0 },
      { kind: 'apex', pose: 'cat', tw: -180, y: 1.56 },
      { kind: 'apex', pose: 'cat', tw: -270, y: 1.42 },
    ],
  }));

  // 1.212: Hop 1/1 with free leg horizontal (5f, near-profile angles so straight horizontal leg NEVER foreshortens or looks bent!)
  mk('cop-wag-FX-1.212', buildDanceSequence('a212', {
    stepX: 1.76, activeTwistDeg: -360, landMode: 'horizEnd',
    frames: [
      { kind: 'lunge', tw: 0 },
      { kind: 'apex', pose: 'horizLeg', tw: -32, y: 1.44, arrow: true, arrowY: 1.62, label: '1/1', labelAtX: 0 },
      { kind: 'apex', pose: 'horizLeg', tw: -180, y: 1.56 },
      { kind: 'apex', pose: 'horizLeg', tw: -328, y: 1.44 },
    ],
  }));

  // 1.301: Split leap 1/1 (First 1/2 twist -> LEFT split -> second 1/2 twist -> RIGHT landing, matching CoP 1.301!)
  mk('cop-wag-FX-1.301', buildDanceSequence('a301', {
    stepX: 1.52, activeTwistDeg: -360, landMode: 'oneFoot',
    frames: [
      { kind: 'lunge', tw: 0 },
      { kind: 'kick', tw: -45, arrow: true, label: '1/1', labelAtX: 0 },
      { kind: 'apex', pose: 'split', tw: -180, y: 1.56 },
      { kind: 'turnOpen', tw: -270, y: 1.44, arrow: true },
      { kind: 'turn', tw: -315, y: 1.28 },
    ],
  }));

  // 1.302: Tour jeté + 1/2 (stand & Produnova split sit — 6f with F5 upright Front turn!) + Csillag 3/4 straddle (5f!)
  mk('cop-wag-FX-1.302', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'tour_jete_half_stand',
        ...buildDanceSequence('a302a', {
          stepX: 1.48, activeTwistDeg: -360, landMode: 'twoFoot',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'kick', tw: 0, arrow: true, label: '½', labelAtX: 0 },
            { kind: 'turnOpen', tw: -90, y: 1.44 },
            { kind: 'apex', pose: 'split', tw: -180, y: 1.56 },
            { kind: 'turnOpen', tw: -270, y: 1.16 },
          ],
        }),
      },
      {
        id: 'produnova_split_sit',
        ...buildDanceSequence('a302b', {
          stepX: 1.52, activeTwistDeg: -360, landMode: 'splitSit',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'kick', tw: 0, arrow: true, label: '½', labelAtX: 0 },
            { kind: 'turnOpen', tw: -90, y: 1.44 },
            { kind: 'apex', pose: 'split', tw: -180, y: 1.56 },
            { kind: 'turnOpen', tw: -270, y: 1.24 },
          ],
        }),
      },
      {
        id: 'csillag_270_straddle',
        ...buildDanceSequence('a302c', {
          stepX: 1.66, activeTwistDeg: -270, landMode: 'twoFoot',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'kick', tw: 0, arrow: true, label: '¾', labelAtX: 0 },
            { kind: 'turnOpen', tw: -135, y: 1.46, arrow: true, label: '' },
            // -270° = +90° FRONT-facing straight-leg straddle pike -> orthogonal front landing (-270°)!
            { kind: 'apex', pose: 'straddle', tw: -270, y: 1.56 },
          ],
        }),
      },
    ],
  });

  // 1.304: Switch leap 1/2 (wide spacing, switch arrow!) + Johnson 1/2 (REAL 180° back-view side split -> 180° turn -> Front landing!)
  mk('cop-wag-FX-1.304', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'switch_leap_half',
        ...buildDanceSequence('a304a', {
          stepX: 1.64, activeTwistDeg: -180, landMode: 'oneFoot',
          frames: [
            { kind: 'kick', tw: 0 },
            { kind: 'switchKick', tw: -90, y: 1.36, switchArrow: true, arrow: true, label: '½', labelAtX: 0 },
            { kind: 'apex', pose: 'split', tw: -180, y: 1.56 },
          ],
        }),
      },
      {
        id: 'johnson_half',
        ...buildDanceSequence('a304b', {
          stepX: 1.64, activeTwistDeg: -270, landMode: 'twoFoot',
          frames: [
            { kind: 'kick', tw: 0 },
            { kind: 'switchKick', tw: -90, y: 1.34, switchArrow: true },
            { kind: 'apex', pose: 'sideSplit', tw: -90, y: 1.56 },
            { kind: 'turnOpen', tw: -180, y: 1.36, arrow: true, label: '½', labelAtX: 0 },
          ],
        }),
      },
    ],
  });

  // 1.305: Switch ring leap (4f clean CoP: lunge -> switchKick w/ switch arrow -> deep arch ring -> oneFoot landing!)
  mk('cop-wag-FX-1.305', buildDanceSequence('a305', {
    stepX: 1.62, landMode: 'oneFoot',
    frames: [
      { kind: 'lunge', tw: 0 },
      { kind: 'switchKick', tw: 0, y: 1.24, switchArrow: true },
      { kind: 'apex', pose: 'ring', tw: 0, y: 1.56 },
    ],
  }));

  // 1.311: Cat leap 2/1 (6f matching CoP — HIGH BENT CAT KNEES ON EVERY AERIAL FRAME, alternating Back->Front->Back->Front!)
  mk('cop-wag-FX-1.311', buildDanceSequence('a311', {
    stepX: 1.44, activeTwistDeg: -720, landMode: 'catEnd',
    frames: [
      { kind: 'lunge', tw: 0 },
      { kind: 'apex', pose: 'cat', tw: -144, y: 1.42, arrow: true, label: '2/1', labelAtX: 0 },
      { kind: 'apex', pose: 'cat', tw: -288, y: 1.54 },
      { kind: 'apex', pose: 'cat', tw: -432, y: 1.54 },
      { kind: 'apex', pose: 'cat', tw: -576, y: 1.40, arrow: true },
    ],
  }));

  // 1.402: Tour jeté + additional 1/1 turn (7f total 540° landing LEFT — exact CoP 1.402!)
  mk('cop-wag-FX-1.402', buildDanceSequence('a402', {
    stepX: 1.46, activeTwistDeg: -540, landMode: 'twoFoot',
    frames: [
      { kind: 'lunge', tw: 0 },
      { kind: 'kick', tw: 0, arrow: true },
      { kind: 'turnOpen', tw: -90, y: 1.46 },
      { kind: 'apex', pose: 'split', tw: -180, y: 1.56 },
      { kind: 'turn', tw: -270, y: 1.44 },
      { kind: 'turn', tw: -420, y: 1.34, arrow: true, label: '1/1', labelAtX: 0 },
    ],
  }));

  // 1.404: Switch leap 1/1 (POST-PEAK TURN!) + Bulimar (Johnson + 1/1: REAL 180° back-view side split + 360° -> Back landing!)
  mk('cop-wag-FX-1.404', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'switch_leap_full',
        ...buildDanceSequence('a404a', {
          stepX: 1.54, activeTwistDeg: -360, landMode: 'twoFoot',
          frames: [
            { kind: 'kick', tw: 0 },
            { kind: 'switchKick', tw: 0, y: 1.24, switchArrow: true },
            { kind: 'apex', pose: 'split', tw: 0, y: 1.56 },
            { kind: 'turn', tw: -120, y: 1.44, arrow: true, label: '1/1', labelAtX: 0 },
            { kind: 'turn', tw: -240, y: 1.32 },
          ],
        }),
      },
      {
        id: 'bulimar_johnson_full',
        ...buildDanceSequence('a404b', {
          stepX: 1.56, activeTwistDeg: -450, landMode: 'twoFoot',
          frames: [
            { kind: 'kick', tw: 0 },
            { kind: 'apex', pose: 'sideSplit', tw: -90, y: 1.56, switchArrow: true },
            { kind: 'turn', tw: -180, y: 1.46, arrow: true, label: '1/1', labelAtX: 0 },
            { kind: 'turn', tw: -270, y: 1.42 },
            { kind: 'turn', tw: -360, y: 1.30 },
          ],
        }),
      },
    ],
  });

  // 1.405: Switch ring leap 1/2 (POST-PEAK TURN: switch -> RIGHT ring -> Back -90 turn w/ 1/2 -> LEFT twoFoot!)
  mk('cop-wag-FX-1.405', buildDanceSequence('a405', {
    stepX: 1.56, activeTwistDeg: -180, landMode: 'twoFoot',
    frames: [
      { kind: 'lunge', tw: 0 },
      { kind: 'switchKick', tw: 0, y: 1.24, switchArrow: true },
      { kind: 'apex', pose: 'ring', tw: 0, y: 1.56 },
      { kind: 'turnOpen', tw: -90, y: 1.40, arrow: true, label: '½', labelAtX: 0 },
    ],
  }));

  // 1.409: Ferrari (tour jeté ring + 1/2 = 360° landing RIGHT!) + Ting (split ring + 1/2 POST-PEAK landing LEFT!)
  mk('cop-wag-FX-1.409', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'ferrari_tour_jete_ring_half',
        ...buildDanceSequence('a409a', {
          stepX: 1.48, activeTwistDeg: -360, landMode: 'twoFoot',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'kick', tw: 0, arrow: true, label: '1/1', labelAtX: 0 },
            { kind: 'turnOpen', tw: -90, y: 1.46 },
            { kind: 'apex', pose: 'ring', tw: -180, y: 1.56 },
            { kind: 'turnOpen', tw: -270, y: 1.36 },
          ],
        }),
      },
      {
        id: 'ting_split_ring_leap_half',
        ...buildDanceSequence('a409b', {
          stepX: 1.54, activeTwistDeg: -180, landMode: 'twoFoot',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'kick', tw: 0 },
            { kind: 'apex', pose: 'ring', tw: 0, y: 1.56 },
            { kind: 'turnOpen', tw: -90, y: 1.40, arrow: true, label: '½', labelAtX: 0 },
          ],
        }),
      },
    ],
  });

  // 1.509: Split ring leap 1/1 (POST-PEAK TURN: RIGHT ring -> Back -90 -> Front -240 -> RIGHT twoFoot!)
  mk('cop-wag-FX-1.509', buildDanceSequence('a509', {
    stepX: 1.52, activeTwistDeg: -360, landMode: 'twoFoot',
    frames: [
      { kind: 'lunge', tw: 0 },
      { kind: 'kick', tw: 0 },
      { kind: 'apex', pose: 'ring', tw: 0, y: 1.56 },
      { kind: 'turn', tw: -110, y: 1.46, arrow: true, label: '1/1', labelAtX: 0 },
      { kind: 'turn', tw: -250, y: 1.32 },
    ],
  }));

  return out;
}

function buildFamilyB() {
  const out = {};
  const mk = (id, cfg) => { out[id] = fxSpec(id, { extends: 'fx_leap_v3', ...cfg }); };

  // 1.106: Pike jump (3f wide spacing, deep 48° forward fold with legs clearly above horizontal!)
  mk('cop-wag-FX-1.106', buildDanceSequence('b106', {
    stepX: 1.84, landMode: 'twoFoot',
    frames: [
      { kind: 'twoFoot', tw: 0 },
      { kind: 'apex', pose: 'pike', tw: 0, y: 1.54 },
    ],
  }));

  // 1.107: Straddle pike jump / Side split jump (2 rows × 3f, wide front-view straddle & symmetric upright side split!)
  mk('cop-wag-FX-1.107', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'straddle_pike_jump',
        ...buildDanceSequence('b107a', {
          stepX: 1.66, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: 90 },
            { kind: 'apex', pose: 'straddle', tw: 90, y: 1.54 },
          ],
        }),
      },
      {
        id: 'side_split_jump',
        ...buildDanceSequence('b107b', {
          stepX: 1.66, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: 90 },
            { kind: 'apex', pose: 'sideSplit', tw: 90, y: 1.54 },
          ],
        }),
      },
    ],
  });

  // 1.108: Straddle jump (0° / 1/2) & Hop 1/1 to straddle -> front lying support (3 ROWS matching CoP!)
  mk('cop-wag-FX-1.108', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'straddle_front_lying',
        ...buildDanceSequence('b108a', {
          stepX: 1.68, landMode: 'frontLying',
          frames: [
            { kind: 'twoFoot', tw: 0 },
            { kind: 'apex', pose: 'straddleSide', tw: 0, y: 1.56 },
          ],
        }),
      },
      {
        id: 'straddle_180_front_lying',
        ...buildDanceSequence('b108b', {
          stepX: 1.64, activeTwistDeg: -180, landMode: 'frontLying',
          frames: [
            { kind: 'twoFoot', tw: 0 },
            { kind: 'turnOpen', tw: -90, y: 1.38, arrow: true, label: '½', labelAtX: -0.60 },
            // Consistent LEFT-facing straight-leg straddle BEFORE LEFT-facing plank catch!
            { kind: 'apex', pose: 'straddleSide', tw: -180, y: 1.56 },
          ],
        }),
      },
      {
        id: 'hop_360_straddle_front_lying',
        ...buildDanceSequence('b108c', {
          stepX: 1.56, activeTwistDeg: -360, landMode: 'frontLying',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'turnOpen', tw: -120, y: 1.34, arrow: true, label: '1/1', labelAtX: -0.80 },
            { kind: 'turnOpen', tw: -240, y: 1.46 },
            { kind: 'apex', pose: 'straddleSide', tw: -360, y: 1.56 },
          ],
        }),
      },
    ],
  });

  // 1.109: Split / Stag / Stag 1/2 / Sissone (4 rows, clean facing on R3 & generous rowGapPx!)
  mk('cop-wag-FX-1.109', {
    layout: { rowGapPx: 18, paddingPx: 12 },
    rows: [
      {
        id: 'split_jump',
        ...buildDanceSequence('b109a', {
          stepX: 1.54, landMode: 'twoFoot',
          frames: [{ kind: 'twoFoot', tw: 0 }, { kind: 'apex', pose: 'split', tw: 0, y: 1.54 }],
        }),
      },
      {
        id: 'stag_jump',
        ...buildDanceSequence('b109b', {
          stepX: 1.54, landMode: 'twoFoot',
          frames: [{ kind: 'twoFoot', tw: 0 }, { kind: 'apex', pose: 'stag', tw: 0, y: 1.54 }],
        }),
      },
      {
        id: 'stag_jump_180',
        ...buildDanceSequence('b109c', {
          stepX: 1.56, activeTwistDeg: -180, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: 0 },
            { kind: 'turnOpen', tw: -90, y: 1.38, arrow: true, label: '½', labelAtX: -0.40 },
            { kind: 'apex', pose: 'stag', tw: -180, y: 1.54 },
          ],
        }),
      },
      {
        id: 'sissone',
        ...buildDanceSequence('b109d', {
          stepX: 1.54, landMode: 'oneFoot',
          frames: [{ kind: 'twoFoot', tw: 0 }, { kind: 'apex', pose: 'sissone', tw: 0, y: 1.54 }],
        }),
      },
    ],
  });

  // 1.110: Stretched jump 1/1 (4f matching CoP, ARMS STRETCHED STRAIGHT OVERHEAD!)
  mk('cop-wag-FX-1.110', buildDanceSequence('b110', {
    stepX: 1.42, activeTwistDeg: -360, landMode: 'twoFoot',
    frames: [
      { kind: 'twoFoot', tw: 0 },
      { kind: 'apex', pose: 'stretched', tw: -120, y: 1.46, arrow: true, label: '1/1', labelAtX: 0 },
      { kind: 'apex', pose: 'stretched', tw: -250, y: 1.48 },
    ],
  }));

  // 1.114: Wolf hop/jump (1 ROW × 3f matching CoP, crisp 3/4 wolf!)
  mk('cop-wag-FX-1.114', buildDanceSequence('b114', {
    stepX: 1.52, landMode: 'twoFoot',
    frames: [
      { kind: 'twoFoot', tw: 26 },
      { kind: 'apex', pose: 'wolf', tw: 26, y: 1.54 },
    ],
  }));

  // 1.206: Sheep jump (3f, true deep C-ring back arch!)
  mk('cop-wag-FX-1.206', buildDanceSequence('b206', {
    stepX: 1.52, landMode: 'twoFoot',
    frames: [
      { kind: 'twoFoot', tw: 0 },
      { kind: 'apex', pose: 'sheep', tw: 0, y: 1.54 },
    ],
  }));

  // 1.207: Straddle 1/2, Side Split 1/2, Split jump 1/2 (3 ROWS matching CoP!)
  mk('cop-wag-FX-1.207', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'straddle_180',
        ...buildDanceSequence('b207a', {
          stepX: 1.62, activeTwistDeg: 180, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: -90 },
            { kind: 'turnOpen', tw: 0, y: 1.42, arrow: true, label: '½', labelAtX: 0 },
            { kind: 'apex', pose: 'straddle', tw: 90, y: 1.56 },
          ],
        }),
      },
      {
        id: 'side_split_180',
        ...buildDanceSequence('b207b', {
          stepX: 1.62, activeTwistDeg: 180, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: -90 },
            { kind: 'turnOpen', tw: 0, y: 1.42, arrow: true, label: '½', labelAtX: 0 },
            { kind: 'apex', pose: 'sideSplit', tw: 90, y: 1.56 },
          ],
        }),
      },
      {
        id: 'split_jump_180',
        ...buildDanceSequence('b207c', {
          stepX: 1.56, activeTwistDeg: -180, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: 0 },
            { kind: 'apex', pose: 'split', tw: 0, y: 1.56 },
            { kind: 'turnOpen', tw: -90, y: 1.40, arrow: true, label: '½', labelAtX: 0 },
          ],
        }),
      },
    ],
  });

  // 1.208: Straddle 1/1 to front lying support + Hop 1½ (540°) horizontal to front lying support (2 ROWS matching CoP!)
  mk('cop-wag-FX-1.208', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'straddle_360_front_lying',
        ...buildDanceSequence('b208a', {
          stepX: 1.52, activeTwistDeg: -360, landMode: 'frontLying',
          frames: [
            { kind: 'twoFoot', tw: 0 },
            { kind: 'turnOpen', tw: -90, y: 1.38, arrow: true, label: '1/1', labelAtX: -0.75 },
            { kind: 'apex', pose: 'straddleSide', tw: -180, y: 1.56 },
            { kind: 'apex', pose: 'horizTwist', tw: -270, y: 1.24 },
          ],
        }),
      },
      {
        id: 'hop_540_horiz_front_lying',
        ...buildDanceSequence('b208b', {
          stepX: 1.58, activeTwistDeg: -540, landMode: 'frontLying',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'kick', tw: 0, arrow: true, label: '1½', labelAtX: -0.50 },
            { kind: 'apex', pose: 'horizTwistLeft', tw: -150, y: 1.52, arrow: true, arrowY: 1.56 },
            { kind: 'apex', pose: 'horizTwistLeft', tw: -300, y: 1.48 },
            { kind: 'apex', pose: 'horizTwistLeft', tw: -450, y: 1.24, arrow: true, arrowY: 1.30 },
          ],
        }),
      },
    ],
  });

  // 1.209: Sissone ring / Stag ring / Split ring / Split ring 1/2 (3f exact CoP Row 4 landing LEFT!)
  mk('cop-wag-FX-1.209', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'sissone_ring',
        ...buildDanceSequence('b209a', {
          stepX: 1.72, landMode: 'oneFoot',
          frames: [{ kind: 'twoFoot', tw: 0 }, { kind: 'apex', pose: 'sissoneRing', tw: 0, y: 1.56 }],
        }),
      },
      {
        id: 'stag_ring',
        ...buildDanceSequence('b209b', {
          stepX: 1.72, landMode: 'twoFoot',
          frames: [{ kind: 'twoFoot', tw: 0 }, { kind: 'apex', pose: 'stagRing', tw: 0, y: 1.56 }],
        }),
      },
      {
        id: 'split_jump_ring',
        ...buildDanceSequence('b209c', {
          stepX: 1.84, landMode: 'twoFoot',
          frames: [{ kind: 'twoFoot', tw: 0 }, { kind: 'apex', pose: 'ring', tw: 0, y: 1.56 }],
        }),
      },
      {
        id: 'split_jump_ring_180',
        ...buildDanceSequence('b209d', {
          stepX: 1.84, activeTwistDeg: -180, landMode: 'twoFootUp',
          frames: [
            { kind: 'twoFoot', tw: 0 },
            { kind: 'apex', pose: 'ring', tw: -120, y: 1.56, arrow: true, arrowY: 1.05, label: '½', labelAtX: 0 },
          ],
        }),
      },
    ],
  });

  // 1.213: Tuck jump 1/1 (4f matching CoP, tight high tuck!)
  mk('cop-wag-FX-1.213', buildDanceSequence('b213', {
    stepX: 1.42, activeTwistDeg: -360, landMode: 'twoFoot',
    frames: [
      { kind: 'twoFoot', tw: 0 },
      { kind: 'apex', pose: 'tuck', tw: -120, y: 1.46, arrow: true, label: '1/1', labelAtX: 0 },
      { kind: 'apex', pose: 'tuck', tw: -240, y: 1.48 },
    ],
  }));

  // 1.214: Wolf jump 1/1 stand / front lying (3/4 wolf, zero extra vertical F4 before plank!)
  mk('cop-wag-FX-1.214', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'wolf_360_stand',
        ...buildDanceSequence('b214a', {
          stepX: 1.54, activeTwistDeg: -360, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: 26 },
            { kind: 'apex', pose: 'wolf', tw: -100, y: 1.48, arrow: true, label: '1/1', labelAtX: 0 },
            { kind: 'apex', pose: 'wolf', tw: -220, y: 1.52 },
          ],
        }),
      },
      {
        id: 'wolf_360_front_lying',
        ...buildDanceSequence('b214b', {
          stepX: 1.54, activeTwistDeg: -360, landMode: 'frontLying',
          frames: [
            { kind: 'twoFoot', tw: 26 },
            { kind: 'apex', pose: 'wolf', tw: -110, y: 1.48, arrow: true, label: '1/1', labelAtX: -0.75 },
            { kind: 'apex', pose: 'wolf', tw: -230, y: 1.52, endTw: -360 },
          ],
        }),
      },
    ],
  });

  // 1.306: Pike jump 1/1 stand (4f) / front lying (5f, zero extra vertical F4 before plank!)
  mk('cop-wag-FX-1.306', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'pike_360_stand',
        ...buildDanceSequence('b306a', {
          stepX: 1.48, activeTwistDeg: -360, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: 0 },
            { kind: 'apex', pose: 'pike', tw: -120, y: 1.48, arrow: true, label: '1/1', labelAtX: 0 },
            { kind: 'apex', pose: 'pike', tw: -240, y: 1.52 },
          ],
        }),
      },
      {
        id: 'pike_360_front_lying',
        ...buildDanceSequence('b306b', {
          stepX: 1.54, activeTwistDeg: -360, landMode: 'frontLying',
          frames: [
            { kind: 'twoFoot', tw: 0 },
            { kind: 'apex', pose: 'pike', tw: -120, y: 1.48, arrow: true, label: '1/1', labelAtX: -0.75 },
            { kind: 'apex', pose: 'pike', tw: -240, y: 1.52 },
          ],
        }),
      },
    ],
  });

  // 1.307: Straddle 1/1, Popa (Side Split 1/1), Split jump 1/1 (3 ROWS matching CoP!)
  mk('cop-wag-FX-1.307', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'straddle_360',
        ...buildDanceSequence('b307a', {
          stepX: 1.56, activeTwistDeg: 360, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: -90 },
            { kind: 'turnOpen', tw: 0, y: 1.42, arrow: true, label: '1/1', labelAtX: 0 },
            { kind: 'apex', pose: 'straddle', tw: 90, y: 1.56 },
            { kind: 'turnOpen', tw: 180, y: 1.38 },
          ],
        }),
      },
      {
        id: 'popa_side_split_360',
        ...buildDanceSequence('b307b', {
          stepX: 1.56, activeTwistDeg: 360, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: -90 },
            { kind: 'turnOpen', tw: 0, y: 1.42, arrow: true, label: '1/1', labelAtX: 0 },
            { kind: 'apex', pose: 'sideSplit', tw: 90, y: 1.56 },
            { kind: 'turnOpen', tw: 180, y: 1.38 },
          ],
        }),
      },
      {
        id: 'split_jump_360',
        ...buildDanceSequence('b307c', {
          stepX: 1.54, activeTwistDeg: -360, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: 0 },
            { kind: 'turnOpen', tw: -120, y: 1.40, arrow: true, label: '1/1', labelAtX: 0 },
            { kind: 'turnOpen', tw: -240, y: 1.44 },
            { kind: 'apex', pose: 'split', tw: -360, y: 1.56 },
          ],
        }),
      },
    ],
  });

  // 1.309: Split leap to ring (4f) & Split jump to ring 1/1 (5f) — 2 ROWS matching CoP!
  mk('cop-wag-FX-1.309', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'split_leap_ring',
        ...buildDanceSequence('b309a', {
          stepX: 1.56, landMode: 'oneFoot',
          frames: [
            { kind: 'lunge', tw: 0 },
            { kind: 'kick', tw: 0 },
            { kind: 'apex', pose: 'ring', tw: 0, y: 1.56 },
          ],
        }),
      },
      {
        id: 'ring_360',
        ...buildDanceSequence('b309b', {
          stepX: 1.52, activeTwistDeg: -360, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: 0 },
            { kind: 'apex', pose: 'ring', tw: 0, y: 1.56 },
            { kind: 'turn', tw: -110, y: 1.44, arrow: true, label: '½ / 1/1', labelAtX: 0 },
            { kind: 'turn', tw: -250, y: 1.34 },
          ],
        }),
      },
    ],
  });

  // 1.310: Stretched jump 2/1 (6f strict monotonic Back->Front->Back->Front, wrapped arms, dual arrows!)
  mk('cop-wag-FX-1.310', buildDanceSequence('b310', {
    stepX: 1.34, activeTwistDeg: -720, landMode: 'twoFoot',
    frames: [
      { kind: 'twoFoot', tw: 0 },
      { kind: 'apex', pose: 'stretchedWrap', tw: -144, y: 1.44, arrow: true, label: '2/1', labelAtX: 0 },
      { kind: 'apex', pose: 'stretchedWrap', tw: -288, y: 1.54 },
      { kind: 'apex', pose: 'stretchedWrap', tw: -432, y: 1.54 },
      { kind: 'apex', pose: 'stretchedWrap', tw: -576, y: 1.42, arrow: true },
    ],
  }));

  // 1.313: Tuck jump 2/1 stand (6f) & front lying (7f) — TIGHT TUCK ON EVERY AERIAL FRAME, zero straight oscillation!
  mk('cop-wag-FX-1.313', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'tuck_720_stand',
        ...buildDanceSequence('b313a', {
          stepX: 1.38, activeTwistDeg: -720, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: 0 },
            { kind: 'apex', pose: 'tuck', tw: -144, y: 1.44, arrow: true, label: '2/1', labelAtX: 0 },
            { kind: 'apex', pose: 'tuck', tw: -288, y: 1.54 },
            { kind: 'apex', pose: 'tuck', tw: -432, y: 1.54 },
            { kind: 'apex', pose: 'tuck', tw: -576, y: 1.42, arrow: true },
          ],
        }),
      },
      {
        id: 'tuck_720_front_lying',
        ...buildDanceSequence('b313b', {
          stepX: 1.42, activeTwistDeg: -720, landMode: 'frontLying',
          frames: [
            { kind: 'twoFoot', tw: 0 },
            { kind: 'apex', pose: 'tuck', tw: -144, y: 1.44, arrow: true, label: '2/1', labelAtX: -0.95 },
            { kind: 'apex', pose: 'tuck', tw: -288, y: 1.54 },
            { kind: 'apex', pose: 'tuck', tw: -432, y: 1.54 },
            { kind: 'apex', pose: 'tuck', tw: -576, y: 1.42, arrow: true },
          ],
        }),
      },
    ],
  });

  // 1.407: Straddle 1½, Side Split 1½, Split jump 1½ (3 ROWS matching CoP, crisp 1½ label & dual arrows!)
  mk('cop-wag-FX-1.407', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'straddle_540',
        ...buildDanceSequence('b407a', {
          stepX: 1.48, activeTwistDeg: 540, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: -90 },
            { kind: 'turnOpen', tw: 0, y: 1.42, arrow: true, label: '1½', labelAtX: 0 },
            { kind: 'apex', pose: 'straddle', tw: 90, y: 1.56 },
            { kind: 'turnOpen', tw: 210, y: 1.44 },
            { kind: 'turnOpen', tw: 330, y: 1.34, arrow: true },
          ],
        }),
      },
      {
        id: 'side_split_540',
        ...buildDanceSequence('b407b', {
          stepX: 1.48, activeTwistDeg: 540, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: -90 },
            { kind: 'turnOpen', tw: 0, y: 1.42, arrow: true, label: '1½', labelAtX: 0 },
            { kind: 'apex', pose: 'sideSplit', tw: 90, y: 1.56 },
            { kind: 'turnOpen', tw: 210, y: 1.44 },
            { kind: 'turnOpen', tw: 330, y: 1.34, arrow: true },
          ],
        }),
      },
      {
        id: 'split_jump_540',
        ...buildDanceSequence('b407c', {
          stepX: 1.66, activeTwistDeg: -540, landMode: 'twoFoot',
          frames: [
            { kind: 'twoFoot', tw: 0 },
            { kind: 'turn', tw: -120, y: 1.42, arrow: true, label: '1½', labelAtX: 0 },
            { kind: 'turn', tw: -240, y: 1.48 },
            { kind: 'apex', pose: 'split', tw: -360, y: 1.56 },
            { kind: 'turn', tw: -450, y: 1.38, arrow: true },
          ],
        }),
      },
    ],
  });

  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY C — Floor Pirouette Turns (16 WAG G2 skills, extending fx_turn_v3)
// ─────────────────────────────────────────────────────────────────────────────
function buildFxTurnRow(pfx, {
  turnDeg = 360,
  style = 'passe', // 'passe' | 'heelHoriz' | 'splitUp' | 'backAttitude' | 'berarHold' | 'scaleFwd' | 'wolf' | 'horizToWolf'
  extraExitDrop = false,
}) {
  const turnsLabel = labelForTurn(turnDeg);

  // Special 7-frame CoP-exact horizontal arabesque forward scale turn (2.205: prep -> R -> front -> L -> back -> R -> exit!)
  if (style === 'scaleFwd') {
    const xs = [-5.04, -3.36, -1.68, 0.0, 1.68, 3.36, 5.04];
    const scaleTwists = [-16, -90, -180, -270, -344];
    const segs = [
      phase(`${pfx}_prep`, {
        role: 'entry', emphasis: 'entry', pos: [xs[0], 0.80, 0], pitch: 8, twist: 0, activeTwistDeg: -360,
        arch: 4, lSh: [76, 34, 0], rSh: [-46, 28, 0], lElb: 26, rElb: 16,
        lHip: [28, 0, 0], rHip: [-30, 0, 0], lKnee: 28, rKnee: 8, allowBentArms: true, allowBentLegs: true,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[0], 0, 0] },
      }),
      ...scaleTwists.map((tw, i) => {
        const isFrontBack = i === 1 || i === 3;
        const fSign = facingSignX(tw) || 1;
        return phase(`${pfx}_c${i + 1}`, {
          role: 'core', emphasis: 'core', pos: [xs[i + 1], 0.88, 0],
          pitch: isFrontBack ? 0 : 62 * fSign, roll: 0,
          twist: tw, activeTwistDeg: -360, arch: isFrontBack ? 28 : 24, headTilt: 18,
          lSh: isFrontBack ? [146, 34, 0] : [148, 22, 0], rSh: isFrontBack ? [146, 34, 0] : [148, 22, 0], lElb: 6, rElb: 6,
          lHip: isFrontBack ? [0, 0, 0] : [62, 0, 0],
          rHip: isFrontBack ? [-118, 0, 0] : [-102, 0, 0],
          lKnee: 0, rKnee: 0,
          lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[i + 1], 0, 0] },
        });
      }),
      phase(`${pfx}_fin`, {
        role: 'exit', emphasis: 'exit', pos: [xs[6], 0.84, 0], pitch: 2, twist: -360, activeTwistDeg: -360,
        arch: 8, headTilt: 4, lSh: [176, 12, 0], rSh: [176, 12, 0], lElb: 6, rElb: 6,
        lHip: [0, 0, 0], rHip: [36, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[6], 0, 0] },
      }),
    ];
    return {
      rig: fxRig(xs[0] - 0.72, xs[6] + 0.72),
      camera: { yaw: 4, pitch: 0, scale: 62 },
      segments: segs,
      arrows: [
        { id: `${pfx}_tw`, type: 'twistArrow', phase: 0, center: [xs[0], 0.76, 0], turns: turnsLabel, dir: -1, radius: 0.34, strokeWidth: 2.1, labelOffset: [r2(-xs[0]), -1.10] },
      ],
    };
  }

  // Strict R/L alternating schedules (max step <= 150°, ZERO duplicate adjacent same-side facings!)
  const prepTw = 0;
  const finTw = -turnDeg;
  const coreTwists = turnDeg === 360
    ? [-25, -175, -325]
    : turnDeg === 720
      ? (style === 'wolf' ? [-145, -295, -445, -585] : [-150, -300, -450, -555, -700])
      : (style === 'wolf' ? [-145, -295, -445, -585, -735, -875, -965] : [-150, -300, -450, -560, -710, -850, -990]);

  const total = coreTwists.length + 2 + (extraExitDrop ? 1 : 0);
  const wideLeg = style === 'heelHoriz' || style === 'wolf' || style === 'horizToWolf';
  const medLeg = style === 'backAttitude' || style === 'berarHold';
  const stepX = wideLeg
    ? (total >= 9 ? 1.92 : (total >= 7 ? 1.96 : 1.98))
    : medLeg
      ? (total >= 7 ? 1.52 : 1.56)
      : extraExitDrop
        ? 1.44
        : (total >= 9 ? 1.04 : (total >= 7 ? 1.10 : 1.14));
  const startX = -((total - 1) * stepX) / 2;
  const xs = Array.from({ length: total }, (_, i) => r2(startX + i * stepX));

  const isWolfStart = style === 'wolf';
  const segs = [
    phase(`${pfx}_prep`, {
      role: 'entry',
      emphasis: 'entry',
      pos: [xs[0], isWolfStart ? 0.44 : 0.80, 0],
      pitch: 8,
      twist: prepTw,
      activeTwistDeg: -turnDeg,
      arch: 4,
      lSh: isWolfStart ? [42, 62, 0] : [76, 34, 0],
      rSh: isWolfStart ? [42, 62, 0] : [-46, 28, 0],
      lElb: isWolfStart ? 14 : 26,
      rElb: isWolfStart ? 14 : 16,
      lHip: isWolfStart ? [84, 0, 0] : [28, 0, 0],
      rHip: isWolfStart ? [92, 12, 0] : [-30, 0, 0],
      lKnee: isWolfStart ? 114 : 28,
      rKnee: isWolfStart ? 0 : 8,
      allowBentArms: !isWolfStart,
      allowBentLegs: true,
      lFootFlat: true,
      rFootFlat: false,
      anchor: { joint: 'lFoot', to: [xs[0], 0, 0] },
    }),
  ];

  const stylePose = (i, tw) => {
    const fSign = facingSignX(tw) || 1;
    const activeStyle = (style === 'horizToWolf' && i >= Math.ceil(coreTwists.length / 2)) ? 'wolf' : (style === 'horizToWolf' ? 'heelHoriz' : style);
    if (activeStyle === 'heelHoriz') {
      // Symmetrical ballet crown arms + crisp horizontal free leg!
      return {
        pos: [xs[i + 1], 0.88, 0], pitch: 0, arch: 2, headTilt: 4,
        lSh: [162, 14, 0], rSh: [162, 14, 0], lElb: 32, rElb: 32, allowBentArms: true,
        lHip: [0, 0, 0], rHip: [92, 0, 0], lKnee: 0, rKnee: 0,
      };
    }
    if (activeStyle === 'splitUp') {
      // Open ~28° gap from torso so raised 180° leg & gripping hands are 100% visible on EVERY profile/3-4 frame!
      return {
        pos: [xs[i + 1], 0.88, 0], pitch: 0, arch: 4, headTilt: 0,
        lSh: [148, 8, 0], rSh: [148, 8, 0], lElb: 14, rElb: 14, allowBentArms: true,
        lHip: [0, 0, 0], rHip: [152, 8, 0], lKnee: 0, rKnee: 0,
      };
    }
    if (activeStyle === 'backAttitude') {
      return {
        pos: [xs[i + 1], 0.88, 0], pitch: 4 * fSign, arch: 18, headTilt: 10,
        lSh: [158, 18, 0], rSh: [158, 18, 0], lElb: 14, rElb: 14,
        lHip: [0, 0, 0], rHip: [-84, 8, 0], lKnee: 0, rKnee: 92, allowBentLegs: true,
      };
    }
    if (activeStyle === 'berarHold') {
      return {
        pos: [xs[i + 1], 0.88, 0], pitch: 6 * fSign, arch: 28, headTilt: 14,
        lSh: [176, 8, 0], rSh: [176, 8, 0], lElb: 48, rElb: 48, allowBentArms: true,
        lHip: [0, 0, 0], rHip: [-104, 0, 0], lKnee: 0, rKnee: 76, allowBentLegs: true,
      };
    }
    if (activeStyle === 'wolf') {
      return {
        pos: [xs[i + 1], 0.44, 0], pitch: 4 * fSign, arch: 0, headTilt: 0,
        lSh: [42, 62, 0], rSh: [42, 62, 0], lElb: 14, rElb: 14,
        lHip: [84, 0, 0], rHip: [92, 12, 0], lKnee: 114, rKnee: 0, allowBentLegs: true,
      };
    }
    return {
      pos: [xs[i + 1], 0.88, 0], pitch: 0, arch: 4, headTilt: 0,
      lSh: [156, 18, 0], rSh: [156, 18, 0], lElb: 48, rElb: 48, allowBentArms: true,
      lHip: [0, 0, 0], rHip: [76, 8, 0], lKnee: 0, rKnee: 116, allowBentLegs: true,
    };
  };

  coreTwists.forEach((tw, i) => {
    segs.push(phase(`${pfx}_c${i + 1}`, {
      role: 'core',
      emphasis: 'core',
      twist: tw,
      activeTwistDeg: -turnDeg,
      lFootFlat: true,
      rFootFlat: false,
      anchor: { joint: 'lFoot', to: [xs[i + 1], 0, 0] },
      ...stylePose(i, tw),
    }));
  });

  if (extraExitDrop) {
    // 2.203 CoP F5 exit stepping down cleanly toward floor before stand!
    const dropIdx = coreTwists.length + 1;
    segs.push(phase(`${pfx}_drop`, {
      role: 'setup', emphasis: 'setup', pos: [xs[dropIdx], 0.88, 0], pitch: 0, twist: finTw, activeTwistDeg: -turnDeg,
      arch: 4, headTilt: 4, lSh: [162, 18, 0], rSh: [162, 18, 0], lElb: 12, rElb: 12,
      lHip: [0, 0, 0], rHip: [36, 0, 0], lKnee: 0, rKnee: 0,
      lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[dropIdx], 0, 0] },
    }));
  }

  const endWolf = style === 'wolf' || style === 'horizToWolf';
  segs.push(phase(`${pfx}_fin`, {
    role: 'exit',
    emphasis: 'exit',
    pos: [xs[total - 1], endWolf ? 0.56 : 0.84, 0],
    pitch: 2,
    twist: finTw,
    activeTwistDeg: -turnDeg,
    arch: 8,
    headTilt: 4,
    lSh: [156, 16, 0],
    rSh: [156, 16, 0],
    lElb: 6,
    rElb: 6,
    lHip: endWolf ? [62, 0, 0] : [-12, 0, 0],
    rHip: endWolf ? [62, 0, 0] : [16, 0, 0],
    lKnee: endWolf ? 64 : 0,
    rKnee: endWolf ? 64 : 8,
    allowBentLegs: true,
    lFootFlat: true,
    rFootFlat: true,
    anchor: { joint: 'feetMid', to: [xs[total - 1], 0, 0] },
  }));

  // Clean initiation turn arrow on F2 (index 1) + centered label cleanly at y = -0.34 below floor!
  // Raise wolf turn arrow to y = 1.08 (above head/shoulders!) so it is 100% clear of crouched torso!
  const arrows = [];
  const arrY = isWolfStart ? 1.08 : (style === 'heelHoriz' ? 1.18 : 1.06);
  if (style === 'horizToWolf') {
    // CoP 2.307: total 2/1 turn (standing horizontal -> wolf squat) with clean 2/1 label + continuation arrow
    arrows.push(
      { id: `${pfx}_tw1`, type: 'twistArrow', phase: 1, center: [xs[1], 1.18, 0], turns: '2/1', dir: -1, radius: 0.36, strokeWidth: 2.5, labelOffset: [r2(-xs[1]), -1.52] },
      { id: `${pfx}_tw2`, type: 'twistArrow', phase: 4, center: [xs[4], 1.08, 0], turns: '', dir: -1, radius: 0.36, strokeWidth: 2.5 },
    );
  } else {
    arrows.push({
      id: `${pfx}_tw1`, type: 'twistArrow', phase: 1, center: [xs[1], arrY, 0],
      turns: turnsLabel, dir: -1, radius: 0.38, strokeWidth: 2.6,
      labelOffset: [r2(-xs[1]), r2(-(arrY + 0.34))],
    });
    if (isWolfStart && turnDeg >= 720) {
      const lastCoreIdx = total - 2;
      arrows.push({
        id: `${pfx}_tw2`, type: 'twistArrow', phase: lastCoreIdx, center: [xs[lastCoreIdx], arrY, 0],
        turns: '', dir: -1, radius: 0.36, strokeWidth: 2.5,
      });
    }
  }

  return {
    rig: fxRig(xs[0] - 0.72, xs[total - 1] + 0.72),
    camera: { yaw: 4, pitch: 0, scale: wideLeg ? (total >= 9 ? 44 : (total >= 7 ? 50 : 66)) : (total >= 9 ? 58 : (total >= 7 ? 66 : 78)) },
    segments: segs,
    arrows,
  };
}

function buildIllusionTurnFx() {
  // 2.206: Illusion turn WITHOUT touching floor with hand! Consistent lFoot support across ALL 5 frames (zero leg-color flip!)
  const xs = [-2.70, -1.35, 0, 1.35, 2.70];
  return fxSpec('cop-wag-FX-2.206', {
    extends: 'fx_turn_v3',
    rig: fxRig(-3.35, 3.35),
    camera: { yaw: 5, pitch: 0, scale: 74 },
    segments: [
      phase('il_0', {
        role: 'entry', emphasis: 'entry', pos: [xs[0], 0.88, 0], pitch: 0, twist: 0, activeTwistDeg: 360,
        arch: 4, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 0, rElb: 0,
        lHip: [0, 0, 0], rHip: [118, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[0], 0, 0] },
      }),
      phase('il_1', {
        role: 'setup', emphasis: 'setup', pos: [xs[1], 0.86, 0], pitch: 102, twist: 14, activeTwistDeg: 360,
        arch: 4, headTilt: 10, lSh: [62, 22, 0], rSh: [62, 22, 0], lElb: 14, rElb: 14,
        lHip: [102, 0, 0], rHip: [-56, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[1], 0, 0] },
      }),
      phase('il_2', {
        role: 'core', emphasis: 'core', pos: [xs[2], 0.86, 0], pitch: 168, twist: 90, activeTwistDeg: 360,
        arch: 2, headTilt: 10, lSh: [104, 38, 0], rSh: [104, 38, 0], lElb: 16, rElb: 16,
        lHip: [168, 0, 0], rHip: [-10, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[2], 0, 0] },
      }),
      // Rising out of illusion at twist=210 (fSign=-1): pitch=-56 leans torso forward-left, lHip=+56 keeps support leg straight DOWN to floor!
      phase('il_3', {
        role: 'setup', emphasis: 'setup', pos: [xs[3], 0.86, 0], pitch: -56, twist: 210, activeTwistDeg: 360,
        arch: 12, headTilt: 8, lSh: [54, 48, 0], rSh: [54, 48, 0], lElb: 12, rElb: 12,
        lHip: [56, 0, 0], rHip: [-112, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[3], 0, 0] },
      }),
      phase('il_4', {
        role: 'exit', emphasis: 'exit', pos: [xs[4], 0.88, 0], pitch: 0, twist: 360, activeTwistDeg: 360,
        arch: 4, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 0, rElb: 0,
        lHip: [0, 0, 0], rHip: [32, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[4], 0, 0] },
      }),
    ],
    arrows: [
      { id: 'il_tw', type: 'twistArrow', phase: 2, center: [xs[2], 0.96, 0], turns: '1/1', dir: 1, radius: 0.30, strokeWidth: 2.1, labelOffset: [0, -1.30] },
      { id: 'il_arc', type: 'swingArc', pivot: [-0.68, 1.44, 0], radius: 0.82, startDeg: 142, endDeg: 42 },
    ],
  });
}

function buildFamilyC() {
  const out = {};
  const mk = (id, cfg) => { out[id] = fxSpec(id, { extends: 'fx_turn_v3', ...cfg }); };

  mk('cop-wag-FX-2.101', buildFxTurnRow('c101', { turnDeg: 360, style: 'passe' }));
  mk('cop-wag-FX-2.201', buildFxTurnRow('c201', { turnDeg: 720, style: 'passe' }));
  mk('cop-wag-FX-2.301', buildFxTurnRow('c301', { turnDeg: 1080, style: 'passe' }));
  mk('cop-wag-FX-2.202', buildFxTurnRow('c202', { turnDeg: 360, style: 'heelHoriz' }));
  mk('cop-wag-FX-2.402', buildFxTurnRow('c402', { turnDeg: 720, style: 'heelHoriz' }));
  mk('cop-wag-FX-2.203', buildFxTurnRow('c203', { turnDeg: 360, style: 'splitUp', extraExitDrop: true }));
  mk('cop-wag-FX-2.403', buildFxTurnRow('c403', { turnDeg: 720, style: 'splitUp' }));
  mk('cop-wag-FX-2.503', buildFxTurnRow('c503', { turnDeg: 1080, style: 'splitUp' }));
  mk('cop-wag-FX-2.204', buildFxTurnRow('c204', { turnDeg: 360, style: 'backAttitude' }));
  mk('cop-wag-FX-2.404', {
    layout: { rowGapPx: 14, paddingPx: 12 },
    rows: [
      { id: 'semenova_attitude_720', ...buildFxTurnRow('c404a', { turnDeg: 720, style: 'backAttitude' }) },
      { id: 'berar_hold_720', ...buildFxTurnRow('c404b', { turnDeg: 720, style: 'berarHold' }) },
    ],
  });
  mk('cop-wag-FX-2.205', buildFxTurnRow('c205', { turnDeg: 360, style: 'scaleFwd' }));
  out['cop-wag-FX-2.206'] = buildIllusionTurnFx();
  mk('cop-wag-FX-2.207', buildFxTurnRow('c207', { turnDeg: 360, style: 'wolf' }));
  mk('cop-wag-FX-2.307', buildFxTurnRow('c307', { turnDeg: 720, style: 'horizToWolf' }));
  mk('cop-wag-FX-2.407', buildFxTurnRow('c407', { turnDeg: 720, style: 'wolf' }));
  mk('cop-wag-FX-2.507', buildFxTurnRow('c507', { turnDeg: 1080, style: 'wolf' }));
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY D — Floor Tumbling Acro (8 skills, extending fx_acro_v3)
// ─────────────────────────────────────────────────────────────────────────────
function reboundStandOverhead(id, x, twist = 0, { pitchBase = 360, extra = {} } = {}) {
  return phase(id, {
    role: 'exit', emphasis: 'exit', pos: [r2(x), 0.88, 0], pitch: pitchBase, twist,
    arch: 4, headTilt: 4, lSh: [174, 8, 0], rSh: [174, 8, 0], lElb: 4, rElb: 4,
    lHip: [4, 0, 0], rHip: [4, 0, 0], lKnee: 6, rKnee: 6, legsTogether: true,
    lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [r2(x), 0, 0] },
    ...extra,
  });
}

function buildFxHandspringRow(pfx, { flyspring = false, jumpBack180 = false, sixFrameFly = false, entryArrow = false }) {
  if (jumpBack180) {
    // WAG 3.105 R3: Jump bwd facing LEFT (180) -> 1/2 twist onto hands (270, planted hands!) -> split HS facing RIGHT (360) -> arched flight -> stand facing RIGHT!
    const xs = [-3.65, -2.05, -0.25, 1.65, 3.45];
    return {
      rig: fxRig(-4.25, 4.15),
      camera: { yaw: 5, pitch: 0, scale: 62 },
      segments: [
        phase(`${pfx}_0`, {
          role: 'entry', emphasis: 'entry', pos: [xs[0], 0.86, 0], pitch: -10, twist: 180, activeTwistDeg: 180,
          arch: 6, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 4, rElb: 4,
          lHip: [12, 0, 0], rHip: [12, 0, 0], lKnee: 16, rKnee: 16, allowBentLegs: true, legsTogether: true,
          lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [xs[0], 0, 0] },
        }),
        phase(`${pfx}_1`, {
          role: 'setup', emphasis: 'setup', pos: [xs[1], 1.28, 0], pitch: 128, twist: 270, activeTwistDeg: 180,
          arch: 18, headTilt: 18, lSh: [170, 12, 0], rSh: [170, 12, 0], lElb: 0, rElb: 0,
          lHip: [-10, 0, 0], rHip: [-10, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
        }),
        floorHandstand(`${pfx}_2`, xs[2], 360, { pitch: 186, arch: 14, lHip: [-36, 0, 0], rHip: [36, 0, 0], legsTogether: false, extra: { activeTwistDeg: 180 } }),
        phase(`${pfx}_3`, {
          role: 'core', emphasis: 'core', pos: [xs[3], 1.24, 0], pitch: 296, twist: 360, activeTwistDeg: 180,
          arch: 24, headTilt: 14, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 0, rElb: 0,
          lHip: [-14, 0, 0], rHip: [-14, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
        }),
        phase(`${pfx}_4`, {
          role: 'exit', emphasis: 'exit', pos: [xs[4], 0.88, 0], pitch: 360, twist: 360, activeTwistDeg: 180,
          arch: 6, headTilt: 4, lSh: [172, 8, 0], rSh: [172, 8, 0], lElb: 4, rElb: 4,
          lHip: [0, 0, 0], rHip: [90, 0, 0], lKnee: 0, rKnee: 0,
          lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[4], 0, 0] },
        }),
      ],
      arrows: [
        { id: `${pfx}_tw`, type: 'twistArrow', phase: 1, center: [xs[1], 1.32, 0], turns: '½', dir: 1, radius: 0.30, strokeWidth: 2.3, labelOffset: [0, -1.66] },
      ],
    };
  }
  if (sixFrameFly) {
    // MAG II.1 Row 2: Exact 6f flyspring matching CoP (high clear entry arrow above F1-F2 gap!)
    const xs = [-4.25, -2.55, -0.90, 0.65, 2.35, 4.15];
    return {
      rig: fxRig(-4.85, 4.75),
      camera: { yaw: 5, pitch: 0, scale: 58 },
      segments: [
        phase(`${pfx}_0`, {
          role: 'entry', emphasis: 'entry', pos: [xs[0], 0.86, 0], pitch: 22, twist: 0,
          arch: 8, lSh: [158, 8, 0], rSh: [158, 8, 0], lElb: 4, rElb: 4,
          lHip: [10, 0, 0], rHip: [10, 0, 0], lKnee: 14, rKnee: 14, allowBentLegs: true, legsTogether: true,
          lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [xs[0], 0, 0] },
        }),
        phase(`${pfx}_1`, {
          role: 'setup', emphasis: 'setup', pos: [xs[1], 1.24, 0], pitch: 122, twist: 0,
          arch: 24, headTilt: 22, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 0, rElb: 0,
          lHip: [-16, 0, 0], rHip: [-16, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
        }),
        phase(`${pfx}_2a`, {
          role: 'setup', emphasis: 'setup', pos: [xs[2], 0.96, 0], pitch: 162, twist: 0,
          arch: 12, headTilt: 18, lSh: [172, 6, 0], rSh: [172, 6, 0], lElb: 0, rElb: 0,
          lHip: [-8, 0, 0], rHip: [-8, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
          handFlat: true, straightArms: 'up', pins: floorHandPins(r2(xs[2] + 0.14), 0, { pitch: 162 }),
        }),
        floorHandstand(`${pfx}_2b`, xs[3], 0, { pitch: 192, arch: 16, legsTogether: true }),
        phase(`${pfx}_3`, {
          role: 'core', emphasis: 'core', pos: [xs[4], 1.38, 0], pitch: 248, twist: 0,
          arch: 34, headTilt: 24, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 0, rElb: 0,
          lHip: [-18, 0, 0], rHip: [-18, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
        }),
        reboundStandOverhead(`${pfx}_4`, xs[5], 0, { pitchBase: 360 }),
      ],
      arrows: entryArrow ? [{ id: `${pfx}_in`, type: 'flightArc', fromPos: [xs[0] + 0.42, 1.72, 0], toPos: [xs[1] - 0.56, 1.82, 0], lift: 0.22, dashed: false, trimStart: 2, trimEnd: 2 }] : [],
    };
  }
  const xs = [-3.65, -1.95, -0.15, 1.65, 3.45];
  return {
    rig: fxRig(-4.25, 4.05),
    camera: { yaw: 5, pitch: 0, scale: 64 },
    segments: [
      flyspring
        ? phase(`${pfx}_0`, {
          role: 'entry', emphasis: 'entry', pos: [xs[0], 0.86, 0], pitch: 22, twist: 0,
          arch: 8, lSh: [158, 8, 0], rSh: [158, 8, 0], lElb: 4, rElb: 4,
          lHip: [10, 0, 0], rHip: [10, 0, 0], lKnee: 14, rKnee: 14, allowBentLegs: true, legsTogether: true,
          lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [xs[0], 0, 0] },
        })
        : phase(`${pfx}_0`, {
          role: 'entry', emphasis: 'entry', pos: [xs[0], 0.80, 0], pitch: 18, twist: 0,
          arch: 6, lSh: [166, 8, 0], rSh: [166, 8, 0], lElb: 4, rElb: 4,
          lHip: [36, 0, 0], rHip: [-36, 0, 0], lKnee: 32, rKnee: 6, allowBentLegs: true,
          lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[0], 0, 0] },
        }),
      flyspring
        ? phase(`${pfx}_1`, {
          role: 'setup', emphasis: 'setup', pos: [xs[1], 1.24, 0], pitch: 122, twist: 0,
          arch: 24, headTilt: 22, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 0, rElb: 0,
          lHip: [-16, 0, 0], rHip: [-16, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
        })
        : phase(`${pfx}_1`, {
          role: 'setup', emphasis: 'setup', pos: [xs[1], 0.94, 0], pitch: 152, twist: 0,
          arch: 8, headTilt: 18, lSh: [172, 6, 0], rSh: [172, 6, 0], lElb: 0, rElb: 0,
          lHip: [-54, 0, 0], rHip: [28, 0, 0], lKnee: 0, rKnee: 0,
          handFlat: true, straightArms: 'up', pins: floorHandPins(r2(xs[1] + 0.14), 0, { pitch: 152 }),
        }),
      floorHandstand(`${pfx}_2`, xs[2], 0, { pitch: 188, arch: 16, legsTogether: true }),
      phase(`${pfx}_3`, {
        role: 'core', emphasis: 'core', pos: [xs[3], 1.38, 0], pitch: 248, twist: 0,
        arch: 34, headTilt: 24, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 0, rElb: 0,
        lHip: [-18, 0, 0], rHip: [-18, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
      }),
      reboundStandOverhead(`${pfx}_4`, xs[4], 0, { pitchBase: 360 }),
    ],
    arrows: entryArrow ? [{ id: `${pfx}_in`, type: 'flightArc', fromPos: [xs[0] + 0.45, 1.48, 0], toPos: [xs[1] - 0.15, 1.56, 0], lift: 0.24, dashed: false, trimStart: 2, trimEnd: 2 }] : [],
  };
}

function buildFxFlicFlacRow(pfx, { oneArm = false, gainer = false, toFrontLying = false, sixFrame = false }) {
  if (toFrontLying) {
    // WAG 3.107 Row 4 (Tsavdaridou): wide spacing so F2 & F3 never crowd + elevated 72° plank catch well above floor!
    const xs = [-4.25, -2.55, -0.45, 1.65, 3.65];
    return {
      rig: fxRig(-4.85, 4.55),
      camera: { yaw: 5, pitch: 0, scale: 56 },
      segments: [
        phase(`${pfx}_0`, {
          role: 'entry', emphasis: 'entry', pos: [xs[0], 0.76, 0], pitch: -14, twist: 180,
          arch: -6, lSh: [88, 10, 0], rSh: [88, 10, 0], lElb: 8, rElb: 8,
          lHip: [44, 0, 0], rHip: [44, 0, 0], lKnee: 48, rKnee: 48, allowBentLegs: true, legsTogether: true,
          lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [xs[0], 0, 0] },
        }),
        phase(`${pfx}_1`, {
          role: 'setup', emphasis: 'setup', pos: [xs[1], 1.28, 0], pitch: 82, twist: 120,
          arch: 14, headTilt: 14, lSh: [164, 16, 0], rSh: [164, 16, 0], lElb: 0, rElb: 0,
          lHip: [0, 48, 0], rHip: [0, 26, 0], lKnee: 0, rKnee: 0,
        }),
        phase(`${pfx}_2`, {
          role: 'core', emphasis: 'core', pos: [xs[2], 1.56, 0], pitch: 180, twist: 90,
          arch: 4, headTilt: 12, lSh: [148, 24, 0], rSh: [148, 24, 0], lElb: 6, rElb: 6,
          lHip: [0, 74, 0], rHip: [0, 74, 0], lKnee: 0, rKnee: 0,
        }),
        // Airborne descending plank dive (head LEFT, hands reaching down-left, legs cleanly HIGH above floor — ZERO floor plunge!) -> flat prone F5!
        phase(`${pfx}_fl_catch`, {
          role: 'setup', emphasis: 'setup', pos: [xs[3], 0.86, 0], pitch: 294, twist: 150,
          arch: 4, headTilt: 16, lSh: [148, 10, 0], rSh: [148, 10, 0], lElb: 4, rElb: 4,
          lHip: [-4, 0, 0], rHip: [-4, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
        }),
        phase(`${pfx}_fl_prone`, {
          role: 'exit', emphasis: 'exit', pos: [xs[4], 0.14, 0], pitch: 272, twist: 180,
          arch: 10, headTilt: 24, lSh: [-16, 26, 0], rSh: [-16, 26, 0], lElb: 112, rElb: 112, allowBentArms: true,
          lHip: [-4, 0, 0], rHip: [-4, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true, handFlat: true,
          pins: {
            lHand: { pos: [r2(xs[4] - 0.32), 0, 0.13], flat: true, surfaceNormal: [0, 1, 0], pole: [r2(xs[4] - 0.04), 0.36, 0.24] },
            rHand: { pos: [r2(xs[4] - 0.32), 0, -0.13], flat: true, surfaceNormal: [0, 1, 0], pole: [r2(xs[4] - 0.04), 0.36, -0.24] },
          },
        }),
      ],
      arrows: [],
    };
  }
  if (gainer) {
    // WAG 3.107 Row 2: Clean wide-spaced gainer / step-out flic-flac (zero F2-F3-F4 overlap!)
    const xs = [-3.85, -2.10, -0.25, 1.75, 3.65];
    return {
      rig: fxRig(-4.45, 4.25),
      camera: { yaw: 5, pitch: 0, scale: 60 },
      segments: [
        phase(`${pfx}_0`, {
          role: 'entry', emphasis: 'entry', pos: [xs[0], 0.86, 0], pitch: -6, twist: 180,
          arch: 8, lSh: [166, 8, 0], rSh: [166, 8, 0], lElb: 4, rElb: 4,
          lHip: [0, 0, 0], rHip: [74, 0, 0], lKnee: 0, rKnee: 0,
          lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[0], 0, 0] },
        }),
        phase(`${pfx}_1`, {
          role: 'setup', emphasis: 'setup', pos: [xs[1], 1.24, 0], pitch: 108, twist: 180,
          arch: 28, headTilt: 24, lSh: [172, 6, 0], rSh: [172, 6, 0], lElb: 0, rElb: 0,
          lHip: [-42, 0, 0], rHip: [44, 0, 0], lKnee: 0, rKnee: 0,
        }),
        floorHandstand(`${pfx}_2`, xs[2], 180, { pitch: 180, arch: 14, lHip: [-54, 0, 0], rHip: [54, 0, 0], legsTogether: false }),
        phase(`${pfx}_3`, {
          role: 'setup', emphasis: 'setup', pos: [xs[3], 0.98, 0], pitch: 242, twist: 180,
          arch: 12, headTilt: 14, lSh: [162, 8, 0], rSh: [162, 8, 0], lElb: 0, rElb: 0,
          lHip: [-52, 0, 0], rHip: [48, 0, 0], lKnee: 0, rKnee: 0,
        }),
        phase(`${pfx}_4`, {
          role: 'exit', emphasis: 'exit', pos: [xs[4], 0.80, 0], pitch: 350, twist: 180,
          arch: 4, headTilt: 4, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 4, rElb: 4,
          lHip: [34, 0, 0], rHip: [-36, 0, 0], lKnee: 28, rKnee: 6, allowBentLegs: true,
          lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [xs[4], 0, 0] },
        }),
      ],
      arrows: [],
    };
  }
  const xs = sixFrame ? [-3.85, -2.30, -0.68, 0.68, 2.30, 3.85] : [-3.65, -1.95, 0.0, 1.95, 3.65];
  const segs = [
    phase(`${pfx}_0`, {
      role: 'entry', emphasis: 'entry', pos: [xs[0], 0.74, 0], pitch: -14, twist: 180,
      arch: -6, lSh: [88, 10, 0], rSh: [88, 10, 0], lElb: 8, rElb: 8,
      lHip: [44, 0, 0], rHip: [44, 0, 0], lKnee: 48, rKnee: 48, allowBentLegs: true, legsTogether: true,
      lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [xs[0], 0, 0] },
    }),
    // Deep back-arch pre-flight reaching hands down-right toward floor!
    phase(`${pfx}_1`, {
      role: 'setup', emphasis: 'setup', pos: [xs[1], 1.24, 0], pitch: 112, twist: 180,
      arch: 32, headTilt: 24, lSh: [172, 6, 0], rSh: [172, 6, 0], lElb: 0, rElb: 0,
      lHip: [-18, 0, 0], rHip: [-18, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
    }),
  ];
  if (sixFrame) {
    segs.push(phase(`${pfx}_2a`, {
      role: 'setup', emphasis: 'setup', pos: [xs[2], 0.96, 0], pitch: 152, twist: 180,
      arch: 16, headTilt: 22, lSh: [174, 6, 0], rSh: [174, 6, 0], lElb: 0, rElb: 0,
      lHip: [-10, 0, 0], rHip: [-10, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
      handFlat: true, straightArms: 'up', pins: floorHandPins(xs[2] + 0.22, 180, { pitch: 152, oneArm: oneArm ? 'l' : null }),
    }));
  }
  const hsIdx = sixFrame ? 3 : 2;
  segs.push(floorHandstand(`${pfx}_hs`, xs[hsIdx], 180, {
    pitch: 180, arch: 6, oneArm: oneArm ? 'l' : null, legsTogether: true,
    extra: oneArm ? { rSh: [38, 18, 0], rElb: 6 } : {},
  }));
  // Steep hollow snap-down (hands pushed off floor, legs whipping sharply DOWNWARD toward floor!)
  segs.push(phase(`${pfx}_snap`, {
    role: 'setup', emphasis: 'setup', pos: [xs[hsIdx + 1], 0.96, 0], pitch: 282, twist: 180,
    arch: -14, headTilt: -6, lSh: [152, 8, 0], rSh: [152, 8, 0], lElb: 0, rElb: 0,
    lHip: [36, 0, 0], rHip: [36, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
  }));
  segs.push(phase(`${pfx}_end`, {
    role: 'exit', emphasis: 'exit', pos: [xs[hsIdx + 2], 0.86, 0], pitch: 356, twist: 180,
    arch: -4, headTilt: 4, lSh: [92, 10, 0], rSh: [92, 10, 0], lElb: 6, rElb: 6,
    lHip: [8, 0, 0], rHip: [8, 0, 0], lKnee: 10, rKnee: 10, allowBentLegs: true, legsTogether: true,
    lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [xs[hsIdx + 2], 0, 0] },
  }));
  return {
    rig: fxRig(xs[0] - 0.60, xs[xs.length - 1] + 0.60),
    camera: { yaw: 5, pitch: 0, scale: sixFrame ? 64 : 62 },
    segments: segs,
    arrows: sixFrame ? [{ id: `${pfx}_arc`, type: 'swingArc', pivot: [xs[0] + 0.72, 1.30, 0], radius: 0.65, startDeg: 132, endDeg: 52 }] : [],
  };
}

function buildFamilyD() {
  const out = {};

  // cop-mag-FX-I.49: Forward walkover (6f wide spacing: stand -> deep hand-reach step-in -> vertical split HS -> passover HS -> grounded bridge -> stand w/ front leg!)
  out['cop-mag-FX-I.49'] = fxSpec('cop-mag-FX-I.49', {
    extends: 'fx_acro_v3',
    rig: fxRig(-5.05, 5.05),
    camera: { yaw: 5, pitch: 0, scale: 56 },
    segments: [
      phase('fw_0', {
        role: 'entry', emphasis: 'entry', pos: [-4.35, 0.88, 0], pitch: 0, twist: 0,
        arch: 4, lSh: [172, 6, 0], rSh: [172, 6, 0], lElb: 0, rElb: 0,
        lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
        lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [-4.35, 0, 0] },
      }),
      phase('fw_1', {
        role: 'setup', emphasis: 'setup', pos: [-2.75, 0.80, 0], pitch: 122, twist: 0,
        arch: 4, headTilt: 18, lSh: [148, 6, 0], rSh: [148, 6, 0], lElb: 0, rElb: 0,
        lHip: [122, 0, 0], rHip: [-24, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [-2.75, 0, 0] },
      }),
      phase('fw_2', {
        role: 'core', emphasis: 'core', pos: [-0.95, 0.98, 0], pitch: 180, twist: 0,
        arch: 12, headTilt: 20, lSh: [172, 6, 0], rSh: [172, 6, 0], lElb: 0, rElb: 0,
        lHip: [-64, 0, 0], rHip: [48, 0, 0], lKnee: 0, rKnee: 0,
        handFlat: true, straightArms: 'up', pins: floorHandPins(-0.95, 0, { pitch: 180 }),
      }),
      phase('fw_3', {
        role: 'core', emphasis: 'core', pos: [0.95, 0.96, 0], pitch: 194, twist: 0,
        arch: 24, headTilt: 22, lSh: [168, 6, 0], rSh: [168, 6, 0], lElb: 0, rElb: 0,
        lHip: [-80, 0, 0], rHip: [70, 0, 0], lKnee: 0, rKnee: 0,
        handFlat: true, straightArms: 'up', pins: floorHandPins(0.85, 0, { pitch: 194 }),
      }),
      phase('fw_4', {
        role: 'setup', emphasis: 'setup', pos: [2.75, 0.74, 0], pitch: 242, twist: 0,
        arch: 28, headTilt: 18, lSh: [166, 6, 0], rSh: [166, 6, 0], lElb: 0, rElb: 0,
        lHip: [62, 0, 0], rHip: [-96, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: false, rFootFlat: true, handFlat: true,
        anchor: { joint: 'rFoot', to: [2.98, 0, 0] },
        pins: floorHandPins(2.12, 0, { pitch: 242 }),
      }),
      phase('fw_5', {
        role: 'exit', emphasis: 'exit', pos: [4.35, 0.88, 0], pitch: 360, twist: 0,
        arch: 4, lSh: [172, 6, 0], rSh: [172, 6, 0], lElb: 0, rElb: 0,
        lHip: [64, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: false, rFootFlat: true, anchor: { joint: 'rFoot', to: [4.35, 0, 0] },
      }),
    ],
    arrows: [],
  });

  // cop-mag-FX-II.1: Forward handspring (5f + entry arrow) or flyspring (6f + entry arrow)
  out['cop-mag-FX-II.1'] = fxSpec('cop-mag-FX-II.1', {
    extends: 'fx_acro_v3',
    layout: { rowGapPx: 14, paddingPx: 12 },
    rows: [
      { id: 'handspring_fwd', ...buildFxHandspringRow('hs1a', { flyspring: false, entryArrow: true }) },
      { id: 'flyspring_fwd', ...buildFxHandspringRow('hs1b', { sixFrameFly: true, entryArrow: true }) },
    ],
  });

  // cop-mag-FX-III.13: Back handspring
  out['cop-mag-FX-III.13'] = fxSpec('cop-mag-FX-III.13', {
    extends: 'fx_acro_v3',
    ...buildFxFlicFlacRow('bh', { sixFrame: true }),
  });

  // cop-wag-FX-3.105: Handspring fwd / flyspring fwd / jump back 1/2 twist to handspring fwd (3 balanced rows!)
  out['cop-wag-FX-3.105'] = fxSpec('cop-wag-FX-3.105', {
    extends: 'fx_acro_v3',
    layout: { rowGapPx: 14, paddingPx: 12 },
    rows: [
      { id: 'handspring_fwd', ...buildFxHandspringRow('w105a', { flyspring: false }) },
      { id: 'flyspring_fwd', ...buildFxHandspringRow('w105b', { flyspring: true }) },
      { id: 'jump_back_180_hs_fwd', ...buildFxHandspringRow('w105c', { jumpBack180: true }) },
    ],
  });

  // cop-wag-FX-3.106: Round-off (steep dive F2, front-3/4 closing legs F3 twist=+72, steep snap-down F4, tall overhead rebound F5!)
  out['cop-wag-FX-3.106'] = fxSpec('cop-wag-FX-3.106', {
    extends: 'fx_acro_v3',
    rig: fxRig(-4.15, 4.15),
    camera: { yaw: 5, pitch: 0, scale: 66 },
    segments: [
      phase('ro_0', {
        role: 'entry', emphasis: 'entry', pos: [-3.50, 0.80, 0], pitch: 14, twist: 0,
        arch: 4, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 0, rElb: 0,
        lHip: [34, 0, 0], rHip: [-36, 0, 0], lKnee: 30, rKnee: 4, allowBentLegs: true,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [-3.50, 0, 0] },
      }),
      phase('ro_1', {
        role: 'setup', emphasis: 'setup', pos: [-1.80, 0.78, 0], pitch: 118, twist: 14, activeTwistDeg: 180,
        arch: 4, headTilt: 18, lSh: [172, 8, 0], rSh: [172, 8, 0], lElb: 0, rElb: 0,
        lHip: [-42, 0, 0], rHip: [112, 0, 0], lKnee: 0, rKnee: 32, allowBentLegs: true,
        lFootFlat: false, rFootFlat: true, anchor: { joint: 'rFoot', to: [-1.80, 0, 0] },
      }),
      // Front-3/4 view (twist=+72, ZERO dark back-of-head oval!) closing legs together overhead!
      phase('ro_2', {
        role: 'core', emphasis: 'core', pos: [-0.05, 0.98, 0], pitch: 180, twist: 72, activeTwistDeg: 180,
        arch: 2, headTilt: 14, lSh: [170, 10, 0], rSh: [170, 10, 0], lElb: 0, rElb: 0,
        lHip: [0, 14, 0], rHip: [0, 22, 0], lKnee: 0, rKnee: 0,
        handFlat: true, straightArms: 'up', pins: floorHandPins(-0.05, 72, { pitch: 180, halfSpan: 0.13 }),
      }),
      phase('ro_3', {
        role: 'setup', emphasis: 'setup', pos: [1.75, 0.98, 0], pitch: 238, twist: 180, activeTwistDeg: 180,
        arch: -14, headTilt: -6, lSh: [158, 8, 0], rSh: [158, 8, 0], lElb: 0, rElb: 0,
        lHip: [42, 0, 0], rHip: [42, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
      }),
      // Clear LEFT-facing rebound stand (bun RIGHT, arms reaching UP-LEFT, slight rebounding knee bend matching CoP F5!)
      phase('ro_4', {
        role: 'exit', emphasis: 'exit', pos: [3.45, 0.86, 0], pitch: 350, twist: 180, activeTwistDeg: 180,
        arch: 10, headTilt: 6, lSh: [152, 10, 0], rSh: [152, 10, 0], lElb: 4, rElb: 4,
        lHip: [16, 0, 0], rHip: [16, 0, 0], lKnee: 20, rKnee: 20, allowBentLegs: true, legsTogether: true,
        lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [3.45, 0, 0] },
      }),
    ],
    arrows: [],
  });

  // cop-wag-FX-3.107: All flic-flac and gainer flic-flac variations, also 1-arm & Tsavdaridou (4 full-width rows!)
  out['cop-wag-FX-3.107'] = fxSpec('cop-wag-FX-3.107', {
    extends: 'fx_acro_v3',
    layout: { rowGapPx: 14, paddingPx: 12 },
    rows: [
      { id: 'flic_flac_std', ...buildFxFlicFlacRow('ff107a', {}) },
      { id: 'gainer_flic_flac', ...buildFxFlicFlacRow('ff107b', { gainer: true }) },
      { id: 'flic_flac_one_arm', ...buildFxFlicFlacRow('ff107c', { oneArm: true }) },
      { id: 'flic_flac_half_front_lying', ...buildFxFlicFlacRow('ff107d', { toFrontLying: true }) },
    ],
  });

  // cop-wag-FX-4.103: Free (aerial) walkover forward (diagonal split F3, chest-UP F4, ZERO extra arrow!)
  out['cop-wag-FX-4.103'] = fxSpec('cop-wag-FX-4.103', {
    extends: 'fx_acro_v3',
    rig: fxRig(-3.65, 3.65),
    camera: { yaw: 5, pitch: 0, scale: 68 },
    segments: [
      phase('aw_0', {
        role: 'entry', emphasis: 'entry', pos: [-3.00, 0.88, 0], pitch: 10, twist: 0,
        arch: 8, lSh: [150, 12, 0], rSh: [150, 12, 0], lElb: 6, rElb: 6,
        lHip: [0, 0, 0], rHip: [34, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [-3.00, 0, 0] },
      }),
      phase('aw_1', {
        role: 'setup', emphasis: 'setup', pos: [-1.55, 0.72, 0], pitch: 96, twist: 0,
        arch: 8, headTilt: 14, lSh: [-74, 16, 0], rSh: [-74, 16, 0], lElb: 8, rElb: 8,
        lHip: [116, 0, 0], rHip: [-52, 0, 0], lKnee: 58, rKnee: 0, allowBentLegs: true,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [-1.55, 0, 0] },
      }),
      phase('aw_2', {
        role: 'core', emphasis: 'core', pos: [-0.05, 1.38, 0], pitch: 162, twist: 0,
        arch: 22, headTilt: 18, lSh: [-24, 24, 0], rSh: [-24, 24, 0], lElb: 12, rElb: 12,
        lHip: [-78, 0, 0], rHip: [84, 0, 0], lKnee: 0, rKnee: 0,
      }),
      // Rising out of forward aerial: chest/face arched UPWARD (pitch=312, arch=28, rFoot anchored!)
      phase('aw_3', {
        role: 'setup', emphasis: 'setup', pos: [1.55, 0.88, 0], pitch: 312, twist: 0,
        arch: 28, headTilt: 14, lSh: [164, 12, 0], rSh: [164, 12, 0], lElb: 6, rElb: 6,
        lHip: [-96, 0, 0], rHip: [-48, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: false, rFootFlat: true, anchor: { joint: 'rFoot', to: [1.55, 0, 0] },
      }),
      phase('aw_4', {
        role: 'exit', emphasis: 'exit', pos: [2.95, 0.88, 0], pitch: 352, twist: 0,
        arch: 12, headTilt: 8, lSh: [164, 14, 0], rSh: [164, 14, 0], lElb: 6, rElb: 6,
        lHip: [-56, 0, 0], rHip: [-8, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: false, rFootFlat: true, anchor: { joint: 'rFoot', to: [2.95, 0, 0] },
      }),
    ],
    arrows: [],
  });

  // cop-wag-FX-4.104: Free (aerial) cartwheel (3/4 F1, FRONT-facing twist=+90 F2 open split, 3/4 open-arms F3!)
  out['cop-wag-FX-4.104'] = fxSpec('cop-wag-FX-4.104', {
    extends: 'fx_acro_v3',
    rig: fxRig(-3.45, 3.45),
    camera: { yaw: 5, pitch: 0, scale: 72 },
    segments: [
      phase('ac_0', {
        role: 'entry', emphasis: 'entry', pos: [-2.70, 0.78, 0], pitch: 64, twist: 36, activeTwistDeg: 180,
        arch: 6, headTilt: 10, lSh: [24, 72, 0], rSh: [24, 72, 0], lElb: 8, rElb: 8,
        lHip: [84, 14, 0], rHip: [-42, 18, 0], lKnee: 36, rKnee: 0, allowBentLegs: true,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [-2.70, 0, 0] },
      }),
      // twist=+90 faces VIEWER (zero dark back-of-head oval!) with wide 165° side-aerial split!
      phase('ac_1', {
        role: 'core', emphasis: 'core', pos: [-0.65, 1.38, 0], pitch: 180, twist: 90, activeTwistDeg: 180,
        arch: 4, headTilt: 10, lSh: [14, 84, 0], rSh: [14, 84, 0], lElb: 6, rElb: 6,
        lHip: [0, 82, 0], rHip: [0, 82, 0], lKnee: 0, rKnee: 0,
      }),
      // 3/4 landing with lFoot flush ON floor and trailing leg HIGH above horizontal (matching CoP F3!)
      phase('ac_2', {
        role: 'setup', emphasis: 'setup', pos: [1.30, 0.86, 0], pitch: 334, twist: 138, activeTwistDeg: 180,
        arch: 12, headTilt: 6, lSh: [16, 86, 0], rSh: [16, 86, 0], lElb: 6, rElb: 6,
        lHip: [28, 10, 0], rHip: [-108, 18, 0], lKnee: 14, rKnee: 0, allowBentLegs: true,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [1.30, 0, 0] },
      }),
      // Clean closing finish with symmetrical lifted arms (matching CoP F4!)
      phase('ac_3', {
        role: 'exit', emphasis: 'exit', pos: [2.75, 0.88, 0], pitch: 358, twist: 180, activeTwistDeg: 180,
        arch: 8, headTilt: 4, lSh: [148, 18, 0], rSh: [148, 18, 0], lElb: 6, rElb: 6,
        lHip: [4, 0, 0], rHip: [-18, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [2.75, 0, 0] },
      }),
    ],
    arrows: [],
  });

  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY E — Floor Handstand Turns & Back-Roll / Walkover to HS (8 skills, extending fx_hs_turn_v3)
// ─────────────────────────────────────────────────────────────────────────────
function hsTurnSchedule(turnDeg, turnSign = -1) {
  // Full 90° quarter-turn schedules so ZERO 180°/360°/540° profile checkpoints are ever skipped!
  const steps = Math.round(Math.abs(turnDeg) / 90);
  return Array.from({ length: steps + 1 }, (_, i) => turnSign * i * 90);
}

function buildHsTurnChain(pfx, startX, stepX, startTw, turnDeg, { includeFirstHs = true, hopAirborne = false, turnSign = -1 } = {}) {
  const segs = [];
  const deltas = hsTurnSchedule(turnDeg, turnSign);
  const activeTw = turnDeg ? { activeTwistDeg: turnSign * turnDeg } : {};
  let x = startX;
  const startIdx = includeFirstHs ? 0 : 1;
  for (let i = startIdx; i < deltas.length; i++) {
    const tw = startTw + deltas[i];
    const isLast = i === deltas.length - 1;
    // Airborne hop frames on I.110: F4 (i=0) grounded 0° HS -> F5/F6/F7 (i=1,2,3) clear ~40cm airborne hop -> F8 (i=4) grounded 360° HS!
    if (hopAirborne && i >= 1 && i < deltas.length - 1) {
      const liftY = i === 2 ? 1.44 : 1.38;
      const isProf = Math.abs(Math.round(tw)) % 180 === 0;
      segs.push(phase(`${pfx}_hs${i}`, {
        role: 'core', emphasis: 'core', pose: 'handstand', pos: [r2(x), liftY, 0],
        pitch: 180, twist: tw, arch: isProf ? 8 : 2, headTilt: isProf ? 24 : 16,
        lSh: [176, isProf ? 3 : 8, 0], rSh: [176, isProf ? 3 : 8, 0], lElb: 0, rElb: 0,
        lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0,
        legsTogether: true, handFlat: false, ...activeTw,
      }));
    } else {
      segs.push(floorHandstand(`${pfx}_hs${i}`, x, tw, {
        pitch: 180,
        oneArm: null,
        extra: {
          role: isLast ? 'exit' : 'core',
          emphasis: isLast ? 'exit' : 'core',
          ...activeTw,
        },
      }));
    }
    x = r2(x + stepX);
  }
  return segs;
}

function hsTurnArrows(pfx, segs, hsStartIdx, turnDeg, turnSign = -1, { hopAirborne = false } = {}) {
  if (!turnDeg) return [];
  const label = labelForTurn(turnDeg);
  const arrows = [];
  const arrY = hopAirborne ? 1.72 : 1.32;
  const midX = r2((segs[hsStartIdx].pos[0] + segs[segs.length - 1].pos[0]) * 0.5);
  const arrowIdxs = [];
  for (let idx = hsStartIdx; idx < segs.length - 1; idx++) {
    const mod = Math.abs(Math.round(segs[idx].twist ?? 0)) % 180;
    if (mod === 90) arrowIdxs.push(idx);
  }
  if (arrowIdxs.length === 0) arrowIdxs.push(Math.min(segs.length - 2, hsStartIdx + 1));
  const chosen = arrowIdxs.length > 3 ? [arrowIdxs[0], arrowIdxs[2], arrowIdxs[arrowIdxs.length - 1]] : arrowIdxs;
  chosen.forEach((pIdx, k) => {
    const x = segs[pIdx].pos[0];
    arrows.push({
      id: `${pfx}_tw${k + 1}`, type: 'twistArrow', phase: pIdx,
      center: [x, arrY, 0], turns: k === 0 ? label : '', dir: turnSign, radius: 0.28, aspect: 0.34, strokeWidth: 2.7,
      ...(k === 0 ? { labelOffset: [r2(midX - x), r2(-(arrY + 0.34))] } : {}),
    });
  });
  return arrows;
}

function buildBackRollCompact(pfx, startX, mode, activeTw = {}) {
  // mode: 'magCrouch' | 'wagStand' (stand -> seated tuck roll -> push45) | 'wagSeat' (seated tuck roll -> push45)
  const push45 = (id, x) => phase(id, {
    role: 'setup', emphasis: 'setup', pos: [r2(x), 0.40, 0], pitch: 126, twist: 180, ...activeTw,
    arch: -10, headTilt: -14, lSh: [152, 12, 0], rSh: [152, 12, 0], lElb: 54, rElb: 54, allowBentArms: true,
    lHip: [74, 0, 0], rHip: [74, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true, handFlat: true,
    pins: {
      lHand: { pos: [r2(x + 0.50), 0, 0.12], flat: true, surfaceNormal: [0, 1, 0], pole: [r2(x + 0.38), 0.52, 0.14] },
      rHand: { pos: [r2(x + 0.50), 0, -0.12], flat: true, surfaceNormal: [0, 1, 0], pole: [r2(x + 0.38), 0.52, -0.14] },
    },
  });
  const seatedTuck = (id, x, role = 'setup') => phase(id, {
    role, emphasis: role, pos: [r2(x), 0.11, 0], pitch: 6, twist: 180, ...activeTw,
    arch: -8, lSh: [76, 10, 0], rSh: [76, 10, 0], lElb: 8, rElb: 8,
    lHip: [106, 0, 0], rHip: [106, 0, 0], lKnee: 96, rKnee: 96, allowBentLegs: true, legsTogether: true,
    lFootFlat: true, rFootFlat: true,
    pins: {
      lFoot: { pos: [r2(x - 0.34), 0, 0.06], flat: true, surfaceNormal: [0, 1, 0] },
      rFoot: { pos: [r2(x - 0.34), 0, -0.06], flat: true, surfaceNormal: [0, 1, 0] },
    },
  });

  if (mode === 'magCrouch') {
    return {
      segs: [
        phase(`${pfx}_0`, {
          role: 'entry', emphasis: 'entry', pos: [r2(startX), 0.42, 0], pitch: -16, twist: 180, ...activeTw,
          arch: -12, lSh: [84, 10, 0], rSh: [84, 10, 0], lElb: 10, rElb: 10,
          lHip: [112, 0, 0], rHip: [112, 0, 0], lKnee: 112, rKnee: 112, allowBentLegs: true, legsTogether: true,
          lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [r2(startX), 0, 0] },
        }),
        // Rest lower back/glutes flush ON floor line (pos.y = 0.07, zero floating gap!)
        phase(`${pfx}_1`, {
          role: 'setup', emphasis: 'setup', pos: [r2(startX + 1.48), 0.07, 0], pitch: 82, twist: 180, ...activeTw,
          arch: -12, headTilt: -12, lSh: [134, 12, 0], rSh: [134, 12, 0], lElb: 42, rElb: 42, allowBentArms: true,
          lHip: [22, 0, 0], rHip: [22, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
        }),
        push45(`${pfx}_2`, startX + 2.95),
      ],
      nextX: r2(startX + 4.18),
      extraArrows: [
        { id: `${pfx}_roll`, type: 'flightArc', fromPos: [r2(startX + 1.05), 0.56, 0], toPos: [r2(startX + 2.45), 1.02, 0], lift: 0.22, dashed: false, trimStart: 2, trimEnd: 2 },
      ],
    };
  }
  if (mode === 'wagSeat') {
    return {
      segs: [
        seatedTuck(`${pfx}_0`, startX, 'entry'),
        push45(`${pfx}_1`, startX + 1.28),
      ],
      nextX: r2(startX + 2.38),
      extraArrows: [],
    };
  }
  // wagStand: stand -> seated tuck roll -> shoulder push45 (exact CoP 3.103 entry!)
  return {
    segs: [
      phase(`${pfx}_0`, {
        role: 'entry', emphasis: 'entry', pos: [r2(startX), 0.88, 0], pitch: 0, twist: 180, ...activeTw,
        arch: 4, lSh: [164, 8, 0], rSh: [164, 8, 0], lElb: 4, rElb: 4,
        lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
        lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [r2(startX), 0, 0] },
      }),
      seatedTuck(`${pfx}_1`, startX + 0.98, 'setup'),
      push45(`${pfx}_2`, startX + 2.22),
    ],
    nextX: r2(startX + 3.36),
    extraArrows: [],
  };
}

function buildHsTurnRow(pfx, { entry = 'kick', turnDeg = 360, hopAirborne = false, stoopMidPress = false }) {
  // At pitch=180, rotPitch(180)*rotTwist(tw)*(1,0,0) = (-cos tw, 0, +sin tw):
  // - startsFrom180 (back-roll/walkover/Valdez): turnSign = -1 => 180° (RIGHT) -> 90° (FRONT!) -> 0° (LEFT) -> -90° (BACK) -> -180° (RIGHT)
  // - startsFrom0 (forward kick/stoop/direct):   turnSign = -1 => 0° (LEFT) -> -90° (BACK) -> -180° (RIGHT) -> -270° (FRONT) -> -360° (LEFT)
  const turnSign = -1;
  const activeTw = turnDeg ? { activeTwistDeg: turnSign * turnDeg } : {};
  const deltas = hsTurnSchedule(turnDeg, turnSign);
  let segs = [];
  let hsStartIdx = 0;
  let extraArrows = [];

  if (entry === 'backRollMag' || entry === 'backRollWag' || entry === 'backRollSeat') {
    const mode = entry === 'backRollMag' ? 'magCrouch' : (entry === 'backRollSeat' ? 'wagSeat' : 'wagStand');
    const stepX = deltas.length >= 9 ? 0.78 : (deltas.length >= 7 ? 0.84 : 0.94);
    const entrySpan = mode === 'magCrouch' ? 4.18 : (mode === 'wagStand' ? 3.36 : 2.38);
    const totalW = entrySpan + (deltas.length - 1) * stepX;
    const x0 = r2(-totalW / 2);
    const br = buildBackRollCompact(pfx, x0, mode, activeTw);
    hsStartIdx = br.segs.length;
    extraArrows = br.extraArrows;
    segs = [
      ...br.segs,
      ...buildHsTurnChain(pfx, br.nextX, stepX, 180, turnDeg, { includeFirstHs: true, hopAirborne, turnSign }),
    ];
  } else if (entry === 'directHs') {
    const stepX = 1.04;
    const totalW = (deltas.length - 1) * stepX;
    const x0 = r2(-totalW / 2);
    hsStartIdx = 0;
    segs = buildHsTurnChain(pfx, x0, stepX, 0, turnDeg, { includeFirstHs: true, turnSign });
  } else if (entry === 'stoopPress') {
    const stepX = deltas.length >= 9 ? 0.78 : (deltas.length >= 7 ? 0.84 : 0.98);
    const entryW = stoopMidPress ? 2.55 : 1.35;
    const totalW = entryW + (deltas.length - 1) * stepX;
    const x0 = r2(-totalW / 2);
    hsStartIdx = stoopMidPress ? 2 : 1;
    segs = [
      // Deep straight-leg stoop fold: feet anchored flush ON floor (straight knees!) + hands pinned flush ON floor (straight arms!)
      phase(`${pfx}_0`, {
        role: 'entry', emphasis: 'entry', pos: [x0, 0.86, 0], pitch: stoopMidPress ? 126 : 132, twist: 0, ...activeTw,
        arch: -10, headTilt: 14, lSh: [stoopMidPress ? 126 : 132, 8, 0], rSh: [stoopMidPress ? 126 : 132, 8, 0], lElb: 0, rElb: 0,
        lHip: [stoopMidPress ? 126 : 132, 0, 0], rHip: [stoopMidPress ? 126 : 132, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
        lFootFlat: true, rFootFlat: true, handFlat: true,
        anchor: { joint: 'feetMid', to: [r2(x0 - 0.08), 0, 0] },
        pins: floorHandPins(r2(x0 + (stoopMidPress ? 0.40 : 0.34)), 0, { pitch: stoopMidPress ? 126 : 132 }),
      }),
      ...(stoopMidPress ? [phase(`${pfx}_press`, {
        role: 'setup', emphasis: 'setup', pos: [r2(x0 + 1.28), 0.90, 0], pitch: 152, twist: 0, ...activeTw,
        arch: -8, headTilt: 16, lSh: [152, 8, 0], rSh: [152, 8, 0], lElb: 0, rElb: 0,
        lHip: [108, 0, 0], rHip: [108, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
        handFlat: true, straightArms: 'up', pins: floorHandPins(r2(x0 + 1.32), 0, { pitch: 152 }),
      })] : []),
      ...buildHsTurnChain(pfx, r2(x0 + entryW), stepX, 0, turnDeg, { includeFirstHs: true, turnSign }),
    ];
  } else if (entry === 'leanKick') {
    const stepX = deltas.length >= 9 ? 0.78 : (deltas.length >= 7 ? 0.84 : 0.96);
    const totalW = 1.48 + (deltas.length - 1) * stepX;
    const x0 = r2(-totalW / 2);
    hsStartIdx = 1;
    segs = [
      phase(`${pfx}_0`, {
        role: 'entry', emphasis: 'entry', pos: [x0, 0.84, 0], pitch: 72, twist: 0, ...activeTw,
        arch: 12, headTilt: 16, lSh: [164, 8, 0], rSh: [164, 8, 0], lElb: 0, rElb: 0,
        lHip: [72, 0, 0], rHip: [-24, 0, 0], lKnee: 16, rKnee: 0, allowBentLegs: true,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [x0, 0, 0] },
      }),
      ...buildHsTurnChain(pfx, r2(x0 + 1.48), stepX, 0, turnDeg, { includeFirstHs: true, turnSign }),
    ];
  } else if (entry === 'kick2f') {
    const stepX = 0.98;
    const totalW = 2.52 + (deltas.length - 1) * stepX;
    const x0 = r2(-totalW / 2);
    hsStartIdx = 2;
    segs = [
      phase(`${pfx}_0`, {
        role: 'entry', emphasis: 'entry', pos: [x0, 0.80, 0], pitch: 26, twist: 0, ...activeTw,
        arch: 6, lSh: [166, 8, 0], rSh: [166, 8, 0], lElb: 4, rElb: 4,
        lHip: [42, 0, 0], rHip: [-36, 0, 0], lKnee: 36, rKnee: 4, allowBentLegs: true,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [x0, 0, 0] },
      }),
      phase(`${pfx}_1`, {
        role: 'setup', emphasis: 'setup', pos: [r2(x0 + 1.32), 0.86, 0], pitch: 136, twist: 0, ...activeTw,
        arch: 6, headTilt: 18, lSh: [170, 6, 0], rSh: [170, 6, 0], lElb: 0, rElb: 0,
        lHip: [-36, 0, 0], rHip: [84, 0, 0], lKnee: 0, rKnee: 0,
        handFlat: true, straightArms: 'up', pins: floorHandPins(r2(x0 + 1.48), 0, { pitch: 136 }),
      }),
      ...buildHsTurnChain(pfx, r2(x0 + 2.52), stepX, 0, turnDeg, { includeFirstHs: true, turnSign }),
    ];
  } else if (entry === 'walkoverBwd') {
    // Full 0° profile HS included + 90° Back -> 180° Left -> 270° Front -> 360° Right (zero skipped checkpoints!)
    const stepX = 0.94;
    const x0 = -3.35;
    hsStartIdx = 2;
    segs = [
      phase(`${pfx}_0`, {
        role: 'entry', emphasis: 'entry', pos: [x0, 0.88, 0], pitch: -6, twist: 180, ...activeTw,
        arch: 8, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 0, rElb: 0,
        lHip: [0, 0, 0], rHip: [86, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [x0, 0, 0] },
      }),
      phase(`${pfx}_1`, {
        role: 'setup', emphasis: 'setup', pos: [r2(x0 + 1.32), 0.84, 0], pitch: 148, twist: 180, ...activeTw,
        arch: 24, headTilt: 22, lSh: [170, 6, 0], rSh: [170, 6, 0], lElb: 0, rElb: 0,
        lHip: [-48, 0, 0], rHip: [58, 0, 0], lKnee: 0, rKnee: 0,
        handFlat: true, straightArms: 'up', pins: floorHandPins(r2(x0 + 1.46), 180, { pitch: 148 }),
      }),
      ...buildHsTurnChain(pfx, r2(x0 + 2.62), stepX, 180, turnDeg, { includeFirstHs: true, turnSign }),
    ];
  } else if (entry === 'valdez') {
    // Valdez prep with rear support hand planted flat ON floor behind hip + split HS (180°) + closed 0° HS + full 90/0/-90/-180° turn!
    const stepX = 0.86;
    const x0 = -4.25;
    hsStartIdx = 3;
    segs = [
      phase(`${pfx}_0`, {
        role: 'entry', emphasis: 'entry', pos: [x0, 0.10, 0], pitch: 16, twist: 180, ...activeTw,
        arch: -4, lSh: [86, 10, 0], rSh: [-44, 14, 0], lElb: 6, rElb: 0,
        lHip: [100, 0, 0], rHip: [90, 0, 0], lKnee: 100, rKnee: 0, allowBentLegs: true,
        lFootFlat: true, rFootFlat: false, rHandFlat: true,
        pins: {
          lFoot: { pos: [r2(x0 - 0.34), 0, 0.04], flat: true, surfaceNormal: [0, 1, 0] },
          rHand: { pos: [r2(x0 + 0.26), 0, -0.10], flat: true, surfaceNormal: [0, 1, 0] },
        },
      }),
      phase(`${pfx}_1`, {
        role: 'setup', emphasis: 'setup', pos: [r2(x0 + 1.32), 0.86, 0], pitch: 148, twist: 180, ...activeTw,
        arch: 24, headTilt: 22, lSh: [170, 6, 0], rSh: [170, 6, 0], lElb: 0, rElb: 0,
        lHip: [-48, 0, 0], rHip: [58, 0, 0], lKnee: 0, rKnee: 0,
        handFlat: true, straightArms: 'up', pins: floorHandPins(r2(x0 + 1.46), 180, { pitch: 148 }),
      }),
      floorHandstand(`${pfx}_split`, r2(x0 + 2.54), 180, {
        pitch: 180, lHip: [-84, 0, 0], rHip: [84, 0, 0], legsTogether: false, extra: activeTw,
      }),
      ...buildHsTurnChain(pfx, r2(x0 + 3.68), stepX, 180, turnDeg, { includeFirstHs: true, turnSign }),
    ];
  } else {
    const stepX = deltas.length >= 9 ? 0.78 : (deltas.length >= 7 ? 0.84 : 0.96);
    const totalW = 1.30 + (deltas.length - 1) * stepX;
    const x0 = r2(-totalW / 2);
    hsStartIdx = 1;
    segs = [
      phase(`${pfx}_0`, {
        role: 'entry', emphasis: 'entry', pos: [x0, 0.86, 0], pitch: 136, twist: 0, ...activeTw,
        arch: 6, headTilt: 18, lSh: [170, 6, 0], rSh: [170, 6, 0], lElb: 0, rElb: 0,
        lHip: [-36, 0, 0], rHip: [84, 0, 0], lKnee: 0, rKnee: 0,
        handFlat: true, straightArms: 'up', pins: floorHandPins(r2(x0 + 0.16), 0, { pitch: 136 }),
      }),
      ...buildHsTurnChain(pfx, r2(x0 + 1.30), stepX, 0, turnDeg, { includeFirstHs: true, turnSign }),
    ];
  }

  const firstX = segs[0].pos[0];
  const lastX = segs[segs.length - 1].pos[0];
  return {
    rig: fxRig(firstX - 0.65, lastX + 0.65),
    camera: { yaw: 0, pitch: 0, scale: segs.length >= 10 ? 52 : (segs.length >= 8 ? 58 : (segs.length >= 7 ? 64 : 74)) },
    segments: segs,
    arrows: [...extraArrows, ...hsTurnArrows(pfx, segs, hsStartIdx, turnDeg, turnSign, { hopAirborne })],
  };
}

function buildFamilyE() {
  const out = {};
  const mk = (id, cfg) => { out[id] = fxSpec(id, { extends: 'fx_hs_turn_v3', ...cfg }); };

  // cop-mag-FX-I.31: 1/2 turn to HS (stoop press WITH suspended press-up mid-phase!) + 1/1 turn in HS (direct HS start!)
  mk('cop-mag-FX-I.31', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      { id: 'stoop_to_hs_180', ...buildHsTurnRow('e31a', { entry: 'stoopPress', turnDeg: 180, stoopMidPress: true }) },
      { id: 'in_hs_turn_360', ...buildHsTurnRow('e31b', { entry: 'directHs', turnDeg: 360 }) },
    ],
  });
  // cop-mag-FX-I.109: Roll backward through handstand with 1/2 turn (6f exact CoP)
  mk('cop-mag-FX-I.109', buildHsTurnRow('e109', { entry: 'backRollMag', turnDeg: 180 }));
  // cop-mag-FX-I.110: Roll backward with HOP 1/1 turn through handstand (8f with clear airborne hop!)
  mk('cop-mag-FX-I.110', buildHsTurnRow('e110', { entry: 'backRollMag', turnDeg: 360, hopAirborne: true }));

  // cop-wag-FX-3.101: 3 rows matching CoP (Row 1 jump to HS no turn; Row 2 kick 180°; Row 3 kick 360°; razor-flat pitch=0!)
  mk('cop-wag-FX-3.101', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'jump_to_hs',
        rig: fxRig(-3.25, 3.25),
        camera: { yaw: 5, pitch: 0, scale: 68 },
        segments: [
          phase('w3101r1_0', {
            role: 'entry', emphasis: 'entry', pos: [-2.65, 0.78, 0], pitch: 16, twist: 0,
            arch: -4, lSh: [-36, 12, 0], rSh: [-36, 12, 0], lElb: 8, rElb: 8,
            lHip: [42, 0, 0], rHip: [42, 0, 0], lKnee: 46, rKnee: 46, allowBentLegs: true, legsTogether: true,
            lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [-2.65, 0, 0] },
          }),
          phase('w3101r1_1', {
            role: 'setup', emphasis: 'setup', pos: [-1.45, 1.34, 0], pitch: 12, twist: 0,
            arch: 4, lSh: [168, 8, 0], rSh: [168, 8, 0], lElb: 4, rElb: 4,
            lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
          }),
          phase('w3101r1_2', {
            role: 'core', emphasis: 'core', pos: [-0.15, 1.48, 0], pitch: 76, twist: 0,
            arch: -16, headTilt: 14, lSh: [112, 10, 0], rSh: [112, 10, 0], lElb: 12, rElb: 12,
            lHip: [84, 0, 0], rHip: [84, 0, 0], lKnee: 42, rKnee: 42, allowBentLegs: true, legsTogether: true,
          }),
          phase('w3101r1_3', {
            role: 'core', emphasis: 'core', pos: [1.30, 1.24, 0], pitch: 146, twist: 0,
            arch: 4, headTilt: 18, lSh: [172, 6, 0], rSh: [172, 6, 0], lElb: 0, rElb: 0,
            lHip: [12, 0, 0], rHip: [12, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
          }),
          floorHandstand('w3101r1_4', 2.60, 0, { extra: { role: 'exit', emphasis: 'exit' } }),
        ],
        arrows: [],
      },
      { id: 'kick_hs_180', ...buildHsTurnRow('w3101a', { entry: 'kick2f', turnDeg: 180 }) },
      { id: 'kick_hs_360', ...buildHsTurnRow('w3101b', { entry: 'kick2f', turnDeg: 360 }) },
    ],
  });
  mk('cop-wag-FX-3.103', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      { id: 'roll_bwd_hs_180', ...buildHsTurnRow('w3103a', { entry: 'backRollWag', turnDeg: 180 }) },
      { id: 'roll_bwd_hs_360', ...buildHsTurnRow('w3103b', { entry: 'backRollWag', turnDeg: 360 }) },
    ],
  });
  mk('cop-wag-FX-3.104', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      { id: 'wo_bwd_hs_360', ...buildHsTurnRow('w3104a', { entry: 'walkoverBwd', turnDeg: 360 }) },
      { id: 'valdez_hs_360', ...buildHsTurnRow('w3104b', { entry: 'valdez', turnDeg: 360 }) },
    ],
  });
  // cop-wag-FX-3.201: 3 rows matching CoP (lean kick + 540°, lean kick + 720°, stoop press + 540°)
  mk('cop-wag-FX-3.201', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      { id: 'lean_hs_540', ...buildHsTurnRow('w3201a', { entry: 'leanKick', turnDeg: 540 }) },
      { id: 'lean_hs_720', ...buildHsTurnRow('w3201b', { entry: 'leanKick', turnDeg: 720 }) },
      { id: 'stoop_hs_540', ...buildHsTurnRow('w3201c', { entry: 'stoopPress', turnDeg: 540 }) },
    ],
  });
  // cop-wag-FX-3.203: Compact 7f & 9f rows (zero 10f bloat, full 720°!)
  mk('cop-wag-FX-3.203', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      { id: 'roll_bwd_hs_540', ...buildHsTurnRow('w3203a', { entry: 'backRollSeat', turnDeg: 540 }) },
      { id: 'roll_bwd_hs_720', ...buildHsTurnRow('w3203b', { entry: 'backRollSeat', turnDeg: 720 }) },
    ],
  });

  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY F — Floor Single & Double Arabian Saltos (5 skills, extending fx_arabian_v3)
// ─────────────────────────────────────────────────────────────────────────────
function buildArabianRow(pfx, { shape = 'tuck', somersaults = 1, lateTwistDeg = 0 }) {
  const isDbl = somersaults === 2;
  const isLayoutDbl = isDbl && shape === 'layout';
  const toX = isLayoutDbl ? -4.75 : (isDbl ? (shape === 'pike' ? -4.55 : -4.15) : -3.85);
  const landX = -toX;
  const twX = r2(toX + 1.18);
  const flStartX = r2(isLayoutDbl ? -2.35 : (isDbl ? (twX + 0.92) : -1.75));
  const flEndX = r2(isLayoutDbl ? 4.05 : (landX - 0.58));
  const endTw = 360 + lateTwistDeg;
  const endPitchBase = isDbl ? 720 : 360;

  const shapePose = shape === 'tuck'
    ? { pose: 'tuck', arch: -34, headTilt: -18, lSh: [64, 10, 0], rSh: [64, 10, 0], lElb: 86, rElb: 86, lHip: [134, 0, 0], rHip: [134, 0, 0], lKnee: 138, rKnee: 138 }
    : shape === 'pike'
      ? { arch: -24, headTilt: -14, lSh: [98, 12, 0], rSh: [98, 12, 0], lElb: 8, rElb: 8, lHip: [122, 0, 0], rHip: [122, 0, 0], lKnee: 0, rKnee: 0 }
      : { pose: 'layout', arch: 6, headTilt: 4, lSh: [18, 8, 0], rSh: [18, 8, 0], lElb: 6, rElb: 6, lHip: [-4, 0, 0], rHip: [-4, 0, 0], lKnee: 0, rKnee: 0 };

  // 5 aerial frames on doubles (188° -> 314° -> 446° -> 572° [2nd inv!] -> 704° [upright feet-down opening!])
  // & 3 frames on singles (138° -> 230° -> 340° [upright feet-down opening!])!
  const tVals = isDbl
    ? [0.13, 0.32, 0.52, 0.71, 0.91]
    : [0.16, 0.48, 0.86];
  const keyPoses = tVals.map((t, i) => {
    const isTw = lateTwistDeg > 0 && t >= 0.50;
    const armFix = isTw ? twistArmOverride(shape) : {};
    if (i === tVals.length - 1) {
      if (shape === 'layout') {
        return {
          t, arch: -4, headTilt: 4,
          lSh: [24, 10, 0], rSh: [24, 10, 0], lElb: 8, rElb: 8,
          lHip: [-2, 0, 0], rHip: [-2, 0, 0], lKnee: 0, rKnee: 0,
          ...armFix,
        };
      }
      return {
        t,
        arch: -6,
        headTilt: 6,
        lSh: [124, 12, 0],
        rSh: [124, 12, 0],
        lElb: 10,
        rElb: 10,
        lHip: [22, 0, 0],
        rHip: [22, 0, 0],
        lKnee: shape === 'tuck' ? 14 : 0,
        rKnee: shape === 'tuck' ? 14 : 0,
        ...armFix,
      };
    }
    return { t, ...shapePose, ...armFix };
  });

  const arcMidX = r2((flStartX + flEndX) * 0.5);
  const arrows = [
    twistArrow(1, '½', { dir: 1, radius: 0.28, labelOffset: [0.22, -0.82] }),
    { id: `${pfx}_rot`, type: 'swingArc', anchor: [arcMidX, isDbl ? 3.74 : 2.98, 0], radius: isDbl ? 0.84 : 0.72, startDeg: 124, endDeg: 56 },
  ];
  if (lateTwistDeg > 0) {
    arrows.push(twistArrow(2 + tVals.length - 1, labelForTurn(lateTwistDeg), { dir: 1, radius: 0.26, labelOffset: 'auto' }));
  }

  return {
    rig: fxRig(toX - 0.50, landX + 0.50),
    camera: { yaw: 5, pitch: 0, scale: isDbl ? 54 : 62 },
    segments: [
      phase(`${pfx}_0`, {
        role: 'entry', emphasis: 'entry', pos: [toX, 0.88, 0], pitch: -16, twist: 180, activeTwistDeg: 180,
        arch: 8, lSh: [136, 12, 0], rSh: [136, 12, 0], lElb: 6, rElb: 6,
        lHip: [12, 0, 0], rHip: [12, 0, 0], lKnee: 16, rKnee: 16, allowBentLegs: true, legsTogether: true,
        lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [toX, 0, 0] },
      }),
      phase(`${pfx}_tw1`, {
        role: 'setup', emphasis: 'setup', pos: [twX, 1.48, 0], pitch: 22, twist: 270, activeTwistDeg: 180,
        arch: 6, headTilt: 4, lSh: [162, 16, 0], rSh: [162, 16, 0], lElb: 8, rElb: 8,
        lHip: [4, 0, 0], rHip: [4, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
      }),
      {
        type: 'ParabolicFlightSegment',
        id: `${pfx}_fl`,
        startPos: [flStartX, 1.72, 0],
        endPos: [flEndX, 1.05, 0],
        apexY: isDbl ? 3.55 : 2.90,
        direction: 'CW',
        startPitch: isDbl ? 102 : 92,
        somersaultDeg: isDbl ? 662 : 288,
        startTwist: 360,
        twistDeg: lateTwistDeg,
        twistStartT: 0.50,
        twistEndT: 0.92,
        tValues: tVals,
        legsTogether: true,
        keyPoses,
      },
      athleticFloorLand(`${pfx}_land`, landX, endTw, { pitchBase: endPitchBase }),
    ],
    arrows,
  };
}

function buildBackDoubleRow(pfx, { shape = 'tuck', somersaults = 2, twistDeg = 0, jumpFwdHalfEntry = false, fiveFrame = false, lateTwist = false }) {
  const isTriple = somersaults === 3;
  const is540 = !isTriple && twistDeg === 540;
  const nFl = isTriple ? 7 : (is540 || fiveFrame ? 6 : (twistDeg >= 720 ? 6 : 4));
  const halfSpan = isTriple
    ? (shape === 'pike' ? 6.45 : 5.95)
    : (fiveFrame ? 4.85 : (jumpFwdHalfEntry ? 4.35 : (nFl >= 6 ? 4.65 : 3.45)));
  const toX = -halfSpan;
  const landX = halfSpan;
  const segs = [];
  const arrows = [];

  if (jumpFwdHalfEntry) {
    segs.push(phase(`${pfx}_to`, {
      role: 'entry', emphasis: 'entry', pose: 'takeoff_front', pos: [toX, 0.88, 0], pitch: 12, twist: 0, activeTwistDeg: 180,
      legsTogether: true, allowBentLegs: true, lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [toX, 0, 0] },
    }));
    segs.push(phase(`${pfx}_j180`, {
      role: 'setup', emphasis: 'setup', pos: [r2(toX + 1.15), 1.48, 0], pitch: 24, twist: 90, activeTwistDeg: 180,
      arch: 4, lSh: [164, 12, 0], rSh: [164, 12, 0], lElb: 6, rElb: 6,
      lHip: [4, 0, 0], rHip: [4, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
    }));
    arrows.push(twistArrow(1, '½', { dir: 1, radius: 0.26, labelOffset: [0, -0.96] }));
  } else {
    segs.push(phase(`${pfx}_to`, {
      role: 'entry', emphasis: 'entry', pose: 'takeoff_back', pos: [toX, 0.88, 0], pitch: -10, twist: 180,
      legsTogether: true, allowBentLegs: true, lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [toX, 0, 0] },
    }));
  }

  const flStartTw = 180;
  const endTw = flStartTw + twistDeg;
  // 7 frames on triples; 6 frames on 540° double backs & III.41 double layouts (BOTH inversions unmistakably visible, zero F1-F2 overlap!)
  const tVals = isTriple
    ? [0.09, 0.22, 0.36, 0.50, 0.64, 0.78, 0.91]
    : (is540 || fiveFrame
      ? [0.10, 0.26, 0.42, 0.59, 0.76, 0.92]
      : (nFl === 6 ? [0.14, 0.29, 0.44, 0.59, 0.74, 0.88] : [0.18, 0.42, 0.66, 0.88]));
  const shapeCfg = shape === 'tuck'
    ? { pose: 'tuck', arch: -34, lSh: [62, 10, 0], rSh: [62, 10, 0], lElb: 88, rElb: 88, lHip: [134, 0, 0], rHip: [134, 0, 0], lKnee: 138, rKnee: 138 }
    : shape === 'pike'
      ? { arch: -24, lSh: [98, 12, 0], rSh: [98, 12, 0], lElb: 8, rElb: 8, lHip: [122, 0, 0], rHip: [122, 0, 0], lKnee: 0, rKnee: 0 }
      : { pose: 'layout', arch: 6, lSh: [22, 10, 0], rSh: [22, 10, 0], lElb: 6, rElb: 6, lHip: [-4, 0, 0], rHip: [-4, 0, 0], lKnee: 0, rKnee: 0 };

  segs.push({
    type: 'ParabolicFlightSegment',
    id: `${pfx}_fl`,
    startPos: [r2(jumpFwdHalfEntry ? toX + 2.25 : toX + 0.72), 1.28, 0],
    endPos: [r2(landX - 0.62), 1.12, 0],
    apexY: isTriple ? 3.82 : (fiveFrame ? 3.62 : (nFl >= 6 ? 3.55 : 3.22)),
    direction: 'CW',
    startPitch: isTriple ? 45 : (is540 ? 10 : (fiveFrame ? 24 : 28)),
    somersaultDeg: isTriple ? 1065 : (is540 ? 745 : (fiveFrame ? 728 : 728)),
    startTwist: flStartTw,
    twistDeg,
    twistStartT: lateTwist ? 0.55 : 0.04,
    twistEndT: 0.94,
    tValues: tVals,
    legsTogether: true,
    keyPoses: tVals.map((t, i) => {
      const isTw = twistDeg > 0 && i < tVals.length - 1;
      const armFix = isTw ? twistArmOverride(shape) : {};
      if (is540 && i === 0) {
        // Rising open twisting takeoff (pitch=55°, leaning WITH backward salto!) before pulling into tucked 1st & 2nd saltos!
        return {
          t, arch: 6, lSh: [152, 12, 0], rSh: [152, 12, 0], lElb: 12, rElb: 12,
          lHip: [4, 0, 0], rHip: [4, 0, 0], lKnee: 0, rKnee: 0,
        };
      }
      if (i === tVals.length - 1) {
        return {
          t, arch: -6, lSh: shape === 'layout' ? [24, 10, 0] : [124, 12, 0], rSh: shape === 'layout' ? [24, 10, 0] : [124, 12, 0], lElb: 10, rElb: 10,
          lHip: shape === 'layout' ? [-2, 0, 0] : [22, 0, 0],
          rHip: shape === 'layout' ? [-2, 0, 0] : [22, 0, 0],
          lKnee: shape === 'tuck' ? 14 : 0, rKnee: shape === 'tuck' ? 14 : 0,
        };
      }
      return { t, ...shapeCfg, ...armFix };
    }),
  });

  segs.push(athleticFloorLand(`${pfx}_land`, landX, endTw, { pitchBase: isTriple ? 1080 : 720 }));
  arrows.push({ id: `${pfx}_rot`, type: 'swingArc', anchor: [0, isTriple ? 3.85 : (fiveFrame ? 3.65 : 3.25), 0], radius: 0.84, startDeg: 118, endDeg: 62 });
  if (twistDeg > 0) {
    const twIdx = lateTwist ? (segs.length - 2) : Math.floor(segs.length / 2);
    arrows.push(twistArrow(twIdx, labelForTurn(twistDeg), { dir: 1, radius: 0.25, labelOffset: 'auto' }));
  }

  return {
    rig: fxRig(toX - 0.55, landX + 0.55),
    camera: { yaw: 5, pitch: 0, scale: isTriple ? 50 : (fiveFrame || nFl >= 6 ? 56 : 64) },
    segments: segs,
    arrows,
  };
}

function buildFamilyF() {
  const out = {};
  const mk = (id, cfg) => { out[id] = fxSpec(id, { extends: 'fx_arabian_v3', ...cfg }); };

  mk('cop-wag-FX-4.205', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      { id: 'arabian_tucked', ...buildArabianRow('f205a', { shape: 'tuck', somersaults: 1 }) },
      { id: 'arabian_piked', ...buildArabianRow('f205b', { shape: 'pike', somersaults: 1 }) },
    ],
  });
  mk('cop-wag-FX-4.505', buildArabianRow('f505', { shape: 'tuck', somersaults: 2 }));
  mk('cop-mag-FX-III.10', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      { id: 'arabian_dbl_tuck', ...buildArabianRow('f10a', { shape: 'tuck', somersaults: 2 }) },
      { id: 'arabian_dbl_tuck_half', ...buildArabianRow('f10b', { shape: 'tuck', somersaults: 2, lateTwistDeg: 180 }) },
    ],
  });
  mk('cop-mag-FX-III.11', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      { id: 'arabian_dbl_pike', ...buildArabianRow('f11a', { shape: 'pike', somersaults: 2 }) },
      { id: 'arabian_dbl_pike_half', ...buildArabianRow('f11b', { shape: 'pike', somersaults: 2, lateTwistDeg: 180 }) },
    ],
  });
  // cop-mag-FX-III.41: All 3 CoP variations (Double back straight, Double back straight 1/2, Arabian double front straight!)
  out['cop-mag-FX-III.41'] = fxSpec('cop-mag-FX-III.41', {
    extends: 'fx_double_back_v2',
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      { id: 'dbl_back_straight', ...buildBackDoubleRow('k41a', { shape: 'layout', somersaults: 2, fiveFrame: true }) },
      { id: 'dbl_back_straight_half', ...buildBackDoubleRow('k41b', { shape: 'layout', somersaults: 2, twistDeg: 180, fiveFrame: true, lateTwist: true }) },
      { id: 'arabian_dbl_straight', ...buildArabianRow('k41c', { shape: 'layout', somersaults: 2 }) },
    ],
  });
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY G — MAG Floor Non-Spindle Circles & Flairs (3 skills, extending fx_circle_flair_v3)
// ─────────────────────────────────────────────────────────────────────────────
/** Level-shoulder hand pins for oblique horizontal supports (tan(pitch)*tan(twist) = sin(roll) -> z_y = 0!). */
function levelObliqueHandPins(x, pitchDeg, rollDeg, twistDeg, { halfSpan = 0.14, shiftX = 0 } = {}) {
  const p = (pitchDeg * Math.PI) / 180;
  const r = (rollDeg * Math.PI) / 180;
  const t = (twistDeg * Math.PI) / 180;
  // Local +Y (spine) after R_pitch(p) * R_roll(r) * R_twist(t)
  const spX = Math.sin(p) * Math.cos(r);
  const spZ = Math.sin(r);
  // Local +Z (right shoulder axis) projected to floor plane (y ≈ 0 by construction!)
  const rx = -Math.cos(p) * Math.sin(t) - Math.sin(p) * Math.sin(r) * Math.cos(t);
  const rz = Math.cos(r) * Math.cos(t);
  const rLen = Math.hypot(rx, rz) || 1;
  const ux = rx / rLen;
  const uz = rz / rLen;
  // Place hands directly under thorax (pelvisToThorax ≈ 0.42m) so both arms stand full-height straight vertical!
  const cx = x + spX * 0.42 + shiftX;
  const cz = spZ * 0.42;
  return {
    lHand: { pos: [r3(cx - ux * halfSpan), 0, r3(cz - uz * halfSpan)], flat: true, surfaceNormal: [0, 1, 0] },
    rHand: { pos: [r3(cx + ux * halfSpan), 0, r3(cz + uz * halfSpan)], flat: true, surfaceNormal: [0, 1, 0] },
  };
}

function floorCircleFront(id, x, role = 'entry') {
  // Exact level-shoulder 3/4 front support (tan(42)*tan(45)=sin(64) -> z_y=0!): full-height straight vertical arms, straight legs well above floor!
  return phase(id, {
    role, emphasis: role, pos: [x, 0.60, 0],
    pitch: 42, roll: 64, twist: 45, arch: 2, headTilt: 14,
    lSh: [78, 10, 0], rSh: [78, 10, 0], lElb: 0, rElb: 0, lHip: [-4, -2, 0], rHip: [-4, -2, 0], lKnee: 0, rKnee: 0,
    legsTogether: true, handFlat: true, straightArms: 'up',
    pins: levelObliqueHandPins(x, 42, 64, 45, { halfSpan: 0.14 }),
  });
}

function floorCircleFlankL(id, x, role = 'core') {
  return phase(id, {
    role, emphasis: role, pose: 'ph_side_flank_l', pos: [x, 0.62, 0],
    pitch: 82, roll: 0, twist: 90, hipTwist: 12, shoulderTwist: -6, arch: 4, lateralFlex: 4, headTilt: 10,
    lSh: [-80, 10, 0], rSh: [0, -52, 0], lElb: 0, rElb: 0, lHip: [4, -2, 0], rHip: [4, -2, 0], lKnee: 0, rKnee: 0,
    legsTogether: true, lHandFlat: true, rHandFlat: false, straightArms: 'up',
    pins: { lHand: { pos: [r2(x + 0.25), 0, 0], flat: true, surfaceNormal: [0, 1, 0] } },
  });
}

function floorCircleRear(id, x, role = 'core') {
  // Exact level-shoulder 3/4 rear support (tan(-42)*tan(45)=sin(-64) -> z_y=0!): straight-leg extended circle pass!
  return phase(id, {
    role, emphasis: role, pos: [x, 0.62, 0],
    pitch: -42, roll: -64, twist: 45, arch: -2, headTilt: 14,
    lSh: [-56, 12, 0], rSh: [-56, 12, 0], lElb: 0, rElb: 0, lHip: [8, -2, 0], rHip: [8, -2, 0], lKnee: 0, rKnee: 0,
    legsTogether: true, handFlat: true, straightArms: 'up',
    pins: levelObliqueHandPins(x, -42, -64, 45, { halfSpan: 0.14 }),
  });
}

function floorCircleFlankR(id, x, role = 'core') {
  return phase(id, {
    role, emphasis: role, pose: 'ph_side_flank_r', pos: [x, 0.62, 0],
    pitch: -82, roll: 0, twist: 90, hipTwist: -12, shoulderTwist: 6, arch: 4, lateralFlex: -4, headTilt: 10,
    rSh: [-80, 10, 0], lSh: [0, -52, 0], lElb: 0, rElb: 0, lHip: [4, -2, 0], rHip: [4, -2, 0], lKnee: 0, rKnee: 0,
    legsTogether: true, lHandFlat: false, rHandFlat: true, straightArms: 'up',
    pins: { rHand: { pos: [r2(x - 0.25), 0, 0], flat: true, surfaceNormal: [0, 1, 0] } },
  });
}

function floorFlairFront(id, x, role = 'entry', elevated = false) {
  return phase(id, {
    role, emphasis: role, pose: 'ph_flair_front', pos: [x, elevated ? 0.62 : 0.60, 0],
    pitch: 0, roll: elevated ? 74 : 66, twist: 90, arch: 4, headTilt: 12,
    lSh: [64, 16, 0], rSh: [64, 16, 0], lElb: 0, rElb: 0,
    lHip: [elevated ? 24 : 32, 78, 10], rHip: [elevated ? 24 : 32, 78, 10], lKnee: 0, rKnee: 0,
    legsTogether: false, handFlat: true, straightArms: 'up',
    pins: { lHand: { pos: [r2(x + 0.18), 0, 0], flat: true, surfaceNormal: [0, 1, 0] }, rHand: { pos: [r2(x - 0.18), 0, 0], flat: true, surfaceNormal: [0, 1, 0] } },
  });
}

function floorFlairFlankL(id, x, role = 'core', highKick = false) {
  return phase(id, {
    role, emphasis: role, pose: 'ph_flair_flank_l', pos: [x, 0.64, 0],
    pitch: highKick ? 104 : 74, roll: 0, twist: 90, hipTwist: 0, shoulderTwist: 0, lateralFlex: 0, arch: 4, headTilt: 10,
    lSh: [0, 74, 0], rSh: [0, -52, 0], lElb: 0, rElb: 0,
    lHip: [0, highKick ? 28 : 4, 0], rHip: [0, highKick ? 108 : 102, 0], lKnee: 0, rKnee: 0,
    legsTogether: false, lHandFlat: true, rHandFlat: false, straightArms: 'up',
    pins: { lHand: { pos: [r2(x + 0.23), 0, 0], flat: true, surfaceNormal: [0, 1, 0] } },
  });
}

function floorFlairRear(id, x, role = 'core', highSide = 'r') {
  // Elevated hips + clear lower-foot air gap above floor + high top-leg flair kick!
  const hi = [152, 40, 16];
  const lo = [46, 58, -8];
  return phase(id, {
    role, emphasis: role, pose: 'ph_flair_rear', pos: [x, 0.62, 0],
    pitch: 0, roll: -44, twist: 90, arch: -8, headTilt: 14,
    lSh: [-44, 16, 0], rSh: [-44, 16, 0], lElb: 0, rElb: 0,
    lHip: highSide === 'l' ? hi : lo, rHip: highSide === 'r' ? hi : lo, lKnee: 0, rKnee: 0,
    legsTogether: false, handFlat: true, straightArms: 'up',
    pins: { lHand: { pos: [r2(x + 0.18), 0, 0], flat: true, surfaceNormal: [0, 1, 0] }, rHand: { pos: [r2(x - 0.18), 0, 0], flat: true, surfaceNormal: [0, 1, 0] } },
  });
}

function floorFlairFlankR(id, x, role = 'core', highKick = false) {
  return phase(id, {
    role, emphasis: role, pose: 'ph_flair_flank_r', pos: [x, 0.64, 0],
    pitch: highKick ? -104 : -84, roll: 0, twist: 90, hipTwist: 0, shoulderTwist: 0, lateralFlex: 0, arch: 4, headTilt: 10,
    rSh: [0, 74, 0], lSh: [0, -52, 0], lElb: 0, rElb: 0,
    lHip: [0, highKick ? 112 : 106, 0], rHip: [0, highKick ? 38 : 28, 0], lKnee: 0, rKnee: 0,
    legsTogether: false, lHandFlat: false, rHandFlat: true, straightArms: 'up',
    pins: { rHand: { pos: [r2(x - 0.23), 0, 0], flat: true, surfaceNormal: [0, 1, 0] } },
  });
}

function floorCirclePhases(pfx, xs) {
  return [
    floorCircleFront(`${pfx}_0`, xs[0], 'entry'),
    floorCircleFlankL(`${pfx}_1`, xs[1], 'core'),
    floorCircleRear(`${pfx}_2`, xs[2], 'core'),
    floorCircleFlankR(`${pfx}_3`, xs[3], 'core'),
    floorCircleFront(`${pfx}_4`, xs[4], 'exit'),
  ];
}

function floorFlairPhases(pfx, xs, { reverseChirality = false } = {}) {
  if (reverseChirality) {
    return [
      floorFlairFront(`${pfx}_0`, xs[0], 'entry', false),
      floorFlairFlankR(`${pfx}_1`, xs[1], 'core', false),
      floorFlairRear(`${pfx}_2`, xs[2], 'core', 'l'),
      floorFlairFlankL(`${pfx}_3`, xs[3], 'core', false),
      floorFlairFront(`${pfx}_4`, xs[4], 'exit', true),
    ];
  }
  return [
    floorFlairFront(`${pfx}_0`, xs[0], 'entry', false),
    floorFlairFlankL(`${pfx}_1`, xs[1], 'core', false),
    floorFlairRear(`${pfx}_2`, xs[2], 'core', 'r'),
    floorFlairFlankR(`${pfx}_3`, xs[3], 'core', false),
    floorFlairFront(`${pfx}_4`, xs[4], 'exit', true),
  ];
}

function flankOrbitArcs(pfx, xL, xR, y = 1.72) {
  // Placed well clear ABOVE the highest vertical flair/circle toes (zero toe collision!)
  return [
    { id: `${pfx}_arc1`, type: 'swingArc', pivot: [xL, y, 0], radius: 0.40, startDeg: 142, endDeg: 38 },
    { id: `${pfx}_arc2`, type: 'swingArc', pivot: [xR, y, 0], radius: 0.40, startDeg: 142, endDeg: 38 },
  ];
}

function buildFamilyG() {
  const out = {};

  // cop-mag-FX-I.79: 1 circle or flair (2 rows, razor-flat camera.pitch = 0!)
  out['cop-mag-FX-I.79'] = fxSpec('cop-mag-FX-I.79', {
    extends: 'fx_circle_flair_v3',
    layout: { rowGapPx: 18, paddingPx: 12 },
    rows: [
      {
        id: 'fx_circle',
        rig: fxRig(-5.45, 5.45),
        camera: { yaw: 10, pitch: 0, scale: 56 },
        segments: floorCirclePhases('c79', [-4.35, -2.18, 0, 2.18, 4.35]),
        arrows: flankOrbitArcs('c79', -2.18, 2.18, 1.15),
      },
      {
        id: 'fx_flair',
        rig: fxRig(-6.05, 6.05),
        camera: { yaw: 6, pitch: 0, scale: 52 },
        segments: floorFlairPhases('f79', [-4.85, -2.42, 0, 2.42, 4.85]),
        arrows: flankOrbitArcs('f79', -2.42, 2.42, 1.76),
      },
    ],
  });

  // Shared straddle & closed handstands + chirality-matched transition frames!
  const straddleHs = (id, x, role = 'core') => phase(id, {
    role, emphasis: role, pose: 'ph_hs_straddle', pos: [x, 1.0, 0],
    pitch: -180, roll: 0, twist: 90, arch: 2, headTilt: 16,
    lSh: [176, 10, 0], rSh: [176, 10, 0], lElb: 0, rElb: 0, lHip: [12, 62, 12], rHip: [12, 62, 12], lKnee: 0, rKnee: 0,
    legsTogether: false, handFlat: true, straightArms: 'up',
    pins: { lHand: { pos: [r2(x - 0.16), 0, 0], flat: true, surfaceNormal: [0, 1, 0] }, rHand: { pos: [r2(x + 0.16), 0, 0], flat: true, surfaceNormal: [0, 1, 0] } },
  });
  // chirality='pressRight': LEFT leg low-left, RIGHT leg high-up (continues I.81 R1 F4 -> F5 smoothly!)
  // chirality='lowerLeft': LEFT leg lowering-left, RIGHT leg high-up (matches I.86 R1 F1 -> F2 -> F3 smoothly!)
  const straddleTransition = (id, x, role = 'core', { tiltSign = 1 } = {}) => phase(id, {
    role, emphasis: role, pos: [x, 0.92, 0],
    pitch: -180 + tiltSign * 22, roll: 0, twist: 90, arch: -2, headTilt: 16,
    lSh: [168, 12, 0], rSh: [168, 12, 0], lElb: 0, rElb: 0,
    lHip: [12, tiltSign > 0 ? 86 : 42, 8], rHip: [12, tiltSign > 0 ? 42 : 86, 8], lKnee: 0, rKnee: 0,
    legsTogether: false, handFlat: true, straightArms: 'up',
    pins: { lHand: { pos: [r2(x - 0.16), 0, 0], flat: true, surfaceNormal: [0, 1, 0] }, rHand: { pos: [r2(x + 0.16), 0, 0], flat: true, surfaceNormal: [0, 1, 0] } },
  });

  // cop-mag-FX-I.81: Flair to HS (6f, generous spacing, matching leg chirality!) + HS continue to flair (5f)
  out['cop-mag-FX-I.81'] = fxSpec('cop-mag-FX-I.81', {
    extends: 'fx_circle_flair_v3',
    layout: { rowGapPx: 18, paddingPx: 12 },
    rows: [
      {
        id: 'flair_to_hs',
        rig: fxRig(-7.15, 7.15),
        camera: { yaw: 6, pitch: 0, scale: 46 },
        segments: [
          floorFlairFront('f81a_0', -6.05, 'entry', false),
          floorFlairFlankR('f81a_1', -3.70, 'core', false),
          floorFlairRear('f81a_2', -1.20, 'core', 'l'),
          floorFlairFlankL('f81a_3', 1.30, 'core', true),
          straddleTransition('f81a_4', 3.75, 'core', { tiltSign: 1 }),
          straddleHs('f81a_5', 6.05, 'exit'),
        ],
        arrows: flankOrbitArcs('f81a', -3.70, 1.30, 1.82),
      },
      {
        id: 'hs_continue_flair',
        rig: fxRig(-6.25, 6.25),
        camera: { yaw: 6, pitch: 0, scale: 50 },
        segments: [
          straddleHs('f81b_0', -5.00, 'entry'),
          floorFlairFlankR('f81b_1', -2.50, 'core', false),
          floorFlairRear('f81b_2', 0.0, 'core', 'l'),
          floorFlairFlankL('f81b_3', 2.50, 'core', false),
          floorFlairFront('f81b_4', 5.00, 'exit', true),
        ],
        arrows: flankOrbitArcs('f81b', -2.50, 2.50, 1.76),
      },
    ],
  });

  // cop-mag-FX-I.86: Lower from HS to flair (straddle HS -> matched chirality) OR circle (closed HS -> closed lowering!)
  out['cop-mag-FX-I.86'] = fxSpec('cop-mag-FX-I.86', {
    extends: 'fx_circle_flair_v3',
    layout: { rowGapPx: 18, paddingPx: 12 },
    rows: [
      {
        id: 'hs_lower_flair',
        rig: fxRig(-7.25, 7.25),
        camera: { yaw: 6, pitch: 0, scale: 46 },
        segments: [
          straddleHs('f86a_0', -6.10, 'entry'),
          // Tilt hips LEFT (-1) smoothly into F3 floorFlairFlankL (hips LEFT), and highKick F5 into clean vertical sweep!
          straddleTransition('f86a_1', -3.70, 'setup', { tiltSign: -1 }),
          floorFlairFlankL('f86a_2', -1.25, 'core', false),
          floorFlairRear('f86a_3', 1.25, 'core', 'r'),
          floorFlairFlankR('f86a_4', 3.65, 'core', true),
          floorFlairFront('f86a_5', 6.10, 'exit', true),
        ],
        arrows: flankOrbitArcs('f86a', -1.25, 3.65, 1.78),
      },
      {
        id: 'hs_lower_circle',
        rig: fxRig(-6.85, 6.85),
        camera: { yaw: 10, pitch: 0, scale: 48 },
        segments: [
          floorHandstand('f86b_0', -5.75, 90, { pitch: -180, legsTogether: true, extra: { role: 'entry', emphasis: 'entry' } }),
          phase('f86b_1', {
            role: 'setup', emphasis: 'setup', pos: [-3.55, 0.90, 0],
            pitch: 138, roll: 0, twist: 90, arch: 4, headTilt: 16,
            lSh: [148, 12, 0], rSh: [148, 12, 0], lElb: 0, rElb: 0, lHip: [12, 0, 0], rHip: [12, 0, 0], lKnee: 0, rKnee: 0,
            legsTogether: true, handFlat: true, straightArms: 'up',
            pins: { lHand: { pos: [-3.71, 0, 0], flat: true, surfaceNormal: [0, 1, 0] }, rHand: { pos: [-3.39, 0, 0], flat: true, surfaceNormal: [0, 1, 0] } },
          }),
          floorCircleFlankL('f86b_2', -1.20, 'core'),
          floorCircleRear('f86b_3', 1.15, 'core'),
          floorCircleFlankR('f86b_4', 3.45, 'core'),
          floorCircleFront('f86b_5', 5.75, 'exit'),
        ],
        arrows: flankOrbitArcs('f86b', -1.20, 3.45, 1.15),
      },
    ],
  });

  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY H — MAG Floor Russian Wendeswings (3 skills, extending fx_russian_v3)
// ─────────────────────────────────────────────────────────────────────────────
function russianQuarterPhase(pfx, x, q, isFirst, isLast, activeTw) {
  const mod = q % 4;
  const baseTw = -q * 90;
  const role = isFirst ? 'entry' : (isLast ? 'exit' : 'core');
  if (mod === 0) {
    // Head RIGHT, flat horizontal belly-down front support well above floor
    return phase(`${pfx}_${q}`, {
      role, emphasis: role, pose: 'ph_cross_front', pos: [x, 0.58, 0],
      pitch: 84, roll: 0, twist: baseTw, ...activeTw, arch: -2, headTilt: 14,
      lSh: [84, 10, 0], rSh: [84, 10, 0], lElb: 0, rElb: 0, lHip: [0, -2, 0], rHip: [0, -2, 0], lKnee: 0, rKnee: 0,
      legsTogether: true, handFlat: true, straightArms: 'up',
      pins: { lHand: { pos: [r2(x + 0.24), 0, -0.14], flat: true, surfaceNormal: [0, 1, 0] }, rHand: { pos: [r2(x + 0.24), 0, 0.14], flat: true, surfaceNormal: [0, 1, 0] } },
    });
  }
  if (mod === 1) {
    // Exact near-horizontal level-shoulder 3/4 oblique pass (pitch=56, roll=-74, tw=-33 -> tan(56)*tan(-33)=sin(-74), spine.y=0.15, step=-147° <= 150°!)
    const tw = baseTw + 57;
    return phase(`${pfx}_${q}`, {
      role, emphasis: role, pos: [x, 0.56, 0],
      pitch: 56, roll: -74, twist: tw, ...activeTw, arch: -2, headTilt: 14,
      lSh: [84, 10, 0], rSh: [84, 10, 0], lElb: 0, rElb: 0, lHip: [0, -2, 0], rHip: [0, -2, 0], lKnee: 0, rKnee: 0,
      legsTogether: true, handFlat: true, straightArms: 'up',
      pins: levelObliqueHandPins(x, 56, -74, tw, { halfSpan: 0.14 }),
    });
  }
  if (mod === 2) {
    // Head LEFT, flat horizontal belly-down front support well above floor
    return phase(`${pfx}_${q}`, {
      role, emphasis: role, pose: 'ph_cross_front_l', pos: [x, 0.58, 0],
      pitch: -84, roll: 0, twist: baseTw, ...activeTw, arch: -2, headTilt: 14,
      lSh: [84, 10, 0], rSh: [84, 10, 0], lElb: 0, rElb: 0, lHip: [0, -2, 0], rHip: [0, -2, 0], lKnee: 0, rKnee: 0,
      legsTogether: true, handFlat: true, straightArms: 'up',
      pins: { lHand: { pos: [r2(x - 0.24), 0, 0.14], flat: true, surfaceNormal: [0, 1, 0] }, rHand: { pos: [r2(x - 0.24), 0, -0.14], flat: true, surfaceNormal: [0, 1, 0] } },
    });
  }
  // mod === 3: Exact near-horizontal level-shoulder 3/4 oblique pass (pitch=-56, roll=74, tw=baseTw+57, step=-147° <= 150°!)
  const tw = baseTw + 57;
  return phase(`${pfx}_${q}`, {
    role, emphasis: role, pos: [x, 0.56, 0],
    pitch: -56, roll: 74, twist: tw, ...activeTw, arch: -2, headTilt: 14,
    lSh: [84, 10, 0], rSh: [84, 10, 0], lElb: 0, rElb: 0, lHip: [0, -2, 0], rHip: [0, -2, 0], lKnee: 0, rKnee: 0,
    legsTogether: true, handFlat: true, straightArms: 'up',
    pins: levelObliqueHandPins(x, -56, 74, tw, { halfSpan: 0.14 }),
  });
}

function buildFxRussianSlice(pfx, qStart, qEnd, totalDeg, { milestones = [], tight = false } = {}) {
  const count = qEnd - qStart + 1;
  const stepX = tight ? (count <= 4 ? 1.72 : 1.78) : (count >= 7 ? 1.84 : (count >= 6 ? 1.90 : 1.96));
  const startX = -((count - 1) * stepX) / 2;
  const xs = Array.from({ length: count }, (_, i) => r2(startX + i * stepX));
  const activeTw = { activeTwistDeg: -totalDeg };
  const segs = xs.map((x, i) => russianQuarterPhase(pfx, x, qStart + i, i === 0, i === count - 1, activeTw));
  const arrows = [];
  for (const ms of milestones) {
    const x = xs[ms.idx];
    arrows.push(
      { id: `${pfx}_orb_${ms.idx}`, type: 'swingArc', pivot: [x, 1.18, 0], radius: 0.42, startDeg: 148, endDeg: 32 },
      { id: `${pfx}_lbl_${ms.idx}`, type: 'holdBadge', pos: [x, 0, 0], offset: [0, -0.32, 0], text: ms.label },
    );
  }
  const padX = tight ? 0.96 : 1.15;
  return {
    rig: fxRig(xs[0] - padX, xs[xs.length - 1] + padX),
    camera: { yaw: 5, pitch: 0, scale: tight ? 72 : (count >= 7 ? 52 : (count >= 6 ? 58 : 66)) },
    segments: segs,
    arrows,
  };
}

function buildFamilyH() {
  return {
    // cop-mag-FX-I.103: 360° (5f, 1/1 at F5!) or 540° (7f, 1/1 at F5 & 1½ at F7!)
    'cop-mag-FX-I.103': fxSpec('cop-mag-FX-I.103', {
      extends: 'fx_russian_v3',
      layout: { rowGapPx: 14, paddingPx: 10 },
      rows: [
        { id: 'ru_360', ...buildFxRussianSlice('h103a', 0, 4, 360, { milestones: [{ idx: 4, label: '1/1' }] }) },
        { id: 'ru_540', ...buildFxRussianSlice('h103b', 0, 6, 540, { milestones: [{ idx: 4, label: '1/1' }, { idx: 6, label: '1½' }] }) },
      ],
    }),
    // cop-mag-FX-I.104: Continuous 900° (exact 5f [q=0..4 ending 1/1] + 6f [q=5..10 marking 2/1 at F4 & 2½ at F6] = 11f!)
    'cop-mag-FX-I.104': fxSpec('cop-mag-FX-I.104', {
      extends: 'fx_russian_v3',
      layout: { rowGapPx: 14, paddingPx: 10 },
      rows: [
        { id: 'ru_900_r1', ...buildFxRussianSlice('h104a', 0, 4, 900, { milestones: [{ idx: 4, label: '1/1' }] }) },
        { id: 'ru_900_r2', ...buildFxRussianSlice('h104b', 5, 10, 900, { milestones: [{ idx: 3, label: '2/1' }, { idx: 5, label: '2½' }] }) },
      ],
    }),
    // cop-mag-FX-I.105: Continuous 1080°+ (5f + 4f + 4f, tight margins + crisp scale + badges at exact 360°/720°/1080° completions!)
    'cop-mag-FX-I.105': fxSpec('cop-mag-FX-I.105', {
      extends: 'fx_russian_v3',
      layout: { rowGapPx: 10, paddingPx: 8 },
      rows: [
        { id: 'ru_1080_r1', ...buildFxRussianSlice('h105a', 0, 4, 1080, { milestones: [{ idx: 4, label: '1/1' }], tight: true }) },
        { id: 'ru_1080_r2', ...buildFxRussianSlice('h105b', 5, 8, 1080, { milestones: [{ idx: 3, label: '2/1' }], tight: true }) },
        { id: 'ru_1080_r3', ...buildFxRussianSlice('h105c', 9, 12, 1080, { milestones: [{ idx: 3, label: '3/1+' }], tight: true }) },
      ],
    }),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY I — MAG Floor Strength Holds, Presses to HS / Japanese HS, Splits & Scales (12 skills, extending fx_hold_v3)
// ─────────────────────────────────────────────────────────────────────────────
function floorMannaPose(id, x) {
  // Exact horizontal Manna: pitch=-102 + lHip=168 -> -90+102+168 = +180° DEAD HORIZONTAL LEFT above unobstructed head!
  return phase(id, {
    role: 'hold', emphasis: 'static', pose: 'manna', pos: [x, 0.56, 0],
    pitch: -102, twist: 0, arch: 6, headTilt: 24,
    lSh: [-100, 10, 0], rSh: [-100, 10, 0], lElb: 0, rElb: 0,
    lHip: [168, 0, 0], rHip: [168, 0, 0], lKnee: 0, rKnee: 0,
    legsTogether: true, handFlat: true, straightArms: 'up',
    pins: { lHand: { pos: [x, 0, -0.14], flat: true, surfaceNormal: [0, 1, 0] }, rHand: { pos: [x, 0, 0.14], flat: true, surfaceNormal: [0, 1, 0] } },
  });
}

function floorVSitPose(id, x, role = 'hold') {
  return phase(id, {
    role, emphasis: role === 'hold' ? 'static' : role, pose: 'v_sit', pos: [x, 0.30, 0],
    pitch: -36, twist: 0, arch: 4, headTilt: -18,
    lSh: [32, 10, 0], rSh: [32, 10, 0], lElb: 0, rElb: 0,
    lHip: [148, 0, 0], rHip: [148, 0, 0], lKnee: 0, rKnee: 0,
    legsTogether: true, handFlat: true, straightArms: 'up',
    pins: { lHand: { pos: [x, 0, -0.14], flat: true, surfaceNormal: [0, 1, 0] }, rHand: { pos: [x, 0, 0.14], flat: true, surfaceNormal: [0, 1, 0] } },
  });
}

function floorPassThroughPose(id, x, { tucked = false } = {}) {
  // True CoP horizontal-torso shoot-through: torso horizontal at shoulder height (y=0.52), arms vertical under thorax (x+0.42),
  // hips flexed 172° so straight (I.9) or compressed-tuck (I.10) legs hover ~45cm HIGH ABOVE floor!
  return phase(id, {
    role: 'setup', emphasis: 'setup', pos: [x, 0.52, 0],
    pitch: 84, twist: 0, arch: -14, headTilt: 14,
    lSh: [84, 12, 0], rSh: [84, 12, 0], lElb: 0, rElb: 0,
    lHip: tucked ? [168, 0, 0] : [172, 0, 0], rHip: tucked ? [168, 0, 0] : [172, 0, 0],
    lKnee: tucked ? 78 : 0, rKnee: tucked ? 78 : 0, allowBentLegs: tucked,
    legsTogether: true, handFlat: true, straightArms: 'up',
    pins: { lHand: { pos: [r2(x + 0.42), 0, -0.14], flat: true, surfaceNormal: [0, 1, 0] }, rHand: { pos: [r2(x + 0.42), 0, 0.14], flat: true, surfaceNormal: [0, 1, 0] } },
  });
}

function floorPlanchePose(id, x, { straddle = false, swallow = false, twist = 0 } = {}) {
  const tw = twist;
  const rad = (tw * Math.PI) / 180;
  const hSpan = swallow ? 0.34 : 0.12;
  const hx = r2(x + (swallow ? -0.10 : 0.10));
  return phase(id, {
    role: 'hold', emphasis: 'static', pose: swallow ? 'maltese' : 'planche',
    pos: [x, swallow ? 0.24 : 0.52, 0],
    pitch: 88, twist: tw, arch: swallow ? 2 : -4, headTilt: 18,
    lSh: swallow ? [32, 54, 0] : [52, 10, 0], rSh: swallow ? [32, 54, 0] : [52, 10, 0],
    lElb: 0, rElb: 0,
    lHip: straddle ? [-4, 54, 0] : [-2, 0, 0], rHip: straddle ? [-4, 54, 0] : [-2, 0, 0],
    lKnee: 0, rKnee: 0, legsTogether: !straddle, facing: 'prone',
    handFlat: true, straightArms: swallow ? [0.76, 0.65, 0] : [0.46, 0.88, 0],
    pins: {
      lHand: { pos: [r3(hx - Math.sin(rad) * hSpan), 0, r3(-Math.cos(rad) * hSpan)], flat: true, surfaceNormal: [0, 1, 0] },
      rHand: { pos: [r3(hx + Math.sin(rad) * hSpan), 0, r3(Math.cos(rad) * hSpan)], flat: true, surfaceNormal: [0, 1, 0] },
    },
  });
}

function japaneseStraddleFold(id, x) {
  return phase(id, {
    role: 'entry', emphasis: 'entry', pos: [x, 0.58, 0], pitch: -180, roll: -46, twist: 90,
    arch: -10, headTilt: 14, lSh: [142, 34, 0], rSh: [142, 34, 0], lElb: 0, rElb: 0,
    lHip: [108, 42, 0], rHip: [108, 42, 0], lKnee: 0, rKnee: 0,
    legsTogether: false, handFlat: true, straightArms: 'up',
    pins: { lHand: { pos: [r2(x - 0.34), 0, 0], flat: true, surfaceNormal: [0, 1, 0] }, rHand: { pos: [r2(x + 0.34), 0, 0], flat: true, surfaceNormal: [0, 1, 0] } },
  });
}

function japaneseWidePressMid(id, x) {
  return phase(id, {
    role: 'core', emphasis: 'core', pos: [x, 0.64, 0], pitch: -180, roll: -18, twist: 90,
    arch: -4, headTilt: 18, lSh: [146, 38, 0], rSh: [146, 38, 0], lElb: 0, rElb: 0,
    lHip: [12, 84, 8], rHip: [12, 84, 8], lKnee: 0, rKnee: 0,
    legsTogether: false, handFlat: true, straightArms: 'up',
    pins: { lHand: { pos: [r2(x - 0.38), 0, 0], flat: true, surfaceNormal: [0, 1, 0] }, rHand: { pos: [r2(x + 0.38), 0, 0], flat: true, surfaceNormal: [0, 1, 0] } },
  });
}

function pressToHsTail(pfx, xs, { straddle = true, japanese = false, bentArm = false, horizPress = false } = {}) {
  if (japanese) {
    return [
      japaneseWidePressMid(`${pfx}_jp1`, xs[0]),
      floorHandstand(`${pfx}_jphs`, xs[1], 90, { wideArms: true, extra: { role: 'hold', emphasis: 'static' } }),
    ];
  }
  const segs = [];
  if (xs.length >= 3) {
    // When horizPress=true (I.9/I.10), p1 is a steep ~55° inverted-V early pike lift (clearly distinct from p2's 90° horizontal press!)
    const p1Pitch = bentArm ? 116 : (horizPress ? 136 : 168);
    const p1Hip = bentArm ? 0 : (horizPress ? 114 : 92);
    segs.push(phase(`${pfx}_p1`, {
      role: 'core', emphasis: 'core', pos: [xs[0], bentArm ? 0.56 : (horizPress ? 0.86 : 0.94), 0],
      pitch: p1Pitch, twist: 0, arch: -8, headTilt: 16,
      lSh: bentArm ? [64, 16, 0] : [p1Pitch, 8, 0], rSh: bentArm ? [64, 16, 0] : [p1Pitch, 8, 0],
      lElb: bentArm ? 86 : 0, rElb: bentArm ? 86 : 0, allowBentArms: bentArm,
      lHip: bentArm ? [0, 0, 0] : (straddle ? [p1Hip, 44, 0] : [p1Hip, 0, 0]),
      rHip: bentArm ? [0, 0, 0] : (straddle ? [p1Hip, 44, 0] : [p1Hip, 0, 0]),
      lKnee: 0, rKnee: 0, legsTogether: !straddle, handFlat: true,
      ...(bentArm ? {} : { straightArms: 'up' }),
      pins: floorHandPins(r2(xs[0] + (horizPress ? 0.14 : 0)), 0, { pitch: p1Pitch, halfSpan: 0.11 }),
    }));
  }
  const p2X = xs[xs.length - 2];
  const p2Hip = bentArm ? 0 : (horizPress ? 84 : 46);
  segs.push(phase(`${pfx}_p2`, {
    role: 'core', emphasis: 'core', pos: [p2X, bentArm ? 0.78 : 0.96, 0],
    pitch: bentArm ? 154 : 174, twist: 0, arch: 0, headTilt: 18,
    lSh: [172, 8, 0], rSh: [172, 8, 0], lElb: bentArm ? 42 : 0, rElb: bentArm ? 42 : 0, allowBentArms: bentArm,
    lHip: straddle && !bentArm ? [p2Hip, 46, 0] : [p2Hip, 0, 0],
    rHip: straddle && !bentArm ? [p2Hip, 46, 0] : [p2Hip, 0, 0],
    lKnee: 0, rKnee: 0, legsTogether: !straddle || bentArm, handFlat: true,
    ...(bentArm ? {} : { straightArms: 'up' }),
    pins: floorHandPins(p2X, 0, { pitch: bentArm ? 154 : 174, halfSpan: 0.11 }),
  }));
  segs.push(floorHandstand(`${pfx}_hs`, xs[xs.length - 1], 0, { extra: { role: 'hold', emphasis: 'static' } }));
  return segs;
}

function buildFamilyI() {
  const out = {};

  // cop-mag-FX-I.3: V-sit with legs horizontal (Manna 2s) — razor-flat pitch=0!
  out['cop-mag-FX-I.3'] = fxSpec('cop-mag-FX-I.3', {
    isStatic: true,
    extends: 'fx_hold_v3',
    rig: fxRig(-1.15, 1.15),
    camera: { yaw: 6, pitch: 0, scale: 112 },
    segments: [floorMannaPose('manna_hold', 0)],
    arrows: [holdBadgeAt(0, '2s', -0.24)],
  });

  // cop-mag-FX-I.8: Piked straight-arm OR straight bent-arm press to HS (wide R1 spacing -> zero F1-F2 overlap!)
  out['cop-mag-FX-I.8'] = fxSpec('cop-mag-FX-I.8', {
    isStatic: true,
    extends: 'fx_hold_v3',
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'piked_straight_arm_press',
        rig: fxRig(-3.25, 3.25),
        camera: { yaw: 6, pitch: 0, scale: 72 },
        segments: [
          phase('p8a_0', {
            role: 'entry', pos: [-2.60, 0.88, 0], pitch: 116, twist: 0, arch: -14, headTilt: 12,
            lSh: [116, 8, 0], rSh: [116, 8, 0], lElb: 0, rElb: 0, lHip: [116, 0, 0], rHip: [116, 0, 0], lKnee: 0, rKnee: 0,
            legsTogether: true, lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [-2.60, 0, 0] },
          }),
          ...pressToHsTail('p8a', [-0.72, 0.92, 2.55], { straddle: false }),
        ],
        arrows: [
          holdBadgeAt(2.55),
          { id: 'p8a_up', type: 'flightArc', fromPos: [-1.18, 1.24, 0], toPos: [-0.88, 1.78, 0], lift: 0.04, dashed: false, trimStart: 2, trimEnd: 2 },
        ],
      },
      {
        id: 'straight_bent_arm_press',
        rig: fxRig(-2.55, 2.55),
        camera: { yaw: 6, pitch: 0, scale: 78 },
        segments: pressToHsTail('p8b', [-1.80, 0.0, 1.80], { straddle: false, bentArm: true }),
        arrows: [
          holdBadgeAt(1.80),
          { id: 'p8b_up', type: 'flightArc', fromPos: [-1.95, 0.92, 0], toPos: [-1.52, 1.56, 0], lift: 0.04, dashed: false, trimStart: 2, trimEnd: 2 },
        ],
      },
    ],
  });

  // cop-mag-FX-I.9: V-sit (2 s.) and press to handstand (2 s.) — 5f, razor-flat pitch=0, suspended shoot-through!
  out['cop-mag-FX-I.9'] = fxSpec('cop-mag-FX-I.9', {
    isStatic: true,
    extends: 'fx_hold_v3',
    rig: fxRig(-3.85, 3.85),
    camera: { yaw: 8, pitch: 0, scale: 66 },
    segments: [
      floorVSitPose('i9_vsit', -3.05, 'hold'),
      floorPassThroughPose('i9_pass', -1.52),
      ...pressToHsTail('i9', [0.0, 1.52, 3.05], { straddle: false, horizPress: true }),
    ],
    arrows: [holdBadgeAt(-3.05), holdBadgeAt(3.05)],
  });

  // cop-mag-FX-I.10: Manna (2 s.) and press to handstand (2 s.) — 6f, crisp tucked swing-through on F3 with hands flush ON floor!
  out['cop-mag-FX-I.10'] = fxSpec('cop-mag-FX-I.10', {
    isStatic: true,
    extends: 'fx_hold_v3',
    rig: fxRig(-4.65, 4.65),
    camera: { yaw: 8, pitch: 0, scale: 60 },
    segments: [
      floorMannaPose('i10_manna', -3.80),
      floorVSitPose('i10_vsit', -2.28, 'setup'),
      phase('i10_pass', {
        role: 'setup', emphasis: 'setup', pos: [-0.76, 0.68, 0],
        pitch: 118, twist: 0, arch: -18, headTilt: 14,
        lSh: [118, 10, 0], rSh: [118, 10, 0], lElb: 0, rElb: 0,
        lHip: [128, 0, 0], rHip: [128, 0, 0], lKnee: 124, rKnee: 124, allowBentLegs: true,
        legsTogether: true, handFlat: true, straightArms: 'up',
        pins: floorHandPins(-0.56, 0, { pitch: 118, halfSpan: 0.12 }),
      }),
      ...pressToHsTail('i10', [0.76, 2.28, 3.80], { straddle: false, horizPress: true }),
    ],
    arrows: [holdBadgeAt(-3.80), holdBadgeAt(3.80)],
  });

  // cop-mag-FX-I.14: Press from split, straddled L-sit, or front support (2 s.) — straight-leg horizontal press, clear 3/4 straddled L-sit!
  out['cop-mag-FX-I.14'] = fxSpec('cop-mag-FX-I.14', {
    isStatic: true,
    extends: 'fx_hold_v3',
    layout: { rowGapPx: 14, paddingPx: 12 },
    rows: [
      {
        id: 'press_from_split',
        rig: fxRig(-3.25, 3.25),
        camera: { yaw: 12, pitch: 0, scale: 70 },
        segments: [
          floorSplitSit('i14a_0', -2.45, 0, { handsOnFloor: true, extra: { role: 'entry' } }),
          phase('i14a_1', {
            role: 'setup', pos: [-0.82, 0.74, 0], pitch: 124, twist: 0, arch: -10, headTilt: 14,
            lSh: [124, 10, 0], rSh: [124, 10, 0], lElb: 0, rElb: 0, lHip: [96, 36, 0], rHip: [96, 36, 0], lKnee: 0, rKnee: 0,
            handFlat: true, straightArms: 'up', pins: floorHandPins(-0.78, 0, { pitch: 124, halfSpan: 0.12 }),
          }),
          ...pressToHsTail('i14a', [0.82, 2.45], { straddle: false, horizPress: true }),
        ],
        arrows: [holdBadgeAt(2.45)],
      },
      {
        id: 'press_from_straddle_lsit',
        rig: fxRig(-3.25, 3.25),
        camera: { yaw: 18, pitch: 0, scale: 70 },
        segments: [
          // Clearly elevated off-floor straddled L-sit (butt & heels high above floor line!)
          phase('i14b_0', {
            role: 'entry', pose: 'l_sit', pos: [-2.45, 0.50, 0], pitch: -10, twist: 22, arch: -4,
            lSh: [-8, 14, 0], rSh: [-8, 14, 0], lElb: 0, rElb: 0, lHip: [104, 34, 0], rHip: [104, 34, 0], lKnee: 0, rKnee: 0,
            legsTogether: false, handFlat: true, straightArms: 'up', pins: floorHandPins(-2.45, 22, { pitch: -10, halfSpan: 0.14 }),
          }),
          // High-hip lifted straddle press transition (hips up near shoulder height, smooth step into 90° press!)
          phase('i14b_1', {
            role: 'setup', pos: [-0.82, 0.80, 0], pitch: 122, twist: 14, arch: -10, headTilt: 14,
            lSh: [122, 12, 0], rSh: [122, 12, 0], lElb: 0, rElb: 0, lHip: [108, 46, 0], rHip: [108, 46, 0], lKnee: 0, rKnee: 0,
            legsTogether: false, handFlat: true, straightArms: 'up', pins: floorHandPins(-0.74, 14, { pitch: 122, halfSpan: 0.14 }),
          }),
          ...pressToHsTail('i14b', [0.82, 2.45], { straddle: false, horizPress: true }),
        ],
        arrows: [holdBadgeAt(2.45)],
      },
      {
        id: 'press_from_front_support',
        rig: fxRig(-3.25, 3.25),
        camera: { yaw: 12, pitch: 0, scale: 70 },
        segments: [
          phase('i14c_0', {
            role: 'entry', pos: [-2.45, 0.50, 0], pitch: 66, twist: 0, arch: 4, headTilt: 16,
            lSh: [66, 10, 0], rSh: [66, 10, 0], lElb: 0, rElb: 0, lHip: [-2, 0, 0], rHip: [-2, 0, 0], lKnee: 0, rKnee: 0,
            legsTogether: true, handFlat: true, straightArms: 'up', pins: floorHandPins(-2.12, 0, { pitch: 66 }),
          }),
          phase('i14c_1', {
            role: 'setup', pos: [-0.82, 0.84, 0], pitch: 132, twist: 0, arch: -14, headTilt: 12,
            lSh: [132, 8, 0], rSh: [132, 8, 0], lElb: 0, rElb: 0, lHip: [122, 0, 0], rHip: [122, 0, 0], lKnee: 0, rKnee: 0,
            legsTogether: true, handFlat: true, straightArms: 'up', pins: floorHandPins(-0.78, 0, { pitch: 132, halfSpan: 0.12 }),
          }),
          ...pressToHsTail('i14c', [0.82, 2.45], { straddle: false, horizPress: true }),
        ],
        arrows: [holdBadgeAt(2.45)],
      },
    ],
  });

  // cop-mag-FX-I.20: Press or lower or swing to Japanese handstand (PASS in R2! Kept razor-flat pitch=0)
  out['cop-mag-FX-I.20'] = fxSpec('cop-mag-FX-I.20', {
    isStatic: true,
    extends: 'fx_hold_v3',
    layout: { rowGapPx: 18, paddingPx: 12 },
    rows: [
      {
        id: 'press_japanese_hs',
        rig: fxRig(-2.85, 2.85),
        camera: { yaw: 4, pitch: 0, scale: 76 },
        segments: [
          japaneseStraddleFold('i20a_0', -1.95),
          ...pressToHsTail('i20a', [0.0, 1.95], { japanese: true }),
        ],
        arrows: [holdBadgeAt(1.95)],
      },
      {
        id: 'swing_japanese_hs',
        rig: fxRig(-3.45, 3.45),
        camera: { yaw: 5, pitch: 0, scale: 70 },
        segments: [
          phase('i20b_0', {
            role: 'entry', pos: [-2.60, 0.14, 0], pitch: -10, twist: 180, arch: -8,
            lSh: [112, 14, 0], rSh: [112, 14, 0], lElb: 84, rElb: 84, allowBentArms: true,
            lHip: [96, 0, 0], rHip: [96, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true,
          }),
          phase('i20b_1', {
            role: 'setup', pos: [-0.95, 0.22, 0], pitch: 108, twist: 180, arch: -14, headTilt: -16,
            lSh: [148, 12, 0], rSh: [148, 12, 0], lElb: 64, rElb: 64, allowBentArms: true,
            lHip: [112, 0, 0], rHip: [112, 0, 0], lKnee: 0, rKnee: 0, legsTogether: true, handFlat: true,
            pins: {
              lHand: { pos: [-0.48, 0, 0.12], flat: true, surfaceNormal: [0, 1, 0], pole: [-0.52, 0.48, 0.14] },
              rHand: { pos: [-0.48, 0, -0.12], flat: true, surfaceNormal: [0, 1, 0], pole: [-0.52, 0.48, -0.14] },
            },
          }),
          floorHandstand('i20b_2', 0.85, 145, { extra: { role: 'core', emphasis: 'core' } }),
          floorHandstand('i20b_3', 2.55, 84, { wideArms: true, extra: { role: 'hold', emphasis: 'static' } }),
        ],
        arrows: [holdBadgeAt(2.55)],
      },
    ],
  });

  // cop-mag-FX-I.21: From split, press to Japanese handstand — extend left floor line cleanly past F1 left toe!
  out['cop-mag-FX-I.21'] = fxSpec('cop-mag-FX-I.21', {
    isStatic: true,
    extends: 'fx_hold_v3',
    rig: fxRig(-4.15, 3.85),
    camera: { yaw: 4, pitch: 0, scale: 66 },
    segments: [
      floorSplitSit('i21_0', -2.85, 90, { sideSplit: true, handsOnFloor: false, extra: { role: 'entry' } }),
      japaneseStraddleFold('i21_1', -0.95),
      ...pressToHsTail('i21', [0.95, 2.85], { japanese: true }),
    ],
    arrows: [holdBadgeAt(2.85)],
  });

  // cop-mag-FX-I.32: From straddled planche (2 s.), press to HS (2 s.) — twist=0 + camera.yaw=18, pitch=0 (razor-flat floor, straight arms, unmistakable wide straddle!)
  out['cop-mag-FX-I.32'] = fxSpec('cop-mag-FX-I.32', {
    isStatic: true,
    extends: 'fx_hold_v3',
    rig: fxRig(-3.45, 3.45),
    camera: { yaw: 20, pitch: 0, scale: 70 },
    segments: [
      floorPlanchePose('i32_0', -2.55, { straddle: true, twist: 0 }),
      phase('i32_1', {
        role: 'core', pos: [-0.85, 0.76, 0], pitch: 124, twist: 0, arch: -2, headTilt: 18,
        lSh: [124, 10, 0], rSh: [124, 10, 0], lElb: 0, rElb: 0, lHip: [-4, 48, 0], rHip: [-4, 48, 0], lKnee: 0, rKnee: 0,
        handFlat: true, straightArms: 'up', pins: floorHandPins(-0.85, 0, { pitch: 124 }),
      }),
      phase('i32_2', {
        role: 'core', pos: [0.85, 0.92, 0], pitch: 158, twist: 0, arch: 0, headTilt: 18,
        lSh: [158, 8, 0], rSh: [158, 8, 0], lElb: 0, rElb: 0, lHip: [0, 28, 0], rHip: [0, 28, 0], lKnee: 0, rKnee: 0,
        handFlat: true, straightArms: 'up', pins: floorHandPins(0.85, 0, { pitch: 158 }),
      }),
      floorHandstand('i32_3', 2.55, 0, { extra: { role: 'hold', emphasis: 'static' } }),
    ],
    arrows: [holdBadgeAt(-2.45), holdBadgeAt(2.55)],
  });

  // cop-mag-FX-I.34: Planche (2 s.) press to HS / Swallow (2 s.) press to Japanese HS — razor-flat pitch=0!
  out['cop-mag-FX-I.34'] = fxSpec('cop-mag-FX-I.34', {
    isStatic: true,
    extends: 'fx_hold_v3',
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      {
        id: 'planche_press_hs',
        rig: fxRig(-3.05, 3.05),
        camera: { yaw: 8, pitch: 0, scale: 72 },
        segments: [
          floorPlanchePose('i34a_0', -2.25),
          phase('i34a_1', {
            role: 'core', pos: [-0.72, 0.72, 0], pitch: 126, twist: 0, arch: -2, headTilt: 18,
            lSh: [126, 10, 0], rSh: [126, 10, 0], lElb: 0, rElb: 0, lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0,
            legsTogether: true, handFlat: true, straightArms: 'up', pins: floorHandPins(-0.72, 0, { pitch: 126 }),
          }),
          phase('i34a_2', {
            role: 'core', pos: [0.78, 0.92, 0], pitch: 158, twist: 0, arch: 0, headTilt: 18,
            lSh: [158, 8, 0], rSh: [158, 8, 0], lElb: 0, rElb: 0, lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0,
            legsTogether: true, handFlat: true, straightArms: 'up', pins: floorHandPins(0.78, 0, { pitch: 158 }),
          }),
          floorHandstand('i34a_3', 2.25, 0, { extra: { role: 'hold', emphasis: 'static' } }),
        ],
        arrows: [holdBadgeAt(-2.15), holdBadgeAt(2.25)],
      },
      {
        id: 'swallow_press_jp_hs',
        rig: fxRig(-4.25, 4.25),
        camera: { yaw: 8, pitch: 0, scale: 62 },
        segments: [
          // 3/4 oblique (twist=44) shows unmistakably wide Swallow/Japanese arms throughout F1-F4, plus matching F4 = F5 Japanese HS with both 2s badges!
          floorPlanchePose('i34b_0', -3.25, { swallow: true, twist: 44 }),
          phase('i34b_1', {
            role: 'core', pos: [-1.58, 0.54, 0], pitch: 126, twist: 44, arch: -2, headTilt: 18,
            lSh: [112, 44, 0], rSh: [112, 44, 0], lElb: 0, rElb: 0, lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0,
            legsTogether: true, handFlat: true, straightArms: 'up', pins: floorHandPins(-1.58, 44, { pitch: 126, halfSpan: 0.38 }),
          }),
          phase('i34b_2', {
            role: 'core', pos: [-0.02, 0.72, 0], pitch: 156, twist: 44, arch: 0, headTilt: 18,
            lSh: [140, 44, 0], rSh: [140, 44, 0], lElb: 0, rElb: 0, lHip: [0, 0, 0], rHip: [0, 0, 0], lKnee: 0, rKnee: 0,
            legsTogether: true, handFlat: true, straightArms: 'up', pins: floorHandPins(-0.02, 44, { pitch: 156, halfSpan: 0.42 }),
          }),
          floorHandstand('i34b_3', 1.48, 44, { wideArms: true, extra: { role: 'hold', emphasis: 'static' } }),
          floorHandstand('i34b_4', 3.25, 88, { wideArms: true, extra: { role: 'hold', emphasis: 'static' } }),
        ],
        arrows: [
          holdBadgeAt(-3.25),
          holdBadgeAt(1.48),
          holdBadgeAt(3.25),
          { id: 'i34b_eq', type: 'holdBadge', pos: [2.36, 0.88, 0], offset: [0, 0, 0], text: '=' },
        ],
      },
    ],
  });

  // cop-mag-FX-I.55: Cross or side split (stop required) — both arms lifted on F1; clean symmetric twist=90 on F2 (like I.21 F1)!
  out['cop-mag-FX-I.55'] = fxSpec('cop-mag-FX-I.55', {
    isStatic: true,
    extends: 'fx_hold_v3',
    rig: fxRig(-2.75, 2.75),
    camera: { yaw: 4, pitch: 0, scale: 84 },
    segments: [
      floorSplitSit('i55_cross', -1.35, 18, {
        sideSplit: false, handsOnFloor: false,
        extra: { role: 'hold', emphasis: 'static', lSh: [138, 28, 0], rSh: [138, 28, 0], lElb: 6, rElb: 6 },
      }),
      floorSplitSit('i55_side', 1.35, 90, { sideSplit: true, handsOnFloor: false, extra: { role: 'hold', emphasis: 'static' } }),
    ],
    arrows: [],
  });

  // cop-mag-FX-I.61: Any standing scale (2 s.) — exact CoP 2-row plate (Row 1: 3 horizontal standing scales; Row 2: 3 hand-held vertical scales!)
  out['cop-mag-FX-I.61'] = fxSpec('cop-mag-FX-I.61', {
    isStatic: true,
    extends: 'fx_hold_v3',
    layout: { rowGapPx: 18, paddingPx: 12 },
    rows: [
      {
        id: 'horizontal_scales',
        rig: fxRig(-3.15, 3.15),
        camera: { yaw: 5, pitch: 0, scale: 78 },
        segments: [
          phase('i61_h1', {
            role: 'hold', emphasis: 'static', pos: [-2.15, 0.86, 0], pitch: 80, twist: 16, arch: 18, headTilt: 18,
            lSh: [152, 24, 0], rSh: [152, 24, 0], lElb: 6, rElb: 6, lHip: [80, 0, 0], rHip: [-100, 0, 0], lKnee: 0, rKnee: 0,
            lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [-2.15, 0, 0] },
          }),
          phase('i61_h2', {
            role: 'hold', emphasis: 'static', pos: [0.0, 0.86, 0], pitch: 54, roll: 0, twist: 86, arch: 6, headTilt: 4,
            lSh: [0, 48, 0], rSh: [0, 126, 0], lElb: 6, rElb: 6, lHip: [0, 54, 0], rHip: [0, 126, 0], lKnee: 0, rKnee: 0,
            lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [0.0, 0, 0] },
          }),
          phase('i61_h3', {
            role: 'hold', emphasis: 'static', pos: [2.15, 0.86, 0], pitch: -68, twist: 156, arch: 18, headTilt: 16,
            lSh: [148, 22, 0], rSh: [148, 22, 0], lElb: 6, rElb: 6, lHip: [68, 0, 0], rHip: [-112, 0, 0], lKnee: 0, rKnee: 0,
            lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [2.15, 0, 0] },
          }),
        ],
        arrows: [holdBadgeAt(-2.15), holdBadgeAt(0.0), holdBadgeAt(2.15)],
      },
      {
        id: 'vertical_held_scales',
        rig: fxRig(-3.15, 3.15),
        camera: { yaw: 5, pitch: 0, scale: 78 },
        segments: [
          phase('i61_v1', {
            role: 'hold', emphasis: 'static', pos: [-2.15, 0.88, 0], pitch: -10, twist: 20, arch: 6, headTilt: 4,
            lSh: [136, 8, 0], rSh: [136, 8, 0], lElb: 14, rElb: 14, lHip: [-10, 0, 0], rHip: [152, 0, 0], lKnee: 0, rKnee: 0,
            lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [-2.15, 0, 0] },
          }),
          phase('i61_v2', {
            role: 'hold', emphasis: 'static', pos: [0.0, 0.88, 0], pitch: 0, twist: 84, arch: 4, headTilt: 0,
            lSh: [12, 86, 0], rSh: [154, 18, 0], lElb: 6, rElb: 12, lHip: [0, 0, 0], rHip: [162, 18, 0], lKnee: 0, rKnee: 0,
            lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [0.0, 0, 0] },
          }),
          phase('i61_v3', {
            role: 'hold', emphasis: 'static', pos: [2.15, 0.88, 0], pitch: 12, twist: 156, arch: 28, headTilt: 16,
            lSh: [196, 8, 0], rSh: [196, 8, 0], lElb: 28, rElb: 28, lHip: [12, 0, 0], rHip: [-122, 0, 0], lKnee: 0, rKnee: 42, allowBentLegs: true,
            lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [2.15, 0, 0] },
          }),
        ],
        arrows: [holdBadgeAt(-2.15), holdBadgeAt(0.0), holdBadgeAt(2.15)],
      },
    ],
  });

  // cop-mag-FX-I.62: Any standing scale with 180° straddle, no hand hold (2 s.) — F3 true chest-UP back-leaning front 180° scale!
  out['cop-mag-FX-I.62'] = fxSpec('cop-mag-FX-I.62', {
    isStatic: true,
    extends: 'fx_hold_v3',
    rig: fxRig(-2.95, 2.95),
    camera: { yaw: 5, pitch: 0, scale: 82 },
    segments: [
      phase('i62_0', {
        role: 'hold', emphasis: 'static', pos: [-1.95, 0.86, 0], pitch: 64, twist: 16, arch: 22, headTilt: 18,
        lSh: [152, 24, 0], rSh: [152, 24, 0], lElb: 6, rElb: 6, lHip: [64, 0, 0], rHip: [-116, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [-1.95, 0, 0] },
      }),
      phase('i62_1', {
        role: 'hold', emphasis: 'static', pos: [0.0, 0.86, 0], pitch: 54, roll: 0, twist: 86, arch: 6, headTilt: 4,
        lSh: [0, 48, 0], rSh: [0, 126, 0], lElb: 6, rElb: 6, lHip: [0, 54, 0], rHip: [0, 126, 0], lKnee: 0, rKnee: 0,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [0.0, 0, 0] },
      }),
      // Facing RIGHT (chest & face UP-RIGHT toward vertical raised front leg, arms spread cleanly out to sides, standing foot pointing RIGHT!)
      phase('i62_2', {
        role: 'hold', emphasis: 'static', pos: [1.95, 0.86, 0], pitch: -34, twist: 16, arch: 16, headTilt: -10,
        lSh: [28, 72, 0], rSh: [28, 72, 0], lElb: 6, rElb: 6, lHip: [-34, 0, 0], rHip: [146, 0, 0], lKnee: 0, rKnee: 0,
        lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [1.95, 0, 0] },
      }),
    ],
    arrows: [holdBadgeAt(-1.95), holdBadgeAt(0.0), holdBadgeAt(1.95)],
  });

  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY J — Floor Forward Saltos & Variations (4 skills, extending fx_salto_fwd_v3)
// ─────────────────────────────────────────────────────────────────────────────
function buildFwdSaltoRow(pfx, { shape = 'tuck', somersaults = 1, twistDeg = 0, toFrontSupport = false, handspringEntry = false }) {
  const isDbl = somersaults === 2;
  const isPodko = isDbl && shape === 'tuck' && twistDeg === 180;
  const nFl = (toFrontSupport || isDbl || twistDeg >= 360) ? 4 : 3;
  const toX = handspringEntry ? -4.15 : (toFrontSupport ? -4.10 : (isDbl && shape === 'pike' ? -3.95 : (nFl >= 4 ? -3.65 : -3.25)));
  const landX = toFrontSupport ? 2.55 : (handspringEntry ? 4.35 : -toX);
  const segs = [];
  const arrows = [];

  if (handspringEntry) {
    segs.push(phase(`${pfx}_hs0`, {
      role: 'entry', emphasis: 'entry', pos: [toX, 0.82, 0], pitch: 14, twist: 0,
      arch: 6, lSh: [164, 8, 0], rSh: [164, 8, 0], lElb: 4, rElb: 4,
      lHip: [34, 0, 0], rHip: [-34, 0, 0], lKnee: 28, rKnee: 6, allowBentLegs: true,
      lFootFlat: true, rFootFlat: false, anchor: { joint: 'lFoot', to: [toX, 0, 0] },
    }));
    segs.push(floorHandstand(`${pfx}_hs1`, r2(toX + 1.35), 0, { pitch: 184, arch: 14, legsTogether: true }));
    segs.push(phase(`${pfx}_to`, {
      role: 'setup', emphasis: 'setup', pose: 'takeoff_front', pos: [r2(toX + 2.55), 0.88, 0], pitch: 374, twist: 0,
      legsTogether: true, allowBentLegs: true, lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [r2(toX + 2.55), 0, 0] },
    }));
  } else {
    segs.push(phase(`${pfx}_to`, {
      role: 'entry', emphasis: 'entry', pose: 'takeoff_front', pos: [toX, 0.88, 0], pitch: 14, twist: 0,
      legsTogether: true, allowBentLegs: true, lFootFlat: true, rFootFlat: true, anchor: { joint: 'feetMid', to: [toX, 0, 0] },
    }));
  }

  const basePitch = handspringEntry ? 360 : 0;
  const flStartX = handspringEntry ? r2(toX + 3.05) : r2(toX + 0.65);
  const flEndX = toFrontSupport ? 1.85 : r2(landX - 0.62);
  const tVals = toFrontSupport ? [0.18, 0.38, 0.58, 0.86] : (nFl === 4 ? [0.16, 0.40, 0.64, 0.88] : [0.22, 0.54, 0.86]);
  const shapeCfg = shape === 'tuck'
    ? { pose: 'tuck', arch: -34, lSh: [62, 10, 0], rSh: [62, 10, 0], lElb: 86, rElb: 86, lHip: [134, 0, 0], rHip: [134, 0, 0], lKnee: 138, rKnee: 138 }
    : { arch: -24, lSh: [98, 12, 0], rSh: [98, 12, 0], lElb: 8, rElb: 8, lHip: [122, 0, 0], rHip: [122, 0, 0], lKnee: 0, rKnee: 0 };

  segs.push({
    type: 'ParabolicFlightSegment',
    id: `${pfx}_fl`,
    startPos: [flStartX, 1.16, 0],
    endPos: [flEndX, toFrontSupport ? 1.24 : 1.04, 0],
    apexY: isDbl ? 3.24 : (toFrontSupport ? 2.75 : 2.68),
    direction: 'CW',
    startPitch: basePitch + (toFrontSupport ? 38 : 28),
    somersaultDeg: isDbl ? 718 : (toFrontSupport ? 444 : 326),
    startTwist: 0,
    twistDeg,
    twistStartT: twistDeg === 180 ? 0.52 : 0.24,
    twistEndT: 0.92,
    tValues: tVals,
    legsTogether: true,
    keyPoses: tVals.map((t, i) => {
      const isTw = twistDeg > 0 && t >= (twistDeg === 180 ? 0.50 : 0.24);
      const armFix = isTw ? twistArmOverride(shape) : {};
      if (toFrontSupport && i === 2) {
        // Opening out of forward salto at 295° (legs sweeping over top toward F5 straight dive!)
        return {
          t, arch: -14, headTilt: 6, lSh: [108, 12, 0], rSh: [108, 12, 0], lElb: 10, rElb: 10,
          lHip: [92, 0, 0], rHip: [92, 0, 0], lKnee: shape === 'tuck' ? 92 : 0, rKnee: shape === 'tuck' ? 92 : 0,
        };
      }
      if (i === tVals.length - 1 && toFrontSupport) {
        // True ~59° 1¼ forward dive reaching straight arms forward-down toward floor into F6 catch!
        return {
          t, arch: 6, headTilt: 18, lSh: [132, 10, 0], rSh: [132, 10, 0], lElb: 4, rElb: 4,
          lHip: [4, 0, 0], rHip: [4, 0, 0], lKnee: 0, rKnee: 0,
        };
      }
      if (i === tVals.length - 1 && isPodko) {
        // Podkopayeva keeps semi-tucked shape through late 1/2 twist!
        return {
          t, arch: -16, lSh: [52, -6, 10], rSh: [52, -6, 10], lElb: 100, rElb: 100, allowBentArms: true,
          lHip: [96, 0, 0], rHip: [96, 0, 0], lKnee: 96, rKnee: 96, allowBentLegs: true,
        };
      }
      if (i === tVals.length - 1) {
        return {
          t, arch: -6, lSh: [122, 12, 0], rSh: [122, 12, 0], lElb: 10, rElb: 10,
          lHip: [22, 0, 0], rHip: [22, 0, 0], lKnee: shape === 'tuck' ? 14 : 0, rKnee: shape === 'tuck' ? 14 : 0,
          ...armFix,
        };
      }
      if (!isDbl && !toFrontSupport && i === 0) {
        return { t, arch: -8, lSh: [134, 10, 0], rSh: [134, 10, 0], lElb: 8, rElb: 8, lHip: [36, 0, 0], rHip: [36, 0, 0], lKnee: 0, rKnee: 0 };
      }
      return { t, ...shapeCfg, ...armFix };
    }),
  });

  if (toFrontSupport) {
    segs.push(...frontLyingSupportPair(`${pfx}_fs`, 2.55, 4.05, 0, { pitchBase: 360 }));
  } else {
    segs.push(athleticFloorLand(`${pfx}_land`, landX, twistDeg, { pitchBase: basePitch + (isDbl ? 720 : 360) }));
  }

  arrows.push({ id: `${pfx}_rot`, type: 'swingArc', anchor: [handspringEntry ? 1.45 : (toFrontSupport ? -0.95 : 0), isDbl ? 2.95 : 2.38, 0], radius: 0.68, startDeg: 122, endDeg: 58 });
  if (twistDeg > 0) {
    // Anchor twistArrow on late twisting frame (last aerial frame!) so label sits directly with twist!
    const latePhase = (handspringEntry ? 3 : 1) + nFl - 1;
    arrows.push(twistArrow(latePhase, labelForTurn(twistDeg), { dir: 1, radius: 0.28, labelOffset: 'auto' }));
  }

  return {
    rig: fxRig(toX - 0.55, toFrontSupport ? 4.85 : landX + 0.55),
    camera: { yaw: 5, pitch: 0, scale: handspringEntry || toFrontSupport ? 54 : (isDbl && shape === 'pike' ? 58 : 66) },
    segments: segs,
    arrows,
  };
}

function buildFamilyJ() {
  const out = {};
  const mk = (id, cfg) => { out[id] = fxSpec(id, { extends: 'fx_salto_fwd_v3', ...cfg }); };

  mk('cop-mag-FX-II.4', buildFwdSaltoRow('j4', { shape: 'tuck', handspringEntry: true }));
  mk('cop-mag-FX-II.38', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      { id: 'salto_fwd_tuck_fs', ...buildFwdSaltoRow('j38a', { shape: 'tuck', toFrontSupport: true }) },
      { id: 'salto_fwd_pike_fs', ...buildFwdSaltoRow('j38b', { shape: 'pike', toFrontSupport: true }) },
    ],
  });
  mk('cop-wag-FX-4.201', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      { id: 'salto_fwd_tuck_180', ...buildFwdSaltoRow('j201a', { shape: 'tuck', twistDeg: 180 }) },
      { id: 'salto_fwd_tuck_360', ...buildFwdSaltoRow('j201b', { shape: 'tuck', twistDeg: 360 }) },
      { id: 'salto_fwd_pike_180', ...buildFwdSaltoRow('j201c', { shape: 'pike', twistDeg: 180 }) },
    ],
  });
  mk('cop-wag-FX-4.601', {
    layout: { rowGapPx: 16, paddingPx: 12 },
    rows: [
      { id: 'podkopayeva_dbl_fwd_tuck_180', ...buildFwdSaltoRow('j601a', { shape: 'tuck', somersaults: 2, twistDeg: 180 }) },
      { id: 'dowell_dbl_fwd_pike', ...buildFwdSaltoRow('j601b', { shape: 'pike', somersaults: 2, twistDeg: 0 }) },
    ],
  });
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// FAMILY K — Floor Double & Triple Backward Saltos (6 skills, extending fx_double_back_v2 / fx_salto_bwd_v3)
// ─────────────────────────────────────────────────────────────────────────────
function buildFamilyK() {
  return {
    'cop-mag-FX-II.46': fxSpec('cop-mag-FX-II.46', {
      extends: 'fx_double_back_v2',
      ...buildBackDoubleRow('k46', { shape: 'tuck', somersaults: 2, jumpFwdHalfEntry: true }),
    }),
    'cop-mag-FX-III.5': fxSpec('cop-mag-FX-III.5', {
      extends: 'fx_double_back_v2',
      layout: { rowGapPx: 16, paddingPx: 12 },
      rows: [
        { id: 'dbl_back_tuck_720', ...buildBackDoubleRow('k5a', { shape: 'tuck', somersaults: 2, twistDeg: 720 }) },
        { id: 'dbl_back_tuck_540', ...buildBackDoubleRow('k5b', { shape: 'tuck', somersaults: 2, twistDeg: 540 }) },
      ],
    }),
    'cop-mag-FX-III.18': fxSpec('cop-mag-FX-III.18', {
      extends: 'fx_salto_bwd_v3',
      ...buildBackDoubleRow('k18', { shape: 'tuck', somersaults: 3 }),
    }),
    'cop-mag-FX-III.24': fxSpec('cop-mag-FX-III.24', {
      extends: 'fx_salto_bwd_v3',
      ...buildBackDoubleRow('k24', { shape: 'pike', somersaults: 3 }),
    }),
    'cop-wag-FX-5.602': fxSpec('cop-wag-FX-5.602', {
      extends: 'fx_double_back_v2',
      ...buildBackDoubleRow('k602', { shape: 'tuck', somersaults: 2, twistDeg: 540 }),
    }),
    'cop-wag-FX-5.802': fxSpec('cop-wag-FX-5.802', {
      extends: 'fx_double_back_v2',
      ...buildBackDoubleRow('k802', { shape: 'tuck', somersaults: 2, twistDeg: 720 }),
    }),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Execution & Exact Partition Assertion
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
};

const activeIds = FAMILY_GROUPS.flatMap((g) => g.ids);
const deferredIds = DEFERRED_BY_GROUP.flatMap((g) => g.ids);
const activeSet = new Set(activeIds);
const deferredSet = new Set(deferredIds);
const overlap = activeIds.filter((id) => deferredSet.has(id));
const missingSpecs = activeIds.filter((id) => !allSpecs[id]);
const extraSpecs = Object.keys(allSpecs).filter((id) => !activeSet.has(id));

if (overlap.length || missingSpecs.length || extraSpecs.length || activeSet.size !== activeIds.length || deferredSet.size !== deferredIds.length) {
  console.error('FX Partition Error:', {
    activeCount: activeIds.length,
    uniqueActive: activeSet.size,
    deferredCount: deferredIds.length,
    uniqueDeferred: deferredSet.size,
    overlap,
    missingSpecs,
    extraSpecs,
  });
  process.exit(1);
}

const sampleOnly = process.argv.includes('--sample');
const sampleIds = new Set(FAMILY_GROUPS.map((g) => g.sampleId));
const emitIds = sampleOnly ? activeIds.filter((id) => sampleIds.has(id)) : activeIds;

if (!sampleOnly) {
  fs.rmSync(outDir, { recursive: true, force: true });
}
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(manifestDir, { recursive: true });

for (const id of emitIds) {
  fs.writeFileSync(path.join(outDir, `${id}.json`), JSON.stringify(allSpecs[id], null, 2) + '\n', 'utf8');
}

const deferredManifest = DEFERRED_BY_GROUP.map((g) => ({
  category: g.category,
  skills: g.ids.map((id) => {
    const m = metaById.get(id);
    return { id, nameEn: m?.nameEn ?? id, difficulty: m?.difficultyLetter ?? null };
  }),
  ...(g.aliasTwins ? { aliasTwins: g.aliasTwins } : {}),
}));

fs.writeFileSync(familyManifestPath, JSON.stringify(FAMILY_GROUPS, null, 2) + '\n', 'utf8');
fs.writeFileSync(deferredManifestPath, JSON.stringify(deferredManifest, null, 2) + '\n', 'utf8');
console.log(
  `Emitted ${emitIds.length} active FX skill JSONs (${deferredIds.length} unique + 1 alias deferred) -> ${path.relative(repoRoot, outDir)}`,
);
