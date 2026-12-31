#!/usr/bin/env node
/**
 * Kohei Skill Redesign — Deterministic Balance Beam (BB) Skill Compiler
 *
 * Zero-dependency Node ESM compiler that transforms compact declarative tags in
 * `skill-redesign/manifests/bb-tags.json` (or `.jsonl`) into schema-valid v2
 * skill JSON files extending verified BB families (`bb_leap_v3`, `bb_acro_v3`,
 * `bb_turn_v3`, `bb_ro_mount_v2`).
 *
 * Usage:
 *   node skill-redesign/scripts/compile-bb.mjs --dry-run
 *   node skill-redesign/scripts/compile-bb.mjs
 *   node skill-redesign/scripts/compile-bb.mjs --skill cop-wag-BB-2.202,cop-wag-BB-3.201
 *   node skill-redesign/scripts/compile-bb.mjs --family bb_turn_v3
 *   node skill-redesign/scripts/compile-bb.mjs --out skill-redesign/skills/base_bb_compiled --overwrite
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const redesignRoot = path.resolve(__dirname, '..');
const skillsRoot = path.join(redesignRoot, 'skills');
const defaultManifestPath = path.join(redesignRoot, 'manifests', 'bb-tags.json');
const defaultOutDir = path.join(skillsRoot, 'base_bb_compiled');

const SUPPORTED_FAMILIES = new Set(['bb_leap_v3', 'bb_acro_v3', 'bb_turn_v3', 'bb_ro_mount_v2']);
const BEAM_Y = 1.25;

// ---------------------------------------------------------------------------
// CLI & Manifest Loading
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const opts = {
    manifest: defaultManifestPath,
    out: defaultOutDir,
    skills: null,
    family: null,
    dryRun: false,
    overwrite: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--overwrite') opts.overwrite = true;
    else if (a === '--manifest' && argv[i + 1]) opts.manifest = path.resolve(argv[++i]);
    else if (a === '--family' && argv[i + 1]) opts.family = argv[++i].trim();
    else if (a === '--skill' && argv[i + 1]) {
      opts.skills = new Set(argv[++i].split(',').map((s) => s.trim()).filter(Boolean));
    } else if (a === '--out' && argv[i + 1]) {
      const rawOut = argv[++i];
      opts.out = rawOut.includes('/') || rawOut.includes('\\')
        ? path.resolve(rawOut)
        : path.join(skillsRoot, rawOut);
    }
  }
  return opts;
}

function loadManifest(manifestPath) {
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Manifest not found: ${manifestPath}`);
  }
  const text = fs.readFileSync(manifestPath, 'utf8').trim();
  if (!text) return [];
  if (manifestPath.endsWith('.jsonl')) {
    return text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('//') && !l.startsWith('#'))
      .map((l) => JSON.parse(l));
  }
  const parsed = JSON.parse(text);
  return Array.isArray(parsed) ? parsed : (parsed.skills ?? []);
}

function collectExistingSkills(rootDir) {
  const map = new Map();
  if (!fs.existsSync(rootDir)) return map;
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dirPath = path.join(rootDir, entry.name);
    for (const file of fs.readdirSync(dirPath)) {
      if (!file.endsWith('.json')) continue;
      const fp = path.join(dirPath, file);
      const id = path.basename(file, '.json');
      map.set(id, { dir: entry.name, filePath: fp });
    }
  }
  return map;
}

// ---------------------------------------------------------------------------
// Shared Math & Biomechanics Helpers
// ---------------------------------------------------------------------------

const round2 = (n) => Number(n.toFixed(2));

function linspace(start, end, count) {
  if (count <= 1) return [round2((start + end) * 0.5)];
  const step = (end - start) / (count - 1);
  return Array.from({ length: count }, (_, i) => round2(start + i * step));
}

function turnsLabel(deg) {
  const a = Math.abs(Math.round(deg));
  const map = {
    90: '¼',
    180: '½',
    270: '¾',
    360: '1/1',
    450: '5/4',
    540: '3/2',
    720: '2/1',
    900: '5/2',
    1080: '3/1',
    1260: '7/2',
  };
  return map[a] ?? `${a}°`;
}

/** Uncrossed hand Z offsets matching shoulder Z polarity at the given root twist. */
function handPinZ(twistDeg, halfGap = 0.045) {
  const rad = (twistDeg * Math.PI) / 180;
  const facingPlusX = Math.cos(rad) >= 0;
  return facingPlusX
    ? { lZ: -halfGap, rZ: +halfGap }
    : { lZ: +halfGap, rZ: -halfGap };
}

function makeHandPins(x, y, twistDeg, { halfGap = 0.045, xOffset = 0, arms = 'two' } = {}) {
  const { lZ, rZ } = handPinZ(twistDeg, halfGap);
  const pins = {};
  if (arms === 'two' || arms === 'left') {
    pins.lHand = { pos: [round2(x - xOffset), round2(y), round2(lZ)], flat: true, surfaceNormal: [0, 1, 0] };
  }
  if (arms === 'two' || arms === 'right' || arms === 'one') {
    pins.rHand = { pos: [round2(x + xOffset), round2(y), round2(rZ)], flat: true, surfaceNormal: [0, 1, 0] };
  }
  return pins;
}

function makeAnchorHandPins(anchorName, twistDeg, { halfGap = 0.06, xOffset = 0, arms = 'two' } = {}) {
  const { lZ, rZ } = handPinZ(twistDeg, halfGap);
  const pins = {};
  if (arms === 'two' || arms === 'left') {
    pins.lHand = { anchor: anchorName, offset: [round2(-xOffset), 0, round2(lZ)], flat: true, surfaceNormal: [0, 1, 0] };
  }
  if (arms === 'two' || arms === 'right' || arms === 'one') {
    pins.rHand = { anchor: anchorName, offset: [round2(xOffset), 0, round2(rZ)], flat: true, surfaceNormal: [0, 1, 0] };
  }
  return pins;
}

function computeScale(spanX, baseSpan = 4.6, baseScale = 86, minScale = 46, maxScale = 88) {
  if (spanX <= baseSpan) return Math.min(maxScale, baseScale);
  return Math.max(minScale, Math.round((baseScale * baseSpan) / spanX));
}

// ---------------------------------------------------------------------------
// 1. bb_leap_v3 Compiler (Leaps, Jumps, Hops, Switch Leaps, Leap Mounts)
// ---------------------------------------------------------------------------

