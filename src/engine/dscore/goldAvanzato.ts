import type { Category, CompetitionEvent, Discipline, GoldAvanzatoLevel, GoldLevelId, Routine, RoutineSlot, Skill, SkillOverrideStatus } from '../../types';
import {
  round3,
  type DScoreWarningCode,
  type FgiDeduction,
} from './constants';
import { getSkillMap, type DScoreBreakdownLine, type DScoreContext, type DScoreResult } from './index';

interface ResolvedGoldAvzSlot {
  slot: RoutineSlot;
  index: number;
  skill?: Skill;
  effectiveDV: number | null;
  row?: number;
  overrideStatus: SkillOverrideStatus;
  excludedReason?: string;
  counted: boolean;
}

function resolveLevel(routine: Routine, resolved: readonly ResolvedGoldAvzSlot[]): GoldAvanzatoLevel {
  if (routine.goldLevel?.startsWith('AVANZATO_')) {
    return routine.goldLevel.slice('AVANZATO_'.length) as GoldAvanzatoLevel;
  }
  for (const item of resolved) {
    const tg = item.skill?.goldAvanzatoMeta?.tierGroup;
    if (tg === 'L1' || tg === 'L2' || tg === 'L3') return tg;
    if (tg === 'L4_L5') return 'L4';
    if (tg === 'L3_L5') return 'L3';
  }
  return 'L1';
}

function resolveSlots(
  routine: Routine,
  skillsById: ReadonlyMap<string, Skill>,
  context: DScoreContext,
  warnings: Set<DScoreWarningCode>,
): ResolvedGoldAvzSlot[] {
  const overrideMap = new Map((context.overrides ?? []).map((o) => [o.slotId, o]));
  const sortedSlots = [...routine.slots].sort((a, b) => a.order - b.order);

  return sortedSlots.map((slot, index) => {
    const skill = skillsById.get(slot.skillId);
    const override = overrideMap.get(slot.slotId);
    const overrideStatus: SkillOverrideStatus = override?.status ?? 'CREDITED';
    const row = skill?.goldAvanzatoMeta?.row;

    if (!skill) {
      warnings.add('MISSING_SKILL_REF');
      return {
        slot, index, skill: undefined, effectiveDV: null, row, overrideStatus,
        excludedReason: 'MISSING_SKILL_REF', counted: false,
      };
    }

    if (overrideStatus === 'NOT_RECOGNIZED' || overrideStatus === 'NOT_EXECUTED') {
      return {
        slot, index, skill, effectiveDV: null, row, overrideStatus,
        excludedReason: overrideStatus, counted: false,
      };
    }

    const effectiveDV = skill.difficultyValue ?? null;
    if (effectiveDV === null) warnings.add('CUSTOM_MISSING_DV');

    return {
      slot, index, skill, effectiveDV, row, overrideStatus, counted: false,
    };
  });
}

function toBreakdown(resolved: readonly ResolvedGoldAvzSlot[], bonusBySlot?: readonly number[]): DScoreBreakdownLine[] {
  return resolved.map((item, i) => ({
    slotId: item.slot.slotId,
    skillId: item.slot.skillId,
    counted: item.counted,
    difficultyValue: item.effectiveDV,
    connectionValue: bonusBySlot ? bonusBySlot[i] : 0,
    autoConnectionBonus: bonusBySlot ? bonusBySlot[i] : 0,
    effectiveConnectionBonus: bonusBySlot ? bonusBySlot[i] : 0,
    excludedReason: item.excludedReason,
  }));
}

