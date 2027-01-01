#!/usr/bin/env node
/**
 * Kohei Skill Redesign — Pommel Horse Pose, Grip & Rotational-Transition Library Validator
 *
 * Renders and validates every full PH cycle across Pommels, Leather, Cross Support,
 * Zone Transitions, and PhRotationSegment demos. Asserts:
 *   - validateSkill() passes with 0 errors, 0 warnings
 *   - max IK error <= 0.005
 *   - max elbowAngle <= 18 deg (ALL arms including free/hover arms)
 *   - zero horse penetration
 *
 * Usage:
 *   node skill-redesign/scripts/verify-ph-library.mjs [--category cat1,cat2] [--sheet <pngPath>]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveSkillSpec } from '../engine/resolve.mjs';
import { renderSkillSvg } from '../engine/renderer.mjs';
import { validateSkill } from '../engine/validate.mjs';
import { loadProjectAssets } from '../engine/render-cli.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const redesignRoot = path.resolve(__dirname, '..');
const outDir = path.join(redesignRoot, 'output', 'ph_library');
fs.mkdirSync(outDir, { recursive: true });

function phRow(id, label, stations, segments, { rigExtra = {}, camera = { yaw: 5, pitch: 17, scale: 72 }, arrows = [] } = {}) {
  return {
    id,
    label,
    rig: {
      type: 'PH',
      layout: 'continuous-strip',
      stations,
      horseTopY: 1.15,
      pommelHalfGap: 0.22,
      bodyHeight: 0.16,
      showStubLegs: false,
      stripPadLeft: 0.72,
      stripPadRight: 0.72,
      ...rigExtra,
    },
    camera,
    segments,
    arrows,
  };
}

function st(station, pose, phGrip, extra = {}) {
  return {
    type: 'StaticPhaseSegment',
    id: `${pose}_${station}`,
    role: station === 0 ? 'entry' : 'core',
    emphasis: station === 0 ? 'entry' : 'core',
    station,
    pose,
    phGrip,
    ...extra,
  };
}

export function buildPhLibrarySpecs() {
  return [
    {
      category: 'cat1',
      title: 'Category 1 — Side Circles (Full 4-Phase Cycle + Facing-Away Mirror, Pommels & Leather)',
      refs: ['cop-mag-PH-II.1', 'cop-mag-PH-II.2'],
      spec: {
        id: 'ph-lib-cat1-side-circles',
        engineVersion: 2,
        discipline: 'MAG',
        apparatus: 'PH',
        nameEn: 'Any circle in side support (pommels, wide leather, center leather, facing-away mirror)',
        layout: { rowGapPx: 18, paddingPx: 14 },
        rows: [
          phRow(
            'side_pommels',
            'Side Circle — Pommels (Facing Viewer: Front → Flank R → Rear → Flank L → Front)',
            [-3.4, -1.7, 0, 1.7, 3.4],
            [
              st(0, 'ph_side_front', 'pommels', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_side_flank_r', 'pommel-l', { role: 'setup', emphasis: 'core' }),
              st(2, 'ph_side_rear', 'pommels', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_side_flank_l', 'pommel-r', { role: 'setup', emphasis: 'core' }),
              st(4, 'ph_side_front', 'pommels', { role: 'exit', emphasis: 'exit' }),
            ],
          ),
          phRow(
            'side_leather_wide',
            'Side Circle — Outside Pommels / Wide Leather (flat palms)',
            [-3.4, -1.7, 0, 1.7, 3.4],
            [
              st(0, 'ph_side_front', 'wide-leather', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_side_flank_r', 'leather-left-1', { role: 'setup', emphasis: 'core' }),
              st(2, 'ph_side_rear', 'wide-leather', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_side_flank_l', 'leather-right-1', { role: 'setup', emphasis: 'core' }),
              st(4, 'ph_side_front', 'wide-leather', { role: 'exit', emphasis: 'exit' }),
            ],
            { rigExtra: { showPommels: false } },
          ),
          phRow(
            'side_leather_center',
            'Side Circle — Center Leather Between Pommels (flat palms)',
            [-3.4, -1.7, 0, 1.7, 3.4],
            [
              st(0, 'ph_side_front', 'leather-center', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_side_flank_r', 'leather-center-1', { role: 'setup', emphasis: 'core', phSupportHand: 'rHand' }),
              st(2, 'ph_side_rear', 'leather-center', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_side_flank_l', 'leather-center-1', { role: 'setup', emphasis: 'core', phSupportHand: 'lHand' }),
              st(4, 'ph_side_front', 'leather-center', { role: 'exit', emphasis: 'exit' }),
            ],
          ),
          phRow(
            'side_pommels_back',
            'Side Circle — Facing Away Mirror (Back to Viewer: Front → Flank R → Rear → Flank L → Front)',
            [-3.4, -1.7, 0, 1.7, 3.4],
            [
              st(0, 'ph_side_front_back', 'pommels', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_side_flank_r_back', 'pommel-l', { role: 'setup', emphasis: 'core' }),
              st(2, 'ph_side_rear_back', 'pommels', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_side_flank_l_back', 'pommel-r', { role: 'setup', emphasis: 'core' }),
              st(4, 'ph_side_front_back', 'pommels', { role: 'exit', emphasis: 'exit' }),
            ],
          ),
        ],
      },
    },
    {
      category: 'cat2',
      title: 'Category 2 — Cross Circles (End Leather, Center Leather & Single Pommel)',
      refs: ['cop-mag-PH-II.7', 'cop-mag-PH-II.13', 'cop-mag-PH-II.14'],
      spec: {
        id: 'ph-lib-cat2-cross-circles',
        engineVersion: 2,
        discipline: 'MAG',
        apparatus: 'PH',
        nameEn: 'Circles in cross support (end leather, between pommels, single pommel)',
        layout: { rowGapPx: 18, paddingPx: 14 },
        rows: [
          phRow(
            'cross_end_left',
            'Cross Circle — Left End Leather (Front → Flank R → Rear → Flank L → Front)',
            [-3.9, -1.95, 0, 1.95, 3.9],
            [
              st(0, 'ph_cross_front', 'cross-leather-l', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_cross_flank_r', 'cross-leather-l-1', { role: 'setup', emphasis: 'core' }),
              st(2, 'ph_cross_rear', 'cross-leather-l', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_cross_flank_l', 'cross-leather-l-1', { role: 'setup', emphasis: 'core' }),
              st(4, 'ph_cross_front', 'cross-leather-l', { role: 'exit', emphasis: 'exit' }),
            ],
            { camera: { yaw: 12, pitch: 10, scale: 68 } },
          ),
          phRow(
            'cross_center',
            'Cross Circle — Between Pommels (Center Leather)',
            [-3.9, -1.95, 0, 1.95, 3.9],
            [
              st(0, 'ph_cross_front', 'cross-center', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_cross_flank_r', 'cross-center-1', { role: 'setup', emphasis: 'core' }),
              st(2, 'ph_cross_rear', 'cross-center', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_cross_flank_l', 'cross-center-1', { role: 'setup', emphasis: 'core' }),
              st(4, 'ph_cross_front', 'cross-center', { role: 'exit', emphasis: 'exit' }),
            ],
            { camera: { yaw: 12, pitch: 10, scale: 68 } },
          ),
          phRow(
            'cross_one_pommel',
            'Cross Circle — Single Pommel (Pommel L Front/Back Grip)',
            [-3.9, -1.95, 0, 1.95, 3.9],
            [
              st(0, 'ph_cross_front', 'cross-pommel-l', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_cross_flank_r', 'pommel-l', { role: 'setup', emphasis: 'core', phSupportHand: 'lHand' }),
              st(2, 'ph_cross_rear', 'cross-pommel-l', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_cross_flank_l', 'pommel-l', { role: 'setup', emphasis: 'core', phSupportHand: 'rHand' }),
              st(4, 'ph_cross_front', 'cross-pommel-l', { role: 'exit', emphasis: 'exit' }),
            ],
            { camera: { yaw: 12, pitch: 10, scale: 68 } },
          ),
        ],
      },
    },
    {
      category: 'cat3',
      title: 'Category 3 — Side & Cross Flairs (Pommels, Leather & Facing-Away)',
      refs: ['cop-mag-PH-II.1', 'cop-mag-PH-II.28', 'cop-mag-PH-II.35'],
      spec: {
        id: 'ph-lib-cat3-flairs',
        engineVersion: 2,
        discipline: 'MAG',
        apparatus: 'PH',
        nameEn: 'Flairs in side and cross support (pommels, leather, facing-away)',
        layout: { rowGapPx: 18, paddingPx: 14 },
        rows: [
          phRow(
            'flair_side_pommels',
            'Side Flair — Pommels (Front → Flank R → Rear → Flank L → Front)',
            [-3.4, -1.7, 0, 1.7, 3.4],
            [
              st(0, 'ph_flair_front', 'pommels', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_flair_flank_r', 'pommel-l', { role: 'setup', emphasis: 'core' }),
              st(2, 'ph_flair_rear', 'pommels', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_flair_flank_l', 'pommel-r', { role: 'setup', emphasis: 'core' }),
              st(4, 'ph_flair_front', 'pommels', { role: 'exit', emphasis: 'exit' }),
            ],
          ),
          phRow(
            'flair_side_leather',
            'Side Flair — Wide Leather (flat palms)',
            [-3.4, -1.7, 0, 1.7, 3.4],
            [
              st(0, 'ph_flair_front', 'wide-leather', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_flair_flank_r', 'leather-left-1', { role: 'setup', emphasis: 'core' }),
              st(2, 'ph_flair_rear', 'wide-leather', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_flair_flank_l', 'leather-right-1', { role: 'setup', emphasis: 'core' }),
              st(4, 'ph_flair_front', 'wide-leather', { role: 'exit', emphasis: 'exit' }),
            ],
            { rigExtra: { showPommels: false } },
          ),
          phRow(
            'flair_side_back',
            'Side Flair — Facing-Away Mirror (Back to Viewer)',
            [-3.4, -1.7, 0, 1.7, 3.4],
            [
              st(0, 'ph_flair_front_back', 'pommels', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_flair_flank_r_back', 'pommel-l', { role: 'setup', emphasis: 'core' }),
              st(2, 'ph_flair_rear_back', 'pommels', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_flair_flank_l_back', 'pommel-r', { role: 'setup', emphasis: 'core' }),
              st(4, 'ph_flair_front_back', 'pommels', { role: 'exit', emphasis: 'exit' }),
            ],
          ),
          phRow(
            'flair_cross_center',
            'Cross Flair — Between Pommels (Front → Flank R → Rear → Flank L → Front)',
            [-3.9, -1.95, 0, 1.95, 3.9],
            [
              st(0, 'ph_cross_flair_front', 'cross-center', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_cross_flair_flank_r', 'cross-center-1', { role: 'setup', emphasis: 'core' }),
              st(2, 'ph_cross_flair_rear', 'cross-center', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_cross_flair_flank_l', 'cross-center-1', { role: 'setup', emphasis: 'core' }),
              st(4, 'ph_cross_flair_front', 'cross-center', { role: 'exit', emphasis: 'exit' }),
            ],
            { camera: { yaw: 12, pitch: 12, scale: 68 } },
          ),
        ],
      },
    },
    {
      category: 'cat4',
      title: 'Category 4 — Linear Travels (Leather ↔ Pommel, Pommel ↔ Pommel, Circle & Flair)',
      refs: ['cop-mag-PH-III.1', 'cop-mag-PH-III.2', 'cop-mag-PH-III.33', 'cop-mag-PH-III.39'],
      spec: {
        id: 'ph-lib-cat4-travels',
        engineVersion: 2,
        discipline: 'MAG',
        apparatus: 'PH',
        nameEn: 'Linear travels in side and cross support (leather to pommel, pommel to pommel, circle and flair)',
        layout: { rowGapPx: 18, paddingPx: 14 },
        rows: [
          phRow(
            'travel_side_3_3',
            'Side Circle Travel (3/3): Leather L → Leather-Pommel L → Pommels → Pommel-Leather R → Leather R',
            [-3.8, -1.9, 0, 1.9, 3.8],
            [
              st(0, 'ph_side_rear', 'leather-left', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_travel_flank_shift_r', 'pommel-l', { role: 'setup', emphasis: 'core' }),
              st(2, 'ph_travel_bridge_front', 'pommel-l-to-center', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_travel_flank_shift_l', 'pommel-to-pommel-r', { role: 'setup', emphasis: 'core' }),
              st(4, 'ph_travel_bridge_rear', 'pommel-to-leather-r', { role: 'exit', emphasis: 'exit' }),
            ],
            {
              rigExtra: { stripPadLeft: 0.85, stripPadRight: 0.85 },
              arrows: [{ id: 'tr_side_arr', type: 'swingArc', pivot: [0, 1.55, 0], radius: 0.85, startDeg: 118, endDeg: 62 }],
            },
          ),
          phRow(
            'travel_flair_side',
            'Side Flair Travel: Leather-Pommel L → Shift R → Center-Pommel R → Shift L → Leather R',
            [-3.8, -1.9, 0, 1.9, 3.8],
            [
              st(0, 'ph_flair_front', 'leather-to-pommel-l', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_flair_travel_shift_r', 'pommel-l', { role: 'setup', emphasis: 'core' }),
              st(2, 'ph_flair_rear', 'center-to-pommel-r', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_flair_travel_shift_l', 'pommel-r', { role: 'setup', emphasis: 'core' }),
              st(4, 'ph_flair_front', 'leather-right', { role: 'exit', emphasis: 'exit' }),
            ],
            { rigExtra: { stripPadLeft: 0.85, stripPadRight: 0.85 } },
          ),
          phRow(
            'travel_magyar_fwd',
            'Cross Travel Forward (Magyar 1-2-4-5): Leather L → Pommel L → Bridge L→R → Pommel R → Leather R',
            [-4.2, -2.1, 0, 2.1, 4.2],
            [
              st(0, 'ph_cross_front', 'cross-leather-l', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_cross_flank_r', 'pommel-l', { role: 'setup', emphasis: 'core', phSupportHand: 'lHand' }),
              st(2, 'ph_travel_cross_bridge_front', 'pommel-to-pommel-r', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_cross_rear', 'cross-pommel-r', { role: 'setup', emphasis: 'core' }),
              st(4, 'ph_cross_front', 'cross-leather-r', { role: 'exit', emphasis: 'exit' }),
            ],
            {
              camera: { yaw: 12, pitch: 12, scale: 64 },
              rigExtra: { stripPadLeft: 0.85, stripPadRight: 0.85 },
            },
          ),
          phRow(
            'travel_sivado_bwd',
            'Cross Travel Backward (Sivado 5-4-2-1): Leather L → Pommel L → Rear Bridge → Pommel R → Leather R',
            [-4.2, -2.1, 0, 2.1, 4.2],
            [
              st(0, 'ph_cross_rear_l', 'cross-leather-l', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_cross_front_l', 'cross-pommel-l', { role: 'setup', emphasis: 'core' }),
              st(2, 'ph_travel_cross_bridge_rear', 'pommel-to-pommel-l', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_cross_front_l', 'cross-pommel-r', { role: 'setup', emphasis: 'core' }),
              st(4, 'ph_cross_rear_l', 'cross-leather-r', { role: 'exit', emphasis: 'exit' }),
            ],
            {
              camera: { yaw: 12, pitch: 12, scale: 64 },
              rigExtra: { stripPadLeft: 0.85, stripPadRight: 0.85 },
            },
          ),
        ],
      },
    },
    {
      category: 'cat5',
      title: 'Category 5 — Rotational Position Changes (DSA, Flair DSA, Reverse Stöckli, Kehr/Sohn, Bezugo, Czechkehre)',
      refs: ['cop-mag-PH-II.38', 'cop-mag-PH-II.40', 'cop-mag-PH-II.56', 'cop-mag-PH-II.68', 'cop-mag-PH-II.69', 'cop-mag-PH-II.74'],
      spec: {
        id: 'ph-lib-cat5-rotations',
        engineVersion: 2,
        discipline: 'MAG',
        apparatus: 'PH',
        nameEn: 'Rotational position changes on pommel horse (DSA, Reverse Stockli, Kehr, Sohn, Bezugo, Czechkehre)',
        layout: { rowGapPx: 18, paddingPx: 14 },
        rows: [
          phRow(
            'rot_dsa_circle',
            'DSA 180° (Circle, Pommels) — PhRotationSegment',
            [-4.4, -2.2, 0, 2.2, 4.4],
            [{ type: 'PhRotationSegment', id: 'dsa_c', style: 'dsa', form: 'circle', turnDeg: 180, stations: [0, 1, 2, 3, 4] }],
          ),
          phRow(
            'rot_dsa_flair',
            'DSA 180° (Flair, Pommels) — PhRotationSegment',
            [-3.3, -1.1, 1.1, 3.3],
            [{ type: 'PhRotationSegment', id: 'dsa_f', style: 'dsa', form: 'flair', turnDeg: 180, stations: [0, 1, 2, 3] }],
          ),
          phRow(
            'rot_rev_stockli',
            'Reverse Stöckli 180° (Blind Turn) — PhRotationSegment',
            [-4.4, -2.2, 0, 2.2, 4.4],
            [{ type: 'PhRotationSegment', id: 'rst_c', style: 'reverse_stockli', form: 'circle', turnDeg: 180, stations: [0, 1, 2, 3, 4] }],
          ),
          phRow(
            'rot_kehr_180',
            'Kehr 180° (Double Rear) — PhRotationSegment',
            [-4.4, -2.2, 0, 2.2, 4.4],
            [{ type: 'PhRotationSegment', id: 'kehr_c', style: 'kehr', form: 'circle', turnDeg: 180, stations: [0, 1, 2, 3, 4] }],
          ),
          phRow(
            'rot_sohn_270',
            'Sohn 270° (Cross → Side on 1 Pommel) — PhRotationSegment',
            [-4.4, -2.2, 0, 2.2, 4.4],
            [{ type: 'PhRotationSegment', id: 'sohn_c', style: 'sohn', form: 'circle', turnDeg: 270, stations: [0, 1, 2, 3, 4] }],
          ),
          phRow(
            'rot_bezugo_270',
            'Bezugo 270° (Side → Cross on 1 Pommel) — PhRotationSegment',
            [-4.4, -2.2, 0, 2.2, 4.4],
            [{ type: 'PhRotationSegment', id: 'bez_c', style: 'bezugo', form: 'circle', turnDeg: 270, stations: [0, 1, 2, 3, 4] }],
          ),
          phRow(
            'rot_czechkehre_360',
            'Czechkehre 360° (Full Turn) — PhRotationSegment',
            [-4.4, -2.2, 0, 2.2, 4.4],
            [{ type: 'PhRotationSegment', id: 'czk_c', style: 'czechkehre', form: 'circle', turnDeg: 360, stations: [0, 1, 2, 3, 4] }],
          ),
        ],
      },
    },
    {
      category: 'cat6',
      title: 'Category 6 — Russians (Full 360° Spin Cycle) & Handstands (Circle, Flair, Cross 1-Pommel)',
      refs: ['cop-mag-PH-II.85', 'cop-mag-PH-II.103', 'cop-mag-PH-II.110', 'cop-mag-PH-II.51', 'cop-mag-PH-I.39'],
      spec: {
        id: 'ph-lib-cat6-russians-hs',
        engineVersion: 2,
        discipline: 'MAG',
        apparatus: 'PH',
        nameEn: 'Russian wendeswing 360° cycle and handstand cycles (pommels and leather)',
        layout: { rowGapPx: 18, paddingPx: 14 },
        rows: [
          phRow(
            'russian_360_pommels',
            'Russian Wendeswing 360° — Pommels (Front → Side R → Back → Side L → Front)',
            [-4.2, -2.1, 0, 2.1, 4.2],
            [
              st(0, 'ph_russian_front', 'one-pommel-l', { role: 'entry', emphasis: 'entry', activeTwistDeg: -360 }),
              st(1, 'ph_russian_side_r', 'pommels', { role: 'setup', emphasis: 'core', activeTwistDeg: -360 }),
              st(2, 'ph_russian_back', 'one-pommel-r', { role: 'core', emphasis: 'core', activeTwistDeg: -360 }),
              st(3, 'ph_russian_side_l', 'pommels', { role: 'setup', emphasis: 'core', activeTwistDeg: -360 }),
              st(4, 'ph_russian_front', 'one-pommel-l', { role: 'exit', emphasis: 'exit', twist: -360, activeTwistDeg: -360 }),
            ],
            {
              camera: { yaw: 6, pitch: 18, scale: 66 },
              arrows: [{ id: 'rus_p_tw', type: 'twistArrow', phase: 2, turns: '1/1', dir: -1, radius: 0.28, labelOffset: 'auto' }],
            },
          ),
          phRow(
            'russian_360_leather',
            'Russian Wendeswing 360° — Leather End (flat palms)',
            [-4.2, -2.1, 0, 2.1, 4.2],
            [
              st(0, 'ph_russian_front', 'cross-center', { role: 'entry', emphasis: 'entry', activeTwistDeg: -360 }),
              st(1, 'ph_russian_side_r', 'wide-leather', { role: 'setup', emphasis: 'core', activeTwistDeg: -360 }),
              st(2, 'ph_russian_back', 'cross-center', { role: 'core', emphasis: 'core', activeTwistDeg: -360 }),
              st(3, 'ph_russian_side_l', 'wide-leather', { role: 'setup', emphasis: 'core', activeTwistDeg: -360 }),
              st(4, 'ph_russian_front', 'cross-center', { role: 'exit', emphasis: 'exit', twist: -360, activeTwistDeg: -360 }),
            ],
            {
              camera: { yaw: 6, pitch: 18, scale: 66 },
              rigExtra: { showPommels: false },
              arrows: [{ id: 'rus_l_tw', type: 'twistArrow', phase: 2, turns: '1/1', dir: -1, radius: 0.28, labelOffset: 'auto' }],
            },
          ),
          phRow(
            'hs_circle_cycle',
            'Circle Through Handstand (Entry [reused] → Rise → Side HS → Lower → Exit [reused])',
            [-3.6, -1.8, 0, 1.8, 3.6],
            [
              st(0, 'ph_side_flank_r', 'pommel-l', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_hs_rise_circle', 'pommels', { role: 'setup', emphasis: 'core' }),
              st(2, 'ph_hs_side', 'pommels', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_hs_lower_circle', 'pommels', { role: 'setup', emphasis: 'core' }),
              st(4, 'ph_side_flank_l', 'pommel-r', { role: 'exit', emphasis: 'exit' }),
            ],
          ),
          phRow(
            'hs_flair_cycle',
            'Flair Through Straddle Handstand (Entry → Rise Flair → Straddle HS → Lower Flair → Exit)',
            [-3.6, -1.8, 0, 1.8, 3.6],
            [
              st(0, 'ph_flair_flank_r', 'pommel-l', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_hs_rise_flair', 'pommels', { role: 'setup', emphasis: 'core' }),
              st(2, 'ph_hs_straddle', 'pommels', { role: 'core', emphasis: 'core' }),
              st(3, 'ph_hs_lower_flair', 'pommels', { role: 'setup', emphasis: 'core' }),
              st(4, 'ph_flair_flank_l', 'pommel-r', { role: 'exit', emphasis: 'exit' }),
            ],
          ),
          phRow(
            'hs_cross_one_pommel',
            'Cross Handstand on 1 Pommel (Entry → Rise → Cross HS → Straddle HS → Exit)',
            [-3.6, -1.8, 0, 1.8, 3.6],
            [
              st(0, 'ph_cross_front', 'cross-pommel-l', { role: 'entry', emphasis: 'entry' }),
              st(1, 'ph_hs_rise_circle', 'cross-pommel-l', { role: 'setup', emphasis: 'core', pitch: 128, twist: 0 }),
              st(2, 'ph_hs_cross', 'cross-pommel-l', { role: 'core', emphasis: 'core', twist: 0, activeTwistDeg: 90 }),
              st(3, 'ph_hs_straddle', 'one-pommel-l', { role: 'setup', emphasis: 'core', twist: 90, activeTwistDeg: 90 }),
              st(4, 'ph_side_flank_l', 'pommel-r', { role: 'exit', emphasis: 'exit', twist: 90 }),
            ],
          ),
        ],
      },
    },
  ];
}

export function runVerification({ filterCats = null } = {}) {
  const { styleConfig, poses, families } = loadProjectAssets();
  const entries = buildPhLibrarySpecs().filter((e) => !filterCats || filterCats.includes(e.category));
  const syntheticCatalog = new Map();
  for (const e of entries) {
    syntheticCatalog.set(e.spec.id, { id: e.spec.id, nameEn: e.spec.nameEn });
  }

  let totalErrors = 0;
  let totalWarnings = 0;
  const results = [];

  for (const entry of entries) {
    const resolved = resolveSkillSpec(entry.spec, { families, poses, styleConfig });
    const rendered = renderSkillSvg(resolved, styleConfig);
    const svgPath = path.join(outDir, `${entry.spec.id}.svg`);
    fs.writeFileSync(svgPath, rendered.svg, 'utf8');

    const val = validateSkill(entry.spec, {
      families,
      poses,
      styleConfig,
      catalogIndex: syntheticCatalog,
      outDir,
    });

    const maxElbow = rendered.skeletons.reduce(
      (m, s) => Math.max(m, s.lArm.elbowAngle, s.rArm.elbowAngle),
      0,
    );
    const extraErrors = [];
    if (val.maxIkErr > 0.005) {
      extraErrors.push(`maxIkErr ${val.maxIkErr.toFixed(4)} > 0.005`);
    }
    if (maxElbow > 18) {
      extraErrors.push(`maxElbow ${maxElbow.toFixed(1)}° > 18°`);
    }

    const errors = [...val.errors, ...extraErrors];
    const warnings = val.warnings;
    totalErrors += errors.length;
    totalWarnings += warnings.length;

    const status = errors.length === 0 && warnings.length === 0 ? 'PASS' : 'FAIL';
    console.log(
      `${status}  ${entry.spec.id.padEnd(32)} ${String(val.phases).padStart(2)}f ${val.rows}r  ` +
      `IK=${val.maxIkErr.toFixed(4)}  maxElb=${maxElbow.toFixed(1)}°  ${val.viewBox.width}x${val.viewBox.height}  ${(rendered.svg.length / 1024).toFixed(1)}KB`,
    );
    for (const e of errors) console.log(`      ERROR: ${e}`);
    for (const w of warnings) console.log(`      WARN : ${w}`);

    results.push({ ...entry, val, maxElbow, svgPath, svg: rendered.svg, errors, warnings });
  }

  console.log(`\nPH Library Validation: ${entries.length} suite(s), ${totalErrors} error(s), ${totalWarnings} warning(s).`);
  return { results, totalErrors, totalWarnings };
}

export async function captureContactSheets(results, captureDir) {
  const { chromium } = await import('playwright');
  fs.mkdirSync(captureDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
  const outPaths = [];

  for (const r of results) {
    const refImgs = (r.refs ?? []).map((refId) => {
      const fp = path.join(redesignRoot, 'cache', 'refs', `${refId}.png`);
      if (!fs.existsSync(fp)) return `<div class="ref-miss">${refId} (missing)</div>`;
      const b64 = fs.readFileSync(fp).toString('base64');
      return `<div class="ref-box"><div class="tag">CoP Ref: ${refId}</div><img src="data:image/png;base64,${b64}"/></div>`;
    }).join('');
    const svgB64 = Buffer.from(r.svg, 'utf8').toString('base64');
    const rowLabels = (r.spec.rows ?? []).map((rw, idx) => `<span>R${idx + 1}: ${rw.label ?? rw.id}</span>`).join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      body{margin:0;padding:16px;background:#f5f2eb;font-family:system-ui,sans-serif;color:#1c2229}
      .hdr{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px;border-bottom:1px solid #d7d2c6;padding-bottom:6px}
      .hdr h2{margin:0;font-size:15px}
      .meta{font-size:11px;color:#4a5568;font-family:ui-monospace,monospace}
      .grid{display:grid;grid-template-columns:38% 62%;gap:12px;align-items:start}
      .col{display:flex;flex-direction:column;gap:8px}
      .ref-box,.svg-box{background:#fff;border:1px solid #d7d2c6;border-radius:8px;padding:8px}
      .tag{font-size:11px;font-weight:600;color:#4a5568;margin-bottom:4px}
      .rows{display:flex;flex-direction:column;gap:2px;font-size:10px;color:#4a5568;margin-bottom:6px}
      img{display:block;width:100%;height:auto}
    </style></head><body>
      <div class="hdr"><h2>${r.title}</h2><div class="meta">${r.val.phases}f · ${r.val.rows}r · IK=${r.val.maxIkErr.toFixed(4)} · maxElb=${r.maxElbow.toFixed(1)}° · ${r.errors.length} err</div></div>
      <div class="grid">
        <div class="col">${refImgs}</div>
        <div class="col"><div class="svg-box"><div class="tag">Library Output (${r.spec.id})</div><div class="rows">${rowLabels}</div><img src="data:image/svg+xml;base64,${svgB64}"/></div></div>
      </div>
    </body></html>`;
    await page.setContent(html, { waitUntil: 'load' });
    const pngPath = path.join(captureDir, `${r.category}-${r.spec.id}.png`);
    await page.screenshot({ path: pngPath, fullPage: true });
    outPaths.push(pngPath);
    console.log(`CAPTURED  ${path.relative(redesignRoot, pngPath)}`);
  }

  await browser.close();
  return outPaths;
}

export async function buildInteractiveCatalog(results, outPath, { verify = false } = {}) {
  const payload = results.map((r) => {
    const refs = (r.refs ?? []).map((refId) => {
      const fp = path.join(redesignRoot, 'cache', 'refs', `${refId}.png`);
      return {
        id: refId,
        uri: fs.existsSync(fp) ? `data:image/png;base64,${fs.readFileSync(fp).toString('base64')}` : null,
      };
    });
    const rows = (r.spec.rows ?? []).map((rw, idx) => ({
      index: idx + 1,
      id: rw.id,
      label: rw.label ?? rw.id,
    }));
    return {
      category: r.category,
      id: r.spec.id,
      title: r.title,
      phases: r.val.phases,
      rowsCount: r.val.rows,
      ikErr: Number(r.val.maxIkErr.toFixed(4)),
      maxElb: Number(r.maxElbow.toFixed(1)),
      errors: r.errors.length,
      warnings: r.warnings.length,
      viewBox: `${r.val.viewBox.width}x${r.val.viewBox.height}`,
      bytesKb: Number((r.svg.length / 1024).toFixed(1)),
      svgUri: `data:image/svg+xml;base64,${Buffer.from(r.svg, 'utf8').toString('base64')}`,
      rows,
      refs,
    };
  });

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Kohei PH Pose, Grip &amp; Rotational-Transition Library</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; font-size: 13px; background: transparent; color: var(--foreground, #1c2229); }
  .shell { padding: 8px 4px; display: flex; flex-direction: column; gap: 8px; }
  .bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; padding-bottom: 6px; border-bottom: 1px solid var(--card-border, #d7d2c6); }
  .tabs { display: flex; flex-wrap: wrap; gap: 4px; }
  .pill { border: 1px solid var(--card-border, #d7d2c6); background: var(--card, #fff); color: var(--foreground, #1c2229); border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
  .pill.active { background: var(--primary, #1f5c99); color: var(--primary-foreground, #fff); border-color: transparent; }
  .meta { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; }
  .badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px; font-weight: 700; font-size: 11px; background: #e6f8eb; color: #17432a; }
  .badge.fail { background: #fbe9e9; color: #702d32; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; color: var(--muted-foreground, #5a6470); }
  .grid { display: grid; grid-template-columns: 36% 64%; gap: 10px; align-items: start; }
  @media (max-width: 720px) { .grid { grid-template-columns: 1fr; } }
  .pane { border: 1px solid var(--card-border, #d7d2c6); border-radius: 10px; overflow: hidden; background: var(--card, #ffffff); }
  .cap { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 6px 10px; font-size: 12px; font-weight: 600; border-bottom: 1px solid var(--card-border, #e5e1d8); background: rgba(127,127,127,0.06); }
  .ref-tabs { display: flex; flex-wrap: wrap; gap: 4px; }
  .ref-btn { border: 1px solid var(--card-border, #d7d2c6); background: transparent; color: inherit; border-radius: 6px; padding: 2px 6px; font-size: 11px; cursor: pointer; }
  .ref-btn.active { background: var(--primary, #1f5c99); color: #fff; border-color: transparent; }
  .stage { padding: 10px; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #f8f6f1; min-height: 200px; }
  .shell.dark .stage { background: #1e232a; }
  .shell.dark .stage .paper { background: #f5f2eb; border-radius: 8px; padding: 8px; width: 100%; }
  .paper { width: 100%; display: flex; justify-content: center; }
  .paper img { display: block; width: 100%; height: auto; max-height: 440px; object-fit: contain; }
  .card48 { display: none; align-items: center; gap: 10px; padding: 8px 10px; border-top: 1px solid var(--card-border, #e5e1d8); }
  .shell.show48 .card48 { display: flex; }
  .thumb48 { width: 64px; height: 48px; border-radius: 8px; border: 1px solid #d7d2c6; background: #fbe9e9; display: flex; align-items: center; justify-content: center; padding: 3px; }
  .shell.dark .thumb48 { background: #563239; border-color: #71444c; }
  .thumb48 img { width: 100%; height: 100%; object-fit: contain; background: #f5f2eb; border-radius: 4px; }
  .rows-list { padding: 6px 10px; border-top: 1px solid var(--card-border, #e5e1d8); display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 11.5px; color: var(--muted-foreground, #5a6470); }
</style>
</head>
<body>
<div class="shell" id="root">
  <div class="bar">
    <div class="tabs" id="cat-tabs"></div>
    <div class="tabs">
      <button class="pill active" id="btn-light">Light</button>
      <button class="pill" id="btn-dark">Dark</button>
      <button class="pill" id="btn-48">48px Card</button>
    </div>
  </div>
  <div class="meta">
    <div><strong id="cat-title"></strong></div>
    <div style="display:flex;align-items:center;gap:8px;">
      <span class="badge" id="cat-status"></span>
      <span class="mono" id="cat-metrics"></span>
    </div>
  </div>
  <div class="grid">
    <div class="pane">
      <div class="cap"><span>CoP Reference</span><div class="ref-tabs" id="ref-tabs"></div></div>
      <div class="stage"><div class="paper"><img id="ref-img" alt="CoP Reference" /></div></div>
    </div>
    <div class="pane">
      <div class="cap"><span>PH Library Full Cycles (Precision Blueprint)</span><span class="mono" id="svg-dim"></span></div>
      <div class="stage"><div class="paper"><img id="svg-img" alt="PH Library Render" /></div></div>
      <div class="card48">
        <div class="thumb48"><img id="thumb-img" alt="48px Preview" /></div>
        <span class="mono">48px Skill Card Preview (Kohei PH Tone)</span>
      </div>
      <div class="rows-list" id="rows-list"></div>
    </div>
  </div>
</div>
<script>
const DATA = ${JSON.stringify(payload)};
const LABELS = {
  cat1: '1. Side Circles',
  cat2: '2. Cross Circles',
  cat3: '3. Flairs',
  cat4: '4. Linear Travels',
  cat5: '5. Rotations',
  cat6: '6. Russians & HS',
};
let activeCat = 0;
let activeRef = 0;
const root = document.getElementById('root');
const catTabs = document.getElementById('cat-tabs');
const refTabs = document.getElementById('ref-tabs');

function render() {
  const item = DATA[activeCat];
  catTabs.innerHTML = DATA.map((d, i) =>
    '<button class="pill' + (i === activeCat ? ' active' : '') + '" data-i="' + i + '">' + (LABELS[d.category] || d.category) + '</button>'
  ).join('');
  catTabs.querySelectorAll('button').forEach((b) => {
    b.onclick = () => { activeCat = Number(b.dataset.i); activeRef = 0; render(); };
  });

  document.getElementById('cat-title').textContent = item.title;
  const st = document.getElementById('cat-status');
  const ok = item.errors === 0 && item.warnings === 0;
  st.textContent = ok ? 'PASS' : 'FAIL';
  st.className = 'badge' + (ok ? '' : ' fail');
  document.getElementById('cat-metrics').textContent =
    item.phases + 'f · ' + item.rowsCount + ' rows · IK=' + item.ikErr.toFixed(4) + ' · maxElb=' + item.maxElb.toFixed(1) + '° · ' + item.bytesKb + ' KB';
  document.getElementById('svg-dim').textContent = item.viewBox;
  document.getElementById('svg-img').src = item.svgUri;
  document.getElementById('thumb-img').src = item.svgUri;

  refTabs.innerHTML = item.refs.map((rf, i) =>
    '<button class="ref-btn' + (i === activeRef ? ' active' : '') + '" data-r="' + i + '">' + rf.id.replace('cop-mag-', '') + '</button>'
  ).join('');
  refTabs.querySelectorAll('button').forEach((b) => {
    b.onclick = () => { activeRef = Number(b.dataset.r); render(); };
  });
  const rf = item.refs[activeRef] || item.refs[0];
  document.getElementById('ref-img').src = rf && rf.uri ? rf.uri : '';

  document.getElementById('rows-list').innerHTML = item.rows.map((rw) =>
    '<span><strong>R' + rw.index + ':</strong> ' + rw.label + '</span>'
  ).join('');
}

document.getElementById('btn-light').onclick = () => {
  root.classList.remove('dark');
  document.getElementById('btn-light').classList.add('active');
  document.getElementById('btn-dark').classList.remove('active');
};
document.getElementById('btn-dark').onclick = () => {
  root.classList.add('dark');
  document.getElementById('btn-dark').classList.add('active');
  document.getElementById('btn-light').classList.remove('active');
};
document.getElementById('btn-48').onclick = (e) => {
  root.classList.toggle('show48');
  e.target.classList.toggle('active');
};
render();
</script>
</body>
</html>`;

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, 'utf8');
  console.log(`WIDGET    ${outPath} (${(html.length / 1024).toFixed(1)} KB)`);

  if (verify) {
    const { chromium } = await import('playwright');
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`file:///${outPath.replace(/\\/g, '/')}`, { waitUntil: 'load' });
    const check = await page.evaluate(() => {
      const imgs = [...document.querySelectorAll('img')];
      return {
        tabs: document.querySelectorAll('#cat-tabs button').length,
        loadedImgs: imgs.filter((im) => im.complete && im.naturalWidth > 0).length,
        totalImgs: imgs.length,
        height: Math.round(document.body.scrollHeight),
      };
    });
    await browser.close();
    console.log(`VERIFY    tabs=${check.tabs} imgs=${check.loadedImgs}/${check.totalImgs} height=${check.height}px consoleErrors=${errors.length}`);
    if (errors.length > 0 || check.loadedImgs < 2) {
      throw new Error(`Widget verification failed: ${JSON.stringify({ check, errors })}`);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const catIdx = args.indexOf('--category');
  const filterCats = catIdx >= 0 ? args[catIdx + 1].split(',').map((s) => s.trim()) : null;
  const capIdx = args.indexOf('--capture');
  const captureDir = capIdx >= 0 ? path.resolve(args[capIdx + 1]) : null;
  const widIdx = args.indexOf('--widget');
  const widgetPath = widIdx >= 0 ? path.resolve(args[widIdx + 1]) : null;
  const verifyWidget = args.includes('--verify');
  const { results, totalErrors, totalWarnings } = runVerification({ filterCats });
  if (captureDir) {
    await captureContactSheets(results, captureDir);
  }
  if (widgetPath) {
    await buildInteractiveCatalog(results, widgetPath, { verify: verifyWidget });
  }
  if (totalErrors > 0 || totalWarnings > 0) process.exit(1);
}
