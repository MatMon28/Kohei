import type {
  Apparatus,
  GoldAvanzatoLevel,
  GoldAvanzatoTierGroup,
  Skill,
} from '../types';
import { GOLD_AVANZATO_L12_AND_VT_CELLS, type GoldAvanzatoRawCell } from './goldAvanzatoDataL12';
import { GOLD_AVANZATO_L35_CELLS } from './goldAvanzatoDataL35';

function buildGoldAvanzatoCell(raw: GoldAvanzatoRawCell): Skill {
  const {
    tierGroup, apparatus, row, rowLabel, column, subId, value, text,
    expandedIt, isGrey, hasBonusB, isNotaA, isGiroDiPianta, alternatives, copRequirements,
  } = raw;

  const isEcRow = apparatus !== 'VT' && row <= 4;
  const isDismountRow = (apparatus === 'UB' && row === 5) || (apparatus === 'BB' && row === 9);
  const isFinalRow = apparatus === 'SB' && row === 10;
  const isKippeCell = apparatus === 'UB' && column === 'D' && /kippe/i.test(text);
  const hasLanding =
    apparatus === 'VT' ||
    isDismountRow ||
    (apparatus === 'FX' && row >= 2 && row <= 5);

  const idSuffix = subId ? `${column}${subId}` : column;

  return {
    id: `gold-avanzato:2026:${tierGroup}:${apparatus}:R${row}:${idSuffix}`,
    source: 'FGI_GOLD_AVANZATO_2026',
    discipline: 'WAG',
    apparatus,
    codeNumber: `${tierGroup === 'L1_L2' ? 'L1–2' : tierGroup === 'L3_L5' ? 'L3–5' : tierGroup === 'L4_L5' ? 'L4–5' : tierGroup} R${row}${column}`,
    nameEn: text,
    nameIt: text,
    difficultyValue: value,
    isDismount: isDismountRow,
    hasLanding,
    shorthandSvgPath: null,
    goldAvanzatoMeta: {
      tierGroup,
      apparatus,
      row,
      rowLabel,
      column,
      ...(isGrey ? { isGrey: true } : {}),
      ...(hasBonusB ? { hasBonusB: true } : {}),
      ...(isNotaA ? { isNotaA: true } : {}),
      ...(isEcRow ? { isEcRow: true } : {}),
      ...(isDismountRow ? { isDismountRow: true } : {}),
      ...(isFinalRow ? { isFinalRow: true } : {}),
      ...(isKippeCell && /Kippe SI|Kippe staggio basso/i.test(text) ? { isKippeSI: true } : {}),
      ...(isKippeCell && /Kippe SS|Kippe staggio alto/i.test(text) ? { isKippeSS: true } : {}),
      ...(isKippeCell && /Kippe breve/i.test(text) ? { isKippeBreve: true } : {}),
      ...(isGiroDiPianta ? { isGiroDiPianta: true } : {}),
      alternatives: alternatives ? [...alternatives] : [text],
      expandedIt: expandedIt ?? text,
      ...(copRequirements ? { copRequirements: [...copRequirements] } : {}),
    },
    tags: [
      'GOLD_AVANZATO',
      tierGroup,
      ...(isGrey ? ['GREY'] : []),
      ...(hasBonusB ? ['BONUS_B'] : []),
    ],
    createdAt: '',
  };
}

export const GOLD_AVANZATO_GAF_2026_SKILLS: readonly Skill[] = [
  ...GOLD_AVANZATO_L12_AND_VT_CELLS,
  ...GOLD_AVANZATO_L35_CELLS,
].map(buildGoldAvanzatoCell);

const GOLD_AVANZATO_BY_ID: ReadonlyMap<string, Skill> = new Map(
  GOLD_AVANZATO_GAF_2026_SKILLS.map((s) => [s.id, s]),
);

export function getGoldAvanzatoSkillById(id: string): Skill | undefined {
  return GOLD_AVANZATO_BY_ID.get(id);
}

export function tierGroupMatchesLevel(
  tierGroup: GoldAvanzatoTierGroup,
  apparatus: Apparatus,
  level: GoldAvanzatoLevel,
): boolean {
  if (apparatus === 'VT') {
    if (level === 'L1') return tierGroup === 'L1';
    if (level === 'L2') return tierGroup === 'L2';
    if (level === 'L3') return tierGroup === 'L3';
    return tierGroup === 'L4_L5';
  }
  if (level === 'L1' || level === 'L2') return tierGroup === 'L1_L2';
  return tierGroup === 'L3_L5';
}

export function getGoldAvanzatoSkillsForApparatus(
  apparatus: Apparatus,
  level?: GoldAvanzatoLevel,
): Skill[] {
  return GOLD_AVANZATO_GAF_2026_SKILLS.filter((s) => {
    if (s.apparatus !== apparatus || !s.goldAvanzatoMeta) return false;
    if (!level) return true;
    return tierGroupMatchesLevel(s.goldAvanzatoMeta.tierGroup, apparatus, level);
  });
}