function calculateGoldAvanzatoVault(
  routine: Routine,
  resolved: ResolvedGoldAvzSlot[],
  level: GoldAvanzatoLevel,
  context: DScoreContext,
  warnings: Set<DScoreWarningCode>,
): DScoreResult {
  if (routine.slots.length === 0) {
    return {
      status: 'OK',
      total: null,
      components: {
        difficultyValueTotal: 0,
        countedCount: 0,
        maxCounted: 2,
        elementGroupTotal: 0,
        elementGroups: [],
        dismountBonus: 0,
        connectionTotal: 0,
        seriesBonusTotal: 0,
      },
      manualConnectionTotal: 0,
      breakdown: [],
      warnings: [],
      fgiMeta: {
        program: 'GOLD_AVANZATO',
        countedCells: 0,
        maxCells: 2,
        vault1D: null,
        vault2D: null,
        vtBonusAwarded: false,
      },
      fgiDeductions: [],
    };
  }

  for (const item of resolved) {
    if (item.excludedReason || item.effectiveDV === null) continue;
    if (level === 'L4' && item.skill?.goldAvanzatoMeta?.isGrey) {
      item.excludedReason = 'GOLD_AVZ_GREY_NOT_ALLOWED';
      item.effectiveDV = 0;
      warnings.add('GOLD_AVZ_GREY_NOT_ALLOWED');
    }
  }

  const picked: ResolvedGoldAvzSlot[] = [];
  for (const item of resolved) {
    if (item.excludedReason || item.effectiveDV === null) continue;
    if (picked.length >= 2) {
      item.excludedReason = 'GOLD_AVZ_COMPOSITION_CAP';
      continue;
    }
    if (level === 'L1') {
      if (picked.some((p) => p.row !== undefined && p.row === item.row)) {
        item.excludedReason = 'GOLD_AVZ_VT_SAME_ROW';
        warnings.add('GOLD_AVZ_VT_SAME_ROW');
        continue;
      }
    } else if (level === 'L2' || level === 'L3') {
      if (picked.some((p) => p.row !== undefined && p.row === item.row)) {
        item.excludedReason = 'GOLD_AVZ_VT_SAME_ROW';
        warnings.add('GOLD_AVZ_VT_SAME_ROW');
        continue;
      }
    }
    item.counted = true;
    picked.push(item);
  }

  const vault1D = picked[0]?.effectiveDV ?? null;
  const vault2D = picked[1]?.effectiveDV ?? null;
  if (picked.length === 1) warnings.add('GOLD_AVZ_VT_NEEDS_TWO');

  const vtBonusAwarded =
    (level === 'L4' || level === 'L5') &&
    !context.hasFall &&
    picked.length === 2 &&
    picked[0].row !== undefined &&
    picked[1].row !== undefined &&
    picked[0].row !== picked[1].row &&
    Boolean(picked[0].skill?.goldAvanzatoMeta?.hasBonusB) &&
    Boolean(picked[1].skill?.goldAvanzatoMeta?.hasBonusB);

  const bonusTotal = vtBonusAwarded ? 0.5 : 0;
  const baseAvg =
    vault1D !== null && vault2D !== null
      ? round3((vault1D + vault2D) / 2)
      : vault1D !== null
        ? vault1D
        : 0;
  const total = picked.length > 0 ? round3(baseAvg + bonusTotal) : 0;

  return {
    status: 'OK',
    total,
    components: {
      difficultyValueTotal: baseAvg,
      countedCount: picked.length,
      maxCounted: 2,
      elementGroupTotal: 0,
      elementGroups: [],
      dismountBonus: 0,
      connectionTotal: 0,
      seriesBonusTotal: 0,
    },
    manualConnectionTotal: 0,
    breakdown: toBreakdown(resolved),
    warnings: [...warnings],
    fgiMeta: {
      program: 'GOLD_AVANZATO',
      bonusTotal,
      countedCells: picked.length,
      maxCells: 2,
      vault1D,
      vault2D,
      vtBonusAwarded,
    },
    fgiDeductions: [],
  };
}

function resolveKippeType(item: ResolvedGoldAvzSlot): 'SI' | 'SS' | 'BREVE' | 'OTHER' | null {
  const meta = item.skill?.goldAvanzatoMeta;
  if (!meta) return null;
  if (!meta.isKippeSI && !meta.isKippeSS && !meta.isKippeBreve) return null;
  const alt = item.slot.selectedAlternativeIndex !== undefined
    ? meta.alternatives[item.slot.selectedAlternativeIndex]
    : undefined;
  const text = alt ?? item.skill?.nameIt ?? '';
  if (/kippe\s+breve/i.test(text)) return 'BREVE';
  if (/kippe\s+si\b|staggio\s+basso/i.test(text)) return 'SI';
  if (/kippe\s+ss\b|staggio\s+alto/i.test(text)) return 'SS';
  return alt === undefined ? 'OTHER' : null;
}