function leapShapePose(shape, twist = 0) {
  const base = {
    pitch: 4,
    twist,
    arch: 14,
    headTilt: 8,
    lFootFlat: false,
    rFootFlat: false,
  };
  switch (shape) {
    case 'split':
      return {
        ...base,
        pose: 'split_leap',
        arch: 16,
        headTilt: 10,
        lSh: [134, 46, 0],
        rSh: [134, 46, 0],
        lElb: 8,
        rElb: 8,
        lHip: [-88, 4, 0],
        rHip: [90, 4, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: false,
      };
    case 'ring':
      return {
        ...base,
        pose: 'ring_leap',
        pitch: 6,
        arch: 34,
        headTilt: 32,
        lSh: [152, 26, 0],
        rSh: [152, 26, 0],
        lElb: 8,
        rElb: 8,
        lHip: [-78, 4, 0],
        rHip: [88, 4, 0],
        lKnee: 114,
        rKnee: 0,
        allowBentLegs: true,
        legsTogether: false,
      };
    case 'stag_ring':
      return {
        ...base,
        pose: 'stag_ring',
        pitch: 6,
        arch: 34,
        headTilt: 32,
        lSh: [150, 28, 0],
        rSh: [150, 28, 0],
        lElb: 8,
        rElb: 8,
        lHip: [-76, 4, 0],
        rHip: [84, 4, 0],
        lKnee: 116,
        rKnee: 72,
        allowBentLegs: true,
        legsTogether: false,
      };
    case 'wolf':
      return {
        ...base,
        pitch: 22,
        arch: -10,
        headTilt: 4,
        lSh: [108, 14, 0],
        rSh: [108, 14, 0],
        lElb: 6,
        rElb: 6,
        lHip: [108, 6, 0],
        rHip: [110, 0, 0],
        lKnee: 114,
        rKnee: 0,
        allowBentLegs: true,
        legsTogether: false,
      };
    case 'pike':
      return {
        ...base,
        pitch: 28,
        arch: -12,
        headTilt: -4,
        lSh: [122, 8, 0],
        rSh: [122, 8, 0],
        lElb: 0,
        rElb: 0,
        lHip: [118, 0, 0],
        rHip: [118, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
      };
    case 'tuck':
      return {
        ...base,
        pitch: 10,
        arch: -14,
        headTilt: 4,
        lSh: [106, 26, 0],
        rSh: [106, 26, 0],
        lElb: 10,
        rElb: 10,
        lHip: [118, 0, 0],
        rHip: [118, 0, 0],
        lKnee: 120,
        rKnee: 120,
        allowBentLegs: true,
        legsTogether: true,
      };
    case 'sheep':
      return {
        ...base,
        pose: 'sheep_jump',
        pitch: 8,
        arch: 38,
        headTilt: 34,
        lSh: [154, 24, 0],
        rSh: [154, 24, 0],
        lElb: 8,
        rElb: 8,
        lHip: [-52, 0, 0],
        rHip: [-52, 0, 0],
        lKnee: 122,
        rKnee: 122,
        allowBentLegs: true,
        legsTogether: true,
      };
    case 'cat':
      return {
        ...base,
        pitch: 4,
        arch: 8,
        headTilt: 6,
        lSh: [142, 32, 0],
        rSh: [142, 32, 0],
        lElb: 10,
        rElb: 10,
        lHip: [102, 4, 0],
        rHip: [58, 4, 0],
        lKnee: 108,
        rKnee: 86,
        allowBentLegs: true,
        legsTogether: false,
      };
    case 'straddle_pike':
      return {
        ...base,
        pitch: 0,
        roll: 52,
        twist: twist || 90,
        arch: -16,
        headTilt: 60,
        lSh: [96, 62, 0],
        rSh: [96, 62, 0],
        lElb: 0,
        rElb: 0,
        lHip: [114, 66, 0],
        rHip: [114, 66, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: false,
      };
    case 'side_split':
      return {
        ...base,
        pitch: 0,
        roll: 0,
        twist: twist || 90,
        arch: 4,
        headTilt: 4,
        lSh: [0, 136, 0],
        rSh: [0, 136, 0],
        lElb: 0,
        rElb: 0,
        lHip: [0, 90, 0],
        rHip: [0, 90, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: false,
      };
    case 'sissone':
      return {
        ...base,
        pitch: 14,
        arch: 18,
        headTilt: 10,
        lSh: [138, 36, 0],
        rSh: [138, 36, 0],
        lElb: 8,
        rElb: 8,
        lHip: [-86, 4, 0],
        rHip: [68, 4, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: false,
      };
    case 'stretched':
    case 'straight':
    default:
      return {
        ...base,
        pitch: 0,
        arch: 4,
        headTilt: 4,
        lSh: [172, 10, 0],
        rSh: [172, 10, 0],
        lElb: 4,
        rElb: 4,
        lHip: [0, 0, 0],
        rHip: [0, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
      };
  }
}

function makeJumpTakeoff(id, x, twist = 0, { twoFoot = true, anchorTo = 'beamTop' } = {}) {
  if (twoFoot) {
    return {
      type: 'StaticPhaseSegment',
      id,
      role: 'entry',
      emphasis: 'entry',
      pos: [x, 1.98, 0],
      pitch: 14,
      twist,
      arch: 2,
      lSh: [-44, 14, 0],
      rSh: [-44, 14, 0],
      lElb: 8,
      rElb: 8,
      lHip: [36, 0, 0],
      rHip: [36, 0, 0],
      lKnee: 42,
      rKnee: 42,
      legsTogether: true,
      allowBentLegs: true,
      lFootFlat: true,
      rFootFlat: true,
      anchor: { joint: 'feetMid', to: [x, BEAM_Y, 0] },
    };
  }
  return {
    type: 'StaticPhaseSegment',
    id,
    role: 'entry',
    emphasis: 'entry',
    pos: [x, 2.02, 0],
    pitch: 12,
    twist,
    arch: 4,
    lSh: [-24, 20, 0],
    rSh: [62, 24, 0],
    lElb: 12,
    rElb: 12,
    lHip: [28, 0, 0],
    rHip: [-24, 0, 0],
    lKnee: 16,
    rKnee: 4,
    allowBentLegs: true,
    lFootFlat: true,
    rFootFlat: false,
    anchor: { joint: 'lFoot', to: anchorTo === 'beamTop' ? [x, BEAM_Y, 0] : anchorTo },
  };
}

function makeLeapKick(id, x, twist = 0) {
  return {
    type: 'StaticPhaseSegment',
    id,
    role: 'setup',
    emphasis: 'setup',
    pos: [x, 2.12, 0],
    pitch: 6,
    twist,
    arch: 8,
    lSh: [-30, 22, 0],
    rSh: [84, 22, 0],
    lElb: 8,
    rElb: 8,
    lHip: [-16, 0, 0],
    rHip: [54, 0, 0],
    lKnee: 0,
    rKnee: 0,
    lFootFlat: true,
    rFootFlat: false,
    anchor: { joint: 'lFoot', to: [x, BEAM_Y, 0] },
  };
}

function makeJumpLand(id, x, twist = 0, { exit = 'two_foot' } = {}) {
  if (exit === 'arabesque' || exit === 'one_foot') {
    return {
      type: 'StaticPhaseSegment',
      id,
      role: 'exit',
      emphasis: 'exit',
      pose: 'arabesque',
      pos: [x, 2.06, 0],
      pitch: 14,
      twist,
      arch: 14,
      lSh: [96, 56, 0],
      rSh: [96, 56, 0],
      lElb: 8,
      rElb: 8,
      lHip: [-54, 2, 0],
      rHip: [12, 0, 0],
      lKnee: 0,
      rKnee: 10,
      allowBentLegs: true,
      lFootFlat: false,
      rFootFlat: true,
      anchor: { joint: 'rFoot', to: [x, BEAM_Y, 0] },
    };
  }
  return {
    type: 'StaticPhaseSegment',
    id,
    role: 'exit',
    emphasis: 'exit',
    pos: [x, 2.00, 0],
    pitch: 12,
    twist,
    arch: 0,
    lSh: [46, 16, 0],
    rSh: [46, 16, 0],
    lElb: 8,
    rElb: 8,
    lHip: [34, 0, 0],
    rHip: [34, 0, 0],
    lKnee: 40,
    rKnee: 40,
    legsTogether: true,
    allowBentLegs: true,
    lFootFlat: true,
    rFootFlat: true,
    anchor: { joint: 'feetMid', to: [x, BEAM_Y, 0] },
  };
}

function makeAirTwistPhase(id, x, y, twist, activeTwistDeg) {
  return {
    type: 'StaticPhaseSegment',
    id,
    role: 'core',
    emphasis: 'core',
    pos: [x, y, 0],
    pitch: 0,
    twist,
    activeTwistDeg,
    arch: 2,
    headTilt: 2,
    lSh: [172, 10, 0],
    rSh: [172, 10, 0],
    lElb: 4,
    rElb: 4,
    lHip: [0, 0, 0],
    rHip: [0, 0, 0],
    lKnee: 0,
    rKnee: 0,
    legsTogether: true,
    lFootFlat: false,
    rFootFlat: false,
  };
}

function compileLeapTrack(tag, prefix = 'lp') {
  const variant = tag.variant ?? 'jump';
  const shape = tag.shape ?? 'split';
  const turnDeg = Number(tag.turnDeg ?? 0);
  const turnOrder = tag.turnOrder ?? (variant === 'leap' ? 'after' : 'before');
  const exit = tag.exit ?? (variant === 'leap' ? 'arabesque' : 'two_foot');
  const isSideViewEnd = shape === 'straddle_pike' || shape === 'side_split';

  const segments = [];
  const arrows = [];

  // Determine how many airborne turn frames are needed so step <= 135°
  const twistFrames = turnDeg > 0 ? Math.max(1, Math.ceil(turnDeg / 135) - 1) : 0;
  const endTwist = -turnDeg;

  const isOneFootEntry = variant === 'leap' || variant === 'switch_leap' || tag.entry === 'step' || tag.entry === 'one_foot';

  // Assemble ordered logical slots first, then assign x positions cleanly
  const slotDefs = [];
  if (isOneFootEntry) {
    slotDefs.push({ kind: 'entry_step' });
    slotDefs.push({ kind: 'kick' });
    if (variant === 'switch_leap') slotDefs.push({ kind: 'switch_mid' });
  } else {
    slotDefs.push({ kind: 'entry_jump' });
  }

  if (turnDeg > 0 && turnOrder === 'before') {
    for (let k = 1; k <= twistFrames; k += 1) {
      const tw = -Math.round((turnDeg * k) / (twistFrames + 1));
      slotDefs.push({ kind: 'air_twist', twist: tw, isArrowAnchor: k === 1 });
    }
    slotDefs.push({ kind: 'peak', twist: endTwist });
  } else if (turnDeg > 0 && turnOrder === 'after') {
    slotDefs.push({ kind: 'peak', twist: 0 });
    for (let k = 1; k <= twistFrames; k += 1) {
      const tw = -Math.round((turnDeg * k) / (twistFrames + 1));
      slotDefs.push({ kind: 'air_twist', twist: tw, isArrowAnchor: k === Math.ceil(twistFrames / 2) });
    }
  } else {
    slotDefs.push({ kind: 'peak', twist: isSideViewEnd ? 90 : 0 });
  }

  slotDefs.push({ kind: 'exit', twist: isSideViewEnd ? 90 : endTwist });

  const count = slotDefs.length;
  const spacing = shape === 'split' || shape === 'ring' || shape === 'stag_ring' ? 1.54 : 1.28;
  const halfSpan = ((count - 1) * spacing) * 0.5;
  const xs = linspace(-halfSpan, halfSpan, count);
  const xPad = 0.65;

  let twistArrowPhase = -1;
  slotDefs.forEach((slot, idx) => {
    const x = xs[idx];
    const sid = `${prefix}_${idx}`;
    if (slot.kind === 'entry_jump') {
      segments.push(makeJumpTakeoff(sid, x, isSideViewEnd ? 90 : 0, { twoFoot: true }));
    } else if (slot.kind === 'entry_step') {
      segments.push(makeJumpTakeoff(sid, x, 0, { twoFoot: false }));
    } else if (slot.kind === 'kick') {
      segments.push(makeLeapKick(sid, x, 0));
    } else if (slot.kind === 'switch_mid') {
      segments.push({
        type: 'StaticPhaseSegment',
        id: sid,
        role: 'core',
        emphasis: 'core',
        pos: [x, 2.58, 0],
        pitch: 2,
        twist: 0,
        arch: 6,
        lSh: [152, 14, 0],
        rSh: [160, 14, 0],
        lElb: 6,
        rElb: 6,
        lHip: [-32, 0, 0],
        rHip: [52, 0, 0],
        lKnee: 0,
        rKnee: 0,
        lFootFlat: false,
        rFootFlat: false,
      });
    } else if (slot.kind === 'air_twist') {
      segments.push(makeAirTwistPhase(sid, x, 2.66, slot.twist, -turnDeg));
      if (slot.isArrowAnchor) twistArrowPhase = idx;
    } else if (slot.kind === 'peak') {
      const peakPose = leapShapePose(shape, slot.twist);
      const peakY = shape === 'wolf' || shape === 'tuck' || shape === 'pike' ? 2.66 : 2.76;
      segments.push({
        type: 'StaticPhaseSegment',
        id: sid,
        role: 'core',
        emphasis: 'core',
        pos: [x, peakY, 0],
        ...peakPose,
        ...(turnDeg > 0 && turnOrder === 'before' ? { activeTwistDeg: -turnDeg } : {}),
      });
    } else if (slot.kind === 'exit') {
      segments.push(makeJumpLand(sid, x, slot.twist, { exit }));
    }
  });

  if (turnDeg > 0 && twistArrowPhase >= 0) {
    arrows.push({
      id: `${prefix}_tw`,
      type: 'twistArrow',
      phase: twistArrowPhase,
      turns: turnsLabel(turnDeg),
      dir: -1,
      radius: 0.25,
      labelOffset: 'auto',
    });
  }

  const rig = isSideViewEnd
    ? { type: 'BB', view: 'end', beamY: BEAM_Y, floorY: 0.45, stations: xs }
    : { type: 'BB', view: 'side', xStart: round2(-halfSpan - xPad), xEnd: round2(halfSpan + xPad), beamY: BEAM_Y, floorY: 0.85 };

  const camera = {
    yaw: isSideViewEnd ? 0 : 5,
    pitch: 2,
    scale: computeScale(halfSpan * 2 + xPad * 2, 4.8, 86, 56, 86),
  };

  return { rig, camera, segments, arrows };
}

// ---------------------------------------------------------------------------
// 2. bb_turn_v3 Compiler (Passé, Attitude, Heel-Fwd, Y-Turn, Wolf, Biellmann)
// ---------------------------------------------------------------------------

function turnCorePose(variant) {
  switch (variant) {
    case 'passe':
      return {
        pose: 'turn_passe',
        pitch: 0,
        arch: 4,
        headTilt: 4,
        lSh: [162, 18, 0],
        rSh: [162, 18, 0],
        lElb: 14,
        rElb: 14,
        lHip: [0, 0, 0],
        rHip: [78, 34, 0],
        lKnee: 0,
        rKnee: 116,
        allowBentLegs: true,
        lFootFlat: true,
        rFootFlat: false,
      };
    case 'attitude':
      return {
        pitch: 4,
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
        lFootFlat: true,
        rFootFlat: false,
      };
    case 'heel_fwd':
      return {
        pitch: 0,
        arch: 2,
        headTilt: 4,
        lSh: [154, 20, 0],
        rSh: [154, 20, 0],
        lElb: 8,
        rElb: 8,
        lHip: [0, 0, 0],
        rHip: [92, 0, 0],
        lKnee: 0,
        rKnee: 0,
        lFootFlat: true,
        rFootFlat: false,
        rFootAngle: 152,
      };
    case 'y_turn':
      return {
        pitch: 0,
        arch: 2,
        headTilt: 4,
        lSh: [158, 18, 0],
        rSh: [110, 2, 0],
        lElb: 10,
        rElb: 15,
        lHip: [0, 0, 0],
        rHip: [148, 2, 0],
        lKnee: 0,
        rKnee: 0,
        allowBentArms: true,
        lFootFlat: true,
        rFootFlat: false,
      };
    case 'biellmann':
      return {
        pitch: 8,
        arch: 30,
        headTilt: 24,
        lSh: [158, 16, 0],
        rSh: [158, 16, 0],
        lElb: 28,
        rElb: 28,
        lHip: [0, 0, 0],
        rHip: [-96, 4, 0],
        lKnee: 0,
        rKnee: 112,
        allowBentArms: true,
        allowBentLegs: true,
        lFootFlat: true,
        rFootFlat: false,
      };
    case 'wolf':
      return {
        pitch: 0,
        arch: 0,
        headTilt: 0,
        lSh: [42, 62, 0],
        rSh: [42, 62, 0],
        lElb: 14,
        rElb: 14,
        lHip: [80, 0, 0],
        rHip: [92, 12, 0],
        lKnee: 114,
        rKnee: 0,
        allowBentLegs: true,
        lFootFlat: true,
        rFootFlat: false,
        pelvisY: 1.68,
      };
    default:
      return null;
  }
}

function compileTurnTrack(tag, prefix = 'tn') {
  const variant = tag.variant ?? 'passe';
  const corePose = turnCorePose(variant);
  if (!corePose) return null;

  const turnDeg = Number(tag.turnDeg ?? 360);
  // Ensure smooth turn increments (<= 120° when possible; validate.mjs ceiling is 150°)
  const minCore = Math.max(2, Math.ceil(turnDeg / 135) - 1);
  const defaultCore = turnDeg <= 360 ? 3 : Math.max(minCore, Math.ceil(turnDeg / 120) - 1);
  const requestedFrames = Number(tag.frames ?? 0);
  const coreCount = requestedFrames >= minCore + 2 ? requestedFrames - 2 : defaultCore;
  const totalFrames = coreCount + 2;

  const spacing = variant === 'heel_fwd' || variant === 'y_turn' ? 0.96 : (variant === 'attitude' ? 1.02 : 0.90);
  const halfSpan = ((totalFrames - 1) * spacing) * 0.5;
  const stations = linspace(-halfSpan, halfSpan, totalFrames);
  const xPad = 0.62;

  const { pelvisY: coreYOverride, ...poseFields } = corePose;
  const coreY = coreYOverride ?? 2.08;
  const segments = [];

  // Entry prep
  if (variant === 'wolf') {
    segments.push({
      type: 'StaticPhaseSegment',
      id: `${prefix}_0`,
      role: 'entry',
      station: 0,
      pos: [stations[0], 1.68, 0],
      pitch: 0,
      twist: 0,
      activeTwistDeg: 0,
      arch: 0,
      lSh: [0, 82, 0],
      rSh: [18, 78, 0],
      lElb: 92,
      rElb: 10,
      lHip: [96, 0, 0],
      rHip: [0, 70, 0],
      lKnee: 96,
      rKnee: 0,
      allowBentArms: true,
      allowBentLegs: true,
      lFootFlat: true,
      rFootFlat: true,
      anchor: { joint: 'feetMid', to: 'beamTop' },
    });
  } else {
    segments.push({
      type: 'StaticPhaseSegment',
      id: `${prefix}_0`,
      role: 'entry',
      emphasis: 'entry',
      station: 0,
      pos: [stations[0], 2.02, 0],
      pitch: 4,
      twist: 0,
      activeTwistDeg: 0,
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
      anchor: { joint: 'lFoot', to: 'beamTop' },
    });
  }

  // Core turning frames
  for (let k = 1; k <= coreCount; k += 1) {
    const tw = -Math.round((turnDeg * k) / (coreCount + 1));
    segments.push({
      type: 'StaticPhaseSegment',
      id: `${prefix}_${k}`,
      role: 'core',
      emphasis: 'core',
      station: k,
      pos: [stations[k], coreY, 0],
      ...poseFields,
      twist: tw,
      activeTwistDeg: -turnDeg,
      legsTogether: false,
      anchor: { joint: 'lFoot', to: 'beamTop' },
    });
  }

  // Exit finish
  segments.push({
    type: 'StaticPhaseSegment',
    id: `${prefix}_end`,
    role: 'exit',
    emphasis: 'exit',
    pose: 'stand_arms_up',
    station: totalFrames - 1,
    pos: [stations[totalFrames - 1], 2.05, 0],
    pitch: 0,
    twist: -turnDeg,
    activeTwistDeg: 0,
    legsTogether: true,
    lFootFlat: true,
    rFootFlat: true,
    anchor: { joint: 'feetMid', to: 'beamTop' },
  });

  const arrowPhase = Math.min(2, totalFrames - 2);
  const arrows = [
    {
      id: `${prefix}_tw`,
      type: 'twistArrow',
      phase: arrowPhase,
      turns: turnsLabel(turnDeg),
      dir: -1,
      radius: 0.25,
      labelOffset: 'auto',
    },
  ];

  const rig = {
    type: 'BB',
    view: 'side',
    xStart: round2(-halfSpan - xPad),
    xEnd: round2(halfSpan + xPad),
    beamY: BEAM_Y,
    floorY: 0.85,
    stations,
  };
  const camera = {
    yaw: 5,
    pitch: 2,
    scale: computeScale(halfSpan * 2 + xPad * 2, 4.9, 86, 46, 86),
  };

  return { rig, camera, segments, arrows };
}

// ---------------------------------------------------------------------------
// 3. bb_acro_v3 Compiler (Flic-Flac, Beam Salto, Dismount Salto, Aerial, Walkover)
// ---------------------------------------------------------------------------

function compileFlicFlacTrack(tag, prefix = 'ff') {
  const isStepOut = tag.legs === 'step_out' || tag.exit === 'step_out';
  const arms = tag.arms ?? 'two';
  const twistDeg = Number(tag.twistDeg ?? 0);
  const holdSec = Number(tag.holdSec ?? 0);
  const isGainer = tag.direction === 'gainer';
  const startTwist = isGainer ? 0 : 180;

  if (isStepOut) {
    // 6-frame step-out flic-flac matching CoP 5.204 (prep -> arch -> HS entry -> split HS -> step-out lunge -> stand)
    const xs = [-3.85, -2.42, -0.82, 0.72, 2.24, 3.68];
    const hsX = xs[3];
    const hsPins = makeHandPins(hsX, BEAM_Y, startTwist, { halfGap: 0.035, xOffset: arms === 'two' ? 0.04 : 0, arms });
    const entryPins = makeHandPins(xs[2] + 0.16, BEAM_Y, startTwist, { halfGap: 0.035, xOffset: arms === 'two' ? 0.04 : 0, arms });

    const freeArmPatch = arms === 'one'
      ? { lSh: [108, 36, 0], lElb: 0 }
      : { lSh: [176, 6, 0], lElb: 0 };

    const segments = [
      {
        type: 'StaticPhaseSegment',
        id: `${prefix}_prep`,
        role: 'entry',
        emphasis: 'entry',
        pos: [xs[0], 1.98, 0],
        pitch: 14,
        twist: startTwist,
        arch: -6,
        lSh: [-24, 12, 0],
        rSh: [-24, 12, 0],
        lElb: 12,
        rElb: 12,
        lHip: [44, 0, 0],
        rHip: [44, 0, 0],
        lKnee: 46,
        rKnee: 46,
        legsTogether: true,
        allowBentLegs: true,
        lFootFlat: true,
        rFootFlat: true,
        anchor: { joint: 'feetMid', to: [xs[0], BEAM_Y, 0] },
      },
      {
        type: 'StaticPhaseSegment',
        id: `${prefix}_arch`,
        role: 'setup',
        emphasis: 'setup',
        pos: [xs[1], 2.38, 0],
        pitch: 78,
        twist: startTwist,
        arch: 26,
        headTilt: 24,
        lSh: [172, 6, 0],
        rSh: [172, 6, 0],
        lElb: 0,
        rElb: 0,
        lHip: [-16, 0, 0],
        rHip: [-16, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
        lFootFlat: false,
        rFootFlat: false,
      },
      {
        type: 'StaticPhaseSegment',
        id: `${prefix}_entry_hs`,
        role: 'core',
        emphasis: 'core',
        pos: [xs[2], 2.18, 0],
        pitch: 142,
        twist: startTwist,
        arch: 12,
        headTilt: 20,
        ...freeArmPatch,
        rSh: [174, 6, 0],
        rElb: 0,
        lHip: [-36, 0, 0],
        rHip: [22, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: false,
        handFlat: true,
        straightArms: 'up',
        lFootFlat: false,
        rFootFlat: false,
        pins: entryPins,
      },
      {
        type: 'StaticPhaseSegment',
        id: `${prefix}_split_hs`,
        role: 'core',
        emphasis: 'core',
        pos: [hsX, 2.22, 0],
        pitch: 180,
        twist: startTwist,
        arch: 8,
        headTilt: 22,
        ...freeArmPatch,
        rSh: [178, 5, 0],
        rElb: 0,
        lHip: [-84, 0, 0],
        rHip: [84, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: false,
        handFlat: true,
        straightArms: 'up',
        lFootFlat: false,
        rFootFlat: false,
        pins: hsPins,
      },
      {
        type: 'StaticPhaseSegment',
        id: `${prefix}_stepout`,
        role: 'setup',
        emphasis: 'setup',
        pos: [xs[4], 2.08, 0],
        pitch: 318,
        twist: startTwist,
        arch: 16,
        headTilt: 12,
        lSh: [162, 12, 0],
        rSh: [162, 12, 0],
        lElb: 0,
        rElb: 0,
        lHip: [-62, 0, 0],
        rHip: [56, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: false,
        lFootFlat: false,
        rFootFlat: true,
        anchor: { joint: 'rFoot', to: [xs[4], BEAM_Y, 0] },
      },
      {
        type: 'StaticPhaseSegment',
        id: `${prefix}_stand`,
        role: 'exit',
        emphasis: 'exit',
        pose: 'stand_arms_up',
        pos: [xs[5], 2.06, 0],
        pitch: 360,
        twist: startTwist,
        legsTogether: true,
        lFootFlat: true,
        rFootFlat: true,
        anchor: { joint: 'feetMid', to: [xs[5], BEAM_Y, 0] },
      },
    ];

    return {
      rig: { type: 'BB', view: 'side', xStart: -4.45, xEnd: 4.30, beamY: BEAM_Y, floorY: 0.72 },
      camera: { yaw: 5, pitch: 2, scale: 56 },
      segments,
      arrows: [],
    };
  }

  // Standard 5-frame flic-flac (with optional twist / 2s handstand hold)
  const xs = [-2.55, -1.22, 0.0, 1.26, 2.55];
  const hsTwist = startTwist + (tag.exit === 'handstand_2s' ? twistDeg : 0);
  const endTwist = startTwist + twistDeg;
  const hsPins = makeHandPins(xs[2], BEAM_Y, hsTwist, { halfGap: 0.035, xOffset: arms === 'two' ? 0.04 : 0, arms });
  const segments = [
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_prep`,
      role: 'entry',
      emphasis: 'entry',
      pos: [xs[0], 1.98, 0],
      pitch: 14,
      twist: startTwist,
      arch: -6,
      lSh: [-24, 12, 0],
      rSh: [-24, 12, 0],
      lElb: 12,
      rElb: 12,
      lHip: [44, 0, 0],
      rHip: [44, 0, 0],
      lKnee: 46,
      rKnee: 46,
      legsTogether: true,
      allowBentLegs: true,
      lFootFlat: true,
      rFootFlat: true,
      anchor: { joint: 'feetMid', to: [xs[0], BEAM_Y, 0] },
    },
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_arch`,
      role: 'setup',
      emphasis: 'setup',
      pos: [xs[1], 2.36, 0],
      pitch: 78,
      twist: startTwist,
      arch: 26,
      headTilt: 24,
      lSh: [172, 6, 0],
      rSh: [172, 6, 0],
      lElb: 0,
      rElb: 0,
      lHip: [-16, 0, 0],
      rHip: [-16, 0, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: true,
      lFootFlat: false,
      rFootFlat: false,
    },
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_hs`,
      role: 'core',
      emphasis: 'core',
      pose: 'handstand',
      pos: [xs[2], 2.22, 0],
      pitch: 180,
      twist: hsTwist,
      ...(hsTwist !== startTwist ? { activeTwistDeg: twistDeg } : {}),
      arch: 6,
      headTilt: 22,
      legsTogether: true,
      handFlat: true,
      straightArms: 'up',
      lFootFlat: false,
      rFootFlat: false,
      pins: hsPins,
    },
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_snap`,
      role: 'setup',
      emphasis: 'setup',
      pos: [xs[3], 2.32, 0],
      pitch: 262,
      twist: Math.round((hsTwist + endTwist) * 0.5),
      ...(twistDeg > 0 ? { activeTwistDeg: twistDeg } : {}),
      arch: -10,
      headTilt: -8,
      lSh: [162, 8, 0],
      rSh: [162, 8, 0],
      lElb: 0,
      rElb: 0,
      lHip: [18, 0, 0],
      rHip: [18, 0, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: true,
      lFootFlat: false,
      rFootFlat: false,
    },
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_land`,
      role: 'exit',
      emphasis: 'exit',
      pose: 'landing',
      pos: [xs[4], 2.04, 0],
      pitch: 346,
      twist: endTwist,
      ...(twistDeg > 0 ? { activeTwistDeg: twistDeg } : {}),
      legsTogether: true,
      allowBentLegs: true,
      lFootFlat: true,
      rFootFlat: true,
      anchor: { joint: 'feetMid', to: [xs[4], BEAM_Y, 0] },
    },
  ];

  const arrows = [];
  if (twistDeg > 0) {
    arrows.push({
      id: `${prefix}_tw`,
      type: 'twistArrow',
      phase: 2,
      turns: turnsLabel(twistDeg),
      dir: 1,
      radius: 0.25,
      labelOffset: 'auto',
    });
  }
  if (holdSec >= 2) {
    arrows.push({ id: `${prefix}_2s`, type: 'holdBadge', phase: 2, text: '2s', offset: [0, -1.25, 0] });
  }

  return {
    rig: { type: 'BB', view: 'side', xStart: -3.05, xEnd: 3.05, beamY: BEAM_Y, floorY: 0.85 },
    camera: { yaw: 5, pitch: 2, scale: 82 },
    segments,
    arrows,
  };
}

function buildSaltoKeyPoses(shape, tValues, { twistDeg = 0, isDouble = false, stepOut = false } = {}) {
  const n = tValues.length;
  return tValues.map((t, i) => {
    const isLast = i === n - 1;
    const isTwistingMid = twistDeg >= 360 && i > 0 && !isLast;
    if (shape === 'tuck') {
      if (isLast) {
        return {
          t,
          pose: 'tuck_open',
          arch: -10,
          lHip: [42, 0, 0],
          rHip: [42, 0, 0],
          lKnee: 16,
          rKnee: 16,
          allowBentLegs: true,
          lFootFlat: false,
          rFootFlat: false,
        };
      }
      return {
        t,
        pose: 'tuck',
        arch: isDouble ? -30 : -26,
        lHip: [122, 0, 0],
        rHip: [122, 0, 0],
        lKnee: 122,
        rKnee: 122,
        allowBentLegs: true,
        allowBentArms: true,
        lFootFlat: false,
        rFootFlat: false,
      };
    }
    if (shape === 'pike') {
      if (isLast) {
        return {
          t,
          arch: -6,
          headTilt: 6,
          lSh: [126, 14, 0],
          rSh: [126, 14, 0],
          lElb: 8,
          rElb: 8,
          lHip: [28, 0, 0],
          rHip: [28, 0, 0],
          lKnee: 0,
          rKnee: 0,
          lFootFlat: false,
          rFootFlat: false,
        };
      }
      return {
        t,
        arch: -24,
        headTilt: -10,
        lSh: [104, 12, 0],
        rSh: [104, 12, 0],
        lElb: 8,
        rElb: 8,
        lHip: [116, 0, 0],
        rHip: [116, 0, 0],
        lKnee: 0,
        rKnee: 0,
        lFootFlat: false,
        rFootFlat: false,
      };
    }
    if (stepOut) {
      return {
        t,
        arch: i === 0 ? 22 : 14,
        headTilt: 10,
        lSh: [148, 20, 0],
        rSh: [148, 20, 0],
        lElb: 6,
        rElb: 6,
        lHip: [i === 0 ? -24 : -54, 0, 0],
        rHip: [i === 0 ? 18 : 66, 0, 0],
        lKnee: 0,
        rKnee: 0,
        lFootFlat: false,
        rFootFlat: false,
      };
    }
    // Stretched / layout
    if (isTwistingMid) {
      return {
        t,
        arch: 4,
        headTilt: 4,
        lSh: [26, -10, 20],
        rSh: [26, -10, 20],
        lElb: 112,
        rElb: 112,
        allowBentArms: true,
        lHip: [-4, 0, 0],
        rHip: [-4, 0, 0],
        lKnee: 0,
        rKnee: 0,
        lFootFlat: false,
        rFootFlat: false,
      };
    }
    return {
      t,
      arch: isLast ? 4 : 18,
      headTilt: isLast ? 6 : 14,
      lSh: isLast ? [132, 16, 0] : [162, 12, 0],
      rSh: isLast ? [132, 16, 0] : [162, 12, 0],
      lElb: 6,
      rElb: 6,
      lHip: isLast ? [8, 0, 0] : [-12, 0, 0],
      rHip: isLast ? [8, 0, 0] : [-12, 0, 0],
      lKnee: 0,
      rKnee: 0,
      lFootFlat: false,
      rFootFlat: false,
    };
  });
}

function compileSaltoBeamTrack(tag, prefix = 'sb') {
  const shape = tag.shape ?? 'stretched';
  const dir = tag.direction ?? 'bwd';
  const twistDeg = Number(tag.twistDeg ?? 0);
  const stepOut = tag.legs === 'step_out' || tag.exit === 'step_out';
  const isFwd = dir === 'fwd';
  const isArabian = dir === 'arabian';

  const startTwist = isFwd ? 0 : 180;
  const endTwist = isArabian ? 360 + twistDeg : startTwist + twistDeg;
  const flightTwistDeg = isArabian ? 180 + twistDeg : twistDeg;
  const tValues = twistDeg >= 360 ? [0.18, 0.42, 0.66, 0.86] : [0.22, 0.50, 0.78];
  const xHalf = twistDeg >= 360 ? 2.25 : 1.98;
  const endPitch = 340;

  const segments = [
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_to`,
      role: 'entry',
      emphasis: 'entry',
      pose: isFwd ? 'takeoff_front' : 'takeoff_back',
      pos: [-xHalf, 2.08, 0],
      pitch: 14,
      twist: startTwist,
      legsTogether: true,
      allowBentLegs: true,
      lFootFlat: true,
      rFootFlat: true,
      anchor: { joint: 'feetMid', to: [-xHalf, BEAM_Y, 0] },
    },
    {
      type: 'ParabolicFlightSegment',
      id: `${prefix}_fl`,
      startPos: [round2(-xHalf + 0.12), 2.28, 0],
      endPos: [round2(xHalf - 0.12), 2.24, 0],
      apexY: shape === 'stretched' ? 3.56 : 3.38,
      direction: 'CW',
      startPitch: 22,
      somersaultDeg: 316,
      startTwist,
      twistDeg: flightTwistDeg,
      twistStartT: isArabian ? 0.0 : 0.14,
      twistEndT: isArabian ? 0.30 : 0.88,
      tValues,
      legsTogether: !stepOut,
      keyPoses: buildSaltoKeyPoses(shape, tValues, { twistDeg: flightTwistDeg, stepOut }),
    },
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_land`,
      role: 'exit',
      emphasis: 'exit',
      pos: [xHalf, 2.02, 0],
      pitch: endPitch,
      twist: endTwist,
      ...(flightTwistDeg > 0 ? { activeTwistDeg: flightTwistDeg } : {}),
      arch: -4,
      headTilt: 8,
      lSh: [104, 14, 0],
      rSh: [104, 14, 0],
      lElb: 8,
      rElb: 8,
      lHip: [46, 0, 0],
      rHip: [46, 0, 0],
      lKnee: 44,
      rKnee: 44,
      legsTogether: !stepOut,
      allowBentLegs: true,
      lFootFlat: true,
      rFootFlat: true,
      anchor: { joint: 'feetMid', to: [xHalf, BEAM_Y, 0] },
    },
  ];

  const arrows = [];
  if (flightTwistDeg > 0) {
    arrows.push({
      id: `${prefix}_tw`,
      type: 'twistArrow',
      phase: 2,
      turns: turnsLabel(flightTwistDeg),
      dir: 1,
      radius: 0.25,
      labelOffset: 'auto',
    });
  }

  return {
    rig: { type: 'BB', view: 'side', xStart: round2(-xHalf - 0.72), xEnd: round2(xHalf + 0.72), beamY: BEAM_Y, floorY: 0.72 },
    camera: { yaw: 5, pitch: 2, scale: computeScale(xHalf * 2 + 1.44, 5.2, 78, 60, 78) },
    segments,
    arrows,
  };
}

function compileDismountSaltoTrack(tag, prefix = 'dm') {
  const shape = tag.shape ?? 'tuck';
  const dir = tag.direction ?? 'bwd';
  const somersaultDeg = Number(tag.somersaultDeg ?? 360);
  const twistDeg = Number(tag.twistDeg ?? 0);
  const isDouble = somersaultDeg >= 600;
  const isGainer = dir === 'gainer';
  const isSideGainer = isGainer && tag.entry === 'beam_side';
  const isFwd = dir === 'fwd';
  const isArabian = dir === 'arabian';

  const startTwist = (isFwd || isGainer) ? 0 : 180;
  const flightTwistDeg = isArabian ? 180 + twistDeg : twistDeg;
  const endTwist = startTwist + flightTwistDeg;

  const flightDir = isGainer ? 'CCW' : 'CW';
  const netSomersault = isDouble
    ? (isGainer ? -665 : 665)
    : (isGainer ? -320 : 320);

  // Frame density: double salto needs 5 flight frames (7 total); full+ twisting needs 4 flight frames (6 total); single needs 3 flight frames (5 total)
  const tValues = isDouble
    ? [0.14, 0.33, 0.52, 0.71, 0.87]
    : (flightTwistDeg >= 360 ? [0.18, 0.42, 0.66, 0.86] : [0.22, 0.52, 0.82]);

  // Beam end on left (xStart..xEnd) vs full beam for side gainer
  const beamXStart = isSideGainer ? -2.65 : -3.45;
  const beamXEnd = isSideGainer ? 2.65 : -2.15;
  const takeoffX = isSideGainer ? -1.95 : -2.32;
  const landX = isDouble ? 3.85 : (flightTwistDeg >= 360 ? 2.55 : 2.10);
  const landZ = isSideGainer ? 0.28 : 0;

  const startPitch = isGainer ? -14 : 16;
  const endPitch = isGainer
    ? (isDouble ? -700 : -340)
    : (isDouble ? 700 : 340);

  const segments = [
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_to`,
      role: 'entry',
      emphasis: 'entry',
      pose: isFwd ? 'takeoff_front' : (isGainer ? 'takeoff_front' : 'takeoff_back'),
      pos: [takeoffX, 2.08, 0],
      pitch: isGainer ? -10 : 12,
      twist: startTwist,
      legsTogether: !isGainer,
      allowBentLegs: true,
      lFootFlat: true,
      rFootFlat: !isGainer,
      anchor: { joint: isGainer ? 'lFoot' : 'feetMid', to: [takeoffX, BEAM_Y, 0] },
    },
    {
      type: 'ParabolicFlightSegment',
      id: `${prefix}_fl`,
      startPos: [round2(takeoffX + (isDouble ? 0.34 : 0.18)), 2.34, 0],
      endPos: [round2(landX - 0.18), 1.18, landZ],
      apexY: isDouble ? 4.24 : (shape === 'stretched' ? 3.58 : 3.38),
      direction: flightDir,
      startPitch,
      somersaultDeg: netSomersault,
      startTwist,
      twistDeg: flightTwistDeg,
      twistStartT: isArabian ? 0.0 : 0.10,
      twistEndT: isArabian ? 0.26 : 0.88,
      tValues,
      legsTogether: true,
      keyPoses: buildSaltoKeyPoses(shape, tValues, { twistDeg: flightTwistDeg, isDouble }),
    },
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_land`,
      role: 'exit',
      emphasis: 'exit',
      pos: [landX, 0.84, landZ],
      pitch: endPitch,
      twist: endTwist,
      ...(flightTwistDeg > 0 ? { activeTwistDeg: flightTwistDeg } : {}),
      arch: -4,
      headTilt: 8,
      lSh: [104, 14, 0],
      rSh: [104, 14, 0],
      lElb: 8,
      rElb: 8,
      lHip: [48, 0, 0],
      rHip: [48, 0, 0],
      lKnee: 46,
      rKnee: 46,
      legsTogether: true,
      allowBentLegs: true,
      lFootFlat: true,
      rFootFlat: true,
      anchor: { joint: 'feetMid', to: [landX, 0, landZ] },
    },
  ];

  const arrows = [];
  if (flightTwistDeg > 0) {
    arrows.push({
      id: `${prefix}_tw`,
      type: 'twistArrow',
      phase: 2,
      turns: turnsLabel(flightTwistDeg),
      dir: 1,
      radius: 0.26,
      labelOffset: 'auto',
    });
  }

  return {
    rig: { type: 'BB', view: 'side', xStart: beamXStart, xEnd: beamXEnd, beamY: BEAM_Y, floorY: 0 },
    camera: { yaw: 5, pitch: 2, scale: computeScale(landX - beamXStart + 0.8, 5.4, 74, 58, 76) },
    segments,
    arrows,
  };
}

function compileAcroTrack(tag, prefix = 'ac') {
  const variant = tag.variant ?? 'flic_flac';
  if (variant === 'flic_flac') return compileFlicFlacTrack(tag, prefix);
  if (variant === 'salto_beam') return compileSaltoBeamTrack(tag, prefix);
  if (variant === 'dismount_salto') return compileDismountSaltoTrack(tag, prefix);
  return null;
}

// ---------------------------------------------------------------------------
// 4. bb_ro_mount_v2 Compiler (End-View Springboard Mounts)
// ---------------------------------------------------------------------------

function compileRoHsMountTrack(tag, prefix = 'rm') {
  const twistDeg = Number(tag.twistDeg ?? 180);
  const exit = tag.exit ?? 'front_support';
  const isHipCircle = exit === 'hip_circle';
  const startTwist = 180;
  const endTwist = startTwist + twistDeg;

  // Keep per-frame twist increment <= 130° (validate.mjs ceiling is 150°)
  const flightT = twistDeg >= 360 ? [0.20, 0.50, 0.80] : [0.46];
  const stations = isHipCircle ? [1.95, 3.25, 4.55, 5.85] : [0.65, 2.05];

  const segments = [
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_board`,
      role: 'entry',
      emphasis: 'entry',
      direction: 'CW',
      pos: [-2.26, 1.02, 0],
      pitch: 12,
      twist: startTwist,
      arch: 10,
      headTilt: 8,
      lSh: [168, 8, 0],
      rSh: [168, 8, 0],
      lElb: 4,
      rElb: 4,
      lHip: [14, 0, 0],
      rHip: [14, 0, 0],
      lKnee: 16,
      rKnee: 16,
      legsTogether: true,
      allowBentLegs: true,
      lFootFlat: true,
      rFootFlat: true,
      anchor: { joint: 'feetMid', to: 'springboard' },
    },
    {
      type: 'ParabolicFlightSegment',
      id: `${prefix}_fl`,
      startPos: [-1.95, 1.38, 0],
      endPos: [round2(stations[0] - 0.18), 2.28, 0],
      apexY: 3.16,
      direction: 'CW',
      startPitch: 24,
      somersaultDeg: 146,
      startTwist,
      twistDeg,
      twistStartT: 0.06,
      twistEndT: 0.94,
      tValues: flightT,
      legsTogether: true,
      keyPoses: flightT.map((t, i) => ({
        t,
        arch: i === 0 ? 8 : 4,
        headTilt: i === 0 ? 10 : 18,
        lSh: [170, 8, 0],
        rSh: [170, 8, 0],
        lElb: 0,
        rElb: 0,
        lHip: [-4, 0, 0],
        rHip: [-4, 0, 0],
        lKnee: 0,
        rKnee: 0,
        lFootFlat: false,
        rFootFlat: false,
      })),
    },
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_hs`,
      role: 'core',
      emphasis: 'core',
      pose: 'handstand',
      station: 0,
      pos: [stations[0], 2.22, 0],
      pitch: 180,
      twist: endTwist,
      ...(twistDeg > 0 ? { activeTwistDeg: twistDeg } : {}),
      arch: 0,
      headTilt: 22,
      legsTogether: true,
      handFlat: true,
      straightArms: 'up',
      lFootFlat: false,
      rFootFlat: false,
      pins: makeAnchorHandPins('s0.beamTop', endTwist, { halfGap: 0.06 }),
    },
  ];

  // Clean front-support pose offset slightly behind the end-view beam (+X when facing -X) so thighs stay clear of solid beam box
  const makeFrontSupport = (id, stationIdx, role = 'exit') => ({
    type: 'StaticPhaseSegment',
    id,
    role,
    emphasis: role,
    station: stationIdx,
    pos: [round2(stations[stationIdx] + 0.14), 1.56, 0],
    pitch: 344,
    twist: endTwist,
    arch: -4,
    headTilt: 10,
    lSh: [28, 8, 0],
    rSh: [28, 8, 0],
    lElb: 0,
    rElb: 0,
    lHip: [-4, 0, 0],
    rHip: [-4, 0, 0],
    lKnee: 0,
    rKnee: 0,
    legsTogether: true,
    handFlat: true,
    straightArms: [0.24, 0.97, 0],
    lFootFlat: false,
    rFootFlat: false,
    pins: makeAnchorHandPins(`s${stationIdx}.beamTop`, endTwist, { halfGap: 0.06 }),
  });

  if (isHipCircle) {
    // Lower to beam front support -> hip-circle swing wrap (clear of beam solid box) -> finish front support
    segments.push(
      {
        type: 'StaticPhaseSegment',
        id: `${prefix}_lower`,
        role: 'setup',
        emphasis: 'setup',
        station: 1,
        pos: [stations[1], 1.72, 0],
        pitch: 248,
        twist: endTwist,
        arch: 8,
        headTilt: 16,
        lSh: [108, 8, 0],
        rSh: [108, 8, 0],
        lElb: 0,
        rElb: 0,
        lHip: [-6, 0, 0],
        rHip: [-6, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
        handFlat: true,
        straightArms: 'up',
        lFootFlat: false,
        rFootFlat: false,
        pins: makeAnchorHandPins('s1.beamTop', endTwist, { halfGap: 0.06 }),
      },
      {
        type: 'StaticPhaseSegment',
        id: `${prefix}_hc_wrap`,
        role: 'core',
        emphasis: 'core',
        station: 2,
        pos: [round2(stations[2] + 0.14), 1.66, 0],
        pitch: 252,
        twist: endTwist,
        arch: -20,
        headTilt: -8,
        lSh: [102, 10, 0],
        rSh: [102, 10, 0],
        lElb: 0,
        rElb: 0,
        lHip: [74, 0, 0],
        rHip: [74, 0, 0],
        lKnee: 0,
        rKnee: 0,
        legsTogether: true,
        handFlat: true,
        straightArms: [0.18, 0.98, 0],
        lFootFlat: false,
        rFootFlat: false,
        pins: makeAnchorHandPins('s2.beamTop', endTwist, { halfGap: 0.06 }),
      },
      makeFrontSupport(`${prefix}_front_sup`, 3, 'exit'),
    );
  } else {
    segments.push(makeFrontSupport(`${prefix}_exit`, 1, 'exit'));
  }

  const arrows = [];
  if (twistDeg > 0) {
    arrows.push({
      id: `${prefix}_tw`,
      type: 'twistArrow',
      phase: 1,
      turns: turnsLabel(twistDeg),
      dir: 1,
      radius: 0.25,
      labelOffset: 'auto',
    });
  }

  return {
    rig: { type: 'BB', view: 'end', springboardX: -2.18, stations, beamY: BEAM_Y, floorY: 0 },
    camera: { yaw: 5, pitch: 2, scale: computeScale(stations[stations.length - 1] + 3.2, 5.6, 76, 56, 78) },
    segments,
    arrows,
  };
}

function compileHandspringMountTrack(tag, prefix = 'hm') {
  const turnDeg = Number(tag.turnDeg ?? 0);
  const exit = tag.exit ?? 'rear_support';
  const sbX = -1.25;
  const stations = [0.65, 2.35];

  const segments = [
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_lunge`,
      role: 'entry',
      emphasis: 'entry',
      pos: [-3.18, 0.78, 0],
      pitch: 42,
      twist: 0,
      arch: 4,
      headTilt: 14,
      lSh: [126, 8, 0],
      rSh: [126, 8, 0],
      lElb: 0,
      rElb: 0,
      lHip: [-36, 0, 0],
      rHip: [74, 0, 0],
      lKnee: 0,
      rKnee: 56,
      allowBentLegs: true,
      lFootFlat: false,
      rFootFlat: true,
      anchor: { joint: 'rFoot', to: [-3.18, 0, 0] },
    },
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_sb_hs`,
      role: 'setup',
      emphasis: 'setup',
      pos: [-1.38, 1.18, 0],
      pitch: 162,
      twist: 0,
      arch: 10,
      headTilt: 22,
      lSh: [176, 6, 0],
      rSh: [176, 6, 0],
      lElb: 0,
      rElb: 0,
      lHip: [-72, 0, 0],
      rHip: [42, 0, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: false,
      handFlat: true,
      straightArms: 'up',
      lFootFlat: false,
      rFootFlat: false,
      pins: makeAnchorHandPins('springboard', 0, { halfGap: 0.06 }),
    },
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_flight`,
      role: 'core',
      emphasis: 'core',
      station: 0,
      pos: [stations[0], 1.72, 0],
      pitch: 258,
      twist: Math.round(turnDeg * 0.5),
      ...(turnDeg > 0 ? { activeTwistDeg: turnDeg } : {}),
      arch: 24,
      headTilt: 18,
      lSh: [164, 10, 0],
      rSh: [164, 10, 0],
      lElb: 0,
      rElb: 0,
      lHip: [-64, 0, 0],
      rHip: [34, 0, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: false,
      lFootFlat: false,
      rFootFlat: false,
    },
  ];

  if (exit === 'cross_sit') {
    segments.push({
      type: 'StaticPhaseSegment',
      id: `${prefix}_sit`,
      role: 'exit',
      emphasis: 'exit',
      station: 1,
      pos: [stations[1], 1.48, 0],
      pitch: 356,
      twist: turnDeg || 90,
      ...(turnDeg > 0 ? { activeTwistDeg: turnDeg } : {}),
      arch: 2,
      headTilt: 4,
      lSh: [10, 48, 0],
      rSh: [10, 48, 0],
      lElb: 8,
      rElb: 8,
      lHip: [74, 6, 0],
      rHip: [58, 12, 0],
      lKnee: 84,
      rKnee: 74,
      allowBentLegs: true,
      legsTogether: false,
      lFootFlat: false,
      rFootFlat: false,
    });
  } else {
    segments.push({
      type: 'StaticPhaseSegment',
      id: `${prefix}_rear_sup`,
      role: 'exit',
      emphasis: 'exit',
      station: 1,
      pos: [round2(stations[1] + 0.16), 1.54, 0],
      pitch: 332,
      twist: 0,
      arch: 4,
      headTilt: 8,
      lSh: [-28, 10, 0],
      rSh: [-28, 10, 0],
      lElb: 0,
      rElb: 0,
      lHip: [8, 0, 0],
      rHip: [8, 0, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: true,
      handFlat: true,
      straightArms: [0.34, 0.94, 0],
      lFootFlat: false,
      rFootFlat: false,
      pins: makeAnchorHandPins('s1.beamTop', 0, { halfGap: 0.06 }),
    });
  }

  const arrows = [];
  if (turnDeg > 0) {
    arrows.push({
      id: `${prefix}_tw`,
      type: 'twistArrow',
      phase: 2,
      turns: turnsLabel(turnDeg),
      dir: 1,
      radius: 0.24,
      labelOffset: 'auto',
    });
  }

  return {
    rig: { type: 'BB', view: 'end', springboardX: sbX, stations, beamY: BEAM_Y, floorY: 0 },
    camera: { yaw: 5, pitch: 2, scale: 72 },
    segments,
    arrows,
  };
}

function compileCartwheelMountTrack(tag, prefix = 'cm') {
  const sbX = -1.35;
  const stations = [0.25, 1.58, 2.88];

  const segments = [
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_board`,
      role: 'entry',
      emphasis: 'entry',
      pos: [-1.45, 1.02, 0],
      pitch: 18,
      twist: 0,
      arch: 6,
      lSh: [132, 16, 0],
      rSh: [132, 16, 0],
      lElb: 6,
      rElb: 6,
      lHip: [28, 0, 0],
      rHip: [-32, 0, 0],
      lKnee: 24,
      rKnee: 0,
      allowBentLegs: true,
      lFootFlat: true,
      rFootFlat: false,
      anchor: { joint: 'lFoot', to: 'springboard' },
    },
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_cw_hs`,
      role: 'core',
      emphasis: 'core',
      station: 0,
      pos: [stations[0], 2.18, 0],
      pitch: 180,
      twist: 90,
      activeTwistDeg: 90,
      arch: 4,
      headTilt: 16,
      lSh: [176, 6, 0],
      rSh: [176, 6, 0],
      lElb: 0,
      rElb: 0,
      lHip: [0, 56, 0],
      rHip: [0, 56, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: false,
      handFlat: true,
      straightArms: 'up',
      lFootFlat: false,
      rFootFlat: false,
      pins: {
        lHand: { anchor: 's0.beamTop', offset: [-0.04, 0, -0.05], flat: true, surfaceNormal: [0, 1, 0] },
        rHand: { anchor: 's0.beamTop', offset: [0.04, 0, 0.05], flat: true, surfaceNormal: [0, 1, 0] },
      },
    },
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_lower`,
      role: 'setup',
      emphasis: 'setup',
      station: 1,
      pos: [stations[1], 1.82, 0],
      pitch: 242,
      twist: 180,
      activeTwistDeg: 90,
      arch: 6,
      headTilt: 14,
      lSh: [116, 8, 0],
      rSh: [116, 8, 0],
      lElb: 0,
      rElb: 0,
      lHip: [-6, 0, 0],
      rHip: [-6, 0, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: true,
      handFlat: true,
      straightArms: 'up',
      lFootFlat: false,
      rFootFlat: false,
      pins: makeAnchorHandPins('s1.beamTop', 180, { halfGap: 0.06 }),
    },
    {
      type: 'StaticPhaseSegment',
      id: `${prefix}_front_sup`,
      role: 'exit',
      emphasis: 'exit',
      station: 2,
      pos: [round2(stations[2] + 0.14), 1.56, 0],
      pitch: 344,
      twist: 180,
      arch: -4,
      headTilt: 10,
      lSh: [28, 8, 0],
      rSh: [28, 8, 0],
      lElb: 0,
      rElb: 0,
      lHip: [-4, 0, 0],
      rHip: [-4, 0, 0],
      lKnee: 0,
      rKnee: 0,
      legsTogether: true,
      handFlat: true,
      straightArms: [0.24, 0.97, 0],
      lFootFlat: false,
      rFootFlat: false,
      pins: makeAnchorHandPins('s2.beamTop', 180, { halfGap: 0.06 }),
    },
  ];

  return {
    rig: { type: 'BB', view: 'end', springboardX: sbX, stations, beamY: BEAM_Y, floorY: 0 },
    camera: { yaw: 5, pitch: 2, scale: 72 },
    segments,
    arrows: [],
  };
}

function compileRoMountTrack(tag, prefix = 'rm') {
  const variant = tag.variant ?? 'ro_hs_mount';
  if (variant === 'ro_hs_mount') return compileRoHsMountTrack(tag, prefix);
  if (variant === 'handspring_mount') return compileHandspringMountTrack(tag, prefix);
  if (variant === 'cartwheel_mount') return compileCartwheelMountTrack(tag, prefix);
  return null;
}

// ---------------------------------------------------------------------------
// Skill Dispatch & Multi-Row Assembly
// ---------------------------------------------------------------------------

function compileTrackForFamily(family, tag, prefix) {
  switch (family) {
    case 'bb_leap_v3': return compileLeapTrack(tag, prefix);
    case 'bb_turn_v3': return compileTurnTrack(tag, prefix);
    case 'bb_acro_v3': return compileAcroTrack(tag, prefix);
    case 'bb_ro_mount_v2': return compileRoMountTrack(tag, prefix);
    default: return null;
  }
}

function compileSkill(entry) {
  if (!entry || !entry.id) {
    return { ok: false, reason: 'Missing skill id' };
  }
  if (entry.unsupported) {
    return { ok: false, reason: entry.notes || 'Marked unsupported (manual authoring)' };
  }
  if (!SUPPORTED_FAMILIES.has(entry.family)) {
    return { ok: false, reason: `Unsupported family "${entry.family ?? 'none'}"` };
  }

  const baseSpec = {
    id: entry.id,
    engineVersion: 2,
    discipline: 'WAG',
    apparatus: 'BB',
    nameEn: entry.nameEn,
    originalRef: entry.originalRef,
    extends: entry.family,
  };

  if (Array.isArray(entry.rows) && entry.rows.length > 0) {
    const compiledRows = [];
    for (let rIdx = 0; rIdx < entry.rows.length; rIdx += 1) {
      const rowOverride = entry.rows[rIdx];
      const mergedTag = { ...entry, ...rowOverride };
      const track = compileTrackForFamily(entry.family, mergedTag, `r${rIdx}`);
      if (!track) {
        return {
          ok: false,
          reason: `Unsupported variant "${mergedTag.variant}" in family "${entry.family}" (row ${rIdx})`,
        };
      }
      compiledRows.push({
        id: rowOverride.id ?? `row_${rIdx}`,
        ...(rowOverride.label ? { label: rowOverride.label } : {}),
        rig: track.rig,
        camera: track.camera,
        segments: track.segments,
        arrows: track.arrows,
      });
    }
    return {
      ok: true,
      spec: {
        ...baseSpec,
        layout: { rowGapPx: 14, paddingPx: 10 },
        rows: compiledRows,
      },
    };
  }

  const track = compileTrackForFamily(entry.family, entry, 'p');
  if (!track) {
    return {
      ok: false,
      reason: `Unsupported variant "${entry.variant}" in family "${entry.family}"`,
    };
  }

  return {
    ok: true,
    spec: {
      ...baseSpec,
      rig: track.rig,
      camera: track.camera,
      segments: track.segments,
      arrows: track.arrows,
    },
  };
}

// ---------------------------------------------------------------------------
// Main Runner
// ---------------------------------------------------------------------------

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const entries = loadManifest(opts.manifest);
  const existing = collectExistingSkills(skillsRoot);
  const outDirName = path.basename(opts.out);

  const filtered = entries.filter((e) => {
    if (opts.skills && !opts.skills.has(e.id)) return false;
    if (opts.family && e.family !== opts.family) return false;
    return true;
  });

  const compiled = [];
  const skipped = [];
  const unsupported = [];

  if (!opts.dryRun) {
    fs.mkdirSync(opts.out, { recursive: true });
  }

  for (const entry of filtered) {
    const prev = existing.get(entry.id);
    if (prev && !opts.overwrite) {
      skipped.push({ id: entry.id, reason: `exists in skills/${prev.dir}` });
      continue;
    }

    const res = compileSkill(entry);
    if (!res.ok) {
      unsupported.push({ id: entry.id ?? 'unknown', reason: res.reason });
      continue;
    }

    const outPath = path.join(opts.out, `${entry.id}.json`);
    if (!opts.dryRun) {
      fs.writeFileSync(outPath, `${JSON.stringify(res.spec, null, 2)}\n`, 'utf8');
    }
    const rowCount = res.spec.rows ? res.spec.rows.length : 1;
    const segCount = res.spec.rows
      ? res.spec.rows.reduce((n, r) => n + r.segments.length, 0)
      : res.spec.segments.length;
    compiled.push({
      id: entry.id,
      family: entry.family,
      variant: entry.variant,
      rows: rowCount,
      segments: segCount,
      overwrote: Boolean(prev),
    });
  }

  const modeTag = opts.dryRun ? '[DRY-RUN] ' : '';
  console.log(`${modeTag}BB Skill Compiler — manifest=${path.relative(redesignRoot, opts.manifest)} -> skills/${outDirName}\n`);

  for (const c of compiled) {
    const rowTag = c.rows > 1 ? ` ${c.rows}rows` : '';
    const owTag = c.overwrote ? ' [overwrite]' : '';
    console.log(`  ${opts.dryRun ? 'WOULD COMPILE' : 'COMPILED     '}  ${c.id.padEnd(18)}  ${c.family.padEnd(15)}  ${String(c.variant).padEnd(16)}  ${c.segments}seg${rowTag}${owTag}`);
  }
  for (const s of skipped) {
    console.log(`  SKIPPED        ${s.id.padEnd(18)}  (${s.reason})`);
  }
  for (const u of unsupported) {
    console.log(`  UNSUPPORTED    ${u.id.padEnd(18)}  (${u.reason})`);
  }

  console.log(
    `\nSummary: ${compiled.length} ${opts.dryRun ? 'would compile' : 'compiled'}, ` +
    `${skipped.length} skipped, ${unsupported.length} unsupported ` +
    `(of ${filtered.length} selected / ${entries.length} in manifest).`,
  );
}

main();
