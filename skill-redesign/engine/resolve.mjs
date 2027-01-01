/**
 * Kohei Skill Graphics Redesign — Family Inheritance, Kinematics & Pose Spec Resolver (v2)
 * Pure ESM (works identically in Node CLI and browser gallery).
 *
 * Resolves:
 *   1. `extends` chain against `familiesMap` (`skill-redesign/families/*.json`)
 *   2. Kinematic trajectory `segments` via `engine/kinematics.mjs` (passing continuous physical state)
 *   3. Multi-variation `rows` (e.g. PH Circle + PH Flair stacked cleanly in one SVG)
 *   4. Declarative modifiers: `shape`, `twist`, `grip`, `phaseOverrides`, `arrowOverrides`, `extraArrows`, `removeArrows`
 *   5. Named poses from `library/poses.json` + per-phase `delta` / direct angle overrides
 */

import { evaluateSegments } from './kinematics.mjs';
import { basisMul, rotPitch, rotRoll, rotTwist } from './skeleton.mjs';
import { buildApparatus } from '../library/apparatus.mjs';

const DEFAULT_STYLE_FALLBACK = {
  inkColor: '#000000',
  opacity: { apparatusFill: 0.24, apparatusStroke: 0.44, apparatusGuide: 0.20 },
  strokes: { floorWidth: 2.0, barRadius: 3.8 },
  layout: { defaultScale: 90 },
};

function deepClone(obj) {
  return obj == null ? obj : JSON.parse(JSON.stringify(obj));
}

function mergeObjects(base, over) {
  if (over == null) return deepClone(base);
  if (base == null || typeof base !== 'object' || Array.isArray(base)) return deepClone(over);
  if (typeof over !== 'object' || Array.isArray(over)) return deepClone(over);
  const out = deepClone(base);
  for (const [k, v] of Object.entries(over)) {
    if (v === undefined) continue;
    if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) {
      out[k] = mergeObjects(out[k], v);
    } else {
      out[k] = deepClone(v);
    }
  }
  return out;
}

/** Built-in shape modifiers for declarative `shape: "straddle" | "tuck" | "pike" | "straight"` inheritance. */
const SHAPE_DELTAS = {
  straight: {
    lHip: [-10, 2, 0],
    rHip: [-10, 2, 0],
    lKnee: 0,
    rKnee: 0,
  },
  straddle: {
    lHip: [66, 58, 16],
    rHip: [66, 58, 16],
    lKnee: 0,
    rKnee: 0,
  },
  pike: {
    lHip: [110, 2, 0],
    rHip: [110, 2, 0],
    lKnee: 0,
    rKnee: 0,
    arch: -20,
  },
  tuck: {
    lHip: [124, 6, 0],
    rHip: [124, 6, 0],
    lKnee: 122,
    rKnee: 122,
    arch: -32,
  },
};

/** Built-in grip modifiers for bar re-catch phases. */
const GRIP_DELTAS = {
  'el-grip': {
    twist: 180,
    lSh: [174, 10, 35],
    rSh: [174, 10, 35],
  },
  'double-el-grip': {
    twist: 180,
    arch: 12,
    lSh: [174, 14, 42],
    rSh: [174, 14, 42],
  },
  'mixed-el-grip': {
    twist: 145,
    lSh: [174, 10, 35],
    rSh: [174, 8, 0],
  },
};

const ANGLE_KEYS = [
  'pitch', 'roll', 'twist', 'hipTwist', 'shoulderTwist',
  'arch', 'lateralFlex', 'headTilt', 'headYaw',
  'lSh', 'rSh', 'lElb', 'rElb', 'lWrist', 'rWrist',
  'lHip', 'rHip', 'lKnee', 'rKnee', 'lFootFlat', 'rFootFlat', 'lFootAngle', 'rFootAngle',
];

function addAngleDelta(baseVal, deltaVal) {
  if (Array.isArray(deltaVal)) {
    const b = Array.isArray(baseVal) ? baseVal : [baseVal ?? 0, 0, 0];
    return [
      (b[0] ?? 0) + (deltaVal[0] ?? 0),
      (b[1] ?? 0) + (deltaVal[1] ?? 0),
      (b[2] ?? 0) + (deltaVal[2] ?? 0),
    ];
  }
  if (typeof deltaVal === 'number') {
    return (typeof baseVal === 'number' ? baseVal : 0) + deltaVal;
  }
  return deltaVal;
}