export function calculateGoldAvanzatoDScore(
  routine: Routine,
  skills: readonly Skill[],
  context: DScoreContext,
): DScoreResult {
  const byId = getSkillMap(skills);
  const warnings = new Set<DScoreWarningCode>();
  const resolved = resolveSlots(routine, byId, context, warnings);
  const level = resolveLevel(routine, resolved);

  if (routine.isVault || routine.apparatus === 'VT') {
    return calculateGoldAvanzatoVault(routine, resolved, level, context, warnings);
  }

  const maxCells = routine.apparatus === 'FX' ? 9 : 10;

  if (routine.slots.length === 0) {
    return {
      status: 'OK',
      total: null,
      components: {
        difficultyValueTotal: 0,
        countedCount: 0,
        maxCounted: maxCells,
        elementGroupTotal: 0,
        elementGroups: [1, 2, 3, 4].map((group) => ({ group, satisfied: false, awarded: 0 })),
        dismountBonus: 0,
        connectionTotal: 0,
        seriesBonusTotal: 0,
      },
      manualConnectionTotal: 0,
      breakdown: [],
      warnings: [],
      fgiMeta: {
        program: 'GOLD_AVANZATO',
        ecTotal: 0,
        ecMax: 2,
        ecRows: [1, 2, 3, 4].map((row) => ({ row, satisfied: false })),
        bonusTotal: 0,
        countedCells: 0,
        maxCells,
      },
      fgiDeductions: [],
    };
  }

  // 1. Grey cells & Col J downgrade (UB, BB, FX only — SB has no grey restrictions)
  let firstL4GreyAwarded = false;
  if (routine.apparatus !== 'SB') {
    for (const item of resolved) {
      if (item.excludedReason || item.effectiveDV === null) continue;
      const meta = item.skill?.goldAvanzatoMeta;
      if (!meta?.isGrey) continue;

      if (level === 'L1' || level === 'L3') {
        item.excludedReason = 'GOLD_AVZ_GREY_NOT_ALLOWED';
        item.effectiveDV = 0;
        warnings.add('GOLD_AVZ_GREY_NOT_ALLOWED');
      } else if (level === 'L4') {
        const colJDown = meta.column === 'J' && (Boolean(item.slot.colJFaultOrFall) || Boolean(context.hasFall));
        if (!firstL4GreyAwarded && !colJDown) {
          firstL4GreyAwarded = true;
        } else {
          item.effectiveDV = Math.min(item.effectiveDV, 1.0);
        }
      } else if (level === 'L5') {
        if (meta.column === 'J' && (Boolean(item.slot.colJFaultOrFall) || Boolean(context.hasFall))) {
          item.effectiveDV = Math.min(item.effectiveDV, 1.0);
        }
      }
    }
  }

  // 2. UB Kippe & Giro di pianta limits; SB Nota A & Row 10 checks
  if (routine.apparatus === 'UB') {
    const usedKippe = new Set<'SI' | 'SS' | 'BREVE'>();
    let totalKippe = 0;
    let giroCount = 0;
    for (const item of resolved) {
      if (item.excludedReason || item.effectiveDV === null) continue;
      const kippe = resolveKippeType(item);
      if (kippe) {
        if (kippe !== 'OTHER' && usedKippe.has(kippe)) {
          item.excludedReason = 'GOLD_AVZ_KIPPE_LIMIT';
          warnings.add('GOLD_AVZ_KIPPE_LIMIT');
          continue;
        }
        if (totalKippe >= 3) {
          item.excludedReason = 'GOLD_AVZ_KIPPE_LIMIT';
          warnings.add('GOLD_AVZ_KIPPE_LIMIT');
          continue;
        }
        if (kippe !== 'OTHER') usedKippe.add(kippe);
        totalKippe += 1;
      }
      if (item.skill?.goldAvanzatoMeta?.isGiroDiPianta) {
        if (giroCount >= 1) {
          item.excludedReason = 'GOLD_AVZ_GIRO_PIANTA_LIMIT';
          warnings.add('GOLD_AVZ_GIRO_PIANTA_LIMIT');
          continue;
        }
        giroCount += 1;
      }
    }
  } else if (routine.apparatus === 'SB') {
    const valid = resolved.filter((item) => !item.excludedReason && item.effectiveDV !== null);
    let notaACount = 0;
    for (let i = 0; i < valid.length; i += 1) {
      const item = valid[i];
      if (item.skill?.goldAvanzatoMeta?.isNotaA) {
        notaACount += 1;
        if (notaACount > 1 || i !== 0) {
          warnings.add('GOLD_AVZ_NOTA_A_ORDER');
          if (notaACount > 1) item.excludedReason = 'GOLD_AVZ_NOTA_A_ORDER';
        }
      }
      if (item.skill?.goldAvanzatoMeta?.isFinalRow && i !== valid.length - 1) {
        warnings.add('GOLD_AVZ_FINAL_ROW_ORDER');
      }
    }
  }

  // 3. Deduplicate by row (keep highest effectiveDV)
  const byRow = new Map<number, ResolvedGoldAvzSlot[]>();
  for (const item of resolved) {
    if (item.excludedReason || item.effectiveDV === null) continue;
    if (item.row !== undefined) {
      const list = byRow.get(item.row) ?? [];
      list.push(item);
      byRow.set(item.row, list);
    }
  }
  for (const group of byRow.values()) {
    if (group.length <= 1) continue;
    const sorted = [...group].sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);
    warnings.add('GOLD_AVZ_DUPLICATE_ROW');
    for (const dup of sorted.slice(1)) {
      dup.excludedReason = 'GOLD_AVZ_DUPLICATE_ROW';
    }
  }

  // 4. Cap total counted cells (10 UB/SB/BB, 9 FX)
  const eligible = resolved
    .filter((item) => !item.excludedReason && item.effectiveDV !== null)
    .sort((a, b) => (b.effectiveDV ?? 0) - (a.effectiveDV ?? 0) || a.index - b.index);

  let countedCount = 0;
  for (const item of eligible) {
    if (countedCount < maxCells) {
      item.counted = true;
      countedCount += 1;
    } else {
      item.excludedReason = 'GOLD_AVZ_COMPOSITION_CAP';
      warnings.add('GOLD_AVZ_COMPOSITION_CAP');
    }
  }

  const countedLines = resolved.filter((item) => item.counted && item.effectiveDV !== null);
  const ed = round3(countedLines.reduce((sum, item) => sum + (item.effectiveDV ?? 0), 0));

  // 5. EC: Rows 1-4 worth 0.50 each (max 2.00)
  const countedRows = new Set(countedLines.map((i) => i.row).filter((r): r is number => r !== undefined));
  const ecRows = [1, 2, 3, 4].map((row) => ({ row, satisfied: countedRows.has(row) }));
  const ecTotal = round3(ecRows.filter((r) => r.satisfied).length * 0.5);

  // 6. Bonuses: SB direct [B] links (+0.10 each) and L5 CoP EC/CV (+0.20 each, max 0.80 EC)
  const bonusBySlot = resolved.map(() => 0);
  let sbLinkBonus = 0;
  if (routine.apparatus === 'SB' && !context.hasFall) {
    for (let i = 0; i < resolved.length - 1; i += 1) {
      const a = resolved[i];
      const b = resolved[i + 1];
      if (
        a.counted &&
        b.counted &&
        a.slot.connectedToNext &&
        a.skill?.goldAvanzatoMeta?.hasBonusB &&
        b.skill?.goldAvanzatoMeta?.hasBonusB &&
        a.row !== undefined &&
        b.row !== undefined &&
        a.row !== b.row
      ) {
        bonusBySlot[i] = 0.1;
        sbLinkBonus = round3(sbLinkBonus + 0.1);
      }
    }
  }

  let l5CrBonus = 0;
  let l5CvBonus = 0;
  if (level === 'L5' && routine.apparatus !== 'SB' && !context.hasFall) {
    const crCount = Math.min(4, Math.max(0, Math.floor(routine.goldL5Bonus?.copCrCount ?? 0)));
    const cvCount = Math.max(0, Math.floor(routine.goldL5Bonus?.copCvCount ?? 0));
    l5CrBonus = round3(crCount * 0.2);
    l5CvBonus = round3(cvCount * 0.2);
  }

  const bonusTotal = round3(sbLinkBonus + l5CrBonus + l5CvBonus);
  const total = round3(ed + ecTotal + bonusTotal);

  // 7. Neutral deductions: missing dismount (UB Row 5, BB Row 9) & short exercise (exempt on L1 UB/SB)
  const fgiDeductions: FgiDeduction[] = [];
  const executedCount = resolved.filter(
    (item) => item.skill && item.overrideStatus !== 'NOT_RECOGNIZED' && item.overrideStatus !== 'NOT_EXECUTED',
  ).length;

  if (executedCount > 0) {
    if (routine.apparatus === 'UB' && !countedRows.has(5)) {
      fgiDeductions.push({ code: 'GOLD_AVZ_MISSING_DISMOUNT', penalty: 0.5 });
    } else if (routine.apparatus === 'BB' && !countedRows.has(9)) {
      fgiDeductions.push({ code: 'GOLD_AVZ_MISSING_DISMOUNT', penalty: 0.5 });
    }

    const exemptShort = level === 'L1' && (routine.apparatus === 'UB' || routine.apparatus === 'SB');
    if (!exemptShort) {
      if (executedCount === 6) fgiDeductions.push({ code: 'GOLD_AVZ_SHORT_6_EL', penalty: 2.0 });
      else if (executedCount === 5) fgiDeductions.push({ code: 'GOLD_AVZ_SHORT_5_EL', penalty: 4.0 });
      else if (executedCount >= 3 && executedCount <= 4) fgiDeductions.push({ code: 'GOLD_AVZ_SHORT_3_4_EL', penalty: 6.0 });
      else if (executedCount >= 1 && executedCount <= 2) fgiDeductions.push({ code: 'GOLD_AVZ_SHORT_1_2_EL', penalty: 8.0 });
    }
  }

  return {
    status: 'OK',
    total,
    components: {
      difficultyValueTotal: ed,
      countedCount: countedLines.length,
      maxCounted: maxCells,
      elementGroupTotal: ecTotal,
      elementGroups: ecRows.map((r) => ({ group: r.row, satisfied: r.satisfied, awarded: r.satisfied ? 0.5 : 0 })),
      dismountBonus: 0,
      connectionTotal: bonusTotal,
      seriesBonusTotal: 0,
    },
    manualConnectionTotal: 0,
    breakdown: toBreakdown(resolved, bonusBySlot),
    warnings: [...warnings],
    fgiMeta: {
      program: 'GOLD_AVANZATO',
      ecTotal,
      ecMax: 2.0,
      ecRows,
      bonusTotal,
      countedCells: countedLines.length,
      maxCells,
      sbLinkBonus,
      l5CrBonus,
      l5CvBonus,
    },
    fgiDeductions,
  };
}

