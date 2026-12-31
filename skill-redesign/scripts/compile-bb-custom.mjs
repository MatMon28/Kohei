#!/usr/bin/env node
/**
 * Deterministic generator for 20 WAG Balance Beam (BB) CoP 2025-2028 skill specs
 * (non-family / custom BB skills + distinct-position turns).
 *
 * Emits compressed engineVersion: 2 JSON specs only (zero randomness, zero raw SVGs).
 * Target directory: skills/base_bb_custom/ (or src/kohei/skills/base_bb_custom/ in AI Studio).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function resolveOutDir() {
  const aiStudioSkills = path.join(rootDir, 'src/kohei/skills/base_bb_custom');
  const koheiRepoSkills = path.join(rootDir, 'skills/base_bb_custom');
  if (fs.existsSync(path.join(rootDir, 'src/kohei'))) return aiStudioSkills;
  return koheiRepoSkills;
}

const BEAM_Y = 1.25;
const DEG = Math.PI / 180;

// ---------------------------------------------------------------------------
// Reusable deterministic helpers
// ---------------------------------------------------------------------------

function sideRig(xStart, xEnd, stations, floorY = 0.8) {
  return { type: 'BB', view: 'side', xStart, xEnd, beamY: BEAM_Y, floorY, stations };
}

function endRig(stations, floorY = 0) {
  return { type: 'BB', view: 'end', beamY: BEAM_Y, floorY, stations };
}

function ph(id, role, props) {
  return { type: 'StaticPhaseSegment', id, role, emphasis: role, ...props };
}

function beamHandPins(x, dz = 0.05, dx = 0, anchor = null) {
  const mk = (sx, sz) =>
    anchor
      ? { anchor, offset: [sx, 0, sz], flat: true, surfaceNormal: [0, 1, 0] }
      : { pos: [x + sx, BEAM_Y, sz], flat: true, surfaceNormal: [0, 1, 0] };
  return { lHand: mk(-dx, -dz), rHand: mk(dx, dz) };
}

function bbMeta(id, nameEn, originalRef, extra = {}) {
  return {
    id,
    engineVersion: 2,
    discipline: 'WAG',
    apparatus: 'BB',
    nameEn,
    originalRef,
    ...extra,
  };
}

// ---------------------------------------------------------------------------
// 1. cop-wag-BB-1.106 — Side stand squat / stoop through to rear support
// ---------------------------------------------------------------------------
function buildBB1106() {
  const stations = [-2.05, -0.68, 0.68, 2.05];
  const makeRow = (id, label, isStoop) => ({
    id,
    label,
    rig: endRig(stations, 0),
    camera: { yaw: 5, pitch: 2, scale: 76 },
    segments: [
      // F0: stand on LEFT side of s0 beam facing right, knees slightly bent, straight arms reaching right onto s0.beamTop
      ph(`${id}_stand`, 'entry', {
        station: 0,
        pos: [stations[0] - 0.68, 0.82, 0],
        pitch: 10,
        twist: 0,
        arch: 2,
        lSh: [76, 8, 0],
        rSh: [76, 8, 0],
        lElb: 0,
        rElb: 0,
        lHip: [34, 0, 0],
        rHip: [34, 0, 0],
        lKnee: 42,
        rKnee: 42,
        allowBentLegs: true,
        legsTogether: true,
        lFootFlat: true,
        rFootFlat: true,
        handFlat: true,
        straightArms: [-0.98, -0.18, 0],
        anchor: { joint: 'feetMid', to: [stations[0] - 0.68, 0, 0] },
        pins: beamHandPins(0, 0.06, 0, 's0.beamTop'),
      }),
      ph(`${id}_lift`, 'setup', {
        station: 1,
        pos: isStoop ? [-0.88, 1.88, 0] : [-0.86, 1.76, 0],
        pitch: isStoop ? 116 : 64,
        twist: 0,
        arch: -10,
        headTilt: 16,
        lSh: [108, 8, 0],
        rSh: [108, 8, 0],
        lElb: 0,
        rElb: 0,
        lHip: isStoop ? [92, 0, 0] : [114, 0, 0],
        rHip: isStoop ? [92, 0, 0] : [114, 0, 0],
        lKnee: isStoop ? 0 : 118,
        rKnee: isStoop ? 0 : 118,
        allowBentLegs: !isStoop,
        legsTogether: true,
        lFootFlat: false,
        rFootFlat: false,
        handFlat: true,
        straightArms: [0.32, 0.95, 0],
        pins: beamHandPins(0, 0.06, 0, 's1.beamTop'),
      }),
      ph(`${id}_pass`, 'core', {
        station: 2,
        pos: isStoop ? [0.68, 1.82, 0] : [0.68, 1.72, 0],
        pitch: isStoop ? 54 : 26,
        twist: 0,
        arch: -12,
        headTilt: 10,
        lSh: [54, 10, 0],
        rSh: [54, 10, 0],
        lElb: 0,
        rElb: 0,
        lHip: isStoop ? [126, 0, 0] : [118, 0, 0],
        rHip: isStoop ? [126, 0, 0] : [118, 0, 0],
        lKnee: isStoop ? 0 : 110,
        rKnee: isStoop ? 0 : 110,
        allowBentLegs: !isStoop,
        legsTogether: true,
        lFootFlat: false,
        rFootFlat: false,
        handFlat: true,
        straightArms: [0.05, 0.99, 0],
        pins: beamHandPins(0, 0.06, 0, 's2.beamTop'),
      }),
      // F3: rear support with butt/pelvis resting right on top of s3.beamTop
      ph(`${id}_rear`, 'exit', {
        station: 3,
        pos: [stations[3] + 0.08, 1.35, 0],
        pitch: -22,
        twist: 0,
        arch: 2,
        headTilt: 8,
        lSh: [-24, 10, 0],
        rSh: [-24, 10, 0],
        lElb: 0,
        rElb: 0,
        lHip: [18, 0, 0],
        rHip: [18, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
        lFootFlat: false,
        rFootFlat: false,
        handFlat: true,
        straightArms: [-0.22, 0.97, 0],
        pins: beamHandPins(0, 0.06, 0, 's3.beamTop'),
      }),
    ],
    arrows: [],
  });

  return bbMeta(
    'cop-wag-BB-1.106',
    'From side stand – squat or stoop through to rear support',
    'public/cop-media/skills/wag/BB/BB_1.106_A.webp',
    {
      layout: { rowGapPx: 14, paddingPx: 10 },
      rows: [
        makeRow('squat_through', 'Squat through to rear support', false),
        makeRow('stoop_through', 'Stoop through to rear support', true),
      ],
    },
  );
}

// ---------------------------------------------------------------------------
// Shared PH-Style Flair Frame Builders (for 1.303 and 1.403)
// Mirrors PhOrbitSegment (cop-mag-PH-II.1 / ph_circle_flair_v2) geometry on BB
// ---------------------------------------------------------------------------
function flairBackStand(id, role, station, x) {
  // Starting/ending position standing on floor BEHIND the beam (z = -0.20), hands gripping top of beam
  return ph(id, role, {
    station,
    pos: [x, 1.36, -0.20],
    pitch: 0,
    roll: 4,
    twist: 90,
    arch: 2,
    lSh: [-10, 14, 0],
    rSh: [-10, 14, 0],
    lElb: 0,
    rElb: 0,
    lHip: [-2, 0, 0],
    rHip: [-2, 0, 0],
    lKnee: 0,
    rKnee: 0,
    legsTogether: true,
    lFootFlat: false,
    rFootFlat: false,
    handFlat: true,
    straightArms: [0, 0.94, -0.34],
    pins: {
      lHand: { pos: [x + 0.18, BEAM_Y, -0.03], flat: true, surfaceNormal: [0, 1, 0] },
      rHand: { pos: [x - 0.18, BEAM_Y, -0.03], flat: true, surfaceNormal: [0, 1, 0] },
    },
  });
}

function flairFrontStraddle(id, role, station, x) {
  // PhOrbitSegment c=+1 front straddle behind beam clearing above beam
  return ph(id, role, {
    station,
    pos: [x, 1.62, -0.12],
    pitch: 0,
    roll: 10,
    twist: 90,
    arch: 2,
    lSh: [-14, 16, 0],
    rSh: [-14, 16, 0],
    lElb: 0,
    rElb: 0,
    lHip: [22, 78, 16],
    rHip: [22, 78, 16],
    lKnee: 0,
    rKnee: 0,
    lFootFlat: false,
    rFootFlat: false,
    handFlat: true,
    straightArms: [0, 0.97, -0.22],
    pins: {
      lHand: { pos: [x + 0.18, BEAM_Y, -0.02], flat: true, surfaceNormal: [0, 1, 0] },
      rHand: { pos: [x - 0.18, BEAM_Y, -0.02], flat: true, surfaceNormal: [0, 1, 0] },
    },
  });
}

function flairRightFlank(id, role, station, x) {
  // PhOrbitSegment s=+1: right flank, legs whip high up-right (+X), support on rHand (-X)
  return ph(id, role, {
    station,
    pos: [x - 0.1, 1.64, 0.04],
    pitch: -44,
    roll: 0,
    twist: 90,
    hipTwist: -52,
    shoulderTwist: 14,
    lateralFlex: -17,
    arch: 4,
    lSh: [10, 26, 0],
    rSh: [-14, 16, 0],
    lElb: 16,
    rElb: 0,
    lHip: [104, 62, 16],
    rHip: [94, 34, 16],
    lKnee: 0,
    rKnee: 0,
    lFootFlat: false,
    rFootFlat: false,
    handFlat: true,
    straightArms: 'up',
    anchor: { joint: 'rHand', to: [x - 0.18, BEAM_Y, 0.0] },
    pins: {
      rHand: { pos: [x - 0.18, BEAM_Y, 0.0], flat: true, surfaceNormal: [0, 1, 0] },
    },
  });
}

function flairRearV(id, role, station, x) {
  // PhOrbitSegment c=-1: iconic high dramatic rear flair V in front of beam
  return ph(id, role, {
    station,
    pos: [x, 1.60, 0.12],
    pitch: 0,
    roll: -38,
    twist: 90,
    arch: -22,
    lSh: [-14, 16, 0],
    rSh: [-14, 16, 0],
    lElb: 0,
    rElb: 0,
    lHip: [132, 50, 16],
    rHip: [132, 50, 16],
    lKnee: 0,
    rKnee: 0,
    lFootFlat: false,
    rFootFlat: false,
    handFlat: true,
    straightArms: [0, 0.96, 0.26],
    pins: {
      lHand: { pos: [x + 0.18, BEAM_Y, 0.02], flat: true, surfaceNormal: [0, 1, 0] },
      rHand: { pos: [x - 0.18, BEAM_Y, 0.02], flat: true, surfaceNormal: [0, 1, 0] },
    },
  });
}

function flairLeftFlank(id, role, station, x) {
  // PhOrbitSegment s=-1: left flank, legs whip high up-left (-X), support on lHand (+X)
  return ph(id, role, {
    station,
    pos: [x + 0.1, 1.64, 0.04],
    pitch: 44,
    roll: 0,
    twist: 90,
    hipTwist: 52,
    shoulderTwist: -14,
    lateralFlex: 17,
    arch: 4,
    lSh: [-14, 16, 0],
    rSh: [10, 26, 0],
    lElb: 0,
    rElb: 16,
    lHip: [94, 34, 16],
    rHip: [104, 62, 16],
    lKnee: 0,
    rKnee: 0,
    lFootFlat: false,
    rFootFlat: false,
    handFlat: true,
    straightArms: 'up',
    anchor: { joint: 'lHand', to: [x + 0.18, BEAM_Y, 0.0] },
    pins: {
      lHand: { pos: [x + 0.18, BEAM_Y, 0.0], flat: true, surfaceNormal: [0, 1, 0] },
    },
  });
}

// ---------------------------------------------------------------------------
// 2. cop-wag-BB-1.303 — Two flying flairs (Baitova)
// ---------------------------------------------------------------------------
function buildBB1303() {
  const s1 = [-2.9, -1.45, 0, 1.45, 2.9];
  const s2 = [-2.25, -0.75, 0.75, 2.25];
  return bbMeta(
    'cop-wag-BB-1.303',
    'Two flying flairs; also two flank circles followed by leg "flair" (Baitova)',
    'public/cop-media/skills/wag/BB/BB_1.303_C.webp',
    {
      layout: { rowGapPx: 14, paddingPx: 10 },
      rows: [
        {
          id: 'flair_one',
          label: 'Flair 1',
          rig: sideRig(-3.45, 3.45, s1, 0.55),
          camera: { yaw: 5, pitch: 17, scale: 68 },
          segments: [
            flairBackStand('f1_0', 'entry', 0, s1[0]),
            flairRightFlank('f1_1', 'setup', 1, s1[1]),
            flairRearV('f1_2', 'core', 2, s1[2]),
            flairLeftFlank('f1_3', 'core', 3, s1[3]),
            flairFrontStraddle('f1_4', 'exit', 4, s1[4]),
          ],
          arrows: [
            { id: 'f1_arc', type: 'swingArc', pivot: [0, 1.25, 0], radius: 0.62, startDeg: -145, endDeg: -35 },
          ],
        },
        {
          id: 'flair_two',
          label: 'Flair 2 & exit',
          rig: sideRig(-2.85, 2.85, s2, 0.55),
          camera: { yaw: 5, pitch: 17, scale: 68 },
          segments: [
            flairRightFlank('f2_0', 'entry', 0, s2[0]),
            flairRearV('f2_1', 'core', 1, s2[1]),
            flairLeftFlank('f2_2', 'core', 2, s2[2]),
            flairBackStand('f2_3', 'exit', 3, s2[3]),
          ],
          arrows: [
            { id: 'f2_arc', type: 'swingArc', pivot: [-0.75, 1.25, 0], radius: 0.62, startDeg: -145, endDeg: -35 },
          ],
        },
      ],
    },
  );
}

// ---------------------------------------------------------------------------
// 3. cop-wag-BB-1.403 — 3 flying flairs
// ---------------------------------------------------------------------------
function buildBB1403() {
  const s = [-3.55, -2.13, -0.71, 0.71, 2.13, 3.55];
  return bbMeta(
    'cop-wag-BB-1.403',
    '3 flying flairs',
    'public/cop-media/skills/wag/BB/BB_1.403_D.webp',
    {
      layout: { rowGapPx: 14, paddingPx: 10 },
      rows: [
        {
          id: 'flairs_1_2',
          label: 'Flairs 1 & 2',
          rig: sideRig(-4.1, 4.1, s, 0.58),
          camera: { yaw: 5, pitch: 17, scale: 62 },
          segments: [
            flairBackStand('r1_0', 'entry', 0, s[0]),
            flairRightFlank('r1_1', 'setup', 1, s[1]),
            flairRearV('r1_2', 'core', 2, s[2]),
            flairLeftFlank('r1_3', 'core', 3, s[3]),
            flairFrontStraddle('r1_4', 'core', 4, s[4]),
            flairRightFlank('r1_5', 'exit', 5, s[5]),
          ],
          arrows: [
            { id: 'r1_arc', type: 'swingArc', pivot: [-0.71, 1.25, 0], radius: 0.6, startDeg: -145, endDeg: -35 },
          ],
        },
        {
          id: 'flair_3_finish',
          label: 'Flair 3 & exit',
          rig: sideRig(-4.1, 4.1, s, 0.58),
          camera: { yaw: 5, pitch: 17, scale: 62 },
          segments: [
            flairRearV('r2_0', 'entry', 0, s[0]),
            flairFrontStraddle('r2_1', 'setup', 1, s[1]),
            flairRightFlank('r2_2', 'core', 2, s[2]),
            flairRearV('r2_3', 'core', 3, s[3]),
            flairLeftFlank('r2_4', 'core', 4, s[4]),
            flairBackStand('r2_5', 'exit', 5, s[5]),
          ],
          arrows: [
            { id: 'r2_arc', type: 'swingArc', pivot: [0.71, 1.25, 0], radius: 0.6, startDeg: -145, endDeg: -35 },
          ],
        },
      ],
    },
  );
}

// ---------------------------------------------------------------------------
// 4 & 8. Illusion Turns (3.206 = 1/2 illusion, 3.406 = 1/1 illusion)
// F0: tall stand kicking front leg up; F1: side-profile dive w/ full-length vertical support leg;
// F2: true vertical 180° inverted split w/ 1-hand touch; F3: mirrored F1 rising out; F4: upright exit.
// ---------------------------------------------------------------------------
function buildIllusionTurn({ id, nameEn, originalRef, fullTurn }) {
  const stations = [-2.5, -1.25, 0, 1.25, 2.5];
  const activeDeg = fullTurn ? 360 : 180;
  const turnsLabel = fullTurn ? '1/1' : '1/2';

  // F2 (Frame 3) turned to front-facing viewer (twist: +90) on BOTH 3.206 and 3.406.
  // F3 (Frame 4): on 3.206 = mirrored F2 (twist: +170, pitch: -108);
  //               on 3.406 = front facing viewer (twist: +90), torso parallel to floor (pitch: -90), free leg slightly above horizontal!
  const segments = [
    ph('il_0', 'entry', {
      station: 0,
      pos: [stations[0], 2.08, 0],
      pitch: 0,
      twist: 0,
      activeTwistDeg: activeDeg,
      arch: 4,
      lSh: [168, 8, 0],
      rSh: [168, 8, 0],
      lElb: 0,
      rElb: 0,
      lHip: [0, 0, 0],
      rHip: [118, 0, 0],
      lKnee: 0,
      rKnee: 0,
      lFootFlat: true,
      rFootFlat: false,
      anchor: { joint: 'lFoot', to: 's0.beamTop' },
    }),
    // F1 (Frame 2): pure side view (twist: +10), switched legs so rFoot is standing leg
    ph('il_1', 'setup', {
      station: 1,
      pos: [stations[1], 2.06, 0],
      pitch: 108,
      twist: 10,
      activeTwistDeg: activeDeg,
      arch: 4,
      headTilt: 10,
      lSh: [84, 10, 0],
      rSh: [76, 12, 0],
      lElb: 0,
      rElb: 0,
      lHip: [-54, 0, 0],
      rHip: [108, 0, 0],
      lKnee: 0,
      rKnee: 0,
      lFootFlat: false,
      rFootFlat: true,
      anchor: { joint: 'rFoot', to: 's1.beamTop' },
    }),
    // F2 (Frame 3): vertical 180° inverted standing split facing VIEWER (+Z, twist: +90), switched legs
    ph('il_2', 'core', {
      station: 2,
      pos: [stations[2], 2.06, 0],
      pitch: 176,
      twist: 90,
      activeTwistDeg: activeDeg,
      arch: 2,
      headTilt: 10,
      lSh: [132, 34, 0],
      rSh: [118, 42, 0],
      lElb: 14,
      rElb: 0,
      lHip: [0, 0, 0],
      rHip: [176, 0, 0],
      lKnee: 0,
      rKnee: 0,
      lFootFlat: false,
      rFootFlat: true,
      anchor: { joint: 'rFoot', to: 's2.beamTop' },
    }),
    fullTurn
      // 3.406 F3 (Frame 4): looking straight to viewer (twist: +90, headTilt: 0), torso parallel to floor (pitch: -90),
      // lower hand (rArm, closer to beam) reaching right beside standing leg, upper leg slightly above horizontal
      ? ph('il_3', 'setup', {
          station: 3,
          pos: [stations[3], 2.06, 0],
          pitch: -90,
          twist: 90,
          activeTwistDeg: 0,
          arch: 4,
          headTilt: 0,
          lSh: [24, 24, 0],
          rSh: [10, 26, 0],
          lElb: 22,
          rElb: 14,
          allowBentArms: true,
          lHip: [0, 22, 0],
          rHip: [0, 90, 0],
          lKnee: 0,
          rKnee: 0,
          lFootFlat: false,
          rFootFlat: true,
          anchor: { joint: 'rFoot', to: 's3.beamTop' },
        })
      // 3.206 F3 (Frame 4): mirrored F2 with switched legs
      : ph('il_3', 'setup', {
          station: 3,
          pos: [stations[3], 2.06, 0],
          pitch: -108,
          twist: 170,
          activeTwistDeg: activeDeg,
          arch: 4,
          headTilt: 10,
          lSh: [84, 10, 0],
          rSh: [76, 12, 0],
          lElb: 0,
          rElb: 0,
          lHip: [-54, 0, 0],
          rHip: [108, 0, 0],
          lKnee: 0,
          rKnee: 0,
          lFootFlat: false,
          rFootFlat: true,
          anchor: { joint: 'rFoot', to: 's3.beamTop' },
        }),
    ph('il_4', 'exit', {
      station: 4,
      pos: [stations[4], 2.08, 0],
      pitch: 0,
      twist: fullTurn ? 18 : 180,
      activeTwistDeg: fullTurn ? 0 : activeDeg,
      arch: 4,
      lSh: [168, 8, 0],
      rSh: [168, 8, 0],
      lElb: 0,
      rElb: 0,
      lHip: fullTurn ? [0, 0, 0] : [32, 0, 0],
      rHip: fullTurn ? [32, 0, 0] : [0, 0, 0],
      lKnee: 0,
      rKnee: 0,
      lFootFlat: fullTurn,
      rFootFlat: !fullTurn,
      anchor: { joint: fullTurn ? 'lFoot' : 'rFoot', to: 's4.beamTop' },
    }),
  ];

  return bbMeta(id, nameEn, originalRef, {
    rig: sideRig(-3.05, 3.05, stations, 0.85),
    camera: { yaw: 5, pitch: 2, scale: 78 },
    segments,
    arrows: [
      {
        id: 'il_tw',
        type: 'twistArrow',
        phase: 2,
        turns: turnsLabel,
        dir: 1,
        radius: 0.24,
        labelOffset: [0, -0.96],
      },
      {
        id: 'il_arc',
        type: 'swingArc',
        pivot: [-0.62, 2.12, 0],
        radius: 0.92,
        startDeg: 140,
        endDeg: 45,
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// 5. cop-wag-BB-3.208 — Prone turn on stomach touching beam (Top 360°, Bottom 540°)
// Stomach/chest pressed directly onto beamY=1.25; middle frames arched boat w/ bent lifted legs;
// end frame flat prone matching start (same side on 360°, opposite side on 540°).
// ---------------------------------------------------------------------------
function buildBB3208() {
  const stations = [-2.75, -1.38, 0, 1.38, 2.75];

  function proneSpinPhase(id, role, station, x, deg, activeDeg, isFlat, prevTwist) {
    const rad = deg * DEG;
    // Slight upward torso tilt (76°) on arched spin frames keeps pelvis/stomach flat on beam (chestY = -0.97)
    // while giving smooth spherical twist steps <= 150° across 360° and 540° rows with shoulders dead level (lSh.y === rSh.y).
    const tiltRad = (isFlat ? 89.5 : 76) * DEG;
    const st = Math.sin(tiltRad);
    const ct = Math.cos(tiltRad);
    // Exact spherical conversion for R_pitch(p) * R_roll(r) * R_twist(t) so:
    //   pelvisBasis.y (spine) = [st * cos(deg), ct, st * sin(deg)]
    //   pelvisBasis.x (chest) = [ct * cos(deg), -st, ct * sin(deg)]  -> STOMACH STRAIGHT DOWN ON BEAM!
    //   pelvisBasis.z (right) = [-sin(deg), 0, cos(deg)]             -> SHOULDERS DEAD LEVEL!
    const rollRad = Math.asin(st * Math.sin(rad));
    const pitchRad = Math.atan2(st * Math.cos(rad), ct);
    const sinT = Math.cos(pitchRad) * Math.sin(rad);
    const cosT = Math.sin(pitchRad) * Math.sin(rollRad) * Math.sin(rad) + Math.cos(rollRad) * Math.cos(rad);
    let twist = Math.atan2(sinT, cosT) / DEG;
    if (prevTwist != null) {
      if (activeDeg < 0) {
        while (twist > prevTwist + 1) twist -= 360;
        while (prevTwist - twist > 359) twist += 360;
      } else {
        while (twist < prevTwist - 1) twist += 360;
        while (twist - prevTwist > 359) twist -= 360;
      }
    }
    return {
      twist,
      phase: ph(id, role, {
        station,
        pos: [x, 1.31, 0],
        pitch: Number((pitchRad / DEG).toFixed(1)),
        roll: Number((rollRad / DEG).toFixed(1)),
        twist: Number(twist.toFixed(1)),
        activeTwistDeg: activeDeg,
        arch: isFlat ? 6 : 20,
        headTilt: isFlat ? 14 : 22,
        lSh: isFlat ? [24, 24, 0] : [142, 24, 0],
        rSh: isFlat ? [24, 24, 0] : [142, 24, 0],
        lElb: isFlat ? 96 : 16,
        rElb: isFlat ? 96 : 16,
        allowBentArms: true,
        lHip: isFlat ? [-2, 0, 0] : [-56, 0, 0],
        rHip: isFlat ? [-2, 0, 0] : [-56, 0, 0],
        lKnee: isFlat ? 4 : 74,
        rKnee: isFlat ? 4 : 74,
        allowBentLegs: true,
        legsTogether: true,
        lFootFlat: false,
        rFootFlat: false,
      }),
    };
  }

  const makeRow = (id, label, turnsLabel, azimuths, activeDeg) => {
    let prevTwist = null;
    const segments = azimuths.map((deg, idx) => {
      const built = proneSpinPhase(
        `${id}_${idx}`,
        idx === 0 ? 'entry' : idx === azimuths.length - 1 ? 'exit' : 'core',
        idx,
        stations[idx],
        deg,
        activeDeg,
        idx === 0 || idx === azimuths.length - 1,
        prevTwist,
      );
      prevTwist = built.twist;
      return built.phase;
    });
    return {
      id,
      label,
      rig: sideRig(-3.45, 3.45, stations, 0.72),
      camera: { yaw: 5, pitch: 8, scale: 68 },
      segments,
      arrows: [
        {
          id: `${id}_tw`,
          type: 'twistArrow',
          phase: -1,
          center: [0, 0.92, 0],
          turns: turnsLabel,
          dir: activeDeg < 0 ? -1 : 1,
          radius: 0.48,
          aspect: 0.24,
          helixPitch: 0,
          startDeg: -160,
          sweepDeg: 295,
          labelOffset: [0, 0.02],
        },
      ],
    };
  };

  return bbMeta(
    'cop-wag-BB-3.208',
    '1 1/4 turn (450°) on back in kip position (hip-leg angle closed)',
    'public/cop-media/skills/wag/BB/BB_3.208_B.webp',
    {
      layout: { rowGapPx: 14, paddingPx: 10 },
      rows: [
        // Exact CCW stomach-down prone spin matching CoP arrow & F2 legs-front-left orientation!
        makeRow('prone_360', '360° turn on stomach', '360°', [0, -72, -180, -288, -360], -360),
        makeRow('prone_540', '540° variation', '540°', [0, -104, -272, -436, -540], -540),
      ],
    },
  );
}

// ---------------------------------------------------------------------------
// 6. cop-wag-BB-3.402 — 1 1/2 turn (540°) on one leg in back attitude (side views + clear 3/2)
// ---------------------------------------------------------------------------
function buildBB3402() {
  const stations = [-2.04, -1.02, 0, 1.02, 2.04];
  const attFrame = (id, station, x, twist) =>
    ph(id, 'core', {
      station,
      pos: [x, 2.08, 0],
      pitch: 4,
      twist,
      activeTwistDeg: -540,
      arch: 18,
      headTilt: 10,
      lSh: [158, 20, 0],
      rSh: [158, 20, 0],
      lElb: 12,
      rElb: 12,
      lHip: [0, 0, 0],
      rHip: [-84, 10, 0],
      lKnee: 0,
      rKnee: 92,
      allowBentLegs: true,
      legsTogether: false,
      lFootFlat: true,
      rFootFlat: false,
      anchor: { joint: 'lFoot', to: `s${station}.beamTop` },
    });

  return bbMeta(
    'cop-wag-BB-3.402',
    '1 1/2 turn (540°) on one leg in back attitude (thigh of free leg at horizontal throughout turn)',
    'public/cop-media/skills/wag/BB/BB_3.402_D.webp',
    {
      extends: 'bb_turn_v3',
      rig: sideRig(-2.6, 2.6, stations, 0.72),
      camera: { yaw: 5, pitch: 2, scale: 82 },
      segments: [
        ph('p_0', 'entry', {
          station: 0,
          pos: [stations[0], 2.02, 0],
          pitch: 4,
          twist: 0,
          activeTwistDeg: -540,
          arch: 4,
          lSh: [76, 36, 0],
          rSh: [-46, 28, 0],
          lElb: 18,
          rElb: 16,
          lHip: [22, 0, 0],
          rHip: [-18, 0, 0],
          lKnee: 16,
          rKnee: 6,
          allowBentLegs: true,
          lFootFlat: true,
          rFootFlat: false,
          anchor: { joint: 'lFoot', to: 's0.beamTop' },
        }),
        // Side profiles alternating right (-30°) -> left (-180°) -> right (-330°), every step <= 150°!
        attFrame('p_1', 1, stations[1], -30),
        attFrame('p_2', 2, stations[2], -180),
        attFrame('p_3', 3, stations[3], -330),
        ph('p_end', 'exit', {
          pose: 'stand_arms_up',
          station: 4,
          pos: [stations[4], 2.05, 0],
          pitch: 0,
          twist: -360,
          activeTwistDeg: -540,
          legsTogether: true,
          lFootFlat: true,
          rFootFlat: true,
          anchor: { joint: 'feetMid', to: 's4.beamTop' },
        }),
      ],
      arrows: [
        { id: 'p_tw', type: 'twistArrow', phase: 2, turns: '3/2', dir: -1, radius: 0.24, labelOffset: [0, -1.12] },
      ],
    },
  );
}

// ---------------------------------------------------------------------------
// 7. cop-wag-BB-3.403 — 1/1 turn (360°) with free leg held backward with both hands (side view)
// ---------------------------------------------------------------------------
function buildBB3403() {
  const stations = [-1.74, -0.58, 0.58, 1.74];
  const ringHoldFrame = (id, station, x, twist, footPin) =>
    ph(id, 'core', {
      station,
      pos: [x, 2.08, 0],
      pitch: 4,
      twist,
      activeTwistDeg: -360,
      arch: 28,
      headTilt: 14,
      lSh: [176, 6, 0],
      rSh: [176, 6, 0],
      lElb: 54,
      rElb: 54,
      allowBentArms: true,
      lHip: [0, 0, 0],
      rHip: [-96, 0, 0],
      lKnee: 0,
      rKnee: 82,
      allowBentLegs: true,
      legsTogether: false,
      lFootFlat: true,
      rFootFlat: false,
      anchor: { joint: 'lFoot', to: `s${station}.beamTop` },
      pins: {
        lHand: { pos: [footPin[0], footPin[1], footPin[2] + 0.02], flat: false },
        rHand: { pos: [footPin[0], footPin[1], footPin[2] - 0.02], flat: false },
      },
    });

  return bbMeta(
    'cop-wag-BB-3.403',
    '1/1 turn (360°) with free leg held backward with both hands',
    'public/cop-media/skills/wag/BB/BB_3.403_D.webp',
    {
      extends: 'bb_turn_v3',
      rig: sideRig(-2.3, 2.3, stations, 0.72),
      camera: { yaw: 5, pitch: 2, scale: 84 },
      segments: [
        ph('p_0', 'entry', {
          station: 0,
          pos: [stations[0], 2.02, 0],
          pitch: 4,
          twist: -20,
          activeTwistDeg: -360,
          arch: 4,
          lSh: [84, 34, 0],
          rSh: [-48, 28, 0],
          lElb: 14,
          rElb: 14,
          lHip: [22, 0, 0],
          rHip: [-20, 0, 0],
          lKnee: 18,
          rKnee: 6,
          allowBentLegs: true,
          lFootFlat: true,
          rFootFlat: false,
          anchor: { joint: 'lFoot', to: 's0.beamTop' },
        }),
        // Side profiles: -170° & -320°, both hands pinned directly onto raised foot (0.28m from head!)
        ringHoldFrame('p_1', 1, stations[1], -170, [-0.056, 2.54, -0.069]),
        ringHoldFrame('p_2', 2, stations[2], -320, [0.257, 2.60, -0.158]),
        ph('p_end', 'exit', {
          pose: 'stand_arms_up',
          station: 3,
          pos: [stations[3], 2.05, 0],
          pitch: 0,
          twist: -360,
          activeTwistDeg: -360,
          legsTogether: true,
          lFootFlat: true,
          rFootFlat: true,
          anchor: { joint: 'feetMid', to: 's3.beamTop' },
        }),
      ],
      arrows: [
        { id: 'p_tw', type: 'twistArrow', phase: 1, turns: '1/1', dir: -1, radius: 0.24, labelOffset: [0.58, -1.12] },
      ],
    },
  );
}

// ---------------------------------------------------------------------------
// 9. cop-wag-BB-4.101 — Kneeling sit rise upward with body wave to toe-balance stand
// F1: knees & feet touching beam; F2-F3: feet stay on beam as knees rise higher;
// F4: one leg slightly bent; F5: the bent leg steps in front.
// ---------------------------------------------------------------------------
function buildBB4101() {
  const stations = [-2.0, -1.0, 0, 1.0, 2.0];
  return bbMeta(
    'cop-wag-BB-4.101',
    'From kneeling sit position, rise upward with body wave through toe-balance stand',
    'public/cop-media/skills/wag/BB/BB_4.101_A.webp',
    {
      rig: sideRig(-2.55, 2.55, stations, 0.85),
      camera: { yaw: 5, pitch: 2, scale: 84 },
      segments: [
        // F0: kneeling sit with knees and shins/feet touching beam top (y=1.25)
        ph('bw_0', 'entry', {
          station: 0,
          pos: [stations[0], 1.46, 0],
          pitch: 6,
          twist: 0,
          arch: 4,
          lSh: [-24, 14, 0],
          rSh: [-24, 14, 0],
          lElb: 14,
          rElb: 14,
          lHip: [62, 0, 0],
          rHip: [62, 0, 0],
          lKnee: 148,
          rKnee: 148,
          allowBentLegs: true,
          legsTogether: true,
          lFootFlat: true,
          rFootFlat: true,
          anchor: { joint: 'feetMid', to: 's0.beamTop' },
        }),
        // F1: knees lifting slightly while feet remain planted on beam
        ph('bw_1', 'setup', {
          station: 1,
          pos: [stations[1], 1.56, 0],
          pitch: 10,
          twist: 0,
          arch: 10,
          headTilt: 6,
          lSh: [122, 12, 0],
          rSh: [122, 12, 0],
          lElb: 10,
          rElb: 10,
          lHip: [58, 0, 0],
          rHip: [58, 0, 0],
          lKnee: 122,
          rKnee: 122,
          allowBentLegs: true,
          legsTogether: true,
          lFootFlat: true,
          rFootFlat: true,
          anchor: { joint: 'feetMid', to: 's1.beamTop' },
        }),
        // F2 (Frame 3): true body-wave C-arch — hips thrust open (lHip/rHip: -14), knees bent, torso arched back smoothly
        ph('bw_2', 'core', {
          station: 2,
          pos: [stations[2], 1.84, 0],
          pitch: -34,
          twist: 0,
          arch: 32,
          headTilt: 24,
          lSh: [166, 10, 0],
          rSh: [166, 10, 0],
          lElb: 22,
          rElb: 22,
          allowBentArms: true,
          lHip: [-14, 0, 0],
          rHip: [-14, 0, 0],
          lKnee: 74,
          rKnee: 74,
          allowBentLegs: true,
          legsTogether: true,
          lFootFlat: true,
          rFootFlat: true,
          anchor: { joint: 'feetMid', to: 's2.beamTop' },
        }),
        // F3 (Frame 4): toe-balance stand tilted gently to the RIGHT (+14°, not left), standing leg straight, rLeg slightly bent
        ph('bw_3', 'setup', {
          station: 3,
          pos: [stations[3], 2.06, 0],
          pitch: 14,
          twist: 0,
          arch: 8,
          headTilt: 6,
          lSh: [164, 10, 0],
          rSh: [164, 10, 0],
          lElb: 8,
          rElb: 8,
          lHip: [0, 0, 0],
          rHip: [34, 0, 0],
          lKnee: 0,
          rKnee: 46,
          allowBentLegs: true,
          legsTogether: false,
          lFootFlat: true,
          rFootFlat: false,
          anchor: { joint: 'lFoot', to: 's3.beamTop' },
        }),
        // F4: tall finish with the previously bent leg (rLeg) now stepped in front (both feet level on beam!)
        ph('bw_4', 'exit', {
          station: 4,
          pos: [stations[4], 2.08, 0],
          pitch: 0,
          twist: 0,
          arch: 6,
          lSh: [172, 8, 0],
          rSh: [172, 8, 0],
          lElb: 0,
          rElb: 0,
          lHip: [-14, 0, 0],
          rHip: [14, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: false,
          lFootFlat: true,
          rFootFlat: true,
          anchor: { joint: 'feetMid', to: 's4.beamTop' },
        }),
      ],
      arrows: [],
    },
  );
}

// ---------------------------------------------------------------------------
// 10. cop-wag-BB-4.102 — Needle scale / fwd hold above head / scale forward (2 s.) (approved)
// ---------------------------------------------------------------------------
function buildBB4102() {
  return bbMeta(
    'cop-wag-BB-4.102',
    'Standing split forward with hand support in front of support leg (180°) – needle scale (2 s.); stand on one leg with foot of free leg in forward hold above head (2 s.); scale forward, support leg extended (180°) (2 s.)',
    'public/cop-media/skills/wag/BB/BB_4.102_A.webp',
    {
      isStatic: true,
      layout: { rowGapPx: 14, paddingPx: 10 },
      rows: [
        {
          id: 'needle_and_fwd_hold',
          label: 'Needle scale (2 s.) & Forward hold (2 s.)',
          isStatic: true,
          rig: sideRig(-2.2, 2.2, [-1.15, 1.15], 0.78),
          camera: { yaw: 5, pitch: 2, scale: 80 },
          segments: [
            ph('needle_scale', 'core', {
              station: 0,
              pos: [-1.15, 2.06, 0],
              pitch: 152,
              twist: 0,
              arch: 4,
              headTilt: 10,
              lSh: [164, 8, 0],
              rSh: [164, 8, 0],
              lElb: 0,
              rElb: 0,
              lHip: [152, 0, 0],
              rHip: [-28, 0, 0],
              lKnee: 0,
              rKnee: 0,
              lFootFlat: true,
              rFootFlat: false,
              handFlat: true,
              straightArms: 'up',
              anchor: { joint: 'lFoot', to: 's0.beamTop' },
              pins: {
                lHand: { pos: [-0.74, BEAM_Y, -0.04], flat: true, surfaceNormal: [0, 1, 0] },
                rHand: { pos: [-0.74, BEAM_Y, 0.04], flat: true, surfaceNormal: [0, 1, 0] },
              },
            }),
            ph('fwd_leg_hold', 'core', {
              station: 1,
              pos: [1.15, 2.08, 0],
              pitch: -4,
              twist: 0,
              arch: 4,
              headTilt: 6,
              lSh: [154, 12, 0],
              rSh: [154, 12, 0],
              lElb: 12,
              rElb: 12,
              lHip: [-4, 0, 0],
              rHip: [166, 0, 0],
              lKnee: 0,
              rKnee: 0,
              lFootFlat: true,
              rFootFlat: false,
              anchor: { joint: 'lFoot', to: 's1.beamTop' },
            }),
          ],
          arrows: [
            { id: 'hb_needle', type: 'holdBadge', phase: 0, text: '2s', offset: [0.1, -1.02, 0] },
            { id: 'hb_fwdhold', type: 'holdBadge', phase: 1, text: '2s', offset: [0, -1.02, 0] },
          ],
        },
        {
          id: 'scale_forward_180',
          label: 'Scale forward 180° (2 s.)',
          isStatic: true,
          rig: sideRig(-1.55, 1.55, [0], 0.78),
          camera: { yaw: 5, pitch: 2, scale: 80 },
          segments: [
            ph('scale_fwd', 'core', {
              station: 0,
              pos: [0, 2.08, 0],
              pitch: 74,
              twist: 0,
              arch: 18,
              headTilt: 24,
              lSh: [172, 10, 0],
              rSh: [172, 10, 0],
              lElb: 0,
              rElb: 0,
              lHip: [74, 0, 0],
              rHip: [-106, 0, 0],
              lKnee: 0,
              rKnee: 0,
              lFootFlat: true,
              rFootFlat: false,
              anchor: { joint: 'lFoot', to: 's0.beamTop' },
            }),
          ],
          arrows: [
            { id: 'hb_scale', type: 'holdBadge', phase: 0, text: '2s', offset: [0, -1.02, 0] },
          ],
        },
      ],
    },
  );
}

// ---------------------------------------------------------------------------
// 11. cop-wag-BB-4.105 — Roll backward with hand support on top of the beam
// ---------------------------------------------------------------------------
function buildBB4105() {
  const stations = [-2.2, -1.1, 0, 1.1, 2.2];
  return bbMeta(
    'cop-wag-BB-4.105',
    'Roll backward with hand support on top of the beam – landing on one or both feet',
    'public/cop-media/skills/wag/BB/BB_4.105_A.webp',
    {
      rig: sideRig(-2.75, 2.75, stations, 0.82),
      camera: { yaw: 5, pitch: 2, scale: 82 },
      segments: [
        // F0 (Frame 1): shoulders forward matching F4 (pitch: -14 at twist: 180 leans forward toward -X)
        ph('rb_0', 'entry', {
          station: 0,
          pos: [stations[0], 1.88, 0],
          pitch: -14,
          twist: 180,
          arch: -6,
          lSh: [88, 10, 0],
          rSh: [88, 10, 0],
          lElb: 6,
          rElb: 6,
          lHip: [68, 0, 0],
          rHip: [68, 0, 0],
          lKnee: 70,
          rKnee: 70,
          allowBentLegs: true,
          legsTogether: true,
          lFootFlat: true,
          rFootFlat: true,
          anchor: { joint: 'feetMid', to: 's0.beamTop' },
        }),
        // F1 (Frame 2): butt touching the beam (pos.y = 1.36), hands raised by shoulders/ears
        ph('rb_1', 'setup', {
          station: 1,
          pos: [stations[1], 1.36, 0],
          pitch: 32,
          twist: 180,
          arch: -16,
          lSh: [134, 16, 0],
          rSh: [134, 16, 0],
          lElb: 120,
          rElb: 120,
          allowBentArms: true,
          lHip: [122, 0, 0],
          rHip: [122, 0, 0],
          lKnee: 118,
          rKnee: 118,
          allowBentLegs: true,
          legsTogether: true,
          lFootFlat: false,
          rFootFlat: false,
        }),
        // F2 (Frame 3): rolling on back — upper back/shoulders touching beam directly (thorax.y≈1.31), hands planted past shoulders (+0.46) with elbows bending UPWARD
        ph('rb_2', 'core', {
          station: 2,
          pos: [stations[2], 1.50, 0],
          pitch: 122,
          twist: 180,
          arch: -20,
          headTilt: -26,
          lSh: [54, 14, 0],
          rSh: [54, 14, 0],
          lElb: 94,
          rElb: 94,
          allowBentArms: true,
          lHip: [126, 0, 0],
          rHip: [126, 0, 0],
          lKnee: 110,
          rKnee: 110,
          allowBentLegs: true,
          legsTogether: true,
          handFlat: true,
          lFootFlat: false,
          rFootFlat: false,
          pins: {
            lHand: { pos: [stations[2] + 0.46, BEAM_Y, 0.05], flat: true, surfaceNormal: [0, 1, 0], pole: [0.3, 1, 0] },
            rHand: { pos: [stations[2] + 0.46, BEAM_Y, -0.05], flat: true, surfaceNormal: [0, 1, 0], pole: [0.3, 1, 0] },
          },
        }),
        // F3 (Frame 4): upside down push — head ON TOP of beam (hd.y≈1.35), knees clearly UP IN THE AIR, hands flat
        ph('rb_3', 'setup', {
          station: 3,
          pos: [stations[3], 1.92, 0],
          pitch: 204,
          twist: 180,
          arch: -14,
          headTilt: -24,
          lSh: [148, 16, 0],
          rSh: [148, 16, 0],
          lElb: 58,
          rElb: 58,
          allowBentArms: true,
          lHip: [96, 0, 0],
          rHip: [96, 0, 0],
          lKnee: 94,
          rKnee: 94,
          allowBentLegs: true,
          legsTogether: true,
          handFlat: true,
          lFootFlat: false,
          rFootFlat: false,
          pins: {
            lHand: { pos: [stations[3] + 0.06, BEAM_Y, 0.05], flat: true, surfaceNormal: [0, 1, 0] },
            rHand: { pos: [stations[3] + 0.06, BEAM_Y, -0.05], flat: true, surfaceNormal: [0, 1, 0] },
          },
        }),
        // F4 (Frame 5): crouch stand facing left matching Frame 1
        ph('rb_4', 'exit', {
          station: 4,
          pos: [stations[4], 1.88, 0],
          pitch: 346,
          twist: 180,
          arch: -6,
          lSh: [88, 10, 0],
          rSh: [88, 10, 0],
          lElb: 6,
          rElb: 6,
          lHip: [68, 0, 0],
          rHip: [68, 0, 0],
          lKnee: 70,
          rKnee: 70,
          allowBentLegs: true,
          legsTogether: true,
          lFootFlat: true,
          rFootFlat: true,
          anchor: { joint: 'feetMid', to: 's4.beamTop' },
        }),
      ],
      arrows: [
        { id: 'rb_arc', type: 'swingArc', pivot: [-0.45, 2.38, 0], radius: 0.34, startDeg: 155, endDeg: -20 },
      ],
    },
  );
}

// ---------------------------------------------------------------------------
// 12. cop-wag-BB-4.202 — Clear pike support with legs together (2 s.)
// Butt shifted slightly forward (+X) relative to beam while keeping hands pinned on beamTop
// ---------------------------------------------------------------------------
function buildBB4202() {
  return bbMeta(
    'cop-wag-BB-4.202',
    'Clear pike support with legs together (2 s.)',
    'public/cop-media/skills/wag/BB/BB_4.202_B.webp',
    {
      isStatic: true,
      rig: endRig([0], 0),
      camera: { yaw: 5, pitch: 2, scale: 82 },
      segments: [
        ph('clear_pike', 'core', {
          station: 0,
          pos: [0.16, 1.78, 0],
          pitch: -14,
          twist: 0,
          arch: -6,
          headTilt: 6,
          lSh: [-18, 10, 0],
          rSh: [-18, 10, 0],
          lElb: 0,
          rElb: 0,
          lHip: [162, 0, 0],
          rHip: [162, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
          lFootFlat: false,
          rFootFlat: false,
          handFlat: true,
          straightArms: [0.16, 0.98, 0],
          pins: beamHandPins(0, 0.06, 0, 's0.beamTop'),
        }),
      ],
      arrows: [
        { id: 'cp_2s', type: 'holdBadge', phase: 0, text: '2s', offset: [0.55, -0.35, 0] },
      ],
    },
  );
}

// ---------------------------------------------------------------------------
// 13. cop-wag-BB-4.204 — Free shoulder roll forward w/ hip extension, no hand support
// Top: 6f matching CoP (more upright F1, bent-leg dive & roll F2-F3, upright seated F4 w/ feet on beam, tuck stand, stand)
// Bottom: 7f matching CoP (straddle F1-F3, stomach on beam w/ vertical body F4, candlestick F5, sit, tuck stand)
// ---------------------------------------------------------------------------
function buildBB4204() {
  const s1 = [-2.75, -1.65, -0.55, 0.55, 1.65, 2.75];
  const s2 = [-3.3, -2.2, -1.1, 0, 1.1, 2.2, 3.3];
  return bbMeta(
    'cop-wag-BB-4.204',
    'Free shoulder roll forward with hip extension and without hand support to sit position or tuck stand',
    'public/cop-media/skills/wag/BB/BB_4.204_B.webp',
    {
      layout: { rowGapPx: 14, paddingPx: 10 },
      rows: [
        {
          id: 'free_roll_tuck_stand',
          label: 'Free shoulder roll to tuck stand',
          rig: sideRig(-3.3, 3.3, s1, 0.8),
          camera: { yaw: 5, pitch: 2, scale: 72 },
          segments: [
            // F0 (Frame 1): shoulders more upright (pitch: 14)
            ph('fr1_0', 'entry', {
              station: 0,
              pos: [s1[0], 1.88, 0],
              pitch: 14,
              twist: 0,
              arch: 4,
              lSh: [132, 12, 0],
              rSh: [132, 12, 0],
              lElb: 0,
              rElb: 0,
              lHip: [74, 0, 0],
              rHip: [74, 0, 0],
              lKnee: 84,
              rKnee: 84,
              allowBentLegs: true,
              legsTogether: true,
              lFootFlat: true,
              rFootFlat: true,
              anchor: { joint: 'feetMid', to: 's0.beamTop' },
            }),
            // F1 (Frame 2): forward dive crouch with BENT legs, arms forward without touching beam
            ph('fr1_1', 'setup', {
              station: 1,
              pos: [s1[1], 1.76, 0],
              pitch: 72,
              twist: 0,
              arch: 0,
              lSh: [122, 12, 0],
              rSh: [122, 12, 0],
              lElb: 0,
              rElb: 0,
              lHip: [112, 0, 0],
              rHip: [112, 0, 0],
              lKnee: 94,
              rKnee: 94,
              allowBentLegs: true,
              legsTogether: true,
              lFootFlat: true,
              rFootFlat: true,
              anchor: { joint: 'feetMid', to: 's1.beamTop' },
            }),
            // F2 (Frame 3): shoulder roll with bent/extending legs — head/shoulders ON TOP of beam (hd.y≈1.34)
            ph('fr1_2', 'core', {
              station: 2,
              pos: [s1[2], 1.90, 0],
              pitch: 156,
              twist: 0,
              arch: -6,
              headTilt: -24,
              lSh: [152, 22, 0],
              rSh: [152, 22, 0],
              lElb: 0,
              rElb: 0,
              lHip: [62, 0, 0],
              rHip: [62, 0, 0],
              lKnee: 46,
              rKnee: 46,
              allowBentLegs: true,
              legsTogether: true,
              lFootFlat: false,
              rFootFlat: false,
            }),
            // F3 (Frame 4): upright seated tuck recovery (less tilted) with FEET TOUCHING THE BEAM!
            ph('fr1_3', 'setup', {
              station: 3,
              pos: [s1[3], 1.44, 0],
              pitch: 356,
              twist: 0,
              arch: -4,
              lSh: [24, 16, 0],
              rSh: [24, 16, 0],
              lElb: 14,
              rElb: 14,
              lHip: [126, 0, 0],
              rHip: [126, 0, 0],
              lKnee: 126,
              rKnee: 126,
              allowBentLegs: true,
              legsTogether: true,
              lFootFlat: true,
              rFootFlat: true,
              anchor: { joint: 'feetMid', to: 's3.beamTop' },
            }),
            // F4 (Frame 5): tuck stand arms forward
            ph('fr1_4', 'setup', {
              station: 4,
              pos: [s1[4], 1.82, 0],
              pitch: 368,
              twist: 0,
              arch: -4,
              lSh: [88, 10, 0],
              rSh: [88, 10, 0],
              lElb: 0,
              rElb: 0,
              lHip: [96, 0, 0],
              rHip: [96, 0, 0],
              lKnee: 108,
              rKnee: 108,
              allowBentLegs: true,
              legsTogether: true,
              lFootFlat: true,
              rFootFlat: true,
              anchor: { joint: 'feetMid', to: 's4.beamTop' },
            }),
            // F5 (Frame 6): tall stand arms overhead
            ph('fr1_5', 'exit', {
              pose: 'stand_arms_up',
              station: 5,
              pos: [s1[5], 2.08, 0],
              pitch: 360,
              twist: 0,
              legsTogether: true,
              lFootFlat: true,
              rFootFlat: true,
              anchor: { joint: 'feetMid', to: 's5.beamTop' },
            }),
          ],
          arrows: [
            { id: 'fr1_arc', type: 'swingArc', pivot: [0.0, 2.38, 0], radius: 0.32, startDeg: 155, endDeg: -20 },
          ],
        },
        {
          id: 'free_roll_from_sit',
          label: 'From cross sit to candlestick & tuck stand',
          rig: sideRig(-3.85, 3.85, s2, 0.8),
          camera: { yaw: 5, pitch: 2, scale: 66 },
          segments: [
            // F0 (Orig 1): straddle cross sit — butt touching beam top directly (y=1.32)
            ph('fr2_0', 'entry', {
              station: 0,
              pos: [s2[0], 1.32, 0],
              pitch: -6,
              twist: 0,
              arch: -4,
              lSh: [42, 34, 0],
              rSh: [42, 34, 0],
              lElb: 0,
              rElb: 0,
              lHip: [108, 28, 0],
              rHip: [108, 28, 0],
              lKnee: 0,
              rKnee: 0,
              lFootFlat: false,
              rFootFlat: false,
            }),
            // F1 (Orig 2): leaning forward on beam (pelvis touching beam y=1.32) with STRADDLE legs outside beam
            ph('fr2_1', 'setup', {
              station: 1,
              pos: [s2[1], 1.32, 0],
              pitch: 46,
              twist: 0,
              arch: 2,
              lSh: [62, 22, 0],
              rSh: [62, 22, 0],
              lElb: 0,
              rElb: 0,
              lHip: [22, 42, 0],
              rHip: [22, 42, 0],
              lKnee: 24,
              rKnee: 24,
              allowBentLegs: true,
              lFootFlat: false,
              rFootFlat: false,
            }),
            // F2 (Orig 3): stomach touching beam directly (y=1.31) with STRADDLE legs swinging back
            ph('fr2_2', 'setup', {
              station: 2,
              pos: [s2[2], 1.31, 0],
              pitch: 84,
              twist: 0,
              arch: 12,
              headTilt: 14,
              lSh: [76, 22, 0],
              rSh: [76, 22, 0],
              lElb: 0,
              rElb: 0,
              lHip: [-18, 38, 0],
              rHip: [-18, 38, 0],
              lKnee: 0,
              rKnee: 0,
              lFootFlat: false,
              rFootFlat: false,
            }),
            // F3 (Orig 4): chest/shoulders on beam, head ON TOP of beam (never through), body VERTICAL
            ph('fr2_3', 'core', {
              station: 3,
              pos: [s2[3], 1.74, 0],
              pitch: 158,
              twist: 0,
              arch: 22,
              headTilt: 24,
              lSh: [148, 22, 0],
              rSh: [148, 22, 0],
              lElb: 0,
              rElb: 0,
              lHip: [18, 0, 0],
              rHip: [18, 0, 0],
              lKnee: 0,
              rKnee: 0,
              legsTogether: true,
              lFootFlat: false,
              rFootFlat: false,
            }),
            // F4 (Orig 5): vertical candlestick on shoulders (shoulders/head cleanly ON beam, hd.y≈1.31)
            ph('fr2_4', 'core', {
              station: 4,
              pos: [s2[4], 1.90, 0],
              pitch: 184,
              twist: 0,
              arch: 2,
              headTilt: -18,
              lSh: [152, 26, 0],
              rSh: [152, 26, 0],
              lElb: 0,
              rElb: 0,
              lHip: [0, 0, 0],
              rHip: [0, 0, 0],
              lKnee: 0,
              rKnee: 0,
              legsTogether: true,
              lFootFlat: false,
              rFootFlat: false,
            }),
            // F5 (Orig 6): rolling forward — BACK still touching the beam directly (y=1.32)!
            ph('fr2_5', 'setup', {
              station: 5,
              pos: [s2[5], 1.32, 0],
              pitch: 274,
              twist: 0,
              arch: -6,
              headTilt: -18,
              lSh: [96, 16, 0],
              rSh: [96, 16, 0],
              lElb: 10,
              rElb: 10,
              lHip: [104, 0, 0],
              rHip: [104, 0, 0],
              lKnee: 0,
              rKnee: 0,
              legsTogether: true,
              lFootFlat: false,
              rFootFlat: false,
            }),
            // F6 (Orig 7): tuck stand exit
            ph('fr2_6', 'exit', {
              station: 6,
              pos: [s2[6], 1.86, 0],
              pitch: 366,
              twist: 0,
              arch: -4,
              lSh: [88, 12, 0],
              rSh: [88, 12, 0],
              lElb: 6,
              rElb: 6,
              lHip: [74, 0, 0],
              rHip: [74, 0, 0],
              lKnee: 78,
              rKnee: 78,
              allowBentLegs: true,
              legsTogether: true,
              lFootFlat: true,
              rFootFlat: true,
              anchor: { joint: 'feetMid', to: 's6.beamTop' },
            }),
          ],
          arrows: [
            { id: 'fr2_arc', type: 'swingArc', pivot: [0.55, 2.48, 0], radius: 0.34, startDeg: 155, endDeg: -20 },
          ],
        },
      ],
    },
  );
}

// ---------------------------------------------------------------------------
// 14. cop-wag-BB-4.206 — Roll sideward through neck stand
// Start: kneeling on beam (legs bent behind); Top: legs TOGETHER holding beam from behind;
// Bottom: F1 kneel, F2 & F4 STRADDLE holding beam, F3 vertical legs together holding beam.
// ---------------------------------------------------------------------------
function buildBB4206() {
  const stations = [-2.55, -1.28, 0, 1.28, 2.55];
  const makeRow = (id, label, straddleFlanks) => ({
    id,
    label,
    rig: sideRig(-3.15, 3.15, stations, 0.65),
    camera: { yaw: 5, pitch: 5, scale: 70 },
    segments: [
      // F0: kneeling on top of the beam facing viewer with lower legs bent behind!
      ph(`${id}_0`, 'entry', {
        station: 0,
        pos: [stations[0], 1.68, 0.0],
        pitch: 0,
        twist: 90,
        arch: 4,
        lSh: [152, 24, 0],
        rSh: [152, 24, 0],
        lElb: 0,
        rElb: 0,
        lHip: [0, 0, 0],
        rHip: [0, 0, 0],
        lKnee: 118,
        rKnee: 118,
        allowBentLegs: true,
        legsTogether: true,
        lFootFlat: false,
        rFootFlat: false,
      }),
      // F1 (Frame 2): rolling sideward — lower arm (lArm, close to beam) grips beam under torso WITHOUT crossing body;
      // upper arm (rArm) arches cleanly over head to grip beam past head on the right!
      ph(`${id}_1`, 'setup', {
        station: 1,
        pos: [stations[1], 1.49, -0.04],
        pitch: 104,
        twist: 90,
        arch: 2,
        lSh: [24, 72, 0],
        rSh: [24, 72, 0],
        lElb: 76,
        rElb: 76,
        allowBentArms: true,
        lHip: straddleFlanks ? [0, 14, 0] : [56, 0, 0],
        rHip: straddleFlanks ? [0, 76, 0] : [56, 0, 0],
        lKnee: straddleFlanks ? 0 : 96,
        rKnee: straddleFlanks ? 0 : 96,
        allowBentLegs: !straddleFlanks,
        legsTogether: !straddleFlanks,
        lFootFlat: false,
        rFootFlat: false,
        handFlat: true,
        pins: {
          lHand: { pos: [stations[1] + 0.16, BEAM_Y, -0.03], flat: true, surfaceNormal: [0, 1, 0], pole: [-0.25, -0.08, -1.0] },
          rHand: { pos: [stations[1] + 0.64, BEAM_Y, -0.03], flat: true, surfaceNormal: [0, 1, 0], pole: [0.3, 1.0, 0.05] },
        },
      }),
      // F2 (Frame 3): inverted neck stand — shoulders ON beam, wide flared elbows with BOTH hands gripping beam!
      ph(`${id}_2`, 'core', {
        station: 2,
        pos: [stations[2], 1.88, -0.04],
        pitch: 180,
        twist: 90,
        arch: 2,
        headTilt: -22,
        lSh: [18, 86, 0],
        rSh: [18, 86, 0],
        lElb: 82,
        rElb: 82,
        allowBentArms: true,
        lHip: straddleFlanks ? [0, 0, 0] : [64, 0, 0],
        rHip: straddleFlanks ? [0, 0, 0] : [64, 0, 0],
        lKnee: straddleFlanks ? 0 : 102,
        rKnee: straddleFlanks ? 0 : 102,
        allowBentLegs: !straddleFlanks,
        legsTogether: true,
        lFootFlat: false,
        rFootFlat: false,
        handFlat: true,
        pins: {
          lHand: { pos: [stations[2] - 0.32, BEAM_Y, -0.03], flat: true, surfaceNormal: [0, 1, 0], pole: [-0.8, 0.6, 0] },
          rHand: { pos: [stations[2] + 0.32, BEAM_Y, -0.03], flat: true, surfaceNormal: [0, 1, 0], pole: [0.8, 0.6, 0] },
        },
      }),
      // F3 (Frame 4): rolling out sideward (exact mirror of F1) — lower arm (rArm, close to beam) grips beam under torso WITHOUT crossing;
      // upper arm (lArm) arches cleanly over head to grip beam past head on the left!
      ph(`${id}_3`, 'setup', {
        station: 3,
        pos: [stations[3], 1.49, -0.04],
        pitch: 256,
        twist: 90,
        arch: 2,
        lSh: [24, 72, 0],
        rSh: [24, 72, 0],
        lElb: 76,
        rElb: 76,
        allowBentArms: true,
        lHip: straddleFlanks ? [0, 76, 0] : [56, 0, 0],
        rHip: straddleFlanks ? [0, 14, 0] : [56, 0, 0],
        lKnee: straddleFlanks ? 0 : 96,
        rKnee: straddleFlanks ? 0 : 96,
        allowBentLegs: !straddleFlanks,
        legsTogether: !straddleFlanks,
        lFootFlat: false,
        rFootFlat: false,
        handFlat: true,
        pins: {
          lHand: { pos: [stations[3] - 0.64, BEAM_Y, -0.03], flat: true, surfaceNormal: [0, 1, 0], pole: [-0.3, 1.0, 0.05] },
          rHand: { pos: [stations[3] - 0.16, BEAM_Y, -0.03], flat: true, surfaceNormal: [0, 1, 0], pole: [0.25, -0.08, -1.0] },
        },
      }),
      // F4: side sit exit facing viewer with hands on beam beside hips
      ph(`${id}_4`, 'exit', {
        station: 4,
        pos: [stations[4], 1.52, 0.12],
        pitch: 360,
        twist: 90,
        arch: 2,
        lSh: [-8, 22, 0],
        rSh: [-8, 22, 0],
        lElb: 0,
        rElb: 0,
        lHip: [12, 0, 0],
        rHip: [12, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
        lFootFlat: false,
        rFootFlat: false,
      }),
    ],
    arrows: [
      { id: `${id}_arc`, type: 'swingArc', pivot: [-1.88, 1.96, 0], radius: 0.38, startDeg: 130, endDeg: 40 },
    ],
  });

  return bbMeta(
    'cop-wag-BB-4.206',
    'Roll sideward, body tucked, straddled, or stretched through neck stand, also with 1/2 turn (180°) over shoulder',
    'public/cop-media/skills/wag/BB/BB_4.206_B.webp',
    {
      layout: { rowGapPx: 14, paddingPx: 10 },
      rows: [
        makeRow('side_roll_tuck', 'Roll sideward tucked through neck stand', false),
        makeRow('side_roll_stretched', 'Roll sideward straddled / stretched through neck stand', true),
      ],
    },
  );
}

// ---------------------------------------------------------------------------
// 15 & 18. Sideward Piked-Straddle Rolls (4.207 with hands, 4.307 without hands)
// F0: deep forward side split (roll: 78) with shoulders low at foot/beam level;
// F1-F3: horizontal torso roll with HEAD TOWARD VIEWER (roll: 82) & twist 180 -> 270 -> 360;
// F4: sitting sideways on beam with legs apart!
// ---------------------------------------------------------------------------
function buildSideStraddleRoll({ id, nameEn, originalRef, withHands }) {
  const stations = [-2.75, -1.38, 0, 1.38, 2.75];

  return bbMeta(id, nameEn, originalRef, {
    rig: sideRig(-3.45, 3.45, stations, 0.65),
    camera: { yaw: 5, pitch: 8, scale: 68 },
    segments: [
      // F0 (Frame 1): deep forward-leaning side split (shoulders low at beam/foot level, legs flat along beam top)
      ph('sr_0', 'entry', {
        station: 0,
        pos: [stations[0], 1.38, -0.02],
        pitch: 0,
        roll: 80,
        twist: 90,
        activeTwistDeg: 270,
        arch: 6,
        headTilt: 24,
        lSh: [20, 82, 0],
        rSh: [20, 82, 0],
        lElb: 0,
        rElb: 0,
        lHip: [8, 86, 0],
        rHip: [8, 86, 0],
        lKnee: 0,
        rKnee: 0,
        lFootFlat: false,
        rFootFlat: false,
      }),
      // F1 (Frame 2): LEFT SIDE resting on beam (pitch:0, roll:86, twist:180 -> chest faces LEFT, NOT stomach on beam!),
      // upper leg (rLeg) straight HIGH VERTICAL UP, lower leg (lLeg) diagonally down-left behind beam
      ph('sr_1', 'setup', {
        station: 1,
        pos: [stations[1], 1.38, -0.14],
        pitch: 0,
        roll: 86,
        twist: 180,
        activeTwistDeg: 270,
        arch: -2,
        headTilt: 10,
        ...(withHands
          ? {
              lSh: [28, 48, 0],
              rSh: [112, 42, 0],
              lElb: 64,
              rElb: 72,
              allowBentArms: true,
              handFlat: true,
              pins: {
                lHand: { pos: [stations[1] - 0.16, BEAM_Y, 0.04], flat: true, surfaceNormal: [0, 1, 0] },
              },
            }
          : { lSh: [20, 62, 0], rSh: [14, 82, 0], lElb: 0, rElb: 0 }),
        lHip: [44, 34, 0],
        rHip: [18, 84, 0],
        lKnee: 0,
        rKnee: 0,
        lFootFlat: false,
        rFootFlat: false,
      }),
      // F2 (Frame 3): inverted V piked straddle — SHOULDERS TOUCHING BEAM (y=1.31, roll=88), hands gripping beam on 4.207
      ph('sr_2', 'core', {
        station: 2,
        pos: [stations[2], 1.31, -0.14],
        pitch: 0,
        roll: 88,
        twist: 270,
        activeTwistDeg: 270,
        arch: -4,
        ...(withHands
          ? {
              lSh: [-24, 48, 0],
              rSh: [-24, 48, 0],
              lElb: 68,
              rElb: 68,
              allowBentArms: true,
              handFlat: true,
              pins: {
                lHand: { pos: [stations[2] - 0.24, BEAM_Y, 0.04], flat: true, surfaceNormal: [0, 1, 0] },
                rHand: { pos: [stations[2] + 0.24, BEAM_Y, 0.04], flat: true, surfaceNormal: [0, 1, 0] },
              },
            }
          : { lSh: [16, 78, 0], rSh: [16, 78, 0], lElb: 0, rElb: 0 }),
        lHip: [66, 52, 0],
        rHip: [66, 52, 0],
        lKnee: 0,
        rKnee: 0,
        lFootFlat: false,
        rFootFlat: false,
      }),
      // F3 (Frame 4): RIGHT SIDE resting on beam (pitch:0, roll:86, twist:360 -> chest faces RIGHT, NOT stomach on beam!),
      // upper leg (lLeg) dead VERTICAL UP, lower leg (rLeg) extended right along/above beam
      ph('sr_3', 'setup', {
        station: 3,
        pos: [stations[3], 1.38, -0.14],
        pitch: 0,
        roll: 86,
        twist: 360,
        activeTwistDeg: 270,
        arch: -2,
        headTilt: 10,
        ...(withHands
          ? {
              lSh: [112, 42, 0],
              rSh: [28, 48, 0],
              lElb: 72,
              rElb: 64,
              allowBentArms: true,
              handFlat: true,
              pins: {
                rHand: { pos: [stations[3] + 0.16, BEAM_Y, 0.04], flat: true, surfaceNormal: [0, 1, 0] },
              },
            }
          : { lSh: [14, 82, 0], rSh: [20, 62, 0], lElb: 0, rElb: 0 }),
        lHip: [6, 86, 0],
        rHip: [84, -14, 0],
        lKnee: 0,
        rKnee: 0,
        lFootFlat: false,
        rFootFlat: false,
      }),
      // F4 (Frame 5): sitting sideways on beam with legs apart
      ph('sr_4', 'exit', {
        station: 4,
        pos: [stations[4], 1.48, 0.14],
        pitch: -12,
        roll: 0,
        twist: 480,
        activeTwistDeg: 270,
        arch: 2,
        lSh: [26, 16, 0],
        rSh: [26, 16, 0],
        lElb: 0,
        rElb: 0,
        lHip: [28, 14, 0],
        rHip: [12, 14, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: false,
        lFootFlat: false,
        rFootFlat: false,
      }),
    ],
    arrows: [
      { id: 'sr_arc', type: 'swingArc', pivot: [-2.75, 1.84, 0], radius: 0.36, startDeg: 145, endDeg: 35 },
    ],
  });
}

// ---------------------------------------------------------------------------
// 16. cop-wag-BB-4.304 — From cross sit, swing backward to shoulder roll forward w/ hand support
// Aligned with 13 bottom (straddle swing -> stomach on beam vertical -> candlestick -> sit -> tuck stand)
// ---------------------------------------------------------------------------
function buildBB4304() {
  const stations = [-3.3, -2.2, -1.1, 0, 1.1, 2.2, 3.3];
  return bbMeta(
    'cop-wag-BB-4.304',
    'From cross sit, swing backward to shoulder roll forward with hip extension and hand support to sit position or to tuck stand',
    'public/cop-media/skills/wag/BB/BB_4.304_C.webp',
    {
      rig: sideRig(-3.85, 3.85, stations, 0.78),
      camera: { yaw: 5, pitch: 2, scale: 66 },
      segments: [
        // F0: cross sit — butt touching beam directly (y=1.32)
        ph('cr_0', 'entry', {
          station: 0,
          pos: [stations[0], 1.32, 0],
          pitch: -6,
          twist: 0,
          arch: -4,
          lSh: [26, 16, 0],
          rSh: [26, 16, 0],
          lElb: 18,
          rElb: 18,
          allowBentArms: true,
          lHip: [110, 20, 0],
          rHip: [110, 20, 0],
          lKnee: 0,
          rKnee: 0,
          lFootFlat: false,
          rFootFlat: false,
        }),
        // F1: leaning forward — pelvis touching beam (y=1.32)
        ph('cr_1', 'setup', {
          station: 1,
          pos: [stations[1], 1.32, 0],
          pitch: 36,
          twist: 0,
          arch: 4,
          lSh: [82, 12, 0],
          rSh: [82, 12, 0],
          lElb: 0,
          rElb: 0,
          lHip: [22, 34, 0],
          rHip: [22, 34, 0],
          lKnee: 28,
          rKnee: 28,
          allowBentLegs: true,
          lFootFlat: false,
          rFootFlat: false,
        }),
        // F2: stomach touching beam directly (y=1.31)
        ph('cr_2', 'setup', {
          station: 2,
          pos: [stations[2], 1.31, 0],
          pitch: 84,
          twist: 0,
          arch: 14,
          headTilt: 14,
          lSh: [128, 14, 0],
          rSh: [128, 14, 0],
          lElb: 0,
          rElb: 0,
          lHip: [-18, 0, 0],
          rHip: [-18, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
          lFootFlat: false,
          rFootFlat: false,
        }),
        // F3: chest/shoulders on beam, head ON TOP of beam (never through), straight legs vertical skyward
        ph('cr_3', 'core', {
          station: 3,
          pos: [stations[3], 1.74, 0],
          pitch: 156,
          twist: 0,
          arch: 22,
          headTilt: 24,
          lSh: [148, 14, 0],
          rSh: [148, 14, 0],
          lElb: 14,
          rElb: 14,
          allowBentArms: true,
          lHip: [18, 0, 0],
          rHip: [18, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
          lFootFlat: false,
          rFootFlat: false,
        }),
        // F4: vertical candlestick on shoulders w/ hands holding beam (head ON beam, hd.y≈1.31)
        ph('cr_4', 'core', {
          station: 4,
          pos: [stations[4], 1.90, 0],
          pitch: 184,
          twist: 0,
          arch: 2,
          headTilt: -18,
          lSh: [144, 18, 0],
          rSh: [144, 18, 0],
          lElb: 42,
          rElb: 42,
          allowBentArms: true,
          lHip: [0, 0, 0],
          rHip: [0, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
          lFootFlat: false,
          rFootFlat: false,
        }),
        // F5: rolling forward — BACK touching the beam directly (y=1.32)
        ph('cr_5', 'setup', {
          station: 5,
          pos: [stations[5], 1.32, 0],
          pitch: 274,
          twist: 0,
          arch: -6,
          headTilt: -18,
          lSh: [96, 14, 0],
          rSh: [96, 14, 0],
          lElb: 10,
          rElb: 10,
          lHip: [104, 0, 0],
          rHip: [104, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
          lFootFlat: false,
          rFootFlat: false,
        }),
        // F6: tuck stand exit
        ph('cr_6', 'exit', {
          station: 6,
          pos: [stations[6], 1.86, 0],
          pitch: 366,
          twist: 0,
          arch: -4,
          lSh: [88, 12, 0],
          rSh: [88, 12, 0],
          lElb: 6,
          rElb: 6,
          lHip: [74, 0, 0],
          rHip: [74, 0, 0],
          lKnee: 78,
          rKnee: 78,
          allowBentLegs: true,
          legsTogether: true,
          lFootFlat: true,
          rFootFlat: true,
          anchor: { joint: 'feetMid', to: 's6.beamTop' },
        }),
      ],
      arrows: [
        { id: 'cr_arc', type: 'swingArc', pivot: [0.55, 2.48, 0], radius: 0.34, startDeg: 155, endDeg: -20 },
      ],
    },
  );
}

// ---------------------------------------------------------------------------
// 17. cop-wag-BB-4.306 — Roll sideward, body stretched without hand support (end-on)
// F1 & F4: SUPINE (lying on BACK, pitch: -90, twist: 0/360) with deep arch over beam!
// Widened station spacing (2.2m apart) so horizontal F2 & F3 have zero overlap.
// ---------------------------------------------------------------------------
function buildBB4306() {
  const stations = [-3.3, -1.1, 1.1, 3.3];
  return bbMeta(
    'cop-wag-BB-4.306',
    'Roll sideward, body stretched without hand support',
    'public/cop-media/skills/wag/BB/BB_4.306_C.webp',
    {
      rig: endRig(stations, 0),
      camera: { yaw: 5, pitch: 2, scale: 62 },
      segments: [
        // F0: SUPINE (on back, head left, feet right) deeply arched over s0
        ph('ls_0', 'entry', {
          station: 0,
          pos: [stations[0], 1.46, 0],
          pitch: -90,
          twist: 0,
          activeTwistDeg: 360,
          arch: 38,
          headTilt: 24,
          lSh: [148, 10, 0],
          rSh: [148, 10, 0],
          lElb: 0,
          rElb: 0,
          lHip: [-38, 0, 0],
          rHip: [-38, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
          lFootFlat: false,
          rFootFlat: false,
        }),
        // F1: horizontal stretched longitudinal roll (twist: 120, head left, feet right)
        ph('ls_1', 'core', {
          station: 1,
          pos: [stations[1], 1.44, 0],
          pitch: -90,
          twist: 120,
          activeTwistDeg: 360,
          arch: 6,
          lSh: [172, 10, 0],
          rSh: [172, 10, 0],
          lElb: 0,
          rElb: 0,
          lHip: [-4, 0, 0],
          rHip: [-4, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
          lFootFlat: false,
          rFootFlat: false,
        }),
        // F2: horizontal stretched longitudinal roll (twist: 240)
        ph('ls_2', 'core', {
          station: 2,
          pos: [stations[2], 1.44, 0],
          pitch: -90,
          twist: 240,
          activeTwistDeg: 360,
          arch: 6,
          lSh: [172, 10, 0],
          rSh: [172, 10, 0],
          lElb: 0,
          rElb: 0,
          lHip: [-4, 0, 0],
          rHip: [-4, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
          lFootFlat: false,
          rFootFlat: false,
        }),
        // F3: SUPINE finish deeply arched over s3
        ph('ls_3', 'exit', {
          station: 3,
          pos: [stations[3], 1.46, 0],
          pitch: -90,
          twist: 360,
          activeTwistDeg: 360,
          arch: 38,
          headTilt: 24,
          lSh: [148, 10, 0],
          rSh: [148, 10, 0],
          lElb: 0,
          rElb: 0,
          lHip: [-38, 0, 0],
          rHip: [-38, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
          lFootFlat: false,
          rFootFlat: false,
        }),
      ],
      arrows: [
        { id: 'ls_arc1', type: 'swingArc', pivot: [-1.1, 1.46, 0], radius: 0.3, startDeg: 60, endDeg: 165 },
        { id: 'ls_arc2', type: 'swingArc', pivot: [1.1, 1.46, 0], radius: 0.3, startDeg: 60, endDeg: 165 },
      ],
    },
  );
}

// ---------------------------------------------------------------------------
// 19. cop-wag-BB-5.208 — Round-off
// F2 (Frame 3): hands flipped to cartwheel-style orientation (matching CoP back-facing entry!)
// ---------------------------------------------------------------------------
function buildBB5208() {
  const stations = [-2.95, -1.78, -0.62, 0.56, 1.76, 2.95];
  return bbMeta(
    'cop-wag-BB-5.208',
    'Round-off',
    'public/cop-media/skills/wag/BB/BB_5.208_B.webp',
    {
      rig: sideRig(-3.45, 3.45, stations, 0.8),
      camera: { yaw: 5, pitch: 2, scale: 74 },
      segments: [
        ph('ro_0', 'entry', {
          station: 0,
          pos: [stations[0], 2.08, 0],
          pitch: 4,
          twist: 0,
          arch: 4,
          lSh: [170, 8, 0],
          rSh: [170, 8, 0],
          lElb: 0,
          rElb: 0,
          lHip: [4, 0, 0],
          rHip: [42, 0, 0],
          lKnee: 0,
          rKnee: 0,
          lFootFlat: true,
          rFootFlat: false,
          anchor: { joint: 'lFoot', to: 's0.beamTop' },
        }),
        ph('ro_1', 'setup', {
          station: 1,
          pos: [stations[1], 1.94, 0],
          pitch: 56,
          twist: 0,
          arch: 4,
          headTilt: 16,
          lSh: [174, 8, 0],
          rSh: [174, 8, 0],
          lElb: 0,
          rElb: 0,
          lHip: [-24, 0, 0],
          rHip: [82, 0, 0],
          lKnee: 0,
          rKnee: 46,
          allowBentLegs: true,
          lFootFlat: false,
          rFootFlat: true,
          anchor: { joint: 'rFoot', to: 's1.beamTop' },
        }),
        // F2 (Frame 3): true cartwheel handstand with legs apart (centered symmetric pins matching cop-wag-BB-4.107 cw_2!)
        ph('ro_2', 'setup', {
          station: 2,
          pos: [stations[2], 2.22, 0],
          pitch: 172,
          twist: -90,
          activeTwistDeg: -180,
          arch: 2,
          headTilt: 14,
          lSh: [168, 12, 0],
          rSh: [168, 12, 0],
          lElb: 0,
          rElb: 0,
          lHip: [0, 62, 0],
          rHip: [0, 42, 0],
          lKnee: 0,
          rKnee: 0,
          lFootFlat: false,
          rFootFlat: false,
          handFlat: true,
          straightArms: 'up',
          pins: {
            rHand: { pos: [stations[2] - 0.13, BEAM_Y, 0.0], flat: true, surfaceNormal: [0, 1, 0] },
            lHand: { pos: [stations[2] + 0.13, BEAM_Y, 0.0], flat: true, surfaceNormal: [0, 1, 0] },
          },
        }),
        // F3 (Frame 4): inverted snap-together almost SIDEWAYS (twist: -158, NOT stomach to viewer!)
        ph('ro_3', 'core', {
          station: 3,
          pos: [stations[3], 2.22, 0],
          pitch: 180,
          twist: -158,
          activeTwistDeg: -180,
          arch: 4,
          headTilt: 16,
          lSh: [172, 8, 0],
          rSh: [172, 8, 0],
          lElb: 0,
          rElb: 0,
          lHip: [0, 0, 0],
          rHip: [0, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
          lFootFlat: false,
          rFootFlat: false,
          handFlat: true,
          straightArms: 'up',
          pins: {
            rHand: { pos: [stations[3] - 0.04, BEAM_Y, -0.04], flat: true, surfaceNormal: [0, 1, 0] },
            lHand: { pos: [stations[3] + 0.04, BEAM_Y, 0.04], flat: true, surfaceNormal: [0, 1, 0] },
          },
        }),
        ph('ro_4', 'setup', {
          station: 4,
          pos: [stations[4], 2.24, 0],
          pitch: 282,
          twist: -180,
          activeTwistDeg: -180,
          arch: -10,
          headTilt: -6,
          lSh: [164, 8, 0],
          rSh: [164, 8, 0],
          lElb: 0,
          rElb: 0,
          lHip: [34, 0, 0],
          rHip: [34, 0, 0],
          lKnee: 0,
          rKnee: 0,
          legsTogether: true,
          lFootFlat: false,
          rFootFlat: false,
        }),
        ph('ro_5', 'exit', {
          pose: 'landing',
          station: 5,
          pos: [stations[5], 2.02, 0],
          pitch: 350,
          twist: -180,
          activeTwistDeg: 0,
          legsTogether: true,
          lFootFlat: true,
          rFootFlat: true,
          anchor: { joint: 'feetMid', to: 's5.beamTop' },
        }),
      ],
      arrows: [
        { id: 'ro_arc', type: 'swingArc', pivot: [-0.62, 1.9, 0], radius: 0.92, startDeg: 132, endDeg: 82 },
      ],
    },
  );
}

// ---------------------------------------------------------------------------
// 20. cop-wag-BB-5.508 — Free round-off tucked or piked – take-off from both feet
// Bottom (piked): 1/2 twist happens while body is STRAIGHT on F2, THEN deep pike on F3!
// ---------------------------------------------------------------------------
function buildBB5508() {
  const sTuck = [-2.1, -0.7, 0.7, 2.1];
  const sPike = [-3.0, -1.8, -0.6, 0.6, 1.8, 3.0];

  return bbMeta(
    'cop-wag-BB-5.508',
    'Free round-off tucked or piked – take-off from both feet',
    'public/cop-media/skills/wag/BB/BB_5.508_E.webp',
    {
      layout: { rowGapPx: 14, paddingPx: 10 },
      rows: [
        {
          id: 'free_ro_tucked',
          label: 'Free round-off tucked',
          rig: sideRig(-2.65, 2.65, sTuck, 0.85),
          camera: { yaw: 5, pitch: 2, scale: 78 },
          segments: [
            ph('ft_0', 'entry', {
              station: 0,
              pos: [sTuck[0], 2.02, 0],
              pitch: 18,
              twist: 0,
              arch: 4,
              lSh: [134, 12, 0],
              rSh: [134, 12, 0],
              lElb: 0,
              rElb: 0,
              lHip: [22, 0, 0],
              rHip: [22, 0, 0],
              lKnee: 24,
              rKnee: 24,
              allowBentLegs: true,
              legsTogether: true,
              lFootFlat: true,
              rFootFlat: true,
              anchor: { joint: 'feetMid', to: 's0.beamTop' },
            }),
            ph('ft_1', 'core', {
              station: 1,
              pos: [sTuck[1], 2.48, 0],
              pitch: 152,
              twist: -90,
              activeTwistDeg: -180,
              arch: -16,
              lSh: [64, 24, 0],
              rSh: [64, 24, 0],
              lElb: 64,
              rElb: 64,
              allowBentArms: true,
              lHip: [118, 0, 0],
              rHip: [118, 0, 0],
              lKnee: 118,
              rKnee: 118,
              allowBentLegs: true,
              legsTogether: true,
              lFootFlat: false,
              rFootFlat: false,
            }),
            ph('ft_2', 'core', {
              station: 2,
              pos: [sTuck[2], 2.34, 0],
              pitch: 256,
              twist: -180,
              activeTwistDeg: -180,
              arch: -14,
              lSh: [76, 20, 0],
              rSh: [76, 20, 0],
              lElb: 44,
              rElb: 44,
              allowBentArms: true,
              lHip: [104, 0, 0],
              rHip: [104, 0, 0],
              lKnee: 96,
              rKnee: 96,
              allowBentLegs: true,
              legsTogether: true,
              lFootFlat: false,
              rFootFlat: false,
            }),
            ph('ft_3', 'exit', {
              pose: 'landing',
              station: 3,
              pos: [sTuck[3], 2.02, 0],
              pitch: 350,
              twist: -180,
              activeTwistDeg: 0,
              legsTogether: true,
              lFootFlat: true,
              rFootFlat: true,
              anchor: { joint: 'feetMid', to: 's3.beamTop' },
            }),
          ],
          arrows: [
            { id: 'ft_tw', type: 'twistArrow', phase: 1, turns: '½', dir: -1, radius: 0.22, labelOffset: [0, -0.52] },
          ],
        },
        {
          id: 'free_ro_piked',
          label: 'Free round-off piked',
          rig: sideRig(-3.55, 3.55, sPike, 0.85),
          camera: { yaw: 5, pitch: 2, scale: 72 },
          segments: [
            ph('fp_0', 'entry', {
              station: 0,
              pos: [sPike[0], 2.02, 0],
              pitch: 16,
              twist: 0,
              arch: 4,
              lSh: [134, 12, 0],
              rSh: [134, 12, 0],
              lElb: 0,
              rElb: 0,
              lHip: [22, 0, 0],
              rHip: [22, 0, 0],
              lKnee: 24,
              rKnee: 24,
              allowBentLegs: true,
              legsTogether: true,
              lFootFlat: true,
              rFootFlat: true,
              anchor: { joint: 'feetMid', to: 's0.beamTop' },
            }),
            // F1: rising straight body beginning twist
            ph('fp_1', 'setup', {
              station: 1,
              pos: [sPike[1], 2.28, 0],
              pitch: 44,
              twist: -35,
              activeTwistDeg: -180,
              arch: 4,
              lSh: [148, 12, 0],
              rSh: [148, 12, 0],
              lElb: 0,
              rElb: 0,
              lHip: [8, 0, 0],
              rHip: [8, 0, 0],
              lKnee: 0,
              rKnee: 0,
              legsTogether: true,
              lFootFlat: false,
              rFootFlat: false,
            }),
            // F2: 1/2 twist executed while body is STILL STRAIGHT!
            ph('fp_2', 'core', {
              station: 2,
              pos: [sPike[2], 2.54, 0],
              pitch: 136,
              twist: -115,
              activeTwistDeg: -180,
              arch: 2,
              lSh: [42, 46, 0],
              rSh: [42, 46, 0],
              lElb: 14,
              rElb: 14,
              lHip: [8, 0, 0],
              rHip: [8, 0, 0],
              lKnee: 0,
              rKnee: 0,
              legsTogether: true,
              lFootFlat: false,
              rFootFlat: false,
            }),
            // F3: deep pike AFTER completing the 1/2 twist!
            ph('fp_3', 'core', {
              station: 3,
              pos: [sPike[3], 2.48, 0],
              pitch: 214,
              twist: -180,
              activeTwistDeg: -180,
              arch: -10,
              lSh: [52, 34, 0],
              rSh: [52, 34, 0],
              lElb: 14,
              rElb: 14,
              lHip: [116, 0, 0],
              rHip: [116, 0, 0],
              lKnee: 0,
              rKnee: 0,
              legsTogether: true,
              lFootFlat: false,
              rFootFlat: false,
            }),
            ph('fp_4', 'setup', {
              station: 4,
              pos: [sPike[4], 2.26, 0],
              pitch: 292,
              twist: -180,
              activeTwistDeg: -180,
              arch: -4,
              lSh: [148, 12, 0],
              rSh: [148, 12, 0],
              lElb: 0,
              rElb: 0,
              lHip: [44, 0, 0],
              rHip: [44, 0, 0],
              lKnee: 0,
              rKnee: 0,
              legsTogether: true,
              lFootFlat: false,
              rFootFlat: false,
            }),
            ph('fp_5', 'exit', {
              pose: 'landing',
              station: 5,
              pos: [sPike[5], 2.02, 0],
              pitch: 350,
              twist: -180,
              activeTwistDeg: 0,
              legsTogether: true,
              lFootFlat: true,
              rFootFlat: true,
              anchor: { joint: 'feetMid', to: 's5.beamTop' },
            }),
          ],
          arrows: [
            { id: 'fp_tw', type: 'twistArrow', phase: 2, turns: '½', dir: -1, radius: 0.22, labelOffset: [0, -0.58] },
          ],
        },
      ],
    },
  );
}

// ---------------------------------------------------------------------------
// Generate all 20 skills deterministically
// ---------------------------------------------------------------------------
export function buildAll20Specs() {
  return [
    buildBB1106(),
    buildBB1303(),
    buildBB1403(),
    buildIllusionTurn({
      id: 'cop-wag-BB-3.206',
      nameEn: '1/2 illusion turn (180°) through standing split (180° leg separation) with/without brief touching of beam with one hand',
      originalRef: 'public/cop-media/skills/wag/BB/BB_3.206_B.webp',
      fullTurn: false,
    }),
    buildBB3208(),
    buildBB3402(),
    buildBB3403(),
    buildIllusionTurn({
      id: 'cop-wag-BB-3.406',
      nameEn: '1/1 illusion turn (360°) through standing split (180° leg separation) with/without brief touching of beam with one hand',
      originalRef: 'public/cop-media/skills/wag/BB/BB_3.406_D.webp',
      fullTurn: true,
    }),
    buildBB4101(),
    buildBB4102(),
    buildBB4105(),
    buildBB4202(),
    buildBB4204(),
    buildBB4206(),
    buildSideStraddleRoll({
      id: 'cop-wag-BB-4.207',
      nameEn: 'Roll sideward, piked straddle with hand support – end position optional',
      originalRef: 'public/cop-media/skills/wag/BB/BB_4.207_B.webp',
      withHands: true,
    }),
    buildBB4304(),
    buildBB4306(),
    buildSideStraddleRoll({
      id: 'cop-wag-BB-4.307',
      nameEn: 'From cross sit or side split – roll sideward straddled or stretched without hand support – end position optional',
      originalRef: 'public/cop-media/skills/wag/BB/BB_4.307_C.webp',
      withHands: false,
    }),
    buildBB5208(),
    buildBB5508(),
  ];
}

function main() {
  const outDir = resolveOutDir();
  fs.mkdirSync(outDir, { recursive: true });
  const specs = buildAll20Specs();
  for (const spec of specs) {
    const filePath = path.join(outDir, `${spec.id}.json`);
    fs.writeFileSync(filePath, JSON.stringify(spec, null, 2) + '\n', 'utf8');
  }
  console.log(`Generated ${specs.length} BB skill specs into ${path.relative(rootDir, outDir)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