/** Expand a single phase's named `pose` (from library/poses.json) + `delta` + direct overrides. */
function expandPhasePose(phase, posesLibrary) {
  let out = {};
  if (phase.pose) {
    const preset = posesLibrary[phase.pose];
    if (!preset) {
      throw new Error(`Unknown base pose "${phase.pose}" in library/poses.json`);
    }
    out = deepClone(preset);
  }

  if (phase.delta) {
    for (const [k, dv] of Object.entries(phase.delta)) {
      out[k] = addAngleDelta(out[k], dv);
    }
  }

  for (const [k, v] of Object.entries(phase)) {
    if (k === 'pose' || k === 'delta') continue;
    out[k] = deepClone(v);
  }

  // Declarative semantic facing helper (`facing: "supine" | "prone" | "inverted"`):
  // Automatically corrects twist/pitch sign so supine/prone holds NEVER invert chest polarity!
  if (out.facing) {
    const req = String(out.facing).toLowerCase();
    const pitch = out.pitch ?? 0;
    const roll = out.roll ?? 0;
    const twist = out.twist ?? 0;
    const frame = basisMul(basisMul(rotPitch(pitch), rotRoll(roll)), rotTwist(twist));
    if (req === 'supine') {
      if (frame.x[1] < 0.55) {
        if (Math.abs(frame.x[1]) > 0.45) {
          // Horizontal but prone: flipping twist by 180° keeps head direction identical while turning chest UP!
          out.twist = twist + 180;
        } else {
          out.pitch = -90;
          out.twist = 0;
        }
      }
    } else if (req === 'prone') {
      if (frame.x[1] > -0.55) {
        if (Math.abs(frame.x[1]) > 0.45) {
          out.twist = twist + 180;
        } else {
          out.pitch = 90;
          out.twist = 0;
        }
      }
    } else if (req === 'inverted') {
      if (frame.y[1] > -0.55) {
        out.pitch = 180;
      }
    }
  }

  return out;
}