/**
 * PT-FGI Gold Avanzato 2026 L1 Individual All-Around rule:
 * When competing individually in L1 and both UB and SB have scores, drop the lower of the two.
 */
export function computeCompetitionAllAround(
  events: readonly Pick<CompetitionEvent, 'apparatus' | 'finalScore'>[],
  opts: {
    discipline: Discipline;
    category: Category;
    goldLevel?: GoldLevelId;
    competitionContext: 'INDIVIDUAL' | 'TEAM';
  },
): { allAroundTotal: number; droppedApparatus?: 'UB' | 'SB' } {
  let droppedApparatus: 'UB' | 'SB' | undefined;
  if (
    opts.discipline === 'WAG' &&
    opts.category === 'ALLIEVE' &&
    opts.goldLevel === 'AVANZATO_L1' &&
    opts.competitionContext === 'INDIVIDUAL'
  ) {
    const ub = events.find((e) => e.apparatus === 'UB' && e.finalScore !== undefined);
    const sb = events.find((e) => e.apparatus === 'SB' && e.finalScore !== undefined);
    if (ub && sb && ub.finalScore !== undefined && sb.finalScore !== undefined) {
      droppedApparatus = ub.finalScore <= sb.finalScore ? 'UB' : 'SB';
    }
  }
  const allAroundTotal = round3(
    events.reduce((sum, event) => sum + (event.apparatus === droppedApparatus ? 0 : (event.finalScore ?? 0)), 0),
  );
  return { allAroundTotal, droppedApparatus };
}