/** Resolve one track (either the root skill or one variation row inside `rows`). */
function resolveTrack(track, { baseTrack = {}, poses = {}, styleConfig = null, discipline = 'MAG', appCode = 'FX', baseCamera = {}, baseRig = {} } = {}) {
  const rig = mergeObjects({ type: appCode, ...baseRig }, track.rig ?? (typeof track.apparatus === 'object' ? track.apparatus : null));
  const camera = mergeObjects(baseCamera, track.camera);
  const effectiveStyle = styleConfig ?? DEFAULT_STYLE_FALLBACK;

  // Determine phases: if `segments` is specified (and explicit `phases` not given), evaluate kinematic engine!
  let phases;
  let segmentArrows = [];
  const segments = track.segments ?? baseTrack.segments ?? null;
  if (Array.isArray(segments) && segments.length > 0 && !track.phases) {
    const app = buildApparatus(rig, { yaw: camera.yaw ?? 0, pitch: camera.pitch ?? 0, scale: camera.scale ?? 90 }, effectiveStyle);
    const kin = evaluateSegments(segments, {
      anchors: app.anchors,
      discipline,
      styleConfig: effectiveStyle,
      poses,
    });
    phases = kin.phases;
    segmentArrows = kin.arrows ?? [];
  } else {
    phases = deepClone(track.phases ?? baseTrack.phases ?? []);
  }

  // Apply declarative `shape` modifier to phases matching `role: "flight" | "salto"` (or `shapeTarget: true`)
  if (track.shape) {
    const shapeName = typeof track.shape === 'string' ? track.shape : track.shape.type;
    const targetRoles = typeof track.shape === 'object' && track.shape.roles
      ? track.shape.roles
      : ['flight', 'salto'];
    const shapePatch = SHAPE_DELTAS[shapeName];
    if (shapePatch) {
      phases = phases.map((ph) => {
        if (ph.shapeTarget || targetRoles.includes(ph.role)) {
          return mergeObjects(ph, shapePatch);
        }
        return ph;
      });
    }
  }

  // Apply declarative `grip` modifier to phases tagged `role: "recatch"` (skip when kinematic already set grip)
  if (track.grip && GRIP_DELTAS[track.grip] && !segments) {
    const gripPatch = GRIP_DELTAS[track.grip];
    phases = phases.map((ph) => (ph.role === 'recatch' ? mergeObjects(ph, gripPatch) : ph));
  }

  // Apply `phaseOverrides` keyed by index ("0", "1", ...) or phase `id` / `role`
  if (track.phaseOverrides) {
    for (const [key, patch] of Object.entries(track.phaseOverrides)) {
      const idx = /^\d+$/.test(key)
        ? Number(key)
        : phases.findIndex((p) => p.id === key || p.role === key);
      if (idx >= 0 && idx < phases.length) {
        if (patch === null) {
          phases[idx] = null;
        } else {
          const current = deepClone(phases[idx]);
          if (patch.pose && patch.pose !== current.pose) {
            for (const ak of ANGLE_KEYS) delete current[ak];
            delete current.delta;
          }
          phases[idx] = mergeObjects(current, patch);
        }
      }
    }
    phases = phases.filter(Boolean);
  }

  // Optional `insertPhases`: [{ after: "flight" | index, phase: { ... } }]
  if (Array.isArray(track.insertPhases)) {
    for (const ins of track.insertPhases) {
      const idx = typeof ins.after === 'number'
        ? ins.after
        : phases.findIndex((p) => p.id === ins.after || p.role === ins.after);
      if (idx >= 0) {
        phases.splice(idx + 1, 0, deepClone(ins.phase));
      } else {
        phases.push(deepClone(ins.phase));
      }
    }
  }

  // Arrows: inherit from base unless track explicitly defines `arrows`; merge segment-emitted arrows when not overridden
  const explicitArrows = track.arrows ?? baseTrack.arrows ?? null;
  let arrows = deepClone(explicitArrows ?? []);
  if (segmentArrows.length > 0 && !(Array.isArray(explicitArrows) && explicitArrows.length > 0)) {
    arrows = deepClone(segmentArrows);
  }

  if (Array.isArray(track.removeArrows)) {
    const rem = new Set(track.removeArrows);
    arrows = arrows.filter((a, i) => !rem.has(a.id) && !rem.has(a.type) && !rem.has(i));
  }
  if (track.arrowOverrides) {
    for (const [key, patch] of Object.entries(track.arrowOverrides)) {
      const idx = /^\d+$/.test(key)
        ? Number(key)
        : arrows.findIndex((a) => a.id === key || a.type === key);
      if (idx >= 0 && idx < arrows.length) {
        arrows[idx] = mergeObjects(arrows[idx], patch);
      }
    }
  }
  if (Array.isArray(track.extraArrows)) {
    arrows.push(...deepClone(track.extraArrows));
  }

  // Apply declarative `twist` modifier (injects/updates twistArrow + optional phase twist delta)
  if (track.twist) {
    const tw = typeof track.twist === 'number'
      ? { degrees: track.twist }
      : track.twist;
    const label = tw.label ?? turnsLabelFromDegrees(tw.degrees ?? 180);
    const targetIdx = typeof tw.phase === 'number'
      ? tw.phase
      : (tw.phaseId ? phases.findIndex((p) => p.id === tw.phaseId || p.role === tw.phaseId) : Math.min(1, phases.length - 1));

    if (targetIdx >= 0 && targetIdx < phases.length && tw.applyTwistDelta) {
      phases[targetIdx].twist = (phases[targetIdx].twist ?? 0) + tw.applyTwistDelta;
    }

    const existingTwist = arrows.find((a) => a.type === 'twistArrow' && (a.id === tw.arrowId || a.phase === targetIdx));
    if (existingTwist) {
      existingTwist.turns = label;
      if (tw.labelOffset !== undefined) existingTwist.labelOffset = tw.labelOffset;
      if (tw.radius) existingTwist.radius = tw.radius;
      if (tw.dir) existingTwist.dir = tw.dir;
    } else if (targetIdx >= 0) {
      arrows.push({
        id: tw.arrowId ?? 'twist',
        type: 'twistArrow',
        phase: targetIdx,
        turns: label,
        dir: tw.dir ?? 1,
        radius: tw.radius ?? 0.25,
        labelOffset: tw.labelOffset ?? 'auto',
        ...(tw.offset ? { offset: tw.offset } : {}),
        ...(tw.t != null ? { t: tw.t } : {}),
        ...(tw.aspect != null ? { aspect: tw.aspect } : {}),
      });
    }
  }

  return {
    id: track.id ?? baseTrack.id ?? 'main',
    label: track.label ?? baseTrack.label ?? null,
    discipline,
    apparatus: appCode,
    rig,
    camera,
    phases: phases.map((ph) => expandPhasePose(ph, poses)),
    arrows,
  };
}

/**
 * Resolve a skill JSON spec (with optional `extends` family chain, v2 kinematic `segments`,
 * multi-variation `rows`, and declarative modifiers) into a fully expanded renderable spec.
 */
export function resolveSkillSpec(rawSkill, { families = {}, poses = {}, styleConfig = null } = {}, depth = 0) {
  if (depth > 8) throw new Error(`Circular extends detected for "${rawSkill.id}"`);

  let base = {};
  if (rawSkill.extends) {
    const fam = families[rawSkill.extends];
    if (!fam) {
      throw new Error(`Skill "${rawSkill.id}" extends unknown family "${rawSkill.extends}"`);
    }
    base = fam.extends ? resolveRawInheritance(fam, families, depth + 1) : deepClone(fam);
  }

  const baseRig = base.rig ?? (typeof base.apparatus === 'object' ? base.apparatus : { type: base.apparatus });
  const childRig = rawSkill.rig ?? (typeof rawSkill.apparatus === 'object' ? rawSkill.apparatus : null);
  const appCode = typeof rawSkill.apparatus === 'string'
    ? rawSkill.apparatus
    : (typeof base.apparatus === 'string' ? base.apparatus : (childRig?.type ?? baseRig?.type ?? 'FX'));
  const discipline = rawSkill.discipline ?? base.discipline ?? 'MAG';

  const merged = {
    ...deepClone(base),
    ...deepClone(rawSkill),
    discipline,
    apparatus: appCode,
    rig: mergeObjects({ type: appCode, ...baseRig }, childRig),
    camera: mergeObjects(base.camera, rawSkill.camera),
    layout: mergeObjects(base.layout, rawSkill.layout),
    engineVersion: rawSkill.engineVersion ?? base.engineVersion ?? (rawSkill.segments || base.segments || rawSkill.rows || base.rows ? 2 : 1),
  };

  // Multi-variation / Multi-row spec (e.g. PH Circle row + PH Flair row in one SVG)
  const rawRows = rawSkill.rows ?? base.rows ?? null;
  if (Array.isArray(rawRows) && rawRows.length > 0) {
    const resolvedRows = rawRows.map((rowSpec, rIdx) => {
      const baseRow = Array.isArray(base.rows) ? (base.rows[rIdx] ?? {}) : {};
      const resolvedRow = resolveTrack(rowSpec, {
        baseTrack: baseRow,
        poses,
        styleConfig,
        discipline,
        appCode,
        baseCamera: merged.camera,
        baseRig: merged.rig,
      });
      return resolvedRow;
    });
    merged.rows = resolvedRows;
    merged.phases = resolvedRows.flatMap((r, ri) => r.phases.map((p) => ({ ...p, rowIndex: ri, rowId: r.id })));
    merged.arrows = resolvedRows.flatMap((r) => r.arrows);
    return merged;
  }

  // Single-track skill
  const single = resolveTrack(rawSkill, {
    baseTrack: base,
    poses,
    styleConfig,
    discipline,
    appCode,
    baseCamera: merged.camera,
    baseRig: merged.rig,
  });

  merged.rig = single.rig;
  merged.camera = single.camera;
  merged.phases = single.phases;
  merged.arrows = single.arrows;
  return merged;
}

function resolveRawInheritance(spec, families, depth) {
  if (!spec.extends) return deepClone(spec);
  if (depth > 8) throw new Error(`Circular family extends detected for "${spec.id}"`);
  const parent = families[spec.extends];
  if (!parent) throw new Error(`Unknown parent family "${spec.extends}"`);
  const resolvedParent = resolveRawInheritance(parent, families, depth + 1);
  return mergeObjects(resolvedParent, spec);
}

export function turnsLabelFromDegrees(deg) {
  const map = { 180: '½', 360: '1/1', 540: '3/2', 720: '2/1', 900: '5/2', 1080: '3/1' };
  return map[Math.abs(deg)] ?? `${deg}°`;
}
